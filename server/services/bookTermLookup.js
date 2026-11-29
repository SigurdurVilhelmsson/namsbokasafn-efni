/**
 * The segment editor's free-text term lookup, answered from the book's glossary (register §C237).
 *
 * It used to read `terminology_headwords`/`terminology_translations`, which nothing downstream reads
 * any more (§C42): the MT wire, the export and the editor's term panel all resolve through the concept
 * model and the book glossary layer. So the box could offer a word the book had excluded or replaced.
 * This module asks the same resolver the export asks, one English headword at a time.
 *
 * What each headword can come back as, and why:
 *   - a WINNER: the book's answer, with the winner concept's other Icelandic terms as alternatives,
 *     exactly as `buildResolvedGlossary` emits it;
 *   - a TIE: the book's own domain offers equally ranked answers and the resolver picks none, so the
 *     tied answers are listed with no pick, as the editor's term panel lists them;
 *   - nothing: an excluded headword, an answer only from outside the book's domain chain, or the
 *     `[vantar]` placeholder. The export emits none of these, so the lookup does not offer them.
 *
 * ⚠️ CANDIDATES ARE WALKED LAZILY, NOT CAPPED BEFORE RESOLVING. A query can match many English strings
 * that resolve to nothing for this book (another domain, an exclusion); a fixed first-N slice could be
 * all of them, and the box would say "nothing found" beside a real answer further down. The walk stops
 * at MAX_RESULTS answers, or at MAX_RESOLUTIONS so one broad query cannot resolve the whole term bank.
 *
 * ⚠️ `LIKE` folds ASCII case only, so "Sýr" does not find "sýra". The old lookup had the same limit.
 */
const { buildScope, resolve } = require('../lib/conceptResolver');
const { PLACEHOLDER_TEXT } = require('../lib/conceptMatcher');

const MIN_QUERY = 2;
const MAX_RESULTS = 10;
const MAX_RESOLUTIONS = 500;

// One row per distinct English string, best tier first: an exact match (0), then a prefix (1), then
// anything containing the query (2). An English hit offers that string; an Icelandic hit (head form or
// a stored inflection) offers every English string of its concept.
const CANDIDATES_SQL = `
  SELECT english, MIN(tier) AS tier FROM (
    SELECT t.text AS english,
           CASE WHEN lower(t.text) = lower(@q) THEN 0
                WHEN t.text LIKE @prefix ESCAPE '\\' THEN 1
                ELSE 2 END AS tier
      FROM concept_term t
     WHERE t.lang = 'en' AND t.text LIKE @contains ESCAPE '\\'
    UNION ALL
    SELECT e.text AS english,
           CASE WHEN lower(i.text) = lower(@q) THEN 0
                WHEN i.text LIKE @prefix ESCAPE '\\' THEN 1
                ELSE 2 END AS tier
      FROM concept_term i
      JOIN concept_term e ON e.concept_id = i.concept_id AND e.lang = 'en'
     WHERE i.lang = 'is'
       AND (i.text LIKE @contains ESCAPE '\\' OR i.inflections LIKE @contains ESCAPE '\\')
  )
  GROUP BY english
  ORDER BY tier, english COLLATE NOCASE, english`;

/** Escape LIKE's wildcards so the query matches as typed. */
function likeEscape(s) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** One resolution as the lookup returns it, or null when the book offers nothing for it. */
function toItem(scope, english, r) {
  if (r.winner) {
    if (r.winner.text === PLACEHOLDER_TEXT) return null;
    return {
      english,
      icelandic: r.winner.text,
      alternatives: scope.stmts.terms
        .all(r.winner.conceptId)
        .filter((t) => t.term_id !== r.winner.termId && t.text !== PLACEHOLDER_TEXT)
        .map((t) => t.text),
      domain: r.winner.domain,
      bookEntry: r.reason === 'book-entry',
      tied: [],
    };
  }
  const tied = (r.tied || []).filter((t) => t.text !== PLACEHOLDER_TEXT);
  if (tied.length === 0) return null;
  return {
    english,
    icelandic: null,
    alternatives: [],
    domain: null,
    bookEntry: false,
    tied: tied.map((t) => ({ icelandic: t.text, domain: t.domain })),
  };
}

/**
 * Look up a free-text query (English or Icelandic) in one book's glossary.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {string} bookSlug
 * @param {string} query
 * @returns {Array<{english: string, icelandic: string|null, alternatives: string[],
 *   domain: string|null, bookEntry: boolean, tied: Array<{icelandic: string, domain: string}>}>}
 *   At most MAX_RESULTS headwords; empty for a short query or an unknown or unscoped book.
 */
function lookupBookTerms(db, bookSlug, query) {
  const q = typeof query === 'string' ? query.trim() : '';
  if (!bookSlug || q.length < MIN_QUERY) return [];
  const scope = buildScope(db, bookSlug, 0);
  if (scope.unscoped) return [];

  const esc = likeEscape(q);
  const out = [];
  let resolutions = 0;
  const rows = db.prepare(CANDIDATES_SQL).iterate({ q, prefix: `${esc}%`, contains: `%${esc}%` });
  for (const { english } of rows) {
    if (out.length >= MAX_RESULTS || resolutions >= MAX_RESOLUTIONS) break;
    resolutions++;
    const item = toItem(scope, english, resolve(scope, english));
    if (item) out.push(item);
  }
  return out;
}

module.exports = { lookupBookTerms, MAX_RESULTS, MAX_RESOLUTIONS };

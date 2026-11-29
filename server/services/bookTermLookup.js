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
 * ⚠️ TWO TIERS, FOR SPEED. Tier 1 finds exact and prefix matches on head forms by range seeks on the
 * `(lang, text)` index, for the query as typed, lower-cased and capitalised: under a millisecond. Only if
 * that leaves fewer than MAX_RESULTS answers does tier 2 run the contains scan, which must read every
 * Icelandic row because stored inflections are not indexed. Its Icelandic branch is NOT INDEXED on
 * purpose: driven through the `(lang, text)` index, each of ~112k Icelandic rows costs a random lookup
 * back into the table for `inflections`, and a sequential scan is about six times cheaper. Measured on
 * a synthetic 70k-concept, 225k-term bank: a two-letter query took 0.6-1.8 s as one query before this.
 *
 * ⚠️ Tier 2's `LIKE` folds ASCII case only, so "Sýr" finds "sýra" only through tier 1's lower-casing.
 */
const { buildScope, resolve } = require('../lib/conceptResolver');
const { PLACEHOLDER_TEXT } = require('../lib/conceptMatcher');

const MIN_QUERY = 2;
const MAX_RESULTS = 10;
const MAX_RESOLUTIONS = 500;

/** Above every code point, so `text < v + PAST` bounds a prefix range under BINARY collation. */
const PAST = '\u{10FFFF}';

// Tier 1, for one case variant `v`: English and Icelandic head forms equal to or starting with it, by
// range seeks on the (lang, text) index. An Icelandic hit offers every English string of its concept.
const PREFIX_SQL = `
  SELECT t.text AS english, t.text = @v AS exact
    FROM concept_term t
   WHERE t.lang = 'en' AND t.text >= @v AND t.text < @end
  UNION ALL
  SELECT e.text AS english, i.text = @v AS exact
    FROM concept_term i
    JOIN concept_term e ON e.concept_id = i.concept_id AND e.lang = 'en'
   WHERE i.lang = 'is' AND i.text >= @v AND i.text < @end`;

// Tier 2: one row per distinct English string, best first: an exact match (0), then a prefix (1), then
// anything containing the query (2). An English hit offers that string; an Icelandic hit (head form or
// a stored inflection) offers every English string of its concept.
const CONTAINS_SQL = `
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
      FROM concept_term AS i NOT INDEXED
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

/** The ASCII case fold SQLite's NOCASE uses, so tier 1 sorts as tier 2 does. */
const nocase = (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** Tier 1's English candidates, exact matches first, then prefixes, each alphabetical. */
function prefixCandidates(db, q) {
  const variants = new Set([
    q,
    q.toLowerCase(),
    q.charAt(0).toUpperCase() + q.slice(1).toLowerCase(),
  ]);
  const stmt = db.prepare(PREFIX_SQL);
  const tier = new Map();
  for (const v of variants) {
    for (const { english, exact } of stmt.all({ v, end: v + PAST })) {
      const t = exact ? 0 : 1;
      if (!tier.has(english) || t < tier.get(english)) tier.set(english, t);
    }
  }
  return [...tier.keys()].sort(
    (a, b) =>
      tier.get(a) - tier.get(b) ||
      (nocase(a) < nocase(b) ? -1 : nocase(a) > nocase(b) ? 1 : 0) ||
      (a < b ? -1 : a > b ? 1 : 0)
  );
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

  const out = [];
  const seen = new Set();
  let resolutions = 0;
  const done = () => out.length >= MAX_RESULTS || resolutions >= MAX_RESOLUTIONS;
  const take = (english) => {
    if (seen.has(english)) return;
    seen.add(english);
    resolutions++;
    const item = toItem(scope, english, resolve(scope, english));
    if (item) out.push(item);
  };

  for (const english of prefixCandidates(db, q)) {
    if (done()) return out;
    take(english);
  }
  if (done()) return out;

  const esc = likeEscape(q);
  const rows = db.prepare(CONTAINS_SQL).iterate({ q, prefix: `${esc}%`, contains: `%${esc}%` });
  for (const { english } of rows) {
    if (done()) break;
    take(english);
  }
  return out;
}

module.exports = { lookupBookTerms, CONTAINS_SQL, MAX_RESULTS, MAX_RESOLUTIONS };

#!/usr/bin/env node
/**
 * Set chemistry's book-wide term preferences for [USER]'s rulings that select a term the concept
 * model already holds.
 *
 * ── WHY PREFERENCES, AND WHY THESE EIGHT ───────────────────────────────────────
 * The 2026-10-29 conflict rulings (docs/decisions/2026-10-29-glossary-ruling-conflicts-resolved.md)
 * and the 2026-11-01 correction (docs/decisions/2026-11-01-polyatomic-ion-two-words.md) leave eight
 * headwords where chemistry's glossary gives one Icelandic and [USER] ruled another that ALREADY
 * EXISTS as a term on a concept carrying that English word. A `book_term_preference` row makes the
 * resolver pick that term for this book only (conceptResolver.js, applyPreference), so nothing new
 * is minted and the official concept, with its alternatives, stays the source. A ruled word that
 * exists on no concept needs a house-style entry instead (server/lib/houseStyleTerms.js): a
 * preference can only select, never create.
 *
 * ── WHY A SCRIPT AND NOT A MIGRATION ───────────────────────────────────────────
 * `book_term_preference` has no column saying who wrote a row: it holds editors' answers too. A
 * migration re-asserting these rows on every boot could not tell its rows from an editor's and
 * would overwrite a later editorial choice for these words. So this is a guarded, reviewable,
 * dry-run-by-default script, as the 2026-09 `atom → atóm` rows were. It refuses to overwrite a
 * preference holding a term this log never ruled for that headword, and it is idempotent: run it
 * again after an Íðorðabankinn re-import, which
 * drops a preference only when its term is removed upstream and then says so loudly
 * (run-concept-import.js, "EDITOR PREFERENCE(S) DROPPED").
 *
 * ── THE LOG: A RULING CAN BE CHANGED OR REMOVED (§C295) ─────────────────────────
 * [USER] ruled 2026-12-05 that chemistry's rulings are provisional pending review and stay
 * reversible (design docs/superpowers/specs/2026-12-05-c295-reversible-rulings-design.md §3). So
 * PREFERENCES is an append-only LOG, and git keeps its history. Never edit or delete an entry:
 *   - a later entry for the same headword (book + English, case folded as the table's key folds
 *     it) supersedes the one in force and names it: `replaces: '<the Icelandic in force>'`
 *     (`replaces: null` after a removal); the first entry of a headword has no `replaces`;
 *   - `icelandic: null` removes the preference (and carries no Íðorðabankinn id);
 *   - every entry carries `reviewStatus` (provisional | confirmed); a confirmation is a new entry
 *     with the same Icelandic and concept as the one it replaces, and changes no row.
 * Only the entry in force per headword is applied. Its row is inserted when absent; REPLACED or
 * DELETED only when it holds a term an earlier entry of that headword ruled (matched on the
 * concept's Íðorðabankinn id and the exact Icelandic); a row holding any other term is refused,
 * as before. Each such write is guarded on the term it read and must change exactly one row.
 * ⚠️ The table records no author, so a row an editor set to a term an earlier entry ruled cannot
 * be told from this script's own, and is replaced or deleted too. The dry run lists every such row
 * as `replace` or `delete` with `(was term N)`: read it before `--apply`.
 *
 * ── HOW EACH ENTRY IS FOUND ─────────────────────────────────────────────────────
 * By the concept's ÍÐORÐABANKINN id, never by our local concept or term id: local ids are
 * AUTOINCREMENT and change when a collection is re-imported, the upstream id does not. The entry
 * must find exactly that concept, unmerged, carrying the English word and the ruled Icelandic
 * (exact text: candidate lookup is case-sensitive). Any miss is a problem, and one problem anywhere
 * means nothing is written.
 *
 * Usage:
 *   node server/scripts/set-book-term-preferences.js            # dry run (default)
 *   node server/scripts/set-book-term-preferences.js --apply    # write the rows
 */
const Database = require('better-sqlite3');
const resolveDbPath = require('../lib/dbPath');
const { nocaseKey } = require('../lib/conceptResolver');
const { REVIEW_STATUSES } = require('../../tools/lib/review-status.cjs');

/**
 * The append-only log (see THE LOG above). `conceptAtWriting` is production's local concept id at
 * the time of writing, kept for the reader only; the lookup uses `idordabankiId`. Its first eight
 * entries are the 2026-10-29/11-01 batch, all provisional ([USER] 2026-12-05).
 */
const PREFERENCES = Object.freeze(
  [
    {
      english: 'accuracy',
      icelandic: 'hittni',
      idordabankiId: 523838,
      conceptAtWriting: 6464,
      ruled: '2026-10-29 [USER]',
      reviewStatus: 'provisional',
      // Epidemiology's concept, whose head form is hittni. Not 6524, which also carries
      // nákvæmni: the export would then offer nákvæmni as accuracy's alternative, the collapse
      // with precision this ruling exists to end.
      why: 'hittni for accuracy, nákvæmni for precision (the 2026-10-29 record, "The two collapses")',
    },
    {
      english: 'alpha particle',
      icelandic: 'alfaeind',
      idordabankiId: 322177,
      conceptAtWriting: 81,
      ruled: '2026-10-29 [USER]',
      reviewStatus: 'provisional',
      why: "the physics concept's listed alternative to alfaögn",
    },
    {
      english: 'atomic orbital',
      icelandic: 'atómsvigrúm',
      idordabankiId: 931183,
      conceptAtWriting: 4746,
      ruled: '2026-10-29 [USER]',
      reviewStatus: 'provisional',
      why: 'atóm carried into compounds (entry rule 2); the MT writes it 99 times, frumeindasvigrúm 0',
    },
    {
      english: 'dipole moment',
      icelandic: 'tvískautsvægi',
      idordabankiId: 323553,
      conceptAtWriting: 4087,
      ruled: '2026-10-29 [USER]',
      reviewStatus: 'provisional',
      why: 'the MT writes it 44 times, tvípólsvægi 0',
    },
    {
      english: 'electron affinity',
      icelandic: 'rafeindasækni',
      idordabankiId: 931316,
      conceptAtWriting: 5020,
      ruled: '2026-10-29 [USER]',
      reviewStatus: 'provisional',
      why: 'the MT writes it 36 times, rafsækni 0',
    },
    {
      english: 'rate law',
      icelandic: 'hraðalögmál',
      idordabankiId: 931595,
      conceptAtWriting: 4813,
      ruled: '2026-10-29 [USER]',
      reviewStatus: 'provisional',
      why: 'the MT writes it 164 times',
    },
    {
      english: 'vacancy',
      icelandic: 'eyða',
      idordabankiId: 323036,
      conceptAtWriting: 629,
      ruled: '2026-10-29 [USER]',
      reviewStatus: 'provisional',
      why: "the glossary's listed alternative to eyðuveila: students would not know veila",
    },
    {
      english: 'polyatomic ion',
      icelandic: 'fjölatóma jón',
      idordabankiId: 931564,
      conceptAtWriting: 4725,
      ruled: '2026-11-01 [USER]',
      reviewStatus: 'provisional',
      why: 'two words, correcting the 2026-10-29 fjölatómajón (docs/decisions/2026-11-01-polyatomic-ion-two-words.md)',
    },
  ].map((e) => Object.freeze({ book: 'efnafraedi-2e', ...e }))
);

const ENTRY_KEYS = new Set([
  'book',
  'english',
  'icelandic',
  'idordabankiId',
  'conceptAtWriting',
  'ruled',
  'why',
  'reviewStatus',
  'replaces',
]);

const isText = (v) => typeof v === 'string' && v.trim() !== '' && v === v.trim();

function checkEntry(e, where) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) throw new Error(`${where}: not an object`);
  const extra = Object.keys(e).filter((k) => !ENTRY_KEYS.has(k));
  if (extra.length) throw new Error(`${where}: unexpected key(s) ${extra.join(', ')}`);
  for (const k of ['book', 'english', 'ruled', 'why']) {
    if (!isText(e[k])) throw new Error(`${where}: ${k} must be a trimmed, non-empty string`);
  }
  if (!REVIEW_STATUSES.includes(e.reviewStatus)) {
    throw new Error(`${where}: reviewStatus must be provisional or confirmed`);
  }
  if (e.icelandic === null) {
    if ('idordabankiId' in e || 'conceptAtWriting' in e) {
      throw new Error(`${where}: a removal carries no idordabankiId or conceptAtWriting`);
    }
    if (!('replaces' in e)) throw new Error(`${where}: a removal must name what it replaces`);
  } else {
    if (!isText(e.icelandic)) throw new Error(`${where}: icelandic must be a string or null`);
    if (!(Number.isInteger(e.idordabankiId) && e.idordabankiId > 0)) {
      throw new Error(`${where}: a preference needs idordabankiId (a positive integer)`);
    }
  }
  if ('replaces' in e && e.replaces !== null && !isText(e.replaces)) {
    throw new Error(`${where}: replaces must be the Icelandic in force, or null after a removal`);
  }
}

/**
 * Check the log and fold each headword's entries to the one in force. Throws on a malformed log:
 * that is a mistake in this file, never a state of the database.
 *
 * @param {ReadonlyArray<object>} entries
 * @returns {Array<{inForce: object, earlier: object[]}>} one per headword (book + English, folded
 *   as the table's key folds it), in order of first appearance; `earlier` oldest first.
 */
function foldLog(entries) {
  const heads = new Map();
  entries.forEach((e, i) => {
    const where = `book-term-preferences: entry ${i} (${e && e.book} ${e && e.english})`;
    checkEntry(e, where);
    const key = JSON.stringify([e.book, nocaseKey(e.english)]);
    const h = heads.get(key);
    if (!h) {
      if ('replaces' in e) {
        throw new Error(`${where}: the first entry of a headword replaces nothing`);
      }
      heads.set(key, { inForce: e, earlier: [] });
      return;
    }
    const was = h.inForce;
    if (!('replaces' in e)) {
      throw new Error(
        `${where}: a later entry of a headword must name what it replaces (replaces: ${JSON.stringify(was.icelandic)})`
      );
    }
    if (e.replaces !== was.icelandic) {
      throw new Error(
        `${where}: replaces ${JSON.stringify(e.replaces)}, but ${JSON.stringify(was.icelandic)} is in force`
      );
    }
    const sameValue =
      e.icelandic === was.icelandic &&
      (e.icelandic === null || e.idordabankiId === was.idordabankiId);
    if (sameValue && e.reviewStatus === was.reviewStatus) {
      throw new Error(
        `${where}: same value and reviewStatus as the entry in force, so it changes nothing`
      );
    }
    h.earlier.push(was);
    h.inForce = e;
  });
  return [...heads.values()];
}

/**
 * Work out what each headword's entry in force needs, reading only.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {ReadonlyArray<object>} [entries] the log (default: PREFERENCES)
 * @returns {{ rows: Array<{entry: object, bookId: number, termId: number|null, oldTermId: number|null,
 *               action: 'insert'|'already-set'|'replace'|'delete'|'already-removed'}>,
 *             problems: Array<{entry: object, code: string, detail: string}> }}
 */
function planPreferences(db, entries = PREFERENCES) {
  const heads = foldLog(entries);
  const book = db.prepare('SELECT id FROM registered_books WHERE slug = ?');
  const concept = db.prepare('SELECT id, merged_into FROM concept WHERE idordabanki_id = ?');
  const term = db.prepare(
    'SELECT id FROM concept_term WHERE concept_id = ? AND lang = ? AND text = ?'
  );
  // The key is (book, chapter, english) with english COLLATE NOCASE, so `=` here folds case
  // exactly as the primary key does.
  const existing = db.prepare(
    `SELECT p.term_id, t.text, t.lang, c.idordabanki_id FROM book_term_preference p
       LEFT JOIN concept_term t ON t.id = p.term_id
       LEFT JOIN concept c ON c.id = t.concept_id
      WHERE p.book_id = ? AND p.chapter = 0 AND p.english = ?`
  );
  const rows = [];
  const problems = [];
  const problem = (entry, code, detail) => problems.push({ entry, code, detail });

  for (const { inForce: entry, earlier } of heads) {
    const b = book.get(entry.book);
    if (!b) {
      problem(entry, 'book-not-registered', entry.book);
      continue;
    }
    const prev = existing.get(b.id, entry.english);
    // Did an earlier entry of this headword write the row? Keyed on the concept, not the word.
    const ruledEarlier =
      !!prev &&
      prev.lang === 'is' &&
      earlier.some(
        (e) =>
          e.icelandic !== null &&
          e.idordabankiId === prev.idordabanki_id &&
          e.icelandic === prev.text
      );
    const row = (action, termId, oldTermId = null) =>
      rows.push({ entry, bookId: b.id, termId, oldTermId, action });
    const notOurs = () =>
      problem(
        entry,
        'conflicting-preference',
        `already set to term ${prev.term_id} (${prev.text ?? 'missing'}), which no entry of this log ruled for this headword; not overwritten`
      );
    if (entry.icelandic === null) {
      if (!prev) row('already-removed', null);
      else if (ruledEarlier) row('delete', null, prev.term_id);
      else notOurs();
      continue;
    }
    const cs = concept.all(entry.idordabankiId);
    if (cs.length !== 1) {
      problem(
        entry,
        'concept-not-found',
        `Íðorðabankinn id ${entry.idordabankiId}: ${cs.length} concept(s)`
      );
      continue;
    }
    const c = cs[0];
    if (c.merged_into !== null) {
      problem(entry, 'concept-merged', `concept ${c.id} is merged into ${c.merged_into}`);
      continue;
    }
    if (!term.get(c.id, 'en', entry.english)) {
      problem(
        entry,
        'english-not-on-concept',
        `concept ${c.id} carries no English "${entry.english}"`
      );
      continue;
    }
    const t = term.get(c.id, 'is', entry.icelandic);
    if (!t) {
      problem(
        entry,
        'icelandic-not-on-concept',
        `concept ${c.id} carries no Icelandic "${entry.icelandic}"`
      );
      continue;
    }
    if (!prev) row('insert', t.id);
    else if (prev.term_id === t.id) row('already-set', t.id);
    else if (ruledEarlier) row('replace', t.id, prev.term_id);
    else notOurs();
  }
  return { rows, problems };
}

/**
 * Write the plan in one transaction. Refuses a plan with any problem. A replace or a delete is
 * guarded on the term the plan read and must change exactly one row; otherwise (the row changed
 * since the plan) the whole write rolls back.
 *
 * @returns {number} rows written (inserted + replaced + deleted)
 */
function applyPlan(db, plan) {
  if (plan.problems.length) throw new Error('refusing to apply a plan with problems');
  const ins = db.prepare(
    'INSERT INTO book_term_preference (book_id, chapter, english, term_id) VALUES (?, 0, ?, ?)'
  );
  const upd = db.prepare(
    `UPDATE book_term_preference SET term_id = ?
      WHERE book_id = ? AND chapter = 0 AND english = ? AND term_id = ?`
  );
  const del = db.prepare(
    'DELETE FROM book_term_preference WHERE book_id = ? AND chapter = 0 AND english = ? AND term_id = ?'
  );
  const guarded = (r, changes) => {
    if (changes !== 1) {
      throw new Error(
        `book-term-preferences: ${r.entry.english}: the row changed since the plan (it no longer holds term ${r.oldTermId}); nothing written`
      );
    }
    return 1;
  };
  return db.transaction((rows) => {
    let n = 0;
    for (const r of rows) {
      if (r.action === 'insert') n += ins.run(r.bookId, r.entry.english, r.termId).changes;
      else if (r.action === 'replace')
        n += guarded(r, upd.run(r.termId, r.bookId, r.entry.english, r.oldTermId).changes);
      else if (r.action === 'delete')
        n += guarded(r, del.run(r.bookId, r.entry.english, r.oldTermId).changes);
    }
    return n;
  })(plan.rows);
}

function main() {
  const apply = process.argv.includes('--apply');
  const db = new Database(resolveDbPath(), { readonly: !apply, fileMustExist: true });
  try {
    const plan = planPreferences(db);
    console.log(`${apply ? 'APPLY' : 'DRY RUN'} — ${resolveDbPath()}\n`);
    for (const r of plan.rows) {
      const was = r.oldTermId === null ? '' : ` (was term ${r.oldTermId})`;
      console.log(
        `  ${r.action.padEnd(15)} ${r.entry.book} ${r.entry.english.padEnd(18)} -> ` +
          `${(r.entry.icelandic ?? '(removed)').padEnd(14)} ` +
          `${r.termId === null ? '' : `term ${r.termId}`}${was} [${r.entry.reviewStatus}]`
      );
    }
    for (const p of plan.problems) {
      console.log(
        `  PROBLEM         ${p.entry.book} ${p.entry.english.padEnd(18)} ${p.code}: ${p.detail}`
      );
    }
    const count = (action) => plan.rows.filter((r) => r.action === action).length;
    console.log(
      `\n  ${count('insert')} to insert, ${count('replace')} to replace, ${count('delete')} to delete, ` +
        `${count('already-set')} already set, ${count('already-removed')} already removed, ` +
        `${plan.problems.length} problem(s).`
    );
    if (plan.problems.length) {
      console.log('\nNothing written: fix the problems first (one problem refuses the whole run).');
      process.exitCode = 1;
      return;
    }
    if (!apply) {
      console.log('\nDry run — nothing was written. Re-run with --apply to write.');
      return;
    }
    const n = applyPlan(db, plan);
    console.log(
      `\n  WROTE ${n} row(s): ${count('insert')} inserted, ${count('replace')} replaced, ` +
        `${count('delete')} deleted. The next 2-hourly content tick exports the glossary.`
    );
  } finally {
    db.close();
  }
}

if (require.main === module) main();
module.exports = { PREFERENCES, foldLog, planPreferences, applyPlan };

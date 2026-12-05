// server/__tests__/setBookTermPreferencesLog.test.js
//
// §C295 blocker 2: chemistry's book term preferences can be changed and removed
// (docs/superpowers/specs/2026-12-05-c295-reversible-rulings-design.md §3).
//
// PREFERENCES in server/scripts/set-book-term-preferences.js is an append-only log. A later entry
// for a headword supersedes the one in force and names it (`replaces`); `icelandic: null` removes
// the preference; an entry whose Icelandic equals what it replaces changes only its reviewStatus.
// The script replaces or deletes only a row holding a term an earlier entry of that headword ruled,
// and refuses any other row; every write is guarded on the row it read. The table records no
// author, so an editor's row holding such a term cannot be told from the script's own (the dry run
// names each replace and delete).
//
// Every entry here is synthetic, so no test pins a ruled value as current.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const conceptResolver = require('../lib/conceptResolver');
const { REVIEW_STATUSES } = require('../../tools/lib/review-status.cjs');
const {
  PREFERENCES,
  planPreferences,
  applyPlan,
  foldLog,
} = require('../scripts/set-book-term-preferences');

let db;
beforeEach(() => {
  ({ db } = freshMigratedDb());
});
afterEach(() => db.close());

const insConcept = (domain, idordabankiId = null) =>
  db
    .prepare(
      `INSERT INTO concept (domain, collection, idordabanki_id) VALUES (?, 'IDORD', ?) RETURNING id`
    )
    .get(domain, idordabankiId).id;
const insTerm = (conceptId, lang, text, rank) =>
  db
    .prepare(
      `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,'idordabankinn') RETURNING id`
    )
    .get(conceptId, lang, text, rank).id;

const ID = 900001;
const ID2 = 900002;
let incumbent;
/**
 * vacancy: a chemistry incumbent that wins with no preference, and a biology concept (ID) carrying
 * three Icelandic terms. dipole moment: the same shape (ID2), for a second headword in one plan.
 */
const seed = () => {
  incumbent = insConcept('chemistry');
  insTerm(incumbent, 'en', 'vacancy', 1);
  insTerm(incumbent, 'is', 'INCUMBENT vacancy', 1);
  const own = insConcept('biology', ID);
  insTerm(own, 'en', 'vacancy', 1);
  insTerm(own, 'is', 'HEAD vacancy', 1);
  insTerm(own, 'is', 'eyða', 2);
  insTerm(own, 'is', 'eyðuveila', 3);
  const inc2 = insConcept('chemistry');
  insTerm(inc2, 'en', 'dipole moment', 1);
  insTerm(inc2, 'is', 'INCUMBENT dipole moment', 1);
  const own2 = insConcept('biology', ID2);
  insTerm(own2, 'en', 'dipole moment', 1);
  insTerm(own2, 'is', 'HEAD dipole moment', 1);
  insTerm(own2, 'is', 'tvískautsvægi', 2);
};

const BOOK = 'efnafraedi-2e';
const base = { book: BOOK, ruled: '2026-12-05 [TEST]', why: 'test', reviewStatus: 'provisional' };
const set = (icelandic, extra = {}) => ({
  ...base,
  english: 'vacancy',
  icelandic,
  idordabankiId: ID,
  ...extra,
});
const removal = (replaces, extra = {}) => ({
  ...base,
  english: 'vacancy',
  icelandic: null,
  replaces,
  ...extra,
});
const first = set('eyða');
const toVeila = set('eyðuveila', { replaces: 'eyða' });
const dipole = {
  ...base,
  english: 'dipole moment',
  icelandic: 'tvískautsvægi',
  idordabankiId: ID2,
};

const winner = (english) =>
  conceptResolver.resolve(conceptResolver.buildScope(db, BOOK), english).winner?.text;
const prefCount = () => db.prepare('SELECT COUNT(*) n FROM book_term_preference').get().n;
const rowText = (english) =>
  db
    .prepare(
      `SELECT t.text FROM book_term_preference p JOIN concept_term t ON t.id = p.term_id
        WHERE p.english = ?`
    )
    .get(english)?.text;
const termId = (conceptId, text) =>
  db.prepare('SELECT id FROM concept_term WHERE concept_id = ? AND text = ?').get(conceptId, text)
    .id;
const ownConcept = () => db.prepare('SELECT id FROM concept WHERE idordabanki_id = ?').get(ID).id;
const editorRow = (id) =>
  db
    .prepare(
      `INSERT INTO book_term_preference (book_id, chapter, english, term_id)
       VALUES ((SELECT id FROM registered_books WHERE slug = ?), 0, 'vacancy', ?)`
    )
    .run(BOOK, id);
const without = (o, key) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
const actions = (plan) => plan.rows.map((r) => [r.entry.english, r.action]);
const applyLog = (entries) => applyPlan(db, planPreferences(db, entries));

describe('a later entry replaces the preference in force', () => {
  it('replaces the row the earlier entry wrote, and the resolver follows', () => {
    seed();
    applyLog([first]);
    const plan = planPreferences(db, [first, toVeila]);
    expect([actions(plan), plan.problems]).toEqual([[['vacancy', 'replace']], []]);
    expect(applyPlan(db, plan)).toBe(1);
    expect([winner('vacancy'), prefCount()]).toEqual(['eyðuveila', 1]);
  });

  it('CONTROL: with no row, the entry in force is inserted', () => {
    seed();
    expect(actions(planPreferences(db, [first, toVeila]))).toEqual([['vacancy', 'insert']]);
  });

  it('replaces a row written by any earlier entry of the headword, not only the last', () => {
    seed();
    applyLog([first]);
    const toHead = set('HEAD vacancy', { replaces: 'eyðuveila' });
    const plan = planPreferences(db, [first, toVeila, toHead]);
    expect(actions(plan)).toEqual([['vacancy', 'replace']]);
    applyPlan(db, plan);
    expect(rowText('vacancy')).toBe('HEAD vacancy');
  });

  it('is idempotent: a second run finds the replacement already set', () => {
    seed();
    applyLog([first]);
    applyLog([first, toVeila]);
    const again = planPreferences(db, [first, toVeila]);
    expect([actions(again), applyPlan(db, again)]).toEqual([[['vacancy', 'already-set']], 0]);
  });
});

describe('icelandic: null removes it', () => {
  it('deletes the row the earlier entry wrote, and the incumbent wins again', () => {
    seed();
    applyLog([first]);
    const plan = planPreferences(db, [first, removal('eyða')]);
    expect(actions(plan)).toEqual([['vacancy', 'delete']]);
    expect(applyPlan(db, plan)).toBe(1);
    expect([winner('vacancy'), prefCount()]).toEqual(['INCUMBENT vacancy', 0]);
  });

  it('with no row it is already removed, and nothing is written', () => {
    seed();
    const plan = planPreferences(db, [first, removal('eyða')]);
    expect([actions(plan), applyPlan(db, plan)]).toEqual([[['vacancy', 'already-removed']], 0]);
  });

  it('deletes a row any earlier entry wrote, not only the one it names', () => {
    seed();
    applyLog([first]);
    const plan = planPreferences(db, [first, toVeila, removal('eyðuveila')]);
    expect(actions(plan)).toEqual([['vacancy', 'delete']]);
  });

  it('a later entry rules the headword again, replacing the removal (replaces: null)', () => {
    seed();
    applyLog([first]);
    applyLog([first, removal('eyða')]);
    const log = [first, removal('eyða'), set('eyðuveila', { replaces: null })];
    expect(actions(planPreferences(db, log))).toEqual([['vacancy', 'insert']]);
    applyLog(log);
    expect(winner('vacancy')).toBe('eyðuveila');
  });
});

describe('a confirmation changes no row', () => {
  it('an entry whose Icelandic equals what it replaces finds the row set and writes nothing', () => {
    seed();
    applyLog([first]);
    const confirm = set('eyða', { replaces: 'eyða', reviewStatus: 'confirmed' });
    const plan = planPreferences(db, [first, confirm]);
    expect([actions(plan), plan.rows[0].entry.reviewStatus, applyPlan(db, plan)]).toEqual([
      [['vacancy', 'already-set']],
      'confirmed',
      0,
    ]);
  });
});

describe('it never replaces or deletes a term the log did not rule for the headword', () => {
  it('a replace refuses a row holding a term no entry ruled, and nothing is written', () => {
    seed();
    editorRow(termId(ownConcept(), 'HEAD vacancy'));
    const plan = planPreferences(db, [dipole, first, toVeila]);
    expect(plan.problems.map((p) => [p.entry.english, p.code])).toEqual([
      ['vacancy', 'conflicting-preference'],
    ]);
    expect(() => applyPlan(db, plan)).toThrow(/problems/);
    expect([rowText('vacancy'), prefCount()]).toEqual(['HEAD vacancy', 1]);
  });

  it('a removal refuses it too', () => {
    seed();
    editorRow(termId(ownConcept(), 'HEAD vacancy'));
    expect(planPreferences(db, [first, removal('eyða')]).problems.map((p) => p.code)).toEqual([
      'conflicting-preference',
    ]);
  });

  it('the same word on another concept is not what the log ruled (the key is the concept)', () => {
    seed();
    editorRow(insTerm(incumbent, 'is', 'eyða', 2));
    expect(planPreferences(db, [first, toVeila]).problems.map((p) => p.code)).toEqual([
      'conflicting-preference',
    ]);
  });
});

describe('every write is guarded on the row it read', () => {
  it('a row changed between the plan and the write refuses the whole write', () => {
    seed();
    applyLog([first]);
    const plan = planPreferences(db, [dipole, first, toVeila]);
    expect(actions(plan)).toEqual([
      ['dipole moment', 'insert'],
      ['vacancy', 'replace'],
    ]);
    db.prepare(`UPDATE book_term_preference SET term_id = ? WHERE english = 'vacancy'`).run(
      termId(ownConcept(), 'HEAD vacancy')
    );
    expect(() => applyPlan(db, plan)).toThrow(/changed since the plan/);
    // The dipole insert ran first and was rolled back with the rest.
    expect([rowText('vacancy'), prefCount()]).toEqual(['HEAD vacancy', 1]);
  });

  it('and so is a delete', () => {
    seed();
    applyLog([first]);
    const plan = planPreferences(db, [first, removal('eyða')]);
    db.prepare(`UPDATE book_term_preference SET term_id = ? WHERE english = 'vacancy'`).run(
      termId(ownConcept(), 'HEAD vacancy')
    );
    expect(() => applyPlan(db, plan)).toThrow(/changed since the plan/);
    expect(rowText('vacancy')).toBe('HEAD vacancy');
  });
});

describe('the log is checked before the database is read', () => {
  it('folds to the entry in force per headword, in first-appearance order', () => {
    expect(
      foldLog([dipole, first, toVeila]).map((h) => [
        h.inForce.english,
        h.inForce.icelandic,
        h.earlier.length,
      ])
    ).toEqual([
      ['dipole moment', 'tvískautsvægi', 0],
      ['vacancy', 'eyðuveila', 1],
    ]);
  });

  it('a later entry must name what it replaces', () => {
    expect(() => foldLog([first, set('eyðuveila')])).toThrow(/must name what it replaces/);
  });

  it('and must name the Icelandic in force', () => {
    expect(() => foldLog([first, set('HEAD vacancy', { replaces: 'eyðuveila' })])).toThrow(
      /replaces "eyðuveila", but "eyða" is in force/
    );
  });

  it('folds case as the table key does: Vacancy is the same headword', () => {
    expect(() => foldLog([first, set('eyðuveila', { english: 'Vacancy' })])).toThrow(
      /must name what it replaces/
    );
  });

  it('the first entry of a headword replaces nothing', () => {
    expect(() => foldLog([set('eyða', { replaces: 'x' })])).toThrow(
      /first entry.*replaces nothing/
    );
  });

  it('a removal must name what it removes', () => {
    const bare = without(removal('eyða'), 'replaces');
    expect(() => foldLog([first, bare])).toThrow(/must name what it replaces/);
  });

  it('an entry that changes nothing refuses', () => {
    expect(() => foldLog([first, set('eyða', { replaces: 'eyða' })])).toThrow(/changes nothing/);
  });

  it('reviewStatus is required, and one of the two', () => {
    const bare = without(first, 'reviewStatus');
    expect(() => foldLog([bare])).toThrow(/reviewStatus/);
    expect(() => foldLog([set('eyða', { reviewStatus: 'final' })])).toThrow(/reviewStatus/);
  });

  it('a set needs an Íðorðabankinn id; a removal carries none', () => {
    const bare = without(first, 'idordabankiId');
    expect(() => foldLog([bare])).toThrow(/idordabankiId/);
    expect(() => foldLog([first, removal('eyða', { idordabankiId: ID })])).toThrow(/idordabankiId/);
  });

  it('refuses an unknown key', () => {
    expect(() => foldLog([set('eyða', { status: 'x' })])).toThrow(/unexpected key/);
  });

  it('planPreferences refuses a bad log before reading anything', () => {
    expect(() => planPreferences(db, [first, set('eyðuveila')])).toThrow(
      /must name what it replaces/
    );
  });
});

describe('the live log', () => {
  it('folds without error', () => {
    expect(() => foldLog(PREFERENCES)).not.toThrow();
  });

  it('every entry carries one of the two review statuses', () => {
    expect(PREFERENCES.every((e) => REVIEW_STATUSES.includes(e.reviewStatus))).toBe(true);
  });
});

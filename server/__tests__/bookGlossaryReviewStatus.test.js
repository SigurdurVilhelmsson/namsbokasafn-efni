// server/__tests__/bookGlossaryReviewStatus.test.js
/**
 * §C295 slice 1, the book glossary layer (design 2026-12-05-c295-reversible-rulings §5): each
 * exclusion and entry says whether a review has confirmed it (`review_status`), a confirmation is a
 * row of its own in `book_glossary_review`, and a change of an entry's value resets it to
 * provisional.
 *
 * Design call C8: a confirmation changes no exported term, so it must not move the export's hold
 * stamp (MAX(id) of book_glossary_change, `lastLayerChangeId`) and must not change the resolved
 * glossary. Both are measured here, each beside a control showing that a real change does move it.
 *
 * The tests assert the field's mechanism, never that a real ruling is provisional or confirmed.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const {
  addExclusion,
  addEntry,
  changeEntry,
  removeExclusion,
  setReviewStatus,
  buildBookGlossaryRecord,
  lastLayerChangeId,
  C19_LOAD_LABEL,
} = require('../lib/bookGlossaryLayer');
const { buildResolvedGlossary } = require('../lib/resolvedGlossary');

const CHEM = 'efnafraedi-2e';
const ACCT = '3f2b8c1e-9a4d-4e7b-8c55-1d2e3f4a5b6c';
const PROV = { reason: 'test', source: 'test', by: ACCT, at: '2026-12-05T10:00:00.000Z' };
const CENSUS = ['atom', 'molecule', 'unit cell'];

let db;

/** One concept with one English and one Icelandic term. */
function concept(domain, en, is) {
  const id = Number(
    db.prepare('INSERT INTO concept (domain, collection) VALUES (?, NULL)').run(domain)
      .lastInsertRowid
  );
  const ins = db.prepare(
    "INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?, ?, ?, 1, 'test')"
  );
  ins.run(id, 'en', en);
  ins.run(id, 'is', is);
  return id;
}

const exclude = (english, conceptId = 0) =>
  addExclusion(db, { ...PROV, book: CHEM, english, conceptId });
const entry = (english, icelandic) =>
  addEntry(db, {
    ...PROV,
    book: CHEM,
    english: [].concat(english),
    icelandic,
    replaces: [],
    confirmHouseStyle: true,
  });
const confirm = (target, extra = {}) =>
  setReviewStatus(db, { ...PROV, book: CHEM, ...target, reviewStatus: 'confirmed', ...extra });
const statusOf = (table, key, id) =>
  db.prepare(`SELECT review_status FROM ${table} WHERE ${key} = ?`).pluck().get(id);
const reviewRows = () => db.prepare('SELECT * FROM book_glossary_review ORDER BY id').all();
const refusalOf = (fn) => {
  try {
    fn();
  } catch (err) {
    return err.refusal ?? err.message;
  }
  return 'no refusal';
};
const exportNow = () => ({
  ...buildResolvedGlossary(db, CHEM, { census: { strings: CENSUS, filesRead: 1, root: 'test' } }),
  generated: null,
});

beforeAll(() => {
  db = freshMigratedDb().db;
});
afterAll(() => db.close());
beforeEach(() => {
  // The layer tables have no foreign keys (migration 058), so clear them before the concepts.
  db.exec('DELETE FROM book_glossary_review');
  db.exec('DELETE FROM book_glossary_change');
  db.exec('DELETE FROM book_glossary_exclusion');
  db.exec('DELETE FROM book_glossary_entry');
  db.exec('DELETE FROM book_term_preference');
  db.exec('DELETE FROM concept_term');
  db.exec('DELETE FROM concept');
});

// ─── New rows start provisional ──────────────────────────────────────────

describe('a new layer row starts provisional', () => {
  it('an exclusion', () => {
    const { id } = exclude('Function');
    expect(statusOf('book_glossary_exclusion', 'id', id)).toBe('provisional');
  });

  it('an entry', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    expect(statusOf('book_glossary_entry', 'concept_id', conceptId)).toBe('provisional');
  });
});

// ─── setReviewStatus ─────────────────────────────────────────────────────

describe('setReviewStatus', () => {
  it('confirms an exclusion', () => {
    const { id } = exclude('Function');
    confirm({ exclusionId: id });
    expect(statusOf('book_glossary_exclusion', 'id', id)).toBe('confirmed');
  });

  it('confirms an entry', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    confirm({ conceptId });
    expect(statusOf('book_glossary_entry', 'concept_id', conceptId)).toBe('confirmed');
  });

  it('writes one review row saying what changed, on what, by whom and why', () => {
    const atomId = concept('chemistry', 'atom', 'frumeind');
    const { id } = exclude('atom', atomId);
    const res = confirm({ exclusionId: id }, { reason: 'reviewed', source: 'review page' });
    const [r] = reviewRows();
    expect({ ...r, id: undefined }).toEqual({
      id: undefined,
      book_id: db.prepare('SELECT id FROM registered_books WHERE slug = ?').pluck().get(CHEM),
      target: 'exclusion',
      target_id: id,
      english: 'atom',
      concept_id: atomId,
      before: 'provisional',
      after: 'confirmed',
      at: PROV.at,
      by: ACCT,
      reason: 'reviewed',
      source: 'review page',
    });
    expect(res).toEqual({ status: 'set', reviewId: r.id });
  });

  it('names an entry by its first English form', () => {
    const { conceptId } = entry(['unit cell', 'unit cells'], 'grindareining');
    confirm({ conceptId });
    expect(reviewRows().map((r) => [r.target, r.target_id, r.english, r.concept_id])).toEqual([
      ['entry', conceptId, 'unit cell', conceptId],
    ]);
  });

  it('can set a confirmed row back to provisional, with its own review row', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    confirm({ conceptId });
    confirm({ conceptId }, { reviewStatus: 'provisional' });
    expect({
      now: statusOf('book_glossary_entry', 'concept_id', conceptId),
      log: reviewRows().map((r) => [r.before, r.after]),
    }).toEqual({
      now: 'provisional',
      log: [
        ['provisional', 'confirmed'],
        ['confirmed', 'provisional'],
      ],
    });
  });

  it('refuses a status that changes nothing, and writes nothing', () => {
    const { id } = exclude('Function');
    expect(refusalOf(() => confirm({ exclusionId: id }, { reviewStatus: 'provisional' }))).toBe(
      'invalid'
    );
    expect(reviewRows()).toEqual([]);
  });

  it('refuses a value outside provisional and confirmed', () => {
    const { id } = exclude('Function');
    expect(refusalOf(() => confirm({ exclusionId: id }, { reviewStatus: 'final' }))).toBe(
      'invalid'
    );
  });

  it('refuses neither or both of exclusionId and conceptId', () => {
    const { id } = exclude('Function');
    const { conceptId } = entry('unit cell', 'grindareining');
    expect([
      refusalOf(() => confirm({})),
      refusalOf(() => confirm({ exclusionId: id, conceptId })),
    ]).toEqual(['invalid', 'invalid']);
  });

  it('refuses a row that is not this book’s', () => {
    const { id } = exclude('Function');
    expect([
      refusalOf(() => confirm({ exclusionId: id + 1000 })),
      refusalOf(() => confirm({ conceptId: 987654 })),
      refusalOf(() => confirm({ exclusionId: id }, { book: 'edlisfraedi-2e' })),
    ]).toEqual(['not-found', 'not-found', 'not-found']);
  });

  it('is one transaction: a failed review row leaves the status as it was', () => {
    const { id } = exclude('Function');
    db.exec(
      "CREATE TEMP TRIGGER planted_review_failure BEFORE INSERT ON book_glossary_review BEGIN SELECT RAISE(ABORT, 'planted'); END"
    );
    try {
      expect(() => confirm({ exclusionId: id })).toThrow(/planted/);
    } finally {
      db.exec('DROP TRIGGER planted_review_failure');
    }
    expect(statusOf('book_glossary_exclusion', 'id', id)).toBe('provisional');
  });

  it('removing a reviewed exclusion keeps its review rows (the log is append-only)', () => {
    const { id } = exclude('Function');
    confirm({ exclusionId: id });
    removeExclusion(db, { ...PROV, book: CHEM, exclusionId: id });
    expect(reviewRows().map((r) => [r.target_id, r.after])).toEqual([[id, 'confirmed']]);
  });
});

// ─── C8: a confirmation holds nothing and changes no exported term ──────

describe('a confirmation does not touch the export (design call C8)', () => {
  it('lastLayerChangeId is the same before and after a confirmation', () => {
    const { id } = exclude('Function');
    const { conceptId } = entry('unit cell', 'grindareining');
    const before = lastLayerChangeId(db, CHEM);
    confirm({ exclusionId: id });
    confirm({ conceptId });
    expect(lastLayerChangeId(db, CHEM)).toBe(before);
  });

  it('control: changeEntry does move lastLayerChangeId', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    const before = lastLayerChangeId(db, CHEM);
    changeEntry(db, { ...PROV, book: CHEM, conceptId, icelandic: 'grindareiningar' });
    expect(lastLayerChangeId(db, CHEM)).toBeGreaterThan(before);
  });

  it('the resolved glossary is the same before and after confirming an exclusion and an entry', () => {
    concept('chemistry', 'atom', 'frumeind');
    concept('chemistry', 'molecule', 'sameind');
    const { id } = exclude('molecule');
    const { conceptId } = entry('unit cell', 'grindareining');
    const before = exportNow();
    confirm({ exclusionId: id });
    confirm({ conceptId });
    expect(exportNow()).toEqual(before);
  });

  it('control: the layer rows do shape that glossary (molecule withheld, unit cell added)', () => {
    concept('chemistry', 'atom', 'frumeind');
    concept('chemistry', 'molecule', 'sameind');
    exclude('molecule');
    entry('unit cell', 'grindareining');
    expect(exportNow().terms.map((t) => [t.english, t.icelandic])).toEqual([
      ['atom', 'frumeind'],
      ['unit cell', 'grindareining'],
    ]);
  });

  it('control: changeEntry does change that glossary', () => {
    concept('chemistry', 'atom', 'frumeind');
    const { conceptId } = entry('unit cell', 'grindareining');
    const before = exportNow();
    changeEntry(db, { ...PROV, book: CHEM, conceptId, icelandic: 'grindareiningar' });
    expect(exportNow()).not.toEqual(before);
  });
});

// ─── A change of value resets the entry ─────────────────────────────────

describe('changeEntry resets a confirmed entry to provisional', () => {
  const lastChange = () =>
    db.prepare('SELECT before_json, after_json FROM book_glossary_change ORDER BY id DESC').get();

  it('a new Icelandic resets it', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    confirm({ conceptId });
    changeEntry(db, { ...PROV, book: CHEM, conceptId, icelandic: 'grindareiningar' });
    expect(statusOf('book_glossary_entry', 'concept_id', conceptId)).toBe('provisional');
  });

  it('a new English form resets it (the new form was not reviewed either)', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    confirm({ conceptId });
    changeEntry(db, { ...PROV, book: CHEM, conceptId, forms: ['unit cell', 'unit cells'] });
    expect(statusOf('book_glossary_entry', 'concept_id', conceptId)).toBe('provisional');
  });

  it('its change row says so: before confirmed, after provisional', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    confirm({ conceptId });
    changeEntry(db, { ...PROV, book: CHEM, conceptId, icelandic: 'grindareiningar' });
    const c = lastChange();
    expect([JSON.parse(c.before_json).reviewStatus, JSON.parse(c.after_json).reviewStatus]).toEqual(
      ['confirmed', 'provisional']
    );
  });

  it('control: a change that changes nothing keeps it confirmed and writes no row', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    confirm({ conceptId });
    const res = changeEntry(db, { ...PROV, book: CHEM, conceptId, icelandic: 'grindareining' });
    expect([res.status, statusOf('book_glossary_entry', 'concept_id', conceptId)]).toEqual([
      'unchanged',
      'confirmed',
    ]);
  });

  it('writes no review row: the reset is in the change row', () => {
    const { conceptId } = entry('unit cell', 'grindareining');
    confirm({ conceptId });
    changeEntry(db, { ...PROV, book: CHEM, conceptId, icelandic: 'grindareiningar' });
    expect(reviewRows()).toHaveLength(1);
  });
});

// ─── The committed record ────────────────────────────────────────────────

describe('the record (book-glossary.json)', () => {
  it('each exclusion and entry carries its reviewStatus', () => {
    const { id } = exclude('Function');
    exclude('Other');
    const { conceptId } = entry('unit cell', 'grindareining');
    confirm({ exclusionId: id });
    confirm({ conceptId });
    const rec = buildBookGlossaryRecord(db, CHEM);
    expect({
      exclusions: rec.exclusions.map((e) => [e.english, e.reviewStatus]),
      entries: rec.entries.map((e) => [e.english[0], e.reviewStatus]),
    }).toEqual({
      exclusions: [
        ['Function', 'confirmed'],
        ['Other', 'provisional'],
      ],
      entries: [['unit cell', 'confirmed']],
    });
  });

  it('lists every review, oldest first, with who and when as the history shows them', () => {
    const atomId = concept('chemistry', 'atom', 'frumeind');
    const { id } = exclude('atom', atomId);
    const { conceptId } = entry('unit cell', 'grindareining');
    const r1 = confirm({ exclusionId: id }, { by: C19_LOAD_LABEL, reason: 'r1', source: 's1' });
    const r2 = confirm({ conceptId }, { at: '2026-12-06T09:30:00.000Z', reason: 'r2' });
    expect(buildBookGlossaryRecord(db, CHEM).reviews).toEqual([
      {
        id: r1.reviewId,
        at: '2026-12-05',
        by: C19_LOAD_LABEL,
        target: 'exclusion',
        english: 'atom',
        conceptId: atomId,
        before: 'provisional',
        after: 'confirmed',
        reason: 'r1',
        source: 's1',
      },
      {
        id: r2.reviewId,
        at: '2026-12-06',
        by: 'aðalritstjóri',
        target: 'entry',
        english: 'unit cell',
        conceptId,
        before: 'provisional',
        after: 'confirmed',
        reason: 'r2',
        source: 'test',
      },
    ]);
  });

  it('an empty review list when nothing was reviewed', () => {
    exclude('Function');
    expect(buildBookGlossaryRecord(db, CHEM).reviews).toEqual([]);
  });

  it('a confirmation changes the record (control: it reaches git on the next export)', () => {
    const { id } = exclude('Function');
    const unstamped = () => ({ ...buildBookGlossaryRecord(db, CHEM), generated: null });
    const before = unstamped();
    confirm({ exclusionId: id });
    expect(unstamped()).not.toEqual(before);
  });
});

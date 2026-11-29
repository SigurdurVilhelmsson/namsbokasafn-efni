// server/__tests__/bookTermLookup.test.js
/**
 * Register §C237: the segment editor's free-text term lookup must answer what the book's glossary
 * says (the concept model through the book glossary layer, as the resolver reads it), not the old
 * terminology tables. So a headword the book excludes is not offered, a book entry is, a row the book
 * replaced is not, and another book's entry never leaks in.
 *
 * Every absence is paired with a control showing the fixture offers it without the layer row.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const { addExclusion, addEntry } = require('../lib/bookGlossaryLayer');
const { lookupBookTerms, CONTAINS_SQL } = require('../services/bookTermLookup');

const CHEM = 'efnafraedi-2e';
const PHYS = 'edlisfraedi-2e';
const PROV = { reason: 'test', source: 'test', by: 'test', at: '2026-11-29T00:00:00.000Z' };

let db;

/** One concept. `en` and `is` may be a string or a list; `is` is in rank order. */
function concept(domain, en, is) {
  const id = Number(
    db.prepare('INSERT INTO concept (domain, collection) VALUES (?, NULL)').run(domain)
      .lastInsertRowid
  );
  const ins = db.prepare(
    "INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?, ?, ?, ?, 'test')"
  );
  for (const e of [].concat(en)) ins.run(id, 'en', e, 1);
  [].concat(is).forEach((t, i) => ins.run(id, 'is', t, i + 1));
  return id;
}
const exclude = (english, conceptId = 0) =>
  addExclusion(db, { ...PROV, book: CHEM, english, conceptId });
const entry = (english, icelandic, replaces = []) =>
  addEntry(db, {
    ...PROV,
    book: CHEM,
    english: [english],
    icelandic,
    replaces,
    confirmHouseStyle: true,
  });
const inflect = (text, forms) =>
  db
    .prepare("UPDATE concept_term SET inflections = ? WHERE lang = 'is' AND text = ?")
    .run(JSON.stringify(forms), text);
const look = (q, book = CHEM) => lookupBookTerms(db, book, q);
/** A winner as the lookup returns it. */
const won = (english, icelandic, domain = 'chemistry', alternatives = [], bookEntry = false) => ({
  english,
  icelandic,
  alternatives,
  domain,
  bookEntry,
  tied: [],
});
const pairs = (q, book = CHEM) => look(q, book).map((t) => [t.english, t.icelandic]);

beforeAll(() => {
  db = freshMigratedDb().db;
});
afterAll(() => db.close());
beforeEach(() => {
  // The layer tables have no foreign keys (migration 058): clear them before the concepts.
  db.exec('DELETE FROM book_glossary_change');
  db.exec('DELETE FROM book_glossary_exclusion');
  db.exec('DELETE FROM book_glossary_entry');
  db.exec('DELETE FROM book_term_preference');
  db.exec('DELETE FROM concept_term');
  db.exec('DELETE FROM concept');
});

describe("§C237: the editor's term lookup answers from the book's glossary", () => {
  it('an English query finds the headword and the book’s answer', () => {
    concept('chemistry', 'acid', 'sýra');
    expect(look('aci')).toEqual([won('acid', 'sýra')]);
  });

  it('an Icelandic query finds the headword too', () => {
    concept('chemistry', 'acid', 'sýra');
    expect(pairs('sýr')).toEqual([['acid', 'sýra']]);
  });

  it('a headword the book excludes is not offered', () => {
    concept('physics', 'function', 'fall');
    expect(pairs('funct')).toEqual([['function', 'fall']]); // control: physics answers in chemistry
    exclude('function');
    expect(look('funct')).toEqual([]);
  });

  it('a book entry is offered, and the row it replaced is not', () => {
    const old = concept('chemistry', 'magnesium', 'magnesín');
    expect(pairs('magnes')).toEqual([['magnesium', 'magnesín']]); // control: the row before the entry
    entry('magnesium', 'magnesíum', [old]);
    const found = look('magnes');
    expect(found.map((t) => [t.english, t.icelandic, t.bookEntry])).toEqual([
      ['magnesium', 'magnesíum', true],
    ]);
    expect(JSON.stringify(found)).not.toContain('magnesín');
  });

  it('another book never sees chemistry’s entry', () => {
    entry('xenonite', 'xenonít');
    expect(pairs('xenon')).toEqual([['xenonite', 'xenonít']]); // control: chemistry sees it
    expect(look('xenon', PHYS)).toEqual([]);
  });

  it('the winner’s other Icelandic terms come as alternatives', () => {
    concept('chemistry', 'base', ['basi', 'lútur']);
    expect(look('base')).toEqual([won('base', 'basi', 'chemistry', ['lútur'])]);
  });

  it('exact matches come before prefixes, and prefixes before the rest', () => {
    concept('chemistry', 'nonacid', 'ósýra');
    concept('chemistry', 'acidity', 'sýrustig');
    concept('chemistry', 'acid', 'sýra');
    expect(look('acid').map((t) => t.english)).toEqual(['acid', 'acidity', 'nonacid']);
  });

  it('a wildcard in the query is matched as itself', () => {
    concept('chemistry', 'acid', 'sýra');
    expect(look('a%d')).toEqual([]);
    expect(look('a_id')).toEqual([]);
  });

  it('an inflected Icelandic form finds the headword', () => {
    concept('chemistry', 'acid', 'sýra');
    expect(look('sýru')).toEqual([]); // control: no inflections stored yet
    inflect('sýra', ['sýru', 'sýrur']);
    expect(pairs('sýru')).toEqual([['acid', 'sýra']]);
  });

  it('typing the word a book entry replaced shows the book’s word', () => {
    const old = concept('chemistry', 'magnesium', 'magnesín');
    entry('magnesium', 'magnesíum', [old]);
    expect(pairs('magnesín')).toEqual([['magnesium', 'magnesíum']]);
  });

  it('a physics answer in chemistry carries its domain', () => {
    concept('physics', 'function', 'fall');
    expect(look('funct')).toEqual([won('function', 'fall', 'physics')]);
  });

  it('a domain outside the book’s chain is not offered', () => {
    concept('mathematics', 'vector', 'vigur');
    expect(look('vect')).toEqual([]);
    concept('physics', 'vector', 'vigur');
    expect(pairs('vect')).toEqual([['vector', 'vigur']]); // control: an in-chain domain answers
  });

  it('a placeholder answer is never offered', () => {
    concept('chemistry', 'widget', '[vantar]');
    expect(look('widg')).toEqual([]);
    concept('chemistry', 'widgets', 'græjur');
    expect(pairs('widg')).toEqual([['widgets', 'græjur']]); // control: a real answer shows
  });

  it('a tie lists the book’s tied answers and picks none', () => {
    concept('chemistry', 'zeolon', 'zeólón');
    concept('chemistry', 'zeolon', 'zeólín');
    expect(look('zeol')).toEqual([
      {
        english: 'zeolon',
        icelandic: null,
        alternatives: [],
        domain: null,
        bookEntry: false,
        tied: [
          { icelandic: 'zeólón', domain: 'chemistry' },
          { icelandic: 'zeólín', domain: 'chemistry' },
        ],
      },
    ]);
  });

  it('candidates that resolve to nothing do not crowd out a real answer', () => {
    for (let i = 0; i < 60; i++) concept('mathematics', `acid${String(i).padStart(2, '0')}`, 'x');
    concept('chemistry', 'acidzz', 'sýrazz');
    expect(pairs('acid')).toEqual([['acidzz', 'sýrazz']]);
  });

  it('returns at most ten headwords', () => {
    for (let i = 0; i < 15; i++) concept('chemistry', `acid${String(i).padStart(2, '0')}`, `s${i}`);
    expect(look('acid')).toHaveLength(10);
  });

  it('a capitalised exact match outranks lower-case prefixes that fill the box', () => {
    for (let i = 0; i < 12; i++)
      concept('chemistry', `kelvin${String(i).padStart(2, '0')}`, `k${i}`);
    concept('chemistry', 'Kelvin', 'hitakvarði'); // an Icelandic form the query does not match
    const found = look('kelvin').map((t) => t.english);
    expect(found).toHaveLength(10);
    expect(found[0]).toBe('Kelvin');
  });

  it('when exact and prefix answers fill the box, the contains scan never runs', () => {
    // The contains scan reads every Icelandic row (it must, for inflections); a common prefix
    // should never pay for it. Measured on a synthetic 70k-concept bank before this split: a
    // two-letter query took 0.6-1.8 s.
    expect(typeof CONTAINS_SQL).toBe('string');
    // Exactly ten: tier 1 runs out as the box fills, so only the check after it keeps tier 2 away.
    for (let i = 0; i < 10; i++) concept('chemistry', `acid${String(i).padStart(2, '0')}`, `s${i}`);
    const prepared = [];
    const spy = new Proxy(db, {
      get(target, key) {
        if (key === 'prepare') return (sql) => (prepared.push(sql), target.prepare(sql));
        const v = target[key];
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
    expect(lookupBookTerms(spy, CHEM, 'acid')).toHaveLength(10);
    expect(prepared).not.toContain(CONTAINS_SQL);
    prepared.length = 0;
    expect(lookupBookTerms(spy, CHEM, 'cid0').length).toBeGreaterThan(0); // control: only contains answers
    expect(prepared).toContain(CONTAINS_SQL);
  });

  it('a short query, an unknown book or no book: nothing', () => {
    concept('chemistry', 'acid', 'sýra');
    expect(look('a')).toEqual([]);
    expect(look('acid', 'no-such-book')).toEqual([]);
    expect(lookupBookTerms(db, '', 'acid')).toEqual([]);
    expect(look('acid')).toHaveLength(1); // control
  });
});

// server/__tests__/houseStyleTerms2026-11-01.test.js
//
// The term-source changes held until after the S tag (2026-11-01), which pins the stores the
// SD3 baseline read:
//   - bonding orbital → tengisvigrúm ([USER] 2026-10-11, kept 2026-10-29), REPLACING the
//     2026-09-19 value bindandi svigrúm that production's concept model holds today;
//   - antibonding orbital → andtengisvigrúm ([USER] 2026-11-01, register item (l));
//   - valence → gildistala with its five compounds ([USER] 2026-10-29), in one change;
//   - the standalone `concentrated` headword removed from the physics tier (the removal
//     script's list, not this file: house style can outrank a row, never remove one).
// Record: docs/decisions/2026-10-29-glossary-ruling-conflicts-resolved.md.
//
// 🔴 freshMigratedDb() has no Íðorðabankinn import, so a resolution test without a seeded
// incumbent passes with nothing to beat. Every ruling below is asserted AGAINST an incumbent.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const conceptResolver = require('../lib/conceptResolver');
const { HOUSE_STYLE_TERMS, HOUSE_STYLE_SOURCE } = require('../lib/houseStyleTerms');
const migration = require('../migrations/051-house-style-terms');
const { REMOVE } = require('../scripts/remove-wrong-sense-headwords');
const { datedRulingHolds, houseValue } = require('./helpers/datedRuling');

/**
 * Each ruled head, its Icelandic, the incumbent it was ruled against, and the newest date its
 * `ruled` stamp carried when this was written. Where production holds a real incumbent it is
 * named (valence → girðitala, Íðorðabankinn chemistry concept 4764); otherwise none was named.
 * DATED (§C295, [USER] 2026-12-05): the rulings are provisional, so `is` and `incumbent` are
 * records; the resolution tests expect whatever the entry holds now, against a competitor of
 * their own.
 */
const RULED = [
  {
    en: 'bonding orbital',
    is: 'tengisvigrúm',
    incumbent: 'bindandi svigrúm',
    domain: 'chemistry',
    date: '2026-10-29',
  },
  {
    en: 'antibonding orbital',
    is: 'andtengisvigrúm',
    incumbent: 'andbindandi svigrúm',
    domain: 'chemistry',
    date: '2026-11-01',
  },
  {
    en: 'valence',
    is: 'gildistala',
    incumbent: 'girðitala',
    domain: 'chemistry',
    date: '2026-10-29',
  },
  {
    en: 'valence electron',
    is: 'gildisrafeind',
    incumbent: '(none)',
    domain: 'chemistry',
    date: '2026-10-29',
  },
  {
    en: 'valence bond',
    is: 'gildistengi',
    incumbent: '(none)',
    domain: 'chemistry',
    date: '2026-10-29',
  },
  {
    en: 'valence band',
    is: 'gildisborði',
    incumbent: '(none)',
    domain: 'chemistry',
    date: '2026-10-29',
  },
  {
    en: 'valence shell',
    is: 'gildishvolf',
    incumbent: '(none)',
    domain: 'chemistry',
    date: '2026-10-29',
  },
  {
    en: 'valence orbital',
    is: 'gildissvigrúm',
    incumbent: '(none)',
    domain: 'chemistry',
    date: '2026-10-29',
  },
];

/** The value 051 enforces for `en` today. */
const house = (en) => houseValue(HOUSE_STYLE_TERMS, en);
/** A competitor of the test's own, so no real reversal can coincide with it (§C295). */
const RIVAL = 'keppinautur-prufa';

let db;
beforeEach(() => {
  ({ db } = freshMigratedDb());
});
afterEach(() => db.close());

const seedCompetitor = (english, icelandic, domain) => {
  const { id } = db
    .prepare(`INSERT INTO concept (domain, collection) VALUES (?, 'IDORD') RETURNING id`)
    .get(domain);
  const ins = db.prepare(
    `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,'idordabanki')`
  );
  ins.run(id, 'en', english, 1);
  ins.run(id, 'is', icelandic, 1);
};

const resolveIn = (book, english) =>
  conceptResolver.resolve(conceptResolver.buildScope(db, book), english);

const houseIcelandicFor = (english) =>
  db
    .prepare(
      `SELECT it.text FROM concept_term et
         JOIN concept_term it ON it.concept_id = et.concept_id AND it.lang='is'
        WHERE et.lang='en' AND et.text=? AND et.source=? ORDER BY it.id`
    )
    .all(english, HOUSE_STYLE_SOURCE)
    .map((r) => r.text);

describe('2026-11-01 house-style changes (after the S tag)', () => {
  it('CONTROL: a seeded competitor wins for an UNRULED head, so the tests below can fail', () => {
    seedCompetitor('some unruled head', 'eitthvað annað', 'chemistry');
    expect(resolveIn('efnafraedi-2e', 'some unruled head').winner?.text).toBe('eitthvað annað');
  });

  for (const r of RULED) {
    it(`${r.en} holds ${r.is}, its ${r.date} ruling, unless a later ruling is recorded`, () => {
      const { ok, message } = datedRulingHolds(HOUSE_STYLE_TERMS, r);
      expect(ok, message).toBe(true);
    });

    it(`${r.en} resolves to its entry's value in chemistry, over a same-domain rival, by the house-style rule`, () => {
      expect(RIVAL).not.toBe(house(r.en));
      seedCompetitor(r.en, RIVAL, r.domain);
      const res = resolveIn('efnafraedi-2e', r.en);
      expect(res.winner?.text).toBe(house(r.en));
      expect(res.reason).toBe('house-style');
    });
  }

  it('REPLACES a stale Icelandic value on the next boot, leaving one value', () => {
    // Until the deploy, production's house-style concept for bonding orbital carried the
    // 2026-09-19 value, bindandi svigrúm. Reproduce that state with a value of the test's own
    // (§C295), then boot again: 051 updates in place, so the old Icelandic row goes.
    const STALE = 'rek-prufa';
    expect(STALE).not.toBe(house('bonding orbital'));
    const conceptId = db
      .prepare(
        `SELECT concept_id AS id FROM concept_term WHERE lang='en' AND text='bonding orbital' AND source=?`
      )
      .get(HOUSE_STYLE_SOURCE).id;
    db.prepare(`UPDATE concept_term SET text=? WHERE concept_id=? AND lang='is'`).run(
      STALE,
      conceptId
    );
    expect(houseIcelandicFor('bonding orbital')).toEqual([STALE]); // control

    migration.up(db);
    expect(houseIcelandicFor('bonding orbital')).toEqual([house('bonding orbital')]);
  });

  it('valence does not reach coordination number, which keeps girðitala', () => {
    // The two Íðorðabankinn rows share girðitala; only valence is overridden.
    seedCompetitor('coordination number', 'girðitala', 'chemistry');
    expect(resolveIn('efnafraedi-2e', 'coordination number').winner?.text).toBe('girðitala');
  });

  it('valence lands WITH its five compounds, never alone', () => {
    // Bare valence is about 18 uses and its compounds about 270; the bare ruling alone would
    // put gildistala where the compound wants gildis-.
    const byEn = new Map(HOUSE_STYLE_TERMS.flatMap((t) => t.en.map((e) => [e, t.is])));
    const valenceHeads = [...byEn.keys()].filter((e) => e.startsWith('valence'));
    expect(valenceHeads.sort()).toEqual(
      [
        'valence',
        'valence band',
        'valence bond',
        'valence electron',
        'valence orbital',
        'valence shell',
      ].sort()
    );
  });

  it('every head this batch adds is a shape the export census can carry (§C187)', () => {
    const ens = new Set(HOUSE_STYLE_TERMS.flatMap((e) => e.en));
    for (const { en } of RULED) {
      expect(en).toMatch(/^[A-Za-z][A-Za-z-]*( [a-z]+)?$/);
      expect(ens.has(en)).toBe(true);
    }
  });

  it('concentrated is REMOVED from the physics tier, not overridden by house style', () => {
    expect(REMOVE).toContainEqual({ english: 'concentrated', domain: 'physics' });
    // House style can only outrank; an entry here would replace megn rather than remove it.
    const ens = new Set(HOUSE_STYLE_TERMS.flatMap((e) => e.en));
    expect(ens.has('concentrated')).toBe(false);
    // Control: only the physics row is named; chemistry has no concentrated concept to hit.
    expect(REMOVE.filter((r) => r.english === 'concentrated')).toHaveLength(1);
  });
});

// server/__tests__/houseStyleTerms2026-09-21.test.js
//
// The six [USER] rulings of 2026-09-21 (glossary-subset audit, questions 1-18;
// nine were answered, four of those needed no concept-model change).
// Record: docs/decisions/2026-09-21-chemistry-terminology-rulings.md.
// ⚠️ `trigonal planar` was REVERSED by [USER] on 2026-10-11 to the stored
// Íðorðabankinn lemma, so its entry is gone and this file pins the reversal.
// Record: docs/decisions/2026-10-11-chemistry-finish-preparation-answers.md.
//
// 🔴 WHY A TEST AT ALL, when the entries are plain data: migration 051 runs on
// EVERY server start, and `failLoudOnMigrationErrors` exit(1)s on a collected
// error — so one malformed row means production never boots again. The schema
// comes from freshMigratedDb() (every real migration, never a hand-enumerated
// subset), so this exercises 051 exactly as a boot does.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const conceptResolver = require('../lib/conceptResolver');
const {
  HOUSE_STYLE_SOURCE,
  HOUSE_STYLE_DOMAIN,
  HOUSE_STYLE_TERMS,
} = require('../lib/houseStyleTerms');
const { datedRulingHolds, houseValue } = require('./helpers/datedRuling');

/**
 * Every ruling that required a concept-model change, and the form it replaces. Each is DATED
 * (§C295, [USER] 2026-12-05): the rulings are provisional, so `is` is the 2026-09-21 value,
 * a record, and the tests below expect whatever the entry holds now.
 */
const RULED = [
  { en: 'hydrocarbon', is: 'vetniskolefni', supersedes: 'vetniskol', wasDomain: 'physics' },
  { en: 'laser', is: 'leysir', supersedes: 'ljósleysir', wasDomain: 'physics' },
  { en: 'steam', is: 'gufa', supersedes: 'vatnsgufa', wasDomain: 'physics' },
  { en: 'electronegative', is: 'rafneikvæður', supersedes: 'rafeindadrægur', wasDomain: 'physics' },
  { en: 'phase transition', is: 'fasabreyting', supersedes: 'hamskipti', wasDomain: 'physics' },
  { en: 'carbon monoxide', is: 'kolmónoxíð', supersedes: 'koleinoxíð', wasDomain: 'biology' },
  { en: 'submerged', is: 'á kafi', supersedes: 'í kafi', wasDomain: 'biology' },
].map((r) => ({ ...r, date: '2026-09-21' }));

/** The value 051 enforces for `en` today. */
const house = (en) => houseValue(HOUSE_STYLE_TERMS, en);
/** A competitor of the test's own, so no real reversal can coincide with it (§C295). */
const RIVAL = 'keppinautur-prufa';

/** Ruled 2026-09-21 but needing NO entry: the stored lemma was already right. */
const ALREADY_CORRECT = ['porous', 'complementary color', 'square planar', 'decay'];
/** Ruled-or-discussed 2026-09-21 and deliberately HELD off the wire. */
const HELD = ['substituted', 'fissionable', 'fissile', 'radioactive material'];
/**
 * Ruled 2026-09-21 WITH an entry, then reversed by [USER] on 2026-10-11 to the
 * stored lemma (`þríhyrningslaga flatt`, the official chemistry glossary's form).
 * Matching the stored lemma means NO entry, the same rule as ALREADY_CORRECT.
 */
const REVERSED_TO_STORED = ['trigonal planar'];

let db;
beforeEach(() => {
  ({ db } = freshMigratedDb());
});
afterEach(() => db.close());

const houseIcelandicFor = (en) =>
  db
    .prepare(
      `SELECT t2.text FROM concept_term t1
         JOIN concept c ON c.id = t1.concept_id
         JOIN concept_term t2 ON t2.concept_id = c.id
        WHERE t1.lang='en' AND t1.text=? AND t1.source=?
          AND t2.lang='is' AND t2.source=?`
    )
    .get(en, HOUSE_STYLE_SOURCE, HOUSE_STYLE_SOURCE);

describe('2026-09-21 house-style rulings', () => {
  it('migration 051 runs on a fresh DB without throwing', () => {
    // freshMigratedDb() already ran it; reaching here at all is the assertion.
    // A row 051 cannot handle would have exited before this line.
    expect(db.prepare('SELECT COUNT(*) n FROM concept').get().n).toBeGreaterThan(0);
  });

  for (const r of RULED) {
    it(`${r.en} holds ${r.is}, its ${r.date} ruling, unless a later ruling is recorded`, () => {
      const { ok, message } = datedRulingHolds(HOUSE_STYLE_TERMS, r);
      expect(ok, message).toBe(true);
    });

    it(`${r.en} reaches the database as the value its entry holds`, () => {
      expect(houseIcelandicFor(r.en)?.text).toBe(house(r.en));
    });
  }

  it('every ruled concept is filed under the domain that outranks the row it supersedes', () => {
    // All six superseded rows sit in physics or biology. BOOK_DOMAIN_PRIORITY
    // for efnafraedi-2e is ['chemistry','physics','biology'], so filing the
    // house concept under `chemistry` is what makes it win — non-destructively,
    // with the Íðorðabankinn row left untouched.
    const { BOOK_DOMAIN_PRIORITY } = require('../lib/domains');
    const chain = BOOK_DOMAIN_PRIORITY['efnafraedi-2e'];
    for (const r of RULED) {
      expect(chain.indexOf(HOUSE_STYLE_DOMAIN)).toBeLessThan(chain.indexOf(r.wasDomain));
    }
  });

  it('CONTROL: a headword with no house-style ruling has no house-style concept', () => {
    // Without this, every assertion above would pass just as well against a
    // query that matches anything, or a migration that seeds the whole glossary.
    expect(houseIcelandicFor('carbohydrate')).toBeUndefined();
  });

  // ───────────────────────────────────────────────────────────────────────
  // Second batch. `submerged` behaves like the six above (incumbent in
  // `biology`, so domain priority decides). `trigonal planar` was the one
  // SAME-domain case: its incumbent is a CHEMISTRY row, so it won only by
  // §C164's tie-break. [USER] reversed it on 2026-10-11 to that incumbent, so the
  // tests below pin the REVERSAL: the official row wins on its own, and a
  // database still holding the old house row (production, until the deploy)
  // loses it on the next boot. §C164 itself stays pinned by a real entry,
  // `bent` (houseStyleTerms2026-09-27.test.js), and by conceptResolverResolve.
  //
  // 🔴 THE COMPETITOR MUST BE SEEDED OR THESE ASSERTIONS ARE VACUOUS.
  // freshMigratedDb() has no Íðorðabankinn import, so an "it outranks the
  // incumbent" test against an empty concept table passes with no incumbent
  // present — it would prove only that 051 inserted a row.
  // ───────────────────────────────────────────────────────────────────────
  describe('second batch, against SEEDED incumbents', () => {
    const seedCompetitor = (english, icelandic, domain = 'chemistry') => {
      const { id } = db
        .prepare(`INSERT INTO concept (domain, collection) VALUES (?, 'IDORD') RETURNING id`)
        .get(domain);
      const ins = db.prepare(
        `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,'idordabanki')`
      );
      ins.run(id, 'en', english, 1);
      ins.run(id, 'is', icelandic, 1);
      return id;
    };
    const resolveIn = (english) => {
      const scope = conceptResolver.buildScope(db, 'efnafraedi-2e');
      return conceptResolver.resolve(scope, english);
    };

    it('CONTROL: the seeded competitor really is the incumbent when no house row exists', () => {
      // Without this the next assertions cannot distinguish "house style won"
      // from "nothing else was ever there".
      seedCompetitor('some unruled term', 'eitthvað annað');
      const r = resolveIn('some unruled term');
      expect(r.winner?.text).toBe('eitthvað annað');
    });

    it('trigonal planar resolves to the official þríhyrningslaga flatt, with no house row in the race', () => {
      seedCompetitor('trigonal planar', 'þríhyrningslaga flatt');
      const r = resolveIn('trigonal planar');
      expect(r.winner?.text).toBe('þríhyrningslaga flatt');
      // `head-form`, not `house-style`: winning by the tie-break would mean a
      // house concept is still competing.
      expect(r.reason).toBe('head-form');
      expect(houseIcelandicFor('trigonal planar')).toBeUndefined();
    });

    it("a database that still holds the 2026-09-21 house row loses it on the next boot (production's state until the deploy)", () => {
      seedCompetitor('trigonal planar', 'þríhyrningslaga flatt');
      // Re-create the retired concept exactly as 051 wrote it while the entry existed.
      const { id } = db
        .prepare(`INSERT INTO concept (domain, collection) VALUES (?, ?) RETURNING id`)
        .get(HOUSE_STYLE_DOMAIN, HOUSE_STYLE_SOURCE);
      const ins = db.prepare(
        `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,?)`
      );
      ins.run(id, 'en', 'trigonal planar', 1, HOUSE_STYLE_SOURCE);
      ins.run(id, 'is', 'þríhyrnt flatt', 1, HOUSE_STYLE_SOURCE);
      // CONTROL: before the boot the stale row still wins its tie, so the
      // assertions after the boot can fail.
      expect(resolveIn('trigonal planar').winner?.text).toBe('þríhyrnt flatt');

      require('../migrations/051-house-style-terms').up(db); // what every boot runs

      expect(houseIcelandicFor('trigonal planar')).toBeUndefined();
      const r = resolveIn('trigonal planar');
      expect(r.winner?.text).toBe('þríhyrningslaga flatt');
      expect(r.reason).toBe('head-form');
    });

    it('submerged beats a biology incumbent too (production’s was í kafi)', () => {
      expect(RIVAL).not.toBe(house('submerged'));
      seedCompetitor('submerged', RIVAL, 'biology');
      expect(resolveIn('submerged').winner?.text).toBe(house('submerged'));
    });
  });

  it('CONTROL: the four already-correct rulings deliberately added NO entry', () => {
    // carbohydrate, carbohydrates, lone pair and amorphous were ruled on
    // 2026-09-21 and needed no concept-model change — the stored lemma was
    // already right; they only had to ride their chapter's wire. Adding a row
    // for them would be the "forcing a form" case this file forbids.
    const ens = new Set(HOUSE_STYLE_TERMS.flatMap((e) => e.en));
    for (const en of ['carbohydrate', 'carbohydrates', 'lone pair', 'amorphous']) {
      expect(ens.has(en)).toBe(false);
    }
  });

  it('CONTROL: the ALREADY-CORRECT, HELD and REVERSED rulings have no entry', () => {
    // REVERSED_TO_STORED — ruled with an entry, then reversed to the stored lemma
    // (2026-10-11), so the entry was removed and must not come back.
    // ALREADY_CORRECT — the stored lemma is what [USER] ruled, so an entry would
    // be a no-op row to maintain. HELD — substituted is with the committee, and
    // fissionable/fissile/radioactive material are deliberately off the wire, so
    // an entry here would be the opposite of the decision.
    const ens = new Set(HOUSE_STYLE_TERMS.flatMap((e) => e.en));
    for (const en of [...ALREADY_CORRECT, ...HELD, ...REVERSED_TO_STORED]) {
      expect(ens.has(en)).toBe(false);
    }
  });
});

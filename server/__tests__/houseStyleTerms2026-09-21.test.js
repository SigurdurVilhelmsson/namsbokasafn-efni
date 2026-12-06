// server/__tests__/houseStyleTerms2026-09-21.test.js
//
// The six [USER] rulings of 2026-09-21 (glossary-subset audit, questions 1-18;
// nine were answered, four of those needed no concept-model change).
// Record: docs/decisions/2026-09-21-chemistry-terminology-rulings.md.
// ⚠️ `trigonal planar` was REVERSED by [USER] on 2026-10-11 to the stored
// Íðorðabankinn lemma, so its entry is gone. Since 2026-12-06 (§C295 blocker 7, [USER]'s
// P1 answer) the withdrawal is recorded in WITHDRAWN_HOUSE_STYLE_TERMS, and this file pins
// that record; houseStyleTerms.test.js checks that 051 retires every withdrawn head's row.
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
  WITHDRAWN_HOUSE_STYLE_TERMS,
} = require('../lib/houseStyleTerms');
const { datedRulingHolds, houseState, absenceHolds } = require('./helpers/datedRuling');

/**
 * Every ruling that required a concept-model change, and the form it replaces. Each is DATED
 * (§C295, [USER] 2026-12-05): the rulings are provisional, so `is` is the 2026-09-21 value,
 * a record, and the tests below expect whatever the entry holds now, or, once a withdrawal is
 * recorded, no house row at all.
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

/** The ruling `r` now: its entry's value, or recorded as withdrawn. Throws for neither. */
const state = (r) => houseState(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS, r);
/** A competitor of the test's own, so no real reversal can coincide with it (§C295). */
const RIVAL = 'keppinautur-prufa';

/** Ruled 2026-09-21 but needing NO entry: the stored lemma was already right. */
const ALREADY_CORRECT = ['porous', 'complementary color', 'square planar', 'decay'];
/** Ruled-or-discussed 2026-09-21 and deliberately HELD off the wire. */
const HELD = ['substituted', 'fissionable', 'fissile', 'radioactive material'];
/**
 * Ruled 2026-09-21 WITH an entry, then reversed by [USER] on 2026-10-11 to the
 * stored lemma (`þríhyrningslaga flatt`, the official chemistry glossary's form).
 * Matching the stored lemma means NO entry, the same rule as ALREADY_CORRECT, so the
 * entry was withdrawn; WITHDRAWN_HOUSE_STYLE_TERMS records it.
 */
const WITHDRAWN = [{ en: 'trigonal planar', was: 'þríhyrnt flatt', withdrawn: '2026-10-11' }];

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
    it(`${r.en} holds ${r.is}, its ${r.date} ruling, unless a later ruling or a withdrawal is recorded`, () => {
      const { ok, message } = datedRulingHolds(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS, r);
      expect(ok, message).toBe(true);
    });

    it(`${r.en} reaches the database as the value its entry holds, or not at all once withdrawn`, () => {
      const s = state(r);
      expect(houseIcelandicFor(r.en)?.text).toBe(s.inForce ? s.is : undefined);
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
    // A head of the test's own catches the first, and no ruling can ever add an entry for it.
    expect(houseIcelandicFor('engin-regla-prufa')).toBeUndefined();
    // A real glossary head catches the second: carbohydrate is in chemistry's glossary
    // (sykra), and 2026-09-21 ruled it to have no entry. §C295: a later ruling may add one,
    // which lifts this half.
    const carbohydrate = absenceHolds(HOUSE_STYLE_TERMS, {
      en: 'carbohydrate',
      date: '2026-09-21',
    });
    expect(carbohydrate.ok, carbohydrate.message).toBe(true);
    if (!HOUSE_STYLE_TERMS.some((t) => t.en.includes('carbohydrate'))) {
      expect(houseIcelandicFor('carbohydrate')).toBeUndefined();
    }
    // And whatever is ruled, 051 mints house-style heads for the file's entries and nothing
    // else, so a migration that seeds beyond HOUSE_STYLE_TERMS fails here for any head.
    const minted = db
      .prepare(`SELECT DISTINCT text FROM concept_term WHERE lang = 'en' AND source = ?`)
      .all(HOUSE_STYLE_SOURCE)
      .map((r) => r.text);
    expect(minted.sort()).toEqual([...new Set(HOUSE_STYLE_TERMS.flatMap((t) => t.en))].sort());
  });

  // ───────────────────────────────────────────────────────────────────────
  // Second batch. `submerged` behaves like the six above (incumbent in
  // `biology`, so domain priority decides). `trigonal planar` was the one
  // SAME-domain case: its incumbent is a CHEMISTRY row, so it won only by
  // §C164's tie-break. [USER] reversed it on 2026-10-11 to that incumbent, and the
  // entry was withdrawn. Its record is pinned at the end of this file, and
  // houseStyleTerms.test.js checks, for every withdrawn head, that the old house row
  // goes on the next boot and a rival then wins by head-form. §C164 itself stays
  // pinned by a real entry, `bent` (houseStyleTerms2026-09-27.test.js), and by
  // conceptResolverResolve.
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

    it('submerged beats a biology incumbent too (production’s was í kafi), unless withdrawn', () => {
      const s = state(RULED.find((r) => r.en === 'submerged'));
      expect(RIVAL).not.toBe(s.is);
      seedCompetitor('submerged', RIVAL, 'biology');
      const res = resolveIn('submerged');
      // Once withdrawn, no house row is in the race and the rival stands alone.
      if (s.inForce) expect(res.winner?.text).toBe(s.is);
      else expect([res.winner?.text, res.reason]).toEqual([RIVAL, 'head-form']);
    });
  });

  it('CONTROL: the four already-correct rulings deliberately added NO entry, unless a later ruling did', () => {
    // carbohydrate, carbohydrates, lone pair and amorphous were ruled on
    // 2026-09-21 and needed no concept-model change — the stored lemma was
    // already right; they only had to ride their chapter's wire. Adding a row
    // for them would be the "forcing a form" case this file forbids. §C295: having no
    // entry is itself a provisional ruling, so a later ruling may add one.
    for (const en of ['carbohydrate', 'carbohydrates', 'lone pair', 'amorphous']) {
      const { ok, message } = absenceHolds(HOUSE_STYLE_TERMS, { en, date: '2026-09-21' });
      expect(ok, message).toBe(true);
    }
  });

  it('CONTROL: the ALREADY-CORRECT and HELD rulings have no entry, unless a later ruling added one', () => {
    // ALREADY_CORRECT — the stored lemma is what [USER] ruled, so an entry would
    // be a no-op row to maintain. HELD — substituted is with the committee, and
    // fissionable/fissile/radioactive material are deliberately off the wire, so
    // an entry dated 2026-09-21 would be the opposite of the decision.
    for (const en of [...ALREADY_CORRECT, ...HELD]) {
      const { ok, message } = absenceHolds(HOUSE_STYLE_TERMS, { en, date: '2026-09-21' });
      expect(ok, message).toBe(true);
    }
  });

  for (const w of WITHDRAWN) {
    it(`${w.en}: its ${w.withdrawn} withdrawal is recorded, and it has no entry unless a later ruling re-added it`, () => {
      // The withdrawal record is history and stays, even after a re-add (§C295 blocker 7).
      const record = WITHDRAWN_HOUSE_STYLE_TERMS.find(
        (x) => x.en.includes(w.en) && x.withdrawn.startsWith(w.withdrawn)
      );
      expect(record?.was).toBe(w.was);
      const { ok, message } = absenceHolds(HOUSE_STYLE_TERMS, { en: w.en, date: w.withdrawn });
      expect(ok, message).toBe(true);
    });
  }
});

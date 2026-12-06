// server/__tests__/houseStyleTerms2026-09-27.test.js
//
// The [USER] rulings of 2026-09-27 from the chemistry ruling sheet (§C193) that change the
// concept model. Record: docs/decisions/2026-09-27-chemistry-terms-and-titles-ruling-sheet.md.
//
// 🔴 WHY A TEST AT ALL, when the entries are plain data: migration 051 runs on EVERY server
// start and `failLoudOnMigrationErrors` exit(1)s on a collected error — one malformed row and
// production never boots again. freshMigratedDb() runs every real migration, so this
// exercises 051 exactly as a boot does.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const conceptResolver = require('../lib/conceptResolver');
const { HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS } = require('../lib/houseStyleTerms');
const { datedRulingHolds, houseState, absenceHolds } = require('./helpers/datedRuling');

/**
 * Each ruled head, the Icelandic [USER] chose on 2026-09-27, and the production row it was ruled
 * against. DATED (§C295, [USER] 2026-12-05): the rulings are provisional, so `is` and `incumbent`
 * are records; the resolution tests expect whatever the entry holds now, against a competitor of
 * their own, or, once a withdrawal is recorded (blocker 7), that competitor alone.
 */
const RULED = [
  { en: 'radius', is: 'radíus', incumbent: 'geisli', domain: 'physics' },
  { en: 'crystalline', is: 'kristalkenndur', incumbent: 'kristallskenndur', domain: 'physics' },
  { en: 'bent', is: 'boginn', incumbent: 'beygður', domain: 'chemistry' },
  {
    en: 'dimensional analysis',
    is: 'einingagreining',
    incumbent: 'víddargreining',
    domain: 'physics',
  },
  { en: 'abundance', is: 'fjöldahlutfall', incumbent: 'hlutmergð', domain: 'physics' },
  { en: 'absorption', is: 'gleypni', incumbent: 'gleyping', domain: 'physics' },
  { en: 'general anesthetic', is: 'svæfingarlyf', incumbent: 'deyfilyf', domain: 'biology' },
  {
    en: 'molecular compound',
    is: 'sameindaefni',
    incumbent: 'sameindasamband',
    domain: 'chemistry',
  },
].map((r) => ({ ...r, date: '2026-09-27' }));

/** The ruling `r` now: its entry's value, or recorded as withdrawn. Throws for neither. */
const state = (r) => houseState(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS, r);
const ruling = (en) => RULED.find((r) => r.en === en);
/** A competitor of the test's own, so no real reversal can coincide with it (§C295). */
const RIVAL = 'keppinautur-prufa';

let db;
beforeEach(() => {
  ({ db } = freshMigratedDb());
});
afterEach(() => db.close());

// 🔴 freshMigratedDb() has no Íðorðabankinn import, so a resolution test without a seeded
// incumbent passes with nothing to beat. Every ruling below is asserted AGAINST a seeded one,
// in the incumbent's domain.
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

describe('2026-09-27 house-style rulings (chemistry ruling sheet)', () => {
  it('CONTROL: a seeded competitor wins for an UNRULED head, so the tests below can fail', () => {
    seedCompetitor('some unruled head', 'eitthvað annað', 'physics');
    expect(resolveIn('efnafraedi-2e', 'some unruled head').winner?.text).toBe('eitthvað annað');
  });

  for (const r of RULED) {
    it(`${r.en} holds ${r.is}, its ${r.date} ruling, unless a later ruling or a withdrawal is recorded`, () => {
      const { ok, message } = datedRulingHolds(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS, r);
      expect(ok, message).toBe(true);
    });

    it(`${r.en} resolves to its entry's value in chemistry, over a ${r.domain} incumbent (production's: ${r.incumbent}), unless withdrawn`, () => {
      const s = state(r);
      expect(RIVAL).not.toBe(s.is);
      seedCompetitor(r.en, RIVAL, r.domain);
      const res = resolveIn('efnafraedi-2e', r.en);
      // Once withdrawn, no house row is in the race and the rival stands alone.
      if (s.inForce) expect(res.winner?.text).toBe(s.is);
      else expect([res.winner?.text, res.reason]).toEqual([RIVAL, 'head-form']);
    });
  }

  it('bent wins its SAME-domain tie by the house-style rule, not by accident (§C164), unless withdrawn', () => {
    // Production's same-domain incumbent was beygður; the seeded one is the test's own. Once bent
    // is withdrawn there is no tie: the rival stands alone, and §C164 stays pinned by
    // conceptResolverResolve.
    const s = state(ruling('bent'));
    expect(RIVAL).not.toBe(s.is);
    seedCompetitor('bent', RIVAL, 'chemistry');
    const res = resolveIn('efnafraedi-2e', 'bent');
    expect(res.reason).toBe(s.inForce ? 'house-style' : 'head-form');
    expect(res.winner?.text).toBe(s.inForce ? s.is : RIVAL);
  });

  it("a physics incumbent still wins in the PHYSICS book's own scope", () => {
    // The rulings are chemistry's; filing them under chemistry must not reach past physics's
    // own first domain. Production's physics row is geisli; the seeded one is the test's own,
    // so the result cannot agree with the house value by coincidence.
    expect(RIVAL).not.toBe(state(ruling('radius')).is);
    seedCompetitor('radius', RIVAL, 'physics');
    expect(resolveIn('edlisfraedi-2e', 'radius').winner?.text).toBe(RIVAL);
  });

  it('every head this batch adds is a shape the export census can carry (§C187)', () => {
    for (const r of RULED) {
      expect(r.en).toMatch(/^[A-Za-z][A-Za-z-]*( [a-z]+)?$/);
      // In the file, or recorded as withdrawn: houseState throws for a head that is neither.
      expect(state(r).inForce || state(r).withdrawal).toBeTruthy();
    }
  });

  it('CONTROL: terms ruled to KEEP their approved row deliberately got no entry, unless a later ruling added one', () => {
    // anode/cathode/electrode, soluble/insoluble, noble gas … were confirmed as approved on
    // 2026-09-27: editors substitute, the concept model does not change. §C295: having no entry
    // is itself a provisional ruling, so a later ruling may add one.
    for (const en of ['anode', 'cathode', 'electrode', 'soluble', 'insoluble', 'noble gas']) {
      const { ok, message } = absenceHolds(HOUSE_STYLE_TERMS, { en, date: '2026-09-27' });
      expect(ok, message).toBe(true);
    }
  });
});

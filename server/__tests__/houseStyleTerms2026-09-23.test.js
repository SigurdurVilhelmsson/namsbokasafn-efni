// server/__tests__/houseStyleTerms2026-09-23.test.js
//
// The [USER] rulings of 2026-09-23 on organic ch01's pre-buy questions.
// Record: docs/decisions/2026-09-23-organic-ch01-term-rulings.md; the bond forms were
// reverted to singular tengi- the same day: docs/decisions/2026-09-23-bond-terms-singular-tengi.md.
//
// 🔴 WHY A TEST AT ALL, when the entries are plain data: migration 051 runs on
// EVERY server start and `failLoudOnMigrationErrors` exit(1)s on a collected
// error — one malformed row and production never boots again. freshMigratedDb()
// runs every real migration, so this exercises 051 exactly as a boot does.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const conceptResolver = require('../lib/conceptResolver');
const { HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS } = require('../lib/houseStyleTerms');
const { datedRulingHolds, houseState, absenceHolds } = require('./helpers/datedRuling');

/**
 * Each ruled head and the Icelandic [USER] chose on 2026-09-23. DATED (§C295, [USER] 2026-12-05):
 * the rulings are provisional, so `is` is a record and the resolution tests expect whatever the
 * entry holds now, or, once a withdrawal is recorded (blocker 7), no house row.
 */
const RULED = [
  { en: 'line-bond structure', is: 'strikamynd' },
  // Singular tengi-: [USER] ruled the plural first, then reverted it for consistency.
  { en: 'bond angle', is: 'tengihorn' },
  { en: 'bond length', is: 'tengilengd' },
  { en: 'condensed structure', is: 'þéttformúla' },
  { en: 'condensed formula', is: 'þéttformúla' },
].map((r) => ({ ...r, date: '2026-09-23' }));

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

describe('2026-09-23 house-style rulings (organic ch01 pre-buy)', () => {
  for (const r of RULED) {
    it(`${r.en} holds ${r.is}, its ${r.date} ruling, unless a later ruling or a withdrawal is recorded`, () => {
      const { ok, message } = datedRulingHolds(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS, r);
      expect(ok, message).toBe(true);
    });

    it(`${r.en} resolves to the value its entry holds in organic's own scope, or to nothing once withdrawn`, () => {
      // The book the ruling was made for — not merely "a house row exists". Nothing else is
      // seeded, so once the ruling is withdrawn nothing resolves.
      const s = state(r);
      expect(resolveIn('lifraen-efnafraedi', r.en).winner?.text).toBe(s.inForce ? s.is : undefined);
    });
  }

  it('CONTROL: a seeded competitor wins for an UNRULED head, so the next test can fail', () => {
    seedCompetitor('some unruled bond term', 'eitthvað annað', 'chemistry');
    expect(resolveIn('lifraen-efnafraedi', 'some unruled bond term').winner?.text).toBe(
      'eitthvað annað'
    );
  });

  it('the bond rulings beat same-domain rows, as they beat the MINORITY forms the model writes', () => {
    // The committed MT writes tengihorn/tengilengd mostly, and tengishorn /
    // tengisfjarlægð sometimes. Those minority forms are the record; the seeded
    // chemistry-domain competitors are the test's own (§C295), and the house row
    // must win by §C164's tie-break.
    for (const en of ['bond angle', 'bond length']) {
      const s = state(ruling(en));
      expect(RIVAL).not.toBe(s.is);
      seedCompetitor(en, RIVAL, 'chemistry');
      const res = resolveIn('lifraen-efnafraedi', en);
      // Once withdrawn, no house row is in the race and the rival stands alone.
      if (s.inForce) expect(res.winner?.text).toBe(s.is);
      else expect([res.winner?.text, res.reason]).toEqual([RIVAL, 'head-form']);
    }
  });

  it('every head this batch adds is a shape the export census can carry (§C187)', () => {
    // collectSourceEnglish admits single tokens [A-Za-z][A-Za-z-]* and bigrams whose
    // second word is lowercase ASCII — nothing else reaches glossary-unified.json, and
    // `--glossary-only` refuses a head the export lacks. A head outside this shape
    // would be a ruling that can never reach the wire.
    const heads = RULED.map((r) => r.en);
    for (const h of heads) expect(h).toMatch(/^[A-Za-z][A-Za-z-]*( [a-z]+)?$/);
    // …and each is really in the file, or recorded as withdrawn (guards against the list above
    // drifting; houseState throws for a head that is neither).
    for (const r of RULED) expect(state(r).inForce || state(r).withdrawal).toBeTruthy();
  });

  it('CONTROL: `atom` was ruled atóm for organic but deliberately got NO house-style entry, unless a later ruling added one', () => {
    // A house-style row is global to the chemistry domain and reaches 5 of 6 books'
    // chains; the ruling is per book. It belongs in book_term_preference (an editor
    // action on prod), exactly as chemistry's own atom → atóm does — and ch01's buy
    // keeps `atom` off the wire, so the buy does not wait for it. §C295: having no entry is
    // itself a provisional ruling, so a later ruling may add one.
    for (const en of ['atom', 'atomic orbital']) {
      const { ok, message } = absenceHolds(HOUSE_STYLE_TERMS, { en, date: '2026-09-23' });
      expect(ok, message).toBe(true);
    }
  });
});

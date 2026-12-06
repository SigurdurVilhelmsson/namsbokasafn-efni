/**
 * House-style terminology rulings, and the migration that ENFORCES them.
 *
 * 🔴 The enforcement is the point. CLAUDE.md records that a hand SQL edit to a
 * glossary or domain value is silently reverted on the next boot — no error,
 * no log line, and the shrink guard cannot see the regrowth because it
 * measures size. So the ruling lives in a file the code reads, and a migration
 * re-asserts it on every start, exactly as 047 does for BOOK_DOMAIN_PRIORITY.
 *
 * ⚠️ 047's shape — DELETE then re-INSERT — is deliberately NOT copied. It is
 * safe there because book_domain_priority has no dependents. `concept_term` is
 * referenced by `book_term_preference.term_id` ON DELETE CASCADE, so churning
 * either the concept OR its term rows every boot quietly discards an editor's
 * chapter-level preference. 051 matches on the English head form and reconciles
 * the terms IN PLACE — stability has to hold at the row actually referenced,
 * which is the term, not the concept.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const {
  HOUSE_STYLE_TERMS,
  WITHDRAWN_HOUSE_STYLE_TERMS,
  HOUSE_STYLE_DOMAIN,
  HOUSE_STYLE_SOURCE,
} = require('../lib/houseStyleTerms');
const { DOMAIN_SET, BOOK_DOMAIN_PRIORITY } = require('../lib/domains');
const migration = require('../migrations/051-house-style-terms');
const { REVIEW_STATUSES } = require('../../tools/lib/review-status.cjs');
const {
  datedRulingHolds,
  houseState,
  absenceHolds,
  withdrawalConflicts,
  liveFixture,
  houseValue,
} = require('./helpers/datedRuling');

// §C295 blocker 5 ([USER] 2026-12-06): the 051 mechanism tests below hold for ANY entry, so they
// take their fixtures from the entries in force: Celsius and its two-spelling unit phrase while
// those hold, another entry otherwise. Withdrawing the pair (probe W_B, 2026-12-06) turned nine of
// them red when they named Celsius outright.
const BARE = liveFixture(HOUSE_STYLE_TERMS, 'Celsius');
const HEAD = BARE.en[0];
const PHRASE = liveFixture(HOUSE_STYLE_TERMS, 'degree Celsius', (t) => t.en.length >= 2);
const [SPELLING_A, SPELLING_B] = PHRASE.en;

// §C295 ([USER] 2026-12-05): the rulings this file pins, each as DATED: its head, its value, and
// the newest date its `ruled` stamp carried when this was written. One row per head, because the
// block is not one date: Celsius is 2026-09-04, the hybrid family 2026-09-19, and bonding orbital
// was reversed 2026-10-11 and kept 2026-10-29.
const DATED_RULINGS = [
  // Bound to VALUES. A test that only counted entries would pass after someone changed
  // Celsíus back to Selsíus with no ruling recorded.
  { en: 'Celsius', is: 'Celsíus', date: '2026-09-04' },
  { en: 'degree Celsius', is: 'stig á Celsíus', date: '2026-09-04' },
  { en: 'degree centigrade', is: 'stig á Celsíus', date: '2026-09-04' },
  // §C164's family, and ch08's.
  { en: 'resonance', is: 'vok', date: '2026-09-19' },
  { en: 'resonance hybrid', is: 'vokblendingur', date: '2026-09-19' },
  { en: 'Lewis structure', is: 'Lewis-mynd', date: '2026-09-19' },
  // ⚠️ The process and the object are deliberately DIFFERENT stems ([USER] 2026-09-19).
  { en: 'hybridization', is: 'svigrúmablöndun', date: '2026-09-19' },
  { en: 'hybrid orbital', is: 'blendingssvigrúm', date: '2026-09-19' },
  // Reversed to tengisvigrúm ([USER] 2026-10-11, kept 2026-10-29), applied after the S tag.
  { en: 'bonding orbital', is: 'tengisvigrúm', date: '2026-10-29' },
];

let db;
beforeEach(() => {
  ({ db } = freshMigratedDb());
});
afterEach(() => db.close());

const conceptsFor = (en) =>
  db
    .prepare(
      `SELECT c.id, c.domain FROM concept c
         JOIN concept_term t ON t.concept_id = c.id
        WHERE t.lang='en' AND t.text=? AND t.source=?`
    )
    .all(en, HOUSE_STYLE_SOURCE);

const icelandicFor = (en) =>
  db
    .prepare(
      `SELECT it.text FROM concept_term et
         JOIN concept_term it ON it.concept_id = et.concept_id AND it.lang='is'
        WHERE et.lang='en' AND et.text=?
        ORDER BY it.rank ASC, it.id ASC`
    )
    .all(en)
    .map((r) => r.text);

describe('datedRulingHolds — the check every dated house-style test uses (§C295)', () => {
  // Synthetic entries and withdrawals, so these show the check itself can fail and pass, whatever
  // the file holds.
  const ruling = { en: 'probe', is: 'gamalt', date: '2026-09-04' };
  const entry = (is, ruled) => [{ en: ['probe'], is, ruled }];
  const withdrawal = (withdrawn, en = 'probe') => [
    { en: [en], was: 'gamalt', ruled: '2026-09-04 [USER]', withdrawn },
  ];

  it('passes an entry that still holds the dated value', () => {
    expect(datedRulingHolds(entry('gamalt', '2026-09-04 [USER]'), [], ruling).ok).toBe(true);
  });

  it('fails a changed value whose stamp records no later ruling (the accident)', () => {
    const r = datedRulingHolds(entry('nýtt', '2026-09-04 [USER]'), [], ruling);
    expect([r.ok, r.message]).toEqual([false, expect.stringMatching(/records no later ruling/)]);
  });

  it('passes a changed value whose stamp records a later ruling (a reversal)', () => {
    const reversed = entry('nýtt', '2026-09-04 [USER], reversed 2026-12-06 [USER]');
    expect(datedRulingHolds(reversed, [], ruling).ok).toBe(true);
  });

  it('does not count a date on or before the ruling as a later one', () => {
    const r = datedRulingHolds(entry('nýtt', '2026-09-01 [USER], 2026-09-04'), [], ruling);
    expect(r.ok).toBe(false);
  });

  it('passes a missing entry whose withdrawal is recorded after the ruling', () => {
    expect(datedRulingHolds([], withdrawal('2026-12-06 [USER]'), ruling).ok).toBe(true);
  });

  it('fails a missing entry with no withdrawal recorded (the accident), naming the list', () => {
    const r = datedRulingHolds([], [], ruling);
    expect([r.ok, r.message]).toEqual([
      false,
      expect.stringMatching(/WITHDRAWN_HOUSE_STYLE_TERMS/),
    ]);
  });

  it('does not count a withdrawal dated on or before the ruling', () => {
    expect(datedRulingHolds([], withdrawal('2026-09-04 [USER]'), ruling).ok).toBe(false);
  });

  it('does not count a withdrawal of another head', () => {
    expect(datedRulingHolds([], withdrawal('2026-12-06 [USER]', 'other'), ruling).ok).toBe(false);
  });

  it('refuses to run without a withdrawn list, so no caller can forget it', () => {
    const terms = entry('gamalt', '2026-09-04 [USER]');
    expect(() => datedRulingHolds(terms, undefined, ruling)).toThrow(/withdrawn list/);
  });

  it('houseValue reads the entry’s value, and throws for a missing one', () => {
    expect(houseValue(entry('nýtt', '2026-09-04'), 'probe')).toBe('nýtt');
    expect(() => houseValue([], 'probe')).toThrow(/no house-style entry/);
  });
});

describe('houseState — in force, or recorded as withdrawn (§C295 blocker 7)', () => {
  const ruling = { en: 'probe', date: '2026-09-04' };
  const entry = (is, ruled) => [{ en: ['probe'], is, ruled }];
  const withdrawal = (withdrawn) => [
    { en: ['probe'], was: 'gamalt', ruled: '2026-09-04 [USER]', withdrawn },
  ];

  it('gives the value of an entry in force', () => {
    expect(houseState(entry('nýtt', '2026-09-04 [USER]'), [], ruling)).toEqual({
      inForce: true,
      is: 'nýtt',
    });
  });

  it('reports a withdrawal recorded after the ruling', () => {
    const s = houseState([], withdrawal('2026-12-06 [USER]'), ruling);
    expect([s.inForce, s.withdrawal?.withdrawn]).toEqual([false, '2026-12-06 [USER]']);
  });

  it('throws for an entry deleted with no withdrawal recorded (the accident)', () => {
    expect(() => houseState([], [], ruling)).toThrow(/WITHDRAWN_HOUSE_STYLE_TERMS/);
  });

  it('throws for a withdrawal dated on or before the ruling', () => {
    expect(() => houseState([], withdrawal('2026-09-04 [USER]'), ruling)).toThrow(
      /WITHDRAWN_HOUSE_STYLE_TERMS/
    );
  });

  it('refuses to run without a withdrawn list', () => {
    expect(() => houseState(entry('nýtt', '2026-09-04'), undefined, ruling)).toThrow(
      /withdrawn list/
    );
  });
});

describe('absenceHolds — a ruling that deliberately has NO entry (§C295)', () => {
  // Some rulings were made to have no entry (the stored lemma was already right, or the term is
  // held off the wire). That is a ruling too, and a later one may add an entry.
  const ruled = { en: 'probe', date: '2026-09-21' };
  const entry = (ruledStamp) => [{ en: ['probe'], is: 'nýtt', ruled: ruledStamp }];

  it('passes when there is no entry', () => {
    expect(absenceHolds([], ruled).ok).toBe(true);
  });

  it('passes an entry added by a later ruling', () => {
    expect(absenceHolds(entry('2026-12-06 [USER]'), ruled).ok).toBe(true);
  });

  it('fails an entry whose stamp records no later ruling (the accident)', () => {
    const r = absenceHolds(entry('2026-09-21 [USER]'), ruled);
    expect([r.ok, r.message]).toEqual([false, expect.stringMatching(/ruled to have none/)]);
  });

  it('does not count a date before the absence ruling as a later one', () => {
    expect(absenceHolds(entry('2026-09-01 [USER]'), ruled).ok).toBe(false);
  });
});

describe('liveFixture — an entry in force for a test of the MECHANISM, not of a ruling (§C295)', () => {
  // 051's minting, idempotence and drift correction, and the resolver's tie-break, hold for any
  // entry. A test of them names a preferred head for readability, and must keep working when
  // that head is withdrawn, so it falls back to another entry in force with the property it needs.
  const one = { en: ['eitt'], is: 'a', ruled: '2026-09-04 [USER]' };
  const two = { en: ['tvö', 'tvö b'], is: 'b', ruled: '2026-09-04 [USER]' };
  const pref = { en: ['valið'], is: 'c', ruled: '2026-09-04 [USER]' };

  it('returns the preferred head’s entry while it is in force', () => {
    expect(liveFixture([one, pref, two], 'valið')).toBe(pref);
  });

  it('falls back to the first entry in force once the preferred head is gone', () => {
    expect(liveFixture([one, two], 'valið')).toBe(one);
  });

  it('falls back to the first entry with the property the test needs', () => {
    expect(liveFixture([one, two], 'valið', (t) => t.en.length >= 2)).toBe(two);
  });

  it('passes over a preferred entry that lacks the property', () => {
    expect(liveFixture([pref, two], 'valið', (t) => t.en.length >= 2)).toBe(two);
  });

  it('throws when no entry in force qualifies, so a test never runs on nothing', () => {
    expect(() => liveFixture([one], 'valið', (t) => t.en.length >= 2)).toThrow(
      /no house-style entry/
    );
    expect(() => liveFixture([], 'valið')).toThrow(/no house-style entry/);
  });
});

describe('withdrawalConflicts — a head both in force and recorded as withdrawn (§C295)', () => {
  // A withdrawn head may come back: a later ruling re-adds it, and the withdrawal stays as the
  // record. What must not happen is an entry still in force after its own withdrawal.
  const entry = (ruled) => [{ en: ['probe'], is: 'nýtt', ruled }];
  const withdrawals = (...dates) =>
    dates.map((withdrawn) => ({
      en: ['probe'],
      was: 'gamalt',
      ruled: '2026-09-04 [USER]',
      withdrawn,
    }));

  it('reports an entry still in force after its withdrawal', () => {
    expect(withdrawalConflicts(entry('2026-09-04 [USER]'), withdrawals('2026-10-11'))).toEqual([
      'probe',
    ]);
  });

  it('passes a head re-added by a ruling later than its withdrawal', () => {
    const terms = entry('2026-09-04 [USER], re-added 2026-12-06 [USER]');
    expect(withdrawalConflicts(terms, withdrawals('2026-10-11'))).toEqual([]);
  });

  it('reads the NEWEST withdrawal when a head was withdrawn, re-added and withdrawn again', () => {
    const terms = entry('2026-09-04 [USER], re-added 2026-11-01 [USER]');
    expect(withdrawalConflicts(terms, withdrawals('2026-10-11', '2026-12-01'))).toEqual(['probe']);
    expect(withdrawalConflicts(terms, withdrawals('2026-10-11'))).toEqual([]);
  });

  it('passes a withdrawn head that has no entry', () => {
    expect(withdrawalConflicts([], withdrawals('2026-10-11'))).toEqual([]);
  });
});

describe('the withdrawn rulings themselves (WITHDRAWN_HOUSE_STYLE_TERMS, §C295 blocker 7)', () => {
  // [USER] 2026-12-06 (P1, option (a)): a withdrawn ruling is recorded in a second list beside the
  // entries, with its earlier value, its reason, and when and why it was withdrawn. Migration 051
  // reads only HOUSE_STYLE_TERMS, so a withdrawn head has no house concept. The list is history:
  // a record stays after its head is re-added.
  it('every record keeps its earlier value and reason, and when and why it was withdrawn', () => {
    expect(WITHDRAWN_HOUSE_STYLE_TERMS.length).toBeGreaterThan(0); // non-vacuous: history stays
    for (const w of WITHDRAWN_HOUSE_STYLE_TERMS) {
      expect(w.en.length, `${w.was} needs at least one English head form`).toBeGreaterThan(0);
      for (const e of w.en) expect(e.trim()).toBe(e);
      expect(typeof w.was).toBe('string');
      expect(w.was.trim().length).toBeGreaterThan(0);
      expect(w.ruled, `${w.was} must record when it was ruled`).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(w.why.length).toBeGreaterThan(40);
      const [withdrawnOn] = w.withdrawn.match(/\d{4}-\d{2}-\d{2}/) || [];
      expect(withdrawnOn, `${w.was} must record when it was withdrawn`).toBeDefined();
      const ruledDates = w.ruled.match(/\d{4}-\d{2}-\d{2}/g);
      expect(withdrawnOn > ruledDates.sort().at(-1), `${w.was}: withdrawn after it was ruled`).toBe(
        true
      );
      expect(w.withdrawnWhy.length).toBeGreaterThan(40);
    }
  });

  it('no entry is still in force after its own withdrawal (a re-added head records a later ruling)', () => {
    expect(withdrawalConflicts(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS)).toEqual([]);
  });
});

describe('the ruling itself', () => {
  // §C295 ([USER] 2026-12-05): chemistry's wording rulings are provisional, so these pin each
  // DATED ruling, never the value in force. A changed ruling is edited in place: a reversal
  // rewrites `is` and records the new ruling's date in `ruled` (bonding orbital is the worked
  // example). A withdrawn one leaves the list and is recorded in WITHDRAWN_HOUSE_STYLE_TERMS
  // (blocker 7, [USER] 2026-12-06). So while neither is recorded, the entry must still hold the
  // dated value. A value changed or an entry deleted with nothing recorded is an accident, and
  // these catch it.
  for (const r of DATED_RULINGS) {
    it(`${r.en} holds ${r.is}, its ${r.date} ruling, unless a later ruling or a withdrawal is recorded`, () => {
      const { ok, message } = datedRulingHolds(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS, r);
      expect(ok, message).toBe(true);
    });
  }

  it('keeps the NAME and the UNIT PHRASE as separate concepts', () => {
    // Collapsing them breaks one or the other: a bare figure label "Celsius"
    // would render as a phrase, or the phrase would lose "stig á".
    // §C295: either may be withdrawn, which houseState reports; it throws for an entry deleted
    // with nothing recorded. While both hold, they stay two entries with two values.
    const bare = houseState(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS, {
      en: 'Celsius',
      date: '2026-09-04',
    });
    const phrase = houseState(HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS, {
      en: 'degree Celsius',
      date: '2026-09-04',
    });
    if (bare.inForce && phrase.inForce) {
      const entryOf = (en) => HOUSE_STYLE_TERMS.find((t) => t.en.includes(en));
      expect(entryOf('Celsius')).not.toBe(entryOf('degree Celsius'));
      expect(bare.is).not.toBe(phrase.is);
    }
  });

  it('every entry is well formed and carries its authority', () => {
    expect(HOUSE_STYLE_TERMS.length).toBeGreaterThan(0); // non-vacuous
    for (const t of HOUSE_STYLE_TERMS) {
      expect(t.en.length, `${t.is} needs at least one English head form`).toBeGreaterThan(0);
      for (const e of t.en) expect(e.trim()).toBe(e);
      expect(typeof t.is).toBe('string');
      expect(t.is.trim().length).toBeGreaterThan(0);
      // A term whose rationale is lost is a term nobody dares delete.
      expect(t.ruled, `${t.is} must record who ruled it and when`).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(t.why.length).toBeGreaterThan(40);
    }
  });

  // §C295 ([USER] 2026-12-05): each entry says whether a review has confirmed it. A confirmation
  // edits the entry's field and git keeps the old value. Asserts the domain only, never which
  // value an entry holds (design docs/superpowers/specs/2026-12-05-c295-reversible-rulings-design.md §4).
  it('every entry says whether a review has confirmed it (reviewStatus)', () => {
    const bad = HOUSE_STYLE_TERMS.filter((t) => !REVIEW_STATUSES.includes(t.reviewStatus));
    expect(bad.map((t) => t.is)).toEqual([]);
  });

  it('no English head form is claimed twice', () => {
    // Two concepts owning one headword makes resolution order decide silently.
    const all = HOUSE_STYLE_TERMS.flatMap((t) => t.en);
    expect(new Set(all).size).toBe(all.length);
  });

  it('files terms in a real domain that the publishable books prioritise FIRST', () => {
    // Not taxonomy — robustness. First position means a later Íðorðabankinn
    // import of the same English under another domain cannot outrank the ruling
    // in the two books that ship.
    expect(DOMAIN_SET.has(HOUSE_STYLE_DOMAIN)).toBe(true);
    for (const slug of ['efnafraedi-2e', 'lifraen-efnafraedi']) {
      expect(BOOK_DOMAIN_PRIORITY[slug][0], `${slug} must prioritise ${HOUSE_STYLE_DOMAIN}`).toBe(
        HOUSE_STYLE_DOMAIN
      );
    }
  });
});

describe('migration 051 — enforcement', () => {
  it('mints one concept per entry, with its English and Icelandic head forms', () => {
    migration.up(db);
    const [c] = conceptsFor(HEAD);
    expect(c).toBeTruthy();
    expect(c.domain).toBe(HOUSE_STYLE_DOMAIN);
    expect(icelandicFor(HEAD)).toEqual([BARE.is]);
  });

  it('resolves BOTH English spellings of the unit phrase to one Icelandic', () => {
    // The unit phrase while it holds (degree Celsius | degree centigrade), else another entry
    // with two English heads.
    migration.up(db);
    expect(icelandicFor(SPELLING_A)).toEqual([PHRASE.is]);
    expect(icelandicFor(SPELLING_B)).toEqual([PHRASE.is]);
    // ...and they are the SAME concept, not two that happen to agree.
    expect(conceptsFor(SPELLING_A)[0].id).toBe(conceptsFor(SPELLING_B)[0].id);
  });

  it('is IDEMPOTENT and preserves concept ids across boots', () => {
    // 🔴 The property 047's delete-then-insert would break — though concept-id
    // stability is only half of it; see the term-preference test below for the
    // half that actually bit.
    migration.up(db);
    const first = conceptsFor(HEAD)[0].id;
    migration.up(db);
    migration.up(db);
    const after = conceptsFor(HEAD);
    expect(after).toHaveLength(1); // no duplicate concepts
    expect(after[0].id).toBe(first); // and the SAME row
    expect(icelandicFor(HEAD)).toEqual([BARE.is]);
  });

  it("an editor's TERM PREFERENCE survives re-running the migration", () => {
    // 🔴 The property that forced this migration's shape, and it holds at the
    // TERM row rather than the concept: book_term_preference.term_id references
    // concept_term ON DELETE CASCADE. Keeping the concept id stable while
    // replacing its term rows still discards the preference — which is exactly
    // what the first draft did, and what this test caught.
    migration.up(db);
    const conceptId = conceptsFor(HEAD)[0].id;
    const termId = db
      .prepare(`SELECT id FROM concept_term WHERE concept_id=? AND lang='is'`)
      .get(conceptId).id;
    const bookId = db
      .prepare(
        `INSERT INTO registered_books (slug, title_is, registered_by) VALUES (?,?,?) RETURNING id`
      )
      .get(`hs-${Math.random()}`, 'Bók', 't').id;
    db.prepare(
      `INSERT INTO book_term_preference (book_id, chapter, english, term_id) VALUES (?,?,?,?)`
    ).run(bookId, 1, HEAD, termId);

    migration.up(db);
    migration.up(db);

    expect(db.prepare(`SELECT COUNT(*) c FROM book_term_preference`).get().c).toBe(1);
    // ...pointing at the SAME term row, not a re-created one.
    expect(db.prepare(`SELECT term_id FROM book_term_preference`).get().term_id).toBe(termId);
  });

  it('CORRECTS a value that drifted in the database — the revert this exists to prevent', () => {
    // Someone edits the row by hand, or an old import wrote the other spelling (Selsíus).
    // The file is the owner, so the next boot puts it back. §C295: the drift value is the
    // test's own, so no real reversal of the ruling can coincide with it.
    const DRIFT = 'rek-prufa';
    expect(DRIFT).not.toBe(BARE.is);
    migration.up(db);
    const conceptId = conceptsFor(HEAD)[0].id;
    db.prepare(`UPDATE concept_term SET text=? WHERE concept_id=? AND lang='is'`).run(
      DRIFT,
      conceptId
    );
    expect(icelandicFor(HEAD)).toEqual([DRIFT]); // control: the drift really happened

    migration.up(db);
    expect(icelandicFor(HEAD)).toEqual([BARE.is]);
  });

  it('REMOVES a house-style concept that is no longer in the file', () => {
    // Absence from the file must mean "retired", or a deleted ruling would live
    // forever — the exact defect 047 was written to fix in its predecessor.
    migration.up(db);
    const stray = db
      .prepare(`INSERT INTO concept (domain, collection) VALUES (?, ?) RETURNING id`)
      .get(HOUSE_STYLE_DOMAIN, HOUSE_STYLE_SOURCE).id;
    db.prepare(
      `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,?)`
    ).run(stray, 'en', 'retired term', 1, HOUSE_STYLE_SOURCE);
    expect(conceptsFor('retired term')).toHaveLength(1); // control

    migration.up(db);
    expect(conceptsFor('retired term')).toHaveLength(0);
    expect(conceptsFor(HEAD)).toHaveLength(1); // ...and it took nothing else with it
  });

  it('leaves Íðorðabankinn concepts ALONE', () => {
    // 🔴 The non-destructive rule: house style outranks by domain priority; it
    // never edits or deletes an imported concept.
    const imported = db
      .prepare(
        `INSERT INTO concept (domain, idordabanki_id, collection) VALUES (?,?,?) RETURNING id`
      )
      .get('physics', 999001, 'raf').id;
    db.prepare(
      `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,?)`
    ).run(imported, 'en', HEAD, 1, 'idordabanki');
    db.prepare(
      `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,?)`
    ).run(imported, 'is', 'Selsíus', 1, 'idordabanki');

    migration.up(db);

    const still = db.prepare(`SELECT COUNT(*) c FROM concept WHERE id=?`).get(imported).c;
    expect(still, 'the imported concept must survive untouched').toBe(1);
    expect(
      db.prepare(`SELECT text FROM concept_term WHERE concept_id=? AND lang='is'`).get(imported)
        .text
    ).toBe('Selsíus');
    // And ours exists alongside it, in a domain the shipping books rank first.
    expect(conceptsFor(HEAD)).toHaveLength(1);
  });

  // §C295 blocker 7 ([USER] 2026-12-06, P1 (a)): 051 never reads WITHDRAWN_HOUSE_STYLE_TERMS, so a
  // withdrawn head that no later ruling re-added must have no house concept, and a database that
  // still holds the old row loses it on the next boot. One test per such record, driven by the
  // list. ⚠️ The loop may be empty (every withdrawn head re-added): retirement itself stays pinned
  // by the 'retired term' row of the test's own, above.
  const retiredHeads = WITHDRAWN_HOUSE_STYLE_TERMS.filter((w) =>
    w.en.every((en) => !HOUSE_STYLE_TERMS.some((t) => t.en.includes(en)))
  );
  for (const w of retiredHeads) {
    it(`withdrawn ${w.en.join(', ')} (${w.withdrawn}): its old row goes on the next boot, and a rival wins by head-form`, () => {
      const RIVAL = 'keppinautur-prufa';
      expect(RIVAL).not.toBe(w.was);
      for (const en of w.en) {
        const imported = db
          .prepare(`INSERT INTO concept (domain, collection) VALUES (?, 'IDORD') RETURNING id`)
          .get(HOUSE_STYLE_DOMAIN).id;
        const ins = db.prepare(
          `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,?)`
        );
        ins.run(imported, 'en', en, 1, 'idordabanki');
        ins.run(imported, 'is', RIVAL, 1, 'idordabanki');
        // The old house row, exactly as 051 wrote it while the entry was in force.
        const stale = db
          .prepare(`INSERT INTO concept (domain, collection) VALUES (?, ?) RETURNING id`)
          .get(HOUSE_STYLE_DOMAIN, HOUSE_STYLE_SOURCE).id;
        ins.run(stale, 'en', en, 1, HOUSE_STYLE_SOURCE);
        ins.run(stale, 'is', w.was, 1, HOUSE_STYLE_SOURCE);
      }
      // A chemistry book with efnafraedi-2e's domain chain, to resolve in.
      const bookId = db
        .prepare(
          `INSERT INTO registered_books (slug, title_is, registered_by) VALUES (?,?,?) RETURNING id`
        )
        .get('efnafraedi-2e-withdrawn', 'Efnafræði', 't').id;
      for (const [i, d] of BOOK_DOMAIN_PRIORITY['efnafraedi-2e'].entries()) {
        db.prepare(
          `INSERT INTO book_domain_priority (book_id, domain, position) VALUES (?,?,?)`
        ).run(bookId, d, i + 1);
      }
      const conceptResolver = require('../lib/conceptResolver');
      const resolveIn = (en) =>
        conceptResolver.resolve(conceptResolver.buildScope(db, 'efnafraedi-2e-withdrawn'), en);
      // CONTROL: before the boot the stale house row still wins its same-domain tie.
      for (const en of w.en) expect(resolveIn(en).winner?.text).toBe(w.was);

      migration.up(db); // what every boot runs

      for (const en of w.en) {
        expect(conceptsFor(en)).toHaveLength(0);
        const r = resolveIn(en);
        expect([r.winner?.text, r.reason]).toEqual([RIVAL, 'head-form']);
      }
    });
  }

  it('never throws — a migration that throws wedges the boot', () => {
    // migrationRunner calls up() on EVERY start and failLoudOnMigrationErrors
    // exit(1)s on a collected error, so one bad row means the server never
    // boots again. Run it against a database whose concept tables were dropped.
    db.exec('DROP TABLE IF EXISTS book_term_preference; DROP TABLE IF EXISTS concept_term;');
    expect(() => migration.up(db)).not.toThrow();
  });
});

describe('the resolved glossary a book actually gets', () => {
  it('carries the house value (Celsius while it holds) for chemistry — end to end through the real resolver', () => {
    // 🔴 The only assertion that proves the ruling REACHES the MT wire and the
    // render path. Everything above could pass while the resolver filtered it
    // out by scope, which is precisely how a term can exist and do nothing.
    migration.up(db);
    const bookId = db
      .prepare(
        `INSERT INTO registered_books (slug, title_is, registered_by) VALUES (?,?,?) RETURNING id`
      )
      .get('efnafraedi-2e-hs', 'Efnafræði', 't').id;
    for (const [i, d] of BOOK_DOMAIN_PRIORITY['efnafraedi-2e'].entries()) {
      db.prepare(`INSERT INTO book_domain_priority (book_id, domain, position) VALUES (?,?,?)`).run(
        bookId,
        d,
        i + 1
      );
    }
    const { buildResolvedGlossary } = require('../lib/resolvedGlossary');
    const payload = buildResolvedGlossary(db, 'efnafraedi-2e-hs', {
      census: { strings: [HEAD, SPELLING_B], filesRead: 1, root: '/x' },
    });
    const byEn = new Map(payload.terms.map((t) => [t.english, t]));
    expect(byEn.get(HEAD)?.icelandic).toBe(BARE.is);
    expect(byEn.get(SPELLING_B)?.icelandic).toBe(PHRASE.is);
    // status is load-bearing: buildGlossaryMap drops anything not 'approved',
    // so an unstamped term silently leaves English in published math.
    expect(byEn.get(HEAD)?.status).toBe('approved');
  });

  it('carries the house value (resonance while it holds) even when Íðorðabankinn ties it in chemistry (§C164)', () => {
    // 🔴 The prod failure, reproduced: two imported chemistry concepts for
    // `resonance` with different Icelandic made a REAL tie, and 051's house
    // concept joined it instead of ending it. Measured 2026-09-19: the export
    // gained resonance structure/form/hybrid and Lewis structure but NOT
    // resonance, with the tie count unchanged.
    //
    // §C295 ([USER] 2026-12-05): the ruling is provisional, so the expected value is the house
    // entry's, read from the list 051 enforces, and a recorded reversal keeps this green. The
    // tie's two values are synthetic, so no real reversal can coincide with one of them;
    // production's tie was samsvörun against hermun. §C295 blocker 5 ([USER] 2026-12-06): the
    // tie-break is a mechanism, so once resonance is withdrawn another entry in force stands in.
    const TIED = liveFixture(HOUSE_STYLE_TERMS, 'resonance');
    const tiedHead = TIED.en[0];
    const tiedValue = TIED.is;
    const TIE = ['jafntefli-prufa-a', 'jafntefli-prufa-b'];
    // Without this, a tie value equal to the house value would pass for the wrong reason.
    expect(TIE).not.toContain(tiedValue);
    for (const is of TIE) {
      const cid = db
        .prepare(
          `INSERT INTO concept (domain, collection) VALUES ('chemistry', 'idordabanki') RETURNING id`
        )
        .get().id;
      db.prepare(
        `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,?)`
      ).run(cid, 'en', tiedHead, 1, 'idordabanki');
      db.prepare(
        `INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?,?,?,?,?)`
      ).run(cid, 'is', is, 1, 'idordabanki');
    }
    migration.up(db);
    const bookId = db
      .prepare(
        `INSERT INTO registered_books (slug, title_is, registered_by) VALUES (?,?,?) RETURNING id`
      )
      .get('efnafraedi-2e-tie', 'Efnafræði', 't').id;
    for (const [i, d] of BOOK_DOMAIN_PRIORITY['efnafraedi-2e'].entries()) {
      db.prepare(`INSERT INTO book_domain_priority (book_id, domain, position) VALUES (?,?,?)`).run(
        bookId,
        d,
        i + 1
      );
    }
    const { buildResolvedGlossary } = require('../lib/resolvedGlossary');
    const payload = buildResolvedGlossary(db, 'efnafraedi-2e-tie', {
      census: { strings: [tiedHead], filesRead: 1, root: '/x' },
    });
    const t = payload.terms.find((x) => x.english === tiedHead);
    expect(t?.icelandic).toBe(tiedValue);
    expect(payload.stats.ties).toBe(0);
  });
});

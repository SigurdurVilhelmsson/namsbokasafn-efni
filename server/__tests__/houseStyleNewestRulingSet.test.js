// server/__tests__/houseStyleNewestRulingSet.test.js
//
// §C295 (6a), [USER] 2026-12-06, answer (i): every house-style entry agrees with the newest compiled
// ruling set, or records a ruling later than that set (blocker 5's rule). The compiler
// (tools/ai-review/compile-ruling-set.js) does not read houseStyleTerms.js, so a reversal reaches the
// set only through a new amendments file and a recompile; this test notices when that step is missing.
// The set is the one tools/ai-review/newest-ruling-set.js names (§C295 (6d)).
//
// The withdrawn list is checked too, which goes beyond (6a)'s wording: a withdrawal is the other way
// a ruling changes (blocker 7), so the set may not still hold a withdrawn value unless the withdrawal
// is later than the set, or a house-style ruling later than the withdrawal re-added the head (the
// entry check then compares that head).
//
// One direction only: the set holds hundreds of rulings that have no house-style entry, and that is
// expected.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { NEWEST_RULING_SET } from '../../tools/ai-review/newest-ruling-set.js';
import { loadRulingSet } from '../../tools/ai-review/ruling-set.js';
import { normEn } from '../../tools/ai-review/compile-ruling-set.js';
const require = createRequire(import.meta.url);
const { HOUSE_STYLE_TERMS, WITHDRAWN_HOUSE_STYLE_TERMS } = require('../lib/houseStyleTerms');

/** The newest YYYY-MM-DD date in a `ruled` or `withdrawn` stamp, or undefined. */
const newestDate = (stamp) => (String(stamp).match(/\d{4}-\d{2}-\d{2}/g) || []).sort().at(-1);
/** Is the stamp's newest date later than the set's? A stamp with no date is never later. */
const laterThan = (stamp, setDate) => (newestDate(stamp) ?? '') > setDate;

/**
 * Where house-style entries and a compiled set disagree, per English form. Each form is looked up
 * by the compiler's own normEn, because a two-form entry compiles to two rulings, and a lookup that
 * stopped at the first hit would hide the other one drifting. An entry whose newest ruling is later
 * than the set is lifted: the set has not caught up yet.
 * @param {readonly {en: string[], is: string, ruled: string}[]} terms
 * @param {readonly {enNorm: string, is: string}[]} rulings
 * @param {string} setDate YYYY-MM-DD
 * @returns {{ drift: string[], compared: number, lifted: number }}
 */
function entryDrift(terms, rulings, setDate) {
  const byNorm = new Map(rulings.map((r) => [r.enNorm, r]));
  const out = { drift: [], compared: 0, lifted: 0 };
  for (const t of terms) {
    const lift = laterThan(t.ruled, setDate);
    for (const en of t.en) {
      if (lift) {
        out.lifted += 1;
        continue;
      }
      out.compared += 1;
      const r = byNorm.get(normEn(en));
      const head = `${en}: house style ${t.is} (ruled ${t.ruled})`;
      if (!r) out.drift.push(`${head}; the set has no ruling for it`);
      else if (r.is !== t.is) out.drift.push(`${head}; the set has ${r.is}`);
    }
  }
  return out;
}

/**
 * Withdrawn values the set still holds, per English form, compared without case. A withdrawal
 * later than the set is lifted, and so is a form whose house-style entry is ruled later than the
 * withdrawal: a re-added head, as withdrawalConflicts (helpers/datedRuling.js) reads one, which
 * entryDrift compares instead, whatever value it was re-added to.
 * @param {readonly {en: string[], was: string, withdrawn: string}[]} withdrawn
 * @param {readonly {enNorm: string, is: string}[]} rulings
 * @param {string} setDate YYYY-MM-DD
 * @param {readonly {en: string[], ruled: string}[]} terms the house-style entries in force
 * @returns {{ drift: string[], compared: number, lifted: number }}
 */
function withdrawalDrift(withdrawn, rulings, setDate, terms) {
  const byNorm = new Map(rulings.map((r) => [r.enNorm, r]));
  const out = { drift: [], compared: 0, lifted: 0 };
  for (const w of withdrawn) {
    const afterSet = laterThan(w.withdrawn, setDate);
    const withdrawnOn = newestDate(w.withdrawn) ?? '';
    for (const en of w.en) {
      const entry = terms.find((t) => t.en.some((e) => normEn(e) === normEn(en)));
      const readded = entry !== undefined && laterThan(entry.ruled, withdrawnOn);
      if (afterSet || readded) {
        out.lifted += 1;
        continue;
      }
      out.compared += 1;
      const r = byNorm.get(normEn(en));
      if (r && r.is.toLowerCase() === w.was.toLowerCase()) {
        out.drift.push(`${en}: withdrawn ${w.withdrawn}, but the set still has ${r.is}`);
      }
    }
  }
  return out;
}

/** The set's date, from the pointer's file name (the 2026-11-02 set has no amendments of its date). */
const SET_DATE = (NEWEST_RULING_SET.match(/ruling-set-(\d{4}-\d{2}-\d{2})\.json$/) || [])[1];
const REMEDY =
  'a reversal needs a new amendments file, a recompile into a new dated set, then a move of ' +
  'NEWEST_RULING_SET (tools/ai-review/newest-ruling-set.js)';
const formsOf = (list) => list.flatMap((t) => t.en).length;

describe('house style agrees with the newest compiled ruling set (§C295 (6a))', () => {
  const set = loadRulingSet(NEWEST_RULING_SET);

  it("reads the set's date from the pointer's file name", () => {
    // An unread date must fail here, never quietly lift or compare every entry.
    expect(SET_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("CONTROL: a changed value, a missing form and a ruling of the set's own date are reported; a later ruling is lifted", () => {
    const D = '2026-12-05';
    const rulings = [
      { enNorm: 'alpha', is: 'alfa' },
      { enNorm: 'beta form', is: 'beta' },
    ];
    const terms = [
      { en: ['alpha'], is: 'alfa', ruled: '2026-09-01 [X]' },
      { en: ['Beta form', 'beta variant'], is: 'beta', ruled: '2026-09-01 [X]' },
      { en: ['gamma'], is: 'gamma-is', ruled: `${D} [X]` },
      { en: ['delta'], is: 'delta-is', ruled: '2026-09-01 [X], 2026-12-06 [X]' },
    ];
    const r = entryDrift(terms, rulings, D);
    expect(r.drift.map((d) => d.split(':')[0])).toEqual(['beta variant', 'gamma']);
    expect([r.compared, r.lifted]).toEqual([4, 1]);
    const changed = entryDrift(
      [{ en: ['alpha'], is: 'alfi', ruled: '2026-09-01 [X]' }],
      rulings,
      D
    );
    expect(changed.drift).toEqual([
      'alpha: house style alfi (ruled 2026-09-01 [X]); the set has alfa',
    ]);
  });

  it('every house-style entry agrees with the set, form by form, unless ruled later than the set', () => {
    const r = entryDrift(HOUSE_STYLE_TERMS, set.rulings, SET_DATE);
    expect(r.drift, REMEDY).toEqual([]);
    // Every form was compared or lifted, and at least one was compared.
    expect(r.compared + r.lifted).toBe(formsOf(HOUSE_STYLE_TERMS));
    expect(r.compared).toBeGreaterThan(0);
  });

  it('CONTROL: a withdrawn value still in the set is reported unless the withdrawal is later than the set', () => {
    const D = '2026-12-05';
    const rulings = [
      { enNorm: 'alpha', is: 'alfa' },
      { enNorm: 'beta', is: 'nýtt beta' },
    ];
    const withdrawn = [
      { en: ['alpha'], was: 'Alfa', withdrawn: '2026-12-01 [X]' },
      { en: ['beta'], was: 'beta', withdrawn: '2026-12-01 [X]' },
      { en: ['gamma'], was: 'gamma', withdrawn: '2026-12-01 [X]' },
      { en: ['Alpha'], was: 'alfa', withdrawn: '2026-12-06 [X]' },
    ];
    const r = withdrawalDrift(withdrawn, rulings, D, []);
    expect(r.drift.map((d) => d.split(':')[0])).toEqual(['alpha']);
    expect([r.compared, r.lifted]).toEqual([3, 1]);
  });

  // A head re-added by a later ruling (allowed: houseStyleTerms.js keeps the withdrawal record, and
  // withdrawalConflicts reads such a head as re-added) is the entry check's to compare, even when
  // it is re-added to the withdrawn value: otherwise the two checks would demand opposite sets.
  it('CONTROL: a withdrawn head re-added by a house-style ruling later than the withdrawal is lifted; one dated the withdrawal day is not', () => {
    const D = '2026-12-05';
    const rulings = [
      { enNorm: 'alpha', is: 'alfa' },
      { enNorm: 'beta', is: 'beta' },
    ];
    const withdrawn = [
      { en: ['alpha'], was: 'alfa', withdrawn: '2026-10-11 [X]' },
      { en: ['beta'], was: 'beta', withdrawn: '2026-10-11 [X]' },
    ];
    const terms = [
      { en: ['Alpha'], is: 'alfa', ruled: '2026-09-21 [X], 2026-12-01 [X]' },
      { en: ['beta'], is: 'beta', ruled: '2026-10-11 [X]' },
    ];
    const r = withdrawalDrift(withdrawn, rulings, D, terms);
    expect(r.drift.map((d) => d.split(':')[0])).toEqual(['beta']);
    expect([r.compared, r.lifted]).toEqual([1, 1]);
  });

  it('no withdrawn value is still in the set, unless withdrawn later than the set or re-added later than the withdrawal', () => {
    const r = withdrawalDrift(
      WITHDRAWN_HOUSE_STYLE_TERMS,
      set.rulings,
      SET_DATE,
      HOUSE_STYLE_TERMS
    );
    expect(r.drift, REMEDY).toEqual([]);
    expect(r.compared + r.lifted).toBe(formsOf(WITHDRAWN_HOUSE_STYLE_TERMS));
  });
});

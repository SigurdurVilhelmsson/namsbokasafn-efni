/**
 * Dated house-style rulings, for tests (§C295, [USER] 2026-12-05 and 2026-12-06).
 *
 * Chemistry's wording rulings are provisional, so a test of a house-style ruling pins the DATED
 * ruling, never the value in force (CLAUDE.md § Chemistry's wording rulings are provisional).
 * A ruling can change in two ways, and `server/lib/houseStyleTerms.js` records both:
 *   - CHANGED: the entry is edited in place, a new `is` with the new ruling's date in `ruled`
 *     (bonding orbital is the worked example);
 *   - WITHDRAWN: the entry leaves HOUSE_STYLE_TERMS and a record in WITHDRAWN_HOUSE_STYLE_TERMS
 *     keeps its earlier value and reason, and when and why it was withdrawn ([USER]'s P1 answer,
 *     2026-12-06; trigonal planar is the first record). Migration 051 reads only the entries.
 * So an entry must hold its dated value until a later ruling or a later withdrawal is recorded.
 * A value changed, or an entry deleted, with nothing recorded is an accident.
 *
 * Some rulings were made to have NO entry (the stored lemma was already right, or the term is
 * held off the wire). That is a provisional ruling too, and a later ruling may add an entry.
 *
 * Pure functions, and no vitest: `server/` is CommonJS and vitest cannot be `require`d (CLAUDE.md),
 * so each test file calls `expect` on what these return.
 */
'use strict';

const DATE = /\d{4}-\d{2}-\d{2}/g;

/** Every date a `ruled` or `withdrawn` stamp carries. */
const datesIn = (stamp) => (typeof stamp === 'string' && stamp.match(DATE)) || [];

/** The newest date a stamp carries, or undefined. ISO dates sort as strings. */
const newestDate = (stamp) => datesIn(stamp).sort().at(-1);

/** The entry that claims the English head `en`, or undefined. */
function houseEntry(terms, en) {
  return terms.find((t) => t.en.includes(en));
}

/** Every caller passes the withdrawn list, so none can forget it and silently read "absent". */
function requireWithdrawnList(withdrawn) {
  if (!Array.isArray(withdrawn)) {
    throw new TypeError(
      'pass the withdrawn list (WITHDRAWN_HOUSE_STYLE_TERMS, or a fixture) as the second argument'
    );
  }
}

/** The newest withdrawal recorded for `en` and dated after `date`, or undefined. */
function withdrawalAfter(withdrawn, en, date) {
  return withdrawn
    .filter((w) => w.en.includes(en) && (newestDate(w.withdrawn) || '') > date)
    .sort((a, b) => (newestDate(a.withdrawn) < newestDate(b.withdrawn) ? -1 : 1))
    .at(-1);
}

const noRecordMessage = (en, date) =>
  `${en} has no house-style entry, and no withdrawal of it dated after ${date} is recorded. ` +
  `A withdrawn ruling is recorded in WITHDRAWN_HOUSE_STYLE_TERMS (server/lib/houseStyleTerms.js) ` +
  `with its earlier value and reason, and when and why it was withdrawn.`;

/**
 * Does the entry for `ruling.en` still hold the dated value, or record a later ruling, or has a
 * later withdrawal of it been recorded?
 *
 * @param {Array<{en:string[], is:string, ruled:string}>} terms  HOUSE_STYLE_TERMS, or a fixture
 * @param {Array<{en:string[], withdrawn:string}>} withdrawn  WITHDRAWN_HOUSE_STYLE_TERMS, or a fixture
 * @param {{en:string, is:string, date:string}} ruling  the head, its value as ruled, and the newest
 *   date the entry's `ruled` stamp carried when the test was written
 * @returns {{ok:boolean, message:string}}  `message` says what to record when `ok` is false
 */
function datedRulingHolds(terms, withdrawn, ruling) {
  requireWithdrawnList(withdrawn);
  const entry = houseEntry(terms, ruling.en);
  if (!entry) {
    if (withdrawalAfter(withdrawn, ruling.en, ruling.date)) return { ok: true, message: '' };
    return { ok: false, message: noRecordMessage(ruling.en, ruling.date) };
  }
  const later = datesIn(entry.ruled).filter((d) => d > ruling.date);
  if (entry.is === ruling.is || later.length > 0) return { ok: true, message: '' };
  return {
    ok: false,
    message:
      `${ruling.en} is "${entry.is}", not the ${ruling.date} ruling's "${ruling.is}", and its ` +
      `ruled stamp ("${entry.ruled}") records no later ruling. A reversal records the new ` +
      `ruling's date in ruled.`,
  };
}

/**
 * The ruling for `ruling.en` now: in force with its entry's value, or recorded as withdrawn after
 * `ruling.date`. Throws when it is neither (the entry was deleted and nothing was recorded), so a
 * test that branches on the answer can never read an accident as a withdrawal.
 *
 * @param {Array<{en:string[], is:string}>} terms
 * @param {Array<{en:string[], withdrawn:string}>} withdrawn
 * @param {{en:string, date:string}} ruling
 * @returns {{inForce:true, is:string}|{inForce:false, withdrawal:object}}
 */
function houseState(terms, withdrawn, ruling) {
  requireWithdrawnList(withdrawn);
  const entry = houseEntry(terms, ruling.en);
  if (entry) return { inForce: true, is: entry.is };
  const withdrawal = withdrawalAfter(withdrawn, ruling.en, ruling.date);
  if (withdrawal) return { inForce: false, withdrawal };
  throw new Error(noRecordMessage(ruling.en, ruling.date));
}

/**
 * A ruling that deliberately has NO entry: does it still have none, or did a later ruling add one?
 *
 * @param {Array<{en:string[], is:string, ruled:string}>} terms
 * @param {{en:string, date:string}} ruling  the head and the date it was ruled to have no entry
 * @returns {{ok:boolean, message:string}}
 */
function absenceHolds(terms, ruling) {
  const entry = houseEntry(terms, ruling.en);
  if (!entry) return { ok: true, message: '' };
  if (datesIn(entry.ruled).some((d) => d > ruling.date)) return { ok: true, message: '' };
  return {
    ok: false,
    message:
      `${ruling.en} has a house-style entry ("${entry.is}"), but it was ruled to have none on ` +
      `${ruling.date}, and the entry's ruled stamp ("${entry.ruled}") records no later ruling.`,
  };
}

/**
 * Heads that are in force although their newest withdrawal is not older than the entry's newest
 * ruling: an entry left in the file after it was withdrawn. A head re-added by a later ruling is
 * not a conflict; its withdrawal stays as the record.
 *
 * @param {Array<{en:string[], ruled:string}>} terms
 * @param {Array<{en:string[], withdrawn:string}>} withdrawn
 * @returns {string[]}
 */
function withdrawalConflicts(terms, withdrawn) {
  requireWithdrawnList(withdrawn);
  const conflicts = [];
  for (const entry of terms) {
    const ruledOn = newestDate(entry.ruled) || '';
    for (const en of entry.en) {
      const last = withdrawalAfter(withdrawn, en, '');
      if (last && newestDate(last.withdrawn) >= ruledOn) conflicts.push(en);
    }
  }
  return conflicts;
}

/**
 * An entry in force to use as a FIXTURE in a test of a mechanism (051's minting, idempotence,
 * drift correction and retirement; the resolver's tie-break), which holds for any entry: the
 * preferred head's entry while it is in force and has the property, otherwise the first entry
 * that has it. So withdrawing the preferred head does not turn the test red. A test of a RULING
 * uses datedRulingHolds or houseState instead.
 *
 * @param {Array<{en:string[]}>} terms  HOUSE_STYLE_TERMS, or a fixture
 * @param {string} preferred  the head the test is written around
 * @param {(entry:object) => boolean} [ok]  the property the test needs, e.g. two English heads
 * @returns {object}  the entry; throws when none qualifies, so a test never runs on nothing
 */
function liveFixture(terms, preferred, ok = () => true) {
  const p = houseEntry(terms, preferred);
  const entry = p && ok(p) ? p : terms.find(ok);
  if (!entry) {
    throw new Error(
      `no house-style entry in force can serve as this test's fixture (preferred: ${preferred})`
    );
  }
  return entry;
}

/**
 * The value the entry for `en` holds now: what migration 051 enforces, so what the database, the
 * resolver and the export must carry. Throws when there is no entry.
 *
 * @param {Array<{en:string[], is:string}>} terms
 * @param {string} en
 * @returns {string}
 */
function houseValue(terms, en) {
  const entry = houseEntry(terms, en);
  if (!entry) throw new Error(`${en} has no house-style entry`);
  return entry.is;
}

module.exports = {
  datedRulingHolds,
  houseState,
  absenceHolds,
  withdrawalConflicts,
  liveFixture,
  houseValue,
};

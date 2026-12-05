/**
 * Dated house-style rulings, for tests (§C295, [USER] 2026-12-05).
 *
 * Chemistry's wording rulings are provisional, so a test of a house-style ruling pins the DATED
 * ruling, never the value in force (CLAUDE.md § Chemistry's wording rulings are provisional).
 * Entries in `server/lib/houseStyleTerms.js` are edited in place: a reversal rewrites `is` and
 * records the new ruling's date in `ruled` (bonding orbital is the worked example). So an entry
 * must hold its dated value until a later ruling is recorded. A value changed with no later date
 * is an accident.
 *
 * Pure functions, and no vitest: `server/` is CommonJS and vitest cannot be `require`d (CLAUDE.md),
 * so each test file calls `expect` on what these return.
 */
'use strict';

const DATE = /\d{4}-\d{2}-\d{2}/g;

/** The entry that claims the English head `en`, or undefined. */
function houseEntry(terms, en) {
  return terms.find((t) => t.en.includes(en));
}

/**
 * Does the entry for `ruling.en` still hold the dated value, or record a later ruling?
 *
 * @param {Array<{en:string[], is:string, ruled:string}>} terms  HOUSE_STYLE_TERMS, or a fixture
 * @param {{en:string, is:string, date:string}} ruling  the head, its value as ruled, and the newest
 *   date the entry's `ruled` stamp carried when the test was written
 * @returns {{ok:boolean, message:string}}  `message` says what to record when `ok` is false
 */
function datedRulingHolds(terms, ruling) {
  const entry = houseEntry(terms, ruling.en);
  if (!entry) {
    return {
      ok: false,
      message:
        `${ruling.en} has no house-style entry. A ruling withdrawn rather than changed cannot ` +
        `be recorded in houseStyleTerms.js yet (§C295 blocker 7).`,
    };
  }
  const later = (entry.ruled.match(DATE) || []).filter((d) => d > ruling.date);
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
 * The value the entry for `en` holds now: what migration 051 enforces, so what the database, the
 * resolver and the export must carry. Throws when there is no entry.
 *
 * @param {Array<{en:string[], is:string}>} terms
 * @param {string} en
 * @returns {string}
 */
function houseValue(terms, en) {
  const entry = houseEntry(terms, en);
  if (!entry) {
    throw new Error(
      `${en} has no house-style entry (§C295 blocker 7: a withdrawn ruling cannot be recorded yet)`
    );
  }
  return entry.is;
}

module.exports = { datedRulingHolds, houseValue };

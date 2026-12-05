'use strict';
/**
 * review-status — whether a review has confirmed one of chemistry's rulings (§C295).
 *
 * [USER] ruled 2026-12-05 that chemistry's wording rulings are provisional pending human review,
 * that a ruling's status lives as a field in the data, and that it has two values: `provisional`
 * and `confirmed`. Every existing ruling starts provisional; confirming is a new entry, as a
 * reversal is (design docs/superpowers/specs/2026-12-05-c295-reversible-rulings-design.md).
 *
 * It lives in tools/lib as a .cjs because BOTH trees read it: the ruling-set compiler and its
 * validator (tools/ai-review, MIT, ESM) and the server's ruling stores (server/, AGPL, CommonJS),
 * which may not be imported by the tools (root LICENSE, gap E-2). An absent status reads as
 * provisional, never confirmed. Nothing gates on it yet.
 */

/** The two values, in this order. Frozen. */
const REVIEW_STATUSES = Object.freeze(['provisional', 'confirmed']);

module.exports = { REVIEW_STATUSES };

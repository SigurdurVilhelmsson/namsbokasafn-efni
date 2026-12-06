/**
 * math-label-status.js — the review status of each of a book's math-label rulings (§C295 blocker 9).
 *
 * [USER] ruled 2026-12-05 that chemistry's wording rulings are provisional pending human review,
 * that a ruling's status is a field in the data, and that it is `provisional` or `confirmed`
 * (`tools/lib/review-status.cjs`). `math-label-map.json` cannot hold the field inline:
 * `resolveLabel` reads each value as a string. So, on [USER]'s answer to P3 of 2026-12-06 (option
 * (a)), each book's rulings carry it in a second file beside the map, `math-label-status.json`,
 * keyed on the map key, which is already an id. The file namespaces its entries under
 * `mathLabels`. Figure labels carry theirs in a file of their own, `figure-label-status.json`
 * (`tools/lib/figure-label-status.js`).
 *
 * An entry is `{ value, reviewStatus }`. `value` is the map's value the status was given to, byte
 * for byte, so a confirmation cannot silently pass to another wording: when the map's value
 * changes, the entry no longer matches, the report reads the label as provisional, and the check
 * in `tools/__tests__/math-label-status.test.js` fails until the entry is restated.
 *
 * How a ruling changes (the map and this file are edited in place, as `houseStyleTerms.js` is,
 * and git keeps the earlier value and its reason):
 *   - confirming one edits its entry's `reviewStatus` to `confirmed`;
 *   - reversing one changes the map's value and the entry's `value` together, with the entry back
 *     to `provisional`;
 *   - removing or emptying a key in the map removes its entry.
 *
 * Which keys have an entry: those whose own lookup resolves through the map (`mapRulingsInForce`).
 * A pending (empty) key is not a ruling. A short label the short-label default keeps English
 * (`cell → ker`) is not the map's ruling either: readers never see the map's value, and that
 * label's status lives in `RULED_ENGLISH_SHORT_LABELS`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { resolveLabel } from './math-label-substitute.js';
import { REVIEW_STATUSES } from './review-status.cjs';

/** The status file's name, beside `math-label-map.json` in a book's folder. */
export const MATH_LABEL_STATUS_FILE = 'math-label-status.json';

const hasValue = (overlay, key) => typeof overlay[key] === 'string' && overlay[key].trim() !== '';
/** An entry by key, own properties only: a key such as `constructor` must not reach Object's. */
const entryOf = (labels, key) => (Object.hasOwn(labels, key) ? labels[key] : undefined);

/**
 * The map key `resolveLabel` reads for a label: the exact key first, then the lowercase form of a
 * plain word. The same lookup as `resolveLabel`'s overlay step; the corpus test in
 * `math-label-status.test.js` checks that the two agree on every chemistry math token.
 * @param {string} label
 * @param {Record<string,string>} overlay  a book's parsed `math-label-map.json`
 * @returns {string|undefined}
 */
export function overlayKeyFor(label, overlay) {
  if (hasValue(overlay, label)) return label;
  const lower = label.toLowerCase();
  if (/^[A-Za-z][a-z]{2,}$/.test(label) && lower !== label && hasValue(overlay, lower))
    return lower;
  return undefined;
}

/**
 * The map's rulings in force: every key whose own lookup resolves through the map, as a
 * translated value or a self-map. In the map's key order.
 * @param {Record<string,string>} overlay
 * @returns {string[]}
 */
export function mapRulingsInForce(overlay) {
  return Object.keys(overlay).filter(
    (key) => hasValue(overlay, key) && resolveLabel(key, { overlay }).source.startsWith('overlay')
  );
}

/**
 * Check a parsed status file and return its entries. An unknown status, or an entry with no
 * string value, throws: a report must never print a status it cannot read.
 * @param {unknown} doc
 * @returns {Record<string,{value:string, reviewStatus:string}>}
 */
export function readMathLabelStatus(doc) {
  const labels = doc && typeof doc === 'object' ? doc.mathLabels : undefined;
  if (!labels || typeof labels !== 'object' || Array.isArray(labels)) {
    throw new Error(`${MATH_LABEL_STATUS_FILE}: expected a "mathLabels" object`);
  }
  for (const [key, entry] of Object.entries(labels)) {
    if (!entry || typeof entry.value !== 'string') {
      throw new Error(`${MATH_LABEL_STATUS_FILE}: "${key}" needs a string value`);
    }
    if (!REVIEW_STATUSES.includes(entry.reviewStatus)) {
      throw new Error(
        `${MATH_LABEL_STATUS_FILE}: "${key}" has reviewStatus "${entry.reviewStatus}"; ` +
          `expected one of ${REVIEW_STATUSES.join(', ')}`
      );
    }
  }
  return labels;
}

/**
 * Read a book's status file.
 * @param {string} bookDir  e.g. books/efnafraedi-2e
 * @returns {Record<string,{value:string, reviewStatus:string}>|null}  null when the book has none
 */
export function loadMathLabelStatus(bookDir) {
  const file = path.join(bookDir, MATH_LABEL_STATUS_FILE);
  if (!fs.existsSync(file)) return null;
  return readMathLabelStatus(JSON.parse(fs.readFileSync(file, 'utf8')));
}

/**
 * Where a book's status entries and its map disagree, sorted by key: a ruling in force with no
 * entry; an entry recording another value than the map's; an entry for a key the map no longer
 * rules.
 * @param {Record<string,string>} overlay
 * @param {Record<string,{value:string, reviewStatus:string}>} labels
 * @returns {string[]}
 */
export function mathLabelStatusDrift(overlay, labels) {
  const inForce = mapRulingsInForce(overlay);
  const ruled = new Set(inForce);
  const drift = [];
  for (const key of inForce) {
    const entry = entryOf(labels, key);
    if (!entry) {
      drift.push(
        `${key}: the map rules "${overlay[key]}", and the status file has no entry for it`
      );
    } else if (entry.value !== overlay[key]) {
      drift.push(
        `${key}: the map has "${overlay[key]}", the status entry records "${entry.value}" (${entry.reviewStatus})`
      );
    }
  }
  for (const key of Object.keys(labels)) {
    if (!ruled.has(key)) {
      drift.push(`${key}: the status file has an entry, and the map rules nothing for it`);
    }
  }
  return drift.sort();
}

/**
 * The status a report prints for one map key. The entry's own when it records the map's value;
 * otherwise provisional, never confirmed, with a note saying why.
 * @param {string} key
 * @param {Record<string,string>} overlay
 * @param {Record<string,{value:string, reviewStatus:string}>|null} labels  null: no status file
 * @returns {{reviewStatus:string, note:string|null}}
 */
export function mathLabelStatusOf(key, overlay, labels) {
  if (!labels) return { reviewStatus: 'provisional', note: 'no status file' };
  const entry = entryOf(labels, key);
  if (!entry) return { reviewStatus: 'provisional', note: 'no status entry' };
  if (entry.value !== overlay[key]) {
    return { reviewStatus: 'provisional', note: `stale status entry (records "${entry.value}")` };
  }
  return { reviewStatus: entry.reviewStatus, note: null };
}

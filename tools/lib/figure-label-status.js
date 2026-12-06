/**
 * figure-label-status.js — the review status of each figure label [USER] worded (§C295 blocker 9).
 *
 * [USER] ruled 2026-12-05 that chemistry's wording rulings are provisional pending human review,
 * that a ruling's status is a field in the data, and that it is `provisional` or `confirmed`
 * (`tools/lib/review-status.cjs`). On [USER]'s answer to o18 of 2026-12-06 (option (c)), the first
 * figure rulings to carry it are `heldBlockValues` in
 * `experiments/figure-text-translation/figure-text.config.json`: [USER]'s own wording for a label
 * the MT is never sent. The config cannot hold the field inline: each value is a plain string that
 * the config validator and compose.py read as such. So each book's held labels carry it in a file
 * of their own, `figure-label-status.json`, keyed on the figure basename and the block key, which
 * are the table's own keys. The file namespaces its entries under `heldLabels`; the labels [USER]
 * worded straight into sidecars have no entries yet (o18's design step).
 *
 * An entry is `{ value, reviewStatus }`. `value` is the held value the status was given to, byte for
 * byte, so a confirmation cannot silently pass to another wording: when the held value changes, the
 * entry no longer matches, figure-run's report reads the label as provisional, and the check in
 * `tools/__tests__/figure-label-status.test.js` fails until the entry is restated.
 *
 * How a ruling changes (the config and this file are edited in place, and git keeps the earlier
 * value and its reason):
 *   - confirming one edits its entry's `reviewStatus` to `confirmed`;
 *   - reversing one changes the held value and the entry's `value` together, with the entry back to
 *     `provisional` (the held value's own route to a published figure is the config's to state:
 *     see `_heldBlockValues`);
 *   - removing a held value removes its entry.
 *
 * Neither file changes a figure's pixels: this one is read by the report and the test only, and
 * sits outside `renderHash`, `composedVersion` and the composer-table pin.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REVIEW_STATUSES } from './review-status.cjs';

/** The status file's name, in a book's folder. */
export const FIGURE_LABEL_STATUS_FILE = 'figure-label-status.json';

/** An own property only: a key such as `constructor` must not reach Object's. */
const own = (obj, key) => (obj && Object.hasOwn(obj, key) ? obj[key] : undefined);
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * The part of `heldBlockValues` whose figures are in one book. The config is shared by every book;
 * its validator requires each basename to be exactly one book's image.
 * @param {Record<string, Record<string,string>>|undefined} heldBlockValues  the config's table
 * @param {Set<string>} basenames  the book's figure basenames
 * @returns {Record<string, Record<string,string>>}
 */
export function heldValuesForBook(heldBlockValues, basenames) {
  return Object.fromEntries(
    Object.entries(heldBlockValues || {}).filter(([figure]) => basenames.has(figure))
  );
}

/**
 * Check a parsed status file and return its entries. An unknown status, or an entry with no string
 * value, throws: a report must never print a status it cannot read.
 * @param {unknown} doc
 * @returns {Record<string, Record<string,{value:string, reviewStatus:string}>>}
 */
export function readFigureLabelStatus(doc) {
  const labels = isPlainObject(doc) ? doc.heldLabels : undefined;
  if (!isPlainObject(labels)) {
    throw new Error(`${FIGURE_LABEL_STATUS_FILE}: expected a "heldLabels" object`);
  }
  for (const [figure, entries] of Object.entries(labels)) {
    if (!isPlainObject(entries)) {
      throw new Error(`${FIGURE_LABEL_STATUS_FILE}: ${figure} needs an object of block keys`);
    }
    for (const [key, entry] of Object.entries(entries)) {
      if (!entry || typeof entry.value !== 'string') {
        throw new Error(`${FIGURE_LABEL_STATUS_FILE}: ${figure} "${key}" needs a string value`);
      }
      if (!REVIEW_STATUSES.includes(entry.reviewStatus)) {
        throw new Error(
          `${FIGURE_LABEL_STATUS_FILE}: ${figure} "${key}" has reviewStatus "${entry.reviewStatus}"; ` +
            `expected one of ${REVIEW_STATUSES.join(', ')}`
        );
      }
    }
  }
  return labels;
}

/**
 * Read a book's status file.
 * @param {string} bookDir  e.g. books/efnafraedi-2e
 * @returns {Record<string, Record<string,{value:string, reviewStatus:string}>>|null}  null when the
 *   book has none
 */
export function loadFigureLabelStatus(bookDir) {
  const file = path.join(bookDir, FIGURE_LABEL_STATUS_FILE);
  if (!fs.existsSync(file)) return null;
  return readFigureLabelStatus(JSON.parse(fs.readFileSync(file, 'utf8')));
}

/**
 * Where a book's status entries and its held values disagree, sorted: a held value with no entry;
 * an entry recording another value than the held one; an entry for a label no longer held.
 * @param {Record<string, Record<string,string>>} held  the book's part of heldBlockValues
 * @param {Record<string, Record<string,{value:string, reviewStatus:string}>>} labels
 * @returns {string[]}
 */
export function heldLabelStatusDrift(held, labels) {
  const drift = [];
  for (const [figure, values] of Object.entries(held)) {
    for (const [key, value] of Object.entries(values)) {
      const entry = own(own(labels, figure), key);
      if (!entry) {
        drift.push(
          `${figure} "${key}": heldBlockValues holds "${value}", and the status file has no entry for it`
        );
      } else if (entry.value !== value) {
        drift.push(
          `${figure} "${key}": heldBlockValues has "${value}", the status entry records "${entry.value}" (${entry.reviewStatus})`
        );
      }
    }
  }
  for (const [figure, entries] of Object.entries(labels)) {
    for (const key of Object.keys(entries)) {
      if (own(own(held, figure), key) === undefined) {
        drift.push(
          `${figure} "${key}": the status file has an entry, and heldBlockValues holds nothing for it`
        );
      }
    }
  }
  return drift.sort();
}

/**
 * The status a report prints for one held label. The entry's own when it records the held value;
 * otherwise provisional, never confirmed, with a note saying why.
 * @param {string} figure  the figure basename
 * @param {string} key  the block key
 * @param {Record<string, Record<string,string>>|undefined} held  heldBlockValues (whole or one book's)
 * @param {Record<string, Record<string,{value:string, reviewStatus:string}>>|null} labels  null: no
 *   status file
 * @returns {{reviewStatus:string, note:string|null}}
 */
export function heldLabelStatusOf(figure, key, held, labels) {
  if (!labels) return { reviewStatus: 'provisional', note: 'no status file' };
  const entry = own(own(labels, figure), key);
  if (!entry) return { reviewStatus: 'provisional', note: 'no status entry' };
  if (entry.value !== own(own(held, figure), key)) {
    return { reviewStatus: 'provisional', note: `stale status entry (records "${entry.value}")` };
  }
  return { reviewStatus: entry.reviewStatus, note: null };
}

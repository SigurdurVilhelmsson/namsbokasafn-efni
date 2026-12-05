/**
 * R3 item 12 (register split, 2026-12-05): T2 (`source-roundtrip-check.js`) listed at most 4
 * entries per category and said nothing when it dropped the rest, so a reader of the listing
 * could not tell 4 differences from 400. A truncated category now ends with an "… N more" row.
 *
 * `scripts/chemistry-autorun-chapter.sh` counts the detail rows with `^ +(MISSING|ADDED) ` and
 * `^ +(ATTR|TEXT) `, so the existing row shape is pinned and the new row must not match either.
 */
import { describe, it, expect } from 'vitest';
import { detailLines, DETAIL_CAP } from '../source-roundtrip-check.js';

const diff = (over = {}) => ({ missingEl: [], addedEl: [], attrDiff: [], textDiff: [], ...over });
const many = (n, p) => Array.from({ length: n }, (_, i) => `${p}${i}`);
const AUTORUN_ROW = /^ +(MISSING|ADDED|ATTR|TEXT) /;

describe('detailLines', () => {
  it('lists a category under the cap with no extra row', () => {
    expect(detailLines(diff({ missingEl: many(DETAIL_CAP, 'm') }))).toHaveLength(DETAIL_CAP);
  });

  it('ends a truncated category with how many it left out', () => {
    const rows = detailLines(diff({ missingEl: many(DETAIL_CAP + 2, 'm') }));
    expect(rows.at(-1)).toBe('        … 2 more MISSING (use --verbose)');
  });

  it('lists every entry and no "more" row under --verbose', () => {
    expect(detailLines(diff({ textDiff: many(DETAIL_CAP + 5, 't') }), true)).toHaveLength(
      DETAIL_CAP + 5
    );
  });

  it('keeps the detail row shape the autorun script greps for', () => {
    const rows = detailLines(
      diff({ missingEl: ['a'], addedEl: ['b'], attrDiff: ['c'], textDiff: ['d'] })
    );
    expect(rows).toEqual([
      '        MISSING  a',
      '        ADDED    b',
      '        ATTR     c',
      '        TEXT     d',
    ]);
  });

  it('writes the "more" rows so the autorun row count cannot match them', () => {
    const rows = detailLines(
      diff({
        missingEl: many(9, 'm'),
        addedEl: many(9, 'a'),
        attrDiff: many(9, 'r'),
        textDiff: many(9, 't'),
      })
    );
    expect(rows.filter((r) => r.includes(' more ') && AUTORUN_ROW.test(r))).toEqual([]);
  });

  it('still emits one "more" row per truncated category (control for the test above)', () => {
    const rows = detailLines(
      diff({
        missingEl: many(9, 'm'),
        addedEl: many(9, 'a'),
        attrDiff: many(9, 'r'),
        textDiff: many(9, 't'),
      })
    );
    expect(rows.filter((r) => r.includes(' more '))).toHaveLength(4);
  });
});

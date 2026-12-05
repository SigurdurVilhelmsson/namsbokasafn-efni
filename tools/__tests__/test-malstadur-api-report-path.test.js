/**
 * R3 item 5 (register split, 2026-12-05): `test-malstadur-api.js --test <id>` narrowed the RUN
 * but not the REPORT, so a one-test probe rewrote the tracked full-suite
 * `test-results/api-marker-survival.md` (11,922 bytes → 2,080 on 2026-09-02). A narrowed run
 * now writes a file of its own. Importing the tool must not start a paid run, which is why it
 * gained an entry-point guard: this file loading at all is the check for that.
 */
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { reportFileName } from '../test-malstadur-api.js';

const FULL = 'api-marker-survival.md';

describe('reportFileName', () => {
  it('gives a full run the full-suite report', () => {
    expect(reportFileName(null)).toBe(FULL);
  });

  it('treats an empty filter as a full run, as the test filter itself does', () => {
    expect(reportFileName('')).toBe(FULL);
  });

  it('gives a --test run a file named by its filter', () => {
    expect(reportFileName('T1.22')).toBe('api-marker-survival-T1.22.md');
  });

  it('never gives a narrowed run the full-suite name', () => {
    const names = ['T1', 'T1.2', 'T2.1', 'x'].map(reportFileName);
    expect(names.filter((n) => n === FULL)).toEqual([]);
  });

  it('keeps a filter carrying path separators a bare filename', () => {
    const name = reportFileName('../../etc/x');
    expect(path.basename(name)).toBe(name);
  });
});

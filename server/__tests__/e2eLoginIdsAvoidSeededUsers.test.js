/**
 * §C270: no E2E login id computed from the clock may land on a seeded user.
 *
 * Several specs sign in with a provider id computed from the clock, a base plus `Date.now() % M`, so a run gets fresh
 * users. server/e2e/seed-fixture.js seeds editor rows under fixed provider ids. If a computed id equals a seeded one,
 * that spec's user is signed in as the seeded editor: a rare flake in either spec, with nothing wrong in either
 * feature. Found 2026-11-29 for unit-done.spec.js's admin ids (89100–90799, over 90123, 90201, 90202 and 90301), and
 * 2026-11-30 for review-cycle.spec.js's reviewer (80000–89999, over 88001 and 88010).
 *
 * This reads the specs' own source: a clock variable is `const X = Date.now()` or `const X = Date.now() % M`; a computed
 * id is `<base> + X` or `<base> + (X % M)`, the range [base, base + M - 1]. An id built from a clock variable with no
 * modulus anywhere has no bound, and is reported too.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'e2e');

/** The provider ids seed-fixture.js inserts (`.run('<id>'` and `VALUES ('<id>'`). */
function seededIds(source) {
  return [...source.matchAll(/(?:\.run\(|VALUES \()\s*'(\d+)'/g)].map((m) => Number(m[1]));
}

/**
 * Every login id range `source` computes from the clock, and every clock-derived id it cannot bound.
 * @returns {{ ranges: Array<{ base: number, end: number }>, unbounded: number[] }}
 */
function clockRanges(source) {
  const clocks = new Map();
  for (const m of source.matchAll(/const\s+(\w+)\s*=\s*Date\.now\(\)\s*(?:%\s*(\d+))?\s*;/g)) {
    clocks.set(m[1], m[2] ? Number(m[2]) : null);
  }
  const ranges = [];
  const unbounded = [];
  for (const m of source.matchAll(
    /\b(\d{3,7})\s*\+\s*\(?\s*([A-Za-z_]\w*)\s*(?:%\s*(\d+))?\s*\)?/g
  )) {
    if (!clocks.has(m[2])) continue;
    const modulus = m[3] ? Number(m[3]) : clocks.get(m[2]);
    const base = Number(m[1]);
    if (modulus === null) unbounded.push(base);
    else ranges.push({ base, end: base + modulus - 1 });
  }
  return { ranges, unbounded };
}

const specFiles = () =>
  fs
    .readdirSync(E2E_DIR)
    .filter((f) => f.endsWith('.js'))
    .map((f) => ({ name: f, source: fs.readFileSync(path.join(E2E_DIR, f), 'utf8') }));

describe('E2E login ids computed from the clock never land on a seeded user (§C270)', () => {
  const SEEDED = seededIds(fs.readFileSync(path.join(E2E_DIR, 'seed-fixture.js'), 'utf8'));
  const found = specFiles().map(({ name, source }) => ({ name, ...clockRanges(source) }));

  it('control: the seeded ids and the clock-derived ranges are found', () => {
    expect(SEEDED).toEqual(
      expect.arrayContaining([88001, 88010, 90123, 90201, 90202, 90301, 91401])
    );
    const byFile = Object.fromEntries(found.map((f) => [f.name, f.ranges.length]));
    expect(byFile['unit-done.spec.js']).toBe(10);
    expect(byFile['review-cycle.spec.js']).toBe(2);
    expect(found.reduce((n, f) => n + f.ranges.length, 0)).toBeGreaterThanOrEqual(16);
  });

  it('every clock-derived login id has a bound (a modulus)', () => {
    expect(
      found.flatMap((f) =>
        f.unbounded.map((base) => `${f.name}: ${base} + an unbounded clock value`)
      )
    ).toEqual([]);
  });

  it('no clock-derived range contains a seeded provider id', () => {
    const collisions = found.flatMap((f) =>
      f.ranges.flatMap(({ base, end }) =>
        SEEDED.filter((id) => id >= base && id <= end).map(
          (id) => `${f.name}: ${base}–${end} contains ${id}`
        )
      )
    );
    expect(collisions).toEqual([]);
  });

  describe('the reader', () => {
    it('bounds `<base> + RUN` by the modulus on RUN, and `<base> + (RUN_ID % M)` by M', () => {
      const src =
        'const RUN = Date.now() % 1000;\nconst RUN_ID = Date.now();\nlogin(89100 + RUN);\nconst B = 66000 + (RUN_ID % 10000);';
      expect(clockRanges(src)).toEqual({
        ranges: [
          { base: 89100, end: 90099 },
          { base: 66000, end: 75999 },
        ],
        unbounded: [],
      });
    });

    it('reports an id built from a clock variable with no modulus', () => {
      expect(clockRanges('const RUN_ID = Date.now();\nconst A = 5000 + RUN_ID;').unbounded).toEqual(
        [5000]
      );
    });

    it('ignores arithmetic on variables that are not clock values', () => {
      expect(clockRanges('const n = 3;\nconst port = 3000 + n;\nwait(60000 + 5);')).toEqual({
        ranges: [],
        unbounded: [],
      });
    });
  });
});

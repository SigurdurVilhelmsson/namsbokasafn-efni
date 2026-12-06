// tools/__tests__/newest-ruling-set.test.js
//
// §C295 (6d), [USER] 2026-12-06: the term pass stays frozen on the 2026-11-02 set, and the Fable
// trial follows the newest compiled set, named in ONE place that other checks read instead of
// writing the path again. Record: docs/decisions/2026-12-06-term-pass-frozen-fable-trial-follows-newest.md.
//
// A reversal is a new amendments file, then a new compiled set, then a move of the pointer. These
// tests keep the last step from being forgotten: while a compiled set newer than the pointer exists,
// they fail. They say nothing about the term pass's DEFAULT_RULING_SET, because the record rules
// out a check that the two pointers agree.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NEWEST_RULING_SET } from '../ai-review/newest-ruling-set.js';
import { loadRulingSet } from '../ai-review/ruling-set.js';
import { RULING_SET_PATH } from '../../experiments/fable-editor-trial/lib.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RESULTS = 'experiments/terminology-consistency/results';
const POINTER_FILE = 'tools/ai-review/newest-ruling-set.js';

/**
 * The newest dated compiled set under `root`: `<RESULTS>/<date>/ruling-set-<date>.json`, the same
 * date twice. A name without a date (the 2026-10-11 folder's `ruling-set-after-stage1.json`) is not
 * a compiled set of this kind and is skipped.
 * @param {string} root a repository root, or a fixture laid out like one
 * @returns {string | undefined} repo-relative path
 */
function newestDatedSet(root) {
  const found = fs
    .readdirSync(path.join(root, RESULTS))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .map((d) => `${RESULTS}/${d}/ruling-set-${d}.json`)
    .filter((rel) => fs.existsSync(path.join(root, rel)));
  return found.sort().at(-1);
}

describe('NEWEST_RULING_SET, the one pointer to the newest compiled ruling set (§C295 (6d))', () => {
  it('names a dated compiled set that loads', () => {
    expect(NEWEST_RULING_SET).toMatch(
      /^experiments\/terminology-consistency\/results\/(\d{4}-\d{2}-\d{2})\/ruling-set-\1\.json$/
    );
    expect(loadRulingSet(NEWEST_RULING_SET).rulings.length).toBeGreaterThan(0);
  });

  it('names the newest dated set on disk, so a newly compiled set has to move it', () => {
    expect(
      NEWEST_RULING_SET,
      `a newer compiled set exists: point ${POINTER_FILE} at it (the decision record's last step)`
    ).toBe(newestDatedSet(REPO));
  });

  it('CONTROL: the scan picks the latest date and skips a name without one', () => {
    // Without this, the test above would pass just as well with a scan that always returned the
    // pointer's own set.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'newest-ruling-set-'));
    try {
      for (const [d, f] of [
        ['2026-12-05', 'ruling-set-2026-12-05.json'],
        ['2026-12-07', 'ruling-set-2026-12-07.json'],
        ['2026-12-08', 'amendments-2026-12-08.json'],
        ['2026-12-09', 'ruling-set-after-stage1.json'],
      ]) {
        fs.mkdirSync(path.join(tmp, RESULTS, d), { recursive: true });
        fs.writeFileSync(path.join(tmp, RESULTS, d, f), '{}');
      }
      expect(newestDatedSet(tmp)).toBe(`${RESULTS}/2026-12-07/ruling-set-2026-12-07.json`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('is the set the Fable trial sends', () => {
    expect(RULING_SET_PATH).toBe(NEWEST_RULING_SET);
  });

  it('is named in one place: no other non-test code writes the file name of the newest set', () => {
    const base = path.basename(NEWEST_RULING_SET);
    const code = execFileSync(
      'git',
      [
        'ls-files',
        '-z',
        '--cached',
        '--others',
        '--exclude-standard',
        '--',
        'tools',
        'experiments',
        'server',
        'scripts',
      ],
      {
        cwd: REPO,
        encoding: 'utf8',
      }
    )
      .split('\0')
      .filter((f) => /\.[cm]?js$/.test(f) && !f.split('/').includes('__tests__'));
    const naming = code.filter((f) => fs.readFileSync(path.join(REPO, f), 'utf8').includes(base));
    // CONTROL: the scan reads the pointer's own file and finds the name there. Untracked files
    // count too, so a new file that writes the name is caught before it is committed.
    expect(naming).toContain(POINTER_FILE);
    // A test may pin a dated set on purpose; code that wants the current rulings reads the pointer.
    expect(
      naming.filter((f) => f !== POINTER_FILE),
      `read NEWEST_RULING_SET from ${POINTER_FILE} instead of writing ${base}`
    ).toEqual([]);
  });
});

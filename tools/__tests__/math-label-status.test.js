// tools/__tests__/math-label-status.test.js
//
// §C295 blocker 9, P3 (a), [USER] 2026-12-06: the math labels' per-book status file, keyed on the
// label. `math-label-map.json` cannot hold `reviewStatus` inline, because `resolveLabel` reads its
// values as strings, so each ruling's status sits beside it in `math-label-status.json`.
//
// The tests compare the two files with each other and never pin a ruled value, so a reversal made by
// the documented procedure (the map's value and the entry's together, back to provisional) stays
// green (CLAUDE.md § Chemistry's wording rulings are provisional).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MATH_LABEL_STATUS_FILE,
  overlayKeyFor,
  mapRulingsInForce,
  readMathLabelStatus,
  loadMathLabelStatus,
  mathLabelStatusDrift,
  mathLabelStatusOf,
} from '../lib/math-label-status.js';
import { resolveLabel } from '../lib/math-label-substitute.js';
import { chapterMathTokens } from '../lib/chapter-term-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHEMISTRY = path.join(ROOT, 'books', 'efnafraedi-2e');
const readMap = (bookDir) =>
  JSON.parse(fs.readFileSync(path.join(bookDir, 'math-label-map.json'), 'utf8'));
const REMEDY =
  'a change to math-label-map.json changes the entry for that key in math-label-status.json too ' +
  '(a new or changed value starts provisional; a removed or emptied key loses its entry)';

describe('overlayKeyFor: the map key resolveLabel reads', () => {
  const overlay = { rate: 'hraði', 'E°': 'E°x', empty: '', Mixed: 'blandað' };

  it('takes the exact key first', () => {
    expect(overlayKeyFor('rate', overlay)).toBe('rate');
  });

  it("falls back to a word's lowercase form", () => {
    expect(overlayKeyFor('Rate', overlay)).toBe('rate');
  });

  it('never case-folds a label that is not a plain word', () => {
    expect(overlayKeyFor('RATE', overlay)).toBeUndefined();
  });

  it('reads an empty value as no key', () => {
    expect(overlayKeyFor('empty', overlay)).toBeUndefined();
  });

  it('keeps an exact mixed-case key', () => {
    expect(overlayKeyFor('Mixed', overlay)).toBe('Mixed');
  });
});

describe('mapRulingsInForce: the keys whose own lookup resolves through the map', () => {
  // `mol` is allow-listed, so it localises; `cell` is short and not, so the default keeps it English.
  const overlay = {
    'heat of fusion': 'bræðsluvarmi',
    at: 'at',
    cell: 'ker',
    pending: '',
    mol: 'mól',
  };

  it('keeps translated values and self-maps, and leaves out pending keys and short labels the default keeps English', () => {
    expect(mapRulingsInForce(overlay)).toEqual(['heat of fusion', 'at', 'mol']);
  });
});

describe('the status file: reading it', () => {
  const doc = (mathLabels) => ({ about: 'x', mathLabels });

  it('accepts entries with a string value and one of the two statuses', () => {
    const d = doc({ a: { value: 'b', reviewStatus: 'provisional' } });
    expect(readMathLabelStatus(d)).toEqual(d.mathLabels);
  });

  it('refuses an unknown status, naming the key', () => {
    expect(() => readMathLabelStatus(doc({ a: { value: 'b', reviewStatus: 'settled' } }))).toThrow(
      /"a".*reviewStatus/
    );
  });

  it('refuses an entry with no string value', () => {
    expect(() => readMathLabelStatus(doc({ a: { reviewStatus: 'provisional' } }))).toThrow(
      /"a".*value/
    );
  });

  it('refuses a file with no mathLabels object', () => {
    expect(() => readMathLabelStatus({ about: 'x' })).toThrow(/mathLabels/);
  });

  it('reads a book with no file as null', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'math-label-status-'));
    try {
      expect(loadMathLabelStatus(tmp)).toBeNull();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('mathLabelStatusDrift: where the status file and the map disagree', () => {
  const map = { 'heat of fusion': 'bræðsluvarmi', at: 'at', pending: '' };
  const status = {
    'heat of fusion': { value: 'bræðsluvarmi', reviewStatus: 'confirmed' },
    at: { value: 'at', reviewStatus: 'provisional' },
  };

  it('CONTROL: the two in agreement report nothing', () => {
    expect(mathLabelStatusDrift(map, status)).toEqual([]);
  });

  it("reports an entry left on the old value when the map's value changes, so a confirmation cannot carry over", () => {
    const reversed = { ...map, 'heat of fusion': 'bræðsluorka' };
    expect(mathLabelStatusDrift(reversed, status)).toEqual([
      'heat of fusion: the map has "bræðsluorka", the status entry records "bræðsluvarmi" (confirmed)',
    ]);
  });

  it('a reversal by the documented procedure, map and entry together, reports nothing', () => {
    const reversed = { ...map, 'heat of fusion': 'bræðsluorka' };
    const restated = {
      ...status,
      'heat of fusion': { value: 'bræðsluorka', reviewStatus: 'provisional' },
    };
    expect(mathLabelStatusDrift(reversed, restated)).toEqual([]);
  });

  it('reports a ruling in force with no entry', () => {
    expect(mathLabelStatusDrift({ ...map, mass: 'massi' }, status)).toEqual([
      'mass: the map rules "massi", and the status file has no entry for it',
    ]);
  });

  it('reports an entry whose key the map no longer rules, removed or emptied', () => {
    // `at` removed from the map, `heat of fusion` emptied.
    const changed = { 'heat of fusion': '', pending: '' };
    expect(mathLabelStatusDrift(changed, status)).toEqual([
      'at: the status file has an entry, and the map rules nothing for it',
      'heat of fusion: the status file has an entry, and the map rules nothing for it',
    ]);
  });
});

describe('mathLabelStatusOf: the status a report prints for one key', () => {
  const map = { 'heat of fusion': 'bræðsluvarmi' };

  it("is the entry's when the entry records the map's value", () => {
    const status = { 'heat of fusion': { value: 'bræðsluvarmi', reviewStatus: 'confirmed' } };
    expect(mathLabelStatusOf('heat of fusion', map, status)).toEqual({
      reviewStatus: 'confirmed',
      note: null,
    });
  });

  it('is provisional, with a note, when the entry records another value', () => {
    const status = { 'heat of fusion': { value: 'bræðsluorka', reviewStatus: 'confirmed' } };
    expect(mathLabelStatusOf('heat of fusion', map, status)).toEqual({
      reviewStatus: 'provisional',
      note: 'stale status entry (records "bræðsluorka")',
    });
  });

  it('is provisional, with a note, when there is no entry', () => {
    expect(mathLabelStatusOf('heat of fusion', map, {})).toEqual({
      reviewStatus: 'provisional',
      note: 'no status entry',
    });
  });

  it('is provisional, with a note, when the book has no status file', () => {
    expect(mathLabelStatusOf('heat of fusion', map, null)).toEqual({
      reviewStatus: 'provisional',
      note: 'no status file',
    });
  });
});

describe("each book's status file agrees with its map", () => {
  const books = fs
    .readdirSync(path.join(ROOT, 'books'))
    .filter((b) => fs.existsSync(path.join(ROOT, 'books', b, MATH_LABEL_STATUS_FILE)));

  it(`chemistry has ${MATH_LABEL_STATUS_FILE}, with entries`, () => {
    // CONTROL: an absent or empty file would leave the agreement test below nothing to compare.
    expect(books).toContain('efnafraedi-2e');
    expect(Object.keys(loadMathLabelStatus(CHEMISTRY)).length).toBeGreaterThan(0);
  });

  it.each(books)(
    '%s: an entry, recording the current value, for every ruling the map has in force, and none besides',
    (b) => {
      const dir = path.join(ROOT, 'books', b);
      expect(mathLabelStatusDrift(readMap(dir), loadMathLabelStatus(dir)), REMEDY).toEqual([]);
    }
  );
});

describe("overlayKeyFor agrees with resolveLabel on chemistry's math", () => {
  // The report and the status lookup use overlayKeyFor; readers see what resolveLabel decides. Every
  // math token in chemistry's source is checked, so the two cannot drift apart unnoticed.
  const map = readMap(CHEMISTRY);
  const src = path.join(CHEMISTRY, '01-source');
  const labels = new Set(
    fs
      .readdirSync(src)
      .filter((d) => fs.statSync(path.join(src, d)).isDirectory())
      .flatMap((d) => chapterMathTokens(path.join(src, d)).map((t) => t.text))
  );

  it('finds labels the map resolves (CONTROL: the check below has something to compare)', () => {
    const viaMap = [...labels].filter((l) =>
      resolveLabel(l, { overlay: map }).source.startsWith('overlay')
    );
    expect(viaMap.length).toBeGreaterThan(0);
  });

  it('names the key whose value readers see, for every token', () => {
    const disagree = [];
    for (const label of labels) {
      const r = resolveLabel(label, { overlay: map });
      const key = overlayKeyFor(label, map);
      const viaMap = r.source.startsWith('overlay');
      if (viaMap !== (key !== undefined && r.source !== 'english-short-default'))
        disagree.push(`${label}: resolveLabel ${r.source}, overlayKeyFor ${key}`);
      else if (viaMap && r.value !== (r.source === 'overlay-self' ? label : map[key].trim()))
        disagree.push(
          `${label}: resolveLabel "${r.value}", the map's "${key}" holds "${map[key]}"`
        );
    }
    expect(disagree).toEqual([]);
  });
});

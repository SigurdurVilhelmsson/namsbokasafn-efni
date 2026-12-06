// tools/__tests__/figure-label-status.test.js
//
// §C295 blocker 9, [USER]'s answer to o18 (option (c)), 2026-12-06: the review status of each figure
// label [USER] worded in `heldBlockValues`, in a per-book status file keyed on the figure basename and
// the block key. The config cannot hold `reviewStatus` inline: each held value is a plain string that
// the validator and compose.py read as such, and the table is fingerprinted per composer version.
//
// The tests compare the two files with each other and never pin a ruled value, so a reversal made by
// the documented procedure (the held value and the entry's together, back to provisional) stays green
// (CLAUDE.md § Chemistry's wording rulings are provisional).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FIGURE_LABEL_STATUS_FILE,
  heldValuesForBook,
  readFigureLabelStatus,
  loadFigureLabelStatus,
  heldLabelStatusDrift,
  heldLabelStatusOf,
} from '../lib/figure-label-status.js';
import { loadFigureTextConfig } from '../lib/figure-text-config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHEMISTRY = path.join(ROOT, 'books', 'efnafraedi-2e');
/** A book's figure basenames: every image-mapping row's `originalImage`. */
const bookBasenames = (bookDir) =>
  new Set(
    JSON.parse(fs.readFileSync(path.join(bookDir, 'media', 'image-mapping.json'), 'utf8')).map(
      (row) => row.originalImage
    )
  );
const REMEDY =
  'a change to heldBlockValues in figure-text.config.json changes the entry for that figure and ' +
  'block key in figure-label-status.json too (a new or changed value starts provisional; a removed ' +
  'value loses its entry)';

describe('heldValuesForBook: the part of heldBlockValues whose figures are in one book', () => {
  const held = { FIG_A: { k1: 'v1' }, FIG_B: { k2: 'v2' } };

  it("keeps only the book's figures", () => {
    expect(heldValuesForBook(held, new Set(['FIG_A', 'FIG_C']))).toEqual({ FIG_A: { k1: 'v1' } });
  });

  it('reads an absent table as empty', () => {
    expect(heldValuesForBook(undefined, new Set(['FIG_A']))).toEqual({});
  });
});

describe('the status file: reading it', () => {
  const doc = (heldLabels) => ({ about: 'x', heldLabels });

  it('accepts entries with a string value and one of the two statuses', () => {
    const d = doc({ FIG_A: { k1: { value: 'v1', reviewStatus: 'provisional' } } });
    expect(readFigureLabelStatus(d)).toEqual(d.heldLabels);
  });

  it('refuses an unknown status, naming the figure and the key', () => {
    expect(() =>
      readFigureLabelStatus(doc({ FIG_A: { k1: { value: 'v1', reviewStatus: 'settled' } } }))
    ).toThrow(/FIG_A.*"k1".*reviewStatus/);
  });

  it('refuses an entry with no string value', () => {
    expect(() =>
      readFigureLabelStatus(doc({ FIG_A: { k1: { reviewStatus: 'provisional' } } }))
    ).toThrow(/FIG_A.*"k1".*value/);
  });

  it('refuses a figure whose entries are not an object', () => {
    expect(() => readFigureLabelStatus(doc({ FIG_A: ['k1'] }))).toThrow(/FIG_A/);
  });

  it('refuses a file with no heldLabels object', () => {
    expect(() => readFigureLabelStatus({ about: 'x' })).toThrow(/heldLabels/);
  });

  it('reads a book with no file as null', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'figure-label-status-'));
    try {
      expect(loadFigureLabelStatus(tmp)).toBeNull();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('heldLabelStatusDrift: where the status file and heldBlockValues disagree', () => {
  const held = { FIG_A: { 'or|x': 'eða\nx', No: 'Nei' } };
  const status = {
    FIG_A: {
      'or|x': { value: 'eða\nx', reviewStatus: 'confirmed' },
      No: { value: 'Nei', reviewStatus: 'provisional' },
    },
  };

  it('CONTROL: the two in agreement report nothing', () => {
    expect(heldLabelStatusDrift(held, status)).toEqual([]);
  });

  it('reports an entry left on the old value when the held value changes, so a confirmation cannot carry over', () => {
    const reversed = { FIG_A: { ...held.FIG_A, No: 'Ekki' } };
    expect(heldLabelStatusDrift(reversed, status)).toEqual([
      'FIG_A "No": heldBlockValues has "Ekki", the status entry records "Nei" (provisional)',
    ]);
  });

  it('a reversal by the documented procedure, held value and entry together, reports nothing', () => {
    const reversed = { FIG_A: { ...held.FIG_A, 'or|x': 'og\nx' } };
    const restated = {
      FIG_A: { ...status.FIG_A, 'or|x': { value: 'og\nx', reviewStatus: 'provisional' } },
    };
    expect(heldLabelStatusDrift(reversed, restated)).toEqual([]);
  });

  it('reports a held value with no entry, in a figure the file has and in one it has not', () => {
    const more = { FIG_A: { ...held.FIG_A, Yes: 'Já' }, FIG_B: { k: 'v' } };
    expect(heldLabelStatusDrift(more, status)).toEqual([
      'FIG_A "Yes": heldBlockValues holds "Já", and the status file has no entry for it',
      'FIG_B "k": heldBlockValues holds "v", and the status file has no entry for it',
    ]);
  });

  it('reports an entry whose value heldBlockValues no longer holds, a key or a whole figure', () => {
    const changed = { FIG_A: { 'or|x': 'eða\nx' } };
    const extra = { ...status, FIG_Z: { k: { value: 'v', reviewStatus: 'provisional' } } };
    expect(heldLabelStatusDrift(changed, extra)).toEqual([
      'FIG_A "No": the status file has an entry, and heldBlockValues holds nothing for it',
      'FIG_Z "k": the status file has an entry, and heldBlockValues holds nothing for it',
    ]);
  });
});

describe('heldLabelStatusOf: the status a report prints for one held label', () => {
  const held = { FIG_A: { No: 'Nei' } };

  it("is the entry's when the entry records the held value", () => {
    const status = { FIG_A: { No: { value: 'Nei', reviewStatus: 'confirmed' } } };
    expect(heldLabelStatusOf('FIG_A', 'No', held, status)).toEqual({
      reviewStatus: 'confirmed',
      note: null,
    });
  });

  it('is provisional, with a note, when the entry records another value', () => {
    const status = { FIG_A: { No: { value: 'Ekki', reviewStatus: 'confirmed' } } };
    expect(heldLabelStatusOf('FIG_A', 'No', held, status)).toEqual({
      reviewStatus: 'provisional',
      note: 'stale status entry (records "Ekki")',
    });
  });

  it('is provisional, with a note, when there is no entry', () => {
    expect(heldLabelStatusOf('FIG_A', 'No', held, {})).toEqual({
      reviewStatus: 'provisional',
      note: 'no status entry',
    });
  });

  it('is provisional, with a note, when the book has no status file', () => {
    expect(heldLabelStatusOf('FIG_A', 'No', held, null)).toEqual({
      reviewStatus: 'provisional',
      note: 'no status file',
    });
  });

  it('never reads a key such as constructor from Object', () => {
    expect(heldLabelStatusOf('FIG_A', 'constructor', held, { FIG_A: {} })).toEqual({
      reviewStatus: 'provisional',
      note: 'no status entry',
    });
  });
});

describe("each book's status file agrees with heldBlockValues", () => {
  const cfg = loadFigureTextConfig();
  const books = fs
    .readdirSync(path.join(ROOT, 'books'))
    .filter((b) => fs.existsSync(path.join(ROOT, 'books', b, FIGURE_LABEL_STATUS_FILE)));

  it(`chemistry has ${FIGURE_LABEL_STATUS_FILE}, with entries, and heldBlockValues has values for it`, () => {
    // CONTROL: an absent or empty file, or a book whose held values the filter misses, would leave
    // the agreement test below nothing to compare.
    expect(books).toContain('efnafraedi-2e');
    expect(Object.keys(loadFigureLabelStatus(CHEMISTRY)).length).toBeGreaterThan(0);
    expect(
      Object.keys(heldValuesForBook(cfg.heldBlockValues, bookBasenames(CHEMISTRY))).length
    ).toBeGreaterThan(0);
  });

  it.each(books)(
    '%s: an entry, recording the current value, for every held value, and none besides',
    (b) => {
      const dir = path.join(ROOT, 'books', b);
      const held = heldValuesForBook(cfg.heldBlockValues, bookBasenames(dir));
      expect(heldLabelStatusDrift(held, loadFigureLabelStatus(dir)), REMEDY).toEqual([]);
    }
  );

  it('every figure in heldBlockValues belongs to a book with a status file', () => {
    // A held value in a book with no file would print as provisional with "no status file" and be
    // checked by nothing here; this names it.
    const covered = new Set(books.flatMap((b) => [...bookBasenames(path.join(ROOT, 'books', b))]));
    const orphans = Object.keys(cfg.heldBlockValues || {}).filter((f) => !covered.has(f));
    expect(orphans).toEqual([]);
  });
});

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { LAYER_DIRS, FABLE_SCHEMA } from '../lib/mt-layers.js';
import {
  readJson,
  readLayer,
  provenanceHashOffenders,
  tagsWithoutRunOrKey,
  untaggedNotBase,
  beforeHashOffenders,
  afterHashOffenders,
  equalHashOffenders,
  feTextOffenders,
  refusedOffenders,
} from './helpers/fable-layer-checks.js';

const require = createRequire(import.meta.url);
const { listStudyUnits } = require('../../server/lib/studyUnits.js');

const REPO = path.resolve(import.meta.dirname, '..', '..');
const BOOKS_DIR = path.join(REPO, 'books');
const BOOK_DIR = path.join(BOOKS_DIR, 'efnafraedi-2e');
const LAYER = path.join(BOOK_DIR, LAYER_DIRS.fable);
const TRIAL = path.join(REPO, 'experiments', 'fable-editor-trial');

// The per-unit checks live in ./helpers/fable-layer-checks.js, shared with the §C292 composition
// test, which runs them over a unit composed from a chapter run and a segment re-request.
const layer = readLayer(LAYER);
const clean = ({ checked, offenders }) => {
  expect(checked).toBeGreaterThan(0);
  expect(offenders).toEqual([]);
};

describe('the committed 02-mt-fable layer', () => {
  it('has exactly the study units', () => {
    const expected = listStudyUnits({ book: 'efnafraedi-2e', booksDir: BOOKS_DIR })
      .map((u) => u.unit)
      .sort();
    expect(layer.map((u) => u.unit).sort()).toEqual(expected);
  });

  it('has the three files for every unit', () => {
    const missing = layer.flatMap((u) =>
      [u.segmentsFile, u.provenanceFile, u.tagsFile].filter((f) => !fs.existsSync(f))
    );
    expect(layer.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });

  it('has provenance whose file hashes match the files on disk', () => {
    clean(provenanceHashOffenders(layer));
  });

  it('has provenance in the mt-fable/1 format', () => {
    const bad = layer.filter((u) => readJson(u.provenanceFile).format !== FABLE_SCHEMA);
    expect(bad.map((u) => u.unit)).toEqual([]);
    expect(FABLE_SCHEMA).toBe('mt-fable/1');
  });

  it('has no tags line without a run and a requestKey', () => {
    clean(tagsWithoutRunOrKey(layer));
  });

  it('serves the base text for every segment with no tags line', () => {
    clean(untaggedNotBase(layer, BOOK_DIR));
  });

  it('has tags lines whose beforeSha256 is the base body hash at their occurrence', () => {
    clean(beforeHashOffenders(layer, BOOK_DIR));
  });

  it('records as re-requested exactly the ids the selected overlays hold', () => {
    const expected = [];
    for (const [ch, stem] of [
      ['ch08', 'm68744'],
      ['ch21', 'm68852'],
      ['ch21', 'm68856'],
    ]) {
      const overlay = readJson(
        path.join(BOOK_DIR, LAYER_DIRS.selected, ch, `${stem}-selected.json`)
      );
      expected.push(...overlay.entries.map((e) => e.segmentId));
    }
    const actual = layer.flatMap((u) => readJson(u.provenanceFile).rerequested);
    expect(expected).toHaveLength(8);
    expect(actual.sort()).toEqual([...new Set(expected)].sort());
  });

  // Per unit and per row (a whole-unit run's refused rows, less those a segments entry re-requests),
  // so a composed unit counts right; the aggregate below is the control that the runs refused some.
  it('counts as refused, per unit, exactly what its run reports as refused-markers', () => {
    clean(refusedOffenders(layer, readJson(path.join(TRIAL, 'layer-sources.json')), TRIAL));
    const total = layer.reduce((n, u) => n + readJson(u.provenanceFile).counts.refusedMarkers, 0);
    expect(total).toBeGreaterThan(0);
  });

  it("serves, at every tags line, a body whose hash is the line's afterSha256", () => {
    clean(afterHashOffenders(layer));
  });

  it('has no tags line whose before and after hashes are equal', () => {
    clean(equalHashOffenders(layer));
  });

  // A unit composed from its chapter run and a segment re-request (§C292) holds the re-request's
  // fe-layer text at the named occurrences, so the rule is promote's own (expectedFeText).
  it("serves each unit's text byte-identical to its used runs' committed fe-layer files", () => {
    clean(feTextOffenders(layer, TRIAL));
  });
});

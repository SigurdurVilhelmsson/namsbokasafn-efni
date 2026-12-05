/**
 * The 2026-12-05 ruling set: [USER]'s 2026-09-27 title rulings for ch11, 10.6 and 18.12
 * (docs/decisions/2026-09-27-chemistry-terms-and-titles-ruling-sheet.md, the file's record), carried
 * out as three adds on top of the 2026-10-29, 2026-10-30 and 2026-11-01 amendments, for the Fable
 * re-request of register §C292 (design docs/superpowers/specs/2026-12-05-c292-fable-segment-rerequest-design.md
 * §5.1).
 *
 * No format change: three adds. So this file pins only the new artifact; the 2026-11-02 set stays
 * byte-pinned by its own test (ai-review-ruling-senses-2026-11-02.test.js), which is what proves the
 * older set is untouched.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  compileRulingSet,
  readInputs,
  serializeRulingSet,
} from '../ai-review/compile-ruling-set.js';
import { loadRulingSet } from '../ai-review/ruling-set.js';
import { offeredRulings } from '../ai-review/worklist.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = 'experiments/terminology-consistency/results';
const BASE_REL = `${DIR}/2026-10-11/ruling-set-after-stage1.json`;
const EXC_REL = `${DIR}/2026-11-02/scope-exceptions-2026-11-02.json`;
const AMD_RELS = [
  `${DIR}/2026-10-29/amendments-2026-10-29.json`,
  `${DIR}/2026-10-30/amendments-2026-10-30.json`,
  `${DIR}/2026-11-01/amendments-2026-11-01.json`,
  `${DIR}/2026-12-05/amendments-2026-12-05.json`,
];
const SET02_REL = `${DIR}/2026-11-02/ruling-set-2026-11-02.json`;
const SET05_REL = `${DIR}/2026-12-05/ruling-set-2026-12-05.json`;
const RECORD = 'docs/decisions/2026-09-27-chemistry-terms-and-titles-ruling-sheet.md';
const CLI = path.join(REPO, 'tools', 'ai-review', 'compile-ruling-set.js');

/** The three ruled titles, English → the ruled Icelandic (ruling sheet, title table). */
const TITLES = [
  ['Solutions and Colloids', 'Lausnir og svif'],
  ['Lattice Structures in Crystalline Solids', 'Grindargerðir í kristalkenndum fastefnum'],
  [
    'Occurrence, Preparation, and Properties of the Noble Gases',
    'Tilvist, framleiðsla og eiginleikar eðalgastegunda',
  ],
];

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const ruling = (set, enNorm) => set.rulings.find((r) => r.enNorm === enNorm);
const text05 = () => fs.readFileSync(path.join(REPO, SET05_REL), 'utf8');
const set05 = () => JSON.parse(text05());
const set02 = () => JSON.parse(fs.readFileSync(path.join(REPO, SET02_REL), 'utf8'));

describe('the committed 2026-12-05 artifact', () => {
  it('re-compiling the committed inputs reproduces it byte for byte', () => {
    const { base, exceptions, amendments } = readInputs(BASE_REL, EXC_REL, AMD_RELS);
    expect(serializeRulingSet(compileRulingSet(base, exceptions, amendments))).toBe(text05());
  });

  it('loads through the loader', () => {
    expect(loadRulingSet(path.join(REPO, SET05_REL)).rulings.length).toBe(set05().rulings.length);
  });

  it('records its inputs by path and sha256, the four amendments files in date order', () => {
    const ref = (rel) => ({ path: rel, sha256: sha256(fs.readFileSync(path.join(REPO, rel))) });
    const c = set05();
    expect([c.base, c.exceptions, c.amendments]).toEqual([
      ref(BASE_REL),
      ref(EXC_REL),
      AMD_RELS.map(ref),
    ]);
  });

  it('the 2026-12-05 file carries out only the ruling sheet, as three adds', () => {
    const f = JSON.parse(fs.readFileSync(path.join(REPO, AMD_RELS[3]), 'utf8'));
    expect([f.record, f.amendments.map((a) => [a.op, a.record ?? f.record, a.en, a.is])]).toEqual([
      RECORD,
      TITLES.map(([en, is]) => ['add', RECORD, en, is]),
    ]);
    expect(fs.existsSync(path.join(REPO, RECORD))).toBe(true);
  });

  // Predicted before compiling: three adds; nothing removed, nothing made unmatchable (the 18.12
  // title's commas are not among matchability's refusals).
  it('predicted delta against 2026-11-02: rulings +3, excluded 0, unmatchable 0', () => {
    const [a, b] = [set02().counts, set05().counts];
    expect([b.rulings - a.rulings, b.excluded - a.excluded, b.unmatchable - a.unmatchable]).toEqual(
      [3, 0, 0]
    );
    expect(b.amendments.added - a.amendments.added).toBe(3);
  });

  it('the only new headwords are the three titles, each with its ruled Icelandic, matchable', () => {
    const before = new Set(set02().rulings.map((r) => r.enNorm));
    const added = set05()
      .rulings.filter((r) => !before.has(r.enNorm))
      .map((r) => [r.en, r.is, r.matchable, r.kinds, r.sources.length]);
    expect(added).toEqual(
      [...TITLES]
        .sort(([a], [b]) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))
        .map(([en, is]) => [[en], is, true, ['amendment'], 1])
    );
  });

  it('changes no other ruling', () => {
    const changed = set02()
      .rulings.filter((r) => JSON.stringify(r) !== JSON.stringify(ruling(set05(), r.enNorm)))
      .map((r) => r.enNorm);
    expect(changed).toEqual([]);
  });

  // The matcher's view: each title row matches its own English and is a review candidate where
  // the Icelandic departs (Fable's own departing text), and is satisfied where it does not.
  it.each(TITLES)('%s: offered against a departing text, satisfied by the ruled one', (en, is) => {
    const id = ruling(set05(), en.toLowerCase()).id;
    const offer = (text) =>
      offeredRulings({
        item: { occurrences: [{ en, is: text }] },
        rulings: set05().rulings,
        chapterDir: 'ch10',
      }).candidateIds.includes(id);
    expect([offer('Eitthvað allt annað'), offer(is)]).toEqual([true, false]);
  });
});

describe('CLI', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ruling-2026-12-05-'));
  afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it('writes the 2026-12-05 set from four --amendments flags, byte for byte', () => {
    const out = path.join(tmp, 'ruling-set-2026-12-05.json');
    const r = spawnSync(
      process.execPath,
      [
        CLI,
        '--base',
        BASE_REL,
        '--exceptions',
        EXC_REL,
        ...AMD_RELS.flatMap((a) => ['--amendments', a]),
        '--out',
        out,
      ],
      { cwd: REPO, encoding: 'utf8' }
    );
    expect([r.status, r.stderr]).toEqual([0, '']);
    expect(fs.readFileSync(out, 'utf8')).toBe(text05());
  });
});

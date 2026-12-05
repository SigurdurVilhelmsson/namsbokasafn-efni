/**
 * §C295 blocker 1: a reversal can always be written as a new amendment
 * (docs/superpowers/specs/2026-12-05-c295-reversible-rulings-design.md §1).
 *
 * Before this, a removal was final (a later file could not name the headword again) and a held
 * headword could never be ruled (add refused "already has rows"; every other op refused "held").
 * Now `add` rules any headword with no ruling in force (held, or removed by an earlier file) and
 * keeps the earlier record in the ruling; `retarget`, `remove` and `forms` still need a ruling in
 * force. A second amendments file on one date carries `sequence`.
 *
 * Every committed set stays byte-pinned by its own test (ai-review-ruling-set, -amendments,
 * -amendments-forms, -amendments-2026-11-01), which is what proves none of this changes a set that
 * does not use it.
 */

import { describe, it, expect } from 'vitest';
import {
  compileRulingSet,
  serializeRulingSet,
  REVERSIBLE_ABOUT,
} from '../ai-review/compile-ruling-set.js';
import { validateRulingSet } from '../ai-review/ruling-set.js';

const ruling = (set, enNorm) => set.rulings.find((r) => r.enNorm === enNorm);
const excludedOf = (set, enNorm) => set.excluded.find((e) => e.enNorm === enNorm);

// ─── Synthetic inputs ────────────────────────────────────────────────────

const norm = (en) =>
  en
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
const beforeRow = (en, is, extra = {}) => ({
  en,
  enNorm: norm(en),
  is,
  competitor: null,
  kind: is === null ? 'held' : 'entry',
  source: 'synthetic',
  ruled: '2026-12-05 [TEST]',
  scope: { kind: 'book' },
  ...extra,
});
const ROWS = [
  beforeRow('concentrated', 'óþynnt', { competitor: 'megn', source: 'page-concentrated' }),
  beforeRow('fissile', null, { source: 'page-fissile-held' }),
  beforeRow('valence', 'gildi'),
];
const baseInput = () => ({
  path: 'synthetic/base.json',
  text: JSON.stringify({ stage1: [], before: ROWS, supersededInBefore: [], inflectionNotes: [] }),
});
const excInput = () => ({
  path: 'synthetic/exceptions.json',
  text: JSON.stringify({
    about: 'synthetic',
    recordedAt: '2026-12-05',
    exceptions: [],
    senses: [],
  }),
});
const amdInput = (amendments, { recordedAt = '2026-12-05', name = 'a', ...extra } = {}) => ({
  path: `synthetic/amendments-${name}.json`,
  text: JSON.stringify({
    about: 'synthetic amendments',
    recordedAt,
    record: `synthetic/record-${name}.md`,
    amendments,
    ...extra,
  }),
});
const add = (en, is) => ({ op: 'add', en, is, decision: `test: ${en}` });
const retarget = (enNorm, from, to) => ({
  op: 'retarget',
  enNorm,
  from,
  to,
  decision: `test: ${enNorm}`,
});
const remove = (enNorm, from) => ({ op: 'remove', enNorm, from, decision: `test: ${enNorm}` });
const forms = (enNorm, is, list) => ({
  op: 'forms',
  enNorm,
  is,
  forms: list,
  decision: `test: ${enNorm}`,
});
const compileChain = (...files) => compileRulingSet(baseInput(), excInput(), files);

// ─── add rules a held headword ───────────────────────────────────────────

describe('add rules a held headword', () => {
  const ruled = () => compileChain(amdInput([add('fissile', 'kljúfanlegur')]));

  it('the headword is ruled with the added target', () => {
    expect(ruling(ruled(), 'fissile').is).toBe('kljúfanlegur');
  });

  it('it is no longer excluded (control: without the add it is excluded as held)', () => {
    expect([
      excludedOf(compileChain(amdInput([])), 'fissile'),
      excludedOf(ruled(), 'fissile'),
    ]).toEqual([{ enNorm: 'fissile', reason: 'held' }, undefined]);
  });

  it('the held row’s source stays in the ruling’s sources', () => {
    expect(ruling(ruled(), 'fissile').sources.some((s) => s.includes('page-fissile-held'))).toBe(
      true
    );
  });

  it('the result still validates', () => {
    expect(() => validateRulingSet(JSON.parse(serializeRulingSet(ruled())))).not.toThrow();
  });

  it('retarget, remove and forms still refuse it, and say that add rules it', () => {
    for (const a of [
      retarget('fissile', 'x', 'y'),
      remove('fissile', 'x'),
      forms('fissile', 'x', ['fissionable']),
    ]) {
      expect(() => compileChain(amdInput([a])), a.op).toThrow(/held.*add rules it/);
    }
  });
});

// ─── add rules a removed headword again ──────────────────────────────────

describe('add rules a headword an earlier file removed', () => {
  const rm = amdInput([remove('concentrated', 'óþynnt')], { name: 'a', recordedAt: '2026-12-04' });
  const readd = amdInput([add('concentrated', 'sterkur')], { name: 'b', recordedAt: '2026-12-05' });

  it('the headword is ruled again with the new target', () => {
    expect(ruling(compileChain(rm, readd), 'concentrated').is).toBe('sterkur');
  });

  it('it is no longer excluded (control: after the remove alone it is excluded as removed)', () => {
    expect([
      excludedOf(compileChain(rm), 'concentrated'),
      excludedOf(compileChain(rm, readd), 'concentrated'),
    ]).toEqual([{ enNorm: 'concentrated', reason: 'removed' }, undefined]);
  });

  it('the removed target, and the old competitor, survive as competitors', () => {
    expect(ruling(compileChain(rm, readd), 'concentrated').competitors).toEqual(['megn', 'óþynnt']);
  });

  it('the old row’s source and both amendments’ sources stay in the ruling’s sources', () => {
    const s = ruling(compileChain(rm, readd), 'concentrated').sources;
    expect([
      s.some((x) => x.includes('page-concentrated')),
      s.some((x) => x.startsWith('amendment 2026-12-05 add')),
    ]).toEqual([true, true]);
  });

  it('both amendments stay in the notes, in order', () => {
    const notes = compileChain(rm, readd).notes.filter((n) => n.kind === 'amendment');
    expect(notes.map((n) => [n.op, n.enNorm, n.to])).toEqual([
      ['remove', 'concentrated', null],
      ['add', 'concentrated', 'sterkur'],
    ]);
  });

  it('the result still validates', () => {
    const set = JSON.parse(serializeRulingSet(compileChain(rm, readd)));
    expect(() => validateRulingSet(set)).not.toThrow();
  });

  it('retarget still refuses it, and says that add rules it', () => {
    const rt = amdInput([retarget('concentrated', 'óþynnt', 'sterkur')], { name: 'b' });
    expect(() => compileChain(rm, rt)).toThrow(/removed.*add rules it/);
  });

  it('control: add still refuses a headword whose ruling is in force', () => {
    expect(() => compileChain(amdInput([add('valence', 'gildistala')]))).toThrow(
      /already has a ruling/
    );
  });
});

// ─── two files on one date ───────────────────────────────────────────────

describe('a second amendments file on one date carries sequence', () => {
  const first = amdInput([retarget('valence', 'gildi', 'gildistala')], { name: 'a' });
  const second = amdInput([retarget('valence', 'gildistala', 'gildi')], {
    name: 'b',
    sequence: 2,
  });

  it('applies the second on top of the first', () => {
    expect(ruling(compileChain(first, second), 'valence').is).toBe('gildi');
  });

  it('control: without sequence, two files of one date still refuse', () => {
    const plain = amdInput([retarget('valence', 'gildistala', 'gildi')], { name: 'b' });
    expect(() => compileChain(first, plain)).toThrow(/order/);
  });

  it('refuses them out of order', () => {
    expect(() => compileChain(second, first)).toThrow(/order/);
  });

  it('refuses a sequence that is not an integer of 2 or more', () => {
    for (const sequence of [1, 0, 2.5, '2']) {
      const bad = amdInput([], { name: 'b', sequence });
      expect(() => compileChain(first, bad), String(sequence)).toThrow(
        /sequence must be an integer of 2 or more/
      );
    }
  });
});

// ─── about ───────────────────────────────────────────────────────────────

describe('about says so only when a set uses a reversal or a sequence', () => {
  const has = (set) => set.about.includes(REVERSIBLE_ABOUT);
  const rm = amdInput([remove('concentrated', 'óþynnt')], { name: 'a', recordedAt: '2026-12-04' });

  it('a re-add, an add on a held headword, and a second file of one date each add it', () => {
    const readd = amdInput([add('concentrated', 'sterkur')], { name: 'b' });
    const held = amdInput([add('fissile', 'kljúfanlegur')]);
    const second = amdInput([], { name: 'b', recordedAt: '2026-12-04', sequence: 2 });
    expect([
      has(compileChain(rm, readd)),
      has(compileChain(held)),
      has(compileChain(rm, second)),
    ]).toEqual([true, true, true]);
  });

  it('control: a remove, and an add of a new headword, do not', () => {
    const fresh = amdInput([add('valence electron', 'gildisrafeind')], { name: 'b' });
    expect([has(compileChain(rm)), has(compileChain(rm, fresh))]).toEqual([false, false]);
  });
});

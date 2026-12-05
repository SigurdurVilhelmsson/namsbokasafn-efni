/**
 * §C295: each ruling says whether a review has confirmed it (`reviewStatus`, provisional |
 * confirmed), in the amendments files and the compiled set
 * (docs/superpowers/specs/2026-12-05-c295-reversible-rulings-design.md §2).
 *
 * [USER] ruled 2026-12-05: two states; every existing ruling starts provisional; confirming is a
 * new entry, as a reversal is. So a file may set the status of every ruling in force; a change of
 * value resets it to provisional unless the amendment says otherwise; and a new `review` op
 * changes only the status, naming the current target. The key appears only once a file declares
 * it, so every committed set keeps its bytes (each is byte-pinned by its own test).
 *
 * The tests assert the field's behaviour and domain, never that a real ruling is provisional.
 */

import { describe, it, expect } from 'vitest';
import {
  compileRulingSet,
  serializeRulingSet,
  REVIEW_STATUS_ABOUT,
} from '../ai-review/compile-ruling-set.js';
import { validateRulingSet } from '../ai-review/ruling-set.js';

const ruling = (set, enNorm) => set.rulings.find((r) => r.enNorm === enNorm);
const statuses = (set) => Object.fromEntries(set.rulings.map((r) => [r.enNorm, r.reviewStatus]));

// ─── Synthetic inputs ────────────────────────────────────────────────────

const norm = (en) =>
  en
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
const beforeRow = (en, is) => ({
  en,
  enNorm: norm(en),
  is,
  competitor: null,
  kind: is === null ? 'held' : 'entry',
  source: 'synthetic',
  ruled: '2026-12-05 [TEST]',
  scope: { kind: 'book' },
});
const ROWS = [
  beforeRow('concentrated', 'óþynnt'),
  beforeRow('valence', 'gildi'),
  beforeRow('fissile', null),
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
const add = (en, is, extra = {}) => ({ op: 'add', en, is, decision: `test: ${en}`, ...extra });
const retarget = (enNorm, from, to, extra = {}) => ({
  op: 'retarget',
  enNorm,
  from,
  to,
  decision: `test: ${enNorm}`,
  ...extra,
});
const remove = (enNorm, from, extra = {}) => ({
  op: 'remove',
  enNorm,
  from,
  decision: `test: ${enNorm}`,
  ...extra,
});
const forms = (enNorm, is, list) => ({
  op: 'forms',
  enNorm,
  is,
  forms: list,
  decision: `test: ${enNorm}`,
});
const review = (enNorm, is, reviewStatus) => ({
  op: 'review',
  enNorm,
  is,
  reviewStatus,
  decision: `test: review ${enNorm}`,
});
const compileChain = (...files) => compileRulingSet(baseInput(), excInput(), files);
const on = (status = 'provisional', amendments = []) =>
  amdInput(amendments, { name: 'a', recordedAt: '2026-12-04', reviewStatus: status });
const later = (amendments) => amdInput(amendments, { name: 'b', recordedAt: '2026-12-05' });

// ─── Off until a file declares it ────────────────────────────────────────

describe('off until a file declares it', () => {
  it('control: without a file-level reviewStatus no ruling carries the key, and counts has none', () => {
    const out = compileChain(amdInput([retarget('valence', 'gildi', 'gildistala')]));
    expect([out.rulings.some((r) => 'reviewStatus' in r), 'reviewStatus' in out.counts]).toEqual([
      false,
      false,
    ]);
  });

  it('refuses an amendment-level reviewStatus before any file declares one', () => {
    const a = retarget('valence', 'gildi', 'gildistala', { reviewStatus: 'confirmed' });
    expect(() => compileChain(amdInput([a]))).toThrow(/reviewStatus.*before a file declares it/);
  });

  it('refuses a review before any file declares one', () => {
    expect(() => compileChain(amdInput([review('valence', 'gildi', 'confirmed')]))).toThrow(
      /reviewStatus.*before a file declares it/
    );
  });
});

// ─── A file sets every ruling in force ───────────────────────────────────

describe('a file-level reviewStatus', () => {
  it('marks every ruling in force', () => {
    expect(statuses(compileChain(on()))).toEqual({
      concentrated: 'provisional',
      valence: 'provisional',
    });
  });

  it('counts each status', () => {
    expect(compileChain(on()).counts.reviewStatus).toEqual({ provisional: 2, confirmed: 0 });
  });

  it('about says so (control: not without it)', () => {
    expect([
      compileChain(on()).about.includes(REVIEW_STATUS_ABOUT),
      compileChain(amdInput([])).about.includes(REVIEW_STATUS_ABOUT),
    ]).toEqual([true, false]);
  });

  it('the result validates', () => {
    expect(() =>
      validateRulingSet(JSON.parse(serializeRulingSet(compileChain(on()))))
    ).not.toThrow();
  });

  it('a confirmed file confirms what was in force, not what it adds itself', () => {
    const out = compileChain(on('confirmed', [add('valence electron', 'gildisrafeind')]));
    expect(statuses(out)).toEqual({
      concentrated: 'confirmed',
      valence: 'confirmed',
      'valence electron': 'provisional',
    });
  });

  it('refuses a value outside provisional and confirmed', () => {
    expect(() => compileChain(on('final'))).toThrow(
      /reviewStatus must be provisional or confirmed/
    );
  });
});

// ─── A change of value resets the status ─────────────────────────────────

describe('a change of value resets the status to provisional', () => {
  it('a retarget resets it; an untouched ruling keeps its own', () => {
    const out = compileChain(on('confirmed'), later([retarget('valence', 'gildi', 'gildistala')]));
    expect(statuses(out)).toEqual({ concentrated: 'confirmed', valence: 'provisional' });
  });

  it('forms resets it (the new forms were not reviewed either)', () => {
    const out = compileChain(on('confirmed'), later([forms('valence', 'gildi', ['valency'])]));
    expect(ruling(out, 'valence').reviewStatus).toBe('provisional');
  });

  it('an add or a retarget may carry its own status', () => {
    const out = compileChain(
      on(),
      later([
        retarget('valence', 'gildi', 'gildistala', { reviewStatus: 'confirmed' }),
        add('valence electron', 'gildisrafeind', { reviewStatus: 'confirmed' }),
      ])
    );
    expect([
      ruling(out, 'valence').reviewStatus,
      ruling(out, 'valence electron').reviewStatus,
    ]).toEqual(['confirmed', 'confirmed']);
  });

  it('a re-added headword starts provisional', () => {
    const out = compileChain(
      on('confirmed', [remove('concentrated', 'óþynnt')]),
      later([add('concentrated', 'sterkur')])
    );
    expect(ruling(out, 'concentrated').reviewStatus).toBe('provisional');
  });

  it('refuses a status on a remove (a removal carries none)', () => {
    expect(() =>
      compileChain(on(), later([remove('valence', 'gildi', { reviewStatus: 'confirmed' })]))
    ).toThrow(/amendments\[0\] has unexpected key\(s\) reviewStatus/);
  });

  it('refuses an amendment-level value outside the two', () => {
    const a = retarget('valence', 'gildi', 'gildistala', { reviewStatus: 'yes' });
    expect(() => compileChain(on(), later([a]))).toThrow(
      /reviewStatus must be provisional or confirmed/
    );
  });
});

// ─── review: a status change and nothing else ────────────────────────────

describe('review changes only the status', () => {
  const confirmed = () => compileChain(on(), later([review('valence', 'gildi', 'confirmed')]));

  it('confirms the ruling and leaves its target', () => {
    const r = ruling(confirmed(), 'valence');
    expect([r.reviewStatus, r.is]).toEqual(['confirmed', 'gildi']);
  });

  it('leaves the other rulings as they were', () => {
    expect(ruling(confirmed(), 'concentrated').reviewStatus).toBe('provisional');
  });

  it('names the current target, case-insensitively, and refuses another', () => {
    expect(() => compileChain(on(), later([review('valence', 'gildistala', 'confirmed')]))).toThrow(
      /is not the target/
    );
    expect(
      ruling(compileChain(on(), later([review('valence', 'Gildi', 'confirmed')])), 'valence')
        .reviewStatus
    ).toBe('confirmed');
  });

  it('refuses a review that changes nothing', () => {
    expect(() => compileChain(on(), later([review('valence', 'gildi', 'provisional')]))).toThrow(
      /changes nothing/
    );
  });

  it('refuses a held headword or a removed one, as the other ops do', () => {
    expect(() => compileChain(on(), later([review('fissile', 'x', 'confirmed')]))).toThrow(
      /held.*add rules it/
    );
    expect(() =>
      compileChain(
        on('provisional', [remove('concentrated', 'óþynnt')]),
        later([review('concentrated', 'óþynnt', 'confirmed')])
      )
    ).toThrow(/removed.*add rules it/);
  });

  it('needs a reviewStatus', () => {
    const a = { op: 'review', enNorm: 'valence', is: 'gildi', decision: 'test' };
    expect(() => compileChain(on(), later([a]))).toThrow(/needs reviewStatus/);
  });

  it('leaves a note carrying the status, and counts as reviewed', () => {
    const out = confirmed();
    expect([
      out.notes.find((n) => n.kind === 'amendment' && n.op === 'review'),
      out.counts.amendments.reviewed,
    ]).toEqual([
      {
        kind: 'amendment',
        op: 'review',
        enNorm: 'valence',
        from: 'gildi',
        to: 'gildi',
        reviewStatus: 'confirmed',
        record: 'synthetic/record-b.md',
        decision: 'test: review valence',
      },
      1,
    ]);
  });

  it('control: counts has no reviewed key when no review was made', () => {
    expect('reviewed' in compileChain(on()).counts.amendments).toBe(false);
  });
});

// ─── The validator ───────────────────────────────────────────────────────

describe('the validator', () => {
  const marked = () => JSON.parse(serializeRulingSet(compileChain(on())));

  it('refuses a ruling whose reviewStatus is outside the two', () => {
    const set = marked();
    set.rulings[0].reviewStatus = 'final';
    expect(() => validateRulingSet(set)).toThrow(/reviewStatus/);
  });

  it('refuses a half-marked set (control: the whole set passes)', () => {
    const set = marked();
    expect(() => validateRulingSet(set)).not.toThrow();
    delete set.rulings[0].reviewStatus;
    expect(() => validateRulingSet(set)).toThrow(/every ruling or none/);
  });
});

// tools/__tests__/figure-sidecar-rulings.test.js
//
// §C295 blocker 9, [USER]'s answer to the sidecar-labels design (2026-12-06): "Q1 (a), Q2 (a), Q3 (b),
// Q4 no, keep them as the working layer". The labels [USER] worded straight into sidecars are found
// from git history: a block whose value differs from its sidecar's first add, last changed by a
// commit the tool classifies as a ruling. Each becomes an entry under `sidecarLabels` in the book's
// figure-label-status.json: { value, reviewStatus, origin, commit, bought }.
//
// The pure deriver is tested on fake histories; the git reader and the CLI on a throwaway repo. No
// test here pins a ruled value: the one corpus case compares a re-derivation with the committed file,
// and runs only on a full clone (CI clones one commit deep, where every sidecar's first add is its
// current value).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  RULING_COMMITS,
  ORIGIN_OVERRIDES,
  deriveSidecarRulings,
  readSidecarHistories,
  isShallowRepository,
} from '../lib/figure-sidecar-rulings.js';
import { SIDECAR_LABEL_ORIGINS, loadSidecarLabelStatus } from '../lib/figure-label-status.js';
import { main } from '../figure-sidecar-rulings.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const S1 = '1'.repeat(40);
const S2 = '2'.repeat(40);
const S3 = '3'.repeat(40);
const PROD = 'f'.repeat(40);
const RULES = { [S2]: 'review-answer', [S3]: 'june-copies' };
const rev = (commit, blocks, extra = {}) => ({ commit, blocks, ...extra });
const derive = (histories, opts = {}) =>
  deriveSidecarRulings(histories, { rulingCommits: RULES, overrides: {}, existing: {}, ...opts });

describe('deriveSidecarRulings: which blocks are rulings', () => {
  it('CONTROL: a sidecar never changed after its first add has no entries', () => {
    const r = derive({ FIG_A: [rev(S1, { One: 'Eitt' })] });
    expect(r).toEqual({ labels: {}, refusals: [], editorial: [], pending: [] });
  });

  it('records a block a ruling commit changed: its value, provisional, origin, commit and bought value', () => {
    const r = derive({
      FIG_A: [rev(S1, { One: 'Eitt', Two: 'Tvö' }), rev(S2, { One: 'Ein', Two: 'Tvö' })],
    });
    expect(r.refusals).toEqual([]);
    expect(r.labels).toEqual({
      FIG_A: {
        One: {
          value: 'Ein',
          reviewStatus: 'provisional',
          origin: 'review-answer',
          commit: S2,
          bought: 'Eitt',
        },
      },
    });
  });

  it('takes bought from the first add and the commit and origin from the last ruling', () => {
    const r = derive({
      FIG_A: [rev(S1, { One: 'Eitt' }), rev(S2, { One: 'Einn' }), rev(S3, { One: 'Ein' })],
    });
    expect(r.labels.FIG_A.One).toMatchObject({
      value: 'Ein',
      origin: 'june-copies',
      commit: S3,
      bought: 'Eitt',
    });
  });

  it('ignores a revision that changed nothing in the block, such as a recompose', () => {
    const r = derive({
      FIG_A: [rev(S1, { One: 'Eitt' }), rev(S2, { One: 'Ein' }), rev(PROD, { One: 'Ein' })],
    });
    expect(r.labels.FIG_A.One.commit).toBe(S2);
    expect(r.refusals).toEqual([]);
  });

  it("lets an override give one block of a commit its own origin, and the others keep the commit's", () => {
    const r = derive(
      { FIG_A: [rev(S1, { One: 'Eitt', Two: 'Tvö' }), rev(S3, { One: 'Ein', Two: 'Tvær' })] },
      { overrides: { [S3]: { FIG_A: { Two: 'review-answer' } } } }
    );
    expect(r.labels.FIG_A.One.origin).toBe('june-copies');
    expect(r.labels.FIG_A.Two.origin).toBe('review-answer');
  });

  it('refuses an override naming a block absent from the sidecar', () => {
    const r = derive(
      { FIG_A: [rev(S1, { One: 'Eitt' }), rev(S3, { One: 'Ein' })] },
      { overrides: { [S3]: { FIG_A: { Gone: 'review-answer' } } } }
    );
    expect(r.refusals).toEqual([expect.stringMatching(/override.*FIG_A "Gone".*333333333/)]);
  });

  it('refuses an override naming a block its commit never changed', () => {
    const r = derive(
      {
        FIG_A: [
          rev(S1, { One: 'Eitt', Two: 'Tvö' }),
          rev(S2, { One: 'Ein', Two: 'Tvö' }),
          rev(S3, { One: 'Ein', Two: 'Tvær' }),
        ],
      },
      { overrides: { [S3]: { FIG_A: { One: 'review-answer' } } } }
    );
    expect(r.refusals).toEqual([expect.stringMatching(/override.*FIG_A "One".*333333333/)]);
  });

  it('refuses a block an unclassified commit changed in a sidecar with no state, naming the commit', () => {
    const r = derive({ FIG_A: [rev(S1, { One: 'Eitt' }), rev(PROD, { One: 'Ein' })] });
    expect(r.labels).toEqual({});
    expect(r.refusals).toEqual([
      expect.stringMatching(/FIG_A "One".*fffffffff.*does not classify/),
    ]);
  });

  it("lists, and records no entry for, an editor's change in a sidecar with a state", () => {
    const r = derive({
      FIG_A: [rev(S1, { One: 'Eitt' }), rev(PROD, { One: 'Ritstýrt' }, { state: 'approved' })],
    });
    expect(r.labels).toEqual({});
    expect(r.refusals).toEqual([]);
    expect(r.editorial).toEqual([expect.stringMatching(/FIG_A "One".*approved.*editors' layer/)]);
  });

  it('refuses a block key the first add did not have', () => {
    const r = derive({ FIG_A: [rev(S1, { One: 'Eitt' }), rev(S2, { One: 'Eitt', New: 'Nýtt' })] });
    expect(r.refusals).toEqual([expect.stringMatching(/FIG_A "New".*first add/)]);
  });
});

describe('deriveSidecarRulings: the entries already in the file', () => {
  const H = { FIG_A: [rev(S1, { One: 'Eitt' }), rev(S2, { One: 'Ein' })] };
  const entry = (over) => ({
    value: 'Ein',
    reviewStatus: 'confirmed',
    origin: 'review-answer',
    commit: S2,
    bought: 'Eitt',
    ...over,
  });

  it('keeps a confirmation when the ruled value is unchanged', () => {
    const r = derive(H, { existing: { FIG_A: { One: entry() } } });
    expect(r.labels.FIG_A.One.reviewStatus).toBe('confirmed');
  });

  it('does not carry a confirmation to a later ruling that changed the value', () => {
    const r = derive(
      { FIG_A: [...H.FIG_A, rev(S3, { One: 'Einn' })] },
      { existing: { FIG_A: { One: entry() } } }
    );
    expect(r.labels.FIG_A.One).toMatchObject({
      value: 'Einn',
      reviewStatus: 'provisional',
      commit: S3,
    });
  });

  it("keeps an entry an editor's change superseded, as it stands", () => {
    const r = derive(
      { FIG_A: [...H.FIG_A, rev(PROD, { One: 'Ritstýrt' }, { state: 'flagged' })] },
      { existing: { FIG_A: { One: entry() } } }
    );
    expect(r.labels.FIG_A.One).toEqual(entry());
    expect(r.refusals).toEqual([]);
  });

  it('keeps a reversal to the bought value recorded by hand, and names the commit still to classify', () => {
    const back = entry({ value: 'Eitt', reviewStatus: 'provisional' });
    const r = derive(
      { FIG_A: [...H.FIG_A, rev(PROD, { One: 'Eitt' })] },
      { existing: { FIG_A: { One: back } } }
    );
    expect(r.labels.FIG_A.One).toEqual(back);
    expect(r.refusals).toEqual([]);
    expect(r.pending).toEqual([expect.stringMatching(/FIG_A "One".*fffffffff.*classify/)]);
  });

  it('keeps a reversal to a new wording recorded by hand in an unclassified commit, with no refusal', () => {
    // §C295: the first correct reversal must not turn anything red.
    const reversed = entry({ value: 'Einn', reviewStatus: 'provisional' });
    const r = derive(
      { FIG_A: [...H.FIG_A, rev(PROD, { One: 'Einn' })] },
      { existing: { FIG_A: { One: reversed } } }
    );
    expect(r.labels.FIG_A.One).toEqual(reversed);
    expect(r.refusals).toEqual([]);
    expect(r.pending).toEqual([expect.stringMatching(/FIG_A "One".*fffffffff.*classify/)]);
  });

  it("once the reversing commit is classified, names it as the entry's commit and origin", () => {
    const reversed = entry({ value: 'Einn', reviewStatus: 'provisional' });
    const r = derive(
      { FIG_A: [...H.FIG_A, rev(PROD, { One: 'Einn' })] },
      { existing: { FIG_A: { One: reversed } }, rulingCommits: { ...RULES, [PROD]: 'carried' } }
    );
    expect(r.labels.FIG_A.One).toEqual({ ...reversed, commit: PROD, origin: 'carried' });
    expect(r.pending).toEqual([]);
  });

  it('once a reversal to the bought value is classified, names it too', () => {
    const back = entry({ value: 'Eitt', reviewStatus: 'provisional' });
    const r = derive(
      { FIG_A: [...H.FIG_A, rev(PROD, { One: 'Eitt' })] },
      { existing: { FIG_A: { One: back } }, rulingCommits: { ...RULES, [PROD]: 'review-answer' } }
    );
    expect(r.labels.FIG_A.One).toEqual({ ...back, commit: PROD });
    expect(r.pending).toEqual([]);
  });

  it('refuses an entry whose block went back to its bought value without it', () => {
    const r = derive(
      { FIG_A: [...H.FIG_A, rev(PROD, { One: 'Eitt' })] },
      { existing: { FIG_A: { One: entry() } } }
    );
    expect(r.refusals).toEqual([expect.stringMatching(/FIG_A "One".*bought value/)]);
  });

  it('refuses an entry for a figure with no sidecar, or a block the sidecar lacks', () => {
    const r = derive(H, {
      existing: { FIG_A: { One: entry(), Gone: entry() }, FIG_Z: { One: entry() } },
    });
    expect(r.refusals).toEqual([
      expect.stringMatching(/FIG_A "Gone".*no block/),
      expect.stringMatching(/FIG_Z "One".*no sidecar/),
    ]);
  });
});

// §C295: a ruling must stay reversible without turning anything red, and that holds for a block an
// override named too. The override matches while its commit changed the block at any point in its
// history, not only while that commit is still the block's last change.
describe('deriveSidecarRulings: a block an override named, changed again later', () => {
  const OV = { [S3]: { FIG_A: { One: 'review-answer' } } };
  const H = [rev(S1, { One: 'Eitt' }), rev(S3, { One: 'Ein' })];
  const ruled = {
    value: 'Ein',
    reviewStatus: 'provisional',
    origin: 'review-answer',
    commit: S3,
    bought: 'Eitt',
  };
  const withEntry = (history, value, opts = {}) =>
    derive(
      { FIG_A: history },
      { overrides: OV, existing: { FIG_A: { One: { ...ruled, value } } }, ...opts }
    );

  it("CONTROL: while the override's commit is the last change, the entry takes the override's origin", () => {
    const r = withEntry(H, 'Ein');
    expect(r.refusals).toEqual([]);
    expect(r.labels.FIG_A.One).toEqual(ruled);
  });

  it('a reversal recorded by hand in an unclassified commit: no refusal, listed as pending', () => {
    const r = withEntry([...H, rev(PROD, { One: 'Einn' })], 'Einn');
    expect(r.refusals).toEqual([]);
    expect(r.labels.FIG_A.One).toEqual({ ...ruled, value: 'Einn' });
    expect(r.pending).toEqual([expect.stringMatching(/FIG_A "One".*fffffffff.*classify/)]);
  });

  it("an editor's change in a sidecar with a state: no refusal, the entry kept", () => {
    const r = withEntry([...H, rev(PROD, { One: 'Ritst' }, { state: 'approved' })], 'Ein');
    expect(r.refusals).toEqual([]);
    expect(r.labels.FIG_A.One).toEqual(ruled);
  });

  it("a reversal whose commit is classified: no refusal, and the entry names that commit's origin", () => {
    const r = withEntry([...H, rev(PROD, { One: 'Einn' })], 'Einn', {
      rulingCommits: { ...RULES, [PROD]: 'carried' },
    });
    expect(r.refusals).toEqual([]);
    expect(r.labels.FIG_A.One).toEqual({
      ...ruled,
      value: 'Einn',
      origin: 'carried',
      commit: PROD,
    });
  });
});

describe('the classification tables', () => {
  it('names each ruling commit by its full hash, with a known origin', () => {
    expect(Object.keys(RULING_COMMITS).length).toBeGreaterThan(0);
    for (const [sha, origin] of Object.entries(RULING_COMMITS)) {
      expect(sha).toMatch(/^[0-9a-f]{40}$/);
      expect(SIDECAR_LABEL_ORIGINS).toContain(origin);
    }
  });

  it('overrides only blocks of a ruling commit, with known origins', () => {
    for (const [sha, figures] of Object.entries(ORIGIN_OVERRIDES)) {
      expect(Object.hasOwn(RULING_COMMITS, sha)).toBe(true);
      for (const keys of Object.values(figures)) {
        for (const origin of Object.values(keys)) expect(SIDECAR_LABEL_ORIGINS).toContain(origin);
      }
    }
  });
});

// ── a throwaway repo ─────────────────────────────────────────────────────────
const BOOK = 'test-book';
const STATUS = {
  about: ['A test book.'],
  heldLabels: { FIG_H: { Held: { value: 'Haldið', reviewStatus: 'confirmed' } } },
};
function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecar-rulings-'));
  const git = (...a) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgsign=false',
        ...a,
      ],
      { cwd: dir, encoding: 'utf8' }
    ).trim();
  git('init', '-q', '-b', 'main');
  const book = path.join(dir, 'books', BOOK);
  fs.mkdirSync(path.join(book, 'figure-text'), { recursive: true });
  const sidecar = (name, blocks, extra = {}) =>
    fs.writeFileSync(
      path.join(book, 'figure-text', `${name}.is.json`),
      `${JSON.stringify({ version: 1, basename: name, renderHash: 'r', blocks, ...extra }, null, 1)}\n`
    );
  const commit = (msg) => {
    git('add', '-A');
    git('commit', '-q', '-m', msg);
    return git('rev-parse', 'HEAD');
  };
  return { dir, book, git, sidecar, commit };
}
const run = (argv, opts) => {
  const out = [];
  const err = [];
  const code = main(argv, { out: (l) => out.push(l), err: (l) => err.push(l), ...opts });
  return { code, out: out.join('\n'), err: err.join('\n') };
};

describe('readSidecarHistories and main, on a throwaway repo', () => {
  let r;
  let bought;
  let ruling;
  const statusFile = () => path.join(r.book, 'figure-label-status.json');
  const opts = () => ({
    repoRoot: r.dir,
    rulingCommits: { [ruling]: 'review-answer' },
    overrides: {},
  });

  beforeAll(() => {
    r = makeRepo();
    const periodic = { Solid: 'Fast efni', Liquid: 'Vökvi', Gas: 'Gas', Nitrogen: 'köfnunarefni' };
    r.sidecar('FIG_A', periodic);
    r.sidecar('FIG_B', { One: 'Eitt' });
    fs.writeFileSync(statusFile(), `${JSON.stringify(STATUS, null, 2)}\n`);
    bought = r.commit('buy');
    r.sidecar('FIG_A', { ...periodic, Nitrogen: 'nitur' });
    ruling = r.commit('rule');
    // A near-identical sibling, as the periodic tables are: git's copy detection would stitch its
    // history onto FIG_A's under --follow, and its first add would read as FIG_A's.
    r.sidecar('FIG_C', { ...periodic, Gas: 'Lofttegund' });
    r.commit('buy a sibling');
  });
  afterAll(() => fs.rmSync(r.dir, { recursive: true, force: true }));

  it('reads each sidecar oldest first, by full hash, without following a near-identical copy', () => {
    const h = readSidecarHistories(r.dir, path.join('books', BOOK));
    expect(Object.keys(h).sort()).toEqual(['FIG_A', 'FIG_B', 'FIG_C']);
    expect(h.FIG_A.map((x) => x.commit)).toEqual([bought, ruling]);
    expect(h.FIG_A[1].blocks.Nitrogen).toBe('nitur');
    expect(h.FIG_C).toHaveLength(1);
    expect(h.FIG_C[0].blocks.Gas).toBe('Lofttegund');
  });

  it('refuses an unknown flag, and a run with neither --check nor --write, with code 2', () => {
    expect(run(['--book', BOOK, '--check', '--force'], opts()).code).toBe(2);
    expect(run(['--book', BOOK], opts()).code).toBe(2);
  });

  it('--write records the ruling and leaves heldLabels and about byte for byte', () => {
    const before = fs.readFileSync(statusFile(), 'utf8');
    const res = run(['--book', BOOK, '--write'], opts());
    expect(res.err).toBe('');
    expect(res.code).toBe(0);
    const doc = JSON.parse(fs.readFileSync(statusFile(), 'utf8'));
    expect(doc.sidecarLabels).toEqual({
      FIG_A: {
        Nitrogen: {
          value: 'nitur',
          reviewStatus: 'provisional',
          origin: 'review-answer',
          commit: ruling,
          bought: 'köfnunarefni',
        },
      },
    });
    delete doc.sidecarLabels;
    expect(`${JSON.stringify(doc, null, 2)}\n`).toBe(before);
    expect(loadSidecarLabelStatus(r.book)).toEqual({ FIG_A: expect.any(Object) });
  });

  it('--check agrees after --write, and fails a ruling made by an unclassified commit', () => {
    r.commit('record the status file');
    expect(run(['--book', BOOK, '--check'], opts()).code).toBe(0);
    r.sidecar('FIG_B', { One: 'Ein' });
    const unclassified = r.commit('an unclassified ruling');
    const res = run(['--book', BOOK, '--check'], opts());
    expect(res.code).toBe(1);
    expect(res.err).toMatch(new RegExp(`FIG_B "One".*${unclassified.slice(0, 9)}`));
    r.git('reset', '-q', '--hard', 'HEAD~1');
  });

  it('--write refuses, and writes nothing, when a block cannot be classified', () => {
    r.sidecar('FIG_B', { One: 'Ein' });
    r.commit('an unclassified ruling');
    const before = fs.readFileSync(statusFile(), 'utf8');
    expect(run(['--book', BOOK, '--write'], opts()).code).toBe(1);
    expect(fs.readFileSync(statusFile(), 'utf8')).toBe(before);
    r.git('reset', '-q', '--hard', 'HEAD~1');
  });

  it("--check prints, and does not fail, a ruling an editor's change superseded", () => {
    r.sidecar(
      'FIG_A',
      { Solid: 'Fast efni', Liquid: 'Vökvi', Gas: 'Gas', Nitrogen: 'Nitur' },
      { state: 'approved' }
    );
    r.commit('an editor approves a change');
    const res = run(['--book', BOOK, '--check'], opts());
    expect(res.code).toBe(0);
    expect(res.out).toMatch(/superseded.*FIG_A "Nitrogen"/s);
    r.git('reset', '-q', '--hard', 'HEAD~1');
  });

  it('a reversal recorded by hand passes --check, which names the commit; classified, --write records it', () => {
    const doc = JSON.parse(fs.readFileSync(statusFile(), 'utf8'));
    doc.sidecarLabels.FIG_A.Nitrogen.value = 'Nitur';
    fs.writeFileSync(statusFile(), `${JSON.stringify(doc, null, 2)}\n`);
    r.sidecar('FIG_A', { Solid: 'Fast efni', Liquid: 'Vökvi', Gas: 'Gas', Nitrogen: 'Nitur' });
    const reversal = r.commit('a reversal: block and entry together');
    const res = run(['--book', BOOK, '--check'], opts());
    expect(res.err).toBe('');
    expect(res.code).toBe(0);
    expect(res.out).toMatch(new RegExp(`FIG_A "Nitrogen".*${reversal.slice(0, 9)}.*classify`));
    const classified = {
      ...opts(),
      rulingCommits: { [ruling]: 'review-answer', [reversal]: 'review-answer' },
    };
    expect(run(['--book', BOOK, '--write'], classified).code).toBe(0);
    expect(loadSidecarLabelStatus(r.book).FIG_A.Nitrogen).toMatchObject({
      value: 'Nitur',
      commit: reversal,
    });
    r.git('reset', '-q', '--hard', 'HEAD~1');
  });

  it('a reversal of a block an override named passes --check too', () => {
    const withOverride = () => ({
      ...opts(),
      overrides: { [ruling]: { FIG_A: { Nitrogen: 'review-answer' } } },
    });
    expect(run(['--book', BOOK, '--check'], withOverride()).code).toBe(0);
    const doc = JSON.parse(fs.readFileSync(statusFile(), 'utf8'));
    doc.sidecarLabels.FIG_A.Nitrogen.value = 'Nitur';
    fs.writeFileSync(statusFile(), `${JSON.stringify(doc, null, 2)}\n`);
    r.sidecar('FIG_A', { Solid: 'Fast efni', Liquid: 'Vökvi', Gas: 'Gas', Nitrogen: 'Nitur' });
    const reversal = r.commit('a reversal of an overridden block');
    const res = run(['--book', BOOK, '--check'], withOverride());
    expect(res.err).toBe('');
    expect(res.code).toBe(0);
    expect(res.out).toMatch(new RegExp(`FIG_A "Nitrogen".*${reversal.slice(0, 9)}.*classify`));
    r.git('reset', '-q', '--hard', 'HEAD~1');
  });

  it('--write refuses uncommitted sidecars, which history cannot see', () => {
    r.sidecar('FIG_B', { One: 'Eins' });
    expect(run(['--book', BOOK, '--write'], opts()).code).toBe(1);
    r.git('checkout', '-q', '--', '.');
  });

  it('--check reads committed history and the files on disk: a new untracked sidecar passes', () => {
    r.sidecar('FIG_NEW', { One: 'Eitt' });
    try {
      expect(run(['--book', BOOK, '--check'], opts()).code).toBe(0);
    } finally {
      fs.rmSync(path.join(r.book, 'figure-text', 'FIG_NEW.is.json'));
    }
  });

  it('--check fails, on the drift line, a ruled block changed and not committed', () => {
    r.sidecar('FIG_A', {
      Solid: 'Fast efni',
      Liquid: 'Vökvi',
      Gas: 'Gas',
      Nitrogen: 'köfnunarefni',
    });
    try {
      const res = run(['--book', BOOK, '--check'], opts());
      expect(res.code).toBe(1);
      expect(res.err).toMatch(/fails: FIG_A "Nitrogen".*no state/);
    } finally {
      r.git('checkout', '-q', '--', '.');
    }
  });

  it('refuses a shallow clone, where every first add is the current value, and writes nothing', () => {
    const shallow = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecar-rulings-shallow-'));
    try {
      execFileSync('git', ['clone', '-q', '--depth', '1', `file://${r.dir}`, shallow]);
      expect(isShallowRepository(shallow)).toBe(true);
      const file = path.join(shallow, 'books', BOOK, 'figure-label-status.json');
      const before = fs.readFileSync(file, 'utf8');
      const res = run(['--book', BOOK, '--write'], { ...opts(), repoRoot: shallow });
      expect(res.code).toBe(1);
      expect(res.err).toMatch(/shallow/);
      expect(fs.readFileSync(file, 'utf8')).toBe(before);
    } finally {
      fs.rmSync(shallow, { recursive: true, force: true });
    }
  });
});

describe('chemistry, re-derived from history (a full clone only)', () => {
  it.skipIf(isShallowRepository(ROOT))(
    're-deriving sidecarLabels changes nothing, and refuses nothing',
    () => {
      const res = run(['--book', 'efnafraedi-2e', '--check'], { repoRoot: ROOT });
      expect(res.err, res.out).toBe('');
      expect(res.code).toBe(0);
    },
    120_000
  );
});

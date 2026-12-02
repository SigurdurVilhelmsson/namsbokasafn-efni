/**
 * §C253 F4 ([USER] ruling 2026-12-02): before a live paid run, api-translate fetches `origin/main`
 * and refuses when it holds a lock marker (an editor's first save, or the study freeze, committed
 * on production by the content backup) for a unit the run would write and this tree lacks.
 * `isMtLocked` reads only the local tree, so without this a dev tree that has not pulled would buy
 * MT for a locked unit, and the merge would bring both.
 *
 * Every case runs real git in temp repos: a bare `origin`, a `prod` clone that commits and pushes
 * markers, and a `dev` clone made BEFORE the marker was pushed, so dev's `origin/main` is stale and
 * only a fetch can see the marker. That staleness is what makes the first case discriminating: a
 * check that read the old `origin/main` without fetching passes every other case.
 *
 * The CLI cases run the real tool LIVE from the dev clone with `fetch` replaced by
 * helpers/echo-malstadur-fetch.js (no network, no spend), and judge by what was SENT (the echo
 * log) and WRITTEN (the MT file), not only by the exit code.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as at from '../api-translate.js';
import { makeGit } from '../ai-review/provenance.js';
import { FREEZE_LOCK_BODY } from '../lib/mt-lock.cjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const TOOL = path.resolve(HERE, '../api-translate.js');
const STUB = pathToFileURL(path.join(HERE, 'helpers', 'echo-malstadur-fetch.js')).href;

// A git hook (or a parent git process) can export these, which would point every git call below at
// the wrong repository. The children must see only their own cwd.
const cleanEnv = () => {
  const env = { ...process.env };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY'])
    delete env[k];
  return {
    ...env,
    GIT_AUTHOR_NAME: 'test',
    GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 'test',
    GIT_COMMITTER_EMAIL: 't@example.invalid',
  };
};
const g = (cwd, ...args) =>
  execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: cleanEnv(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });

const roots = [];
afterEach(() => {
  while (roots.length) fs.rmSync(roots.pop(), { recursive: true, force: true });
});

/**
 * origin (bare), prod and dev. `files` are committed by prod and pushed BEFORE dev clones;
 * `later` are committed by prod and pushed AFTER, so dev has not seen them.
 * @param {{files: Record<string,string>, later?: Record<string,string>}} spec repo-relative paths
 */
function trees({ files, later = {} }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'c253-f4-'));
  roots.push(root);
  const origin = path.join(root, 'origin.git');
  const prod = path.join(root, 'prod');
  const dev = path.join(root, 'dev');
  g(root, 'init', '-q', '--bare', '--initial-branch=main', origin);
  g(root, 'clone', '-q', origin, prod);
  const commit = (set, message) => {
    for (const [rel, body] of Object.entries(set)) {
      fs.mkdirSync(path.dirname(path.join(prod, rel)), { recursive: true });
      fs.writeFileSync(path.join(prod, rel), body);
    }
    g(prod, 'add', '-A');
    g(prod, 'commit', '-q', '-m', message);
    g(prod, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
  };
  commit(files, 'base');
  g(root, 'clone', '-q', origin, dev);
  if (Object.keys(later).length > 0) commit(later, 'content backup: markers');
  return { root, origin, prod, dev };
}

const BOOK = 'books/bk';
const EN = '<!-- SEG:m1:para:p1 -->\nThe atom is small.\n';
const IS = '<!-- SEG:m1:para:p1 -->\nAtómið er lítið.\n';
const EDITING = JSON.stringify({ reason: 'editing-started', firstEditId: 1 }) + '\n';
const marker = (ch, stem) => `${BOOK}/02-mt-output/${ch}/${stem}-segments.locked`;
const output = (dev, ch, stem) =>
  path.join(dev, BOOK, '02-mt-output', ch, `${stem}-segments.is.md`);
const base = {
  [`${BOOK}/02-for-mt/ch01/m1-segments.en.md`]: EN,
  [`${BOOK}/02-mt-output/ch01/m1-segments.is.md`]: IS,
};

describe('originMarkersMissingHere: markers origin/main holds that this tree lacks', () => {
  it('sees a marker pushed after this tree last fetched (it fetches first)', () => {
    const t = trees({ files: base, later: { [marker('ch01', 'm1')]: EDITING } });
    expect(
      at.originMarkersMissingHere({
        booksDir: path.join(t.dev, BOOK),
        outputPaths: [output(t.dev, 'ch01', 'm1')],
      })
    ).toEqual([marker('ch01', 'm1')]);
  });

  it('sees a freeze marker the same way', () => {
    const t = trees({ files: base, later: { [marker('ch01', 'm1')]: FREEZE_LOCK_BODY } });
    expect(
      at.originMarkersMissingHere({
        booksDir: path.join(t.dev, BOOK),
        outputPaths: [output(t.dev, 'ch01', 'm1')],
      })
    ).toEqual([marker('ch01', 'm1')]);
  });

  it('returns nothing when origin/main holds no marker (control)', () => {
    const t = trees({ files: base, later: { [`${BOOK}/notes.txt`]: 'x\n' } });
    expect(
      at.originMarkersMissingHere({
        booksDir: path.join(t.dev, BOOK),
        outputPaths: [output(t.dev, 'ch01', 'm1')],
      })
    ).toEqual([]);
  });

  it("ignores a marker for a unit this run does not write (the run's scope)", () => {
    const t = trees({ files: base, later: { [marker('ch01', 'm2')]: EDITING } });
    expect(
      at.originMarkersMissingHere({
        booksDir: path.join(t.dev, BOOK),
        outputPaths: [output(t.dev, 'ch01', 'm1')],
      })
    ).toEqual([]);
  });

  it('does not count a marker this tree already has', () => {
    const t = trees({ files: { ...base, [marker('ch01', 'm1')]: EDITING } });
    expect(
      at.originMarkersMissingHere({
        booksDir: path.join(t.dev, BOOK),
        outputPaths: [output(t.dev, 'ch01', 'm1')],
      })
    ).toEqual([]);
  });

  it('handles a unit whose output chapter does not exist here yet', () => {
    const t = trees({ files: base, later: { [marker('ch02', 'm3')]: EDITING } });
    expect(
      at.originMarkersMissingHere({
        booksDir: path.join(t.dev, BOOK),
        outputPaths: [output(t.dev, 'ch01', 'm1'), output(t.dev, 'ch02', 'm3')],
      })
    ).toEqual([marker('ch02', 'm3')]);
  });

  it('throws when origin cannot be fetched (the run must refuse, not proceed)', () => {
    const t = trees({ files: base });
    g(t.dev, 'remote', 'set-url', 'origin', path.join(t.root, 'no-such-origin.git'));
    expect(() =>
      at.originMarkersMissingHere({
        booksDir: path.join(t.dev, BOOK),
        outputPaths: [output(t.dev, 'ch01', 'm1')],
      })
    ).toThrow(/does not appear to be a git repository/);
  });

  it('reads names only: no git call reads a blob', () => {
    const t = trees({ files: base, later: { [marker('ch01', 'm1')]: FREEZE_LOCK_BODY } });
    const calls = [];
    const real = makeGit({ cwd: path.join(t.dev, BOOK) });
    at.originMarkersMissingHere({
      booksDir: path.join(t.dev, BOOK),
      outputPaths: [output(t.dev, 'ch01', 'm1')],
      git: (args) => {
        calls.push(args.find((a) => !a.startsWith('-'))); // the subcommand
        return real(args);
      },
    });
    expect([
      calls.includes('ls-tree'),
      calls.filter((c) => /^(show|cat-file|blame|diff|log)$/.test(c)),
    ]).toEqual([true, []]);
  });
});

describe('originMarkerRefusal', () => {
  it('names each marker, the remedy, and that nothing was sent', () => {
    const text = at.originMarkerRefusal([marker('ch01', 'm1'), marker('ch02', 'm3')]);
    expect([
      text.includes(marker('ch01', 'm1')),
      text.includes(marker('ch02', 'm3')),
      text.includes('git pull'),
      text.includes('git merge origin/main'), // on a branch, `git pull` pulls the branch, not main
      text.includes('Nothing was sent'),
    ]).toEqual([true, true, true, true, true]);
  });
});

describe('a LIVE run refuses before any spend when origin/main holds a marker this tree lacks', () => {
  const STEM = 'm68781';
  const REAL_EN = path.join(
    REPO,
    'books',
    'efnafraedi-2e',
    '02-for-mt',
    'ch11',
    `${STEM}-segments.en.md`
  );
  const LIVE_BOOK = 'books/efnafraedi-2e';
  const liveFiles = {
    [`${LIVE_BOOK}/02-for-mt/ch11/${STEM}-segments.en.md`]: fs.readFileSync(REAL_EN, 'utf8'),
  };
  const liveMarker = `${LIVE_BOOK}/02-mt-output/ch11/${STEM}-segments.locked`;

  /** One run of the real CLI from `dev`; what it sent and whether it wrote the unit's MT. */
  function run(t, extra = []) {
    const log = path.join(t.root, 'wire.jsonl');
    const r = spawnSync(
      process.execPath,
      [
        '--import',
        STUB,
        TOOL,
        '--book',
        'efnafraedi-2e',
        '--chapter',
        '11',
        '--module',
        STEM,
        '--no-glossary',
        '--rate-delay',
        '0',
        ...extra,
      ],
      {
        cwd: t.dev,
        encoding: 'utf8',
        env: { ...cleanEnv(), MALSTADUR_API_KEY: 'test-bogus-key-never-sent', ECHO_FETCH_LOG: log },
      }
    );
    const mt = path.join(t.dev, LIVE_BOOK, '02-mt-output', 'ch11', `${STEM}-segments.is.md`);
    return {
      code: r.status,
      out: `${r.stdout}${r.stderr}`,
      requests: fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').length : 0,
      wrote: fs.existsSync(mt),
    };
  }

  it('refuses, sends nothing and writes nothing when the marker is only on origin/main', () => {
    const t = trees({ files: liveFiles, later: { [liveMarker]: EDITING } });
    const r = run(t);
    expect([r.code, r.requests, r.wrote, r.out.includes(liveMarker)], r.out).toEqual([
      1,
      0,
      false,
      true,
    ]);
  });

  it('translates when origin/main holds no marker (control: the run does send)', () => {
    const t = trees({ files: liveFiles });
    const r = run(t);
    expect([r.code, r.requests > 0, r.wrote], r.out).toEqual([0, true, true]);
  });

  it('refuses, sending nothing, when origin cannot be fetched', () => {
    const t = trees({ files: liveFiles });
    g(t.dev, 'remote', 'set-url', 'origin', path.join(t.root, 'no-such-origin.git'));
    const r = run(t);
    expect([r.code, r.requests, r.wrote, /origin\/main/.test(r.out)], r.out).toEqual([
      1,
      0,
      false,
      true,
    ]);
  });

  it('a dry run does not fetch, and says what the live run will check', () => {
    const t = trees({ files: liveFiles, later: { [liveMarker]: EDITING } });
    const before = g(t.dev, 'rev-parse', 'refs/remotes/origin/main').trim();
    const r = run(t, ['--dry-run']);
    const after = g(t.dev, 'rev-parse', 'refs/remotes/origin/main').trim();
    expect([r.code, after === before, /origin\/main/.test(r.out)], r.out).toEqual([0, true, true]);
  });
});

// The throwaway-database guard (B1 design §8.4): only a path inside the temporary directory passes.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const { throwawayPathProblem } = require('../lib/throwawayPath');
const resolveDbPath = require('../lib/dbPath');
const nodeFs = require('fs'); // the object the guard calls, for the vanishing-file case

const REPO_SERVER = path.join(__dirname, '..');
const made = [];
afterEach(() => {
  while (made.length) fs.rmSync(made.pop(), { recursive: true, force: true });
});

describe('throwawayPathProblem', () => {
  it('unset_and_empty_are_refused', () => {
    expect(throwawayPathProblem(undefined)).toEqual(expect.any(String));
    expect(throwawayPathProblem('')).toEqual(expect.any(String));
  });

  it('production_default_is_refused', () => {
    const saved = process.env.SESSIONS_DB_PATH;
    delete process.env.SESSIONS_DB_PATH;
    try {
      expect(throwawayPathProblem(resolveDbPath())).toEqual(expect.any(String));
    } finally {
      if (saved !== undefined) process.env.SESSIONS_DB_PATH = saved;
    }
  });

  it('outside_tmpdir_is_refused', () => {
    const p = path.join(REPO_SERVER, '..', 'pipeline-output', 'e2e-sessions.db');
    expect(throwawayPathProblem(p)).toEqual(expect.any(String));
  });

  it('dotdot_escape_is_refused', () => {
    expect(throwawayPathProblem(path.join(os.tmpdir(), '..', 'x.db'))).toEqual(expect.any(String));
  });

  it('symlink_escape_is_refused', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-link-'));
    made.push(dir);
    const link = path.join(dir, 'out');
    fs.symlinkSync(path.parse(dir).root, link);
    expect(throwawayPathProblem(path.join(link, 'x.db'))).toEqual(expect.any(String));
  });

  it('dangling_symlink_is_refused', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-dangle-'));
    made.push(dir);
    const link = path.join(dir, 'sessions.db');
    fs.symlinkSync(path.join(path.parse(dir).root, 'b1-no-such-dir', 'prod.db'), link);
    expect(throwawayPathProblem(link)).toEqual(expect.any(String));
  });

  it('final_symlink_is_refused', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-final-'));
    made.push(dir);
    fs.writeFileSync(path.join(dir, 'real.db'), '');
    const link = path.join(dir, 'sessions.db');
    fs.symlinkSync(path.join(dir, 'real.db'), link);
    expect(throwawayPathProblem(link)).toEqual(expect.any(String));
  });

  it('relative_path_is_refused', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-rel-'));
    made.push(dir);
    const cwd = process.cwd();
    process.chdir(dir);
    try {
      expect(throwawayPathProblem('sessions.db')).toEqual(expect.any(String));
    } finally {
      process.chdir(cwd);
    }
  });

  it('dotdot_segment_is_refused_even_inside_tmp', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-dots-'));
    made.push(dir);
    fs.mkdirSync(path.join(dir, 'a'));
    expect(throwawayPathProblem(`${dir}/a/../b.db`)).toEqual(expect.any(String));
  });

  it('inside_tmpdir_is_accepted', () => {
    const dir = path.join(os.tmpdir(), 'b1cal-test');
    fs.mkdirSync(dir, { recursive: true });
    made.push(dir);
    expect(throwawayPathProblem(path.join(dir, 'sessions.db'))).toBeNull();
  });

  it('the_temporary_directory_itself_is_refused', () => {
    expect(throwawayPathProblem(os.tmpdir())).toMatch(/is not inside the temporary directory/);
  });

  it('a_file_that_vanishes_after_the_walk_is_refused_not_thrown', () => {
    // The walk sees the file, then it is gone before the guard looks again: an answer either way, never a throw.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-gone-'));
    made.push(dir);
    const file = path.join(dir, 'sessions.db');
    fs.writeFileSync(file, '');
    const realLstat = nodeFs.lstatSync;
    let seen = 0;
    const spy = vi.spyOn(nodeFs, 'lstatSync').mockImplementation((p, ...rest) => {
      if (p === file && ++seen > 1) {
        throw Object.assign(new Error(`ENOENT: ${p}`), { code: 'ENOENT' });
      }
      return realLstat.call(nodeFs, p, ...rest);
    });
    try {
      expect(() => throwawayPathProblem(file)).not.toThrow();
      expect(seen, 'harness: the walk looked at the file').toBeGreaterThan(0);
    } finally {
      spy.mockRestore();
    }
  });
});

// os.tmpdir() reads TMPDIR on every call, so a bad TMPDIR moves the guard's root (B1 design §8.4). The guard refuses a
// temporary root that is the filesystem root, an ancestor of this checkout or inside it, and a path inside the
// checkout. Each case sets TMPDIR and restores it, deleting it when it was unset (assigning undefined would store the
// string "undefined").
describe('throwawayPathProblem with a bad TMPDIR', () => {
  const CHECKOUT = fs.realpathSync(path.join(REPO_SERVER, '..'));
  const PROD_RESEARCH = path.join(CHECKOUT, 'pipeline-output', 'research.db');
  const savedTmp = process.env.TMPDIR;
  const withTmp = (dir, fn) => {
    process.env.TMPDIR = dir;
    try {
      expect(os.tmpdir(), 'harness: os.tmpdir() follows TMPDIR').toBe(dir);
      return fn();
    } finally {
      if (savedTmp === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = savedTmp;
    }
  };

  it('tmpdir_at_the_filesystem_root_is_refused', () => {
    const fsRoot = path.parse(CHECKOUT).root;
    withTmp(fsRoot, () => {
      expect(throwawayPathProblem(PROD_RESEARCH)).toMatch(/is the filesystem root/);
      expect(throwawayPathProblem(path.join(fsRoot, 'etc', 'passwd'))).toMatch(
        /is the filesystem root/
      );
    });
  });

  it('tmpdir_at_the_checkout_is_refused', () => {
    withTmp(CHECKOUT, () => {
      expect(throwawayPathProblem(PROD_RESEARCH)).toMatch(/holds the checkout/);
    });
  });

  it('tmpdir_an_ancestor_of_the_checkout_is_refused', () => {
    // A path beside the checkout, inside the bad root and outside the checkout: only the ancestor rule refuses it.
    const parent = path.dirname(CHECKOUT);
    withTmp(parent, () => {
      expect(
        throwawayPathProblem(path.join(parent, 'b1-beside-the-checkout', 'sessions.db'))
      ).toMatch(/holds the checkout/);
    });
  });

  it('tmpdir_inside_the_checkout_is_refused', () => {
    const inside = path.join(CHECKOUT, 'server');
    withTmp(inside, () => {
      expect(throwawayPathProblem(path.join(inside, 'b1-no-such-dir', 'sessions.db'))).toMatch(
        /is inside the checkout/
      );
    });
  });

  it('control: an ordinary TMPDIR outside the checkout still accepts', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-tmpdir-'));
    made.push(dir);
    withTmp(dir, () => {
      expect(throwawayPathProblem(path.join(dir, 'sessions.db'))).toBeNull();
    });
  });

  it('a_sibling_whose_name_extends_the_temporary_directory_is_refused', () => {
    // `<tmp>foo/` starts with the characters of `<tmp>` and is not inside it.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-sib-'));
    made.push(dir, `${dir}foo`);
    withTmp(dir, () => {
      expect(throwawayPathProblem(`${dir}foo${path.sep}sessions.db`)).toMatch(
        /is not inside the temporary directory/
      );
    });
  });

  // Last, so it runs after the cases that set TMPDIR.
  it('control: TMPDIR is restored after each case', () => {
    expect(process.env.TMPDIR).toBe(savedTmp);
  });
});

// The guard takes its checkout from its own location. These cases load a copy of the module from a checkout built
// in the temporary directory, so where the guard stands is under the test's control (§C272).
describe('throwawayPathProblem in a checkout of its own', () => {
  const GUARD = path.join(REPO_SERVER, 'lib', 'throwawayPath.js');
  const savedTmp = process.env.TMPDIR;
  const withTmp = (dir, fn) => {
    process.env.TMPDIR = dir;
    try {
      return fn();
    } finally {
      if (savedTmp === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = savedTmp;
    }
  };
  /** A copy of the guard at <checkout>/server/lib/, loaded fresh: its checkout is `checkout`. */
  function guardIn(checkout) {
    const copy = path.join(checkout, 'server', 'lib', 'throwawayPath.js');
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.copyFileSync(GUARD, copy);
    return require(copy);
  }
  /** git in `cwd`, with the caller's GIT_* variables dropped and an identity for the commit. */
  function git(args, cwd) {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)));
    const r = spawnSync(
      'git',
      [
        '-c',
        'user.name=b1',
        '-c',
        'user.email=b1@example.invalid',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd, env, encoding: 'utf8' }
    );
    expect(r.status, `harness: git ${args.join(' ')}: ${r.stderr}`).toBe(0);
  }

  it('a_checkout_under_the_temporary_directory_is_refused_naming_the_remedy', () => {
    // A path cannot tell a checkout inside the temporary directory from a TMPDIR set to an ancestor such as $HOME, so
    // the refusal stands; it names the remedy, and the remedy works.
    const checkout = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-co-'));
    made.push(checkout);
    const guard = guardIn(checkout);
    const root = fs.realpathSync(os.tmpdir());
    expect(guard.throwawayPathProblem(path.join(root, 'b1cal-elsewhere', 'sessions.db'))).toMatch(
      /holds the checkout .*point TMPDIR at a directory outside it/
    );
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-co-tmp-'));
    made.push(outside);
    withTmp(outside, () => {
      expect(guard.throwawayPathProblem(path.join(outside, 'sessions.db'))).toBeNull();
    });
  });

  it('a_linked_worktree_protects_its_main_checkout_too', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-wt-'));
    made.push(base);
    const main = path.join(base, 'main');
    fs.mkdirSync(main);
    git(['init', '-q'], main);
    fs.writeFileSync(path.join(main, 'README'), 'b1\n');
    git(['add', 'README'], main);
    git(['commit', '-q', '-m', 'b1'], main);
    const worktree = path.join(main, '.worktrees', 'x');
    git(['worktree', 'add', '-q', '-b', 'b1-x', worktree], main);
    expect(fs.statSync(path.join(worktree, '.git')).isFile(), 'harness: a linked worktree').toBe(
      true
    );
    const guard = guardIn(worktree);
    // An odd TMPDIR inside the main checkout, outside the worktree: the main checkout's own research file.
    const mainOutput = path.join(main, 'pipeline-output');
    fs.mkdirSync(mainOutput);
    withTmp(mainOutput, () => {
      expect(guard.throwawayPathProblem(path.join(mainOutput, 'research.db'))).toBe(
        `the temporary directory ${fs.realpathSync(mainOutput)} is inside the checkout ${fs.realpathSync(main)}`
      );
    });
    // Control: from the worktree, an ordinary TMPDIR outside both checkouts still accepts.
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-wt-tmp-'));
    made.push(outside);
    withTmp(outside, () => {
      expect(guard.throwawayPathProblem(path.join(outside, 'sessions.db'))).toBeNull();
    });
  });

  it('a_git_file_it_cannot_follow_refuses_every_path', () => {
    // A guard that cannot tell where it stands fails closed.
    const checkout = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-badgit-'));
    made.push(checkout);
    fs.writeFileSync(path.join(checkout, '.git'), 'gitdir: /b1-no-such-dir/.git/worktrees/x\n');
    const guard = guardIn(checkout);
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-badgit-tmp-'));
    made.push(outside);
    withTmp(outside, () => {
      expect(guard.throwawayPathProblem(path.join(outside, 'sessions.db'))).toMatch(
        /cannot tell which repository .*\.git belongs to/
      );
    });
  });

  it('control: TMPDIR is restored after each case', () => {
    expect(process.env.TMPDIR).toBe(savedTmp);
  });
});

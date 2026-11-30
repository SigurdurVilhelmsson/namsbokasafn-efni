// The throwaway-database guard (B1 design §8.4): only a path inside the temporary directory passes.
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const { throwawayPathProblem } = require('../lib/throwawayPath');
const resolveDbPath = require('../lib/dbPath');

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

  // Last, so it runs after the cases that set TMPDIR.
  it('control: TMPDIR is restored after each case', () => {
    expect(process.env.TMPDIR).toBe(savedTmp);
  });
});

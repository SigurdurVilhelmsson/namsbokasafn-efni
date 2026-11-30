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

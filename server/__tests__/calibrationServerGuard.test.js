// The calibration entry refuses to start except on a throwaway database (B1 design §8.4).
// Only the refusal paths run here. Every child is preloaded with a fixture that makes loading
// server/index.js throw at once, so a guard regression cannot migrate a database or listen.
import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const SERVER_DIR = path.join(__dirname, '..');
const ENTRY = path.join(SERVER_DIR, 'e2e', 'calibration-server.js');
const FIXTURE = path.join(__dirname, 'fixtures', 'refuse-server-index.cjs');
/**
 * The NODE_OPTIONS value that preloads `file`. NODE_OPTIONS splits at spaces outside double quotes and reads a
 * backslash in them as an escape, which is the quoting JSON.stringify writes.
 */
const preloadOption = (file) => `--require ${JSON.stringify(file)}`;

const made = [];
afterEach(() => {
  while (made.length) fs.rmSync(made.pop(), { recursive: true, force: true });
});

function spawnNode(args, dbPath, preload = FIXTURE) {
  const env = { ...process.env, NODE_OPTIONS: preloadOption(preload) };
  delete env.SESSIONS_DB_PATH;
  if (dbPath !== undefined) env.SESSIONS_DB_PATH = dbPath;
  return spawnSync(process.execPath, args, { env, encoding: 'utf8', timeout: 20000 });
}

const run = (dbPath) => spawnNode([ENTRY], dbPath);

const cases = {
  unset: undefined,
  production_file: path.join(SERVER_DIR, '..', 'pipeline-output', 'sessions.db'),
  outside_tmpdir: path.join(path.dirname(os.tmpdir()), 'b1-not-in-tmp', 'sessions.db'),
};

describe('calibration-server refuses a database outside the temporary directory', () => {
  for (const [name, dbPath] of Object.entries(cases)) {
    describe(name, () => {
      it('exits 2, names the problem and never listens', () => {
        const r = run(dbPath);
        expect(r.status).toBe(2);
        expect(r.stderr).toMatch(/calibration-server: refusing/);
        expect(`${r.stdout}${r.stderr}`).not.toMatch(
          /listening|Server started|refuse-server-index/i
        );
      });
    });
  }
});

describe('calibration-server checks the research database too', () => {
  it('research_symlink_is_refused', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-res-'));
    made.push(dir);
    const research = path.join(dir, 'research.db');
    fs.symlinkSync(path.join(path.parse(dir).root, 'b1-no-such-dir', 'research.db'), research);
    const r = run(path.join(dir, 'sessions.db'));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(research);
    expect(r.stderr).not.toMatch(/refuse-server-index/);
  });

  // Every sidecar of both databases: each is written by SQLite and must not follow a link.
  for (const sidecar of [
    'sessions.db-wal',
    'sessions.db-shm',
    'research.db-wal',
    'research.db-shm',
  ]) {
    it(`sidecar_symlink_is_refused: ${sidecar}`, () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-side-'));
      made.push(dir);
      const link = path.join(dir, sidecar);
      fs.symlinkSync(path.join(path.parse(dir).root, 'b1-no-such-dir', sidecar), link);
      const r = run(path.join(dir, 'sessions.db'));
      expect(r.status).toBe(2);
      expect(r.stderr).toContain(link);
      expect(r.stderr).not.toMatch(/refuse-server-index/);
    });
  }

  it('boot_stamp_symlink_is_refused', () => {
    // The entry writes its boot stamps beside the sessions database after loading index.js; a symlink there would
    // have that write follow it out of the temporary directory.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-boot-'));
    made.push(dir);
    const boot = path.join(dir, 'boot.json');
    fs.symlinkSync(path.join(path.parse(dir).root, 'b1-no-such-dir', 'boot.json'), boot);
    const r = run(path.join(dir, 'sessions.db'));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(boot);
    expect(r.stderr).not.toMatch(/refuse-server-index/);
  });
});

describe('the preload fixture', () => {
  const REQUIRE_INDEX = ['-e', `require(${JSON.stringify(path.join(SERVER_DIR, 'index.js'))})`];

  it('blocks a child that requires server/index.js, which never listens', () => {
    const r = spawnNode(REQUIRE_INDEX);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('refuse-server-index: loading server/index.js is forbidden');
    expect(`${r.stdout}${r.stderr}`).not.toMatch(/listening|Server started/i);
  });

  it('still preloads from a path with a space in it', () => {
    // A checkout path can hold a space. The fixture finds server/index.js from its own location, so it is reached
    // through a symlinked directory (Node loads it from its real path) rather than copied.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-space-'));
    made.push(dir);
    const spaced = path.join(dir, 'fixtures with a space');
    fs.symlinkSync(path.dirname(FIXTURE), spaced, 'dir');
    const r = spawnNode(REQUIRE_INDEX, undefined, path.join(spaced, path.basename(FIXTURE)));
    expect(r.stderr).toContain('refuse-server-index: loading server/index.js is forbidden');
  });
});

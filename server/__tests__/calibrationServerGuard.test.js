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
const PRELOAD = `--require ${FIXTURE}`;

const made = [];
afterEach(() => {
  while (made.length) fs.rmSync(made.pop(), { recursive: true, force: true });
});

function spawnNode(args, dbPath) {
  const env = { ...process.env, NODE_OPTIONS: PRELOAD };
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

  it('sidecar_symlink_is_refused', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1cal-wal-'));
    made.push(dir);
    const wal = path.join(dir, 'sessions.db-wal');
    fs.symlinkSync(path.join(path.parse(dir).root, 'b1-no-such-dir', 'x-wal'), wal);
    const r = run(path.join(dir, 'sessions.db'));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(wal);
  });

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
  it('blocks a child that requires server/index.js, which never listens', () => {
    const r = spawnNode(['-e', `require(${JSON.stringify(path.join(SERVER_DIR, 'index.js'))})`]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('refuse-server-index: loading server/index.js is forbidden');
    expect(`${r.stdout}${r.stderr}`).not.toMatch(/listening|Server started/i);
  });
});

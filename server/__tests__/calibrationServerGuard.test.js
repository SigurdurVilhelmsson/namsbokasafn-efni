// The calibration entry refuses to start except on a throwaway database (B1 design §8.4).
// Only the refusal paths run here; no case starts a listening server.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'child_process';
import os from 'os';
import path from 'path';

const SERVER_DIR = path.join(__dirname, '..');
const ENTRY = path.join(SERVER_DIR, 'e2e', 'calibration-server.js');

function run(dbPath) {
  const env = { ...process.env };
  delete env.SESSIONS_DB_PATH;
  if (dbPath !== undefined) env.SESSIONS_DB_PATH = dbPath;
  return spawnSync(process.execPath, [ENTRY], { env, encoding: 'utf8', timeout: 20000 });
}

const cases = {
  unset: undefined,
  production_file: path.join(SERVER_DIR, '..', 'pipeline-output', 'sessions.db'),
  outside_tmpdir: path.join(path.dirname(os.tmpdir()), 'b1-not-in-tmp', 'sessions.db'),
};

describe('calibration-server refuses a database outside the temporary directory', () => {
  for (const [name, dbPath] of Object.entries(cases)) {
    describe(name, () => {
      const r = run(dbPath);
      it('exits with status 2', () => expect(r.status).toBe(2));
      it('names the problem on stderr', () =>
        expect(r.stderr).toMatch(/calibration-server: refusing/));
      it('prints no listening line', () =>
        expect(`${r.stdout}${r.stderr}`).not.toMatch(/listening|Server started/i));
    });
  }
});

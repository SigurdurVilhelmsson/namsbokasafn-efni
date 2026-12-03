// server/__tests__/researchLedgerRestore.test.js
//
// §C252, the fix's own test on a pre-withdrawal copy (design docs/superpowers/specs/
// 2026-12-03-c252-withdrawal-ledger-design.md §7.1). It replaces researchSessionsRestore.test.js, which replayed the
// finding's precondition and could not see a fix.
//
// THE RESTORE, as the runbook does it: a copy of sessions.db is taken while the interval is live (VACUUM INTO, a
// consistent copy like backup-db.sh's); the editor withdraws (the route's two commits: withdraw, then the immediate
// deletion, which writes the ledger row); the copy is put in place of sessions.db (researchConsent._setTestDb on the
// copy file) and the server restarts (researchDb._reset). The research file is the real one, derived into this temp
// directory, opened through resolveResearchDbPath like production: never _setTestDb, which getHandle returns before
// any open, so the reconcile would never run.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);

// Env BEFORE any server require: the research file derives into this temp directory, never pipeline-output/.
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'research-ledger-restore-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-research-ledger-restore';

const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const { resolveResearchDbPath } = require('../lib/researchDbPath');
const researchDb = require('../services/researchDb');
const researchLog = require('../services/researchLog');
const researchConsent = require('../services/researchConsent');
const researchConsentText = require('../lib/researchConsentText');
const { deleteIntervalRowsNow } = require('../services/researchDeletion');
const { dueIntervals } = require('../scripts/research-withdrawal');
const logger = require('../lib/logger');
const {
  APPROVED,
  makeUser,
  readResearch,
  wipeResearchRows,
} = require('./helpers/researchFixture.cjs');

const { researchPath } = resolveResearchDbPath();
let userSeq = 0;
let copySeq = 0;
let restored = null;

const live = () => researchConsent.getSessionsDb();
const newUser = () => makeUser(`p-ledger-${++userSeq}`);
const start = (userId) =>
  researchConsent.recordDecision({
    userId,
    decision: 'consented',
    text: APPROVED[0],
    nowMs: Date.now(),
  }).intervalId;
/** The route's withdrawal: its own commit, then the immediate deletion (which writes the ledger row). */
function withdrawAtRoute(userId, intervalId, wd) {
  expect(researchConsent.withdraw({ userId, nowMs: wd })).toEqual({ withdrawn: true, intervalId });
  deleteIntervalRowsNow(intervalId);
}
/** A consistent copy of the live sessions.db, as backup-db.sh takes one. @returns {string} its path */
function copySessions() {
  const p = path.join(tmpRoot, `sessions-copy-${++copySeq}.db`);
  live().exec(`VACUUM INTO '${p}'`);
  return p;
}
/** The runbook's restore and restart: the copy in place of sessions.db, the research handle closed. */
function restoreAndRestart(copyPath) {
  restored = new Database(copyPath);
  researchConsent._setTestDb(restored);
  researchDb._reset();
  return restored;
}
const startRow = (db, id) => db.prepare('SELECT * FROM research_consent WHERE id = ?').get(id);
function withResearch(fn) {
  const db = readResearch();
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
function withResearchWrite(fn) {
  const db = new Database(researchPath, { timeout: 1000 });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const ledgerIds = () =>
  withResearch((db) =>
    db
      .prepare('SELECT interval_id FROM withdrawal_ledger ORDER BY interval_id')
      .pluck()
      .all()
      .map(Number)
  );
const dueOn = (sessions) => withResearch((research) => dueIntervals(sessions, research));
function bytesOf(file) {
  const parts = [fs.readFileSync(file)];
  if (fs.existsSync(`${file}-wal`)) parts.push(fs.readFileSync(`${file}-wal`));
  return Buffer.concat(parts);
}

beforeAll(() => {
  runAllMigrations();
  researchConsentText._setTestApprovedTexts(APPROVED);
  researchDb.openAtBoot();
});

beforeEach(() => {
  live().exec('DELETE FROM research_consent; DELETE FROM research_capture_losses;');
  withResearchWrite((w) => {
    wipeResearchRows(w);
    w.exec('DELETE FROM withdrawal_ledger');
  });
  researchDb._reset();
  expect(researchDb.openAtBoot().ok).toBe(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  researchConsent._setTestDb(null);
  if (restored) restored.close();
  restored = null;
  researchDb._reset();
});

afterAll(() => {
  researchDb._reset();
  researchConsentText._setTestApprovedTexts(null);
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe('a sessions.db restore from a pre-withdrawal copy, then the server starts (§C252 §5.4)', () => {
  it('at start: after openAtBoot, captureStateFor is not capturing, the starting row carries the ledger time, and the interval is due', () => {
    const user = newUser();
    const I = start(user);
    researchLog.ensureKey(I);
    const copy = copySessions();
    const wd = Date.now() + 1000;
    withdrawAtRoute(user, I, wd);
    const db = restoreAndRestart(copy);
    // The control: the copy really is from before the withdrawal.
    expect(startRow(db, I).withdrawn_at_ms).toBeNull();
    expect(researchConsent.captureStateFor(user).capturing).toBe(true);

    expect(researchDb.openAtBoot()).toEqual({ ok: true });
    expect(researchConsent.captureStateFor(user)).toEqual({ capturing: false });
    expect(startRow(db, I).withdrawn_at_ms).toBe(wd);
    expect(startRow(db, I).deletion_done_at_ms).toBeNull();
    expect(dueOn(db)).toEqual([I]);
  });

  it('a renewed interval in the copy: after openAtBoot, capture is off and only the starting row changed', () => {
    const user = newUser();
    const I = start(user);
    const renewal = Number(
      live()
        .prepare(
          `INSERT INTO research_consent (user_id, decision, interval_id, consent_text_version, consent_text_sha256,
             given_at_ms) VALUES (?, 'consented', ?, ?, ?, ?)`
        )
        .run(user, I, APPROVED[0].version, APPROVED[0].sha256, Date.now() + 10).lastInsertRowid
    );
    const copy = copySessions();
    const wd = Date.now() + 1000;
    withdrawAtRoute(user, I, wd);
    const db = restoreAndRestart(copy);
    expect(researchConsent.captureStateFor(user).capturing).toBe(true); // the control

    researchDb.openAtBoot();
    expect(researchConsent.captureStateFor(user)).toEqual({ capturing: false });
    expect(startRow(db, I).withdrawn_at_ms).toBe(wd);
    expect(startRow(db, renewal).withdrawn_at_ms).toBeNull();
  });

  it('id floor: after openAtBoot the next consent gets an id above every id in editor_keys and the ledger', () => {
    const user = newUser();
    const I = start(user);
    const copy = copySessions(); // its sequence stops at I
    withdrawAtRoute(user, I, Date.now() + 1000);
    const later = newUser();
    const J = start(later); // consented after the copy: the restore loses its row, its key stays
    researchLog.ensureKey(J);
    expect(J).toBeGreaterThan(I);
    restoreAndRestart(copy);

    researchDb.openAtBoot();
    const next = start(newUser());
    expect(next).toBeGreaterThan(J);
  });

  it('gap fill at open: a withdrawal whose ledger write failed (research write lock held at the time) is in the ledger after a restart', () => {
    const user = newUser();
    const I = start(user);
    const holder = new Database(researchPath, { timeout: 1000 });
    try {
      holder.exec('BEGIN IMMEDIATE');
      expect(researchConsent.withdraw({ userId: user, nowMs: Date.now() + 1000 }).withdrawn).toBe(
        true
      );
      expect(deleteIntervalRowsNow(I).research).toBe('failed'); // busy: no ledger row
    } finally {
      holder.exec('ROLLBACK');
      holder.close();
    }
    expect(ledgerIds()).toEqual([]); // the control

    researchDb._reset();
    expect(researchDb.openAtBoot()).toEqual({ ok: true });
    expect(ledgerIds()).toEqual([I]);
  });

  it("a reconcile that throws fails the open: getHandle throws RESEARCH_UNAVAILABLE, reason 'unavailable', not sticky, no log line", () => {
    const user = newUser();
    const I = start(user);
    const copy = copySessions();
    withdrawAtRoute(user, I, Date.now() + 1000);
    const db = restoreAndRestart(copy);
    db.exec(
      "CREATE TRIGGER no_update BEFORE UPDATE ON research_consent BEGIN SELECT RAISE(ABORT, 'refused'); END"
    );
    const lines = [vi.spyOn(logger, 'info'), vi.spyOn(logger, 'warn'), vi.spyOn(logger, 'error')];

    let thrown = null;
    try {
      researchDb.getHandle();
    } catch (err) {
      thrown = err;
    }
    expect(thrown && thrown.code).toBe('RESEARCH_UNAVAILABLE');
    expect(researchDb.status()).toMatchObject({
      state: 'unavailable',
      reason: 'unavailable',
      sticky: false,
    });
    expect(researchDb.openedSinceStart()).toBe(false);
    for (const spy of lines) expect(spy).not.toHaveBeenCalled();
    expect(researchConsent.captureStateFor(user).capturing).toBe(true); // nothing half-applied
  });

  it('nothing to do: with an empty ledger and no withdrawn row, openAtBoot leaves sessions.db byte-identical', () => {
    const user = newUser();
    const I = start(user);
    researchLog.ensureKey(I);
    researchDb._reset();
    const sessionsFile = process.env.SESSIONS_DB_PATH;
    live().pragma('wal_checkpoint(TRUNCATE)');
    const before = bytesOf(sessionsFile);
    expect(researchDb.openAtBoot()).toEqual({ ok: true });
    expect(bytesOf(sessionsFile).equals(before)).toBe(true);
  });

  it('openedSinceStart: false after _reset, true after a successful open, true with _setTestDb', () => {
    researchDb._reset();
    expect(researchDb.openedSinceStart()).toBe(false);
    researchDb.openAtBoot();
    expect(researchDb.openedSinceStart()).toBe(true);
    researchDb._reset();
    const stand = new Database(':memory:');
    try {
      researchDb._setTestDb(stand);
      expect(researchDb.openedSinceStart()).toBe(true);
    } finally {
      researchDb._setTestDb(null);
      stand.close();
    }
  });
});

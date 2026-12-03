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
const researchTicks = require('../services/researchTicks');
const serverCommit = require('../lib/serverCommit');
const researchConsent = require('../services/researchConsent');
const researchConsentText = require('../lib/researchConsentText');
const { deleteIntervalRowsNow } = require('../services/researchDeletion');
const { dueIntervals, runWithdrawal } = require('../scripts/research-withdrawal');
const { ensureResearchSchema } = require('../lib/researchSchema');
const { CONSENT_RECORDS, effectiveMs } = require('../lib/retentionDates');
const logger = require('../lib/logger');
const {
  APPROVED,
  makeUser,
  readResearch,
  wipeResearchRows,
  saveEvent,
  losses,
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
  serverCommit._setTestServerCommit({
    serverCommit: 'c'.repeat(40),
    commitSource: 'deploy-file',
    codeDirty: 0,
  });
  researchDb.openAtBoot();
});

beforeEach(() => {
  live().exec(
    'DELETE FROM research_consent; DELETE FROM research_capture_losses; DELETE FROM research_deletions;'
  );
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
  serverCommit._setTestServerCommit(null);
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

// The state a restore leaves, without swapping files: sessions.db says the interval is live, and the research file's
// ledger says it was withdrawn. The live file stays in place, so userService (which fixed its path at load) still
// finds the actor, and researchLog.record runs end to end.
let actSeq = 0;
function member() {
  const pid = `p-ledger-m${++userSeq}`;
  const id = makeUser(pid);
  const I = start(id);
  return { pid, id, I, startedAtMs: startRow(live(), I).given_at_ms };
}
const plantLedgerRow = (I, startedAtMs, wd = Date.now()) =>
  withResearchWrite((w) =>
    w
      .prepare(
        'INSERT INTO withdrawal_ledger (interval_id, interval_started_at_ms, withdrawn_at_ms) VALUES (?, ?, ?)'
      )
      .run(I, startedAtMs, wd)
  );
const act = (pid, over = {}) =>
  researchLog.record(
    saveEvent({ actorProviderId: pid, clientActionId: `ledger-act-${++actSeq}`, ...over })
  );
const keyOf = (I) =>
  withResearch(
    (db) =>
      db.prepare('SELECT editor_key FROM editor_keys WHERE interval_id = ?').get(I)?.editor_key ??
      null
  );
const eventCount = () =>
  withResearch((db) => Number(db.prepare('SELECT COUNT(*) FROM research_events').pluck().get()));
function holdingResearchWriteLock(fn) {
  const holder = new Database(researchPath, { timeout: 1000 });
  try {
    holder.exec('BEGIN IMMEDIATE');
    return fn();
  } finally {
    holder.exec('ROLLBACK');
    holder.close();
  }
}

describe('the write guard and the loss re-check (§C252 §5.7)', () => {
  it('write guard: record() after a restart writes no event, no key, no loss row, and returns skipped/withdrawn', () => {
    const m = member();
    plantLedgerRow(m.I, m.startedAtMs);
    researchDb._reset(); // capture is decided before the open that reapplies

    expect(act(m.pid)).toEqual({ status: 'skipped', reason: 'withdrawn' });
    expect(eventCount()).toBe(0);
    expect(keyOf(m.I)).toBeNull();
    expect(losses()).toEqual([]);
  });

  it('loss re-check: the write lock is held; record() opens the file (which reapplies), its BEGIN IMMEDIATE fails busy: no loss row', () => {
    const m = member();
    plantLedgerRow(m.I, m.startedAtMs);
    researchDb._reset();

    const r = holdingResearchWriteLock(() => act(m.pid));
    expect(r).toEqual({ status: 'skipped', reason: 'withdrawn' });
    expect(losses()).toEqual([]);
    expect(startRow(live(), m.I).withdrawn_at_ms).not.toBeNull(); // the open did reapply
  });

  it('negative control: id reuse: same id as a ledger row, a different start: captures normally under its own key', () => {
    const m = member();
    plantLedgerRow(m.I, m.startedAtMs - 1000); // an earlier interval that had this id before a restore
    researchDb._reset();

    expect(act(m.pid).status).toBe('written');
    expect(keyOf(m.I)).not.toBeNull();
    expect(eventCount()).toBe(1);
    expect(startRow(live(), m.I).withdrawn_at_ms).toBeNull();
  });

  it('ticks: openSession for a ledgered interval refuses, and ingestTicks writes nothing', () => {
    const m = member();
    const T = Date.now();
    const opened = researchTicks.openSession({
      providerId: m.pid,
      page: 'segment-editor',
      book: 'efnafraedi-2e',
      prevSessions: [],
      nowMs: T,
    });
    expect(opened.capture).toBe(true); // the control: a session before the ledger row
    // The handle stays open with no reapply since: only the guard can stop these writes.
    plantLedgerRow(m.I, m.startedAtMs);
    expect(
      researchTicks.openSession({
        providerId: m.pid,
        page: 'segment-editor',
        book: 'efnafraedi-2e',
        prevSessions: [],
        nowMs: T,
      }).capture
    ).toBe(false);
    const tick = {
      seq: 1,
      kind: 'tick',
      durMs: 5000,
      idleMs: 1200,
      acts: 3,
      awayMs: null,
      sameSegment: null,
      modal: null,
      chapter: 1,
      moduleId: 'm98001',
      segmentId: 'm98001:para:a',
      occurrence: 0,
      wallMs: T + 5000,
    };
    expect(
      researchTicks.ingestTicks({
        providerId: m.pid,
        sessionId: opened.sessionId,
        ticks: [tick],
        nowMs: T + 6000,
      })
    ).toEqual({ capture: false });
    expect(
      withResearch((db) => Number(db.prepare('SELECT COUNT(*) FROM research_ticks').pluck().get()))
    ).toBe(0);
    expect(
      withResearch((db) =>
        Number(db.prepare('SELECT COUNT(*) FROM research_sessions').pluck().get())
      )
    ).toBe(1);
  });
});

describe("[USER]'s ruling B: losses unattributed until the research file has opened once since start (§C252 §6)", () => {
  it('with the research file unopenable since start, a loss is a consent-unknown row with interval_id NULL, and the consent flag stays clear', () => {
    const m = member();
    researchDb._setTestPaths({
      researchPath: path.join(tmpRoot, 'nowhere', 'research.db'),
      editorialPath: process.env.SESSIONS_DB_PATH,
    });
    try {
      const r = act(m.pid);
      expect(r).toMatchObject({ status: 'lost', reason: 'consent-unknown', ledgered: true });
      expect(losses()).toEqual([
        expect.objectContaining({ interval_id: null, error_class: 'consent-unknown' }),
      ]);
      expect(researchLog.consentLookupFailing()).toBe(false);
    } finally {
      researchDb._setTestPaths(null);
    }
  });

  it('control: after one successful open, the same kind of loss is attributed to the interval', () => {
    const m = member(); // beforeEach opened the file
    const r = holdingResearchWriteLock(() => act(m.pid));
    expect(r).toMatchObject({ status: 'lost', reason: 'busy' });
    expect(losses()).toEqual([expect.objectContaining({ interval_id: m.I, error_class: 'busy' })]);
  });
});

// research-withdrawal.js, in each research cycle (design §5.3–§5.5, §5.8). It opens both files by path, so a restored
// copy is simply the sessionsPath it is given; no server restart is involved.
const cycle = (sessionsPath, over = {}) =>
  runWithdrawal({ researchPath, sessionsPath, write: true, busyTimeoutMs: 100, ...over });

describe('the research cycle on a pre-withdrawal copy (§C252 §5.3–§5.5)', () => {
  it('in the cycle: no server start; runWithdrawal --write on the copy re-applies, deletes the key, records done', () => {
    const user = newUser();
    const I = start(user);
    researchLog.ensureKey(I);
    const copy = copySessions();
    const wd = Date.now() + 1000;
    withdrawAtRoute(user, I, wd);

    const report = cycle(copy);
    expect(report).toMatchObject({ reapplied: [I], due: [I], verified: [I], ok: true });
    expect(keyOf(I)).toBeNull();
    const db = new Database(copy, { readonly: true });
    try {
      expect(startRow(db, I).withdrawn_at_ms).toBe(wd);
      expect(startRow(db, I).deletion_done_at_ms).not.toBeNull();
    } finally {
      db.close();
    }
  });

  it('gap fill in the cycle: a withdrawal made while the research file was unavailable gets its ledger row on the next --write', () => {
    const user = newUser();
    const I = start(user);
    researchDb._setTestPaths({
      researchPath: path.join(tmpRoot, 'nowhere', 'research.db'),
      editorialPath: process.env.SESSIONS_DB_PATH,
    });
    try {
      withdrawAtRoute(user, I, Date.now() + 1000); // the immediate deletion cannot reach the file
    } finally {
      researchDb._setTestPaths(null);
    }
    expect(ledgerIds()).toEqual([]); // the control

    expect(cycle(process.env.SESSIONS_DB_PATH)).toMatchObject({ filled: [I], ok: true });
    expect(ledgerIds()).toEqual([I]);
  });

  it('ledger-only due: the copy predates the consent; the withdrawal not done: --write deletes the key and records it; a second run finds nothing due', () => {
    const copy = copySessions(); // before the consent: the restore loses the whole interval
    const user = newUser();
    const I = start(user);
    researchLog.ensureKey(I);
    withdrawAtRoute(user, I, Date.now() + 1000); // the key row stays for the script
    expect(keyOf(I)).not.toBeNull();

    expect(cycle(copy)).toMatchObject({ due: [I], verified: [I], ok: true });
    expect(keyOf(I)).toBeNull();
    const db = new Database(copy, { readonly: true });
    try {
      expect(
        db
          .prepare("SELECT interval_id FROM research_deletions WHERE kind = 'withdrawal'")
          .pluck()
          .all()
      ).toEqual([I]);
    } finally {
      db.close();
    }
    expect(cycle(copy)).toMatchObject({ due: [], ok: true });
  });
});

describe('research-withdrawal.js, the ledger steps (§C252 §5.4, §5.8, §5.9)', () => {
  const sessionsFile = () => process.env.SESSIONS_DB_PATH;
  function checkpointBoth() {
    live().pragma('wal_checkpoint(TRUNCATE)');
    withResearchWrite((w) => w.pragma('wal_checkpoint(TRUNCATE)'));
  }

  it('a dry run reports filled and reapplied and changes no byte of either file', () => {
    const user = newUser();
    const I = start(user);
    live()
      .prepare('UPDATE research_consent SET withdrawn_at_ms = ? WHERE id = ?')
      .run(Date.now(), I);
    const other = newUser();
    const J = start(other);
    plantLedgerRow(J, startRow(live(), J).given_at_ms);
    researchDb._reset(); // the server's handle closed: only this run touches the files
    checkpointBoth();
    const before = [bytesOf(sessionsFile()), bytesOf(researchPath)];

    expect(cycle(sessionsFile(), { write: false })).toMatchObject({
      write: false,
      filled: [I],
      reapplied: [J],
      ledger: 'kept',
      ok: true,
    });
    expect(bytesOf(sessionsFile()).equals(before[0])).toBe(true);
    expect(bytesOf(researchPath).equals(before[1])).toBe(true);
  });

  it('nothing to do: --write twice changes no byte of either file', () => {
    const user = newUser();
    researchLog.ensureKey(start(user));
    researchDb._reset();
    checkpointBoth();
    const before = [bytesOf(sessionsFile()), bytesOf(researchPath)];

    expect(cycle(sessionsFile())).toMatchObject({ due: [], filled: [], reapplied: [], ok: true });
    expect(cycle(sessionsFile())).toMatchObject({ due: [], filled: [], reapplied: [], ok: true });
    expect(bytesOf(sessionsFile()).equals(before[0])).toBe(true);
    expect(bytesOf(researchPath).equals(before[1])).toBe(true);
  });

  it("consent retention: at effectiveMs(CONSENT_RECORDS) --write empties the ledger (ledger: 'emptied'); a moment before, it is kept", () => {
    plantLedgerRow(41, 1000, 2000); // no consent row, no key: never due
    const at = effectiveMs(CONSENT_RECORDS);

    expect(cycle(sessionsFile(), { nowMs: at - 1 })).toMatchObject({ ledger: 'kept', ok: true });
    expect(ledgerIds()).toEqual([41]);
    expect(cycle(sessionsFile(), { nowMs: at })).toMatchObject({
      ledger: 'emptied',
      filled: [],
      reapplied: [],
      ok: true,
    });
    expect(ledgerIds()).toEqual([]);
  });

  it('after CONSENT_RECORDS the cycle fills nothing back: no ledger regrows from consent rows not yet deleted', () => {
    const user = newUser();
    const I = start(user);
    live()
      .prepare('UPDATE research_consent SET withdrawn_at_ms = ? WHERE id = ?')
      .run(Date.now(), I);
    expect(cycle(sessionsFile(), { nowMs: effectiveMs(CONSENT_RECORDS) })).toMatchObject({
      filled: [],
      ok: true,
    });
    expect(ledgerIds()).toEqual([]);
  });

  it('after CONSENT_RECORDS a second --write with the ledger already empty changes no byte (final review M7)', () => {
    plantLedgerRow(43, 1000, 2000);
    const at = effectiveMs(CONSENT_RECORDS);
    expect(cycle(sessionsFile(), { nowMs: at })).toMatchObject({ ledger: 'emptied', ok: true });
    researchDb._reset();
    checkpointBoth();
    // Another connection stays open, as the server's handle does in production: otherwise the run's close is the
    // last one, SQLite checkpoints and deletes the -wal, and an empty write would leave no trace to measure.
    const holder = new Database(researchPath, { readonly: true });
    try {
      holder.prepare('SELECT 1').get();
      const before = [bytesOf(sessionsFile()), bytesOf(researchPath)];
      expect(cycle(sessionsFile(), { nowMs: at })).toMatchObject({ ledger: 'kept', ok: true });
      expect(bytesOf(sessionsFile()).equals(before[0])).toBe(true);
      expect(bytesOf(researchPath).equals(before[1])).toBe(true);
    } finally {
      holder.close();
    }
  });

  it("after CONSENT_RECORDS the server's open reconciles nothing either: no ledger regrows at a start (final review I1)", () => {
    const user = newUser();
    const I = start(user);
    live()
      .prepare('UPDATE research_consent SET withdrawn_at_ms = ? WHERE id = ?')
      .run(Date.now(), I);
    researchDb._reset();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(effectiveMs(CONSENT_RECORDS));
      expect(researchDb.openAtBoot()).toEqual({ ok: true });
    } finally {
      vi.useRealTimers();
    }
    expect(ledgerIds()).toEqual([]);
  });

  it('a v3 research file: a dry run creates nothing; --write brings it to version 4 before reconciling', () => {
    const v3 = path.join(tmpRoot, `research-v3-${++copySeq}.db`);
    const db = new Database(v3);
    try {
      ensureResearchSchema(db);
      db.exec('DROP TABLE withdrawal_ledger');
      db.pragma('user_version = 3');
    } finally {
      db.close();
    }
    const tables = () => {
      const r = new Database(v3, { readonly: true });
      try {
        return {
          version: Number(r.pragma('user_version', { simple: true })),
          ledger: Boolean(
            r.prepare("SELECT 1 FROM sqlite_master WHERE name = 'withdrawal_ledger'").get()
          ),
        };
      } finally {
        r.close();
      }
    };
    const dry = runWithdrawal({ researchPath: v3, sessionsPath: sessionsFile(), write: false });
    expect(dry).toMatchObject({ filled: [], reapplied: [], ok: true });
    expect(tables()).toEqual({ version: 3, ledger: false });

    expect(
      runWithdrawal({
        researchPath: v3,
        sessionsPath: sessionsFile(),
        write: true,
        busyTimeoutMs: 100,
      })
    ).toMatchObject({ ok: true });
    expect(tables()).toEqual({ version: 4, ledger: true });
  });
});

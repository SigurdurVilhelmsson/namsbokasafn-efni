/**
 * The lazy handle on the research file, research.db (spec §5.1).
 *
 * - better-sqlite3's default busy wait is 5000 ms and synchronous: it blocks the
 *   event loop. A short wait (BUSY_TIMEOUT_MS) turns a blocked write into a
 *   counted loss instead of a stalled server. After a write fails busy, getHandle
 *   fails fast as `busy` for one more BUSY_TIMEOUT_MS (the cool-off), so a request
 *   that records many events (a propagation) pays one wait, not one per event.
 * - The file is created only by `openSync(…, 0o600)`, and only while no
 *   `consented` row exists: a fresh file would re-key every editor and detach the
 *   data already captured, so once anyone has consented a missing file (or an
 *   existing one with no schema) is an outage, never a reason to start over.
 * - Safe integers are on (decision 4): ids above 2^53 survive the round trip, and
 *   so a pragma on this handle reads as a BigInt.
 * - An open handle is re-checked against its path on every getHandle (one stat): a
 *   file deleted, moved or replaced under it would otherwise keep taking writes into
 *   an inode nobody can read again. Such a handle is closed and the path decided as
 *   at open, so a deleted file is the missing-file case above.
 * - The tick paths (researchTicks) take the handle through peekHandle, which never attempts an open (plan call 2):
 *   an open attempt logs at the time of the request that caused it, which would date a consenting editor's activity.
 * - Routes never require this module (T17); they go through researchEmission.
 * - Every open reconciles the withdrawal ledger with sessions.db (§C252, server/lib/withdrawalLedger.js; design
 *   docs/superpowers/specs/2026-12-03-c252-withdrawal-ledger-design.md §5.3–§5.5): gap fill, reapply, id floor, after
 *   the schema and before the handle is set. This is what undoes a sessions.db restore from an older copy, at boot
 *   (openAtBoot runs before the server listens) and at every reopen. A reconcile that throws fails the open as
 *   `unavailable` (not sticky; the retry minute applies), so an open handle always means the ledger has been applied
 *   since it opened: the tick paths, which only peek, rely on that.
 * - openedSinceStart() says whether an open has succeeded since the process started (or the last _reset, a test's
 *   restart). researchLog.lose() attributes a loss to an interval only after one has ([USER]'s ruling B, design §6):
 *   before it, a restored sessions.db may still say live for an interval the ledger says was withdrawn.
 */
const Database = require('better-sqlite3');
const fs = require('fs');
const log = require('../lib/logger');
const { resolveResearchDbPath } = require('../lib/researchDbPath');
const { ensureResearchSchema } = require('../lib/researchSchema');
const { reconcileLedger, ledgerRetired } = require('../lib/withdrawalLedger');
const researchConsent = require('./researchConsent');

const BUSY_TIMEOUT_MS = 100;
const RETRY_INTERVAL_MS = 60_000;
const STICKY = new Set(['corrupt', 'same-path']);
const unavailable = (reason) =>
  Object.assign(new Error(`research file unavailable: ${reason}`), {
    code: 'RESEARCH_UNAVAILABLE',
    reason,
  });
const isCorrupt = (code) => code === 'SQLITE_NOTADB' || /^SQLITE_CORRUPT/.test(code || '');

// `file` is the path the handle was opened on and that file's identity then (device and inode);
// `busyUntilMs` ends the cool-off a busy write starts.
const INITIAL = Object.freeze({
  handle: null,
  file: null,
  reason: null,
  lastAttemptAtMs: null,
  sticky: false,
  busyUntilMs: null,
});
let state = { ...INITIAL };
let testDb = null;
let testPaths = null;
let openedOnce = false; // an open has succeeded since the process started (or the last _reset)

// A failed open writes no line (§C269): getHandle() makes its attempts inside callers, a consenting editor's capture or
// a withdrawal among them, so a line would date the request that made it. Only the boot attempt logs (openAtBoot,
// whose time dates nothing); after boot the outage monitor's timer reports each change of state with its reason.
function fail(reason, errorCode) {
  state.handle = null;
  state.reason = reason;
  state.sticky = STICKY.has(reason);
  return { ok: false, reason, errorCode: errorCode || null };
}

function attemptOpen() {
  state.lastAttemptAtMs = Date.now();
  let db = null;
  // ONE try around everything after the timestamp: a creation failure (EACCES, ENOENT, ENOSPC) must leave through
  // fail() as RESEARCH_UNAVAILABLE (decision 20), never escape getHandle() as a raw error with a stale reason.
  try {
    const { researchPath, editorialPath } = testPaths || resolveResearchDbPath();
    if (researchPath === editorialPath) return fail('same-path');
    // Would starting this file's schema re-key editors? Only if somebody has consented.
    const consentedOrReason = () => {
      try {
        return researchConsent.anyConsentedRow() ? 'missing' : null;
      } catch {
        return 'consent-unavailable'; // cannot tell: do not create or initialise
      }
    };
    if (!fs.existsSync(researchPath)) {
      const reason = consentedOrReason();
      if (reason) return fail(reason);
      fs.closeSync(fs.openSync(researchPath, 'a', 0o600));
    }
    for (const p of [researchPath, `${researchPath}-wal`, `${researchPath}-shm`]) {
      if (fs.existsSync(p)) fs.chmodSync(p, 0o600);
    }
    db = new Database(researchPath, { timeout: BUSY_TIMEOUT_MS, fileMustExist: true });
    db.defaultSafeIntegers(true);
    // An existing file with no schema (zero bytes, or user_version 0 and no tables) is as good as missing: the
    // schema would mint a fresh set of keys. Look BEFORE the WAL pragma, which writes to an empty file.
    const hasSchema =
      db.pragma('user_version', { simple: true }) !== 0n ||
      db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' LIMIT 1").get() !== undefined;
    if (!hasSchema) {
      const reason = consentedOrReason();
      if (reason) {
        db.close();
        return fail(reason);
      }
    }
    db.pragma('journal_mode = WAL');
    const schema = ensureResearchSchema(db);
    if (!schema.ok) {
      db.close();
      return fail(isCorrupt(schema.code) ? 'corrupt' : 'unavailable', schema.code);
    }
    // §C252: the withdrawal ledger and sessions.db agree before any write can use this handle. A throw leaves through
    // the catch below as `unavailable`, with the handle never set. From CONSENT_RECORDS on the ledger is retired and
    // nothing reconciles, as in research-withdrawal.js (one rule, withdrawalLedger.ledgerRetired).
    if (!ledgerRetired(Date.now())) {
      reconcileLedger({ sessions: researchConsent.getSessionsDb(), research: db, write: true });
    }
    // WAL sidecars exist only now; keep them as private as the main file.
    for (const p of [`${researchPath}-wal`, `${researchPath}-shm`]) {
      if (fs.existsSync(p)) fs.chmodSync(p, 0o600);
    }
    const { dev, ino } = fs.statSync(researchPath);
    state = {
      ...INITIAL,
      handle: db,
      file: { path: researchPath, dev, ino },
      lastAttemptAtMs: state.lastAttemptAtMs,
    };
    openedOnce = true;
    return { ok: true };
  } catch (err) {
    if (db && db.open) db.close();
    return fail(isCorrupt(err.code) ? 'corrupt' : 'unavailable', err.code || err.name);
  }
}

/** Whether the open handle's path still names the file it was opened on. One stat; never throws. */
function stillAtPath() {
  try {
    const st = fs.statSync(state.file.path, { throwIfNoEntry: false });
    return st !== undefined && st.ino === state.file.ino && st.dev === state.file.dev;
  } catch {
    return false;
  }
}

/**
 * @returns {import('better-sqlite3').Database}
 * @throws {Error & {code: 'RESEARCH_UNAVAILABLE', reason: string}}
 */
function getHandle() {
  if (testDb) return testDb;
  // The cool-off: a write failed busy less than BUSY_TIMEOUT_MS ago, so this one would most likely wait the
  // whole timeout and fail too. Fail now instead; record counts it as a busy loss.
  if (state.busyUntilMs !== null && Date.now() < state.busyUntilMs) throw unavailable('busy');
  if (state.handle) {
    if (stillAtPath()) return state.handle;
    // Deleted, moved or replaced under the handle: close it and decide the path as at open, not after the
    // retry minute. A missing file is never recreated while a consented row exists (spec §5.1); a replaced
    // one is opened.
    closeHandle();
    const r = attemptOpen();
    if (!r.ok) throw unavailable(r.reason);
    return state.handle;
  }
  if (state.sticky) throw unavailable(state.reason);
  if (state.lastAttemptAtMs !== null && Date.now() - state.lastAttemptAtMs < RETRY_INTERVAL_MS) {
    throw unavailable(state.reason || 'unavailable');
  }
  const r = attemptOpen();
  if (!r.ok) throw unavailable(r.reason);
  return state.handle;
}

/**
 * The handle the tick paths may use, or null (plan call 2; spec §7.2, §7.5). The test DB when one is set; otherwise
 * the open handle, only while it is still at its path and no busy cool-off is running. Unlike getHandle it never
 * attempts an open, never closes the handle, never logs, never throws and changes no state: reopening is left to
 * getHandle's callers and the outage monitor's timer.
 * @returns {import('better-sqlite3').Database | null}
 */
function peekHandle() {
  try {
    if (testDb) return testDb;
    if (!state.handle) return null;
    if (state.busyUntilMs !== null && Date.now() < state.busyUntilMs) return null;
    return stillAtPath() ? state.handle : null;
  } catch {
    return null;
  }
}

/** Always attempts once; never throws. A failure is logged once, with its reason and error code (§C269: the boot is
 * the one attempt whose time dates no request).
 * @returns {{ok: true} | {ok: false, reason: string}} */
function openAtBoot() {
  let r;
  try {
    r = attemptOpen();
  } catch {
    r = { ok: false, reason: 'unavailable', errorCode: null };
  }
  if (r.ok) return r;
  log.warn(
    { reason: r.reason, errorCode: r.errorCode || null },
    'research file unavailable (spec §5.1)'
  );
  return { ok: false, reason: r.reason };
}

/**
 * The handle's state as last decided. It can disagree with peekHandle(): during a 100 ms busy cool-off, for a file
 * moved since the last getHandle, or under a test DB. Left so: the outage monitor's timer calls reopen (getHandle)
 * before every check, and its first observation follows openAtBoot by milliseconds; a check built on peekHandle
 * instead would log a 100 ms cool-off as an outage window as long as the monitor's interval.
 * @returns {{state: 'unopened'|'open'|'unavailable', reason: string|null, lastAttemptAtMs: number|null, sticky: boolean}}
 */
function status() {
  const s = state.handle ? 'open' : state.lastAttemptAtMs === null ? 'unopened' : 'unavailable';
  return {
    state: s,
    reason: state.reason,
    lastAttemptAtMs: state.lastAttemptAtMs,
    sticky: state.sticky,
  };
}

/**
 * A caller's write failed: decide whether the handle is still any good.
 * @param {{code?: string}} err
 */
function noteFailure(err) {
  const code = (err && err.code) || '';
  if (/^SQLITE_BUSY/.test(code)) {
    state.busyUntilMs = Date.now() + BUSY_TIMEOUT_MS; // the handle is kept; only the cool-off starts
  } else if (isCorrupt(code)) {
    closeHandle();
    state.reason = 'corrupt';
    state.sticky = true;
  } else if (/^SQLITE_IOERR/.test(code)) {
    closeHandle();
    state.reason = 'unavailable';
    state.sticky = false;
    state.lastAttemptAtMs = Date.now(); // the reopen waits its minute (§5.1)
  } else if (code === 'SQLITE_READONLY_DBMOVED') {
    // The file was moved or deleted under the handle: the missing-file case. The reopen waits its minute
    // and, while a consented row exists, never recreates the file (§5.1).
    closeHandle();
    state.reason = 'missing';
    state.sticky = false;
    state.lastAttemptAtMs = Date.now();
  }
}

function closeHandle() {
  try {
    if (state.handle && state.handle.open) state.handle.close();
  } catch {
    // A handle whose file is gone must still be dropped: the next getHandle decides from the path.
  }
  state.handle = null;
  state.file = null;
}

/**
 * Whether an open has succeeded since the process started (or the last _reset). True while a test DB is set: it
 * stands in for an open file. Never throws.
 * @returns {boolean}
 */
function openedSinceStart() {
  return testDb !== null || openedOnce;
}

/** Test-only; also "a restart". Leaves testPaths and testDb as they are. */
function _reset() {
  closeHandle();
  state = { ...INITIAL };
  openedOnce = false;
}

/** Test-only. @param {{researchPath: string, editorialPath: string}|null} p */
function _setTestPaths(p) {
  _reset(); // else getHandle() keeps returning the handle it holds and never reads the new paths
  testPaths = p;
}

/** Test-only. @param {import('better-sqlite3').Database|null} db */
function _setTestDb(db) {
  testDb = db;
}

module.exports = {
  BUSY_TIMEOUT_MS,
  RETRY_INTERVAL_MS,
  getHandle,
  peekHandle,
  openAtBoot,
  status,
  noteFailure,
  openedSinceStart,
  _setTestDb,
  _setTestPaths,
  _reset,
};

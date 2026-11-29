/**
 * researchTicks — the B1 tick session (spec §7.2), and the home of the tick ingest (§7.5). Routes call this module
 * and never the research handle (T17).
 *
 * - **Silence (§7.5, B-9).** Nothing here logs, on any path, and nothing throws: a log line would put a time on a
 *   consenting editor's activity. Every refusal is the same answer, so a decliner's page and an outage look alike.
 * - **Gate order (§7.2).** The page, the study book, the users row (a visitor has none: CLAUDE.md § Auth) and the
 *   live consent are all checked before the research file is touched, so a refused caller causes no research read.
 * - **No open attempt (plan call 2).** The handle comes from `researchDb.peekHandle()`, never `getHandle()`.
 * - **Append-only (plan call 1).** A session's end is a row of its own in research_session_ends, inserted once after
 *   a SELECT finds none. Research ids and integers read as BigInt on this handle; nothing here compares one.
 */
const crypto = require('crypto');
const researchDb = require('./researchDb');
const researchConsent = require('./researchConsent');
const userService = require('./userService');
const { isStudyBook } = require('../lib/researchScope');
const { B1_PARAMS } = require('../lib/b1Params');

/** The pages that tick (§7.2), as research_sessions.page's CHECK allows them. */
const PAGES = Object.freeze(['segment-editor', 'book-glossary']);
const SESSION_ID = /^[0-9a-f]{32}$/;

/** The one refusal (§7.2; plan call 3): no reason, so every refused page looks the same to the browser. */
const refusal = () => ({ capture: false, retryMs: B1_PARAMS.SESSION_RETRY_MS });

const randomHex = () => crypto.randomBytes(16).toString('hex');

/**
 * The caller's live consent interval, or null for a visitor or a member who is not consenting. Reads sessions.db
 * only; throws when that read fails (the caller refuses).
 * @returns {{ userId: number, intervalId: number } | null}
 */
function consentingCaller(providerId) {
  if (typeof providerId !== 'string' || providerId === '') return null;
  const user = userService.findByProviderId(providerId);
  if (!user) return null;
  const capture = researchConsent.captureStateFor(user.id);
  return capture.capturing ? { userId: user.id, intervalId: capture.intervalId } : null;
}

/** A session end's sequence number: what research_session_ends.final_seq's CHECK accepts, as a safe integer. */
const isFinalSeq = (n) => Number.isSafeInteger(n) && n >= 0;

/** One prevSessions entry as `{ sessionId, finalSeq }`, or null when it is malformed (or throws when read). */
function readEntry(raw) {
  try {
    if (raw === null || typeof raw !== 'object') return null;
    const { sessionId, finalSeq } = raw;
    return typeof sessionId === 'string' && SESSION_ID.test(sessionId) && isFinalSeq(finalSeq)
      ? { sessionId, finalSeq }
      : null;
  } catch {
    return null;
  }
}

/**
 * The well-formed entries among the first PREV_SESSIONS_MAX of prevSessions (§7.2). Checked here, before the write,
 * so a bad entry can never fail the transaction and cost the new session.
 */
function prevEntries(prevSessions) {
  try {
    if (!Array.isArray(prevSessions)) return [];
    return prevSessions
      .slice(0, B1_PARAMS.PREV_SESSIONS_MAX)
      .map(readEntry)
      .filter((e) => e !== null);
  } catch {
    return [];
  }
}

// Prepared once per handle, as researchLog's: a statement must never outlive the handle it was prepared on.
const statements = new WeakMap();
function statementsFor(db) {
  let s = statements.get(db);
  if (!s) {
    s = {
      selectKey: db.prepare('SELECT editor_key FROM editor_keys WHERE interval_id = ?'),
      insertKey: db.prepare('INSERT INTO editor_keys (interval_id, editor_key) VALUES (?, ?)'),
      insertSession: db.prepare(
        `INSERT INTO research_sessions (session_id, editor_key, page, book, issued_ms)
         VALUES (?, ?, ?, ?, ?)`
      ),
      sessionKey: db.prepare('SELECT editor_key FROM research_sessions WHERE session_id = ?'),
      selectEnd: db.prepare('SELECT 1 FROM research_session_ends WHERE session_id = ?'),
      insertEnd: db.prepare(
        `INSERT INTO research_session_ends (session_id, editor_key, final_seq, recorded_ms)
         VALUES (?, ?, ?, ?)`
      ),
    };
    statements.set(db, s);
  }
  return s;
}

/**
 * The key (minted if minting at consent failed, spec §5.16), the session and the ends of the caller's earlier
 * sessions, in one IMMEDIATE transaction. An entry counts only if its session exists under the caller's current key;
 * its end is inserted once, and it is acknowledged whether the end was inserted now or was already held.
 * @returns {{ sessionId: string, ack: string[] }}
 */
function writeSession(db, intervalId, { page, book, entries, nowMs }) {
  const s = statementsFor(db);
  return db
    .transaction(() => {
      let key = s.selectKey.get(intervalId)?.editor_key;
      if (!key) {
        key = randomHex();
        s.insertKey.run(intervalId, key);
      }
      const sessionId = randomHex();
      s.insertSession.run(sessionId, key, page, book, nowMs);
      const ack = [];
      for (const { sessionId: prev, finalSeq } of entries) {
        if (s.sessionKey.get(prev)?.editor_key !== key) continue; // unknown, or another key's
        if (!s.selectEnd.get(prev)) s.insertEnd.run(prev, key, finalSeq, nowMs);
        if (!ack.includes(prev)) ack.push(prev);
      }
      return { sessionId, ack };
    })
    .immediate();
}

/**
 * Open a tick session (spec §7.2; plan call 3). Never throws and never logs: any failure is the refusal.
 * @param {{ providerId: string, page: string, book: string, prevSessions?: Array<{sessionId: string, finalSeq: number}>, nowMs: number }} args
 * @returns {{ capture: false, retryMs: number }
 *   | { capture: true, sessionId: string, tickMs: number, idleCapMs: number, retryMs: number, queueMax: number,
 *       beaconMaxBytes: number, ack: string[] }}
 */
function openSession(args) {
  try {
    const { providerId, page, book, prevSessions, nowMs } = args;
    if (!PAGES.includes(page) || !Number.isSafeInteger(nowMs)) return refusal();
    if (!isStudyBook(book)) return refusal();
    const caller = consentingCaller(providerId);
    if (!caller) return refusal();
    const db = researchDb.peekHandle();
    if (!db) return refusal();
    const entries = prevEntries(prevSessions);
    const { sessionId, ack } = writeSession(db, caller.intervalId, { page, book, entries, nowMs });
    return {
      capture: true,
      sessionId,
      tickMs: B1_PARAMS.TICK_MS,
      idleCapMs: B1_PARAMS.TICK_IDLE_CAP_MS,
      retryMs: B1_PARAMS.SESSION_RETRY_MS,
      queueMax: B1_PARAMS.QUEUE_MAX,
      beaconMaxBytes: B1_PARAMS.BEACON_MAX_BYTES,
      ack,
    };
  } catch {
    return refusal();
  }
}

module.exports = { PAGES, openSession };

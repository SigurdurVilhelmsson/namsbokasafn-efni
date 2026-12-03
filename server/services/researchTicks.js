/**
 * researchTicks — the B1 tick session (spec §7.2) and the tick ingest (§7.4–§7.6). Routes call this module and
 * never the research handle (T17).
 *
 * - **Silence (§7.5, B-9).** Nothing here logs, on any path, and nothing throws: a log line would put a time on a
 *   consenting editor's activity. Every refusal is the same answer, so a decliner's page and an outage look alike.
 *   A failed research write goes to `researchDb.noteFailure` (§5.1), which logs nothing; a failed `sessions.db` read
 *   never does, since it says nothing about the research handle.
 * - **Gate order (§7.2, §7.5).** The users row (a visitor has none: CLAUDE.md § Auth) and the live consent are
 *   checked before the research file is touched, so a refused caller causes no research read. The caller's current
 *   key comes from that live interval, so the ingest checks consent before it looks up the session.
 * - **No open attempt (plan call 2).** The handle comes from `researchDb.peekHandle()`, never `getHandle()`.
 * - **Append-only (plan call 1).** A session's end is a row of its own in research_session_ends, inserted once after
 *   a SELECT finds none; a tick is inserted once after a SELECT of the session's stored sequence numbers. Integers
 *   read as BigInt on this handle, so a stored seq is compared through Number().
 */
const crypto = require('crypto');
const researchDb = require('./researchDb');
const researchConsent = require('./researchConsent');
const userService = require('./userService');
const { isStudyBook } = require('../lib/researchScope');
const { B1_PARAMS } = require('../lib/b1Params');
const { providerIdOf } = require('../lib/researchProviderId');
const { ledgerHolds } = require('../lib/withdrawalLedger');

/** The pages that tick (§7.2), as research_sessions.page's CHECK allows them. */
const PAGES = Object.freeze(['segment-editor', 'book-glossary']);
const SESSION_ID = /^[0-9a-f]{32}$/;

/** The highest sequence number a record or a session end may carry (§7.4; plan Task 4). */
const MAX_SEQ = 2 ** 31 - 1;

/** The one refusal (§7.2; plan call 3): no reason, so every refused page looks the same to the browser. */
const refusal = () => ({ capture: false, retryMs: B1_PARAMS.SESSION_RETRY_MS });

/**
 * The ingest's two answers (§7.5). `capture: false` means nothing is recorded for this caller: they are not
 * consenting, their consent cannot be confirmed (a failed sessions.db read, or any other unexpected failure in the
 * ingest, answers it too: when consent cannot be confirmed, nothing is recorded), the session is not theirs, or the
 * arguments are malformed. An unavailable research file or a failed write answers `capture: true`.
 */
const notCapturing = () => ({ capture: false });
const capturing = () => ({ capture: true });

const randomHex = () => crypto.randomBytes(16).toString('hex');

/**
 * The caller's live consent interval, or null for a visitor or a member who is not consenting. Reads sessions.db
 * only; throws when that read fails (the caller refuses).
 * @param {unknown} sub the token's `sub`, read as lib/researchProviderId reads it
 * @returns {{ userId: number, intervalId: number } | null}
 */
function consentingCaller(sub) {
  const providerId = providerIdOf(sub); // the consent routes read `sub` the same way (§C273)
  if (providerId === null) return null;
  const user = userService.findByProviderId(providerId);
  if (!user) return null;
  const capture = researchConsent.captureStateFor(user.id);
  return capture.capturing
    ? { userId: user.id, intervalId: capture.intervalId, startedAtMs: capture.startedAtMs }
    : null;
}

/**
 * A session end's sequence number, 0..2³¹−1: the one check for openSession's prevSessions and the ingest's
 * finalSeq (0 when the session sent nothing).
 */
const isFinalSeq = (n) => Number.isSafeInteger(n) && n >= 0 && n <= MAX_SEQ;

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
      // sessionKey and selectSession nearly repeat each other. Left so: two prepared statements cost nothing, and
      // merging them changes no behaviour in a file the withdrawal model check watches.
      sessionKey: db.prepare('SELECT editor_key FROM research_sessions WHERE session_id = ?'),
      selectSession: db.prepare(
        'SELECT editor_key, page, book FROM research_sessions WHERE session_id = ?'
      ),
      selectEnd: db.prepare('SELECT 1 FROM research_session_ends WHERE session_id = ?'),
      insertEnd: db.prepare(
        `INSERT INTO research_session_ends (session_id, editor_key, final_seq, recorded_ms)
         VALUES (?, ?, ?, ?)`
      ),
      selectSeqs: db.prepare('SELECT seq FROM research_ticks WHERE session_id = ?'),
      insertTick: db.prepare(
        `INSERT INTO research_ticks (session_id, seq, editor_key, kind, mode, book, chapter, module_id,
           segment_id, occurrence, dur_ms, idle_ms, acts, away_ms, same_segment, modal, wall_ms, server_time_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
function writeSession(db, intervalId, startedAtMs, { page, book, entries, nowMs }) {
  const s = statementsFor(db);
  return db
    .transaction(() => {
      // §C252 design §5.7: an interval the withdrawal ledger holds opens no session. null: the caller refuses.
      if (ledgerHolds(db, intervalId, startedAtMs)) return null;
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
 * @param {{ providerId: unknown, page: string, book: string, prevSessions?: Array<{sessionId: string, finalSeq: number}>, nowMs: number }} args
 * @returns {{ capture: false, retryMs: number }
 *   | { capture: true, sessionId: string, tickMs: number, idleCapMs: number, retryMs: number, queueMax: number,
 *       beaconMaxBytes: number, prevSessionsMax: number, ack: string[] }}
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
    let written;
    try {
      written = writeSession(db, caller.intervalId, caller.startedAtMs, {
        page,
        book,
        entries,
        nowMs,
      });
    } catch (err) {
      researchDb.noteFailure(err); // a busy write starts the cool-off (§5.1)
      return refusal();
    }
    if (written === null) return refusal(); // the ledger holds the interval (§C252)
    return {
      capture: true,
      sessionId: written.sessionId,
      tickMs: B1_PARAMS.TICK_MS,
      idleCapMs: B1_PARAMS.TICK_IDLE_CAP_MS,
      retryMs: B1_PARAMS.SESSION_RETRY_MS,
      queueMax: B1_PARAMS.QUEUE_MAX,
      beaconMaxBytes: B1_PARAMS.BEACON_MAX_BYTES,
      prevSessionsMax: B1_PARAMS.PREV_SESSIONS_MAX, // so the browser bounds what it keeps (plan Task 11)
      ack: written.ack,
    };
  } catch {
    return refusal();
  }
}

const MODALS = Object.freeze(['propagation', 'review-note', 'other']);
const MODULE_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Marks a field that failed its check, so validateRecord can tell it from a legitimate null. */
const BAD = Symbol('invalid');

const isNil = (v) => v === null || v === undefined;
const intIn = (lo, hi) => (v) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const isCount = intIn(0, Number.MAX_SAFE_INTEGER);
/** An optional field: absent reads as null; present, it must pass `ok`. */
const optional = (v, ok) => (isNil(v) ? null : ok(v) ? v : BAD);
/**
 * A field this kind of record must not carry: absent reads as null, anything else fails. Strict on purpose: a modal
 * record carrying idleMs or acts, or a tick carrying modal, is dropped whole. A mis-shaped record is a client defect,
 * and dropping it shows as a seq gap instead of storing a wrong field; activityTicks.test.js's contract test pins
 * the sending side against this function.
 */
const absent = (v) => (isNil(v) ? null : BAD);

/**
 * One tick or modal record, checked and made storable (§7.4; plan call 5), or null. Pure. The row holds only
 * numbers, strings and null, since anything else fails to bind and would cost the whole batch. A record carries no
 * book, mode or server time: those are the server's, and keys a record may not set are not copied.
 * On the book glossary page the four context fields are stored null, whatever the record says.
 * @param {unknown} raw
 * @param {{ page: string, tickMs: number }} ctx
 * @returns {{ seq: number, kind: string, durMs: number, idleMs: number|null, acts: number|null,
 *   awayMs: number|null, sameSegment: 0|1|null, modal: string|null, chapter: number|null, moduleId: string|null,
 *   segmentId: string|null, occurrence: number|null, wallMs: number } | null}
 */
function validateRecord(raw, { page, tickMs }) {
  try {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const { seq, kind, durMs, idleMs, acts, awayMs, sameSegment, modal, wallMs } = raw;
    if (kind !== 'tick' && kind !== 'modal') return null;
    const isModal = kind === 'modal';
    const glossary = page === 'book-glossary';
    const row = {
      seq: intIn(1, MAX_SEQ)(seq) ? seq : BAD,
      kind,
      // A modal keeps its whole length (plan call 5); a tick is capped at tickMs.
      durMs: (isModal ? isCount(durMs) : intIn(0, tickMs)(durMs)) ? durMs : BAD,
      idleMs: isModal ? absent(idleMs) : optional(idleMs, isCount),
      acts: isModal ? absent(acts) : optional(acts, isCount),
      awayMs: optional(awayMs, isCount),
      sameSegment: isNil(sameSegment)
        ? null
        : typeof sameSegment === 'boolean'
          ? Number(sameSegment)
          : BAD,
      modal: isModal ? (MODALS.includes(modal) ? modal : BAD) : absent(modal),
      chapter: glossary ? null : optional(raw.chapter, intIn(-1, 999)),
      moduleId: glossary
        ? null
        : optional(raw.moduleId, (v) => typeof v === 'string' && MODULE_ID.test(v)),
      segmentId: glossary
        ? null
        : optional(raw.segmentId, (v) => typeof v === 'string' && v.length >= 1 && v.length <= 200),
      occurrence: glossary ? null : optional(raw.occurrence, intIn(0, 9999)),
      wallMs: intIn(1, Number.MAX_SAFE_INTEGER)(wallMs) ? wallMs : BAD,
    };
    return Object.values(row).includes(BAD) ? null : row;
  } catch {
    return null;
  }
}

/**
 * A record's mode (§7.6), set by the server because a client claim about ownership could not be checked. Pure.
 * `holderIds` is null when the lookup failed; that and an empty list both read as unassigned.
 * @param {{ page: string, kind: string, modal: string|null, holderIds: number[]|null, userId: number }} args
 * @returns {'term-decision'|'propagation'|'editing'|'review'|'unassigned'}
 */
function modeFor({ page, kind, modal, holderIds, userId }) {
  if (page === 'book-glossary') return 'term-decision';
  if (kind === 'modal' && modal === 'propagation') return 'propagation';
  if (!Array.isArray(holderIds) || holderIds.length === 0) return 'unassigned';
  return holderIds.some((id) => Number(id) === Number(userId)) ? 'editing' : 'review';
}

/**
 * One batch's holder lookup (§7.6): cached by chapter, the book being the session's. A failed sessions.db read is
 * null (unassigned) and is not retried within the batch; a record with no chapter has no holders. A propagation
 * dialog's record is looked up too, although modeFor ignores the holders for it: the lookup is cached per chapter
 * per batch and a propagation record shares its chapter with the batch's ticks, so skipping it would save at most
 * one sessions.db read while copying modeFor's rule order into stampedRows.
 */
function holderLookup(book) {
  const cache = new Map();
  return (chapter) => {
    if (chapter === null) return [];
    if (!cache.has(chapter)) {
      let ids;
      try {
        ids = userService.chapterHolderIds(book, chapter);
      } catch {
        ids = null;
      }
      cache.set(chapter, ids);
    }
    return cache.get(chapter);
  };
}

/** The valid records among the batch's first INGEST_MAX, each with its mode (§7.5 steps 3 and 4). */
function stampedRows(ticks, session, userId) {
  let batch;
  try {
    batch = Array.isArray(ticks) ? ticks.slice(0, B1_PARAMS.INGEST_MAX) : [];
  } catch {
    batch = [];
  }
  const holders = holderLookup(session.book);
  const rows = [];
  for (const raw of batch) {
    const row = validateRecord(raw, { page: session.page, tickMs: B1_PARAMS.TICK_MS });
    if (!row) continue; // dropped: its sequence number reads as a loss (§7.5 step 3)
    const holderIds = holders(row.chapter);
    rows.push({ ...row, mode: modeFor({ page: session.page, ...row, holderIds, userId }) });
  }
  return rows;
}

/**
 * The batch's new records and, if none is held yet, the session's end, in one IMMEDIATE transaction (§7.5 step 5;
 * plan call 1). A record whose seq is already stored, or came earlier in this batch, is skipped: a resend after a
 * timeout overlaps what is stored, and one duplicate must not roll the batch back.
 */
function writeBatch(
  db,
  s,
  { intervalId, startedAtMs, sessionId, key, book, rows, finalSeq, nowMs }
) {
  return db
    .transaction(() => {
      // §C252 design §5.7: an interval the withdrawal ledger holds writes nothing. false: the caller stops the page.
      if (ledgerHolds(db, intervalId, startedAtMs)) return false;
      // Number(): the handle reads integers as BigInt, and a Set of BigInts never has a number (Review Focus 1).
      const seen = new Set(s.selectSeqs.all(sessionId).map((r) => Number(r.seq)));
      for (const r of rows) {
        if (seen.has(r.seq)) continue;
        seen.add(r.seq);
        s.insertTick.run(
          sessionId,
          r.seq,
          key,
          r.kind,
          r.mode,
          book,
          r.chapter,
          r.moduleId,
          r.segmentId,
          r.occurrence,
          r.durMs,
          r.idleMs,
          r.acts,
          r.awayMs,
          r.sameSegment,
          r.modal,
          r.wallMs,
          nowMs
        );
      }
      if (isFinalSeq(finalSeq) && !s.selectEnd.get(sessionId)) {
        s.insertEnd.run(sessionId, key, finalSeq, nowMs);
      }
      return true;
    })
    .immediate();
}

/**
 * Take a batch of tick and modal records (spec §7.5). Never throws and never logs. `{ capture: false }` when the
 * caller is not consenting or their consent cannot be read, when the session is not theirs (malformed, unknown,
 * another key's, or an earlier interval's), or when the arguments are malformed; nothing is written then. Otherwise
 * `{ capture: true }`, also when the research file is unavailable or the write failed: the lost sequence numbers are
 * the loss record, and a failed write is noted against the handle.
 * @param {{ providerId: unknown, sessionId: string, ticks: unknown[], finalSeq?: number, nowMs: number }} args
 * @returns {{ capture: false } | { capture: true }}
 */
function ingestTicks(args) {
  try {
    const { providerId, sessionId, ticks, finalSeq, nowMs } = args;
    if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) return notCapturing();
    if (!Number.isSafeInteger(nowMs)) return notCapturing();
    const caller = consentingCaller(providerId); // a failed sessions.db read throws: the refusal below
    if (!caller) return notCapturing();
    const db = researchDb.peekHandle();
    if (!db) return capturing();
    let s;
    let session;
    let key;
    try {
      s = statementsFor(db);
      session = s.selectSession.get(sessionId);
      key = s.selectKey.get(caller.intervalId)?.editor_key;
    } catch (err) {
      researchDb.noteFailure(err);
      return capturing();
    }
    // All three must hold: an unknown session and a caller with no key yet would otherwise compare equal.
    if (!session || typeof key !== 'string' || session.editor_key !== key) return notCapturing();
    const rows = stampedRows(ticks, session, caller.userId); // sessions.db reads only; never noted
    let wrote = true;
    try {
      wrote = writeBatch(db, s, {
        intervalId: caller.intervalId,
        startedAtMs: caller.startedAtMs,
        sessionId,
        key,
        book: session.book,
        rows,
        finalSeq,
        nowMs,
      });
    } catch (err) {
      researchDb.noteFailure(err);
    }
    return wrote ? capturing() : notCapturing(); // false: the ledger holds the interval (§C252)
  } catch {
    return notCapturing();
  }
}

module.exports = { PAGES, openSession, ingestTicks, validateRecord, modeFor };

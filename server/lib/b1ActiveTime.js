/**
 * b1ActiveTime — active time, lookup time, loss, clock anomalies and overlap from research tick rows
 * (design §8.3, §7.4; protocol P5, P8, P15 items 6-9 and 22). Pure: it takes rows and parameters and returns numbers.
 *
 * The analysis parameters are arguments and have no defaults here (P15 items 2, 3 and 6 are not ruled), so a
 * caller that forgets one fails loudly instead of measuring with an invented value.
 */

/** A tick the ingest admitted without `idleMs`: the real client always sends one, so its idle time is unknown. */
const idleUnknown = (r) => r.kind !== 'modal' && (r.idleMs === null || r.idleMs === undefined);

/**
 * A tick's active part: the present time left once the idle run is judged against the threshold (design §8.3).
 * `idleMs` is the idle run at the END of the tick, so the run's start inside this tick is `idleMs - durMs`. A tick
 * without `idleMs` has no active part (P15 item 22, §C272): counting it as active would fail open, and each session
 * reports how many it had (`flags.idleUnknownTicks`).
 * @param {{durMs: number, idleMs: number|null}} tick
 * @param {number} idleThresholdMs
 * @returns {number}
 */
function tickActivePart({ durMs, idleMs }, idleThresholdMs) {
  if (idleMs === null || idleMs === undefined) return 0;
  return Math.min(Math.max(idleThresholdMs - (idleMs - durMs), 0), durMs);
}

/** A modal's active part: its whole length, up to the idle threshold (design §8.3). */
function modalActivePart({ durMs }, idleThresholdMs) {
  return Math.min(durMs, idleThresholdMs);
}

function recordActivePart(r, params) {
  return r.kind === 'modal'
    ? modalActivePart(r, params.idleThresholdMs)
    : tickActivePart(r, params.idleThresholdMs);
}

function validateParams(params) {
  const p = params || {};
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!finite(p.idleThresholdMs) || p.idleThresholdMs < 0)
    throw new RangeError('idleThresholdMs must be a number >= 0');
  if (!finite(p.lookupLimitMs) || p.lookupLimitMs < 0)
    throw new RangeError('lookupLimitMs must be a number >= 0');
  if (!finite(p.tickMs) || p.tickMs <= 0) throw new RangeError('tickMs must be a number > 0');
  if (!finite(p.idleCapMs) || p.idleCapMs <= 0)
    throw new RangeError('idleCapMs must be a number > 0');
  // Left out, it fails loudly like the others; null is the explicit "not ruled" (P15 item 6; §C272).
  if (p.lossLimitShare === undefined)
    throw new RangeError('lossLimitShare must be given: null or a number in [0, 1]');
  if (p.lossLimitShare !== null) {
    if (!finite(p.lossLimitShare) || p.lossLimitShare < 0 || p.lossLimitShare > 1)
      throw new RangeError('lossLimitShare must be null or a number in [0, 1]');
  }
}

/**
 * A record's durations must be numbers >= 0: a missing or negative `durMs` would otherwise give a NaN total or
 * negative time. `idleMs` and `awayMs` may be null (or absent), as the ingest admits. Rows come from a validated
 * ingest, so this is defence.
 */
function validateRecord(r) {
  const count = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const where = `record seq ${r && r.seq} of session ${r && r.sessionId}`;
  if (!count(r.durMs)) throw new RangeError(`durMs must be a number >= 0 (${where})`);
  for (const k of ['idleMs', 'awayMs']) {
    if (r[k] !== null && r[k] !== undefined && !count(r[k])) {
      throw new RangeError(`${k} must be null or a number >= 0 (${where})`);
    }
  }
}

/** Numbers in order; a missing one (null or absent) after every number, so a copy that has it wins a tie (§C272). */
const isMissing = (v) => v === null || v === undefined;
const cmpNum = (a, b) => {
  if (isMissing(a) || isMissing(b))
    return isMissing(a) === isMissing(b) ? 0 : isMissing(a) ? 1 : -1;
  return a - b;
};

/**
 * A session's records by seq. A repeated seq keeps the first in the order serverTimeMs, wallMs, durMs, kind, a
 * missing number after any number, so the result does not depend on input order.
 */
function orderedRecords(records) {
  const sorted = records
    .slice()
    .sort(
      (a, b) =>
        a.seq - b.seq ||
        cmpNum(a.serverTimeMs, b.serverTimeMs) ||
        cmpNum(a.wallMs, b.wallMs) ||
        cmpNum(a.durMs, b.durMs) ||
        (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0)
    );
  const out = [];
  for (const r of sorted) {
    if (out.length && out[out.length - 1].seq === r.seq) continue;
    out.push(r);
  }
  return out;
}

/** Merge half-open intervals into a sorted, disjoint list. */
function mergeSpans(spans) {
  const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** The intersection of two merged span lists, as a merged span list. */
function intersectSpans(xs, ys) {
  let i = 0;
  let j = 0;
  const out = [];
  while (i < xs.length && j < ys.length) {
    const lo = Math.max(xs[i][0], ys[j][0]);
    const hi = Math.min(xs[i][1], ys[j][1]);
    if (hi > lo) out.push([lo, hi]);
    if (xs[i][1] < ys[j][1]) i += 1;
    else j += 1;
  }
  return out;
}

/** Total length of the intersection of two merged span lists. */
function intersectionMs(xs, ys) {
  let i = 0;
  let j = 0;
  let total = 0;
  while (i < xs.length && j < ys.length) {
    const lo = Math.max(xs[i][0], ys[j][0]);
    const hi = Math.min(xs[i][1], ys[j][1]);
    if (hi > lo) total += hi - lo;
    if (xs[i][1] < ys[j][1]) i += 1;
    else j += 1;
  }
  return total;
}

/** Wall-clock spans of a session's active time (ticks and modals; a lookup is not active time). */
function activeSpans(ordered, params) {
  return ordered
    .map((r) => {
      const part = recordActivePart(r, params);
      const start = r.wallMs - r.durMs;
      return [start, start + part];
    })
    .filter(([a, b]) => b > a);
}

/** P15 item 8's one-tick rule over consecutive records (call 6). */
function countClockAnomalies(ordered, params) {
  let n = 0;
  for (let i = 1; i < ordered.length; i++) {
    const a = ordered[i - 1];
    const b = ordered[i];
    if (b.seq !== a.seq + 1) continue; // a lost record hides time in the step; loss reports that
    if (a.kind !== 'modal' && a.idleMs >= params.idleCapMs - params.tickMs) continue;
    const step = b.wallMs - a.wallMs;
    if (Math.abs(step - (b.durMs + (b.awayMs ?? 0))) > params.tickMs) n += 1;
  }
  return n;
}

function loadSession(s, ordered, params, earlier) {
  const byMode = {};
  const slot = (mode) => {
    const key = mode === null || mode === undefined ? 'unknown' : String(mode);
    if (!byMode[key]) byMode[key] = { activeMs: 0, modalActiveMs: 0, lookupMs: 0 };
    return byMode[key];
  };
  let recordedMs = 0;
  let overlapMs = 0;
  // The earlier sessions' instants this session has already netted. P15 item 7 counts the intersecting span once,
  // so two of this session's records that overlap each other on the wall clock (a backward jump) cannot both net
  // the same instant (§C272). Their overlap with each other is not netted: within one session it is a clock matter,
  // which item 8 flags and never excludes, and the durations come from the page's own clock.
  let netted = [];
  for (const r of ordered) {
    const m = slot(r.mode);
    recordedMs += r.durMs;
    // The record's overlap with the editor's earlier sessions, less what an earlier record of this session already
    // netted, comes off its own mode.
    const part = recordActivePart(r, params);
    const start = r.wallMs - r.durMs;
    let own = 0;
    if (part > 0) {
      const hit = intersectSpans([[start, start + part]], earlier);
      own = hit.reduce((t, [a, b]) => t + b - a, 0) - intersectionMs(hit, netted);
      netted = mergeSpans([...netted, ...hit]);
    }
    overlapMs += own;
    if (r.kind === 'modal') m.modalActiveMs += part - own;
    else m.activeMs += part - own;
    const isLookup =
      r.awayMs !== null &&
      r.awayMs !== undefined &&
      Number(r.sameSegment) === 1 &&
      r.awayMs <= params.lookupLimitMs;
    if (isLookup) m.lookupMs += r.awayMs;
  }
  const highest = ordered.length ? ordered[ordered.length - 1].seq : 0;
  const endKnown = s.finalSeq !== null && s.finalSeq !== undefined;
  const claimed = Math.max(endKnown ? s.finalSeq : 0, highest);
  const received = ordered.length;
  const share = claimed > 0 ? (claimed - received) / claimed : 0;
  const modes = Object.values(byMode);
  const sum = (k) => modes.reduce((t, m) => t + m[k], 0);
  return {
    sessionId: s.sessionId,
    editorKey: s.editorKey,
    page: s.page,
    book: s.book,
    byMode,
    totals: {
      activeMs: sum('activeMs') + sum('modalActiveMs'),
      lookupMs: sum('lookupMs'),
      recordedMs,
    },
    loss: { claimed, received, share, endKnown },
    flags: {
      endUnknown: !endKnown,
      overLossLimit: params.lossLimitShare !== null && share > params.lossLimitShare,
      clockAnomalies: countClockAnomalies(ordered, params),
      overlapMs,
      idleUnknownTicks: ordered.filter(idleUnknown).length,
    },
  };
}

/**
 * Active, modal-active and lookup time per session, with loss, clock anomalies and overlap.
 * Each record's overlap with the editor's earlier sessions is subtracted from its own mode, each wall-clock
 * instant once per session, so for every session the sum over modes of activeMs + modalActiveMs equals
 * `totals.activeMs`, and the overlap between sessions is counted once (call 5, P15 item 7). Per-session totals sum
 * to the union of the editor's wall-clock spans except where one session's own records overlap each other, which
 * only a clock jump or a millisecond of rounding causes and which is not netted (§C272). `flags.overlapMs` is the
 * time netted from the session. A record of a session not in
 * `sessions` is ignored. A record whose durMs is not a number >= 0, or whose idleMs or awayMs is neither null nor
 * one, throws.
 * @param {Array<{sessionId: string, editorKey: string, page: string, book: string, issuedMs: number,
 *   finalSeq: number|null}>} sessions
 * @param {Array<object>} records tick and modal rows in any order
 * @param {{idleThresholdMs: number, lookupLimitMs: number, tickMs: number, idleCapMs: number,
 *   lossLimitShare: number|null}} params
 * @returns {{sessions: object[]}}
 */
/**
 * Sessions in issue order, an issue-time tie broken by session id: the order in which overlap is netted (call 5).
 * A comparator, so a session against itself compares 0 (§C272).
 */
function compareSessions(a, b) {
  if (a.issuedMs !== b.issuedMs) return a.issuedMs - b.issuedMs;
  if (a.sessionId < b.sessionId) return -1;
  return a.sessionId > b.sessionId ? 1 : 0;
}

function computeActiveTime(sessions, records, params) {
  validateParams(params);
  records.forEach(validateRecord);
  const bySession = new Map();
  for (const r of records) {
    if (!bySession.has(r.sessionId)) bySession.set(r.sessionId, []);
    bySession.get(r.sessionId).push(r);
  }
  const ordered = sessions.slice().sort(compareSessions);
  const earlierByEditor = new Map();
  const results = ordered.map((s) => {
    const recs = orderedRecords(bySession.get(s.sessionId) || []);
    const earlier = earlierByEditor.get(s.editorKey) || [];
    const result = loadSession(s, recs, params, earlier);
    const mine = mergeSpans(activeSpans(recs, params));
    earlierByEditor.set(s.editorKey, mergeSpans([...earlier, ...mine]));
    return result;
  });
  return { sessions: results };
}

/**
 * Maximal runs of records with consecutive seq, no `awayMs` on the later record and an active part above 0. A stretch
 * runs from its first record's start to the end of its last record's active part.
 * @param {Array<object>} sessionRecords one session's records, any order
 * @param {object} params as for computeActiveTime
 * @returns {Array<{startWallMs: number, endWallMs: number, activeMs: number}>}
 */
function activeStretches(sessionRecords, params) {
  validateParams(params);
  const out = [];
  let cur = null;
  let prevSeq = null;
  for (const r of orderedRecords(sessionRecords)) {
    const part = recordActivePart(r, params);
    const continues =
      cur !== null && r.seq === prevSeq + 1 && (r.awayMs === null || r.awayMs === undefined);
    prevSeq = r.seq;
    if (part <= 0) {
      cur = null;
      continue;
    }
    const start = r.wallMs - r.durMs;
    if (!continues) {
      cur = { startWallMs: start, endWallMs: start + part, activeMs: 0 };
      out.push(cur);
    }
    // A record's active part lies at its start (design §8.3: the run since the last activity ends inside it), so a
    // partly active last record ends the stretch at start + part, not at its wall end (§C272).
    cur.endWallMs = start + part;
    cur.activeMs += part;
  }
  return out;
}

module.exports = { tickActivePart, computeActiveTime, activeStretches, compareSessions };

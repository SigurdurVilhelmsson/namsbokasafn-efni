/**
 * The research-file outage monitor (spec §7.5, §7.11).
 *
 * The tick paths never open the research file (they only peek at the handle, plan call 2), so something else must
 * drive reopening and record when the file was down. This timer does both: each tick it calls `reopen`, then asks
 * `check` for the file's health, and logs only a CHANGE of state. Its lines carry a reason at most, name no one and
 * carry no time tied to an editor's request; the protocol's loss report takes outage windows from them.
 *
 * A change of reason while the file stays down is logged too (the reason is part of the state).
 *
 * Accepted behaviour: during an outage the real `reopen` (researchDb.getHandle) makes that function's own fail()
 * warn on each failed attempt, so about one line per OUTAGE_CHECK_MS. Those lines name no one and come from this
 * timer, never from an editor's request.
 */

const DOWN = 'Research file unavailable';

/**
 * @param {{ check: () => {ok: boolean, reason: string|null}, reopen: () => void,
 *   logger: {warn: Function, info: Function}, intervalMs: number, schedule?: Function }} deps
 */
function createOutageMonitor({ check, reopen, logger, intervalMs, schedule = setInterval }) {
  let last = null; // { ok, reason } as last logged

  const safely = (fn) => {
    try {
      fn();
    } catch {
      /* the monitor never throws */
    }
  };

  function observe() {
    let r;
    try {
      r = check();
    } catch {
      r = { ok: false, reason: 'unavailable' };
    }
    return r && r.ok
      ? { ok: true, reason: null }
      : { ok: false, reason: (r && r.reason) || 'unavailable' };
  }

  function start() {
    const now = observe();
    last = now;
    safely(() =>
      now.ok ? logger.info('Research file available') : logger.warn({ reason: now.reason }, DOWN)
    );
    const timer = schedule(tickOnce, intervalMs);
    if (timer && typeof timer.unref === 'function') timer.unref();
    return timer;
  }

  function tickOnce() {
    safely(reopen);
    const now = observe();
    const prev = last;
    last = now;
    if (prev && prev.ok === now.ok && prev.reason === now.reason) return;
    safely(() => {
      if (now.ok) logger.info('Research file available again');
      else logger.warn({ reason: now.reason }, DOWN);
    });
  }

  return { start, tickOnce };
}

module.exports = { createOutageMonitor };

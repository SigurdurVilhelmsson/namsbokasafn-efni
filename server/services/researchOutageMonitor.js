/**
 * The research-file outage monitor (spec §7.5, §7.11).
 *
 * The tick paths never open the research file (they only peek at the handle, plan call 2), so something else must
 * drive reopening and record when the file was down. This timer does both: each tick it calls `reopen`, then asks
 * `check` whether capture can happen, and logs only a CHANGE of state. Its lines carry a reason at most, name no one
 * and carry no time tied to an editor's request; the protocol's loss report takes outage windows from them.
 *
 * `check` is the monitor's own question, built by `createCaptureCheck`: can a session open and a tick be stored right
 * now? That is not /api/health's verdict. The tick paths store nothing unless the server holds an open research
 * handle (`researchDb.peekHandle`), so a closed handle is an outage even when the health check, which opens its own
 * read-only connection, still reads the file (a corrupt write leaves the handle closed until a restart). And a stale
 * research backup (`backup-stale`) fails the health check while sessions open and ticks are stored, so it is not an
 * outage here. /api/health and researchHealthNow are left as they are.
 *
 * A change of reason while the file stays down is logged too (the reason is part of the state).
 *
 * This monitor is the one reporter of an outage after boot: researchDb's failed open attempts write no line (§C269),
 * because getHandle() also makes them inside requests (an editor's capture, a withdrawal), where a line's time would
 * date the request. Only the boot attempt logs, from researchDb.openAtBoot.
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

/**
 * The monitor's check: whether capture can happen now (spec §7.5). Unavailable while the server's research handle is
 * not open, with the handle's own reason ('unavailable' when it has none); otherwise the health verdict, except that
 * 'backup-stale' counts as available (sessions open and ticks are stored while the backup is late).
 * @param {{ status: () => {state: string, reason: string|null},
 *   health: () => {ok: boolean, reason: string|null} }} deps `researchDb.status` and `researchHealthNow`
 * @returns {() => {ok: boolean, reason: string|null}}
 */
function createCaptureCheck({ status, health }) {
  return function captureAvailableNow() {
    const s = status();
    if (!s || s.state !== 'open') return { ok: false, reason: (s && s.reason) || 'unavailable' };
    const h = health();
    if (h && (h.ok || h.reason === 'backup-stale')) return { ok: true, reason: null };
    return { ok: false, reason: (h && h.reason) || 'unavailable' };
  };
}

module.exports = { createOutageMonitor, createCaptureCheck };

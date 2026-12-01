'use strict';
// When the B1 calibration's outage case may start (design §8.4, plan call 11). The case renames the research file
// away; a tick of the research-file outage monitor in that window closes the server's research handle, and only the
// monitor's next tick, a period later, reopens it, so the case could no longer speak to PR 2. The monitor's timer
// starts while server/index.js loads (its start() runs at load, before index.js returns), and calibration-server.js
// stamps the clock either side of that load, so the k-th tick lies in
// [bootStartMs + k·periodMs, bootEndMs + k·periodMs + driftMs]. Node re-arms an interval from the time it fired, so
// each tick's lateness carries into the next; driftMs bounds what has built up by the time the case runs.

const FIGURES = ['bootStartMs', 'bootEndMs', 'nowMs', 'periodMs', 'windowMs', 'driftMs'];

/**
 * How long the outage case must wait before it starts so that no tick of the monitor can fall in its window.
 * @param {{bootStartMs: number, bootEndMs: number, nowMs: number, periodMs: number, windowMs: number,
 *   driftMs: number}} figures the load's two stamps, now, the monitor's period, the longest the case's window can
 *   take, and the most a tick can have drifted late
 * @returns {number} ms to wait: 0 when [nowMs, nowMs + windowMs] can hold no tick, otherwise until the latest time
 *   the tick it would reach can fire
 */
function monitorTickWait(figures) {
  for (const name of FIGURES) {
    if (!Number.isFinite(figures[name])) {
      throw new TypeError(`monitorTickWait: ${name} is not a finite number`);
    }
  }
  const { bootStartMs, bootEndMs, nowMs, periodMs, windowMs, driftMs } = figures;
  if (bootEndMs < bootStartMs) {
    throw new RangeError('monitorTickWait: bootEndMs is before bootStartMs');
  }
  const bracketMs = bootEndMs - bootStartMs + driftMs;
  if (windowMs + bracketMs >= periodMs) {
    throw new RangeError('monitorTickWait: no window fits between two ticks of the monitor');
  }
  // The first tick that can still fire at or after now; every earlier one has fired.
  const k = Math.max(1, Math.ceil((nowMs - bootEndMs - driftMs) / periodMs));
  const earliest = bootStartMs + k * periodMs;
  const latest = bootEndMs + k * periodMs + driftMs;
  return earliest <= nowMs + windowMs ? latest - nowMs : 0;
}

module.exports = { monitorTickWait };

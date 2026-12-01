/**
 * b1Params — the B1 tick constants (plan 2026-11-29-b1-pr2-ticks, Task 1; spec §7.12).
 *
 * The frozen record of these values is the `b1-params` block in docs/research/b1-measurement-protocol.md; THIS file
 * is the enforceable value the code reads. `server/__tests__/b1Params.test.js` fails when the two differ, so a
 * constant cannot drift from the protocol. The browser never imports this: it receives what it needs in the
 * session answer (plan call 3).
 */

const B1_PARAMS = Object.freeze({
  TICK_MS: 5000,
  TICK_IDLE_CAP_MS: 1800000,
  QUEUE_MAX: 720,
  BEACON_MAX_BYTES: 60000,
  INGEST_MAX: 1000,
  SESSION_RETRY_MS: 300000,
  PREV_SESSIONS_MAX: 20,
  OUTAGE_CHECK_MS: 300000,
  CELL_FLOOR: 3,
  IDLE_THRESHOLD_MS: null,
  IDLE_SENSITIVITY_RANGE_MS: null,
  LOOKUP_LIMIT_MS: null,
  LOSS_LIMIT_SHARE: null,
});

/**
 * The keys whose code value differs from the protocol block's. A key the block lacks counts as a difference.
 * @param {object} protocolParams the block as `readParams` returns it
 * @returns {string[]}
 */
function paramMismatches(protocolParams) {
  const block = protocolParams || {};
  return Object.keys(B1_PARAMS).filter(
    (k) => !Object.prototype.hasOwnProperty.call(block, k) || block[k] !== B1_PARAMS[k]
  );
}

/**
 * Whether the capture cap reaches the top of the idle-sensitivity range. `null` means not yet ruled, so nothing
 * can exceed the cap.
 * @param {[number, number] | null} range
 * @returns {boolean}
 */
function idleCapCovers(range) {
  return range === null || range === undefined || B1_PARAMS.TICK_IDLE_CAP_MS >= range[1];
}

module.exports = { B1_PARAMS, paramMismatches, idleCapCovers };

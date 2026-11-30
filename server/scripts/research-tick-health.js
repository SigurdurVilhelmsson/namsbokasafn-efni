#!/usr/bin/env node
/**
 * READ-ONLY whole-team health of the active-time tick instrument (spec §7.5, §7.11; plan calls 1, 7, 8).
 *
 * It answers "is the instrument working?", never "what did anyone do?": the output is exactly five figures
 * over everyone in the window, with no per-session or per-editor figure, no time of day and no active time.
 * A figure over fewer than CELL_FLOOR people is a figure about a person, so there are two floors, one per
 * population a figure is computed over: below CELL_FLOOR editor keys with sessions the report is refused, and
 * the three tick-derived figures are null unless CELL_FLOOR editor keys hold ticks in the window.
 * `--below-floor` lifts both for a run the operator takes responsibility for.
 *
 * Definitions (window = [fromMs, toMs)):
 *   - Sessions: research_sessions rows with issued_ms in the window. The floor counts the editor keys that
 *     hold such sessions, not keys that hold ticks (plan call 8), so a total write failure reads as a report
 *     (receivedShare null, endUnknownShare 1) and not as "below floor".
 *   - claimed, per session: its research_session_ends.final_seq (a join, plan call 1) if it ended, else its
 *     highest stored seq, else 0. received: its stored tick count. receivedShare = sum(received) / sum(claimed).
 *   - endUnknownShare: sessions with no end row over all sessions.
 *   - Tick figures (unassignedShare, modalTimeShare, clockAnomalies) are computed over in-window ticks, so
 *     their floor counts editor keys with ticks there (plan Task 10, amended during the build beside call 8);
 *     below it each is null.
 *   - unassignedShare: over the records (ticks and modals) whose server_time_ms is in the window, the share of
 *     records with mode 'unassigned'.
 *   - modalTimeShare: over the same records, the share of TIME in modals (§7.11): the sum of dur_ms of the
 *     records with kind 'modal' over the sum of dur_ms of all of them, null when that sum is 0. A modal keeps its
 *     whole length (plan call 5), so a share of records would count a two-minute dialog as one five-second tick.
 *     Both sums use TOTAL(), a float sum that is 0.0 over no rows and never throws: a modal's dur_ms is any safe
 *     integer (plan call 5), and SUM() raises "integer overflow" once a sum passes 2^63 - 1, which would abort the
 *     whole report.
 *   - clockAnomalies (plan Task 10, as amended during the build): adjacent-seq pairs, in one session, where
 *     |delta wall_ms - dur_ms - (away_ms of the later record, or 0)| exceeds 60 000 ms, skipping a pair whose
 *     earlier record shows ticking stopped for idle (idle_ms >= TICK_IDLE_CAP_MS - TICK_MS). As first built it
 *     flagged every return after an away over 60 s and every resume after an idle stop, which are ordinary
 *     (plan call 7; script-local and provisional).
 *
 * Usage: node server/scripts/research-tick-health.js --from YYYY-MM-DD --to YYYY-MM-DD [--below-floor]
 * (UTC days, inclusive, on server_time_ms; the session window uses the same bounds on issued_ms.)
 * Exit: 1 by default and on a usage error, 0 for a report, 3 for a refusal. The file opens readonly.
 *
 * ⚠️ This reads research.db: [USER] runs it on production, a Claude Code session never does
 * (CLAUDE.md § Purpose). Tests use synthetic files only.
 */
const { parseArgs } = require('node:util');
const Database = require('better-sqlite3');
const { B1_PARAMS } = require('../lib/b1Params');
const { resolveResearchDbPath } = require('../lib/researchDbPath');

const USAGE = 'usage: research-tick-health.js --from YYYY-MM-DD --to YYYY-MM-DD [--below-floor]';
const CLOCK_ANOMALY_MS = 60000;
const DAY_MS = 86400000;

/**
 * @param {import('better-sqlite3').Database} db readonly handle on the research file
 * @param {{fromMs: number, toMs: number, belowFloor?: boolean}} opts window [fromMs, toMs)
 * @returns {{refused: 'below-floor'} | {receivedShare: number|null, endUnknownShare: number|null,
 *   unassignedShare: number|null, modalTimeShare: number|null, clockAnomalies: number|null}}
 */
function tickHealth(db, { fromMs, toMs, belowFloor = false }) {
  const num = (v) => Number(v);
  const sessions = db
    .prepare(
      `SELECT s.session_id AS id, s.editor_key AS key, e.final_seq AS finalSeq,
              (SELECT COUNT(*) FROM research_ticks t WHERE t.session_id = s.session_id) AS received,
              (SELECT MAX(seq) FROM research_ticks t WHERE t.session_id = s.session_id) AS maxSeq
         FROM research_sessions s
         LEFT JOIN research_session_ends e ON e.session_id = s.session_id
        WHERE s.issued_ms >= ? AND s.issued_ms < ?`
    )
    .all(fromMs, toMs);

  const keys = new Set(sessions.map((s) => s.key));
  if (keys.size < B1_PARAMS.CELL_FLOOR && !belowFloor) return { refused: 'below-floor' };

  let claimed = 0;
  let received = 0;
  let ended = 0;
  for (const s of sessions) {
    const hasEnd = s.finalSeq !== null && s.finalSeq !== undefined;
    if (hasEnd) ended += 1;
    claimed += hasEnd ? num(s.finalSeq) : num(s.maxSeq ?? 0);
    received += num(s.received);
  }

  const totals = db
    .prepare(
      `SELECT COUNT(*) AS n,
              COALESCE(SUM(mode = 'unassigned'), 0) AS unassigned,
              TOTAL(dur_ms) AS durMs,
              TOTAL(CASE WHEN kind = 'modal' THEN dur_ms END) AS modalDurMs
         FROM research_ticks WHERE server_time_ms >= ? AND server_time_ms < ?`
    )
    .get(fromMs, toMs);
  const n = num(totals.n);
  const durMs = num(totals.durMs);
  // A second scan of the same rows, for the floor's distinct-key count. Left so: this is a read-only report [USER]
  // runs by hand, and folding the COUNT(DISTINCT) into the totals query would save milliseconds while mixing the
  // floor's count into a figure's query.
  const tickKeys = db
    .prepare(
      `SELECT COUNT(DISTINCT editor_key) AS k FROM research_ticks
        WHERE server_time_ms >= ? AND server_time_ms < ?`
    )
    .get(fromMs, toMs);
  const tickFigures = belowFloor || num(tickKeys.k) >= B1_PARAMS.CELL_FLOOR;

  const rows = db
    .prepare(
      `SELECT session_id AS id, seq, dur_ms AS dur, wall_ms AS wall,
              idle_ms AS idle, away_ms AS away FROM research_ticks
        WHERE server_time_ms >= ? AND server_time_ms < ? ORDER BY session_id, seq`
    )
    .all(fromMs, toMs);
  let clockAnomalies = 0;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1];
    const b = rows[i];
    if (a.id !== b.id || num(b.seq) !== num(a.seq) + 1) continue;
    // Ticking stops once idle passes the cap (§7.3), so the next record is a resume, not a clock fault.
    if (a.idle !== null && num(a.idle) >= B1_PARAMS.TICK_IDLE_CAP_MS - B1_PARAMS.TICK_MS) continue;
    // The first record after a return carries awayMs (§7.4): wall time that passed without a tick.
    const away = b.away === null ? 0 : num(b.away);
    if (Math.abs(num(b.wall) - num(a.wall) - num(b.dur) - away) > CLOCK_ANOMALY_MS) {
      clockAnomalies += 1;
    }
  }

  return {
    receivedShare: claimed > 0 ? received / claimed : null,
    endUnknownShare: sessions.length ? (sessions.length - ended) / sessions.length : null,
    unassignedShare: tickFigures && n ? num(totals.unassigned) / n : null,
    modalTimeShare: tickFigures && durMs ? num(totals.modalDurMs) / durMs : null,
    clockAnomalies: tickFigures ? clockAnomalies : null,
  };
}

/** @returns {number|null} UTC midnight of a YYYY-MM-DD day, or null when it is not a real date */
function parseDay(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const ms = Date.parse(`${s}T00:00:00Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== s ? null : ms;
}

function main(argv) {
  process.exitCode = 1; // failure default: only a verdict sets 0 or 3
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        from: { type: 'string' },
        to: { type: 'string' },
        'below-floor': { type: 'boolean', default: false },
      },
    }));
  } catch (err) {
    process.stderr.write(`${err.message}\n${USAGE}\n`);
    return;
  }
  const from = parseDay(values.from);
  const to = parseDay(values.to);
  if (from === null || to === null || to < from) {
    process.stderr.write(`${USAGE}\n`);
    return;
  }
  const { researchPath } = resolveResearchDbPath();
  let db;
  try {
    db = new Database(researchPath, { readonly: true, fileMustExist: true });
  } catch (err) {
    process.stderr.write(`cannot open the research file: ${err.code || err.message}\n`);
    return;
  }
  try {
    const result = tickHealth(db, {
      fromMs: from,
      toMs: to + DAY_MS,
      belowFloor: values['below-floor'],
    });
    if (result.refused) {
      process.stdout.write(
        `${JSON.stringify({ refused: result.refused, floor: B1_PARAMS.CELL_FLOOR })}\n`
      );
      process.exitCode = 3;
    } else {
      process.stdout.write(`${JSON.stringify(result)}\n`);
      process.exitCode = 0;
    }
  } catch (err) {
    process.stderr.write(`read failed: ${err.code || err.message}\n`);
  } finally {
    db.close();
  }
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { tickHealth };

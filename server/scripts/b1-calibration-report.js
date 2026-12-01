#!/usr/bin/env node
/**
 * Calibration report: the active time and active stretches of the sessions in a THROWAWAY research file, for
 * [USER]'s stopwatch check (design §8.6).
 *
 * It refuses any file outside os.tmpdir() before opening anything (design §8.4), so it cannot be pointed at
 * production's research.db by mistake. Times in the human output are ISO strings of wallMs, so they line up with
 * a stopwatch.
 *
 * Usage: node server/scripts/b1-calibration-report.js --research <file> [--idle-threshold-ms N]
 *   [--lookup-limit-ms N] [--json]
 * The two analysis parameters are not ruled yet (P15 items 2, 3): a flag wins, else the B1_PARAMS value, else the
 * run is refused naming the flag.
 * Exit: 0 for a report; 2 for a refusal (a file outside the temporary directory, or an analysis value not ruled);
 * 1 for a usage error, a read failure and by default, as research-tick-health.js uses 1 for a usage error.
 */
const { parseArgs } = require('node:util');
const Database = require('better-sqlite3');
const { B1_PARAMS } = require('../lib/b1Params');
const { resolveThrowawayPath } = require('../lib/throwawayPath');
const { computeActiveTime, activeStretches } = require('../lib/b1ActiveTime');

const USAGE =
  'usage: b1-calibration-report.js --research <file> [--idle-threshold-ms N] [--lookup-limit-ms N] [--json]';

const num = (v) => (v === null || v === undefined ? null : Number(v));

/**
 * Sessions joined to their end rows, and every tick or modal row, as the shapes b1ActiveTime takes.
 * BigInts (a handle with defaultSafeIntegers) become Numbers.
 * @param {import('better-sqlite3').Database} db
 * @returns {{sessions: object[], records: object[]}}
 */
function readCalibrationRows(db) {
  const sessions = db
    .prepare(
      `SELECT s.session_id AS sessionId, s.editor_key AS editorKey, s.page AS page, s.book AS book,
              s.issued_ms AS issuedMs, e.final_seq AS finalSeq
         FROM research_sessions s
         LEFT JOIN research_session_ends e ON e.session_id = s.session_id`
    )
    .all()
    .map((r) => ({
      sessionId: r.sessionId,
      editorKey: r.editorKey,
      page: r.page,
      book: r.book,
      issuedMs: num(r.issuedMs),
      finalSeq: num(r.finalSeq),
    }));
  const records = db
    .prepare(
      `SELECT session_id AS sessionId, seq, editor_key AS editorKey, kind, mode, book, chapter,
              module_id AS moduleId, segment_id AS segmentId, occurrence, dur_ms AS durMs,
              idle_ms AS idleMs, acts, away_ms AS awayMs, same_segment AS sameSegment, modal,
              wall_ms AS wallMs, server_time_ms AS serverTimeMs
         FROM research_ticks`
    )
    .all()
    .map((r) => ({
      sessionId: r.sessionId,
      seq: num(r.seq),
      editorKey: r.editorKey,
      kind: r.kind,
      mode: r.mode,
      book: r.book,
      chapter: r.chapter,
      moduleId: r.moduleId,
      segmentId: r.segmentId,
      occurrence: num(r.occurrence),
      durMs: num(r.durMs),
      idleMs: num(r.idleMs),
      acts: num(r.acts),
      awayMs: num(r.awayMs),
      sameSegment: num(r.sameSegment),
      modal: r.modal,
      wallMs: num(r.wallMs),
      serverTimeMs: num(r.serverTimeMs),
    }));
  return { sessions, records };
}

const iso = (ms) => new Date(ms).toISOString();
const sec = (ms) => `${(ms / 1000).toFixed(1)} s`;

function humanReport(sessions, params) {
  const lines = [
    'B1 calibration report: calibration data from a throwaway file, not research data.',
    `idleThresholdMs=${params.idleThresholdMs} lookupLimitMs=${params.lookupLimitMs}`,
  ];
  for (const s of sessions) {
    lines.push('', `session ${s.sessionId} (${s.page}, ${s.book})`);
    for (const [mode, m] of Object.entries(s.byMode)) {
      lines.push(
        `  mode ${mode}: active ${sec(m.activeMs)}, modal active ${sec(m.modalActiveMs)}, lookup ${sec(m.lookupMs)}`
      );
    }
    lines.push(
      `  total: active ${sec(s.totals.activeMs)}, lookup ${sec(s.totals.lookupMs)}, recorded ${sec(s.totals.recordedMs)}`,
      `  loss: ${s.loss.received} of ${s.loss.claimed} received (share ${s.loss.share}), end ${s.loss.endKnown ? 'known' : 'unknown'}`,
      `  flags: endUnknown=${s.flags.endUnknown} overLossLimit=${s.flags.overLossLimit} clockAnomalies=${s.flags.clockAnomalies} overlap=${sec(s.flags.overlapMs)} idleUnknownTicks=${s.flags.idleUnknownTicks}`
    );
    for (const t of s.stretches) {
      lines.push(
        `  stretch ${iso(t.startWallMs)} .. ${iso(t.endWallMs)}  active ${sec(t.activeMs)}`
      );
    }
    if (s.stretches.length === 0) lines.push('  no active stretches');
  }
  return `${lines.join('\n')}\n`;
}

function parseMs(raw, flag) {
  if (raw === undefined) return undefined;
  const n = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(n) || n < 0) {
    process.stderr.write(`${flag} must be a number >= 0\n`);
    return null;
  }
  return n;
}

/** Opens the checked research file read-only; a test passes its own to see what is opened (§C272). */
const openReadOnly = (file) => new Database(file, { readonly: true, fileMustExist: true });

/**
 * The command. `defaults` is B1_PARAMS; a test passes its own so the refusal of an unruled value stays testable
 * after P15 rules it (§C272). `open` opens the file the guard checked.
 * @param {string[]} argv
 * @param {typeof B1_PARAMS} [defaults]
 * @param {(file: string) => import('better-sqlite3').Database} [open]
 */
function main(argv, defaults = B1_PARAMS, open = openReadOnly) {
  process.exitCode = 1; // failure default, and a usage error's: only a verdict sets 0 or 2
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        research: { type: 'string' },
        'idle-threshold-ms': { type: 'string' },
        'lookup-limit-ms': { type: 'string' },
        json: { type: 'boolean', default: false },
      },
    }));
  } catch (err) {
    process.stderr.write(`${err.message}\n${USAGE}\n`);
    return;
  }
  if (!values.research) {
    process.stderr.write(`--research is required\n${USAGE}\n`);
    return;
  }
  // The guard comes before any open (design §8.4). The path it checked is the one opened, so nothing is resolved
  // twice and the file cannot change between the check and the open's name.
  const checked = resolveThrowawayPath(values.research);
  if (checked.problem) {
    process.stderr.write(`refused: ${checked.problem}\n`);
    process.exitCode = 2;
    return;
  }
  const idleFlag = parseMs(values['idle-threshold-ms'], '--idle-threshold-ms');
  const lookupFlag = parseMs(values['lookup-limit-ms'], '--lookup-limit-ms');
  if (idleFlag === null || lookupFlag === null) return;
  const idleThresholdMs = idleFlag ?? defaults.IDLE_THRESHOLD_MS;
  const lookupLimitMs = lookupFlag ?? defaults.LOOKUP_LIMIT_MS;
  if (idleThresholdMs === null || idleThresholdMs === undefined) {
    process.stderr.write('refused: --idle-threshold-ms is not ruled yet; pass it\n');
    process.exitCode = 2;
    return;
  }
  if (lookupLimitMs === null || lookupLimitMs === undefined) {
    process.stderr.write('refused: --lookup-limit-ms is not ruled yet; pass it\n');
    process.exitCode = 2;
    return;
  }
  const params = {
    idleThresholdMs,
    lookupLimitMs,
    tickMs: defaults.TICK_MS,
    idleCapMs: defaults.TICK_IDLE_CAP_MS,
    lossLimitShare: defaults.LOSS_LIMIT_SHARE,
  };
  let db;
  try {
    db = open(checked.real);
  } catch (err) {
    process.stderr.write(`cannot open the research file: ${err.code || err.message}\n`);
    return;
  }
  try {
    const { sessions, records } = readCalibrationRows(db);
    const result = computeActiveTime(sessions, records, params).sessions.map((s) => {
      const shown = {
        ...s,
        stretches: activeStretches(
          records.filter((r) => r.sessionId === s.sessionId),
          params
        ),
      };
      // Nothing per editor is printed (design §8.3): the editor key stays out of both outputs.
      delete shown.editorKey;
      return shown;
    });
    process.stdout.write(
      values.json
        ? `${JSON.stringify({ params, sessions: result })}\n`
        : humanReport(result, params)
    );
    process.exitCode = 0;
  } catch (err) {
    process.stderr.write(`read failed: ${err.code || err.message}\n`);
  } finally {
    db.close();
  }
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { readCalibrationRows, main };

// server/__tests__/b1CalibrationReport.test.js
//
// B1 PR 3, Task 5 (design §8.6): the calibration report script. Every row is synthetic, in a throwaway file
// built with ensureResearchSchema under os.tmpdir().
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const { ensureResearchSchema } = require('../lib/researchSchema');
const { B1_PARAMS } = require('../lib/b1Params');
const { computeActiveTime, activeStretches } = require('../lib/b1ActiveTime');
const { readCalibrationRows, main } = require('../scripts/b1-calibration-report');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'b1-calibration-report.js');
const KEY = 'a'.repeat(32);
const sid = (n) => n.toString(16).padStart(32, '0');
const T0 = Date.UTC(2026, 10, 30, 9, 0, 0);
// Values chosen by this test; the analysis parameters are not ruled yet (P15 items 2, 3).
const IDLE = '60000';
const LOOKUP = '20000';

let dir;
let file;
let db;

function addSession(n, issuedMs) {
  db.prepare(
    `INSERT INTO research_sessions (session_id, editor_key, page, book, issued_ms) VALUES (?,?,?,?,?)`
  ).run(sid(n), KEY, 'segment-editor', 'bk', issuedMs);
}
function addEnd(n, finalSeq) {
  db.prepare(
    `INSERT INTO research_session_ends (session_id, editor_key, final_seq, recorded_ms) VALUES (?,?,?,?)`
  ).run(sid(n), KEY, finalSeq, T0);
}
function addTick(n, seq, o = {}) {
  db.prepare(
    `INSERT INTO research_ticks (session_id, seq, editor_key, kind, mode, book, dur_ms, wall_ms, server_time_ms, idle_ms, away_ms, same_segment)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    sid(n),
    seq,
    KEY,
    o.kind || 'tick',
    o.mode || 'editing',
    'bk',
    o.dur ?? 5000,
    o.wall ?? T0 + seq * 5000,
    T0,
    'idle' in o ? o.idle : 0, // the real client sends idleMs on every tick; a test may plant null (§C272)
    o.away ?? null,
    o.same ?? null
  );
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b1-cal-report-'));
  file = path.join(dir, 'research.db');
  db = new Database(file);
  expect(ensureResearchSchema(db).ok).toBe(true);
  db.prepare(`INSERT INTO editor_keys (interval_id, editor_key) VALUES (?,?)`).run(1, KEY);
});
afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const run = (args, env = process.env) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env });

/**
 * The script's main in this process, with `defaults` in place of B1_PARAMS, so a test can hold the analysis values
 * unruled or ruled whatever P15 rules (§C272). main writes the process's exit code and streams: both are restored.
 */
function runMain(args, defaults, open) {
  const out = [];
  const err = [];
  const saved = process.exitCode;
  const so = vi.spyOn(process.stdout, 'write').mockImplementation((c) => out.push(String(c)) > 0);
  const se = vi.spyOn(process.stderr, 'write').mockImplementation((c) => err.push(String(c)) > 0);
  try {
    main(args, defaults, open);
    return { status: process.exitCode, stdout: out.join(''), stderr: err.join('') };
  } finally {
    so.mockRestore();
    se.mockRestore();
    process.exitCode = saved;
  }
}
const UNRULED = Object.freeze({ ...B1_PARAMS, IDLE_THRESHOLD_MS: null, LOOKUP_LIMIT_MS: null });
const RULED = Object.freeze({ ...B1_PARAMS, IDLE_THRESHOLD_MS: 45000, LOOKUP_LIMIT_MS: 15000 });

function fixture() {
  addSession(1, T0);
  addEnd(1, 4);
  for (let s = 1; s <= 4; s++) addTick(1, s);
  addSession(2, T0 + 600000);
  for (let s = 1; s <= 3; s++) addTick(2, s, { mode: 'review', wall: T0 + 600000 + s * 5000 });
  addTick(2, 4, {
    mode: 'review',
    wall: T0 + 600000 + 40000,
    dur: 15000,
    away: 10000,
    same: 1,
  });
}

describe('b1-calibration-report', () => {
  it('refuses_a_path_outside_the_temporary_directory', () => {
    const r = run([
      '--research',
      'pipeline-output/research.db',
      '--idle-threshold-ms',
      IDLE,
      '--lookup-limit-ms',
      LOOKUP,
    ]);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/temporary directory|absolute/);
  });

  it('refuses_a_missing_absolute_path_outside_tmp_without_opening_it', () => {
    const r = run([
      '--research',
      '/nonexistent-b1/research.db',
      '--idle-threshold-ms',
      IDLE,
      '--lookup-limit-ms',
      LOOKUP,
    ]);
    expect(r.status).toBe(2);
    expect(r.stderr).not.toMatch(/cannot open/);
  });

  // A usage error exits 1, as research-tick-health.js does; 2 is kept for a refusal (§C272).
  it('a_missing_research_flag_is_a_usage_error', () => {
    const r = run(['--idle-threshold-ms', IDLE, '--lookup-limit-ms', LOOKUP]);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/--research/);
  });

  it('an_unknown_flag_is_a_usage_error', () => {
    const r = run(['--research', file, '--bogus']);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/usage:/);
  });

  it('a_malformed_number_is_a_usage_error', () => {
    const r = runMain(
      ['--research', file, '--idle-threshold-ms', 'soon', '--lookup-limit-ms', LOOKUP],
      RULED
    );
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/--idle-threshold-ms must be a number/);
  });

  it('a_refusal_never_opens_the_file_and_a_report_opens_the_checked_path', () => {
    fixture();
    const opened = [];
    const open = (p) => {
      opened.push(p);
      return new Database(p, { readonly: true, fileMustExist: true });
    };
    const refusals = [
      ['--research', 'pipeline-output/research.db'],
      ['--research', path.join(path.parse(dir).root, 'b1-no-such-dir', 'research.db')],
      ['--research', file, '--lookup-limit-ms', LOOKUP],
      ['--idle-threshold-ms', IDLE],
    ];
    for (const args of refusals) {
      const r = runMain(args, UNRULED, open);
      expect(r.status, `harness: ${args.join(' ')} is not a report`).not.toBe(0);
    }
    expect(opened, 'no refusal or usage error opens anything').toEqual([]);
    // Control: a report opens once, and opens the path the guard checked, not the one given. Here they differ:
    // the given path runs through a symlinked directory.
    const link = path.join(os.tmpdir(), `b1-cal-report-link-${process.pid}`);
    fs.rmSync(link, { force: true });
    fs.symlinkSync(dir, link, 'dir');
    try {
      const r = runMain(['--research', path.join(link, 'research.db'), '--json'], RULED, open);
      expect(r.status).toBe(0);
      expect(opened).toEqual([path.join(fs.realpathSync(dir), 'research.db')]);
    } finally {
      fs.rmSync(link, { force: true });
    }
  });

  // The refusals hold the two values unruled themselves, so they stay true after P15 rules them (§C272).
  it('refuses_unruled_threshold', () => {
    const r = runMain(['--research', file, '--lookup-limit-ms', LOOKUP], UNRULED);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/--idle-threshold-ms is not ruled yet/);
  });

  it('refuses_unruled_lookup_limit', () => {
    const r = runMain(['--research', file, '--idle-threshold-ms', IDLE], UNRULED);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/--lookup-limit-ms is not ruled yet/);
  });

  it('a_ruled_value_is_the_default_and_a_flag_overrides_it', () => {
    fixture();
    const ruled = runMain(['--research', file, '--json'], RULED);
    expect(ruled.status).toBe(0);
    expect(JSON.parse(ruled.stdout).params).toMatchObject({
      idleThresholdMs: 45000,
      lookupLimitMs: 15000,
    });
    const flagged = runMain(['--research', file, '--json', '--idle-threshold-ms', IDLE], RULED);
    expect(flagged.status).toBe(0);
    expect(JSON.parse(flagged.stdout).params.idleThresholdMs).toBe(Number(IDLE));
  });

  it('the_command_takes_its_defaults_from_B1_PARAMS', () => {
    // Without the two flags the command refuses exactly while either value is unruled, and reports once both are.
    fixture();
    const unruled = B1_PARAMS.IDLE_THRESHOLD_MS === null || B1_PARAMS.LOOKUP_LIMIT_MS === null;
    const r = run(['--research', file]);
    expect(r.status).toBe(unruled ? 2 : 0);
    if (unruled) expect(r.stderr).toMatch(/is not ruled yet/);
    else expect(r.stdout).toMatch(/session /);
  });

  it('prints_sessions_and_stretches', () => {
    fixture();
    const r = run([
      '--research',
      file,
      '--idle-threshold-ms',
      IDLE,
      '--lookup-limit-ms',
      LOOKUP,
      '--json',
    ]);
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    const ro = new Database(file, { readonly: true });
    const { sessions, records } = readCalibrationRows(ro);
    ro.close();
    const params = {
      idleThresholdMs: Number(IDLE),
      lookupLimitMs: Number(LOOKUP),
      tickMs: B1_PARAMS.TICK_MS,
      idleCapMs: B1_PARAMS.TICK_IDLE_CAP_MS,
      lossLimitShare: B1_PARAMS.LOSS_LIMIT_SHARE,
    };
    // The script prints every field of the computed session except the editor key (design §8.3).
    const expected = computeActiveTime(sessions, records, params).sessions.map(
      ({ editorKey, ...s }) => {
        expect(editorKey).toBe(KEY); // control: the library's result carries the key the script drops
        return {
          ...s,
          stretches: activeStretches(
            records.filter((x) => x.sessionId === s.sessionId),
            params
          ),
        };
      }
    );
    expect(out.sessions).toEqual(expected);
    expect(out.sessions).toHaveLength(2);
  });

  it('json_holds_no_editor_key', () => {
    // Nothing per editor is printed by any script in this PR (design §8.3), so the JSON carries no editor key:
    // neither the field, under any nesting, nor the key's value under another name.
    fixture();
    const r = run([
      '--research',
      file,
      '--idle-threshold-ms',
      IDLE,
      '--lookup-limit-ms',
      LOOKUP,
      '--json',
    ]);
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out.sessions).toHaveLength(2); // control: the sessions are there to carry a key
    const keysAnywhere = [];
    const walk = (v) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) {
          keysAnywhere.push(k);
          walk(x);
        }
      }
    };
    walk(out);
    expect(keysAnywhere).not.toContain('editorKey');
    expect(r.stdout).not.toContain(KEY);
  });

  it('human_output_holds_no_editor_key', () => {
    fixture();
    const r = run(['--research', file, '--idle-threshold-ms', IDLE, '--lookup-limit-ms', LOOKUP]);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/session /); // control: sessions were printed
    expect(r.stdout).not.toContain(KEY);
    expect(r.stdout).not.toMatch(/editorKey/);
  });

  it('readCalibrationRows_joins_the_end_and_gives_numbers', () => {
    fixture();
    const ro = new Database(file, { readonly: true });
    ro.defaultSafeIntegers(true);
    const { sessions, records } = readCalibrationRows(ro);
    ro.close();
    const s1 = sessions.find((s) => s.sessionId === sid(1));
    const s2 = sessions.find((s) => s.sessionId === sid(2));
    expect([s1.finalSeq, s2.finalSeq]).toEqual([4, null]);
    expect(typeof s1.issuedMs).toBe('number');
    expect(typeof records[0].wallMs).toBe('number');
    expect(records.find((r) => r.sessionId === sid(2) && r.seq === 4).sameSegment).toBe(1);
  });

  it('human_output_counts_ticks_without_idle_time', () => {
    // §C272, P15 item 22: each session's flags line says how many of its ticks came without idleMs.
    addSession(1, T0);
    addEnd(1, 3);
    addTick(1, 1);
    addTick(1, 2, { idle: null });
    addTick(1, 3);
    const r = run(['--research', file, '--idle-threshold-ms', IDLE, '--lookup-limit-ms', LOOKUP]);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/flags: .*idleUnknownTicks=1/);
  });

  it('human_output_has_the_header_and_iso_times', () => {
    fixture();
    const r = run(['--research', file, '--idle-threshold-ms', IDLE, '--lookup-limit-ms', LOOKUP]);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/calibration data from a throwaway file/i);
    expect(r.stdout).toContain(new Date(T0).toISOString());
  });

  it('exit_code_defaults_to_failure', () => {
    const src = fs.readFileSync(SCRIPT, 'utf8');
    expect(src).toMatch(/process\.exitCode = 1/);
    expect(src).not.toMatch(/process\.exit\(/);
    const unreadable = path.join(dir, 'not-a-database.db');
    fs.writeFileSync(unreadable, 'this is not sqlite');
    const r = run([
      '--research',
      unreadable,
      '--idle-threshold-ms',
      IDLE,
      '--lookup-limit-ms',
      LOOKUP,
    ]);
    expect(r.status).not.toBe(0);
    const missing = path.join(dir, 'absent.db');
    const r2 = run([
      '--research',
      missing,
      '--idle-threshold-ms',
      IDLE,
      '--lookup-limit-ms',
      LOOKUP,
    ]);
    expect(r2.status).not.toBe(0);
  });
});

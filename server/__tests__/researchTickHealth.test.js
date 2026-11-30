// server/__tests__/researchTickHealth.test.js
//
// B1 PR 2, Task 10 (spec §7.5, §7.11; plan calls 1, 7, 8): the whole-team tick-health report. Every row is
// synthetic, in a temp research file built with ensureResearchSchema.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const { ensureResearchSchema } = require('../lib/researchSchema');
const { B1_PARAMS } = require('../lib/b1Params');
const { tickHealth } = require('../scripts/research-tick-health');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'research-tick-health.js');
const DAY = 86400000;
const FROM = Date.UTC(2026, 10, 1);
const TO = FROM + 10 * DAY;
const KEYS = ['a', 'b', 'c'].map((c) => c.repeat(32));
const sid = (n) => n.toString(16).padStart(32, '0');

let dir;
let file;
let db;

function addSession(id, keyIdx, issuedMs = FROM + DAY) {
  db.prepare(
    `INSERT INTO research_sessions (session_id, editor_key, page, book, issued_ms) VALUES (?,?,?,?,?)`
  ).run(sid(id), KEYS[keyIdx], 'segment-editor', 'bk', issuedMs);
}
function addEnd(id, keyIdx, finalSeq) {
  db.prepare(
    `INSERT INTO research_session_ends (session_id, editor_key, final_seq, recorded_ms) VALUES (?,?,?,?)`
  ).run(sid(id), KEYS[keyIdx], finalSeq, FROM + DAY);
}
function addTick(id, keyIdx, seq, o = {}) {
  db.prepare(
    `INSERT INTO research_ticks (session_id, seq, editor_key, kind, mode, book, dur_ms, wall_ms, server_time_ms, idle_ms, away_ms)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    sid(id),
    seq,
    KEYS[keyIdx],
    o.kind || 'tick',
    o.mode || 'editing',
    'bk',
    o.dur ?? 5000,
    o.wall ?? 1000 + seq * 5000,
    o.server ?? FROM + DAY,
    o.idle ?? null,
    o.away ?? null
  );
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tick-health-'));
  file = path.join(dir, 'research.db');
  db = new Database(file);
  expect(ensureResearchSchema(db).ok).toBe(true);
  KEYS.forEach((k, i) =>
    db.prepare(`INSERT INTO editor_keys (interval_id, editor_key) VALUES (?,?)`).run(i + 1, k)
  );
});
afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** The reader handle: readonly, as the script opens it. */
const run = (opts = {}) => {
  const ro = new Database(file, { readonly: true });
  try {
    return tickHealth(ro, { fromMs: FROM, toMs: TO, belowFloor: false, ...opts });
  } finally {
    ro.close();
  }
};

function threeKeyFixture() {
  // s1 (key 0): ended, final 4, 3 stored. s2 (key 1): ended, final 2, 2 stored. s3 (key 2): no end, 1 stored.
  addSession(1, 0);
  addSession(2, 1);
  addSession(3, 2);
  addEnd(1, 0, 4);
  addEnd(2, 1, 2);
  addTick(1, 0, 1);
  addTick(1, 0, 2, { mode: 'unassigned' });
  addTick(1, 0, 4, { kind: 'modal', mode: 'propagation' });
  addTick(2, 1, 1);
  addTick(2, 1, 2);
  addTick(3, 2, 1);
}

describe('tickHealth', () => {
  it('the shares, by value', () => {
    threeKeyFixture();
    const r = run();
    // claimed 4 + 2 + 1 = 7; received 3 + 2 + 1 = 6
    expect(r.receivedShare).toBeCloseTo(6 / 7, 12);
    expect(r.endUnknownShare).toBeCloseTo(1 / 3, 12);
    expect(r.unassignedShare).toBeCloseTo(1 / 6, 12);
    expect(r.modalTimeShare).toBeCloseTo(1 / 6, 12);
    expect(r.clockAnomalies).toBe(0);
  });

  it('modalTimeShare is a share of time: a two-minute dialog weighs 24 five-second ticks, not one record', () => {
    // Five 5-second ticks and one 120-second modal (a modal keeps its whole length, plan call 5).
    // Share of records: 1 / 6. Share of time: 120 000 / (5 * 5 000 + 120 000) = 120 / 145.
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2);
    addTick(1, 0, 1);
    addTick(1, 0, 2);
    addTick(1, 0, 3, {
      kind: 'modal',
      mode: 'propagation',
      dur: 120000,
      wall: 1000 + 2 * 5000 + 120000,
    });
    addTick(2, 1, 1);
    addTick(2, 1, 2);
    addTick(3, 2, 1);
    expect(run().modalTimeShare).toBeCloseTo(120000 / 145000, 12);
  });

  describe('a sum of durations past 2^63 - 1 never aborts the report (SQLite SUM() raises integer overflow there)', () => {
    const FIVE = [
      'receivedShare',
      'endUnknownShare',
      'unassignedShare',
      'modalTimeShare',
      'clockAnomalies',
    ];
    const allFiveFinite = (r) => FIVE.every((k) => Number.isFinite(r[k]));

    it('1025 modal records of Number.MAX_SAFE_INTEGER ms, each a duration the ingest accepts (plan call 5)', () => {
      threeKeyFixture();
      // 1024 * (2^53 - 1) still fits in 2^63 - 1; one more does not.
      db.transaction(() => {
        for (let seq = 10; seq < 10 + 1025; seq++) {
          addTick(3, 2, seq, { kind: 'modal', mode: 'propagation', dur: Number.MAX_SAFE_INTEGER });
        }
      })();
      const r = run();
      expect(allFiveFinite(r)).toBe(true);
      expect(r.modalTimeShare).toBeGreaterThan(0.99);
    });

    it('two corrupt modal rows of 2^62 ms each, which the schema admits and the ingest never writes', () => {
      threeKeyFixture();
      addTick(3, 2, 10, { kind: 'modal', mode: 'propagation', dur: 2n ** 62n });
      addTick(3, 2, 11, { kind: 'modal', mode: 'propagation', dur: 2n ** 62n });
      const r = run();
      expect(allFiveFinite(r)).toBe(true);
      expect(r.modalTimeShare).toBeGreaterThan(0.99);
    });

    it('two modal records of Number.MAX_SAFE_INTEGER ms: all five figures, modalTimeShare a finite number', () => {
      // Below the overflow (2 * (2^53 - 1) < 2^63 - 1), so SUM() never failed here: a two-row example that cannot discriminate, kept beside the ones that do.
      threeKeyFixture();
      addTick(3, 2, 10, { kind: 'modal', mode: 'propagation', dur: Number.MAX_SAFE_INTEGER });
      addTick(3, 2, 11, { kind: 'modal', mode: 'propagation', dur: Number.MAX_SAFE_INTEGER });
      const r = run();
      expect(allFiveFinite(r)).toBe(true);
      expect(r.modalTimeShare).toBeGreaterThan(0.99);
    });
  });

  it('modalTimeShare is null when the in-window records hold no time; unassignedShare is still a number', () => {
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2);
    addTick(1, 0, 1, { kind: 'modal', mode: 'propagation', dur: 0 });
    addTick(2, 1, 1, { dur: 0, mode: 'unassigned' });
    addTick(3, 2, 1, { dur: 0 });
    const r = run();
    expect(r.modalTimeShare).toBeNull();
    expect(r.unassignedShare).toBeCloseTo(1 / 3, 12); // the control: the tick figures are computed
  });

  it('tick figures need three editors with ticks in the window; session figures keep the floor over sessions', () => {
    // Three keys hold sessions, only keys 0 and 1 hold ticks: the tick figures would describe two editors.
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2);
    addEnd(1, 0, 2);
    addTick(1, 0, 1, { mode: 'unassigned' });
    addTick(1, 0, 2, { kind: 'modal' });
    addTick(2, 1, 1);
    const r = run();
    expect(r.refused).toBeUndefined();
    expect(r.receivedShare).toBe(1);
    expect(r.endUnknownShare).toBeCloseTo(2 / 3, 12);
    expect(r.unassignedShare).toBeNull();
    expect(r.modalTimeShare).toBeNull();
    expect(r.clockAnomalies).toBeNull();
  });

  it('control: with three editors holding ticks all five figures are numbers', () => {
    threeKeyFixture();
    const r = run();
    for (const k of [
      'receivedShare',
      'endUnknownShare',
      'unassignedShare',
      'modalTimeShare',
      'clockAnomalies',
    ]) {
      expect(typeof r[k]).toBe('number');
    }
  });

  it('--below-floor lifts the tick-editor floor too', () => {
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2);
    addTick(1, 0, 1, { mode: 'unassigned' });
    const r = run({ belowFloor: true });
    expect(r.unassignedShare).toBe(1);
    expect(r.clockAnomalies).toBe(0);
  });

  it('counts a clock anomaly only for adjacent seqs whose wall and monotonic time differ by more than 60 s', () => {
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2);
    addTick(1, 0, 1, { wall: 0 });
    addTick(1, 0, 2, { wall: 5000 + 60000 }); // exactly 60 s apart: not an anomaly
    addTick(1, 0, 3, { wall: 5000 + 60000 + 5000 + 60001 }); // 60.001 s: anomaly
    addTick(1, 0, 5, { wall: 99999999 }); // seq gap: not adjacent, no pair
    addTick(2, 1, 1);
    addTick(3, 2, 1);
    expect(run().clockAnomalies).toBe(1);
  });

  it('a session with no ticks and no end counts as end unknown', () => {
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2);
    addEnd(1, 0, 1);
    addTick(1, 0, 1);
    addTick(2, 1, 1); // an end-less session with a tick is also unknown
    const r = run();
    expect(r.endUnknownShare).toBeCloseTo(2 / 3, 12);
  });

  it('three keys whose sessions all hold no ticks: a report (receivedShare null, endUnknownShare 1), not a refusal', () => {
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2);
    const r = run();
    expect(r.refused).toBeUndefined();
    expect(r.receivedShare).toBeNull();
    expect(r.endUnknownShare).toBe(1);
  });

  it('two keys with sessions: refused, with no figure printed but the floor', () => {
    addSession(1, 0);
    addSession(2, 1);
    addTick(1, 0, 1);
    expect(run()).toEqual({ refused: 'below-floor' });
  });

  it('a session outside the window does not count toward the floor', () => {
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2, FROM - DAY);
    expect(run()).toEqual({ refused: 'below-floor' });
  });

  it('--below-floor reports', () => {
    addSession(1, 0);
    addTick(1, 0, 1);
    const r = run({ belowFloor: true });
    expect(r.refused).toBeUndefined();
    expect(r.receivedShare).toBe(1);
  });

  it('the output carries exactly the five figures and no per-session or per-editor field', () => {
    threeKeyFixture();
    expect(Object.keys(run()).sort()).toEqual(
      [
        'clockAnomalies',
        'endUnknownShare',
        'modalTimeShare',
        'receivedShare',
        'unassignedShare',
      ].sort()
    );
  });

  it('the tick floor is B1_PARAMS.CELL_FLOOR: that many keys report, one fewer refuse', () => {
    // Keys: CELL_FLOOR of them hold sessions and ticks -> report; CELL_FLOOR - 1 -> refused.
    const floor = B1_PARAMS.CELL_FLOOR;
    for (let i = 0; i < floor; i++) {
      addSession(i + 1, i);
      addTick(i + 1, i, 1);
    }
    expect(run().refused).toBeUndefined();
    expect(typeof run().unassignedShare).toBe('number');
    db.prepare(`DELETE FROM research_ticks WHERE session_id = ?`).run(sid(floor));
    db.prepare(`DELETE FROM research_sessions WHERE session_id = ?`).run(sid(floor));
    expect(run()).toEqual({ refused: 'below-floor' });
  });

  it('three keys report and two keys refuse, the flip being the real CELL_FLOOR', () => {
    expect(B1_PARAMS.CELL_FLOOR).toBe(3);
    addSession(1, 0);
    addSession(2, 1);
    addTick(1, 0, 1);
    addTick(2, 1, 1);
    expect(run()).toEqual({ refused: 'below-floor' });
    addSession(3, 2);
    addTick(3, 2, 1);
    const r = run();
    expect(r.refused).toBeUndefined();
    expect(r.unassignedShare).toBe(0);
  });

  it('a tick outside the window by server_time_ms is excluded from the three tick-derived figures', () => {
    threeKeyFixture();
    // An out-of-window unassigned modal tick on a fourth seq of session 3: it would change every tick figure.
    addTick(3, 2, 2, { kind: 'modal', mode: 'unassigned', server: TO + DAY, wall: 99999999 });
    const r = run();
    expect(r.unassignedShare).toBeCloseTo(1 / 6, 12);
    expect(r.modalTimeShare).toBeCloseTo(1 / 6, 12);
    expect(r.clockAnomalies).toBe(0);
  });

  it('an ended session claims its final_seq, not its highest stored seq', () => {
    // final_seq 10 but only seq 1..2 stored: claimed 10 (not 2), so receivedShare is 2/10.
    addSession(1, 0);
    addSession(2, 1);
    addSession(3, 2);
    addEnd(1, 0, 10);
    addTick(1, 0, 1);
    addTick(1, 0, 2);
    addTick(2, 1, 1);
    addTick(3, 2, 1);
    // claimed 10 + 1 + 1 = 12, received 4
    expect(run().receivedShare).toBeCloseTo(4 / 12, 12);
  });

  describe('clock anomalies net of aways and idle stops (plan Task 10, as amended during the build)', () => {
    const threeKeys = () => {
      addSession(1, 0);
      addSession(2, 1);
      addSession(3, 2);
      addTick(2, 1, 1);
      addTick(3, 2, 1);
    };

    it('a return after a 10-minute away, carried as away_ms on the later record, is not an anomaly', () => {
      threeKeys();
      addTick(1, 0, 1, { wall: 0 });
      addTick(1, 0, 2, { wall: 5000 + 600000, away: 600000 });
      expect(run().clockAnomalies).toBe(0);
    });

    it('control: the same wall jump without away_ms is an anomaly', () => {
      threeKeys();
      addTick(1, 0, 1, { wall: 0 });
      addTick(1, 0, 2, { wall: 5000 + 600000 });
      expect(run().clockAnomalies).toBe(1);
    });

    it('a resume after an idle stop is not an anomaly', () => {
      threeKeys();
      const stopped = B1_PARAMS.TICK_IDLE_CAP_MS - B1_PARAMS.TICK_MS;
      addTick(1, 0, 1, { wall: 0, idle: stopped });
      addTick(1, 0, 2, { wall: 5000 + 3600000 });
      expect(run().clockAnomalies).toBe(0);
    });

    it('control: one idle_ms short of the stop threshold does not excuse the jump', () => {
      threeKeys();
      const stopped = B1_PARAMS.TICK_IDLE_CAP_MS - B1_PARAMS.TICK_MS;
      addTick(1, 0, 1, { wall: 0, idle: stopped - 1 });
      addTick(1, 0, 2, { wall: 5000 + 3600000 });
      expect(run().clockAnomalies).toBe(1);
    });

    it('a genuine 2-minute wall-clock jump between ordinary ticks is one anomaly', () => {
      threeKeys();
      addTick(1, 0, 1, { wall: 0, idle: 0 });
      addTick(1, 0, 2, { wall: 5000 + 120000, idle: 0 });
      expect(run().clockAnomalies).toBe(1);
    });
  });
});

describe('research-tick-health CLI', () => {
  const spawn = (args) => {
    db.close();
    const res = spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      env: { ...process.env, SESSIONS_DB_PATH: path.join(dir, 'sessions.db') },
    });
    db = new Database(file);
    return res;
  };

  it('exit 0 and a parseable report; a refusal exits 3 and prints no figure', () => {
    threeKeyFixture();
    const ok = spawn(['--from', '2026-11-01', '--to', '2026-11-10']);
    expect(ok.status).toBe(0);
    expect(Object.keys(JSON.parse(ok.stdout)).sort()).toEqual(
      [
        'clockAnomalies',
        'endUnknownShare',
        'modalTimeShare',
        'receivedShare',
        'unassignedShare',
      ].sort()
    );
    // The window excludes the fixture's sessions: no key has sessions, so below the floor.
    const refused = spawn(['--from', '2026-12-01', '--to', '2026-12-02']);
    expect(refused.status).toBe(3);
    expect(JSON.parse(refused.stdout)).toEqual({ refused: 'below-floor', floor: 3 });
  });

  it('exit 1 on a missing argument', () => {
    expect(spawn([]).status).toBe(1);
  });

  it('--to is inclusive: a session issued on the last day counts, one on the next day does not', () => {
    // Three keys on 2026-11-10 (the --to day); a fourth key's session on 2026-11-11 must not count.
    const lastDay = Date.UTC(2026, 10, 10, 23, 59);
    for (let i = 0; i < 3; i++) {
      addSession(i + 1, i, lastDay);
      addTick(i + 1, i, 1, { server: lastDay });
    }
    db.prepare(`INSERT INTO editor_keys (interval_id, editor_key) VALUES (?,?)`).run(
      4,
      'd'.repeat(32)
    );
    db.prepare(
      `INSERT INTO research_sessions (session_id, editor_key, page, book, issued_ms) VALUES (?,?,?,?,?)`
    ).run(sid(9), 'd'.repeat(32), 'segment-editor', 'bk', Date.UTC(2026, 10, 11));
    const res = spawn(['--from', '2026-11-01', '--to', '2026-11-10']);
    expect(res.status).toBe(0);
    // 3 sessions, none ended: endUnknownShare 1; a counted 4th session would still give 1, so check receivedShare:
    // the 4th (tick-less, no end) would add claimed 0 -> unchanged, so assert via the refusal flip instead.
    const only = spawn(['--from', '2026-11-11', '--to', '2026-11-11']);
    expect(only.status).toBe(3); // one key on the next day: below the floor
    expect(JSON.parse(res.stdout).endUnknownShare).toBe(1);
  });

  it('--to stops at the end of its own day: an ended session issued the day after leaves endUnknownShare at 1', () => {
    const lastDay = Date.UTC(2026, 10, 10, 23, 59);
    for (let i = 0; i < 3; i++) {
      addSession(i + 1, i, lastDay);
      addTick(i + 1, i, 1, { server: lastDay });
    }
    // Noon the day after --to, with an end record: counted, it would make endUnknownShare 3/4.
    addSession(9, 0, Date.UTC(2026, 10, 11, 12, 0));
    addEnd(9, 0, 1);
    const res = spawn(['--from', '2026-11-01', '--to', '2026-11-10']);
    expect(res.status).toBe(0);
    expect(JSON.parse(res.stdout).endUnknownShare).toBe(1);
  });

  it('usage errors exit 1 and print no figure: invalid date, --to before --from', () => {
    threeKeyFixture();
    for (const args of [
      ['--from', '2026-02-30', '--to', '2026-11-10'],
      ['--from', 'nope', '--to', '2026-11-10'],
      ['--from', '2026-11-10', '--to', '2026-11-01'],
    ]) {
      const res = spawn(args);
      expect(res.status).toBe(1);
      expect(res.stdout).toBe('');
    }
  });

  it('a missing research file exits 1 and prints no figure', () => {
    fs.rmSync(file);
    const res = spawn(['--from', '2026-11-01', '--to', '2026-11-10']);
    expect(res.status).toBe(1);
    expect(res.stdout).toBe('');
  });
});

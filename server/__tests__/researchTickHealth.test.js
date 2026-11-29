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
    `INSERT INTO research_ticks (session_id, seq, editor_key, kind, mode, book, dur_ms, wall_ms, server_time_ms)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(
    sid(id),
    seq,
    KEYS[keyIdx],
    o.kind || 'tick',
    o.mode || 'editing',
    'bk',
    o.dur ?? 5000,
    o.wall ?? 1000 + seq * 5000,
    o.server ?? FROM + DAY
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

  it('uses the floor from b1Params', () => {
    expect(B1_PARAMS.CELL_FLOOR).toBe(3);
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
});

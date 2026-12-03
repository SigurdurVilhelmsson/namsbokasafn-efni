// server/__tests__/researchDeletion.test.js — the immediate deletion at withdrawal (G1.1 + G1.2 spec §5.15 "When
// they run", §5.16; T17's write-only surface; PR4 Task 8, decision 14)
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);

// Env BEFORE any server require: the research file derives into this temp directory.
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'research-deletion-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-research-deletion';

const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const { resolveResearchDbPath } = require('../lib/researchDbPath');
const researchDb = require('../services/researchDb');
const researchLog = require('../services/researchLog');
const researchConsent = require('../services/researchConsent');
const researchConsentText = require('../lib/researchConsentText');
const serverCommit = require('../lib/serverCommit');
const logger = require('../lib/logger');
const { deleteIntervalRowsNow } = require('../services/researchDeletion');
const {
  APPROVED,
  makeUser,
  consent,
  saveEvent,
  readResearch,
  losses,
  wipeResearchRows,
  plantTicks,
  tickRows,
  countsOf,
  PLANTED_COUNTS,
  NO_TICK_ROWS,
} = require('./helpers/researchFixture.cjs');

const { researchPath, editorialPath } = resolveResearchDbPath();
const uid = {};
let A;
let B;

function withResearch(fn) {
  const db = readResearch();
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const keyOf = (i) =>
  withResearch(
    (db) =>
      db.prepare('SELECT editor_key FROM editor_keys WHERE interval_id = ?').get(i)?.editor_key ??
      null
  );
const eventsOf = (key) =>
  withResearch((db) =>
    db.prepare('SELECT * FROM research_events WHERE editor_key = ? ORDER BY id').all(key)
  );
const itemsOf = (key) =>
  withResearch((db) =>
    db
      .prepare(
        `SELECT * FROM research_event_items WHERE event_id IN
           (SELECT id FROM research_events WHERE editor_key = ?) ORDER BY event_id, ordinal`
      )
      .all(key)
  );

let actionSeq = 0;
function recordEvent(actor) {
  const r = researchLog.record(
    saveEvent({ actorProviderId: actor, clientActionId: `del-act-${++actionSeq}` })
  );
  expect(r.status).toBe('written');
}
function lossFor(intervalId, clientActionId) {
  expect(
    researchConsent.recordLoss({
      intervalId,
      book: 'efnafraedi-2e',
      chapter: 1,
      moduleId: 'm98001',
      eventType: 'edit-save',
      errorClass: 'busy',
      clientActionId,
      nowMs: Date.now(),
    })
  ).toBe(true);
}

beforeAll(() => {
  runAllMigrations();
  researchDb.openAtBoot();
  researchConsentText._setTestApprovedTexts(APPROVED);
  serverCommit._setTestServerCommit({
    serverCommit: 'c'.repeat(40),
    commitSource: 'deploy-file',
    codeDirty: 0,
  });
  for (const p of ['p-a', 'p-b']) uid[p] = makeUser(p);
});

beforeEach(() => {
  researchConsent
    .getSessionsDb()
    .exec('DELETE FROM research_consent; DELETE FROM research_capture_losses;');
  const w = new Database(researchPath, { timeout: 1000 });
  try {
    wipeResearchRows(w);
  } finally {
    w.close();
  }
  A = consent(uid['p-a']);
  recordEvent('p-a');
  recordEvent('p-a');
  lossFor(A, 'a-1');
  B = consent(uid['p-b']);
  recordEvent('p-b');
  lossFor(B, 'b-1');
});

afterEach(() => {
  vi.restoreAllMocks();
  researchDb._setTestPaths(null);
});

afterAll(() => {
  researchDb._reset();
  researchConsentText._setTestApprovedTexts(null);
  serverCommit._setTestServerCommit(null);
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe('researchDeletion.deleteIntervalRowsNow', () => {
  it("deletes the interval's events, items and loss rows, and leaves its key for the script (spec §5.15)", () => {
    const keyA = keyOf(A);
    const keyB = keyOf(B);
    expect(eventsOf(keyA)).toHaveLength(2);
    expect(itemsOf(keyA)).toHaveLength(2);
    const bBefore = {
      events: eventsOf(keyB),
      items: itemsOf(keyB),
      losses: losses().filter((l) => l.interval_id === B),
    };
    expect(bBefore.losses).toHaveLength(1);

    expect(deleteIntervalRowsNow(A)).toEqual({ research: 'deleted', losses: 'deleted' });
    expect(eventsOf(keyA)).toEqual([]);
    expect(itemsOf(keyA)).toEqual([]);
    expect(losses().filter((l) => l.interval_id === A)).toEqual([]);
    expect(keyOf(A)).toBe(keyA); // the key row stays for research-withdrawal.js
    // Control: the other interval is untouched, by value.
    expect({
      events: eventsOf(keyB),
      items: itemsOf(keyB),
      losses: losses().filter((l) => l.interval_id === B),
    }).toEqual(bBefore);
  });

  it("withdrawal at the route deletes the key's ticks, ends and sessions with its events, and nothing of another key", () => {
    const keyA = keyOf(A);
    const keyB = keyOf(B);
    const plantedA = plantTicks(keyA, 'A');
    plantTicks(keyB, 'B');
    // The control: both keys hold sessions, ticks and an end before the deletion.
    expect(countsOf(tickRows(keyA))).toEqual(PLANTED_COUNTS);
    expect(countsOf(tickRows(keyB))).toEqual(PLANTED_COUNTS);
    const bBefore = { events: eventsOf(keyB), items: itemsOf(keyB), ticks: tickRows(keyB) };

    expect(deleteIntervalRowsNow(A)).toEqual({ research: 'deleted', losses: 'deleted' });
    expect(tickRows(keyA)).toEqual(NO_TICK_ROWS);
    expect(eventsOf(keyA)).toEqual([]);
    expect(keyOf(A)).toBe(keyA); // the key row stays for research-withdrawal.js
    withResearch((db) => {
      const sids = db.prepare('SELECT session_id FROM research_ticks').pluck().all();
      expect(sids.filter((s) => plantedA.sessionIds.includes(s))).toEqual([]);
    });
    // The other key is untouched, by value.
    expect({ events: eventsOf(keyB), items: itemsOf(keyB), ticks: tickRows(keyB) }).toEqual(
      bBefore
    );
  });

  it("the tick-side deletes share the events' transaction: one that fails deletes none of the key's rows (§7.10)", () => {
    const keyA = keyOf(A);
    plantTicks(keyA, 'A');
    const before = { events: eventsOf(keyA), items: itemsOf(keyA), ticks: tickRows(keyA) };
    expect(before.events).toHaveLength(2);
    expect(countsOf(before.ticks)).toEqual(PLANTED_COUNTS);
    const alter = (sql) => {
      const w = new Database(researchPath, { timeout: 1000 });
      try {
        w.exec(sql);
      } finally {
        w.close();
      }
    };
    // Hide the session-end table: its delete fails after the items, events and ticks of the same key were deleted.
    alter('ALTER TABLE research_session_ends RENAME TO rse_hidden');
    let r;
    try {
      r = deleteIntervalRowsNow(A);
    } finally {
      alter('ALTER TABLE rse_hidden RENAME TO research_session_ends');
    }
    expect(r).toEqual({ research: 'failed', losses: 'deleted' });
    expect({ events: eventsOf(keyA), items: itemsOf(keyA), ticks: tickRows(keyA) }).toEqual(before);
    // Control: with the table back, the same call deletes them all.
    expect(deleteIntervalRowsNow(A).research).toBe('deleted');
    expect(eventsOf(keyA)).toEqual([]);
    expect(tickRows(keyA)).toEqual(NO_TICK_ROWS);
  });

  // The mirror of the test above: there the failure comes after the events' deletes, here before them. A build that
  // committed the tick-side deletes in a transaction of their own, ahead of the events', passes the test above and
  // fails this one, leaving the key's events with its ticks gone.
  it("the events' deletes share the tick-side transaction: one that fails first deletes no tick, end or session (§7.10)", () => {
    const keyA = keyOf(A);
    plantTicks(keyA, 'A');
    const before = { events: eventsOf(keyA), items: itemsOf(keyA), ticks: tickRows(keyA) };
    expect(before.items.length).toBeGreaterThan(0);
    expect(countsOf(before.ticks)).toEqual(PLANTED_COUNTS);
    const exec = (sql) => {
      const w = new Database(researchPath, { timeout: 1000 });
      try {
        w.exec(sql);
      } finally {
        w.close();
      }
    };
    exec(`CREATE TRIGGER t29_items_planted BEFORE DELETE ON research_event_items
            BEGIN SELECT RAISE(ABORT, 'planted'); END`);
    let r;
    try {
      r = deleteIntervalRowsNow(A);
    } finally {
      exec('DROP TRIGGER t29_items_planted');
    }
    expect(r).toEqual({ research: 'failed', losses: 'deleted' });
    expect({ events: eventsOf(keyA), items: itemsOf(keyA), ticks: tickRows(keyA) }).toEqual(before);
    // Control: with the trigger gone, the same call deletes them all.
    expect(deleteIntervalRowsNow(A).research).toBe('deleted');
    expect(tickRows(keyA)).toEqual(NO_TICK_ROWS);
  });

  it('an interval with no key still loses its loss rows', () => {
    lossFor(999999, 'none-1');
    expect(deleteIntervalRowsNow(999999)).toEqual({ research: 'no-key', losses: 'deleted' });
    expect(losses().filter((l) => l.interval_id === 999999)).toEqual([]);
  });

  it('never throws: the research file missing, locked, or a bad id', () => {
    researchDb._setTestPaths({ researchPath: '/nonexistent/dir/r.db', editorialPath });
    try {
      expect(deleteIntervalRowsNow(A)).toEqual({ research: 'failed', losses: 'deleted' });
    } finally {
      researchDb._setTestPaths(null);
    }

    const holder = new Database(researchPath);
    try {
      holder.exec('BEGIN EXCLUSIVE');
      const t0 = Date.now();
      const r = deleteIntervalRowsNow(B);
      expect(r.research).toBe('failed');
      expect(Date.now() - t0).toBeLessThan(researchDb.BUSY_TIMEOUT_MS + 900);
      holder.exec('ROLLBACK');
    } finally {
      holder.close();
    }
    expect(eventsOf(keyOf(B))).toHaveLength(1);
    researchDb._reset(); // clear the busy cool-off the failure started

    expect(deleteIntervalRowsNow('x')).toEqual({ research: 'failed', losses: 'failed' });
    expect(deleteIntervalRowsNow(-1)).toEqual({ research: 'failed', losses: 'failed' });
  });

  it('logs an error code and nothing else', () => {
    const spy = vi.spyOn(logger, 'error');
    researchDb._setTestPaths({ researchPath: '/nonexistent/dir/r.db', editorialPath });
    try {
      deleteIntervalRowsNow(A);
    } finally {
      researchDb._setTestPaths(null);
    }
    expect(spy).toHaveBeenCalled();
    for (const call of spy.mock.calls) expect(Object.keys(call[0])).toEqual(['errorCode']);
  });

  it('is write-only to routes (spec §5.16)', () => {
    expect(Object.keys(require('../services/researchDeletion'))).toEqual(['deleteIntervalRowsNow']);
  });
});

// §C252 (design docs/superpowers/specs/2026-12-03-c252-withdrawal-ledger-design.md §5.2): the immediate deletion
// also writes the withdrawal's ledger row, first in its research transaction, so a sessions.db restore from an older
// copy cannot bring the interval back once this row exists.
describe('the withdrawal ledger row (§C252)', () => {
  const ledgerOf = (id) =>
    withResearch((db) =>
      db
        .prepare(
          `SELECT interval_id, interval_started_at_ms, withdrawn_at_ms FROM withdrawal_ledger
            WHERE interval_id = ? ORDER BY interval_started_at_ms`
        )
        .all(id)
        .map((r) => ({
          interval_id: Number(r.interval_id),
          interval_started_at_ms: Number(r.interval_started_at_ms),
          withdrawn_at_ms: Number(r.withdrawn_at_ms),
        }))
    );
  const givenAt = (id) =>
    researchConsent
      .getSessionsDb()
      .prepare('SELECT given_at_ms FROM research_consent WHERE id = ?')
      .get(id).given_at_ms;

  beforeEach(() => {
    const w = new Database(researchPath, { timeout: 1000 });
    try {
      w.exec('DELETE FROM withdrawal_ledger');
    } finally {
      w.close();
    }
  });

  it("the withdraw route's deletion writes a ledger row with the start row's given_at_ms and withdrawn_at_ms", () => {
    const wd = Date.now() + 1000;
    expect(researchConsent.withdraw({ userId: uid['p-a'], nowMs: wd }).withdrawn).toBe(true);
    deleteIntervalRowsNow(A);
    expect(ledgerOf(A)).toEqual([
      { interval_id: A, interval_started_at_ms: givenAt(A), withdrawn_at_ms: wd },
    ]);
  });

  it('a decline during a live interval writes the ledger row too', () => {
    const wd = Date.now() + 2000;
    const r = researchConsent.recordDecision({
      userId: uid['p-b'],
      decision: 'declined',
      text: APPROVED[0],
      nowMs: wd,
    });
    expect(r).toEqual({ outcome: 'withdrew', intervalId: B });
    deleteIntervalRowsNow(B);
    expect(ledgerOf(B)).toEqual([
      { interval_id: B, interval_started_at_ms: givenAt(B), withdrawn_at_ms: wd },
    ]);
  });

  it("no key row: result.research is 'no-key' and the ledger row is still written", () => {
    uid['p-c'] ??= makeUser('p-c');
    const C = consent(uid['p-c']); // no event, so no key was ever minted
    expect(keyOf(C)).toBeNull();
    const wd = Date.now() + 3000;
    expect(researchConsent.withdraw({ userId: uid['p-c'], nowMs: wd }).withdrawn).toBe(true);
    expect(deleteIntervalRowsNow(C)).toEqual({ research: 'no-key', losses: 'deleted' });
    expect(ledgerOf(C)).toEqual([
      { interval_id: C, interval_started_at_ms: givenAt(C), withdrawn_at_ms: wd },
    ]);
  });

  it('called twice: one ledger row', () => {
    researchConsent.withdraw({ userId: uid['p-a'], nowMs: Date.now() + 1000 });
    deleteIntervalRowsNow(A);
    deleteIntervalRowsNow(A);
    expect(ledgerOf(A)).toHaveLength(1);
  });

  it('an interval still live writes no ledger row (the control)', () => {
    expect(deleteIntervalRowsNow(A).research).toBe('deleted');
    expect(ledgerOf(A)).toEqual([]);
  });

  it('research file unavailable: nothing thrown, no ledger row, losses still deleted', () => {
    researchConsent.withdraw({ userId: uid['p-a'], nowMs: Date.now() + 1000 });
    researchDb._setTestPaths({
      researchPath: path.join(tmpRoot, 'nowhere', 'r.db'),
      editorialPath,
    });
    expect(deleteIntervalRowsNow(A)).toEqual({ research: 'failed', losses: 'deleted' });
    researchDb._setTestPaths(null);
    expect(ledgerOf(A)).toEqual([]);
  });
});

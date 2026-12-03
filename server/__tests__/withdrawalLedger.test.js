// server/__tests__/withdrawalLedger.test.js
//
// §C252 (spec docs/superpowers/specs/2026-12-03-c252-withdrawal-ledger-design.md §5.1–§5.5, §5.8): the research
// file's withdrawal ledger and the shared reconcile between it and sessions.db. Real migrations for sessions.db, the
// real research schema for the research file, both on temp files so a "changes nothing" claim can be measured in
// bytes. Consent rows are planted by plain INSERT: these tests are about the reconcile, not the consent service.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const freshMigratedDb = require('./helpers/freshMigratedDb');
const { ensureResearchSchema } = require('../lib/researchSchema');
const {
  ledgerHolds,
  reconcileLedger,
  ledgerOnlyIntervals,
  emptyLedger,
} = require('../lib/withdrawalLedger');

const SHA = 'a'.repeat(64);
let sessions;
let research;
let dir;

/** A starting row (interval_id = id); returns its id. */
function plantStart({ givenAtMs, withdrawnAtMs = null, id = null, userId = 1 }) {
  const r = sessions
    .prepare(
      `INSERT INTO research_consent (id, user_id, decision, interval_id, consent_text_version,
         consent_text_sha256, given_at_ms, withdrawn_at_ms) VALUES (?, ?, 'consented', NULL, 'v1', ?, ?, ?)`
    )
    .run(id, userId, SHA, givenAtMs, withdrawnAtMs);
  const newId = Number(r.lastInsertRowid);
  sessions.prepare('UPDATE research_consent SET interval_id = id WHERE id = ?').run(newId);
  return newId;
}
function plantRenewal(intervalId, givenAtMs, userId = 1) {
  return Number(
    sessions
      .prepare(
        `INSERT INTO research_consent (user_id, decision, interval_id, consent_text_version,
           consent_text_sha256, given_at_ms) VALUES (?, 'consented', ?, 'v2', ?, ?)`
      )
      .run(userId, intervalId, SHA, givenAtMs).lastInsertRowid
  );
}
const plantLedger = (id, start, wd) =>
  research
    .prepare(
      'INSERT INTO withdrawal_ledger (interval_id, interval_started_at_ms, withdrawn_at_ms) VALUES (?, ?, ?)'
    )
    .run(id, start, wd);
const plantKey = (id) =>
  research
    .prepare('INSERT INTO editor_keys (interval_id, editor_key) VALUES (?, ?)')
    .run(id, id.toString(16).padStart(32, '0'));
const startRow = (id) => sessions.prepare('SELECT * FROM research_consent WHERE id = ?').get(id);
const ledgerRows = () =>
  research
    .prepare('SELECT * FROM withdrawal_ledger ORDER BY interval_id, interval_started_at_ms')
    .all()
    .map((r) => ({
      interval_id: Number(r.interval_id),
      interval_started_at_ms: Number(r.interval_started_at_ms),
      withdrawn_at_ms: Number(r.withdrawn_at_ms),
    }));
const seq = () =>
  sessions.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'research_consent'").get()?.seq;
function bytesOf(file) {
  const parts = [fs.readFileSync(file)];
  if (fs.existsSync(`${file}-wal`)) parts.push(fs.readFileSync(`${file}-wal`));
  return Buffer.concat(parts);
}

beforeEach(() => {
  const fresh = freshMigratedDb();
  expect(fresh.errors).toEqual([]);
  sessions = fresh.db;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'withdrawal-ledger-'));
  research = new Database(path.join(dir, 'research.db'));
  expect(ensureResearchSchema(research).ok).toBe(true);
});
afterEach(() => {
  research.close();
  sessions.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('the withdrawal_ledger table (research schema step 4)', () => {
  it('schema: user_version is 4 and withdrawal_ledger exists', () => {
    expect(Number(research.pragma('user_version', { simple: true }))).toBe(4);
    expect(
      research
        .prepare('SELECT name FROM pragma_table_info(?) ORDER BY cid')
        .pluck()
        .all('withdrawal_ledger')
    ).toEqual(['interval_id', 'interval_started_at_ms', 'withdrawn_at_ms']);
  });
});

describe('reconcileLedger (spec §5.3 gap fill, §5.4 reapply, §5.5 id floor)', () => {
  it('gap fill: a withdrawn starting row gets a ledger row with its id, given_at_ms and withdrawn_at_ms', () => {
    const id = plantStart({ givenAtMs: 1000, withdrawnAtMs: 2000 });
    const r = reconcileLedger({ sessions, research, write: true });
    expect(r.filled).toEqual([id]);
    expect(ledgerRows()).toEqual([
      { interval_id: id, interval_started_at_ms: 1000, withdrawn_at_ms: 2000 },
    ]);
  });

  it("reapply: a live starting row with a matching (id, given_at_ms) ledger row gets withdrawn_at_ms = the ledger's value", () => {
    const id = plantStart({ givenAtMs: 1000 });
    plantLedger(id, 1000, 2500);
    const r = reconcileLedger({ sessions, research, write: true });
    expect(r.reapplied).toEqual([id]);
    expect(startRow(id).withdrawn_at_ms).toBe(2500);
    expect(startRow(id).deletion_done_at_ms).toBeNull();
  });

  it('negative control: same id, different given_at_ms is not touched', () => {
    const id = plantStart({ givenAtMs: 9000 });
    plantLedger(id, 1000, 2500); // an earlier interval that had this id before a restore issued it again
    const r = reconcileLedger({ sessions, research, write: true });
    expect(r.reapplied).toEqual([]);
    expect(startRow(id).withdrawn_at_ms).toBeNull();
  });

  it('a renewal row is never touched; only the starting row is', () => {
    const id = plantStart({ givenAtMs: 1000 });
    const renewal = plantRenewal(id, 1500);
    plantLedger(id, 1000, 2500);
    reconcileLedger({ sessions, research, write: true });
    expect(startRow(id).withdrawn_at_ms).toBe(2500);
    expect(startRow(renewal).withdrawn_at_ms).toBeNull();
  });

  it('floor: sqlite_sequence for research_consent rises to max(editor_keys, ledger) and the next INSERT takes floor+1', () => {
    plantStart({ givenAtMs: 1000 }); // id 1, seq 1
    plantKey(7);
    plantLedger(9, 500, 600);
    const r = reconcileLedger({ sessions, research, write: true });
    expect(r.floor).toBe(9);
    expect(seq()).toBe(9);
    expect(plantStart({ givenAtMs: 3000 })).toBe(10);
  });

  it('floor with no sqlite_sequence row inserts it', () => {
    expect(seq()).toBeUndefined(); // the control: no consent ever inserted
    plantKey(4);
    expect(reconcileLedger({ sessions, research, write: true }).floor).toBe(4);
    expect(seq()).toBe(4);
    expect(plantStart({ givenAtMs: 3000 })).toBe(5);
  });

  it('BigInt research handle: the same three steps match with defaultSafeIntegers(true)', () => {
    research.defaultSafeIntegers(true);
    const live = plantStart({ givenAtMs: 1000 });
    const gone = plantStart({ givenAtMs: 1100, withdrawnAtMs: 1200 });
    plantLedger(live, 1000, 2500);
    plantKey(12);
    const r = reconcileLedger({ sessions, research, write: true });
    expect(r).toEqual({ filled: [gone], reapplied: [live], floor: 12 });
    expect(startRow(live).withdrawn_at_ms).toBe(2500);
    // a second run sees its own work, through the BigInt handle
    expect(reconcileLedger({ sessions, research, write: true })).toEqual({
      filled: [],
      reapplied: [],
      floor: null,
    });
  });

  it('write: false computes the same report and changes no byte of either file', () => {
    const live = plantStart({ givenAtMs: 1000 });
    const gone = plantStart({ givenAtMs: 1100, withdrawnAtMs: 1200 });
    plantLedger(live, 1000, 2500);
    plantKey(12);
    const before = [bytesOf(sessions.name), bytesOf(research.name)];
    expect(reconcileLedger({ sessions, research, write: false })).toEqual({
      filled: [gone],
      reapplied: [live],
      floor: 12,
    });
    expect(bytesOf(sessions.name).equals(before[0])).toBe(true);
    expect(bytesOf(research.name).equals(before[1])).toBe(true);
  });

  it('a second write run reports [] / [] / null and changes no byte', () => {
    const live = plantStart({ givenAtMs: 1000 });
    plantStart({ givenAtMs: 1100, withdrawnAtMs: 1200 });
    plantLedger(live, 1000, 2500);
    plantKey(12);
    reconcileLedger({ sessions, research, write: true });
    const before = [bytesOf(sessions.name), bytesOf(research.name)];
    expect(reconcileLedger({ sessions, research, write: true })).toEqual({
      filled: [],
      reapplied: [],
      floor: null,
    });
    expect(bytesOf(sessions.name).equals(before[0])).toBe(true);
    expect(bytesOf(research.name).equals(before[1])).toBe(true);
  });
});

describe('ledgerHolds, ledgerOnlyIntervals, emptyLedger', () => {
  it('ledgerHolds is exact on (id, start)', () => {
    plantLedger(3, 1000, 2000);
    expect(ledgerHolds(research, 3, 1000)).toBe(true);
    expect(ledgerHolds(research, 3, 1001)).toBe(false);
    expect(ledgerHolds(research, 4, 1000)).toBe(false);
  });

  it('ledgerOnlyIntervals lists a ledger id with no consent row, and not one whose id has any row', () => {
    const present = plantStart({ givenAtMs: 9000 });
    plantLedger(present, 1000, 2000); // its id has a row (another start): not ledger-only
    plantLedger(40, 1000, 2000); // no row with id 40 at all
    expect(ledgerOnlyIntervals({ sessions, research })).toEqual([40]);
  });

  it('emptyLedger deletes all and returns true, then false', () => {
    plantLedger(3, 1000, 2000);
    plantLedger(5, 1000, 2000);
    expect(emptyLedger(research)).toBe(true);
    expect(ledgerRows()).toEqual([]);
    expect(emptyLedger(research)).toBe(false);
  });
});

// server/__tests__/researchRetentionScript.test.js — research-retention.js (G1.1 + G1.2 spec §5.15, A3; T9's shape
// for retention; PR4 Task 7, decisions 9, 11, 12 and 13)
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);

// Env BEFORE any server require (see researchWithdrawal.test.js).
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'research-retention-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-research-retention';

const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const { resolveResearchDbPath } = require('../lib/researchDbPath');
const { researchFilesFor } = require('../lib/researchFiles');
const { RETENTION_DATE } = require('../lib/researchRetention');
const { RESEARCH_RAW_ROWS, effectiveMs } = require('../lib/retentionDates');
const researchDb = require('../services/researchDb');
const researchLog = require('../services/researchLog');
const researchConsent = require('../services/researchConsent');
const researchConsentText = require('../lib/researchConsentText');
const serverCommit = require('../lib/serverCommit');
const researchPurge = require('../scripts/lib/researchPurge');
const { anyResearchRow, openResearch } = require('../scripts/lib/researchAdmin');
const { isDue, runRetention } = require('../scripts/research-retention');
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
  researchTables,
  researchTableCounts,
} = require('./helpers/researchFixture.cjs');

const SCRIPT_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'scripts',
  'research-retention.js'
);
const { researchPath, editorialPath } = resolveResearchDbPath();
const files = researchFilesFor(researchPath);
const PAST = '2026-01-01';
const NOW = Date.UTC(2026, 10, 3);
const uid = {};

const run = (over) =>
  runRetention({ researchPath, sessionsPath: editorialPath, busyTimeoutMs: 100, ...over });

function bytes() {
  const parts = [fs.readFileSync(researchPath)];
  if (fs.existsSync(files.walPath)) parts.push(fs.readFileSync(files.walPath));
  return Buffer.concat(parts);
}
const holds = (s) => bytes().includes(Buffer.from(s, 'ascii'));
function withResearch(fn) {
  const db = readResearch();
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const researchRows = () =>
  withResearch((db) => ({
    keys: db.prepare('SELECT * FROM editor_keys ORDER BY interval_id').all(),
    events: db.prepare('SELECT * FROM research_events ORDER BY id').all(),
    items: db.prepare('SELECT * FROM research_event_items ORDER BY event_id, ordinal').all(),
  }));
const sessions = () => researchConsent.getSessionsDb();
const deletions = () => sessions().prepare('SELECT * FROM research_deletions ORDER BY rowid').all();
const addDataset = (p) =>
  sessions()
    .prepare('INSERT INTO research_derived_datasets (path, sha256, created_day) VALUES (?, ?, ?)')
    .run(p, 'a'.repeat(64), '2026-11-01');
function dueNow(retentionDate = PAST, nowMs = NOW) {
  const research = openResearch({ researchPath });
  const editorial = new Database(editorialPath, { readonly: true });
  try {
    return isDue({ research, sessions: editorial, retentionDate, nowMs });
  } finally {
    research.close();
    editorial.close();
  }
}

let actionSeq = 0;
function recordEvent(actor, text) {
  const r = researchLog.record(
    saveEvent({
      actorProviderId: actor,
      content: { text, note: null, category: null },
      clientActionId: `ret-act-${++actionSeq}`,
    })
  );
  expect(r.status).toBe('written');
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
  for (const p of ['p-ret1', 'p-ret2']) uid[p] = makeUser(p);
});

afterAll(() => {
  researchDb._reset();
  researchConsentText._setTestApprovedTexts(null);
  serverCommit._setTestServerCommit(null);
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

beforeEach(() => {
  sessions().exec(
    `DELETE FROM research_consent; DELETE FROM research_capture_losses; DELETE FROM research_deletions;
     DELETE FROM research_derived_datasets;`
  );
  const w = new Database(researchPath, { timeout: 1000 });
  try {
    wipeResearchRows(w);
    w.exec('VACUUM');
    w.pragma('wal_checkpoint(TRUNCATE)');
  } finally {
    w.close();
  }
  fs.rmSync(files.exportsDir, { recursive: true, force: true });
  fs.rmSync(files.servedVersionExportsDir, { recursive: true, force: true });

  const i1 = consent(uid['p-ret1']);
  recordEvent('p-ret1', 'SENTINEL-RET-1');
  recordEvent('p-ret1', 'SENTINEL-RET-2');
  consent(uid['p-ret2']);
  recordEvent('p-ret2', 'SENTINEL-RET-3');
  expect(
    researchConsent.recordLoss({
      intervalId: i1,
      book: 'efnafraedi-2e',
      chapter: 1,
      moduleId: 'm98001',
      eventType: 'edit-save',
      errorClass: 'busy',
      clientActionId: 'ret-l-1',
      nowMs: NOW,
    })
  ).toBe(true);

  fs.mkdirSync(files.exportsDir, { recursive: true });
  fs.writeFileSync(path.join(files.exportsDir, 'x.jsonl'), '{"x":1}\n');
  fs.mkdirSync(files.servedVersionExportsDir, { recursive: true });
  fs.writeFileSync(path.join(files.servedVersionExportsDir, 'y.jsonl'), '{"y":1}\n');
});

const cli = (args) =>
  spawnSync(process.execPath, [SCRIPT_PATH, ...args], {
    env: { ...process.env, SESSIONS_DB_PATH: editorialPath },
    encoding: 'utf8',
  });

describe('research-retention.js', () => {
  it('before the real date takes effect nothing is due, even with rows (spec §5.15)', () => {
    const before = researchRows();
    expect(run({ write: true, retentionDate: RETENTION_DATE, nowMs: NOW })).toEqual({
      script: 'research-retention',
      write: true,
      due: false,
      ok: true,
    });
    expect(researchRows()).toEqual(before);
    // main reads the real date and the real clock. A dry run never deletes and exits 0 whether or not something is
    // due, so this holds on either side of the date (a --write here would start refusing on 1 Jan 2030).
    const r = cli([]);
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).due).toBe(Date.now() >= effectiveMs(RESEARCH_RAW_ROWS));
    expect(researchRows()).toEqual(before);
    // Control: a passed date with rows is due.
    expect(dueNow(PAST)).toBe(true);
  });

  // G1.15(b) spec §4.1: raw research rows are kept TO 31 Dec 2029, so deletion is due from 00:00 UTC on 1 Jan 2030.
  it('the real date is due from 00:00 UTC on the day after it, not a moment before', () => {
    const at = effectiveMs(RESEARCH_RAW_ROWS);
    expect(dueNow(RETENTION_DATE, at - 1)).toBe(false);
    expect(dueNow(RETENTION_DATE, at)).toBe(true);
  });

  it('the same moment holds on a fresh research file, with no row and no deletion recorded', () => {
    const w = new Database(researchPath, { timeout: 1000 });
    try {
      wipeResearchRows(w);
    } finally {
      w.close();
    }
    expect(withResearch((db) => anyResearchRow(db))).toBe(false); // control: the file is empty
    const at = effectiveMs(RESEARCH_RAW_ROWS);
    expect(dueNow(RETENTION_DATE, at - 1)).toBe(false);
    expect(dueNow(RETENTION_DATE, at)).toBe(true);
  });

  it('a date that has not passed is not due', () => {
    expect(run({ write: true, retentionDate: '2099-01-01', nowMs: NOW }).due).toBe(false);
  });

  it('--write refuses while no derived dataset is recorded, and only when something is due (decision 12)', () => {
    const before = researchRows();
    expect(run({ write: true, retentionDate: PAST, nowMs: NOW })).toEqual({
      script: 'research-retention',
      write: true,
      due: true,
      ok: false,
      refused: 'no-derived-dataset',
    });
    expect(researchRows()).toEqual(before);
    expect(run({ write: false, retentionDate: PAST, nowMs: NOW })).toEqual({
      script: 'research-retention',
      write: false,
      due: true,
      ok: true,
      derivedDataset: false,
    });
    // Control: before the real date takes effect, with no dataset row, the backup job's every-cycle call is fine.
    expect(run({ write: true, retentionDate: RETENTION_DATE, nowMs: NOW })).toEqual({
      script: 'research-retention',
      write: true,
      due: false,
      ok: true,
    });
    expect(run({ write: true, retentionDate: PAST, noDerivedDataset: true, nowMs: NOW }).ok).toBe(
      true
    );
  });

  it('with a derived dataset recorded, the write run needs no flag (decision 12)', () => {
    addDataset('/x/derived.parquet');
    expect(run({ write: true, retentionDate: PAST, nowMs: NOW }).ok).toBe(true);
  });

  it('a dataset row naming what this run deletes, or a relative path, does not count (decision 12)', () => {
    for (const bad of [
      path.join(files.exportsDir, 'derived.parquet'),
      path.join(files.backupsDir, 'd.parquet'),
      files.researchPath,
      'derived.parquet',
    ]) {
      sessions().exec('DELETE FROM research_derived_datasets');
      addDataset(bad);
      const before = researchRows();
      expect(run({ write: true, retentionDate: PAST, nowMs: NOW }), bad).toEqual({
        script: 'research-retention',
        write: true,
        due: true,
        ok: false,
        refused: 'no-derived-dataset',
      });
      expect(researchRows()).toEqual(before);
      expect(run({ write: false, retentionDate: PAST, nowMs: NOW }).derivedDataset, bad).toBe(
        false
      );
    }
    // Control in the same fixture: a dataset outside everything this run deletes counts.
    addDataset('/x/derived.parquet');
    expect(run({ write: false, retentionDate: PAST, nowMs: NOW }).derivedDataset).toBe(true);
    expect(run({ write: true, retentionDate: PAST, nowMs: NOW }).ok).toBe(true);
  });

  it('a write run deletes every research row, the key map included, compacts, verifies and records — and touches no consent row and no loss row', () => {
    const keys = researchRows().keys.map((k) => k.editor_key);
    expect(keys).toHaveLength(2);
    expect(holds('SENTINEL-RET-1')).toBe(true); // control
    const consentBefore = sessions().prepare('SELECT * FROM research_consent ORDER BY id').all();
    const lossesBefore = losses();
    expect(lossesBefore).toHaveLength(1);
    const yBefore = fs.readFileSync(path.join(files.servedVersionExportsDir, 'y.jsonl'));

    const report = run({ write: true, retentionDate: PAST, noDerivedDataset: true, nowMs: NOW });
    expect(report).toMatchObject({
      due: true,
      compact: 'ok',
      scan: 'clean',
      exports: 'emptied',
      verified: true,
      ok: true,
    });
    withResearch((db) => expect(anyResearchRow(db)).toBe(false));
    for (const s of ['SENTINEL-RET', ...keys]) expect(holds(s), s).toBe(false);
    expect(deletions()).toEqual([
      { kind: 'retention', interval_id: null, done_at_ms: NOW, verified: 1 },
    ]);
    // Decision 9 and A3: no consent row and no loss row is a research row here.
    expect(sessions().prepare('SELECT * FROM research_consent ORDER BY id').all()).toEqual(
      consentBefore
    );
    expect(losses()).toEqual(lossesBefore);
    expect(fs.readdirSync(files.exportsDir)).toEqual([]);
    expect(fs.readFileSync(path.join(files.servedVersionExportsDir, 'y.jsonl'))).toEqual(yBefore);
    // The report carries no key and no count.
    expect(/[0-9a-f]{32}/.test(JSON.stringify(report))).toBe(false);
    expect(/\d/.test(JSON.stringify(report))).toBe(false);
  });

  it('the retention purge empties the tick tables before editor_keys (§7.10)', () => {
    const keys = researchRows().keys.map((k) => k.editor_key);
    expect(keys).toHaveLength(2);
    const planted = keys.map((k, i) => plantTicks(k, `RET${i + 1}`));
    for (const k of keys) expect(countsOf(tickRows(k))).toEqual(PLANTED_COUNTS); // the control
    const tickBytes = planted.flatMap((p) => [...p.sessionIds, ...p.sentinels]);
    for (const s of tickBytes) expect(holds(s), s).toBe(true);

    const report = run({ write: true, retentionDate: PAST, noDerivedDataset: true, nowMs: NOW });
    expect(report).toMatchObject({
      due: true,
      compact: 'ok',
      scan: 'clean',
      verified: true,
      ok: true,
    });
    withResearch((db) => {
      for (const t of ['research_ticks', 'research_session_ends', 'research_sessions']) {
        expect(Number(db.prepare(`SELECT COUNT(*) FROM ${t}`).pluck().get()), t).toBe(0);
      }
      expect(anyResearchRow(db)).toBe(false);
    });
    for (const s of [...tickBytes, ...keys]) expect(holds(s), s).toBe(false);
  });

  // The script deletes from a hand-written list of tables. This test reads them from the schema itself: every table
  // must hold a row before the run (so a table added later, and never planted, fails here), and none after it.
  it('every research table in the schema is empty after a retention purge', () => {
    researchRows().keys.forEach((k, i) => plantTicks(k.editor_key, `TBL-RET${i + 1}`));
    const tables = researchTables();
    expect(tables.length).toBeGreaterThan(0);
    const before = researchTableCounts();
    for (const t of tables) expect(before[t], `${t} before`).toBeGreaterThan(0); // the control

    expect(
      run({ write: true, retentionDate: PAST, noDerivedDataset: true, nowMs: NOW })
    ).toMatchObject({ due: true, ok: true });
    expect(researchTableCounts()).toEqual(Object.fromEntries(tables.map((t) => [t, 0])));
  });

  // Every delete runs in one immediate transaction, so a failure part-way deletes nothing. The trigger fails the
  // sessions' delete, after the items, events, ticks and session ends were deleted in the same transaction.
  it('the purge is one transaction: a delete that fails part-way deletes nothing and records nothing', () => {
    researchRows().keys.forEach((k, i) => plantTicks(k.editor_key, `TX-RET${i + 1}`));
    const tables = researchTables();
    const before = researchTableCounts();
    for (const t of tables) expect(before[t], `${t} before`).toBeGreaterThan(0); // the control
    const exec = (sql) => {
      const w = new Database(researchPath, { timeout: 1000 });
      try {
        w.exec(sql);
      } finally {
        w.close();
      }
    };
    exec(`CREATE TRIGGER t30_sessions_planted BEFORE DELETE ON research_sessions
            BEGIN SELECT RAISE(ABORT, 'planted'); END`);
    try {
      expect(() =>
        run({ write: true, retentionDate: PAST, noDerivedDataset: true, nowMs: NOW })
      ).toThrow(/planted/);
    } finally {
      exec('DROP TRIGGER t30_sessions_planted');
    }
    expect(researchTableCounts()).toEqual(before);
    expect(deletions()).toEqual([]);
    // Control: with the trigger gone, the same run deletes everything and records it.
    expect(
      run({ write: true, retentionDate: PAST, noDerivedDataset: true, nowMs: NOW })
    ).toMatchObject({ due: true, ok: true });
    expect(researchTableCounts()).toEqual(Object.fromEntries(tables.map((t) => [t, 0])));
    expect(deletions()).toHaveLength(1);
  });

  it('a session, a session end or a tick alone is a research row, so retention stays due (§7.10)', () => {
    const at = effectiveMs(RESEARCH_RAW_ROWS);
    // A retention deletion recorded after the date: the "never recorded" arm is off, so only a row makes it due.
    sessions()
      .prepare(
        "INSERT INTO research_deletions (kind, interval_id, done_at_ms, verified) VALUES ('retention', NULL, ?, 1)"
      )
      .run(at);
    const plants = {
      research_sessions: `INSERT INTO research_sessions (session_id, editor_key, page, book, issued_ms)
        VALUES ('${'c'.repeat(32)}', '${'d'.repeat(32)}', 'segment-editor', 'efnafraedi-2e', 1)`,
      research_session_ends: `INSERT INTO research_session_ends (session_id, editor_key, final_seq, recorded_ms)
        VALUES ('${'c'.repeat(32)}', '${'d'.repeat(32)}', 0, 1)`,
      research_ticks: `INSERT INTO research_ticks (session_id, seq, editor_key, kind, mode, book, dur_ms, wall_ms,
        server_time_ms) VALUES ('${'c'.repeat(32)}', 1, '${'d'.repeat(32)}', 'tick', 'editing', 'efnafraedi-2e', 1, 1, 1)`,
    };
    const w = new Database(researchPath, { timeout: 1000 });
    try {
      wipeResearchRows(w);
      // The control: an empty file, with that record, is not due.
      expect(withResearch((db) => anyResearchRow(db))).toBe(false);
      expect(dueNow(RETENTION_DATE, at)).toBe(false);
      // Each table alone, planted with the foreign keys off (an orphan); read with them on.
      w.pragma('foreign_keys = OFF');
      for (const [table, sql] of Object.entries(plants)) {
        w.exec(sql);
        expect(
          withResearch((db) => anyResearchRow(db)),
          table
        ).toBe(true);
        expect(dueNow(RETENTION_DATE, at), table).toBe(true);
        w.exec(`DELETE FROM ${table}`);
      }
    } finally {
      w.close();
    }
  });

  it('withdrawal_ledger rows alone are not research rows: retention is not due on them (§C252 design §5.8)', () => {
    const at = effectiveMs(RESEARCH_RAW_ROWS);
    sessions()
      .prepare(
        "INSERT INTO research_deletions (kind, interval_id, done_at_ms, verified) VALUES ('retention', NULL, ?, 1)"
      )
      .run(at);
    const w = new Database(researchPath, { timeout: 1000 });
    try {
      wipeResearchRows(w);
      w.exec('DELETE FROM withdrawal_ledger');
      expect(dueNow(RETENTION_DATE, at)).toBe(false); // the control: an empty file, with that record
      w.exec(
        'INSERT INTO withdrawal_ledger (interval_id, interval_started_at_ms, withdrawn_at_ms) VALUES (5, 1000, 2000)'
      );
      expect(withResearch((db) => anyResearchRow(db))).toBe(false);
      expect(dueNow(RETENTION_DATE, at)).toBe(false);
    } finally {
      w.exec('DELETE FROM withdrawal_ledger');
      w.close();
    }
  });

  it('a run that deleted but could not compact stays due by its missing record (decision 11)', () => {
    const failed = run({
      write: true,
      retentionDate: PAST,
      noDerivedDataset: true,
      nowMs: NOW,
      steps: { ...researchPurge, compact: () => ({ ok: false, step: 'vacuum' }) },
    });
    expect(failed.ok).toBe(false);
    expect(failed.compact).toBe('vacuum');
    withResearch((db) => expect(anyResearchRow(db)).toBe(false));
    expect(deletions()).toEqual([]);
    expect(dueNow()).toBe(true);

    const next = run({ write: true, retentionDate: PAST, noDerivedDataset: true, nowMs: NOW });
    expect(next.ok).toBe(true);
    expect(next.verified).toBe(false);
    expect(deletions()).toEqual([
      { kind: 'retention', interval_id: null, done_at_ms: NOW, verified: 0 },
    ]);
    expect(dueNow()).toBe(false); // control
  });

  it(
    'a reader holding the file stops the run before anything is deleted',
    { timeout: 30_000 },
    () => {
      const before = researchRows();
      const reader = new Database(researchPath, { readonly: true });
      try {
        reader.exec('BEGIN');
        reader.prepare('SELECT * FROM research_events').all();
        expect(
          run({ write: true, retentionDate: PAST, noDerivedDataset: true, nowMs: NOW })
        ).toEqual({
          script: 'research-retention',
          write: true,
          due: true,
          ok: false,
          failed: 'checkpoint-preflight',
        });
        expect(researchRows()).toEqual(before);
        reader.exec('COMMIT');
      } finally {
        reader.close();
      }
    }
  );

  it('the command line takes no date and refuses unknown arguments', () => {
    const refused = cli(['--retention-date', '2020-01-01']);
    expect(refused.status).toBe(2);
    expect(refused.stdout).toBe('');
    // A valid invocation runs against the real date and the real clock. A dry run deletes nothing and exits 0 on
    // either side of the date; with --write it would start deleting on 1 Jan 2030.
    const r = cli(['--no-derived-dataset']);
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).due).toBe(Date.now() >= effectiveMs(RESEARCH_RAW_ROWS));
  });
});

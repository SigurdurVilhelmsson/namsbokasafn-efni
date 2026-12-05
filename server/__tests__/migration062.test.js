// server/__tests__/migration062.test.js
/**
 * Migration 062 (§C295 slice 1, design 2026-12-05-c295-reversible-rulings §5): `review_status` on the
 * book glossary layer's two row tables, and the append-only `book_glossary_review` table a
 * confirmation is recorded in.
 *
 * Production's layer tables hold rows, and the convergence check starts from an empty file, so these
 * tests start from a database the real migrations 001–061 built, with rows planted in it. Every row
 * must survive unchanged and read `provisional`; the change table (the export's hold stamp, max id) is
 * not touched; a second start changes nothing; and a fault leaves the prior state, warns, and never
 * throws.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const freshMigratedDb = require('./helpers/freshMigratedDb');
const m062 = require('../migrations/062-book-glossary-review-status');
const { REVIEW_STATUSES } = require('../../tools/lib/review-status.cjs');
const { EXPECTED_SCHEMA, checkSchema } = require('../lib/schemaHealth');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = path.join(__dirname, '..', 'migrations');

const open = [];
const dirs = [];
afterEach(() => {
  while (open.length) {
    const db = open.pop();
    if (db.open) db.close();
  }
  while (dirs.length) fs.rmSync(dirs.pop(), { recursive: true, force: true });
  vi.restoreAllMocks();
});

function tempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm062-'));
  dirs.push(dir);
  const db = new Database(path.join(dir, 'sessions.db'));
  open.push(db);
  return db;
}

/** A database built by the real migrations 001–061, with their console output silenced. */
function dbAt061() {
  const db = tempDb();
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const files = fs
    .readdirSync(MIGRATIONS)
    .filter((f) => /^\d{3}-.*\.js$/.test(f) && Number(f.slice(0, 3)) <= 61)
    .sort();
  for (const f of files) require(path.join(MIGRATIONS, f)).up(db);
  log.mockRestore();
  warn.mockRestore();
  return db;
}

/** dbAt061 with two exclusions, two entries and two change rows, as a book's layer holds them. */
function populated() {
  const db = dbAt061();
  db.exec(`
    INSERT INTO book_glossary_exclusion
      (book_id, english, match_key, concept_id, idordabanki_id, icelandic, reason, source, created_by, created_at)
    VALUES
      (1, 'Function', 'function', 0, NULL, NULL, 'r1', 's1', 'acct-1', '2026-11-18T12:00:00.000Z'),
      (1, 'Atom', 'atom', 42, 7001, 'frumeind', 'r2', 's2', 'acct-2', '2026-11-19T12:00:00.000Z');
    INSERT INTO book_glossary_entry
      (concept_id, book_id, reason, source, created_by, created_at, updated_by, updated_at)
    VALUES
      (900, 1, 'r3', 's3', 'acct-1', '2026-11-20T12:00:00.000Z', NULL, NULL),
      (901, 1, 'r4', 's4', 'acct-2', '2026-11-21T12:00:00.000Z', 'acct-3', '2026-11-22T12:00:00.000Z');
    INSERT INTO book_glossary_change (book_id, at, by, action, english, before_json, after_json, reason, source)
    VALUES
      (1, '2026-11-18T12:00:00.000Z', 'acct-1', 'exclude', 'Function', NULL, '{"english":"Function"}', 'r1', 's1'),
      (1, '2026-11-20T12:00:00.000Z', 'acct-1', 'entry-add', 'unit cell', NULL, '{"english":["unit cell"]}', 'r3', 's3');
  `);
  return db;
}

const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {});
const tableSql = (db, t) =>
  db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").pluck().get(t) ??
  null;
const rows = (db, t, order) => db.prepare(`SELECT * FROM "${t}" ORDER BY ${order}`).all();
const columns = (db, t) => db.pragma(`table_info("${t}")`).map((c) => c.name);
const schema = (db) =>
  db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY type, name').all();
const seqOf = (db, t) =>
  db.prepare('SELECT seq FROM sqlite_sequence WHERE name = ?').pluck().get(t) ?? null;

describe('062 on a database at 061 that holds layer rows', () => {
  it('control: before it runs, neither table has review_status and the review table is absent', () => {
    const db = populated();
    expect({
      exclusion: columns(db, 'book_glossary_exclusion').includes('review_status'),
      entry: columns(db, 'book_glossary_entry').includes('review_status'),
      review: tableSql(db, 'book_glossary_review'),
    }).toEqual({ exclusion: false, entry: false, review: null });
  });

  it('every exclusion keeps its values and reads provisional', () => {
    const db = populated();
    const before = rows(db, 'book_glossary_exclusion', 'id');
    m062.up(db);
    expect(rows(db, 'book_glossary_exclusion', 'id')).toEqual(
      before.map((r) => ({ ...r, review_status: 'provisional' }))
    );
  });

  it('every entry keeps its values and reads provisional', () => {
    const db = populated();
    const before = rows(db, 'book_glossary_entry', 'concept_id');
    m062.up(db);
    expect(rows(db, 'book_glossary_entry', 'concept_id')).toEqual(
      before.map((r) => ({ ...r, review_status: 'provisional' }))
    );
  });

  it('writes no change row and leaves the change table, and its sequence, as they were', () => {
    const db = populated();
    const before = {
      sql: tableSql(db, 'book_glossary_change'),
      rows: rows(db, 'book_glossary_change', 'id'),
      seq: seqOf(db, 'book_glossary_change'),
    };
    m062.up(db);
    expect({
      sql: tableSql(db, 'book_glossary_change'),
      rows: rows(db, 'book_glossary_change', 'id'),
      seq: seqOf(db, 'book_glossary_change'),
    }).toEqual(before);
  });

  it('creates the review table, empty, with its index', () => {
    const db = populated();
    m062.up(db);
    expect({
      rows: db.prepare('SELECT COUNT(*) FROM book_glossary_review').pluck().get(),
      index: db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ?")
        .pluck()
        .all('book_glossary_review')
        .filter((n) => !n.startsWith('sqlite_autoindex')),
    }).toEqual({ rows: 0, index: ['idx_book_glossary_review_book'] });
  });

  it('changes nothing else in the schema', () => {
    const db = populated();
    const others = (d) =>
      schema(d).filter(
        (s) =>
          ![
            'book_glossary_exclusion',
            'book_glossary_entry',
            'book_glossary_review',
            'idx_book_glossary_review_book',
            'sqlite_sequence',
          ].includes(s.name)
      );
    const before = others(db);
    m062.up(db);
    expect(others(db)).toEqual(before);
  });

  it('is idempotent: a second start changes nothing and warns nothing', () => {
    const db = populated();
    m062.up(db);
    const after = { schema: schema(db), ex: rows(db, 'book_glossary_exclusion', 'id') };
    const warn = quiet();
    m062.up(db);
    expect({
      schema: schema(db),
      ex: rows(db, 'book_glossary_exclusion', 'id'),
      warned: warn.mock.calls.length,
    }).toEqual({ ...after, warned: 0 });
  });

  it('a table that already has the column: adds only the missing one', () => {
    const db = populated();
    db.exec(
      "ALTER TABLE book_glossary_entry ADD COLUMN review_status TEXT NOT NULL DEFAULT 'provisional'"
    );
    const warn = quiet();
    m062.up(db);
    expect({
      exclusion: columns(db, 'book_glossary_exclusion').includes('review_status'),
      review: tableSql(db, 'book_glossary_review') !== null,
      warned: warn.mock.calls.length,
    }).toEqual({ exclusion: true, review: true, warned: 0 });
  });
});

describe('the CHECK is the owner’s two values (tools/lib/review-status.cjs)', () => {
  const migrated = () => {
    const db = populated();
    m062.up(db);
    return db;
  };

  for (const [table, key] of [
    ['book_glossary_exclusion', 'id'],
    ['book_glossary_entry', 'concept_id'],
  ]) {
    it(`${table} admits each REVIEW_STATUSES value`, () => {
      const db = migrated();
      const id = db.prepare(`SELECT MIN(${key}) FROM ${table}`).pluck().get();
      const set = db.prepare(`UPDATE ${table} SET review_status = ? WHERE ${key} = ?`);
      for (const s of REVIEW_STATUSES) expect(() => set.run(s, id), s).not.toThrow();
    });

    it(`${table} refuses any other value`, () => {
      const db = migrated();
      const id = db.prepare(`SELECT MIN(${key}) FROM ${table}`).pluck().get();
      expect(() =>
        db.prepare(`UPDATE ${table} SET review_status = 'final' WHERE ${key} = ?`).run(id)
      ).toThrow(/CHECK constraint failed/);
    });
  }

  it('the review table admits each value as before and after, and refuses another', () => {
    const db = migrated();
    const ins = db.prepare(
      `INSERT INTO book_glossary_review
         (book_id, target, target_id, english, concept_id, before, after, at, by, reason, source)
       VALUES (1, 'entry', 900, 'unit cell', 900, ?, ?, '2026-12-05', 'acct', 'r', 's')`
    );
    const [a, b] = REVIEW_STATUSES;
    expect(() => ins.run(a, b)).not.toThrow();
    expect(() => ins.run(b, a)).not.toThrow();
    expect(() => ins.run(a, 'final')).toThrow(/CHECK constraint failed/);
  });

  it('the review table refuses a target that is neither exclusion nor entry', () => {
    const db = migrated();
    expect(() =>
      db
        .prepare(
          `INSERT INTO book_glossary_review
             (book_id, target, target_id, english, concept_id, before, after, at, by, reason, source)
           VALUES (1, 'preference', 1, 'x', 0, 'provisional', 'confirmed', 'a', 'b', 'r', 's')`
        )
        .run()
    ).toThrow(/CHECK constraint failed/);
  });
});

describe('a fresh database built by every migration', () => {
  it('has review_status on both tables and the review table', () => {
    const { db } = freshMigratedDb();
    open.push(db);
    expect({
      exclusion: columns(db, 'book_glossary_exclusion').includes('review_status'),
      entry: columns(db, 'book_glossary_entry').includes('review_status'),
      review: columns(db, 'book_glossary_review'),
    }).toEqual({
      exclusion: true,
      entry: true,
      review: [
        'id',
        'book_id',
        'target',
        'target_id',
        'english',
        'concept_id',
        'before',
        'after',
        'at',
        'by',
        'reason',
        'source',
      ],
    });
  });
});

describe('schema health knows 062 (server/lib/schemaHealth.js)', () => {
  it('lists the review table, the two added columns and the index', () => {
    expect({
      table: EXPECTED_SCHEMA.tables.book_glossary_review,
      exclusion: EXPECTED_SCHEMA.columns.book_glossary_exclusion,
      entry: EXPECTED_SCHEMA.columns.book_glossary_entry,
      index: EXPECTED_SCHEMA.indexes.includes('idx_book_glossary_review_book'),
    }).toEqual({
      table: [
        'id',
        'book_id',
        'target',
        'target_id',
        'english',
        'concept_id',
        'before',
        'after',
        'at',
        'by',
        'reason',
        'source',
      ],
      exclusion: ['review_status'],
      entry: ['review_status'],
      index: true,
    });
  });

  it('names each piece missing at 061, and is ok once 062 has run', () => {
    const db = populated();
    const before = checkSchema(db, EXPECTED_SCHEMA);
    m062.up(db);
    expect({ missing: before.missing, after: checkSchema(db, EXPECTED_SCHEMA).ok }).toEqual({
      missing: [
        'book_glossary_review',
        'book_glossary_exclusion.review_status',
        'book_glossary_entry.review_status',
        'index idx_book_glossary_review_book',
      ],
      after: true,
    });
  });
});

describe('never throws', () => {
  it('058’s tables missing: does not throw, warns once, and creates nothing', () => {
    const db = tempDb();
    const warn = quiet();
    expect(() => m062.up(db)).not.toThrow();
    expect({ warned: warn.mock.calls.length, schema: schema(db) }).toEqual({
      warned: 1,
      schema: [],
    });
  });

  it('058’s tables missing: the warning names them', () => {
    const db = tempDb();
    const warn = quiet();
    m062.up(db);
    expect(warn.mock.calls[0][0]).toMatch(
      /table\(s\) book_glossary_exclusion, book_glossary_entry are absent/
    );
  });

  it('a failure part-way rolls back both columns, warns once, and does not throw', () => {
    const db = populated();
    // A view of the review table's name: CREATE TABLE IF NOT EXISTS finds it and does nothing, and
    // the index on it then fails, after both ALTERs ran inside the transaction.
    db.exec('CREATE VIEW book_glossary_review AS SELECT 1 AS id');
    const before = {
      ex: tableSql(db, 'book_glossary_exclusion'),
      en: tableSql(db, 'book_glossary_entry'),
      exRows: rows(db, 'book_glossary_exclusion', 'id'),
    };
    const warn = quiet();
    expect(() => m062.up(db)).not.toThrow();
    expect({
      ex: tableSql(db, 'book_glossary_exclusion'),
      en: tableSql(db, 'book_glossary_entry'),
      exRows: rows(db, 'book_glossary_exclusion', 'id'),
      warned: warn.mock.calls.length,
    }).toEqual({ ...before, warned: 1 });
  });
});

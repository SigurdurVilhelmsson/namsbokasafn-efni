/**
 * G1.21 (spec §5): the four editing writes (save, accept, revoke, propagate) answer with the rows
 * they touched, under `unit`. Each case asserts `body.unit` is DEFINED and equals the covered
 * segments' slice of a fresh GET by the same viewer made right after: presence alone would not
 * show the builder ran, because a fake response keeps `undefined`.
 *
 * Drives the real handlers on a real migrated database (SESSIONS_DB_PATH in a temp dir) over
 * synthetic modules under a temp books root; nothing under books/ is read or written.
 */
import { mkdtempSync, rmSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// Env BEFORE any server require: resolveDbPath()/JWT config load at import.
const work = mkdtempSync(path.join(tmpdir(), 'unit-on-writes-'));
const dbPath = path.join(work, 'sessions.db');
process.env.SESSIONS_DB_PATH = dbPath;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'prufa-leyndarmal';

const Database = require('better-sqlite3');
const { writeModule, handlerFor, invoke, EDITOR } = require('./helpers/servedFixture');
const { plantAssignment } = require('./helpers/plantAssignment.cjs');

const CHEM = 'efnafraedi-2e';
const M = 'm94001';
const M2 = 'm94002';
const A = `${M}:para:a`;
const B = `${M}:para:b`;
const C = `${M}:para:c`; // same English as A, in the same module
const T = `${M2}:para:t`; // same English as A, in another module

let root;
let realBooksDir;
let segmentParser;
let segmentEditor;
let get;
let edit;
let accept;
let revoke;
let propagate;
let db;

const wire = (x) => JSON.parse(JSON.stringify(x));

beforeAll(() => {
  const { runAllMigrations } = require('../services/migrationRunner');
  runAllMigrations();
  segmentParser = require('../services/segmentParser');
  segmentEditor = require('../services/segmentEditorService');
  realBooksDir = segmentParser.BOOKS_DIR;
  root = path.join(work, 'books');
  mkdirSync(root, { recursive: true });
  segmentParser._setTestBooksDir(root);
  segmentEditor._setTestBooksDir(root);
  writeModule(root, {
    book: CHEM,
    chapterDir: 'ch01',
    moduleId: M,
    en: [
      [A, 'Recurring.'],
      [B, 'EN b'],
      [C, 'Recurring.'],
    ],
    mt: [
      [A, 'IS a'],
      [B, 'IS b'],
      [C, 'IS c'],
    ],
  });
  writeModule(root, {
    book: CHEM,
    chapterDir: 'ch02',
    moduleId: M2,
    en: [[T, 'Recurring.']],
    mt: [[T, 'IS t']],
  });
  const router = require('../routes/segment-editor');
  get = handlerFor(router, 'get', '/:book/:chapter/:moduleId');
  edit = handlerFor(router, 'post', '/:book/:chapter/:moduleId/edit');
  accept = handlerFor(router, 'post', '/:book/:chapter/:moduleId/accept');
  revoke = handlerFor(router, 'post', '/acceptance/:id/revoke');
  propagate = handlerFor(router, 'post', '/:book/:chapter/:moduleId/propagate');
  db = new Database(dbPath);
  const userId = Number(
    db
      .prepare(
        "INSERT INTO users (display_name, role, provider_id, provider_username) VALUES (?, 'editor', ?, ?)"
      )
      .run(EDITOR.id, EDITOR.id, EDITOR.id).lastInsertRowid
  );
  for (const chapter of [1, 2]) plantAssignment(db, { userId, book: CHEM, chapter });
});

afterAll(() => {
  segmentParser._setTestBooksDir(realBooksDir);
  segmentEditor._setTestBooksDir(realBooksDir);
  db.close();
  rmSync(work, { recursive: true, force: true });
});

beforeEach(() => {
  db.exec('DELETE FROM segment_acceptances; DELETE FROM segment_edits;');
});

const req = (moduleId, chapterNum, body) => ({
  params: { book: CHEM, chapter: String(chapterNum), moduleId },
  chapterNum,
  user: EDITOR,
  body,
});

async function page(moduleId = M, chapterNum = 1) {
  const r = await invoke(get, req(moduleId, chapterNum));
  expect(r.status).toBe(200);
  return wire(r.body);
}
const segOf = (pg, id) => pg.segments.find((s) => s.segmentId === id);

/** `body.unit` is defined, covers exactly `ids`, and equals those segments' slice of a fresh GET. */
async function expectUnitIsGetSlice(body, ids, moduleId = M, chapterNum = 1) {
  expect(body.unit, 'response carries a built unit').toBeDefined();
  const unit = wire(body.unit);
  const pg = await page(moduleId, chapterNum);
  expect([unit.book, unit.chapter, unit.moduleId, unit.segmentIds]).toEqual([
    CHEM,
    chapterNum,
    moduleId,
    ids,
  ]);
  const slice = (map) => Object.fromEntries(ids.filter((i) => i in map).map((i) => [i, map[i]]));
  expect(unit.edits).toEqual(slice(pg.edits));
  expect(unit.acceptances).toEqual(slice(pg.acceptances));
  expect(unit.suggestions).toEqual(
    Object.fromEntries(ids.map((i) => [i, segOf(pg, i).suggestions]).filter(([, v]) => v))
  );
  expect([unit.stats, unit.otherPendingSegments]).toEqual([pg.stats, pg.otherPendingSegments]);
}

async function saveText(segmentId, editedContent, extra = {}) {
  const pg = await page();
  return invoke(edit, {
    ...req(M, 1, {
      segmentId,
      editedContent,
      category: 'accuracy',
      baseSha256: segOf(pg, segmentId).baseSha256,
      ...extra,
    }),
  });
}

describe('POST /edit returns its row', () => {
  it('a save: unit equals the saved segment slice of a fresh GET, and shows the new edit', async () => {
    const r = await saveText(A, 'IS a breytt');
    expect(r.status).toBe(200);
    await expectUnitIsGetSlice(r.body, [A]);
    expect(wire(r.body.unit).edits[A].map((e) => e.editedContent ?? e.edited_content)).toContain(
      'IS a breytt'
    );
  });

  it('a withdrawing save (text back to the base): unit.edits has no entry for the segment', async () => {
    const first = await saveText(A, 'IS a breytt');
    expect(first.status).toBe(200);
    const pg = await page();
    const shown = pg.edits[A][0];
    const r = await saveText(A, 'IS a', {
      baseEditId: shown.id,
      displayedEditId: shown.id,
      displayedEditSha256: shown.contentSha256,
    });
    expect(r.status).toBe(200);
    expect(r.body.updated).toBe(true);
    await expectUnitIsGetSlice(r.body, [A]);
    expect(A in wire(r.body.unit).edits).toBe(false);
  });
});

describe('POST /accept returns its row', () => {
  it('an accept: unit equals the segment slice of a fresh GET and holds the acceptance', async () => {
    const r = await invoke(accept, req(M, 1, { segmentId: B, acceptedContent: 'IS b' }));
    expect(r.status).toBe(200);
    await expectUnitIsGetSlice(r.body, [B]);
    expect(wire(r.body.unit).acceptances[B]).toBeTruthy();
  });

  it('a repeat accept (alreadyAccepted) also carries the unit', async () => {
    await invoke(accept, req(M, 1, { segmentId: B, acceptedContent: 'IS b' }));
    const r = await invoke(accept, req(M, 1, { segmentId: B, acceptedContent: 'IS b' }));
    expect(r.body.alreadyAccepted).toBe(true);
    await expectUnitIsGetSlice(r.body, [B]);
  });

  it('a refusal carries no unit', async () => {
    const r = await invoke(accept, req(M, 1, { segmentId: B, acceptedContent: 'stale' }));
    expect(r.status).toBe(409);
    expect(r.body.unit).toBeUndefined();
  });
});

describe('POST /acceptance/:id/revoke returns its row', () => {
  it("a revoke: unit covers the acceptance row's segment and equals the fresh GET slice", async () => {
    const acc = await invoke(accept, req(M, 1, { segmentId: B, acceptedContent: 'IS b' }));
    const id = acc.body.acceptance.id;
    const r = await invoke(revoke, {
      params: { id: String(id) },
      user: EDITOR,
    });
    expect(r.status).toBe(200);
    await expectUnitIsGetSlice(r.body, [B]);
    expect(B in wire(r.body.unit).acceptances).toBe(false);
  });
});

describe('POST /propagate returns its rows', () => {
  it('unit covers the source and the created segments in this module, equal to the fresh GET slice', async () => {
    const r = await invoke(propagate, req(M, 1, { segmentId: A, editedContent: 'Nýtt.' }));
    expect(r.status).toBe(200);
    expect(r.body.created.map((c) => c.segmentId).sort()).toEqual([C, T].sort());
    // One module's view: the source and the target in the same module, not the other module's.
    await expectUnitIsGetSlice(r.body, [A, C]);
    expect(wire(r.body.unit).edits[C]).toBeTruthy();
  });
});

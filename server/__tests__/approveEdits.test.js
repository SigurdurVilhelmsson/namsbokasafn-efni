/**
 * G1.21 + s25 (spec §8, §9): the unit approval, `POST /:book/:chapter/:moduleId/approve-edits`.
 * A head editor who did not write a unit's waiting edits approves them together, in one action.
 *
 * One IMMEDIATE transaction decides and writes every item, in request order. After the commit,
 * each approved edit gets exactly what a single approval gives it (the activity row, `edit-approve`
 * with that item's own hash and `via: 'unit'`, the left-open closing), each left-out item except
 * NOT_PENDING gets one `write-refused`, and each author gets one notification.
 *
 * Drives the route's WHOLE middleware chain on a real migrated database (SESSIONS_DB_PATH in a temp
 * dir, so the research file derives into it too) over synthetic modules under a temp books root:
 * nothing under books/ or pipeline-output/ is read or written. Edit rows are planted by SQL, so an
 * author can be stored as "99999.0" and no first-edit hook runs.
 *
 * Research events are recorded only for a study book and a consenting actor, so every event
 * assertion runs on efnafraedi-2e with a consented reviewer, and each null is paired with a case
 * that does record.
 */
import { mkdtempSync, mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { performance } from 'perf_hooks';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// Env BEFORE any server require: resolveDbPath(), the research path and the JWT config load at import.
const work = mkdtempSync(path.join(tmpdir(), 'approve-edits-'));
const dbPath = path.join(work, 'sessions.db');
process.env.SESSIONS_DB_PATH = dbPath;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'prufa-leyndarmal';

const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const researchDb = require('../services/researchDb');
const researchConsentText = require('../lib/researchConsentText');
const serverCommit = require('../lib/serverCommit');
const userService = require('../services/userService');
const notifications = require('../services/notifications');
const logger = require('../lib/logger');
const researchEmission = require('../services/researchEmission');
const auth = require('../services/auth');
const { sha256Text } = require('../lib/servedText');
const { refusesSelfApproval } = require('../lib/reviewPolicy');
const { writeModule, handlerFor, invoke, invokeChain } = require('./helpers/servedFixture');
const { APPROVED, makeUser, consent } = require('./helpers/researchFixture.cjs');
const { eventMark, eventsSince } = require('./helpers/researchEventsFixture.cjs');
const { plantAssignment } = require('./helpers/plantAssignment.cjs');

const CHEM = 'efnafraedi-2e'; // on SELF_APPROVAL_REFUSED_BOOKS, open to editors, a study book
const BIO = 'liffraedi-2e'; // not on it, closed to non-admins
const M = 'm97961'; // the unit most cases approve in (chapter 1)
const M_OTHER = 'm97962'; // another module of chapter 1
const BIG = 'm97969'; // the 1,485-segment unit (chapter 3)
const BIG_SEGMENTS = 1485; // the largest chemistry unit
const META = 'chapter-metadata'; // one module id shared by every chapter (§C209)
const ROUTE = '/:book/:chapter/:moduleId/approve-edits';
const sid = (m, x) => `${m}:para:${x}`;
const UNIT_SEGMENTS = Array.from({ length: 300 }, (_, i) => `s${String(i + 1).padStart(3, '0')}`);

// The author of the edits a head editor may not approve: user 99999, a head editor of chemistry.
const AUTHOR = Object.freeze({ id: 99999, username: 'he-author', role: 'head-editor' });
// Another head editor of chemistry: the reviewer of most cases.
const OTHER_HE = Object.freeze({ id: 'p-hb', username: 'he-other', role: 'head-editor' });
// An admin.
const ADM = Object.freeze({ id: 'p-adm', username: 'adm', role: 'admin' });
// A head editor of biology only (a closed book for non-admins).
const BIO_HE = Object.freeze({ id: 'p-bio', username: 'he-bio', role: 'head-editor' });
// An editor (no head-editor role).
const ED = Object.freeze({ id: 'p-ed', username: 'ed', role: 'editor' });
const EDITOR_A = 'p-a';
const EDITOR_B = 'p-b';
const EDITOR_C = 'p-c';

let root;
let realBooksDir;
let segmentParser;
let segmentEditor;
let router;
let get;
let db;

beforeAll(() => {
  runAllMigrations();
  researchDb.openAtBoot();
  researchConsentText._setTestApprovedTexts(APPROVED);
  serverCommit._setTestServerCommit({
    serverCommit: 'c'.repeat(40),
    commitSource: 'deploy-file',
    codeDirty: 0,
  });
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
    en: UNIT_SEGMENTS.map((x) => [sid(M, x), `EN ${x}`]),
    mt: UNIT_SEGMENTS.map((x) => [sid(M, x), `IS ${x}`]),
  });
  const bigIds = Array.from({ length: BIG_SEGMENTS }, (_, i) => sid(BIG, `b${i + 1}`));
  writeModule(root, {
    book: CHEM,
    chapterDir: 'ch03',
    moduleId: BIG,
    en: bigIds.map((id) => [id, `EN ${id}`]),
    mt: bigIds.map((id) => [id, `IS ${id}`]),
  });
  const author = makeUser(String(AUTHOR.id), 'head-editor');
  userService.assignBookAccess(author, CHEM, 'head-editor');
  consent(author);
  const other = makeUser(OTHER_HE.id, 'head-editor');
  userService.assignBookAccess(other, CHEM, 'head-editor');
  consent(other);
  consent(makeUser(ADM.id, 'admin'));
  const bio = makeUser(BIO_HE.id, 'head-editor');
  userService.assignBookAccess(bio, BIO, 'head-editor');
  makeUser(ED.id, 'editor');
  router = require('../routes/segment-editor');
  get = handlerFor(router, 'get', '/:book/:chapter/:moduleId');
  db = new Database(dbPath);
});

afterAll(() => {
  segmentParser._setTestBooksDir(realBooksDir);
  segmentEditor._setTestBooksDir(realBooksDir);
  researchConsentText._setTestApprovedTexts(null);
  serverCommit._setTestServerCommit(null);
  researchDb._reset();
  db.close();
  rmSync(work, { recursive: true, force: true });
});

// ── Fixture helpers ──────────────────────────────────────────────────────────────────────────

let nextSegment = 0;
/** A segment of unit M no earlier case has used. */
const fresh = () => UNIT_SEGMENTS[nextSegment++];

let minute = 0;
const T0 = Date.UTC(2026, 5, 1, 10, 0, 0);
/** SQLite's "YYYY-MM-DD HH:MM:SS", one minute newer on every call. */
function nextTime() {
  minute += 1;
  return new Date(T0 + minute * 60_000).toISOString().replace('T', ' ').slice(0, 19);
}

/** Plant one segment_edits row by SQL; returns its id. Each row is a minute newer than the last. */
function plant({
  book = CHEM,
  chapter = 1,
  moduleId = M,
  x,
  segmentId = sid(moduleId, x),
  text,
  editor,
  status = 'pending',
  reviewer = null,
}) {
  const at = nextTime();
  const info = db
    .prepare(
      `INSERT INTO segment_edits (book, chapter, module_id, segment_id, original_content,
         edited_content, status, editor_id, editor_username, reviewer_id, reviewer_username,
         created_at, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      book,
      chapter,
      moduleId,
      segmentId,
      `IS ${segmentId}`,
      text,
      status,
      editor,
      `u-${editor}`,
      reviewer,
      reviewer,
      at,
      reviewer ? at : null
    );
  return Number(info.lastInsertRowid);
}
const rowOf = (editId) => db.prepare('SELECT * FROM segment_edits WHERE id = ?').get(editId);
const statusOf = (editId) => rowOf(editId)?.status;
/** An approvable edit by `editor` on a fresh segment of M, with its item. */
function approvable(editor = EDITOR_A, text = null) {
  const x = fresh();
  const t = text ?? `Breytt ${x}`;
  const editId = plant({ x, text: t, editor });
  return { editId, segId: sid(M, x), text: t, item: { editId, reviewedEditSha256: sha256Text(t) } };
}

const bearer = (user) => ({
  authorization: `Bearer ${auth.createToken({ ...user, name: user.username, avatar: '' })}`,
});
/** The unit approval through its whole middleware chain, as the editor page sends it. */
const approveUnit = (user, body, { book = CHEM, chapter = '1', moduleId = M } = {}) =>
  invokeChain(router, 'post', ROUTE, {
    params: { book, chapter, moduleId },
    headers: bearer(user),
    cookies: {},
    body,
  });
/** The single approve route, for the parity cases. */
const approveOne = (user, editId, body) =>
  invokeChain(router, 'post', '/edit/:editId/approve', {
    params: { editId: String(editId) },
    headers: bearer(user),
    cookies: {},
    body,
  });

/** The user as requireAuth builds req.user from the account (role and books are the row's). */
function viewerOf(user) {
  const row = userService.findByProviderId(String(user.id));
  return {
    id: user.id,
    username: user.username,
    name: user.username,
    avatar: '',
    role: row.role,
    books: userService.getHeadEditorBooks(row),
  };
}

const wire = (x) => JSON.parse(JSON.stringify(x));
async function page(user, book = CHEM, moduleId = M) {
  const r = await invoke(get, {
    params: { book, chapter: '1', moduleId },
    chapterNum: 1,
    user: viewerOf(user),
  });
  expect(r.status).toBe(200);
  return wire(r.body);
}
const segOf = (pg, segId) => pg.segments.find((s) => s.segmentId === segId);

/**
 * `unit` covers exactly `segIds` (in that order), and equals those segments' slice of a fresh GET
 * by the same user. Call it AFTER any event assertion: the GET records an opening.
 */
async function expectUnitIsGetSlice(body, user, segIds) {
  expect(body.unit, 'response carries unit').toBeTruthy();
  const unit = wire(body.unit);
  const pg = await page(user);
  expect([unit.book, unit.chapter, unit.moduleId, unit.segmentIds]).toEqual([CHEM, 1, M, segIds]);
  for (const segId of segIds) {
    expect(unit.edits[segId]).toEqual(pg.edits[segId]);
    expect(unit.acceptances[segId]).toEqual(pg.acceptances[segId]);
    expect(unit.suggestions[segId]).toEqual(segOf(pg, segId).suggestions);
  }
  for (const map of [unit.edits, unit.acceptances, unit.suggestions]) {
    expect(Object.keys(map).filter((k) => !segIds.includes(k))).toEqual([]);
  }
  expect([unit.stats, unit.otherPendingSegments]).toEqual([pg.stats, pg.otherPendingSegments]);
}

const maxId = (table) => db.prepare(`SELECT COALESCE(MAX(id), 0) AS n FROM ${table}`).get().n;
const activitySince = (mark) =>
  db
    .prepare(
      `SELECT * FROM activity_log WHERE id > ? AND type = 'segment_edit_approved' ORDER BY id`
    )
    .all(mark);
const notificationsSince = (mark) =>
  db
    .prepare('SELECT * FROM notifications WHERE id > ? ORDER BY id')
    .all(mark)
    .map((n) => ({ ...n, metadata: JSON.parse(n.metadata) }));
/** Lets anything the route left on the microtask or immediate queue finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Every mark a "nothing written" assertion compares against. */
function marks() {
  return { events: eventMark(), activity: maxId('activity_log'), notes: maxId('notifications') };
}
async function expectNothingRecorded(mark) {
  await settle();
  expect(eventsSince(mark.events)).toEqual([]);
  expect(activitySince(mark.activity)).toEqual([]);
  expect(notificationsSince(mark.notes)).toEqual([]);
}

const pick = (e) => ({
  event_type: e.event_type,
  book: e.book,
  chapter: Number(e.chapter), // the research file reads integers as BigInt
  module_id: e.module_id,
  segment_id: e.segment_id,
  detail: e.detail,
});
const refusalEvent = (code, echoed, current, segId) => ({
  event_type: 'write-refused',
  book: CHEM,
  chapter: 1,
  module_id: M,
  segment_id: segId,
  detail: { reason: code, echoedSha256: echoed, currentSha256: current, action: 'approve' },
});

// ── The decision per item (spec §8) ──────────────────────────────────────────────────────────

describe('the unit approval decides every item (spec §8)', () => {
  it('approves the approvable and leaves out the rest, each with its code', async () => {
    // The reviewer is AUTHOR, so their own edit is the self-approval case.
    const ok = approvable(EDITOR_A);
    const own = approvable('99999.0');
    const stale = approvable(EDITOR_A);
    stale.item.reviewedEditSha256 = sha256Text('Texti sem var áður');
    const xDecided = fresh();
    const decided = plant({
      x: xDecided,
      text: 'Þegar samþykkt',
      editor: EDITOR_A,
      status: 'approved',
      reviewer: OTHER_HE.id,
    });
    const superseded = approvable(EDITOR_A);
    plant({
      x: superseded.segId.split(':').at(-1),
      text: 'Nýrri samþykkt',
      editor: EDITOR_B,
      status: 'approved',
      reviewer: OTHER_HE.id,
    });
    const withdrawn = approvable(EDITOR_A);
    db.prepare('DELETE FROM segment_edits WHERE id = ?').run(withdrawn.editId);

    const r = await approveUnit(AUTHOR, {
      items: [
        ok.item,
        own.item,
        stale.item,
        { editId: decided, reviewedEditSha256: sha256Text('Þegar samþykkt') },
        superseded.item,
        withdrawn.item,
      ],
    });

    expect(r.status).toBe(200);
    expect(r.body.approved).toEqual([ok.editId]);
    expect(r.body.leftOut).toEqual([
      { editId: own.editId, code: 'SELF_APPROVAL' },
      { editId: stale.editId, code: 'REVIEW_TEXT_CHANGED' },
      { editId: decided, code: 'NOT_PENDING' },
      { editId: superseded.editId, code: 'SUPERSEDED_BY_NEWER' },
      { editId: withdrawn.editId, code: 'NOT_PENDING' },
    ]);
    const approvedRow = rowOf(ok.editId);
    // reviewer_id is a TEXT column: user 99999 is stored as "99999.0", as a single approval stores it.
    expect([
      approvedRow.status,
      Number(approvedRow.reviewer_id),
      approvedRow.reviewer_username,
    ]).toEqual(['approved', AUTHOR.id, AUTHOR.username]);
    expect([own, stale, superseded].map((e) => statusOf(e.editId))).toEqual([
      'pending',
      'pending',
      'pending',
    ]);
    expect(statusOf(decided)).toBe('approved');
    expect(rowOf(withdrawn.editId)).toBeUndefined();
    // unit: every segment of an existing edit named in items, in request order; not the withdrawn one.
    await expectUnitIsGetSlice(r.body, AUTHOR, [
      ok.segId,
      own.segId,
      stale.segId,
      sid(M, xDecided),
      superseded.segId,
    ]);
  });

  it('approves the rest when one item was withdrawn after the list opened (Review Focus 1)', async () => {
    const a = approvable(EDITOR_A);
    const gone = approvable(EDITOR_A);
    const b = approvable(EDITOR_B);
    const mark = marks();
    // The owner withdraws it after the reviewer's list opened.
    db.prepare('DELETE FROM segment_edits WHERE id = ?').run(gone.editId);
    const r = await approveUnit(OTHER_HE, { items: [a.item, gone.item, b.item] });
    expect(r.status).toBe(200);
    expect(r.body.approved).toEqual([a.editId, b.editId]);
    expect(r.body.leftOut).toEqual([{ editId: gone.editId, code: 'NOT_PENDING' }]);
    expect([statusOf(a.editId), statusOf(b.editId)]).toEqual(['approved', 'approved']);
    // NOT_PENDING is not a refusal: the two approvals are recorded, and nothing for the gone one.
    expect(eventsSince(mark.events).map((e) => e.event_type)).toEqual([
      'edit-approve',
      'edit-approve',
    ]);
  });

  it('decides in request order, so a batch reads as the same approvals made one by one', async () => {
    // Two pending edits on one segment, the newer first: approving it makes the older superseded.
    const x = fresh();
    const older = plant({ x, text: 'Eldri', editor: EDITOR_A });
    const newer = plant({ x, text: 'Nýrri', editor: EDITOR_B });
    const r = await approveUnit(OTHER_HE, {
      items: [
        { editId: newer, reviewedEditSha256: sha256Text('Nýrri') },
        { editId: older, reviewedEditSha256: sha256Text('Eldri') },
      ],
    });
    expect(r.status).toBe(200);
    expect(r.body.approved).toEqual([newer]);
    expect(r.body.leftOut).toEqual([{ editId: older, code: 'SUPERSEDED_BY_NEWER' }]);
    expect([statusOf(newer), statusOf(older)]).toEqual(['approved', 'pending']);
  });

  it('in a book not on the list, approving your own edits in a unit stays permitted', async () => {
    expect(refusesSelfApproval(BIO)).toBe(false); // precondition: the book is not listed
    const editId = plant({ book: BIO, moduleId: M, x: 'eigin', text: 'Eigin', editor: ADM.id });
    const r = await approveUnit(
      ADM,
      { items: [{ editId, reviewedEditSha256: sha256Text('Eigin') }] },
      { book: BIO }
    );
    expect(r.status).toBe(200);
    expect(r.body.approved).toEqual([editId]);
    expect(statusOf(editId)).toBe('approved');
  });
});

// ── Research (spec §9) ───────────────────────────────────────────────────────────────────────

describe('research: a unit approval records what the same approvals one by one record (spec §9)', () => {
  it('emits one edit-approve per approved edit, with its own hash and via "unit"', async () => {
    const items = [approvable(EDITOR_A), approvable(EDITOR_B), approvable(EDITOR_A)];
    const mark = eventMark();
    const r = await approveUnit(OTHER_HE, { items: items.map((e) => e.item) });
    expect(r.status).toBe(200);
    const ev = eventsSince(mark);
    expect(ev.map(pick)).toEqual(
      items.map((e) => ({
        event_type: 'edit-approve',
        book: CHEM,
        chapter: 1,
        module_id: M,
        segment_id: e.segId,
        detail: { reviewedEditSha256: sha256Text(e.text), mismatch: false, via: 'unit' },
      }))
    );
    expect(ev.map((e) => Number(e.editing_id))).toEqual(items.map((e) => e.editId));
    // The before-image (stored as [{ table, row }]) is the row as it was in the transaction: pending.
    expect(ev.map((e) => [e.before[0].table, e.before[0].row.status])).toEqual(
      items.map(() => ['segment_edits', 'pending'])
    );
  });

  it('a unit approval and a single approval of twin edits record the same event, apart from via', async () => {
    // Twins: same author, same text, adjacent segments of one unit.
    const text = 'Tvíburatexti';
    const viaRow = approvable(EDITOR_A, text);
    const viaUnit = approvable(EDITOR_A, text);
    const m1 = eventMark();
    const one = await approveOne(OTHER_HE, viaRow.editId, { reviewedEditSha256: sha256Text(text) });
    expect(one.status).toBe(200);
    const single = eventsSince(m1);
    const m2 = eventMark();
    const unit = await approveUnit(OTHER_HE, { items: [viaUnit.item] });
    expect(unit.status).toBe(200);
    const batch = eventsSince(m2);
    expect([single.length, batch.length]).toEqual([1, 1]);

    // What legitimately differs between twins: ids, times, the segment, and the route (via).
    const normalise = (e) => {
      const rest = { ...e };
      for (const k of ['id', 'key_seq', 'server_time_ms', 'editing_id', 'segment_id']) {
        delete rest[k];
      }
      for (const k of ['content_json', 'before_json', 'detail_json']) delete rest[k];
      expect(e.before).toHaveLength(1); // stored as [{ table, row }]
      const row = { ...e.before[0].row };
      for (const k of ['id', 'segment_id']) delete row[k];
      const { via, ...detail } = e.detail;
      return {
        ...rest,
        chapter: Number(e.chapter),
        before: [{ ...e.before[0], row }],
        detail,
        via,
        flag_snapshot_json: e.flag_snapshot_json,
      };
    };
    const a = normalise(single[0]);
    const b = normalise(batch[0]);
    expect([a.via, b.via]).toEqual(['row', 'unit']);
    delete a.via;
    delete b.via;
    expect(b).toEqual(a);
  });

  it('emits write-refused for SELF_APPROVAL, REVIEW_TEXT_CHANGED and SUPERSEDED_BY_NEWER, never for NOT_PENDING', async () => {
    const own = approvable('99999.0');
    const stale = approvable(EDITOR_A);
    const echoed = sha256Text('Það sem var sýnt');
    stale.item.reviewedEditSha256 = echoed;
    const noHash = approvable(EDITOR_A);
    noHash.item.reviewedEditSha256 = null;
    const superseded = approvable(EDITOR_A);
    plant({
      x: superseded.segId.split(':').at(-1),
      text: 'Nýrri samþykkt',
      editor: EDITOR_B,
      status: 'approved',
      reviewer: OTHER_HE.id,
    });
    const decided = plant({
      x: fresh(),
      text: 'Hafnað',
      editor: EDITOR_A,
      status: 'rejected',
      reviewer: OTHER_HE.id,
    });
    const gone = approvable(EDITOR_A);
    db.prepare('DELETE FROM segment_edits WHERE id = ?').run(gone.editId);

    const mark = eventMark();
    const r = await approveUnit(AUTHOR, {
      items: [
        own.item,
        stale.item,
        noHash.item,
        superseded.item,
        { editId: decided, reviewedEditSha256: sha256Text('Hafnað') },
        gone.item,
      ],
    });
    expect(r.status).toBe(200);
    expect(r.body.approved).toEqual([]);
    expect(eventsSince(mark).map(pick)).toEqual([
      refusalEvent('SELF_APPROVAL', own.item.reviewedEditSha256, sha256Text(own.text), own.segId),
      refusalEvent('REVIEW_TEXT_CHANGED', echoed, sha256Text(stale.text), stale.segId),
      refusalEvent('REVIEW_TEXT_CHANGED', null, sha256Text(noHash.text), noHash.segId),
      refusalEvent(
        'SUPERSEDED_BY_NEWER',
        superseded.item.reviewedEditSha256,
        sha256Text(superseded.text),
        superseded.segId
      ),
    ]);
  });
});

// ── The other after-commit steps (spec §8) ───────────────────────────────────────────────────

describe('the activity feed and the notifications (spec §8)', () => {
  it('writes one segment_edit_approved activity row per approved edit', async () => {
    const a = approvable(EDITOR_A);
    const stale = approvable(EDITOR_A);
    stale.item.reviewedEditSha256 = null;
    const b = approvable(EDITOR_B);
    const mark = maxId('activity_log');
    const r = await approveUnit(OTHER_HE, { items: [a.item, stale.item, b.item] });
    expect(r.status).toBe(200);
    const rows = activitySince(mark);
    expect(
      rows.map((row) => [row.user_id, row.username, row.book, row.section, row.description])
    ).toEqual(
      [a, b].map((e) => [
        OTHER_HE.id,
        OTHER_HE.username,
        CHEM,
        M,
        `${OTHER_HE.username} samþykkti breytingu á ${M}:${e.segId}`,
      ])
    );
    // The same row a single approval writes (the feed and the status page read them alike).
    const c = approvable(EDITOR_A);
    const mark2 = maxId('activity_log');
    await approveOne(OTHER_HE, c.editId, c.item);
    const [single] = activitySince(mark2);
    const shape = (row) => [
      row.type,
      row.user_id,
      row.username,
      row.book,
      row.chapter,
      row.section,
    ];
    expect(shape(rows[0])).toEqual(shape(single));
  });

  it('sends one notification per author', async () => {
    const aEdits = [approvable(EDITOR_A), approvable(EDITOR_A), approvable(EDITOR_A)];
    const bEdits = [approvable(EDITOR_B), approvable(EDITOR_B)];
    const cStale = approvable(EDITOR_C); // left out: its author is not told of an approval
    cStale.item.reviewedEditSha256 = null;
    const mark = maxId('notifications');
    const r = await approveUnit(OTHER_HE, {
      items: [aEdits[0], bEdits[0], aEdits[1], cStale, bEdits[1], aEdits[2]].map((e) => e.item),
    });
    expect(r.status).toBe(200);
    expect(r.body.approved).toHaveLength(5);
    await settle();
    const sent = notificationsSince(mark);
    expect(sent.map((n) => [n.user_id, n.type])).toEqual([
      [EDITOR_A, 'edit_approved'],
      [EDITOR_B, 'edit_approved'],
    ]);
    expect(sent.map((n) => n.metadata)).toEqual([
      { decision: 'approved', via: 'unit', count: 3, editIds: aEdits.map((e) => e.editId) },
      { decision: 'approved', via: 'unit', count: 2, editIds: bEdits.map((e) => e.editId) },
    ]);
    for (const n of sent) {
      expect(n.link).toBe(`/segment-editor?book=${CHEM}&chapter=1&module=${M}`);
      expect(n.message).toContain(OTHER_HE.username);
    }
  });

  it("honours an author's preference that turns approval notifications off", async () => {
    notifications.setPreferences(EDITOR_C, { reviews: { inApp: false, email: false } });
    try {
      const c = approvable(EDITOR_C);
      const a = approvable(EDITOR_A);
      const mark = maxId('notifications');
      const r = await approveUnit(OTHER_HE, { items: [c.item, a.item] });
      expect(r.body.approved).toEqual([c.editId, a.editId]);
      await settle();
      // Control: the other author is told, so the null for EDITOR_C is the preference.
      expect(notificationsSince(mark).map((n) => n.user_id)).toEqual([EDITOR_A]);
    } finally {
      notifications.setPreferences(EDITOR_C, { reviews: { inApp: true, email: true } });
    }
  });
});

describe('notifyEditsApproved (spec §8)', () => {
  const edit = (id, editorId) => ({
    id,
    editor_id: editorId,
    book: CHEM,
    chapter: 1,
    module_id: M,
    segment_id: sid(M, `n${id}`),
  });

  it('one notification per author ("99999.0" and 99999 are one author), none for the reviewer', () => {
    const built = notifications.buildEditsApprovedNotifications(
      [edit(1, '99999.0'), edit(2, 'p-x'), edit(3, '99999'), edit(4, OTHER_HE.id)],
      OTHER_HE.id,
      OTHER_HE.username
    );
    expect(built.map((n) => [n.userId, n.metadata.editIds])).toEqual([
      ['99999.0', [1, 3]],
      ['p-x', [2]],
    ]);
  });

  it('the title agrees in number with the message: 1, 21 and 31 singular; 2, 11 and 12 plural (§C262)', () => {
    const titleFor = (n) => {
      const own = Array.from({ length: n }, (_, i) => edit(1000 + i, 'p-count'));
      const [built] = notifications.buildEditsApprovedNotifications(
        own,
        OTHER_HE.id,
        OTHER_HE.username
      );
      return [built.title, built.message.includes('breytingu þína')];
    };
    for (const n of [1, 21, 31]) expect(titleFor(n)).toEqual(['Breyting samþykkt', true]);
    for (const n of [2, 11, 12]) expect(titleFor(n)).toEqual(['Breytingar samþykktar', false]);
  });

  it("a failed author's journal line carries no identifier of that author (final review, minor 8)", async () => {
    const FAILS = 'p-notify-fails';
    // A real trigger, not TEMP: the notifications service writes on its own connection.
    db.exec(`CREATE TRIGGER fail_one_notification BEFORE INSERT ON notifications
             WHEN NEW.user_id = '${FAILS}'
             BEGIN SELECT RAISE(ABORT, 'forced notification failure'); END`);
    const spy = vi.spyOn(logger, 'error');
    let result;
    let lines;
    try {
      result = await notifications.notifyEditsApproved(
        [edit(901, FAILS), edit(902, 'p-notify-ok')],
        OTHER_HE.id,
        OTHER_HE.username
      );
    } finally {
      lines = spy.mock.calls.filter(([, msg]) => /notification failed/i.test(String(msg)));
      spy.mockRestore();
      db.exec('DROP TRIGGER fail_one_notification');
    }
    // Control: the failure happened, once, and the other author was still notified.
    expect(result).toEqual({ authors: 2, failed: 1 });
    expect(lines).toHaveLength(1);
    const asLogged = JSON.stringify(lines[0], (k, v) =>
      v instanceof Error ? { name: v.name, code: v.code, message: v.message } : v
    );
    expect(asLogged).not.toContain(FAILS);
    expect(asLogged).not.toContain('901');
  });

  it('never rejects, even on input it cannot read', async () => {
    await expect(notifications.notifyEditsApproved(null, 'p-r', 'r')).resolves.toBeDefined();
    await expect(
      notifications.notifyEditsApproved(
        [
          {
            get editor_id() {
              throw new Error('x');
            },
          },
        ],
        'p-r',
        'r'
      )
    ).resolves.toBeDefined();
  });
});

// ── The boundary (spec §8) ───────────────────────────────────────────────────────────────────

describe('the request is validated at the boundary (spec §8)', () => {
  const MALFORMED = [
    ['0 items', () => ({ items: [] })],
    [
      '2001 items',
      (item) => ({
        items: [
          item,
          ...Array.from({ length: 2000 }, (_, i) => ({
            editId: 900000 + i,
            reviewedEditSha256: null,
          })),
        ],
      }),
    ],
    ['a non-integer id', (item) => ({ items: [item, { editId: 1.5, reviewedEditSha256: null }] })],
    ['an id sent as a string', (item) => ({ items: [{ ...item, editId: String(item.editId) }] })],
    ['a duplicate id', (item) => ({ items: [item, { ...item }] })],
    [
      'a hash that is not a string or null',
      (item) => ({ items: [{ ...item, reviewedEditSha256: 5 }] }),
    ],
    ['an item with no hash', (item) => ({ items: [{ editId: item.editId }] })],
    ['no items array', () => ({ items: 'all' })],
    ['a top-level note (the unit approval takes none)', (item) => ({ items: [item], note: 'x' })],
  ];

  it.each(MALFORMED)('400 and nothing written for %s', async (_, bodyOf) => {
    const e = approvable(EDITOR_A);
    const mark = marks();
    const r = await approveUnit(OTHER_HE, bodyOf(e.item));
    expect([r.status, r.body.code]).toEqual([400, 'INVALID_ITEMS']);
    expect(typeof r.body.error).toBe('string');
    expect(statusOf(e.editId)).toBe('pending');
    await expectNothingRecorded(mark);
  });

  // The refusal names both top-level keys the body may carry: items, and the tick session id (B1 spec §7.7).
  it('an extra top-level key is refused with a message naming items and sessionId', async () => {
    const e = approvable(EDITOR_A);
    const r = await approveUnit(OTHER_HE, { items: [e.item], note: 'x' });
    expect([r.status, r.body.error]).toEqual([
      400,
      'Beiðnin má aðeins innihalda lista af breytingum (items) og auðkenni lotu (sessionId).',
    ]);
  });

  // B1 spec §7.7: the unit approval's body carries the tick session id while a session captures. headFor reads it;
  // no act is ever refused over it, so a malformed one is no refusal either (researchLog keeps only the actor's own).
  it.each([
    ['a tick session id', '0123456789abcdef0123456789abcdef'],
    ['a malformed session id', 'not-a-session'],
    ['a session id that is not a string', 42],
  ])(
    '200 and the edit approved for a body that also carries %s (B1 spec §7.7)',
    async (_, sessionId) => {
      const e = approvable(EDITOR_A);
      const r = await approveUnit(OTHER_HE, { items: [e.item], sessionId });
      expect(r.status).toBe(200);
      expect(r.body.approved).toEqual([e.editId]);
      expect(statusOf(e.editId)).toBe('approved');
    }
  );

  it('control: 2000 items is within the limit', async () => {
    const e = approvable(EDITOR_A);
    const items = [
      e.item,
      ...Array.from({ length: 1999 }, (_, i) => ({ editId: 800000 + i, reviewedEditSha256: null })),
    ];
    const r = await approveUnit(OTHER_HE, { items });
    expect(r.status).toBe(200);
    expect(r.body.approved).toEqual([e.editId]);
    expect(r.body.leftOut).toHaveLength(1999); // ids that do not exist: NOT_PENDING
  });
});

describe('every edit must belong to this unit (spec §8)', () => {
  const FOREIGN = [
    ['another book', { book: BIO, chapter: 1, moduleId: M }],
    ['another chapter, same module id', { book: CHEM, chapter: 2, moduleId: M }],
    ['another module', { book: CHEM, chapter: 1, moduleId: M_OTHER }],
    [
      'another module, already decided',
      { book: CHEM, chapter: 1, moduleId: M_OTHER, status: 'approved' },
    ],
  ];

  it.each(FOREIGN)(
    '400 EDIT_OUTSIDE_UNIT and nothing written for an edit of %s',
    async (_, where) => {
      const ok = approvable(EDITOR_A);
      const foreign = plant({
        book: where.book,
        chapter: where.chapter,
        moduleId: where.moduleId,
        x: `f${minute}`,
        text: 'Annars staðar',
        editor: EDITOR_A,
        status: where.status || 'pending',
        reviewer: where.status ? OTHER_HE.id : null,
      });
      const before = rowOf(foreign);
      const mark = marks();
      // The foreign edit is LAST, after an approvable one: nothing is written at all.
      const r = await approveUnit(OTHER_HE, {
        items: [ok.item, { editId: foreign, reviewedEditSha256: sha256Text('Annars staðar') }],
      });
      expect([r.status, r.body.code]).toEqual([400, 'EDIT_OUTSIDE_UNIT']);
      expect(typeof r.body.error).toBe('string');
      expect(statusOf(ok.editId)).toBe('pending');
      expect(rowOf(foreign)).toEqual(before);
      await expectNothingRecorded(mark);
    }
  );

  it('accepts only edits of the URL chapter in chapter-metadata (Review Focus 3)', async () => {
    const segId = `${META}:title:t${minute}`;
    const ch1 = plant({
      chapter: 1,
      moduleId: META,
      segmentId: segId,
      text: 'Kafli 1',
      editor: EDITOR_A,
    });
    // Another author: one pending edit per (book, module, segment, author) is a unique index.
    const ch2 = plant({
      chapter: 2,
      moduleId: META,
      segmentId: segId,
      text: 'Kafli 2',
      editor: EDITOR_B,
    });
    const item1 = { editId: ch1, reviewedEditSha256: sha256Text('Kafli 1') };
    const item2 = { editId: ch2, reviewedEditSha256: sha256Text('Kafli 2') };
    const mark = marks();
    const both = await approveUnit(OTHER_HE, { items: [item1, item2] }, { moduleId: META });
    expect([both.status, both.body.code]).toEqual([400, 'EDIT_OUTSIDE_UNIT']);
    expect([statusOf(ch1), statusOf(ch2)]).toEqual(['pending', 'pending']);
    await expectNothingRecorded(mark);
    // Control: chapter 1's own edit alone is approved through chapter 1's URL.
    const own = await approveUnit(OTHER_HE, { items: [item1] }, { moduleId: META });
    expect(own.status).toBe(200);
    expect(own.body.approved).toEqual([ch1]);
    expect([statusOf(ch1), statusOf(ch2)]).toEqual(['approved', 'pending']);
  });
});

// ── Atomicity (spec §8; ruling P5) ───────────────────────────────────────────────────────────

describe('one transaction (spec §8)', () => {
  it('is atomic: a write that throws mid-way leaves every item pending', async () => {
    const edits = [approvable(EDITOR_A), approvable(EDITOR_B), approvable(EDITOR_A)];
    const third = edits[2].editId;
    // Ruling P5: the fault is a temporary trigger on the test database (a regular one, since a
    // TEMP trigger lives only on the connection that made it), keyed on the third approval.
    db.exec(`CREATE TRIGGER t5_fault BEFORE UPDATE OF status ON segment_edits
             WHEN NEW.status = 'approved' AND OLD.id = ${third}
             BEGIN SELECT RAISE(ABORT, 'injected fault'); END`);
    const mark = marks();
    let r;
    try {
      r = await approveUnit(OTHER_HE, { items: edits.map((e) => e.item) });
    } finally {
      db.exec('DROP TRIGGER IF EXISTS t5_fault');
    }
    expect(r.status).toBe(500);
    expect(edits.map((e) => statusOf(e.editId))).toEqual(['pending', 'pending', 'pending']);
    expect(edits.map((e) => rowOf(e.editId).reviewer_id)).toEqual([null, null, null]);
    await expectNothingRecorded(mark);

    // Control: with the fault gone, the same request approves all three.
    const ok = await approveUnit(OTHER_HE, { items: edits.map((e) => e.item) });
    expect(ok.status).toBe(200);
    expect(ok.body.approved).toEqual(edits.map((e) => e.editId));
  });
});

// ── Size (spec §8) ───────────────────────────────────────────────────────────────────────────

describe('the largest unit (spec §8)', () => {
  it('approves 1,485 items in one request', { timeout: 180_000 }, async () => {
    const insert = db.prepare(
      `INSERT INTO segment_edits (book, chapter, module_id, segment_id, original_content,
         edited_content, status, editor_id, editor_username, created_at)
       VALUES (?, 3, ?, ?, ?, ?, 'pending', ?, ?, ?)`
    );
    const items = db.transaction(() =>
      Array.from({ length: BIG_SEGMENTS }, (_, i) => {
        const segId = sid(BIG, `b${i + 1}`);
        const text = `Breytt ${segId}`;
        const id = Number(
          insert.run(CHEM, BIG, segId, `IS ${segId}`, text, EDITOR_A, `u-${EDITOR_A}`, nextTime())
            .lastInsertRowid
        );
        return { editId: id, reviewedEditSha256: sha256Text(text) };
      })
    )();

    // Time the service call (the transaction, which blocks other editors' saves) on its own.
    const realApproveEdits = segmentEditor.approveEdits;
    let serviceMs = null;
    segmentEditor.approveEdits = (...args) => {
      const t = performance.now();
      try {
        return realApproveEdits(...args);
      } finally {
        serviceMs = performance.now() - t;
      }
    };
    const mark = marks();
    const t0 = performance.now();
    let r;
    try {
      r = await approveUnit(OTHER_HE, { items }, { chapter: '3', moduleId: BIG });
    } finally {
      segmentEditor.approveEdits = realApproveEdits;
    }
    const requestMs = performance.now() - t0;
    console.log(
      `[G1.21 T5 timing] ${BIG_SEGMENTS} items: transaction ${serviceMs.toFixed(0)} ms, ` +
        `whole request ${requestMs.toFixed(0)} ms`
    );

    expect(r.status).toBe(200);
    expect(r.body.approved).toHaveLength(BIG_SEGMENTS);
    expect(r.body.leftOut).toEqual([]);
    const { n } = db
      .prepare(
        `SELECT COUNT(*) AS n FROM segment_edits WHERE module_id = ? AND status = 'approved'`
      )
      .get(BIG);
    expect(n).toBe(BIG_SEGMENTS);
    expect(r.body.unit.segmentIds).toHaveLength(BIG_SEGMENTS);
    await settle();
    const ev = eventsSince(mark.events);
    expect(ev.filter((e) => e.event_type === 'edit-approve')).toHaveLength(BIG_SEGMENTS);
    expect(activitySince(mark.activity)).toHaveLength(BIG_SEGMENTS);
    const sent = notificationsSince(mark.notes);
    expect(sent.map((x) => [x.user_id, x.metadata.count])).toEqual([[EDITOR_A, BIG_SEGMENTS]]);
  });
});

// ── Who may call it (spec §8) ────────────────────────────────────────────────────────────────

describe('who may call it (spec §8)', () => {
  it('carries the closed-book guard', async () => {
    const layer = router.stack.find(
      (l) => l.route && l.route.path === ROUTE && l.route.methods.post
    );
    expect(layer, 'the route exists').toBeTruthy();
    expect(layer.route.stack.map((s) => s.handle.editorScopeGuard).filter(Boolean)).toEqual([
      'param',
    ]);

    // A head editor of a closed book is refused by the guard, and nothing is written.
    const editId = plant({
      book: BIO,
      moduleId: M,
      x: `c${minute}`,
      text: 'Lokuð',
      editor: EDITOR_A,
    });
    const item = { editId, reviewedEditSha256: sha256Text('Lokuð') };
    const mark = marks();
    const r = await approveUnit(BIO_HE, { items: [item] }, { book: BIO });
    expect([r.status, r.body.error]).toEqual([403, 'BOOK_CLOSED']);
    expect(statusOf(editId)).toBe('pending');
    await expectNothingRecorded(mark);
    // Control: an admin passes the guard on the same book.
    const adm = await approveUnit(ADM, { items: [item] }, { book: BIO });
    expect(adm.status).toBe(200);
    expect(statusOf(editId)).toBe('approved');
  });

  it('refuses a caller who is not a head editor of the book', async () => {
    const e = approvable(EDITOR_A);
    for (const user of [ED, BIO_HE]) {
      const r = await approveUnit(user, { items: [e.item] });
      expect([r.status, r.body.error]).toEqual([403, 'Insufficient permissions']);
    }
    expect(statusOf(e.editId)).toBe('pending');
  });
});

// ── No serve from an action (spec §12) ───────────────────────────────────────────────────────

describe('an approval serves nothing: no served version, no opening, no module-opened (spec §12)', () => {
  const FRESH = 'm97964'; // a chapter-1 study unit that nothing serves before the control GET
  // The actor of both approvals and of the control GET: a head editor of chemistry who also holds
  // chapter 1 and consents, so a serve by them WOULD open the unit (openingPredicate) and be recorded.
  const ASG = Object.freeze({ id: 'p-asg-he', username: 'asg-he', role: 'head-editor' });

  beforeAll(() => {
    writeModule(root, {
      book: CHEM,
      chapterDir: 'ch01',
      moduleId: FRESH,
      en: ['a', 'b', 'c'].map((x) => [sid(FRESH, x), `EN ${x}`]),
      mt: ['a', 'b', 'c'].map((x) => [sid(FRESH, x), `IS ${x}`]),
    });
    const id = makeUser(ASG.id, 'head-editor');
    userService.assignBookAccess(id, CHEM, 'head-editor');
    consent(id);
    plantAssignment(db, { userId: id, book: CHEM, chapter: 1 });
  });

  it('a single approval and a unit approval add none of them; the first GET by the same editor adds all three', async () => {
    const one = plant({ moduleId: FRESH, x: 'a', text: 'Texti a', editor: EDITOR_A });
    const two = plant({ moduleId: FRESH, x: 'b', text: 'Texti b', editor: EDITOR_A });
    const counts = () => ({
      served: db
        .prepare('SELECT COUNT(*) AS n FROM served_text_versions WHERE book = ? AND module_id = ?')
        .get(CHEM, FRESH).n,
      openings: db
        .prepare('SELECT COUNT(*) AS n FROM module_openings WHERE book = ? AND module_id = ?')
        .get(CHEM, FRESH).n,
    });
    const openedEvents = (mark) =>
      eventsSince(mark).filter((e) => e.event_type === 'module-opened').length;
    const opened = vi.spyOn(researchEmission, 'emitModuleOpened');
    try {
      const before = counts();
      const mark = eventMark();
      const single = await approveOne(ASG, one, { reviewedEditSha256: sha256Text('Texti a') });
      const unit = await approveUnit(
        ASG,
        { items: [{ editId: two, reviewedEditSha256: sha256Text('Texti b') }] },
        { moduleId: FRESH }
      );
      const afterActions = {
        ...counts(),
        emitted: opened.mock.calls.length,
        moduleOpened: openedEvents(mark),
        // the actions themselves ran, built their rows and were recorded for this actor
        statuses: [single.status, unit.status, statusOf(one), statusOf(two)],
        units: ['unit' in wire(single.body), 'unit' in wire(unit.body)],
        approveEvents: eventsSince(mark).filter((e) => e.event_type === 'edit-approve').length,
      };
      // Control: the same editor's first GET of the same unit mints, opens and records the opening.
      const markGet = eventMark();
      const served = await invoke(get, {
        params: { book: CHEM, chapter: '1', moduleId: FRESH },
        chapterNum: 1,
        user: viewerOf(ASG),
      });
      const got = counts();
      const afterGet = {
        status: served.status,
        minted: got.served > 0,
        openings: got.openings,
        emitted: opened.mock.calls.length,
        moduleOpened: openedEvents(markGet),
      };
      expect({ before, afterActions, afterGet }).toEqual({
        before: { served: 0, openings: 0 },
        afterActions: {
          served: 0,
          openings: 0,
          emitted: 0,
          moduleOpened: 0,
          statuses: [200, 200, 'approved', 'approved'],
          units: [true, true],
          approveEvents: 2,
        },
        afterGet: {
          status: 200,
          minted: true,
          openings: 1,
          emitted: 1,
          moduleOpened: 1,
        },
      });
    } finally {
      opened.mockRestore();
    }
  });
});

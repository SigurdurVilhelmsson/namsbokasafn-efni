/**
 * G1.21 + s25 (spec §6, §7, §9): the single approve route refuses a self-authored edit in a
 * listed book and an approval of text other than what the reviewer saw; every review action
 * answers with the rows it touched, under `unit`.
 *
 * Drives the routes' WHOLE middleware chain (requireAuth, requireHeadEditorFor, the closed-book
 * guard) on a real migrated database (SESSIONS_DB_PATH in a temp dir, so the research file derives
 * into it too) over synthetic modules under a temp books root: nothing under books/ or
 * pipeline-output/ is read or written. Every edit row is planted by SQL, so its author can be
 * stored as "99999.0" (the TEXT column's form for user 99999) and no first-edit hook runs.
 *
 * Three middleware answers are 403 too (requireHeadEditorFor, BOOK_CLOSED, SELF_APPROVAL), so a
 * refusal is asserted by its `code`, never by its status alone.
 */
import { mkdtempSync, mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// Env BEFORE any server require: resolveDbPath(), the research path and the JWT config load at import.
const work = mkdtempSync(path.join(tmpdir(), 'approve-checked-'));
const dbPath = path.join(work, 'sessions.db');
process.env.SESSIONS_DB_PATH = dbPath;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'prufa-leyndarmal';

const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const researchDb = require('../services/researchDb');
const researchConsentText = require('../lib/researchConsentText');
const serverCommit = require('../lib/serverCommit');
const userService = require('../services/userService');
const auth = require('../services/auth');
const activityLog = require('../services/activityLog');
const { sha256Text } = require('../lib/servedText');
const { refusesSelfApproval } = require('../lib/reviewPolicy');
const { writeModule, handlerFor, invoke, invokeChain } = require('./helpers/servedFixture');
const { APPROVED, makeUser, consent } = require('./helpers/researchFixture.cjs');
const { eventMark, eventsSince } = require('./helpers/researchEventsFixture.cjs');

const CHEM = 'efnafraedi-2e'; // on SELF_APPROVAL_REFUSED_BOOKS
const BIO = 'liffraedi-2e'; // not on it
const M = 'm97951';
const MB = 'm97952';
const sid = (m, x) => `${m}:para:${x}`;
const LETTERS = 'abcdefghijklmnopqrst'.split('');

// The author: user 99999, a head editor of chemistry (made an admin for one case).
const AUTHOR = Object.freeze({ id: 99999, username: 'he-author', role: 'head-editor' });
// Another head editor of chemistry: the one who may approve the author's edits.
const OTHER_HE = Object.freeze({ id: 'p-hb', username: 'he-other', role: 'head-editor' });
// An admin, author of an edit in a book that is not on the list.
const ADM = Object.freeze({ id: 'p-adm', username: 'adm', role: 'admin' });
const EDITOR_A = 'p-a'; // an editor whose edits the head editors review

const MSG = {
  notPending: 'Edit is not pending',
  superseded: 'Nýrri samþykkt breyting er þegar til á þessum bút.',
};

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
  for (const [book, moduleId] of [
    [CHEM, M],
    [BIO, MB],
  ]) {
    writeModule(root, {
      book,
      chapterDir: 'ch01',
      moduleId,
      en: LETTERS.map((x) => [sid(moduleId, x), `EN ${x}`]),
      mt: LETTERS.map((x) => [sid(moduleId, x), `IS ${x}`]),
    });
  }
  const author = makeUser(String(AUTHOR.id), 'head-editor');
  userService.assignBookAccess(author, CHEM, 'head-editor');
  consent(author);
  const other = makeUser(OTHER_HE.id, 'head-editor');
  userService.assignBookAccess(other, CHEM, 'head-editor');
  consent(other);
  consent(makeUser(ADM.id, 'admin'));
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

let minute = 0;
/** Plant one segment_edits row by SQL; returns its id. Each row is a minute newer than the last. */
function plant({
  book = CHEM,
  moduleId = M,
  x,
  text,
  editor,
  status = 'pending',
  reviewer = null,
}) {
  minute += 1;
  const at = `2026-06-01 ${String(10 + Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00`;
  const info = db
    .prepare(
      `INSERT INTO segment_edits (book, chapter, module_id, segment_id, original_content,
         edited_content, status, editor_id, editor_username, reviewer_id, reviewer_username,
         created_at, reviewed_at)
       VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      book,
      moduleId,
      sid(moduleId, x),
      `IS ${x}`,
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
const setRole = (providerId, role) =>
  db.prepare('UPDATE users SET role = ? WHERE provider_id = ?').run(role, String(providerId));

const bearer = (user) => ({
  authorization: `Bearer ${auth.createToken({ ...user, name: user.username, avatar: '' })}`,
});
/** A review action through its whole middleware chain, as the editor page sends it. */
const review = (action, user, editId, body = {}) =>
  invokeChain(router, 'post', `/edit/:editId/${action}`, {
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

/** `unit` covers exactly `segId`, and equals that segment's slice of a fresh GET by the same user. */
async function expectUnitIsGetSlice(body, user, segId, book = CHEM, moduleId = M) {
  expect(body.unit, 'response carries unit').toBeTruthy();
  const unit = wire(body.unit);
  const pg = await page(user, book, moduleId);
  expect([unit.book, unit.chapter, unit.moduleId, unit.segmentIds]).toEqual([
    book,
    1,
    moduleId,
    [segId],
  ]);
  expect(unit.edits[segId]).toEqual(pg.edits[segId]);
  expect(unit.acceptances[segId]).toEqual(pg.acceptances[segId]);
  expect(unit.suggestions[segId]).toEqual(segOf(pg, segId).suggestions);
  for (const map of [unit.edits, unit.acceptances, unit.suggestions]) {
    expect(Object.keys(map).filter((k) => k !== segId)).toEqual([]);
  }
  expect([unit.stats, unit.otherPendingSegments]).toEqual([pg.stats, pg.otherPendingSegments]);
}

const approvalRefusalEvent = (code, echoed, current, segId) => ({
  event_type: 'write-refused',
  book: CHEM,
  chapter: 1,
  module_id: M,
  segment_id: segId,
  detail: { reason: code, echoedSha256: echoed, currentSha256: current, action: 'approve' },
});
const pick = (e) => ({
  event_type: e.event_type,
  book: e.book,
  chapter: Number(e.chapter), // the research file reads integers as BigInt
  module_id: e.module_id,
  segment_id: e.segment_id,
  detail: e.detail,
});

// ── Who may approve (spec §6) ────────────────────────────────────────────────────────────────

describe('self-approval is refused in a listed book (spec §6)', () => {
  it('a head editor approving their own edit ("99999.0" against 99999): 403 SELF_APPROVAL; another head editor may', async () => {
    const text = 'Höfundur a';
    const editId = plant({ x: 'a', text, editor: '99999.0' });
    const hash = sha256Text(text);
    const mark = eventMark();

    const r = await review('approve', AUTHOR, editId, { reviewedEditSha256: hash });
    expect([r.status, r.body.code]).toEqual([403, 'SELF_APPROVAL']);
    expect(typeof r.body.message).toBe('string');
    expect(r.body.error).toBe(r.body.message);
    expect(rowOf(editId).status).toBe('pending');
    expect(eventsSince(mark).map(pick)).toEqual([
      approvalRefusalEvent('SELF_APPROVAL', hash, hash, sid(M, 'a')),
    ]);
    await expectUnitIsGetSlice(r.body, AUTHOR, sid(M, 'a'));

    // Control: the other head editor approves the same edit.
    const ok = await review('approve', OTHER_HE, editId, { reviewedEditSha256: hash });
    expect(ok.status).toBe(200);
    expect(rowOf(editId).status).toBe('approved');
  });

  it('an admin approving their own edit is refused too: 403 SELF_APPROVAL; another head editor may', async () => {
    const text = 'Höfundur b';
    const editId = plant({ x: 'b', text, editor: '99999.0' });
    const hash = sha256Text(text);
    setRole(AUTHOR.id, 'admin');
    try {
      expect(viewerOf(AUTHOR).role).toBe('admin'); // the case is about an admin
      const r = await review('approve', AUTHOR, editId, { reviewedEditSha256: hash });
      expect([r.status, r.body.code]).toEqual([403, 'SELF_APPROVAL']);
      expect(rowOf(editId).status).toBe('pending');
    } finally {
      setRole(AUTHOR.id, 'head-editor');
    }
    const ok = await review('approve', OTHER_HE, editId, { reviewedEditSha256: hash });
    expect(ok.status).toBe(200);
    expect(rowOf(editId).status).toBe('approved');
  });

  it('in a book not on the list, approving your own edit stays permitted', async () => {
    expect(refusesSelfApproval(BIO)).toBe(false); // precondition: the book is not listed
    const text = 'Eigin breyting';
    const editId = plant({ book: BIO, moduleId: MB, x: 'a', text, editor: ADM.id });
    const r = await review('approve', ADM, editId, { reviewedEditSha256: sha256Text(text) });
    expect(r.status).toBe(200);
    expect(rowOf(editId).status).toBe('approved');
    await expectUnitIsGetSlice(r.body, ADM, sid(MB, 'a'), BIO, MB);
  });
});

// ── The text the reviewer saw (spec §7) ──────────────────────────────────────────────────────

describe('an approval is of the text the reviewer saw (spec §7)', () => {
  it('a stale hash: 409 REVIEW_TEXT_CHANGED, one write-refused, and unit shows the new text', async () => {
    const editId = plant({ x: 'c', text: 'Nýr texti c', editor: EDITOR_A });
    const stale = sha256Text('Gamall texti c');
    const mark = eventMark();
    const r = await review('approve', OTHER_HE, editId, { reviewedEditSha256: stale });
    expect([r.status, r.body.code]).toEqual([409, 'REVIEW_TEXT_CHANGED']);
    expect(r.body.error).toBe(r.body.message);
    expect(rowOf(editId).status).toBe('pending');
    expect(eventsSince(mark).map(pick)).toEqual([
      approvalRefusalEvent('REVIEW_TEXT_CHANGED', stale, sha256Text('Nýr texti c'), sid(M, 'c')),
    ]);
    expect(r.body.unit.edits[sid(M, 'c')][0].edited_content).toBe('Nýr texti c');
    await expectUnitIsGetSlice(r.body, OTHER_HE, sid(M, 'c'));
  });

  it('a missing hash: 409 REVIEW_TEXT_CHANGED and one write-refused with no echo', async () => {
    const editId = plant({ x: 'd', text: 'Texti d', editor: EDITOR_A });
    const mark = eventMark();
    const r = await review('approve', OTHER_HE, editId, { note: 'án hakkagildis' });
    expect([r.status, r.body.code]).toEqual([409, 'REVIEW_TEXT_CHANGED']);
    expect(rowOf(editId).status).toBe('pending');
    expect(eventsSince(mark).map(pick)).toEqual([
      approvalRefusalEvent('REVIEW_TEXT_CHANGED', null, sha256Text('Texti d'), sid(M, 'd')),
    ]);
  });

  it('control: the matching hash approves, and its edit-approve carries via "row"', async () => {
    const editId = plant({ x: 'e', text: 'Texti e', editor: EDITOR_A });
    const hash = sha256Text('Texti e');
    const mark = eventMark();
    const r = await review('approve', OTHER_HE, editId, { reviewedEditSha256: hash });
    expect(r.status).toBe(200);
    expect(rowOf(editId).status).toBe('approved');
    const ev = eventsSince(mark);
    expect(ev.map((e) => e.event_type)).toEqual(['edit-approve']);
    expect(ev[0].detail).toEqual({ reviewedEditSha256: hash, mismatch: false, via: 'row' });
  });
});

// ── Checking order (global constraints) ──────────────────────────────────────────────────────

describe('the codes are checked in order: NOT_PENDING, SELF_APPROVAL, REVIEW_TEXT_CHANGED, SUPERSEDED_BY_NEWER', () => {
  it('an own, stale, already-decided edit: 400 "Edit is not pending", nothing recorded, and unit', async () => {
    const editId = plant({ x: 'f', text: 'Texti f', editor: '99999.0', status: 'rejected' });
    const mark = eventMark();
    const r = await review('approve', AUTHOR, editId, {
      reviewedEditSha256: sha256Text('annað'),
    });
    expect(r.status).toBe(400);
    expect(eventsSince(mark)).toEqual([]);
    // Today's status and message, plus the row as it is now (final review, minor 1).
    expect(Object.keys(r.body).sort()).toEqual(['error', 'unit']);
    expect(r.body.error).toBe(MSG.notPending);
    await expectUnitIsGetSlice(r.body, AUTHOR, sid(M, 'f'));
  });

  it('an own, stale, pending edit: 403 SELF_APPROVAL (before the text check)', async () => {
    const editId = plant({ x: 'g', text: 'Texti g', editor: '99999.0' });
    const r = await review('approve', AUTHOR, editId, { reviewedEditSha256: sha256Text('annað') });
    expect([r.status, r.body.code]).toEqual([403, 'SELF_APPROVAL']);
  });

  it("a superseded edit: 409 with today's message and unit, and one write-refused (controller ruling P9)", async () => {
    const editId = plant({ x: 'h', text: 'Eldri h', editor: EDITOR_A });
    plant({ x: 'h', text: 'Nýrri h', editor: 'p-c', status: 'approved', reviewer: OTHER_HE.id });
    const hash = sha256Text('Eldri h');
    const mark = eventMark();
    const r = await review('approve', OTHER_HE, editId, { reviewedEditSha256: hash });
    expect(r.status).toBe(409);
    expect(Object.keys(r.body).sort()).toEqual(['error', 'unit']); // today's body, plus unit
    expect(r.body.error).toBe(MSG.superseded);
    expect(rowOf(editId).status).toBe('pending');
    expect(eventsSince(mark).map(pick)).toEqual([
      approvalRefusalEvent('SUPERSEDED_BY_NEWER', hash, hash, sid(M, 'h')),
    ]);
    await expectUnitIsGetSlice(r.body, OTHER_HE, sid(M, 'h'));

    // Control: a NOT_PENDING approval (someone decided it already) is not a refusal and writes none.
    const decided = plant({ x: 'q', text: 'Texti q', editor: EDITOR_A, status: 'rejected' });
    const mark2 = eventMark();
    const np = await review('approve', OTHER_HE, decided, {
      reviewedEditSha256: sha256Text('Texti q'),
    });
    expect(np.status).toBe(400);
    expect(eventsSince(mark2)).toEqual([]);
    expect(np.body.error).toBe(MSG.notPending);
  });

  // §C262 (deferred Task 3 minor): without these two, swapping the last two checks passed every test.
  it('a stale and superseded edit: 409 REVIEW_TEXT_CHANGED (the text check comes before the newer-approved one)', async () => {
    const editId = plant({ x: 'v', text: 'Eldri v', editor: EDITOR_A });
    plant({ x: 'v', text: 'Nýrri v', editor: 'p-c', status: 'approved', reviewer: OTHER_HE.id });
    const stale = sha256Text('annað v');
    const mark = eventMark();
    const r = await review('approve', OTHER_HE, editId, { reviewedEditSha256: stale });
    expect([r.status, r.body.code]).toEqual([409, 'REVIEW_TEXT_CHANGED']);
    expect(rowOf(editId).status).toBe('pending');
    expect(eventsSince(mark).map(pick)).toEqual([
      approvalRefusalEvent('REVIEW_TEXT_CHANGED', stale, sha256Text('Eldri v'), sid(M, 'v')),
    ]);
  });

  it('in a book not on the self-approval list, a stale hash on your own edit: 409 REVIEW_TEXT_CHANGED', async () => {
    expect(refusesSelfApproval(BIO)).toBe(false); // precondition: self-approval is permitted here
    const editId = plant({ book: BIO, moduleId: MB, x: 'b', text: 'Eigin b', editor: ADM.id });
    const r = await review('approve', ADM, editId, { reviewedEditSha256: sha256Text('annað b') });
    expect([r.status, r.body.code]).toEqual([409, 'REVIEW_TEXT_CHANGED']);
    expect(rowOf(editId).status).toBe('pending');
  });

  it('a ✓ on an edit someone already decided: 400 with its message and unit, so the row loses its ✓', async () => {
    const editId = plant({ x: 'r', text: 'Texti r', editor: EDITOR_A });
    const hash = sha256Text('Texti r');
    // Another head editor decides it first, while this reviewer's row still shows the ✓.
    db.prepare(
      "UPDATE segment_edits SET status = 'approved', reviewer_id = 'p-x' WHERE id = ?"
    ).run(editId);
    const mark = eventMark();
    const r = await review('approve', OTHER_HE, editId, { reviewedEditSha256: hash });
    expect(r.status).toBe(400);
    expect(eventsSince(mark)).toEqual([]);
    expect(Object.keys(r.body).sort()).toEqual(['error', 'unit']);
    expect(r.body.error).toBe(MSG.notPending);
    expect(r.body.unit.edits[sid(M, 'r')][0]).toMatchObject({
      id: editId,
      status: 'approved',
      approvable: false,
    });
    await expectUnitIsGetSlice(r.body, OTHER_HE, sid(M, 'r'));
  });

  it('control: an edit that is gone answers 400 "Edit not found" with no unit (nothing to draw)', async () => {
    const editId = plant({ x: 's', text: 'Texti s', editor: EDITOR_A });
    db.prepare('DELETE FROM segment_edits WHERE id = ?').run(editId);
    // The handler itself: through the chain, requireHeadEditorFor answers a missing edit 404 first.
    const approve = handlerFor(router, 'post', '/edit/:editId/approve');
    const r = await invoke(approve, {
      params: { editId: String(editId) },
      user: viewerOf(OTHER_HE),
      body: { reviewedEditSha256: sha256Text('Texti s') },
    });
    expect(r.status).toBe(400);
    expect(wire(r.body)).toEqual({ error: 'Edit not found' });
  });
});

// ── Every review action answers with its rows (spec §5) ──────────────────────────────────────

describe('every review action answers with the rows it touched, under unit (spec §5)', () => {
  const CASES = [
    ['approve', 'k', 'pending', (text) => ({ reviewedEditSha256: sha256Text(text) }), 'approved'],
    ['reject', 'l', 'pending', () => ({ note: 'nei' }), 'rejected'],
    ['discuss', 'm', 'pending', () => ({ note: 'ræðum' }), 'discuss'],
    ['unapprove', 'n', 'approved', () => ({}), 'pending'],
    ['return-to-pending', 'o', 'rejected', () => ({}), 'pending'],
  ];

  it.each(CASES)('%s', async (action, x, from, bodyOf, to) => {
    const text = `Texti ${x}`;
    const editId = plant({
      x,
      text,
      editor: EDITOR_A,
      status: from,
      reviewer: from === 'pending' ? null : OTHER_HE.id,
    });
    const r = await review(action, OTHER_HE, editId, bodyOf(text));
    expect(r.status).toBe(200);
    expect(rowOf(editId).status).toBe(to);
    await expectUnitIsGetSlice(r.body, OTHER_HE, sid(M, x));
  });
});

describe('a unit that cannot be built never turns a committed act into an error', () => {
  it('an approval in a unit with no files on disk answers 200 without unit, and the approval stands', async () => {
    const GONE = 'm97959'; // no module files are written for it
    const editId = plant({ moduleId: GONE, x: 'a', text: 'Texti án skráa', editor: EDITOR_A });
    const mark = eventMark();
    const r = await review('approve', OTHER_HE, editId, {
      reviewedEditSha256: sha256Text('Texti án skráa'),
    });
    expect(r.status).toBe(200);
    expect(r.body.success).toBe(true);
    expect('unit' in wire(r.body)).toBe(false); // as sent: JSON drops an undefined key
    expect(rowOf(editId).status).toBe('approved');
    expect(eventsSince(mark).map((e) => e.event_type)).toEqual(['edit-approve']);
    // Control: the same act on a unit with its files carries unit (every case above).
    const ok = plant({ x: 'p', text: 'Texti p', editor: EDITOR_A });
    const c = await review('approve', OTHER_HE, ok, { reviewedEditSha256: sha256Text('Texti p') });
    expect([c.status, 'unit' in wire(c.body)]).toEqual([200, true]);
  });

  it('a step after the commit that throws still answers 200 with the committed edit, without unit', async () => {
    // Every step after the commit is never-throw today; this forces one to throw (final review, minor 7).
    const editId = plant({ x: 't', text: 'Texti t', editor: EDITOR_A });
    const fault = vi.spyOn(activityLog, 'log').mockImplementation(() => {
      throw new Error('forced after the commit');
    });
    let r;
    let fired;
    try {
      r = await review('approve', OTHER_HE, editId, { reviewedEditSha256: sha256Text('Texti t') });
    } finally {
      fired = fault.mock.calls.length; // read before mockRestore, which clears it
      fault.mockRestore();
    }
    expect(fired).toBeGreaterThan(0); // the fault fired
    expect(rowOf(editId).status).toBe('approved');
    expect(r.status).toBe(200);
    const body = wire(r.body);
    expect(body.success).toBe(true);
    expect(body.edit).toMatchObject({ id: editId, status: 'approved' });
    expect(['before' in body.edit, 'unit' in body]).toEqual([false, false]);
  });
});

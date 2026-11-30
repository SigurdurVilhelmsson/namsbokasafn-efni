/**
 * Research events carry the tick session id when the request body names a session of the actor's own editor key,
 * and NULL otherwise (B1 PR 2 Task 8; spec §7.7). An event is never refused over a session id.
 *
 * Drives the real save handler on a real migrated database in a temp dir (synthetic module, synthetic keys), and
 * reads each event row back by value. Sessions are planted by SQL under each editor's own key.
 */
import { mkdtempSync, mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const work = mkdtempSync(path.join(tmpdir(), 'research-event-session-'));
process.env.SESSIONS_DB_PATH = path.join(work, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'prufa-leyndarmal';

const { runAllMigrations } = require('../services/migrationRunner');
const researchDb = require('../services/researchDb');
const researchLog = require('../services/researchLog');
const researchConsentText = require('../lib/researchConsentText');
const serverCommit = require('../lib/serverCommit');
const { writeModule, handlerFor, invoke } = require('./helpers/servedFixture');
const {
  APPROVED,
  makeUser,
  consent,
  plantTicks,
  readResearch,
} = require('./helpers/researchFixture.cjs');
const { eventMark, eventsSince } = require('./helpers/researchEventsFixture.cjs');
const { plantAssignment } = require('./helpers/plantAssignment.cjs');
const Database = require('better-sqlite3');

const CHEM = 'efnafraedi-2e';
const M = 'm97201';
const SEGS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const id = (x) => `${M}:para:${x}`;
const userOf = (p) => Object.freeze({ id: p, username: p, role: 'editor', books: [] });
const ED1 = userOf('p-s1');
const ED2 = userOf('p-s2');

let root;
let realBooksDir;
let segmentParser;
let segmentEditor;
let get;
let edit;
let own; // ED1's own session id
let foreign; // ED2's session id

const keyOf = (interval) => {
  researchLog.ensureKey(interval); // the consent route mints the key; the fixture's consent does not
  const db = readResearch();
  try {
    return db
      .prepare('SELECT editor_key FROM editor_keys WHERE interval_id = ?')
      .get(BigInt(interval)).editor_key;
  } finally {
    db.close();
  }
};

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
    en: SEGS.map((x) => [id(x), `EN ${x}`]),
    mt: SEGS.map((x) => [id(x), `IS ${x}`]),
  });
  const int1 = consent(makeUser('p-s1'));
  const int2 = consent(makeUser('p-s2'));
  own = plantTicks(keyOf(int1), 'ev-own').sessionIds[0];
  foreign = plantTicks(keyOf(int2), 'ev-foreign').sessionIds[0];
  const router = require('../routes/segment-editor');
  get = handlerFor(router, 'get', '/:book/:chapter/:moduleId');
  edit = handlerFor(router, 'post', '/:book/:chapter/:moduleId/edit');
});

afterAll(() => {
  segmentParser._setTestBooksDir(realBooksDir);
  segmentEditor._setTestBooksDir(realBooksDir);
  researchConsentText._setTestApprovedTexts(null);
  serverCommit._setTestServerCommit(null);
  researchDb._reset();
  rmSync(work, { recursive: true, force: true });
});

const PARAMS = Object.freeze({ book: CHEM, chapter: '1', moduleId: M });
let n = 0;

/** A save as the page sends it; `extra` carries (or omits) the session id. Returns the response and its one event. */
async function saveWith(user, x, extra) {
  const page = (await invoke(get, { params: PARAMS, chapterNum: 1, user })).body;
  const seg = page.segments.find((s) => s.segmentId === id(x));
  const mark = eventMark();
  const r = await invoke(edit, {
    params: PARAMS,
    chapterNum: 1,
    user,
    body: {
      segmentId: id(x),
      editedContent: `IS ${x} breytt`,
      baseSha256: seg.baseSha256,
      clientActionId: `act-sess-${++n}`,
      ...extra,
    },
  });
  return { r, events: eventsSince(mark) };
}

describe('an event carries the actor own session id (spec §7.7)', () => {
  it('stores the session id when the actor holds that session', async () => {
    const { r, events } = await saveWith(ED1, 'a', { sessionId: own });
    expect(r.status).toBe(200);
    expect(events).toHaveLength(1);
    expect(events[0].session_id).toBe(own);
  });

  it("stores another key's session id as null, and still writes the event", async () => {
    const { r, events } = await saveWith(ED1, 'b', { sessionId: foreign });
    expect(r.status).toBe(200);
    expect(events).toHaveLength(1);
    expect(events[0].session_id).toBeNull();
  });

  it('the same session id is stored for its own actor (control for the foreign case)', async () => {
    const { events } = await saveWith(ED2, 'c', { sessionId: foreign });
    expect(events).toHaveLength(1);
    expect(events[0].session_id).toBe(foreign);
  });

  it.each([
    ['absent', 'd', undefined],
    ['upper case', 'e', (s) => s.toUpperCase()],
    ['too short', 'f', (s) => s.slice(0, 31)],
    ['too long', 'g', (s) => `${s}0`],
    ['a number', 'h', () => 12345],
    ['well-formed but unknown', 'i', () => 'f'.repeat(32)],
  ])('a %s session id is stored as null and the act is not refused', async (_n, x, make) => {
    const extra = make ? { sessionId: make(own) } : {};
    const { r, events } = await saveWith(ED1, x, extra);
    expect(r.status).toBe(200);
    expect(events).toHaveLength(1);
    expect(events[0].session_id).toBeNull();
  });
});

/**
 * B1 PR 2 Task 13: the page sends the session id with every act of §7.7, so every one of those routes must take it
 * and its event must carry it. The save is covered above; these are the MT acceptance, the three review actions, the
 * unit approval (whose body validation admitted `items` alone until Task 13) and the propagation. The reviewer acts
 * with a session of the reviewer's own key.
 */
describe("every act of §7.7 records the actor's own session (Task 13)", () => {
  const M2 = 'm97202'; // review and unit approval
  const SRC = 'm97203'; // propagation source
  const TGT = 'm97204'; // propagation target
  const ROWS = ['r1', 'r2', 'r3', 'r4'];
  const HE = Object.freeze({ id: 'p-sh', username: 'p-sh', role: 'admin', books: [] });
  const on = (moduleId) => ({ book: CHEM, chapter: '1', moduleId });
  let hOwn; // HE's own session id
  let h;

  beforeAll(() => {
    writeModule(root, {
      book: CHEM,
      chapterDir: 'ch01',
      moduleId: M2,
      en: ROWS.map((x) => [`${M2}:para:${x}`, `EN ${x}`]),
      mt: ROWS.map((x) => [`${M2}:para:${x}`, `IS ${x}`]),
    });
    writeModule(root, {
      book: CHEM,
      chapterDir: 'ch01',
      moduleId: SRC,
      en: [[`${SRC}:para:p`, 'Recurring in Task 13.']],
      mt: [[`${SRC}:para:p`, 'Endurtekið.']],
    });
    writeModule(root, {
      book: CHEM,
      chapterDir: 'ch01',
      moduleId: TGT,
      en: [[`${TGT}:para:q`, 'Recurring in Task 13.']],
      mt: [[`${TGT}:para:q`, 'IS q']],
    });
    hOwn = plantTicks(keyOf(consent(makeUser('p-sh'))), 'ev-he').sessionIds[0];
    // G1.13: chemistry is assignment-enforced; the propagation writes only into chapters its editor holds.
    const db = new Database(process.env.SESSIONS_DB_PATH);
    try {
      const user = db.prepare('SELECT id FROM users WHERE provider_id = ?').get('p-s1');
      plantAssignment(db, { userId: user.id, book: CHEM, chapter: 1 });
    } finally {
      db.close();
    }
    const router = require('../routes/segment-editor');
    h = {
      accept: handlerFor(router, 'post', '/:book/:chapter/:moduleId/accept'),
      approve: handlerFor(router, 'post', '/edit/:editId/approve'),
      reject: handlerFor(router, 'post', '/edit/:editId/reject'),
      discuss: handlerFor(router, 'post', '/edit/:editId/discuss'),
      unit: handlerFor(router, 'post', '/:book/:chapter/:moduleId/approve-edits'),
      propagate: handlerFor(router, 'post', '/:book/:chapter/:moduleId/propagate'),
    };
  });

  /** ED1 saves row x of `moduleId`; returns the edit id and the hash its row displays. */
  async function authorSaves(moduleId, segmentId, text) {
    const page = (await invoke(get, { params: on(moduleId), chapterNum: 1, user: ED1 })).body;
    const r = await invoke(edit, {
      params: on(moduleId),
      chapterNum: 1,
      user: ED1,
      body: {
        segmentId,
        editedContent: text,
        baseSha256: page.segments.find((s) => s.segmentId === segmentId).baseSha256,
        clientActionId: `act-t13-${++n}`,
      },
    });
    expect(r.status).toBe(200);
    const after = (await invoke(get, { params: on(moduleId), chapterNum: 1, user: ED1 })).body;
    return { editId: r.body.editId, sha: after.edits[segmentId][0].contentSha256 };
  }

  /** The events since `mark` of `type`, each with its session id. */
  const sessionsOf = (mark, type) =>
    eventsSince(mark)
      .filter((e) => e.event_type === type)
      .map((e) => e.session_id);

  it('the MT acceptance', async () => {
    const mark = eventMark();
    const r = await invoke(h.accept, {
      params: PARAMS,
      chapterNum: 1,
      user: ED1,
      body: { segmentId: id('j'), acceptedContent: 'IS j', sessionId: own },
    });
    expect(r.status).toBe(200);
    expect(sessionsOf(mark, 'mt-accept')).toEqual([own]);
  });

  it.each([
    ['approve', 'r1', 'edit-approve'],
    ['reject', 'r2', 'edit-reject'],
    ['discuss', 'r3', 'edit-discuss'],
  ])('the review action %s', async (action, x, type) => {
    const { editId, sha } = await authorSaves(M2, `${M2}:para:${x}`, `IS ${x} breytt`);
    const mark = eventMark();
    const r = await invoke(h[action], {
      params: { editId: String(editId) },
      user: HE,
      body: {
        note: action === 'approve' ? null : 'athugasemd',
        reviewedEditSha256: sha,
        sessionId: hOwn,
      },
    });
    expect(r.status).toBe(200);
    expect(sessionsOf(mark, type)).toEqual([hOwn]);
  });

  it('the unit approval', async () => {
    const { editId, sha } = await authorSaves(M2, `${M2}:para:r4`, 'IS r4 breytt');
    const mark = eventMark();
    const r = await invoke(h.unit, {
      params: on(M2),
      chapterNum: 1,
      user: HE,
      body: { items: [{ editId, reviewedEditSha256: sha }], sessionId: hOwn },
    });
    expect(r.status).toBe(200);
    expect(r.body.approved).toEqual([editId]);
    expect(sessionsOf(mark, 'edit-approve')).toEqual([hOwn]);
  });

  it('the propagation', async () => {
    await authorSaves(SRC, `${SRC}:para:p`, 'Fjölgað í Task 13');
    const mark = eventMark();
    const r = await invoke(h.propagate, {
      params: on(SRC),
      chapterNum: 1,
      user: ED1,
      body: { segmentId: `${SRC}:para:p`, editedContent: 'Fjölgað í Task 13', sessionId: own },
    });
    expect(r.status).toBe(200);
    expect(r.body.created.length).toBeGreaterThan(0); // control: something was written, so an event exists
    const ids = sessionsOf(mark, 'propagation');
    expect(ids.length).toBeGreaterThan(0);
    for (const s of ids) expect(s).toBe(own);
  });
});

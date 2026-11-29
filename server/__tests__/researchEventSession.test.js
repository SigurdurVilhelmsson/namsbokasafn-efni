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

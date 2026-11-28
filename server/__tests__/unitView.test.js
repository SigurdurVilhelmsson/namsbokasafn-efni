/**
 * G1.21 (spec §5, §6): the unit view builder, and the unit GET built from it.
 *
 * The golden test pins the GET's response on a fixture, before and after the refactor that moved
 * its row half into server/lib/unitView.js: the two must be equal apart from the per-edit
 * `approvable` flag the refactor adds. It snapshots the response twice, once as an object and once
 * as the JSON text the client receives: vitest's object snapshot sorts keys, so only the text can
 * see a change in key order or an `undefined` key that JSON drops.
 *
 * Drives the real handler on a real migrated database (SESSIONS_DB_PATH in a temp dir) over
 * synthetic modules under a temp books root. Every edit and acceptance row is planted by SQL with
 * explicit ids and times, so no first-edit hook writes an MT lock and nothing reaches books/. The
 * MT findings reader is pointed at the temp root too: by default it reads the real tree, and its
 * report's date is in the response.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import crypto from 'crypto';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// Env BEFORE any server require: resolveDbPath() and the JWT config load at import.
const work = mkdtempSync(path.join(tmpdir(), 'unit-view-'));
const dbPath = path.join(work, 'sessions.db');
process.env.SESSIONS_DB_PATH = dbPath;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'prufa-leyndarmal';

const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const mtFindings = require('../lib/mtFindings');
const L = require('../lib/suggestionLogs');
const servedLayer = require('../lib/servedLayer');
const { sha256Text } = require('../lib/servedText');
const userService = require('../services/userService');
const moduleOpenings = require('../services/moduleOpenings');
const researchEmission = require('../services/researchEmission');
const unitView = require('../lib/unitView');
const { writeModule, handlerFor, invoke } = require('./helpers/servedFixture');
const { plantAssignment } = require('./helpers/plantAssignment.cjs');

const ROUTE = '/:book/:chapter/:moduleId';

// The golden unit: a book that is not a study book, so the GET records no opening and offers no
// suggestions, and its own module, so nothing another test plants can reach it.
const GOLD_BOOK = 'liffraedi-2e';
const GOLD = 'm97801';
const gid = (x) => `${GOLD}:para:${x}`;
const EDITOR_A = Object.freeze({ id: 'p-ua', username: 'ua', role: 'editor', books: [] });

let root;
let realBooksDir;
let segmentParser;
let segmentEditor;
let db;
let get;

function plantGoldenRows() {
  const edit = db.prepare(
    `INSERT INTO segment_edits (id, book, chapter, module_id, segment_id, original_content,
       edited_content, category, editor_note, status, editor_id, editor_username, reviewer_id,
       reviewer_username, reviewer_note, created_at, reviewed_at)
     VALUES (@id, '${GOLD_BOOK}', 1, '${GOLD}', @seg, @orig, @text, @category, @note, @status,
       @editor, @editorName, @reviewer, @reviewerName, @reviewerNote, @at, @reviewedAt)`
  );
  const row = (over) => ({
    category: null,
    note: null,
    reviewer: null,
    reviewerName: null,
    reviewerNote: null,
    reviewedAt: null,
    ...over,
  });
  // a: a pending edit by editor A.
  edit.run(
    row({
      id: 9001,
      seg: gid('a'),
      orig: 'IS a',
      text: 'IS a, edited by A',
      category: 'accuracy',
      note: 'a note',
      status: 'pending',
      editor: 'p-ua',
      editorName: 'ua',
      at: '2026-06-01 10:00:00',
    })
  );
  // b: an approved edit.
  edit.run(
    row({
      id: 9002,
      seg: gid('b'),
      orig: 'IS b',
      text: 'IS b, approved',
      status: 'approved',
      editor: 'p-ub',
      editorName: 'ub',
      reviewer: 'p-he',
      reviewerName: 'he',
      reviewerNote: 'fine',
      at: '2026-06-01 10:05:00',
      reviewedAt: '2026-06-02 09:00:00',
    })
  );
  // c: a discussed edit, then a newer pending edit by another editor.
  edit.run(
    row({
      id: 9003,
      seg: gid('c'),
      orig: 'IS c',
      text: 'IS c, discussed',
      status: 'discuss',
      editor: 'p-ua',
      editorName: 'ua',
      reviewer: 'p-he',
      reviewerName: 'he',
      reviewerNote: 'why?',
      at: '2026-06-01 10:10:00',
      reviewedAt: '2026-06-02 09:05:00',
    })
  );
  edit.run(
    row({
      id: 9004,
      seg: gid('c'),
      orig: 'IS c',
      text: 'IS c, again',
      status: 'pending',
      editor: 'p-ub',
      editorName: 'ub',
      at: '2026-06-03 08:00:00',
    })
  );
  // dup: the duplicated id carries an edit too, so its slice is not empty.
  edit.run(
    row({
      id: 9005,
      seg: gid('dup'),
      orig: 'IS dup',
      text: 'IS dup, edited',
      status: 'pending',
      editor: 'p-ub',
      editorName: 'ub',
      at: '2026-06-01 11:00:00',
    })
  );
  // gone: edit rows of a segment the module no longer holds (the GET sends them today), two of
  // them in one second by two editors (one pending edit per editor and segment), so the id
  // breaks the tie.
  for (const [id, editor] of [
    [9006, 'p-ua'],
    [9007, 'p-ub'],
  ]) {
    edit.run(
      row({
        id,
        seg: gid('gone'),
        orig: 'IS gone',
        text: `IS gone ${id}`,
        status: 'pending',
        editor,
        editorName: editor.slice(2),
        at: '2026-06-01 12:00:00',
      })
    );
  }
  // d: an active acceptance.
  db.prepare(
    `INSERT INTO segment_acceptances (id, book, chapter, module_id, segment_id, accepted_content,
       accepted_by, accepted_by_username, accepted_at, status)
     VALUES (9101, ?, 1, ?, ?, 'IS d', 'p-ua', 'ua', '2026-06-01 13:00:00', 'active')`
  ).run(GOLD_BOOK, GOLD, gid('d'));
}

beforeAll(() => {
  runAllMigrations();
  segmentParser = require('../services/segmentParser');
  segmentEditor = require('../services/segmentEditorService');
  realBooksDir = segmentParser.BOOKS_DIR;
  root = path.join(work, 'books');
  mkdirSync(root, { recursive: true });
  segmentParser._setTestBooksDir(root);
  segmentEditor._setTestBooksDir(root);
  mtFindings._setTestBooksDir(root);
  writeModule(root, {
    book: GOLD_BOOK,
    chapterDir: 'ch01',
    moduleId: GOLD,
    en: [
      [gid('a'), 'EN a'],
      [gid('b'), 'EN b'],
      [gid('c'), 'EN c'],
      [gid('d'), 'EN d'],
      [gid('dup'), 'EN dup one'],
      [gid('dup'), 'EN dup two'],
      [gid('e'), 'EN e'],
    ],
    mt: [
      [gid('a'), 'IS a'],
      [gid('b'), 'IS b'],
      [gid('c'), 'IS c'],
      [gid('d'), 'IS d'],
      [gid('dup'), 'IS dup'],
      [gid('e'), 'IS e'],
    ],
  });
  db = new Database(dbPath);
  plantGoldenRows();
  get = handlerFor(require('../routes/segment-editor'), 'get', ROUTE);
});

afterAll(() => {
  segmentParser._setTestBooksDir(realBooksDir);
  segmentEditor._setTestBooksDir(realBooksDir);
  mtFindings._setTestBooksDir(null);
  db.close();
  rmSync(work, { recursive: true, force: true });
});

/** The GET's answer as the client receives it: the JSON text, parsed. */
async function serveWire(book, moduleId, user) {
  const r = await invoke(get, { params: { book, chapter: '1', moduleId }, chapterNum: 1, user });
  return { status: r.status, body: JSON.parse(JSON.stringify(r.body)) };
}

describe('the unit GET, pinned (spec §5: equal before and after, apart from approvable)', () => {
  it('golden: the unit GET response on a fixture, approvable stripped', async () => {
    const { status, body } = await serveWire(GOLD_BOOK, GOLD, EDITOR_A);
    expect(status).toBe(200);
    for (const rows of Object.values(body.edits)) {
      for (const e of rows) delete e.approvable;
    }
    expect(body).toMatchSnapshot();
    expect(JSON.stringify(body)).toMatchSnapshot();
  });
});

// ── The builder (spec §5, §6) ─────────────────────────────────────────────────────────────────
//
// A study-book unit with suggestions, so every part of the row data is non-empty. Chemistry, the
// only study book, is served from the Fable layer and so is never eligible for suggestions;
// G1.23's code stays live for a future non-Fable study book, so these tests give it the MT layer
// (as moduleRouteSuggestions.test.js does).

const STUDY = 'efnafraedi-2e';
const S1 = 'm97811'; // opened, edited, with a suggestion log
const S2 = 'm97812'; // never served, for the mint and opening probe
const S3 = 'm97813'; // never served, for the failed-read probe of the GET
const sid = (m, x) => `${m}:para:${x}`;
const SWITCH_AT = 1_700_000_001_000;
const AFTER_SWITCH = SWITCH_AT + 500;
const HE = Object.freeze({ id: 'p-he', username: 'he', role: 'head-editor', books: [STUDY] });
const ADMIN = Object.freeze({ id: 'p-adm', username: 'adm', role: 'admin', books: [] });
const ASSIGNED = Object.freeze({ id: 'p-asg', username: 'asg', role: 'editor', books: [] });

const RULINGS = {
  rulings: [
    { id: 'r-a', en: ['alpha'], is: 'alfa' },
    { id: 'r-b', en: ['beta'], is: 'beta-is' },
    { id: 'r-d', en: ['dup'], is: 'tvi' },
  ],
};
const STUDY_TEXT = {
  a: 'alpha beta gamma',
  b: 'IS b',
  c: 'IS c',
  d: 'IS d',
  dup: 'dup text',
  e: 'IS e',
};
// [segment, ruling, find, replace] in chain order. The duplicated id has a chain whose first hash
// matches its served text, so only the "a duplicated id gets no baseSha256" rule withholds it.
const OPS = [
  ['a', 'r-a', 'alpha', 'ALFA'],
  ['a', 'r-b', 'beta', 'BETA'],
  ['dup', 'r-d', 'dup', 'TVI'],
];
const opId = (m, seg, n) => `ch01/${m}/${seg}.op${n}`;

function plantStudyModule(moduleId) {
  writeModule(root, {
    book: STUDY,
    chapterDir: 'ch01',
    moduleId,
    en: [
      [sid(moduleId, 'a'), 'EN a'],
      [sid(moduleId, 'b'), 'EN b'],
      [sid(moduleId, 'c'), 'EN c'],
      [sid(moduleId, 'd'), 'EN d'],
      [sid(moduleId, 'dup'), 'EN dup one'],
      [sid(moduleId, 'dup'), 'EN dup two'],
      [sid(moduleId, 'e'), 'EN e'],
    ],
    mt: Object.entries(STUDY_TEXT).map(([s, t]) => [sid(moduleId, s), t]),
  });
  const dir = path.join(root, STUDY, '02-mt-revised', 'ch01');
  mkdirSync(dir, { recursive: true });
  const rulingBytes = JSON.stringify(RULINGS);
  writeFileSync(path.join(work, 'rulings.json'), rulingBytes);
  const texts = { ...STUDY_TEXT };
  const counts = {};
  const lines = OPS.map(([s, rulingId, find, replace]) => {
    counts[s] = (counts[s] || 0) + 1;
    const before = texts[s];
    const after = before.replace(find, replace);
    texts[s] = after;
    return JSON.stringify({
      module: moduleId,
      segmentId: sid(moduleId, s),
      occurrence: 0,
      key: sid(moduleId, s),
      opId: opId(moduleId, s, counts[s]),
      source: 'ai',
      rulingId,
      category: 'term',
      find,
      replace,
      before,
      after,
      beforeSha256: sha256Text(before),
      afterSha256: sha256Text(after),
      runId: 'run-1',
    });
  });
  writeFileSync(path.join(dir, `${moduleId}-changes.jsonl`), lines.join('\n') + '\n');
  writeFileSync(
    path.join(dir, `${moduleId}-revision.json`),
    JSON.stringify({
      schema: 'mt-revised/1',
      rulingSet: {
        path: 'rulings.json',
        sha256: crypto.createHash('sha256').update(rulingBytes).digest('hex'),
      },
    })
  );
}

/** S1's rows, planted after its opening so none is in the opening's in-flight snapshot. */
function plantStudyRows() {
  const edit = db.prepare(
    `INSERT INTO segment_edits (id, book, chapter, module_id, segment_id, original_content,
       edited_content, status, editor_id, editor_username, created_at, accepted_suggestions)
     VALUES (?, '${STUDY}', 1, '${S1}', ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  // a: a pending edit by editor A that took the first group (so it is tagged, and r-b is offered).
  edit.run(
    9201,
    sid(S1, 'a'),
    STUDY_TEXT.a,
    'ALFA beta gamma',
    'pending',
    'p-ua',
    'ua',
    '2026-06-05 10:00:00',
    JSON.stringify([{ opId: opId(S1, 'a', 1), occurrence: 0 }])
  );
  // b: approved. c: discussed, then a newer pending edit by the head editor (their own).
  edit.run(
    9202,
    sid(S1, 'b'),
    'IS b',
    'IS b ok',
    'approved',
    'p-ub',
    'ub',
    '2026-06-05 10:01:00',
    null
  );
  edit.run(
    9203,
    sid(S1, 'c'),
    'IS c',
    'IS c ?',
    'discuss',
    'p-ua',
    'ua',
    '2026-06-05 10:02:00',
    null
  );
  edit.run(
    9204,
    sid(S1, 'c'),
    'IS c',
    'IS c he',
    'pending',
    'p-he',
    'he',
    '2026-06-05 10:03:00',
    null
  );
  // dup: the duplicated id carries a pending edit.
  edit.run(
    9205,
    sid(S1, 'dup'),
    'dup text',
    'dup edited',
    'pending',
    'p-ub',
    'ub',
    '2026-06-05 10:04:00',
    null
  );
  db.prepare(
    `INSERT INTO segment_acceptances (id, book, chapter, module_id, segment_id, accepted_content,
       accepted_by, accepted_by_username, accepted_at, status)
     VALUES (9301, ?, 1, ?, ?, 'IS d', 'p-ua', 'ua', '2026-06-05 11:00:00', 'active')`
  ).run(STUDY, S1, sid(S1, 'd'));
}

const segOf = (page, id) => page.segments.find((s) => s.segmentId === id);
const wire = (x) => JSON.parse(JSON.stringify(x));
const build = (opts) => wire(unitView.buildUnitView(segmentEditor.getDb(), opts));

describe('buildUnitView (spec §5)', () => {
  beforeAll(async () => {
    L._setTestRoots({ booksRoot: root, repoRoot: work });
    const asg = userService.createUser({
      providerId: ASSIGNED.id,
      providerUsername: ASSIGNED.username,
      email: 'asg@skoli.example',
      role: 'editor',
    });
    plantAssignment(db, { userId: asg.id, book: STUDY, chapter: 1 });
    db.prepare(
      "INSERT INTO book_switch_events (book, switch_name, value, switched_at_ms) VALUES (?, 'suggestion-view', 1, ?)"
    ).run(STUDY, SWITCH_AT);
    plantStudyModule(S1);
    plantStudyModule(S2);
    // S1's opening: the assigned editor's first serve, after the switch-on.
    moduleOpenings._setTestClock(() => AFTER_SWITCH);
    const opened = await serveWire(STUDY, S1, ASSIGNED);
    moduleOpenings._setTestClock(null);
    expect(opened.status).toBe(200);
    plantStudyRows();
  });

  beforeEach(() => {
    vi.spyOn(servedLayer, 'servedLayerFor').mockReturnValue('mt-output');
  });
  afterEach(() => {
    moduleOpenings._setTestClock(null);
    vi.restoreAllMocks();
  });
  afterAll(() => {
    L._setTestRoots(null);
  });

  it('a touched segment equals its slice of the GET', async () => {
    const page = (await serveWire(STUDY, S1, HE)).body;
    // The slice is worth comparing: approvable both ways, an acceptance, offered and tagged groups.
    expect([
      page.edits[sid(S1, 'a')][0].approvable,
      page.edits[sid(S1, 'c')][0].approvable,
      Boolean(page.acceptances[sid(S1, 'd')]),
      segOf(page, sid(S1, 'a')).suggestions.groups.length,
      segOf(page, sid(S1, 'a')).suggestions.tagged.length,
    ]).toEqual([true, false, true, 1, 1]);

    const covered = ['a', 'c', 'd', 'e'].map((x) => sid(S1, x));
    const unit = build({
      book: STUDY,
      chapter: '1',
      moduleId: S1,
      segmentIds: covered,
      viewer: HE,
    });
    expect([unit.book, unit.chapter, unit.moduleId, unit.segmentIds]).toEqual([
      STUDY,
      1,
      S1,
      covered,
    ]);
    for (const id of covered) {
      expect(unit.edits[id]).toEqual(page.edits[id]);
      expect(unit.acceptances[id]).toEqual(page.acceptances[id]);
      expect(unit.suggestions[id]).toEqual(segOf(page, id).suggestions);
    }
    // Nothing outside the covered ids; the unit-wide aggregates as the GET has them.
    for (const map of [unit.edits, unit.acceptances, unit.suggestions]) {
      expect(Object.keys(map).filter((k) => !covered.includes(k))).toEqual([]);
    }
    expect([unit.stats, unit.otherPendingSegments]).toEqual([
      page.stats,
      page.otherPendingSegments,
    ]);
  });

  it('a duplicated segment id matches the GET', async () => {
    const dup = sid(S1, 'dup');
    const page = (await serveWire(STUDY, S1, HE)).body;
    const unit = build({ book: STUDY, chapter: 1, moduleId: S1, segmentIds: [dup], viewer: HE });
    expect({
      edits: unit.edits[dup],
      editCount: unit.edits[dup].length,
      suggestions: Object.hasOwn(unit.suggestions, dup),
      servedCopiesWithSuggestions: page.segments.filter(
        (s) => s.segmentId === dup && 'suggestions' in s
      ).length,
    }).toEqual({
      edits: page.edits[dup],
      editCount: 1,
      suggestions: false,
      servedCopiesWithSuggestions: 0,
    });
  });

  it('an id outside segmentIds is in none of the maps', () => {
    // a (edits, suggestions) and d (an acceptance) are not covered; b (an edit) is.
    const unit = build({
      book: STUDY,
      chapter: 1,
      moduleId: S1,
      segmentIds: [sid(S1, 'b')],
      viewer: HE,
    });
    expect([unit.edits, unit.acceptances, unit.suggestions].map((m) => Object.keys(m))).toEqual([
      [sid(S1, 'b')],
      [],
      [],
    ]);
  });

  it('mints nothing and records no opening', async () => {
    const counts = () => ({
      served: db
        .prepare('SELECT COUNT(*) AS n FROM served_text_versions WHERE book = ? AND module_id = ?')
        .get(STUDY, S2).n,
      openings: db
        .prepare('SELECT COUNT(*) AS n FROM module_openings WHERE book = ? AND module_id = ?')
        .get(STUDY, S2).n,
    });
    const opened = vi.spyOn(researchEmission, 'emitModuleOpened');
    moduleOpenings._setTestClock(() => AFTER_SWITCH);
    const before = counts();
    build({ book: STUDY, chapter: 1, moduleId: S2, segmentIds: null, viewer: ASSIGNED });
    build({ book: STUDY, chapter: 1, moduleId: S2, segmentIds: [sid(S2, 'a')], viewer: ASSIGNED });
    const afterBuild = { ...counts(), emitted: opened.mock.calls.length };
    // Control: the assigned editor's first GET of the same never-served unit mints and opens it.
    expect((await serveWire(STUDY, S2, ASSIGNED)).status).toBe(200);
    const afterGet = counts();
    expect({
      before,
      afterBuild,
      getMinted: afterGet.served > 0,
      getOpened: afterGet.openings,
      getEmitted: opened.mock.calls.length,
    }).toEqual({
      before: { served: 0, openings: 0 },
      afterBuild: { served: 0, openings: 0, emitted: 0 },
      getMinted: true,
      getOpened: 1,
      getEmitted: 1,
    });
  });

  it('a covered segment with no edits is absent from unit.edits', () => {
    const unit = build({
      book: STUDY,
      chapter: 1,
      moduleId: S1,
      segmentIds: [sid(S1, 'e'), sid(S1, 'a')],
      viewer: HE,
    });
    // Control: the covered segment that has edits is present.
    expect([
      Object.hasOwn(unit.edits, sid(S1, 'e')),
      Object.hasOwn(unit.edits, sid(S1, 'a')),
    ]).toEqual([false, true]);
  });

  it("the GET's row reads run before the opening: a failed one leaves no opening and no event", async () => {
    // Between openOnServe's commit and the response only never-throw steps may run, so a serve
    // that answers 500 never leaves an opening, its snapshot or a module-opened event behind.
    plantStudyModule(S3);
    const openings = () =>
      db
        .prepare('SELECT COUNT(*) AS n FROM module_openings WHERE book = ? AND module_id = ?')
        .get(STUDY, S3).n;
    const emitted = vi.spyOn(researchEmission, 'emitModuleOpened');
    moduleOpenings._setTestClock(() => AFTER_SWITCH);
    const fault = vi.spyOn(segmentEditor, 'getModuleStats').mockImplementation(() => {
      throw new Error('stats read failed');
    });
    const faulted = await serveWire(STUDY, S3, ASSIGNED);
    const afterFault = {
      status: faulted.status,
      openings: openings(),
      emitted: emitted.mock.calls.length,
    };
    // Control: the same first serve without the fault records the opening and the event.
    fault.mockRestore();
    const served = await serveWire(STUDY, S3, ASSIGNED);
    expect({
      afterFault,
      control: { status: served.status, openings: openings(), emitted: emitted.mock.calls.length },
    }).toEqual({
      afterFault: { status: 500, openings: 0, emitted: 0 },
      control: { status: 200, openings: 1, emitted: 1 },
    });
  });
});

describe('isApprovable (spec §6)', () => {
  const pending = (editorId) => ({ status: 'pending', editor_id: editorId });

  it("approvable: pending, another author's, head editor of an open book", () => {
    expect(unitView.isApprovable(pending('p-ua'), HE, STUDY)).toBe(true);
  });

  it('not approvable once the edit is not pending', () => {
    const statuses = ['approved', 'rejected', 'discuss', 'superseded'];
    expect(
      statuses.map((status) => unitView.isApprovable({ status, editor_id: 'p-ua' }, HE, STUDY))
    ).toEqual([false, false, false, false]);
  });

  it('not approvable by an editor, or by a head editor of another book', () => {
    const otherBookHe = { ...HE, books: [GOLD_BOOK] };
    expect([
      unitView.isApprovable(pending('p-ua'), EDITOR_A, STUDY),
      unitView.isApprovable(pending('p-ub'), otherBookHe, STUDY),
    ]).toEqual([false, false]);
  });

  it('not approvable by a head editor in a book closed to editors; an admin may', () => {
    const closedBookHe = { ...HE, books: [GOLD_BOOK] };
    expect([
      unitView.isApprovable(pending('p-ua'), closedBookHe, GOLD_BOOK),
      unitView.isApprovable(pending('p-ua'), ADMIN, GOLD_BOOK),
    ]).toEqual([false, true]);
  });

  it("approvable is false for the viewer's own edit in efnafraedi-2e and true in a non-listed book", () => {
    // An admin, because every non-listed book is closed to a head editor who is not one.
    expect([
      unitView.isApprovable(pending(ADMIN.id), ADMIN, STUDY),
      unitView.isApprovable(pending(ADMIN.id), ADMIN, GOLD_BOOK),
    ]).toEqual([false, true]);
  });

  it('the author compare is numeric: "99999.0" wrote it when the viewer is 99999', () => {
    const he = { ...HE, id: 99999 };
    expect([
      unitView.isApprovable(pending('99999.0'), he, STUDY),
      unitView.isApprovable(pending('99998.0'), he, STUDY),
    ]).toEqual([false, true]);
  });
});

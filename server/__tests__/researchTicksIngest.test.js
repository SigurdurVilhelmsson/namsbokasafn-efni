// server/__tests__/researchTicksIngest.test.js — spec §7.4, §7.5, §7.6 (B1 PR 2, Task 4; plan calls 1, 2 and 5)
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);

// Never let anything here open the real handle under pipeline-output/. JWT_SECRET: the fixture's
// flag snapshot loads auth.js, which throws at load without one.
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'research-ticks-ingest-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-research-ticks-ingest';

const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const { resolveResearchDbPath } = require('../lib/researchDbPath');
const researchDb = require('../services/researchDb');
const researchConsent = require('../services/researchConsent');
const researchConsentText = require('../lib/researchConsentText');
const userService = require('../services/userService');
const logger = require('../lib/logger');
const { B1_PARAMS } = require('../lib/b1Params');
const { APPROVED, makeUser, consent } = require('./helpers/researchFixture.cjs');
const researchTicks = require('../services/researchTicks');

const { researchPath } = resolveResearchDbPath();
const T = Date.UTC(2026, 10, 29, 12);
const NOW = T + 60_000;
const STUDY_BOOK = 'efnafraedi-2e';
const CAPTURE = { capture: true };
const NO_CAPTURE = { capture: false };
const MAX_SEQ = 2 ** 31 - 1;
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;
const LOG_METHODS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'child'];
const NO_CALLS = LOG_METHODS.map(() => 0);
let reader;

const count = (table) => Number(reader.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
const snapshot = () => ({
  ticks: count('research_ticks'),
  ends: count('research_session_ends'),
  sessions: count('research_sessions'),
  keys: count('editor_keys'),
});
const ticksOf = (sessionId) =>
  reader
    .prepare('SELECT * FROM research_ticks WHERE session_id = ? ORDER BY seq')
    .all(sessionId)
    .map((r) => ({ ...r }));
const seqsOf = (sessionId) => ticksOf(sessionId).map((r) => Number(r.seq));
const endRow = (id) =>
  reader.prepare('SELECT * FROM research_session_ends WHERE session_id = ?').get(id);
const keyOf = (intervalId) =>
  reader.prepare('SELECT editor_key FROM editor_keys WHERE interval_id = ?').get(intervalId)
    ?.editor_key;
const spyLogs = () => LOG_METHODS.map((m) => vi.spyOn(logger, m));
const callCounts = (spies) => spies.map((s) => s.mock.calls.length);

const openOn = (providerId, page = 'segment-editor') =>
  researchTicks.openSession({ providerId, page, book: STUDY_BOOK, prevSessions: [], nowMs: T })
    .sessionId;
/** A consenting member with a session open on `page` (the session mints the interval's key). */
function member(providerId, page = 'segment-editor') {
  const userId = makeUser(providerId);
  const intervalId = consent(userId);
  return { providerId, userId, intervalId, sessionId: openOn(providerId, page) };
}
/** A chapter assignment, planted directly (the assign gate is not under test here). */
const assign = (userId, chapter) =>
  researchConsent
    .getSessionsDb()
    .prepare('INSERT INTO user_chapter_assignments (user_id, book_slug, chapter) VALUES (?, ?, ?)')
    .run(userId, STUDY_BOOK, chapter);

/** A valid tick on chapter 1 (§7.4). */
const tick = (seq, over = {}) => ({
  seq,
  kind: 'tick',
  durMs: 5000,
  idleMs: 1200,
  acts: 3,
  awayMs: null,
  sameSegment: null,
  modal: null,
  chapter: 1,
  moduleId: 'm98001',
  segmentId: 'm98001:para:a',
  occurrence: 0,
  wallMs: T + seq * 5000,
  ...over,
});
/** A valid modal record (§7.4; plan call 5). */
const modalRecord = (seq, purpose, durMs, over = {}) =>
  tick(seq, { kind: 'modal', modal: purpose, durMs, idleMs: null, acts: null, ...over });

const ingest = (m, ticks, over = {}) =>
  researchTicks.ingestTicks({
    providerId: m.providerId,
    sessionId: m.sessionId,
    ticks,
    nowMs: NOW,
    ...over,
  });
const VALIDATE_EDITOR = { page: 'segment-editor', tickMs: B1_PARAMS.TICK_MS };

beforeAll(() => {
  runAllMigrations();
  researchDb.openAtBoot(); // no consent yet, so the file is created
  reader = new Database(researchPath, { readonly: true });
  reader.defaultSafeIntegers(true);
  researchConsentText._setTestApprovedTexts(APPROVED);
});

afterEach(() => {
  vi.restoreAllMocks();
  researchDb._setTestDb(null);
  researchConsentText._setTestApprovedTexts(APPROVED); // a refusal case below clears it
});

afterAll(() => {
  reader.close();
  researchDb._reset();
  researchConsentText._setTestApprovedTexts(null);
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe('validateRecord: one record, checked and made storable (§7.4; plan call 5)', () => {
  it('a valid tick becomes its row, with only numbers, strings and null in it', () => {
    expect(researchTicks.validateRecord(tick(1, { sameSegment: true }), VALIDATE_EDITOR)).toEqual({
      seq: 1,
      kind: 'tick',
      durMs: 5000,
      idleMs: 1200,
      acts: 3,
      awayMs: null,
      sameSegment: 1,
      modal: null,
      chapter: 1,
      moduleId: 'm98001',
      segmentId: 'm98001:para:a',
      occurrence: 0,
      wallMs: T + 5000,
    });
  });

  it('sameSegment false is stored as 0', () => {
    expect(
      researchTicks.validateRecord(tick(1, { sameSegment: false }), VALIDATE_EDITOR).sameSegment
    ).toBe(0);
  });

  it('a modal of eight hours keeps its whole length (plan call 5)', () => {
    const row = researchTicks.validateRecord(
      modalRecord(4, 'review-note', EIGHT_HOURS_MS),
      VALIDATE_EDITOR
    );
    expect([row.kind, row.modal, row.durMs, row.idleMs, row.acts]).toEqual([
      'modal',
      'review-note',
      EIGHT_HOURS_MS,
      null,
      null,
    ]);
  });

  it('an omitted optional field reads as null, and keys a record may not set are not kept', () => {
    const raw = {
      seq: 2,
      kind: 'tick',
      durMs: 10,
      wallMs: T,
      book: 'liffraedi-2e',
      mode: 'review',
      serverTimeMs: 1,
      editorKey: 'a'.repeat(32),
    };
    expect(researchTicks.validateRecord(raw, VALIDATE_EDITOR)).toEqual({
      seq: 2,
      kind: 'tick',
      durMs: 10,
      idleMs: null,
      acts: null,
      awayMs: null,
      sameSegment: null,
      modal: null,
      chapter: null,
      moduleId: null,
      segmentId: null,
      occurrence: null,
      wallMs: T,
    });
  });

  it('on the book glossary page the four context fields are null, whatever the record says', () => {
    const row = researchTicks.validateRecord(tick(1, { chapter: 'not checked here' }), {
      page: 'book-glossary',
      tickMs: B1_PARAMS.TICK_MS,
    });
    expect([row.chapter, row.moduleId, row.segmentId, row.occurrence]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  const ACCEPTED = [
    ['seq 1', tick(1)],
    ['seq 2^31-1', tick(MAX_SEQ)],
    ['durMs 0', tick(1, { durMs: 0 })],
    ['durMs tickMs', tick(1, { durMs: B1_PARAMS.TICK_MS })],
    ['a modal durMs of the largest safe integer', modalRecord(1, 'other', Number.MAX_SAFE_INTEGER)],
    ['chapter -1 (appendices)', tick(1, { chapter: -1 })],
    ['chapter 999', tick(1, { chapter: 999 })],
    ['occurrence 9999', tick(1, { occurrence: 9999 })],
    ['a moduleId of 64 characters', tick(1, { moduleId: 'm'.repeat(64) })],
    ['a segmentId of 200 characters', tick(1, { segmentId: 's'.repeat(200) })],
    ['a propagation modal', modalRecord(1, 'propagation', 900)],
    ['awayMs on a return', tick(1, { awayMs: 3_600_000, sameSegment: false })],
  ];
  it.each(ACCEPTED)('accepted: %s', (_label, raw) => {
    expect(researchTicks.validateRecord(raw, VALIDATE_EDITOR)).not.toBeNull();
  });

  const REJECTED = [
    ['seq 0', tick(0)],
    ['seq 2^31', tick(MAX_SEQ + 1)],
    ['seq 1.5', tick(1.5)],
    ['seq a string', tick('1')],
    ['seq missing', { ...tick(1), seq: undefined }],
    ['kind unknown', tick(1, { kind: 'idle' })],
    ['a tick durMs above tickMs', tick(1, { durMs: B1_PARAMS.TICK_MS + 1 })],
    ['durMs -1', tick(1, { durMs: -1 })],
    ['durMs fractional', tick(1, { durMs: 4999.5 })],
    ['a modal durMs beyond a safe integer', modalRecord(1, 'other', 2 ** 53)],
    ['idleMs -1', tick(1, { idleMs: -1 })],
    ['acts fractional', tick(1, { acts: 1.5 })],
    ['awayMs -1', tick(1, { awayMs: -1 })],
    ['sameSegment 1 (not a boolean)', tick(1, { sameSegment: 1 })],
    ['a modal purpose on a tick', tick(1, { modal: 'other' })],
    ['a modal with no purpose', modalRecord(1, null, 10)],
    ['a modal with an unknown purpose', modalRecord(1, 'save', 10)],
    ['idleMs on a modal', modalRecord(1, 'other', 10, { idleMs: 5 })],
    ['acts on a modal', modalRecord(1, 'other', 10, { acts: 1 })],
    ['chapter -2', tick(1, { chapter: -2 })],
    ['chapter 1000', tick(1, { chapter: 1000 })],
    ['chapter a string', tick(1, { chapter: '1' })],
    ['a moduleId with a space', tick(1, { moduleId: 'm 1' })],
    ['a moduleId of 65 characters', tick(1, { moduleId: 'm'.repeat(65) })],
    ['an empty segmentId', tick(1, { segmentId: '' })],
    ['a segmentId of 201 characters', tick(1, { segmentId: 's'.repeat(201) })],
    ['a numeric segmentId', tick(1, { segmentId: 5 })],
    ['occurrence -1', tick(1, { occurrence: -1 })],
    ['occurrence 10000', tick(1, { occurrence: 10000 })],
    ['wallMs 0', tick(1, { wallMs: 0 })],
    ['wallMs beyond a safe integer', tick(1, { wallMs: 2 ** 53 })],
    ['null', null],
    ['an array', [tick(1)]],
    ['a string', 'x'],
    [
      'a record whose field throws when read',
      {
        ...tick(1),
        get durMs() {
          throw new Error('getter');
        },
      },
    ],
  ];
  it.each(REJECTED)('rejected: %s', (_label, raw) => {
    expect(researchTicks.validateRecord(raw, VALIDATE_EDITOR)).toBeNull();
  });
});

describe('modeFor: the mode table (§7.6)', () => {
  const ROWS = [
    [
      'book glossary',
      { page: 'book-glossary', kind: 'tick', modal: null, holderIds: [] },
      'term-decision',
    ],
    [
      'book glossary, even for a propagation modal held by the caller',
      { page: 'book-glossary', kind: 'modal', modal: 'propagation', holderIds: [5] },
      'term-decision',
    ],
    [
      'segment editor, a propagation modal',
      { page: 'segment-editor', kind: 'modal', modal: 'propagation', holderIds: [9] },
      'propagation',
    ],
    [
      'segment editor, the caller holds it',
      { page: 'segment-editor', kind: 'tick', modal: null, holderIds: [5] },
      'editing',
    ],
    [
      'segment editor, the caller is one of several holders',
      { page: 'segment-editor', kind: 'tick', modal: null, holderIds: [9, 5] },
      'editing',
    ],
    [
      'segment editor, a review-note modal in a chapter the caller holds',
      { page: 'segment-editor', kind: 'modal', modal: 'review-note', holderIds: [5] },
      'editing',
    ],
    [
      'segment editor, someone else holds it',
      { page: 'segment-editor', kind: 'tick', modal: null, holderIds: [9] },
      'review',
    ],
    [
      'segment editor, no one holds it',
      { page: 'segment-editor', kind: 'tick', modal: null, holderIds: [] },
      'unassigned',
    ],
    [
      'segment editor, the lookup failed',
      { page: 'segment-editor', kind: 'tick', modal: null, holderIds: null },
      'unassigned',
    ],
  ];
  it.each(ROWS)('%s', (_label, args, mode) => {
    expect(researchTicks.modeFor({ ...args, userId: 5 })).toBe(mode);
  });
});

describe('userService.chapterHolderIds (§7.6)', () => {
  it("the ids of the chapter's holders, in assignment order; another chapter's rows are not counted", () => {
    const a = makeUser('p-h-a');
    const b = makeUser('p-h-b');
    assign(b, 41);
    assign(a, 41);
    assign(a, 42);
    expect([
      userService.chapterHolderIds(STUDY_BOOK, 41),
      userService.chapterHolderIds(STUDY_BOOK, 43),
    ]).toEqual([[b, a], []]);
  });

  it('throws when the read fails, so a failed lookup is not read as "no one holds it"', () => {
    const empty = new Database(':memory:');
    userService._setTestDb(empty);
    try {
      expect(() => userService.chapterHolderIds(STUDY_BOOK, 1)).toThrow(/no such table/);
    } finally {
      userService._setTestDb(null);
      empty.close();
    }
  });
});

describe('ingestTicks: a batch is stored with its server-set mode and time (§7.5, §7.6)', () => {
  it('stores a valid batch with its mode and server time', () => {
    const m = member('p-store');
    assign(m.userId, 1);
    const logs = spyLogs();
    const answer = ingest(m, [tick(1), tick(2, { idleMs: 0, acts: 0 })]);
    const key = keyOf(m.intervalId);
    const row = {
      session_id: m.sessionId,
      editor_key: key,
      kind: 'tick',
      mode: 'editing',
      book: STUDY_BOOK,
      chapter: 1n,
      module_id: 'm98001',
      segment_id: 'm98001:para:a',
      occurrence: 0n,
      dur_ms: 5000n,
      away_ms: null,
      same_segment: null,
      modal: null,
      server_time_ms: BigInt(NOW),
    };
    expect({ answer, logged: callCounts(logs), rows: ticksOf(m.sessionId) }).toEqual({
      answer: CAPTURE,
      logged: NO_CALLS,
      rows: [
        { ...row, seq: 1n, idle_ms: 1200n, acts: 3n, wall_ms: BigInt(T + 5000) },
        { ...row, seq: 2n, idle_ms: 0n, acts: 0n, wall_ms: BigInt(T + 10000) },
      ],
    });
  });

  it('review: someone else holds the chapter', () => {
    const other = makeUser('p-mode-review-holder');
    assign(other, 2);
    const m = member('p-mode-review');
    ingest(m, [tick(1, { chapter: 2 })]);
    expect(ticksOf(m.sessionId).map((r) => r.mode)).toEqual(['review']);
  });

  it('unassigned: no one holds the chapter, or the record names none', () => {
    const m = member('p-mode-unassigned');
    ingest(m, [tick(1, { chapter: 7 }), tick(2, { chapter: null })]);
    expect(ticksOf(m.sessionId).map((r) => r.mode)).toEqual(['unassigned', 'unassigned']);
  });

  it('propagation: a propagation modal, even in a chapter the caller holds', () => {
    const m = member('p-mode-propagation');
    assign(m.userId, 3);
    ingest(m, [modalRecord(1, 'propagation', 1500, { chapter: 3 }), tick(2, { chapter: 3 })]);
    expect(ticksOf(m.sessionId).map((r) => [r.kind, r.modal, r.mode])).toEqual([
      ['modal', 'propagation', 'propagation'],
      ['tick', null, 'editing'],
    ]);
  });

  it('term-decision: on the book glossary page, with the context fields stored null', () => {
    const m = member('p-mode-glossary', 'book-glossary');
    assign(m.userId, 1);
    ingest(m, [tick(1)]);
    const [r] = ticksOf(m.sessionId);
    expect([r.mode, r.book, r.chapter, r.module_id, r.segment_id, r.occurrence]).toEqual([
      'term-decision',
      STUDY_BOOK,
      null,
      null,
      null,
      null,
    ]);
  });

  it('the holder lookup is made once per (book, chapter) per batch', () => {
    const m = member('p-mode-cache');
    const lookup = vi.spyOn(userService, 'chapterHolderIds');
    ingest(m, [
      tick(1, { chapter: 4 }),
      tick(2, { chapter: 4 }),
      tick(3, { chapter: 5 }),
      tick(4, { chapter: 4 }),
      tick(5, { chapter: null }),
    ]);
    const firstBatch = lookup.mock.calls.map((c) => [...c]);
    ingest(m, [tick(6, { chapter: 4 })]);
    expect({ firstBatch, total: lookup.mock.calls.length }).toEqual({
      firstBatch: [
        [STUDY_BOOK, 4],
        [STUDY_BOOK, 5],
      ],
      total: 3,
    });
  });

  it('a failed holder lookup stores the record as unassigned and is not noted against the research file', () => {
    const m = member('p-mode-lookup-fails');
    assign(m.userId, 6);
    vi.spyOn(userService, 'chapterHolderIds').mockImplementation(() => {
      throw Object.assign(new Error('sessions.db busy'), { code: 'SQLITE_BUSY' });
    });
    const noted = vi.spyOn(researchDb, 'noteFailure');
    const answer = ingest(m, [tick(1, { chapter: 6 })]);
    expect({
      answer,
      modes: ticksOf(m.sessionId).map((r) => r.mode),
      noted: noted.mock.calls.length,
    }).toEqual({ answer: CAPTURE, modes: ['unassigned'], noted: 0 });
  });

  it('a record cannot set its book, mode or server time: the stored ones are the server’s', () => {
    const m = member('p-store-claims');
    ingest(m, [tick(1, { chapter: 8, book: 'liffraedi-2e', mode: 'editing', serverTimeMs: 1 })]);
    const [r] = ticksOf(m.sessionId);
    expect([r.book, r.mode, r.server_time_ms]).toEqual([STUDY_BOOK, 'unassigned', BigInt(NOW)]);
  });

  it('boundary values are stored as sent, read back through a safe-integer handle', () => {
    const m = member('p-store-bounds');
    ingest(m, [
      tick(1, { chapter: -1, sameSegment: true, awayMs: 3_600_000, moduleId: 'm'.repeat(64) }),
      tick(2, { chapter: 999, sameSegment: false, occurrence: 9999, segmentId: 's'.repeat(200) }),
      tick(MAX_SEQ, { durMs: 0 }),
    ]);
    expect(
      ticksOf(m.sessionId).map((r) => [
        r.seq,
        r.chapter,
        r.same_segment,
        r.away_ms,
        r.occurrence,
        r.dur_ms,
        r.module_id.length,
        r.segment_id.length,
      ])
    ).toEqual([
      [1n, -1n, 1n, 3600000n, 0n, 5000n, 64, 13],
      [2n, 999n, 0n, null, 9999n, 5000n, 6, 200],
      [BigInt(MAX_SEQ), 1n, null, null, 0n, 0n, 6, 13],
    ]);
  });

  it('a modal record of eight hours is stored with its whole length (plan call 5)', () => {
    const m = member('p-store-modal');
    ingest(m, [modalRecord(1, 'other', EIGHT_HOURS_MS)]);
    const [r] = ticksOf(m.sessionId);
    expect([r.kind, r.modal, r.dur_ms, r.idle_ms, r.acts]).toEqual([
      'modal',
      'other',
      BigInt(EIGHT_HOURS_MS),
      null,
      null,
    ]);
  });

  it('on the book glossary page the context fields are stored null', () => {
    const m = member('p-store-glossary', 'book-glossary');
    ingest(m, [tick(1, { chapter: 12, moduleId: 'm12345', segmentId: 'x', occurrence: 3 })]);
    const [r] = ticksOf(m.sessionId);
    expect([r.chapter, r.module_id, r.segment_id, r.occurrence]).toEqual([null, null, null, null]);
  });

  it('an invalid record is dropped and the rest are stored', () => {
    const m = member('p-store-invalid');
    const answer = ingest(m, [
      tick(1),
      tick(0),
      tick(2, { durMs: B1_PARAMS.TICK_MS + 1 }),
      tick(3),
    ]);
    expect({ answer, seqs: seqsOf(m.sessionId) }).toEqual({ answer: CAPTURE, seqs: [1, 3] });
  });

  it('more than INGEST_MAX records: the first INGEST_MAX are stored', () => {
    const m = member('p-store-max');
    const batch = Array.from({ length: B1_PARAMS.INGEST_MAX + 1 }, (_, i) => tick(i + 1));
    batch[0] = tick(1, { durMs: -1 }); // an invalid record still takes one of the INGEST_MAX places
    ingest(m, batch);
    const seqs = seqsOf(m.sessionId);
    expect([seqs.length, seqs[0], seqs[seqs.length - 1]]).toEqual([
      B1_PARAMS.INGEST_MAX - 1,
      2,
      B1_PARAMS.INGEST_MAX,
    ]);
  });

  it('ticks that are not an array store nothing; the end is still recorded', () => {
    const m = member('p-store-not-array');
    const answer = ingest(m, 'x', { finalSeq: 0 });
    expect({ answer, ticks: ticksOf(m.sessionId), end: endRow(m.sessionId)?.final_seq }).toEqual({
      answer: CAPTURE,
      ticks: [],
      end: 0n,
    });
  });
});

describe('ingestTicks: a resend stores only what is new (§7.5 step 5; Review Focus 1)', () => {
  it('an overlapping resend stores only the new sequence numbers', () => {
    const m = member('p-resend');
    // The production handle, as openAtBoot opened it: integers read back as BigInt (the precondition the
    // Number() in the seen-set exists for).
    const handle = researchDb.peekHandle();
    expect(handle).not.toBeNull();
    const first = ingest(m, [
      tick(1, { durMs: 1001 }),
      tick(2, { durMs: 1002 }),
      tick(3, { durMs: 1003 }),
    ]);
    const seqType = typeof handle
      .prepare('SELECT seq FROM research_ticks WHERE session_id = ? LIMIT 1')
      .get(m.sessionId).seq;
    let second;
    expect(() => {
      second = ingest(m, [
        tick(2, { durMs: 4002 }),
        tick(3, { durMs: 4003 }),
        tick(4, { durMs: 4004 }),
        tick(5, { durMs: 4005 }),
      ]);
    }).not.toThrow();
    expect({
      seqType,
      first,
      second,
      rows: ticksOf(m.sessionId).map((r) => [r.seq, r.dur_ms]),
    }).toEqual({
      seqType: 'bigint',
      first: CAPTURE,
      second: CAPTURE,
      rows: [
        [1n, 1001n],
        [2n, 1002n],
        [3n, 1003n],
        [4n, 4004n],
        [5n, 4005n],
      ],
    });
  });

  it('a sequence number repeated within one batch is stored once, the first record kept', () => {
    const m = member('p-resend-in-batch');
    const answer = ingest(m, [
      tick(1, { durMs: 11 }),
      tick(1, { durMs: 22 }),
      tick(2, { durMs: 33 }),
    ]);
    expect({ answer, rows: ticksOf(m.sessionId).map((r) => [r.seq, r.dur_ms]) }).toEqual({
      answer: CAPTURE,
      rows: [
        [1n, 11n],
        [2n, 33n],
      ],
    });
  });
});

describe('ingestTicks: the session end (plan call 1)', () => {
  it('finalSeq is recorded once: a second, different finalSeq leaves the first', () => {
    const m = member('p-end-once');
    ingest(m, [tick(1)], { finalSeq: 1, nowMs: NOW });
    const first = { ...endRow(m.sessionId) };
    ingest(m, [tick(2)], { finalSeq: 9, nowMs: NOW + 1000 });
    expect({ end: { ...endRow(m.sessionId) }, seqs: seqsOf(m.sessionId) }).toEqual({
      end: first,
      seqs: [1, 2],
    });
    expect(first).toEqual({
      session_id: m.sessionId,
      editor_key: keyOf(m.intervalId),
      final_seq: 1n,
      recorded_ms: BigInt(NOW),
    });
  });

  it('finalSeq 2^31-1 is recorded', () => {
    const m = member('p-end-max');
    ingest(m, [], { finalSeq: MAX_SEQ });
    expect(endRow(m.sessionId).final_seq).toBe(BigInt(MAX_SEQ));
  });

  const BAD_FINAL = [
    ['2^31', MAX_SEQ + 1],
    ['-1', -1],
    ['1.5', 1.5],
    ['a string', '3'],
    ['null', null],
  ];
  it.each(BAD_FINAL)(
    'a finalSeq of %s records no end; the ticks are still stored',
    (_l, finalSeq) => {
      const m = member(`p-end-bad-${_l.replace(/\W+/g, '-')}`);
      const answer = ingest(m, [tick(1)], { finalSeq });
      expect({ answer, end: endRow(m.sessionId), seqs: seqsOf(m.sessionId) }).toEqual({
        answer: CAPTURE,
        end: undefined,
        seqs: [1],
      });
    }
  );
});

// Each case differs from the control in one thing. Capture is switched on (afterEach restores the approved text),
// so a refusal here is the gate's, not the global off-switch's — except in the case that clears it.
// Some cases reach the same branch as another (an earlier interval's key is just another key; an unknown session is
// refused with or without a caller key). They are kept: each names a distinct real-world cause, the duplication
// costs milliseconds, and removing one saves nothing.
const REFUSED = [
  [
    "another key's session",
    () => {
      const owner = member('p-r-owner');
      const caller = member('p-r-caller');
      return { providerId: caller.providerId, sessionId: owner.sessionId };
    },
  ],
  [
    'an unknown session',
    () => {
      const caller = member('p-r-unknown');
      return { providerId: caller.providerId, sessionId: 'e'.repeat(32) };
    },
  ],
  [
    'an unknown session, from a consenting caller who has no key yet',
    () => {
      const userId = makeUser('p-r-nokey');
      consent(userId); // the fixture mints no key, and no session has been opened
      return { providerId: 'p-r-nokey', sessionId: 'd'.repeat(32) };
    },
  ],
  [
    "a session from the caller's own earlier interval",
    () => {
      const m = member('p-r-earlier');
      researchConsent.withdraw({ userId: m.userId, nowMs: T });
      consent(m.userId);
      openOn(m.providerId); // the new interval's key
      return { providerId: m.providerId, sessionId: m.sessionId };
    },
  ],
  [
    'a withdrawn interval',
    () => {
      const m = member('p-r-withdrawn');
      researchConsent.withdraw({ userId: m.userId, nowMs: T });
      return { providerId: m.providerId, sessionId: m.sessionId };
    },
  ],
  [
    'a visitor (no users row)',
    () => ({ providerId: 'p-r-visitor', sessionId: member('p-r-visitor-owner').sessionId }),
  ],
  [
    'an undecided member',
    () => {
      makeUser('p-r-undecided');
      return { providerId: 'p-r-undecided', sessionId: member('p-r-undecided-o').sessionId };
    },
  ],
  [
    'no approved consent text',
    () => {
      const m = member('p-r-text');
      researchConsentText._setTestApprovedTexts(null);
      return { providerId: m.providerId, sessionId: m.sessionId };
    },
  ],
  [
    'a malformed session id (upper case)',
    () => {
      const m = member('p-r-upper');
      return { providerId: m.providerId, sessionId: m.sessionId.toUpperCase() };
    },
  ],
  [
    'a session id that is not a string',
    () => {
      const m = member('p-r-array');
      return { providerId: m.providerId, sessionId: [m.sessionId] };
    },
  ],
  [
    'a nowMs that is not an integer',
    () => {
      const m = member('p-r-now');
      return { providerId: m.providerId, sessionId: m.sessionId, nowMs: 'now' };
    },
  ],
];

describe('the logger spies (the positive control for every "nothing logged" assertion in this file)', () => {
  it('see a real line the research modules write through the lib/logger singleton', () => {
    // researchDb's openAtBoot warns when the research path is the editorial path (spec §5.1). If spyLogs() spied on
    // another object than the one the modules log through (a child logger, say), it would count 0 here, and every
    // NO_CALLS assertion below would pass whatever the code logged.
    const logs = spyLogs();
    const same = path.join(tmpRoot, 'same-path.db');
    researchDb._setTestPaths({ researchPath: same, editorialPath: same });
    let result;
    try {
      result = researchDb.openAtBoot();
    } finally {
      researchDb._setTestPaths(null);
      researchDb.openAtBoot(); // the real test file again (opens quietly)
    }
    expect(result).toEqual({ ok: false, reason: 'same-path' });
    const counts = callCounts(logs);
    expect(counts[LOG_METHODS.indexOf('warn')]).toBe(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1);
  });
});

describe('ingestTicks: refusals (§7.5 steps 1 and 2)', () => {
  it.each(REFUSED)(
    'refused: %s — exactly { capture: false }, nothing written, nothing logged',
    (_name, setup) => {
      const args = setup();
      const before = snapshot();
      const logs = spyLogs();
      const answer = researchTicks.ingestTicks({
        ticks: [tick(1)],
        finalSeq: 1,
        nowMs: NOW,
        ...args,
      });
      expect({ answer, written: snapshot(), logged: callCounts(logs) }).toEqual({
        answer: NO_CAPTURE,
        written: before,
        logged: NO_CALLS,
      });
    }
  );

  it('control: the same call from the session’s own member is stored', () => {
    const m = member('p-r-control');
    const before = snapshot();
    const answer = researchTicks.ingestTicks({
      providerId: m.providerId,
      sessionId: m.sessionId,
      ticks: [tick(1)],
      finalSeq: 1,
      nowMs: NOW,
    });
    expect({ answer, written: snapshot() }).toEqual({
      answer: CAPTURE,
      written: { ...before, ticks: before.ticks + 1, ends: before.ends + 1 },
    });
  });

  it('a refused caller causes no research read', () => {
    const m = member('p-r-noread');
    researchConsent.withdraw({ userId: m.userId, nowMs: T });
    const peek = vi.spyOn(researchDb, 'peekHandle');
    const get = vi.spyOn(researchDb, 'getHandle');
    const answer = ingest(m, [tick(1)]);
    expect([answer, peek.mock.calls.length, get.mock.calls.length]).toEqual([NO_CAPTURE, 0, 0]);
  });
});

describe('ingestTicks: silent while the research file is unavailable (plan call 2; §7.5)', () => {
  it('the research file unavailable: { capture: true }, nothing logged, no open attempt', () => {
    const m = member('p-u1');
    const before = snapshot();
    vi.spyOn(researchDb, 'peekHandle').mockReturnValue(null);
    const get = vi.spyOn(researchDb, 'getHandle');
    const logs = spyLogs();
    const answer = ingest(m, [tick(1)], { finalSeq: 1 });
    expect({
      answer,
      logged: callCounts(logs),
      opened: get.mock.calls.length,
      written: snapshot(),
    }).toEqual({ answer: CAPTURE, logged: NO_CALLS, opened: 0, written: before });
  });

  it('with no handle held (the real peekHandle), no open is attempted', () => {
    const m = member('p-u2');
    researchDb._reset(); // as after a boot that could not open the file
    try {
      const get = vi.spyOn(researchDb, 'getHandle');
      const logs = spyLogs();
      const answer = ingest(m, [tick(1)]);
      expect({
        answer,
        logged: callCounts(logs),
        opened: get.mock.calls.length,
        lastAttemptAtMs: researchDb.status().lastAttemptAtMs,
      }).toEqual({ answer: CAPTURE, logged: NO_CALLS, opened: 0, lastAttemptAtMs: null });
    } finally {
      vi.restoreAllMocks();
      expect(researchDb.openAtBoot()).toEqual({ ok: true });
    }
  });
});

describe('ingestTicks: a failed write answers { capture: true }, logs nothing and is noted (§7.5 step 6; §5.1)', () => {
  // The fake handle's prepare throws, so this fails at the statements (researchTicks statementsFor), before the
  // session lookup and the write. The write itself failing is the next two tests (a real SQLITE_BUSY, a trigger).
  it('a failed statement prepare before the write answers { capture: true }, logs nothing and is noted', () => {
    const m = member('p-f1');
    const failure = Object.assign(new Error('prepare failed'), { code: 'SQLITE_ERROR' });
    researchDb._setTestDb({
      prepare() {
        throw failure;
      },
    });
    const noted = vi.spyOn(researchDb, 'noteFailure');
    const before = snapshot();
    const logs = spyLogs();
    const answer = ingest(m, [tick(1)], { finalSeq: 1 });
    expect({
      answer,
      logged: callCounts(logs),
      noted: noted.mock.calls.map((c) => c[0]),
      written: snapshot(),
    }).toEqual({ answer: CAPTURE, logged: NO_CALLS, noted: [failure], written: before });
  });

  it('a failed write is reported to researchDb.noteFailure: a real SQLITE_BUSY starts the cool-off', () => {
    const m = member('p-f2');
    const before = snapshot();
    const locker = new Database(researchPath);
    locker.exec('BEGIN IMMEDIATE'); // another writer holds the file, as a backup could
    try {
      const noted = vi.spyOn(researchDb, 'noteFailure'); // calls through
      const logs = spyLogs();
      const answer = ingest(m, [tick(1)], { finalSeq: 1 });
      const duringCoolOff = researchDb.peekHandle();
      expect({
        answer,
        logged: callCounts(logs),
        notedCodes: noted.mock.calls.map((c) => c[0].code),
        duringCoolOff,
      }).toEqual({
        answer: CAPTURE,
        logged: NO_CALLS,
        notedCodes: ['SQLITE_BUSY'],
        duringCoolOff: null,
      });
    } finally {
      locker.exec('ROLLBACK');
      locker.close();
      vi.restoreAllMocks();
      researchDb._reset(); // ends the cool-off, so the next test has its handle
      expect(researchDb.openAtBoot()).toEqual({ ok: true });
    }
    expect(snapshot()).toEqual(before);
  });

  it('the batch is one transaction: a record that fails rolls back the records before it', () => {
    const m = member('p-f3');
    const writer = new Database(researchPath);
    writer.exec(`CREATE TRIGGER t4_planted BEFORE INSERT ON research_ticks WHEN NEW.seq = 3
                 BEGIN SELECT RAISE(ABORT, 'planted'); END`);
    let failed;
    try {
      const noted = vi.spyOn(researchDb, 'noteFailure');
      const answer = ingest(m, [tick(1), tick(2), tick(3), tick(4)], { finalSeq: 4 });
      failed = {
        answer,
        seqs: seqsOf(m.sessionId),
        end: endRow(m.sessionId),
        notedCodes: noted.mock.calls.map((c) => c[0].code),
      };
    } finally {
      writer.exec('DROP TRIGGER t4_planted');
      writer.close();
    }
    const retried = ingest(m, [tick(1), tick(2), tick(3), tick(4)], { finalSeq: 4 });
    expect({ failed, retried, seqs: seqsOf(m.sessionId) }).toEqual({
      failed: {
        answer: CAPTURE,
        seqs: [],
        end: undefined,
        notedCodes: ['SQLITE_CONSTRAINT_TRIGGER'],
      },
      retried: CAPTURE,
      seqs: [1, 2, 3, 4],
    });
  });

  it('a failed consent read is a refusal and is not noted against the research file', () => {
    const m = member('p-f4');
    vi.spyOn(researchConsent, 'captureStateFor').mockImplementation(() => {
      throw Object.assign(new Error('sessions.db unreadable'), { code: 'SQLITE_BUSY' });
    });
    const noted = vi.spyOn(researchDb, 'noteFailure');
    const peek = vi.spyOn(researchDb, 'peekHandle');
    const logs = spyLogs();
    const answer = ingest(m, [tick(1)]);
    expect({
      answer,
      logged: callCounts(logs),
      noted: noted.mock.calls.length,
      peeked: peek.mock.calls.length,
    }).toEqual({ answer: NO_CAPTURE, logged: NO_CALLS, noted: 0, peeked: 0 });
  });
});

describe('ingestTicks never throws', () => {
  const NEVER_THROWS = [
    ['no argument', () => researchTicks.ingestTicks()],
    ['null', () => researchTicks.ingestTicks(null)],
    [
      'a throwing getter',
      () =>
        researchTicks.ingestTicks({
          get providerId() {
            throw new Error('getter');
          },
        }),
    ],
    // A number is read as its string (§C273), and no member is '42': the visitor's refusal.
    [
      'a numeric provider no member has',
      () => researchTicks.ingestTicks({ providerId: 42, sessionId: 'a'.repeat(32), nowMs: NOW }),
    ],
    [
      'an object provider',
      () =>
        researchTicks.ingestTicks({
          providerId: { id: 'p' },
          sessionId: 'a'.repeat(32),
          nowMs: NOW,
        }),
    ],
  ];
  it.each(NEVER_THROWS)('%s: { capture: false }', (_name, call) => {
    let answer;
    expect(() => {
      answer = call();
    }).not.toThrow();
    expect(answer).toEqual(NO_CAPTURE);
  });

  it('a record that throws when read is dropped; the records after it are stored', () => {
    const m = member('p-n1');
    const hostile = {
      ...tick(1),
      get seq() {
        throw new Error('field');
      },
    };
    const answer = ingest(m, [hostile, tick(2)]);
    expect([answer, seqsOf(m.sessionId)]).toEqual([CAPTURE, [2]]);
  });

  it('a ticks array that throws when read stores nothing and still captures', () => {
    const m = member('p-n2');
    const hostile = new Proxy([tick(1)], {
      get(target, prop) {
        if (prop === '0') throw new Error('entry');
        return Reflect.get(target, prop);
      },
    });
    const answer = ingest(m, hostile);
    expect([answer, seqsOf(m.sessionId)]).toEqual([CAPTURE, []]);
  });
});

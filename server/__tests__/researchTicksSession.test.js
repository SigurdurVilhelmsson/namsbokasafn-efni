// server/__tests__/researchTicksSession.test.js — spec §7.2 (B1 PR 2, Task 3; plan calls 1, 2 and 3)
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);

// Never let anything here open the real handle under pipeline-output/. JWT_SECRET: the fixture's
// flag snapshot loads auth.js, which throws at load without one.
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'research-ticks-session-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-research-ticks-session';

const crypto = require('crypto');
const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const { resolveResearchDbPath } = require('../lib/researchDbPath');
const researchDb = require('../services/researchDb');
const researchConsent = require('../services/researchConsent');
const researchConsentText = require('../lib/researchConsentText');
const logger = require('../lib/logger');
const { B1_PARAMS } = require('../lib/b1Params');
const { APPROVED, makeUser, consent, decline } = require('./helpers/researchFixture.cjs');
const researchTicks = require('../services/researchTicks');

const { researchPath } = resolveResearchDbPath();
const T = Date.UTC(2026, 10, 29, 12);
const STUDY_BOOK = 'efnafraedi-2e';
const REFUSAL = { capture: false, retryMs: 300000 };
const LOG_METHODS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'child'];
let reader;

const count = (table) => Number(reader.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
const snapshot = () => ({
  sessions: count('research_sessions'),
  ends: count('research_session_ends'),
  keys: count('editor_keys'),
});
const keyOf = (intervalId) =>
  reader.prepare('SELECT editor_key FROM editor_keys WHERE interval_id = ?').get(intervalId)
    ?.editor_key;
const sessionRow = (id) =>
  reader.prepare('SELECT * FROM research_sessions WHERE session_id = ?').get(id);
const endRow = (id) =>
  reader.prepare('SELECT * FROM research_session_ends WHERE session_id = ?').get(id);
const open = (over) =>
  researchTicks.openSession({
    page: 'segment-editor',
    book: STUDY_BOOK,
    prevSessions: [],
    nowMs: T,
    ...over,
  });
/** A consenting member with a live interval and no editor key yet (the fixture mints none). */
const consenting = (providerId) => consent(makeUser(providerId));
const spyLogs = () => LOG_METHODS.map((m) => vi.spyOn(logger, m));
const callCounts = (spies) => spies.map((s) => s.mock.calls.length);
const NO_CALLS = LOG_METHODS.map(() => 0);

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

describe('openSession: a consenting member on a study book gets a session (§7.2; plan call 3)', () => {
  it('the answer carries exactly these fields, by value', () => {
    consenting('p-s1');
    const a = open({ providerId: 'p-s1' });
    expect(a).toEqual({
      capture: true,
      sessionId: expect.stringMatching(/^[0-9a-f]{32}$/),
      tickMs: 5000,
      idleCapMs: 1800000,
      retryMs: 300000,
      queueMax: 720,
      beaconMaxBytes: 60000,
      prevSessionsMax: 20,
      ack: [],
    });
  });

  it("the row holds the page, the book, the issue time and the interval's key", () => {
    const iv = consenting('p-s2');
    const a = open({ providerId: 'p-s2', page: 'book-glossary', nowMs: T + 5 });
    expect({ ...sessionRow(a.sessionId) }).toEqual({
      session_id: a.sessionId,
      editor_key: keyOf(iv),
      page: 'book-glossary',
      book: STUDY_BOOK,
      issued_ms: BigInt(T + 5),
    });
  });

  it('the editor key never reaches the answer', () => {
    const iv = consenting('p-s3');
    const answer = JSON.stringify(open({ providerId: 'p-s3' }));
    expect([keyOf(iv), answer.includes(keyOf(iv))]).toEqual([
      expect.stringMatching(/^[0-9a-f]{32}$/),
      false,
    ]);
  });

  it('PAGES names the two pages that tick', () => {
    expect(researchTicks.PAGES).toEqual(['segment-editor', 'book-glossary']);
  });
});

// Each case differs from the passing one in one thing. Capture is switched on (afterEach restores the approved
// text), so a refusal here is the gate's, not the global off-switch's — except in the case that clears it.
const REFUSED = [
  ['a visitor (no users row)', () => ({ providerId: 'p-r-visitor' })],
  [
    'a non-study book',
    () => {
      consenting('p-r-book');
      return { providerId: 'p-r-book', book: 'liffraedi-2e' };
    },
  ],
  [
    'an undecided member',
    () => {
      makeUser('p-r-undecided');
      return { providerId: 'p-r-undecided' };
    },
  ],
  [
    'a member who declined',
    () => {
      decline(makeUser('p-r-declined'));
      return { providerId: 'p-r-declined' };
    },
  ],
  [
    'a member who withdrew (with an own session in prevSessions)',
    () => {
      const userId = makeUser('p-r-withdrawn');
      consent(userId);
      const { sessionId } = open({ providerId: 'p-r-withdrawn' });
      researchConsent.withdraw({ userId, nowMs: T });
      return { providerId: 'p-r-withdrawn', prevSessions: [{ sessionId, finalSeq: 4 }] };
    },
  ],
  [
    'an unknown page',
    () => {
      consenting('p-r-page');
      return { providerId: 'p-r-page', page: 'reader' };
    },
  ],
  [
    'no approved consent text',
    () => {
      consenting('p-r-text');
      researchConsentText._setTestApprovedTexts(null);
      return { providerId: 'p-r-text' };
    },
  ],
];

describe('openSession: refusals (§7.2)', () => {
  it.each(REFUSED)(
    'refused: %s — exactly { capture: false, retryMs }, nothing written, the research file not read',
    (_name, setup) => {
      const args = setup();
      const before = snapshot();
      const peek = vi.spyOn(researchDb, 'peekHandle');
      const get = vi.spyOn(researchDb, 'getHandle');
      const answer = open(args);
      expect({
        answer,
        written: snapshot(),
        peeked: peek.mock.calls.length,
        opened: get.mock.calls.length,
      }).toEqual({ answer: REFUSAL, written: before, peeked: 0, opened: 0 });
    }
  );

  it('control: the same calls on a consenting member do write a session', () => {
    consenting('p-r-control');
    const before = snapshot();
    open({ providerId: 'p-r-control' });
    expect(snapshot()).toEqual({
      sessions: before.sessions + 1,
      ends: before.ends,
      keys: before.keys + 1,
    });
  });
});

describe('openSession: silent while the research file is unavailable (plan call 2; §7.5)', () => {
  it('peekHandle null: the same exact refusal, no logger call, getHandle never called, nothing written', () => {
    consenting('p-u1');
    const before = snapshot();
    vi.spyOn(researchDb, 'peekHandle').mockReturnValue(null);
    const get = vi.spyOn(researchDb, 'getHandle');
    const logs = spyLogs();
    const answer = open({ providerId: 'p-u1' });
    expect({
      answer,
      logged: callCounts(logs),
      opened: get.mock.calls.length,
      written: snapshot(),
    }).toEqual({ answer: REFUSAL, logged: NO_CALLS, opened: 0, written: before });
  });

  it('with no handle held (the real peekHandle), no open is attempted', () => {
    consenting('p-u2');
    researchDb._reset(); // as after a boot that could not open the file
    try {
      const get = vi.spyOn(researchDb, 'getHandle');
      const logs = spyLogs();
      const answer = open({ providerId: 'p-u2' });
      expect({
        answer,
        logged: callCounts(logs),
        opened: get.mock.calls.length,
        lastAttemptAtMs: researchDb.status().lastAttemptAtMs,
      }).toEqual({ answer: REFUSAL, logged: NO_CALLS, opened: 0, lastAttemptAtMs: null });
    } finally {
      vi.restoreAllMocks();
      expect(researchDb.openAtBoot()).toEqual({ ok: true });
    }
  });
});

describe('openSession: failures are refusals that log nothing (§7.2 "it never fails the page")', () => {
  it('a failed consent read: the refusal, no logger call, the research file not read', () => {
    consenting('p-f1');
    vi.spyOn(researchConsent, 'captureStateFor').mockImplementation(() => {
      throw Object.assign(new Error('sessions.db unreadable'), { code: 'SQLITE_IOERR' });
    });
    const peek = vi.spyOn(researchDb, 'peekHandle');
    const noted = vi.spyOn(researchDb, 'noteFailure');
    const logs = spyLogs();
    const answer = open({ providerId: 'p-f1' });
    expect({
      answer,
      logged: callCounts(logs),
      peeked: peek.mock.calls.length,
      noted: noted.mock.calls.length,
    }).toEqual({ answer: REFUSAL, logged: NO_CALLS, peeked: 0, noted: 0 });
  });

  it('a failed research write: the refusal, nothing written, no logger call', () => {
    consenting('p-f2-other');
    const taken = open({ providerId: 'p-f2-other' }).sessionId;
    consenting('p-f2');
    const before = snapshot();
    // Every random draw is the id of a session that exists, so the session insert collides.
    vi.spyOn(crypto, 'randomBytes').mockImplementation(() => Buffer.from(taken, 'hex'));
    const noted = vi.spyOn(researchDb, 'noteFailure');
    const logs = spyLogs();
    const answer = open({ providerId: 'p-f2' });
    expect({
      answer,
      logged: callCounts(logs),
      written: snapshot(),
      notedCodes: noted.mock.calls.map((c) => c[0].code),
    }).toEqual({
      answer: REFUSAL,
      logged: NO_CALLS,
      written: before,
      notedCodes: ['SQLITE_CONSTRAINT_PRIMARYKEY'],
    });
  });

  it('a busy research write is noted: a real SQLITE_BUSY starts the cool-off (§5.1)', () => {
    consenting('p-f3');
    const before = snapshot();
    const locker = new Database(researchPath);
    locker.exec('BEGIN IMMEDIATE'); // another writer holds the file, as a backup could
    try {
      const noted = vi.spyOn(researchDb, 'noteFailure'); // calls through
      const logs = spyLogs();
      const answer = open({ providerId: 'p-f3' });
      const duringCoolOff = researchDb.peekHandle();
      expect({
        answer,
        logged: callCounts(logs),
        notedCodes: noted.mock.calls.map((c) => c[0].code),
        duringCoolOff,
      }).toEqual({
        answer: REFUSAL,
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
});

describe('openSession: the editor key (§7.2; spec §5.16)', () => {
  it('mints the key when minting at consent failed', () => {
    const iv = consenting('p-k1');
    const before = keyOf(iv);
    const { sessionId } = open({ providerId: 'p-k1' });
    expect([before, sessionRow(sessionId).editor_key]).toEqual([undefined, keyOf(iv)]);
  });

  it('the minted key is a 32-hex key', () => {
    const iv = consenting('p-k2');
    open({ providerId: 'p-k2' });
    expect(keyOf(iv)).toMatch(/^[0-9a-f]{32}$/);
  });

  it('in the same transaction as the session: a session insert that fails leaves no key', () => {
    consenting('p-k3-other');
    const taken = open({ providerId: 'p-k3-other' }).sessionId;
    const iv = consenting('p-k3');
    vi.spyOn(crypto, 'randomBytes').mockImplementation(() => Buffer.from(taken, 'hex'));
    const answer = open({ providerId: 'p-k3' });
    expect({ answer, key: keyOf(iv) }).toEqual({ answer: REFUSAL, key: undefined });
  });

  it('control: the same member, with real random draws, gets the session and the key', () => {
    consenting('p-k4-other');
    const taken = open({ providerId: 'p-k4-other' }).sessionId;
    const iv = consenting('p-k4');
    const spy = vi.spyOn(crypto, 'randomBytes').mockImplementation(() => Buffer.from(taken, 'hex'));
    open({ providerId: 'p-k4' });
    spy.mockRestore();
    const answer = open({ providerId: 'p-k4' });
    expect([answer.capture, sessionRow(answer.sessionId).editor_key]).toEqual([true, keyOf(iv)]);
  });

  it('a second session reuses the key', () => {
    const iv = consenting('p-k5');
    const a = open({ providerId: 'p-k5' }).sessionId;
    const b = open({ providerId: 'p-k5' }).sessionId;
    expect([sessionRow(a).editor_key, sessionRow(b).editor_key]).toEqual([keyOf(iv), keyOf(iv)]);
  });
});

describe('openSession: prevSessions records the caller’s own ends once and acknowledges them (§7.2; plan calls 1, 3)', () => {
  it("records the end of the caller's own session that has none, and acknowledges it", () => {
    const iv = consenting('p-p1');
    const A = open({ providerId: 'p-p1' }).sessionId;
    const a = open({
      providerId: 'p-p1',
      nowMs: T + 2,
      prevSessions: [{ sessionId: A, finalSeq: 3 }],
    });
    expect({ ack: a.ack, end: { ...endRow(A) } }).toEqual({
      ack: [A],
      end: { session_id: A, editor_key: keyOf(iv), final_seq: 3n, recorded_ms: BigInt(T + 2) },
    });
  });

  it('acknowledges an own session already ended and leaves its end unchanged', () => {
    consenting('p-p2');
    const B = open({ providerId: 'p-p2' }).sessionId;
    open({ providerId: 'p-p2', nowMs: T + 1, prevSessions: [{ sessionId: B, finalSeq: 7 }] });
    const first = { ...endRow(B) };
    const a = open({
      providerId: 'p-p2',
      nowMs: T + 9,
      prevSessions: [{ sessionId: B, finalSeq: 9 }],
    });
    expect({ ack: a.ack, end: { ...endRow(B) }, firstSeq: first.final_seq }).toEqual({
      ack: [B],
      end: first,
      firstSeq: 7n,
    });
  });

  it("another key's session is not acknowledged and gets no end", () => {
    consenting('p-p3-other');
    const C = open({ providerId: 'p-p3-other' }).sessionId;
    consenting('p-p3');
    const a = open({ providerId: 'p-p3', prevSessions: [{ sessionId: C, finalSeq: 5 }] });
    expect({ capture: a.capture, ack: a.ack, end: endRow(C) }).toEqual({
      capture: true,
      ack: [],
      end: undefined,
    });
  });

  it('own, ended, foreign, unknown and malformed entries together: only own ones, each once', () => {
    consenting('p-p4-other');
    const C = open({ providerId: 'p-p4-other' }).sessionId;
    consenting('p-p4');
    const A = open({ providerId: 'p-p4' }).sessionId;
    const B = open({ providerId: 'p-p4' }).sessionId;
    open({ providerId: 'p-p4', nowMs: T + 1, prevSessions: [{ sessionId: B, finalSeq: 7 }] });
    const before = snapshot();
    const a = open({
      providerId: 'p-p4',
      nowMs: T + 2,
      prevSessions: [
        { sessionId: A, finalSeq: 3 },
        { sessionId: B, finalSeq: 9 },
        { sessionId: C, finalSeq: 5 },
        { sessionId: 'f'.repeat(32), finalSeq: 1 }, // well formed, no such session
        null,
        'x',
        { sessionId: 'zz', finalSeq: 1 },
        { sessionId: A.toUpperCase(), finalSeq: 2 },
        { sessionId: A, finalSeq: -1 },
        { sessionId: A, finalSeq: 1.5 },
        { sessionId: A, finalSeq: '3' },
        { sessionId: A, finalSeq: 4 }, // a repeat: A's end is already recorded above
      ],
    });
    expect({
      ack: a.ack,
      aSeq: endRow(A).final_seq,
      bSeq: endRow(B).final_seq,
      cEnd: endRow(C),
      written: snapshot(),
    }).toEqual({
      ack: [A, B],
      aSeq: 3n,
      bSeq: 7n,
      cEnd: undefined,
      written: { ...before, sessions: before.sessions + 1, ends: before.ends + 1 },
    });
  });

  it('only the first PREV_SESSIONS_MAX entries are read', () => {
    consenting('p-p5');
    const D1 = open({ providerId: 'p-p5' }).sessionId;
    const D2 = open({ providerId: 'p-p5' }).sessionId;
    const filler = Array.from({ length: B1_PARAMS.PREV_SESSIONS_MAX - 1 }, () => ({
      sessionId: 'e'.repeat(32),
      finalSeq: 1,
    }));
    const a = open({
      providerId: 'p-p5',
      prevSessions: [...filler, { sessionId: D1, finalSeq: 2 }, { sessionId: D2, finalSeq: 2 }],
    });
    expect({ ack: a.ack, d1: endRow(D1) !== undefined, d2: endRow(D2) }).toEqual({
      ack: [D1],
      d1: true,
      d2: undefined,
    });
  });
});

describe('openSession never throws', () => {
  const NEVER_THROWS = [
    ['an undefined provider', () => open({ providerId: undefined })],
    // A number is read as its string (§C273), and no member is '42': the visitor's refusal.
    ['a numeric provider no member has', () => open({ providerId: 42 })],
    ['an object provider', () => open({ providerId: { id: 'p-n-book' } })],
    [
      'a numeric book',
      () => {
        consenting('p-n-book');
        return open({ providerId: 'p-n-book', book: 42 });
      },
    ],
    ['no argument', () => researchTicks.openSession()],
    ['null', () => researchTicks.openSession(null)],
    [
      'a throwing getter',
      () =>
        researchTicks.openSession({
          get page() {
            throw new Error('getter');
          },
        }),
    ],
    [
      'a nowMs that is not an integer',
      () => {
        consenting('p-n-now');
        return open({ providerId: 'p-n-now', nowMs: 'now' });
      },
    ],
  ];
  it.each(NEVER_THROWS)('%s: the refusal', (_name, call) => {
    let answer;
    expect(() => {
      answer = call();
    }).not.toThrow();
    expect(answer).toEqual(REFUSAL);
  });

  it("prevSessions: 'x' from a consenting member is ignored: the session, ack []", () => {
    consenting('p-n1');
    const a = open({ providerId: 'p-n1', prevSessions: 'x' });
    expect([a.capture, a.ack]).toEqual([true, []]);
  });

  it('an entry that throws when read is skipped; the entries after it still count', () => {
    consenting('p-n2');
    const own = open({ providerId: 'p-n2' }).sessionId;
    const hostile = new Proxy([{ sessionId: 'a'.repeat(32), finalSeq: 1 }], {
      get(target, prop) {
        if (prop === '0') throw new Error('entry');
        return Reflect.get(target, prop);
      },
    });
    const entry = {
      get sessionId() {
        throw new Error('field');
      },
      finalSeq: 1,
    };
    const a = open({ providerId: 'p-n2', prevSessions: [entry, { sessionId: own, finalSeq: 1 }] });
    const b = open({ providerId: 'p-n2', prevSessions: hostile });
    expect([a.capture, a.ack, b.capture, b.ack]).toEqual([true, [own], true, []]);
  });

  it('finalSeq 2^31-1, the shared bound, is recorded', () => {
    consenting('p-n-max');
    const S = open({ providerId: 'p-n-max' }).sessionId;
    const a = open({
      providerId: 'p-n-max',
      prevSessions: [{ sessionId: S, finalSeq: 2 ** 31 - 1 }],
    });
    expect([a.ack, endRow(S).final_seq]).toEqual([[S], 2n ** 31n - 1n]);
  });

  // Each malformed entry sits on its own session that has no end. In the combined test above an earlier valid entry
  // has already ended the session, so a malformed one there is skipped as a repeat whether or not it is checked.
  const MALFORMED = [
    ['finalSeq -1', (id) => ({ sessionId: id, finalSeq: -1 })],
    ['finalSeq 1.5', (id) => ({ sessionId: id, finalSeq: 1.5 })],
    ['finalSeq a string', (id) => ({ sessionId: id, finalSeq: '3' })],
    ['finalSeq beyond a safe integer', (id) => ({ sessionId: id, finalSeq: 2 ** 53 })],
    ['finalSeq 2^31, above the shared bound', (id) => ({ sessionId: id, finalSeq: 2 ** 31 })],
    ['sessionId an object', () => ({ sessionId: {}, finalSeq: 1 })],
    ['sessionId an array coercing to a real id', (id) => ({ sessionId: [id], finalSeq: 1 })],
  ];
  it.each(MALFORMED)(
    'a malformed entry (%s) on a session with no end is skipped: the request still captures',
    (_label, make) => {
      const p = `p-mal-${_label.replace(/\W+/g, '-')}`;
      consenting(p);
      const S = open({ providerId: p }).sessionId;
      const a = open({ providerId: p, nowMs: T + 1, prevSessions: [make(S)] });
      expect({ capture: a.capture, ack: a.ack, end: endRow(S) }).toEqual({
        capture: true,
        ack: [],
        end: undefined,
      });
    }
  );
});

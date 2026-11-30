// server/__tests__/researchTicksRoutes.test.js — spec §7.2, §7.5, §7.14 (B1 PR 2, Task 6; plan calls 3 and 6)
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);

// Never let anything here open the real handle under pipeline-output/. JWT_SECRET: auth.js throws at load
// without one, and researchApp's cookies are signed with it.
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'research-ticks-routes-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-research-ticks-routes';

const Database = require('better-sqlite3');
const { runAllMigrations } = require('../services/migrationRunner');
const { resolveResearchDbPath } = require('../lib/researchDbPath');
const researchDb = require('../services/researchDb');
const researchConsent = require('../services/researchConsent');
const researchConsentText = require('../lib/researchConsentText');
const researchDeletion = require('../services/researchDeletion');
const researchTicks = require('../services/researchTicks');
const userService = require('../services/userService');
const logger = require('../lib/logger');
const { B1_PARAMS } = require('../lib/b1Params');
const { APPROVED, makeUser } = require('./helpers/researchFixture.cjs');
const { startResearchApp, cookieFor } = require('./helpers/researchApp.cjs');

const { researchPath } = resolveResearchDbPath();
const V1 = APPROVED[0];
const STUDY_BOOK = 'efnafraedi-2e';
const T = Date.UTC(2026, 10, 29, 12);
const LOG_METHODS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'];
const SERVER_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

let app;
let reader;

/** POST or GET through the real app; `body` is the parsed JSON, or null for an empty answer. */
async function call(method, route, { cookie, body } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`${app.url}/api/research${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, text, body: text ? JSON.parse(text) : null };
}
const post = (route, cookie, body = {}) => call('POST', route, { cookie, body });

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

/** A row with its BigInts read as numbers (the research handle reads every integer as BigInt). */
const plain = (row) =>
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])
  );
const keyOf = (providerId) => {
  const capture = researchConsent.captureStateFor(userService.findByProviderId(providerId).id);
  return reader
    .prepare('SELECT editor_key FROM editor_keys WHERE interval_id = ?')
    .get(capture.intervalId)?.editor_key;
};
const countsFor = (key) => {
  const n = (table) =>
    Number(reader.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE editor_key = ?`).get(key).n);
  return {
    ticks: n('research_ticks'),
    ends: n('research_session_ends'),
    sessions: n('research_sessions'),
  };
};
const ticksOf = (sessionId) =>
  reader
    .prepare(
      `SELECT seq, editor_key, kind, mode, book, chapter, module_id, segment_id, occurrence, dur_ms, idle_ms,
         acts, away_ms, same_segment, modal, wall_ms, server_time_ms
       FROM research_ticks WHERE session_id = ? ORDER BY seq`
    )
    .all(sessionId)
    .map(plain);
const endOf = (sessionId) => {
  const row = reader
    .prepare('SELECT editor_key, final_seq FROM research_session_ends WHERE session_id = ?')
    .get(sessionId);
  return row ? plain(row) : row;
};
const spyLogs = () =>
  Object.fromEntries(LOG_METHODS.map((m) => [m, vi.spyOn(logger, m).mockImplementation(() => {})]));
const consentThroughRoute = (cookie) =>
  post('/consent', cookie, { decision: 'consented', textVersion: V1.version });

beforeAll(async () => {
  runAllMigrations();
  // Before any consent exists, so the research file is created (a consented row forbids creating it).
  expect(researchDb.openAtBoot()).toEqual({ ok: true });
  reader = new Database(researchPath, { readonly: true });
  reader.defaultSafeIntegers(true);
  for (const pid of ['p-chain', 'p-other', 'p-fail', 'p-quiet']) makeUser(pid);
  app = await startResearchApp();
});

afterEach(() => {
  vi.restoreAllMocks();
  researchConsentText._setTestApprovedTexts(null);
});

afterAll(async () => {
  if (app) await app.close();
  reader.close();
  researchDb._reset();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe('the session and tick routes over HTTP (spec §7.2, §7.5)', () => {
  it('the chain: consent, sessions, ticks stored by value, a withdrawal deletes them, and the next batch is refused (Review Focus 4)', async () => {
    researchConsentText._setTestApprovedTexts([V1]);
    const me = cookieFor({ providerId: 'p-chain' });
    const other = cookieFor({ providerId: 'p-other' });
    expect((await consentThroughRoute(me)).status).toBe(200);
    expect((await consentThroughRoute(other)).status).toBe(200);
    const myKey = keyOf('p-chain');
    const otherKey = keyOf('p-other');
    expect(typeof myKey).toBe('string');
    expect(typeof otherKey).toBe('string');

    // Session A: two ticks and its end.
    const a = await post('/session', me, { page: 'segment-editor', book: STUDY_BOOK });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ capture: true, tickMs: B1_PARAMS.TICK_MS, ack: [] });
    const ticked = await post('/ticks', me, {
      sessionId: a.body.sessionId,
      ticks: [tick(1), tick(2)],
      finalSeq: 2,
    });
    expect(ticked).toEqual({ status: 204, text: '', body: null });
    const stored = ticksOf(a.body.sessionId);
    const serverTimes = stored.map((r) => r.server_time_ms);
    expect(serverTimes.every((ms) => Number.isSafeInteger(ms) && ms > 0)).toBe(true);
    const expected = (seq) => ({
      seq,
      editor_key: myKey,
      kind: 'tick',
      mode: 'unassigned', // no one holds chapter 1 (§7.6)
      book: STUDY_BOOK,
      chapter: 1,
      module_id: 'm98001',
      segment_id: 'm98001:para:a',
      occurrence: 0,
      dur_ms: 5000,
      idle_ms: 1200,
      acts: 3,
      away_ms: null,
      same_segment: null,
      modal: null,
      wall_ms: T + seq * 5000,
    });
    expect(stored.map(({ server_time_ms: _s, ...r }) => r)).toEqual([expected(1), expected(2)]);
    expect(endOf(a.body.sessionId)).toEqual({ editor_key: myKey, final_seq: 2 });

    // Session B, still open, and the other member's session: the withdrawal must take B and leave theirs.
    const b = await post('/session', me, { page: 'segment-editor', book: STUDY_BOOK });
    expect(b.body.capture).toBe(true);
    expect(
      (await post('/ticks', me, { sessionId: b.body.sessionId, ticks: [tick(1)] })).status
    ).toBe(204);
    const o = await post('/session', other, { page: 'book-glossary', book: STUDY_BOOK });
    expect(o.body.capture).toBe(true);
    expect(
      (await post('/ticks', other, { sessionId: o.body.sessionId, ticks: [tick(1)] })).status
    ).toBe(204);
    // Controls: every kind of row the withdrawal must delete exists before it.
    expect(countsFor(myKey)).toEqual({ ticks: 3, ends: 1, sessions: 2 });
    expect(countsFor(otherKey)).toEqual({ ticks: 1, ends: 0, sessions: 1 });

    const w = await post('/consent/withdraw', me);
    expect(w.status).toBe(200);
    expect(w.body.state).toBe('withdrawn');
    expect(countsFor(myKey)).toEqual({ ticks: 0, ends: 0, sessions: 0 });
    expect(countsFor(otherKey)).toEqual({ ticks: 1, ends: 0, sessions: 1 });

    // The page still holds session B: its next batch is refused, and nothing is written.
    const after = await post('/ticks', me, { sessionId: b.body.sessionId, ticks: [tick(2)] });
    expect(after).toEqual({ status: 200, text: '{"capture":false}', body: { capture: false } });
    expect(countsFor(myKey)).toEqual({ ticks: 0, ends: 0, sessions: 0 });
  });

  it('both routes are behind requireAuth: no cookie answers 401', async () => {
    expect(
      (await post('/session', undefined, { page: 'segment-editor', book: STUDY_BOOK })).status
    ).toBe(401);
    expect((await post('/ticks', undefined, { sessionId: 'a'.repeat(32), ticks: [] })).status).toBe(
      401
    );
  });

  it('a visitor gets the refusal every member gets, not a 403', async () => {
    researchConsentText._setTestApprovedTexts([V1]);
    const visitor = cookieFor({ providerId: 'p-no-row' });
    const s = await post('/session', visitor, { page: 'segment-editor', book: STUDY_BOOK });
    expect(s).toMatchObject({
      status: 200,
      body: { capture: false, retryMs: B1_PARAMS.SESSION_RETRY_MS },
    });
    const t = await post('/ticks', visitor, { sessionId: 'a'.repeat(32), ticks: [tick(1)] });
    expect(t).toMatchObject({ status: 200, body: { capture: false } });
  });

  it('a session throw answers the refusal and logs nothing (§7.2, §7.5)', async () => {
    const spies = spyLogs();
    vi.spyOn(researchTicks, 'openSession').mockImplementation(() => {
      throw Object.assign(new Error('SENTINEL-41'), { code: 'SQLITE_PROBE' });
    });
    const s = await post('/session', cookieFor({ providerId: 'p-quiet' }), {
      page: 'segment-editor',
      book: STUDY_BOOK,
    });
    expect(researchTicks.openSession).toHaveBeenCalledTimes(1); // the throw did happen
    expect(s).toEqual({
      status: 200,
      text: JSON.stringify({ capture: false, retryMs: B1_PARAMS.SESSION_RETRY_MS }),
      body: { capture: false, retryMs: B1_PARAMS.SESSION_RETRY_MS },
    });
    expect(Object.values(spies).map((spy) => spy.mock.calls.length)).toEqual(
      LOG_METHODS.map(() => 0)
    );
  });

  it('a ticks throw answers 204 and logs nothing: a broken ingest must not stop a consenting page (§7.5)', async () => {
    const spies = spyLogs();
    vi.spyOn(researchTicks, 'ingestTicks').mockImplementation(() => {
      throw Object.assign(new Error('SENTINEL-42'), { code: 'SQLITE_PROBE' });
    });
    const t = await post('/ticks', cookieFor({ providerId: 'p-quiet' }), {
      sessionId: 'a'.repeat(32),
      ticks: [tick(1)],
    });
    expect(researchTicks.ingestTicks).toHaveBeenCalledTimes(1);
    expect(t).toEqual({ status: 204, text: '', body: null });
    expect(Object.values(spies).map((spy) => spy.mock.calls.length)).toEqual(
      LOG_METHODS.map(() => 0)
    );
  });
});

describe('one failure message for every research route (spec §7.14; plan call 6)', () => {
  const probeError = () =>
    Object.assign(new Error('SENTINEL-MESSAGE-77 at /srv/app/pipeline-output/sessions.db'), {
      code: 'SQLITE_PROBE',
    });

  it("a research route's failure logs the shared message and only an error code", async () => {
    const { RESEARCH_FAILURE_MESSAGE } = require('../lib/researchLogRules');
    expect(RESEARCH_FAILURE_MESSAGE).toBe('Research request failed');
    researchConsentText._setTestApprovedTexts([V1]);
    const cookie = cookieFor({ providerId: 'p-fail' });
    const spies = spyLogs();
    vi.spyOn(researchConsent, 'decisionStateFor').mockImplementation(() => {
      throw probeError();
    });
    vi.spyOn(researchConsent, 'withdraw').mockImplementation(() => {
      throw probeError();
    });

    const read = await call('GET', '/consent', { cookie });
    const withdrawal = await post('/consent/withdraw', cookie);
    // Controls: both failure paths ran, and the client still gets its own Icelandic message.
    expect(read).toMatchObject({
      status: 500,
      body: { error: 'Ekki tókst að sækja ákvörðunina.' },
    });
    expect(withdrawal).toMatchObject({
      status: 500,
      body: { error: 'Ekki tókst að skrá ákvörðunina.' },
    });

    expect(spies.error.mock.calls).toEqual([
      [{ errorCode: 'SQLITE_PROBE' }, RESEARCH_FAILURE_MESSAGE],
      [{ errorCode: 'SQLITE_PROBE' }, RESEARCH_FAILURE_MESSAGE],
    ]);
    for (const m of LOG_METHODS.filter((name) => name !== 'error')) {
      expect(spies[m].mock.calls).toEqual([]);
    }
    expect(JSON.stringify(spies.error.mock.calls)).not.toContain('SENTINEL-MESSAGE-77');
  });

  it("the withdrawal's deletion failures log the shared message and only an error code", () => {
    const { RESEARCH_FAILURE_MESSAGE } = require('../lib/researchLogRules');
    const spies = spyLogs();
    vi.spyOn(researchDb, 'getHandle').mockImplementation(() => {
      throw Object.assign(probeError(), { code: 'RESEARCH_UNAVAILABLE' });
    });
    vi.spyOn(researchConsent, 'getSessionsDb').mockImplementation(() => {
      throw probeError();
    });
    // Called as the routes call it, bare (activityLogCallsiteGuard.test.js).
    const result = researchDeletion.deleteIntervalRowsNow(1);
    expect(result).toEqual({ research: 'failed', losses: 'failed' }); // both failure paths ran
    expect(spies.error.mock.calls).toEqual([
      [{ errorCode: 'RESEARCH_UNAVAILABLE' }, RESEARCH_FAILURE_MESSAGE],
      [{ errorCode: 'SQLITE_PROBE' }, RESEARCH_FAILURE_MESSAGE],
    ]);
    expect(JSON.stringify(spies.error.mock.calls)).not.toContain('SENTINEL-MESSAGE-77');
  });

  it('the old act-naming messages are gone', () => {
    const OLD = [
      'Consent withdrawal not recorded',
      'Consent state not read',
      'Consent decision not recorded',
      'research rows not deleted at withdrawal',
      'loss rows not deleted at withdrawal',
      'Editor key not minted at consent',
    ];
    const files = ['routes/research.js', 'services/researchDeletion.js', 'services/researchLog.js'];
    const texts = files.map((f) => fs.readFileSync(path.join(SERVER_DIR, f), 'latin1'));
    const found = files.flatMap((f, i) =>
      OLD.filter((msg) => texts[i].includes(msg)).map((msg) => `${f}: ${msg}`)
    );
    expect(found).toEqual([]);
    // Control: these are the files that log through the shared rule, so an empty or wrong read cannot pass.
    for (const text of texts) expect(text).toContain('logResearchFailure(');
  });
});

describe('research traffic leaves no request or error log line (spec §7.14; Task 7)', () => {
  const TOKEN = 'SENTINEL-7f3a9c1e-not-in-any-log';
  // A body no JSON parser accepts, with the token inside it. Node's parse message quotes part of the input.
  const BAD = `{"seq": ${TOKEN}`;
  const lines = (spies) =>
    LOG_METHODS.flatMap((m) =>
      spies[m].mock.calls.map((args) =>
        JSON.stringify(args, (_k, v) =>
          v instanceof Error ? { ...v, message: v.message, stack: v.stack } : v
        )
      )
    );
  const send = (url) =>
    fetch(`${app.url}${url}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: BAD,
    });

  it('a malformed JSON body on POST /api/research/ticks leaves neither the path nor the body in any log line', async () => {
    const spies = spyLogs();
    const res = await send('/api/research/ticks');
    expect(res.status).toBe(400);
    await new Promise((r) => setTimeout(r, 50)); // let a close-time line, if any, land
    const all = lines(spies);
    expect(all.filter((l) => l.includes(TOKEN) || l.includes('/api/research'))).toEqual([]);
  });

  it('a short token placed where the parse fails stays out of every research-side log argument, and reaches the control message', async () => {
    // V8's parse message quotes only ~10 characters past the error position, so the long token above never
    // appears in one. This one (<= 10 characters) sits exactly at the failure, inside the quoted window.
    const SHORT = 'QZXWVUTSR1';
    const badShort = `{"seq": ${SHORT}`;
    const post = (url) =>
      fetch(`${app.url}${url}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: badShort,
      });
    const research = spyLogs();
    expect((await post('/api/research/ticks')).status).toBe(400);
    await new Promise((r) => setTimeout(r, 50));
    expect(lines(research).filter((l) => l.includes(SHORT))).toEqual([]);
    const control = spyLogs();
    expect((await post('/api/probe-not-research')).status).toBe(400);
    await new Promise((r) => setTimeout(r, 50));
    expect(lines(control).some((l) => l.includes(SHORT))).toBe(true);
  });

  it('the same malformed body to a mixed-case /API/RESEARCH/ticks leaves no timer line and no line with the token or path', async () => {
    const spies = spyLogs();
    const res = await send('/API/RESEARCH/ticks');
    expect(res.status).toBe(400);
    await new Promise((r) => setTimeout(r, 50));
    const all = lines(spies);
    expect(all.filter((l) => l.includes(TOKEN) || /\/api\/research/i.test(l))).toEqual([]);
  });

  it('control: the same body to a non-research mounted path is logged with its path and the token', async () => {
    const spies = spyLogs();
    const res = await send('/api/probe-not-research');
    expect(res.status).toBe(400);
    await new Promise((r) => setTimeout(r, 50));
    const all = lines(spies);
    expect(all.some((l) => l.includes('/api/probe-not-research'))).toBe(true);
    expect(all.some((l) => l.includes(TOKEN))).toBe(true);
  });
});

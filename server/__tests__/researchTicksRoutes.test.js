// server/__tests__/researchTicksRoutes.test.js — spec §7.2, §7.5, §7.14 (B1 PR 2, Task 6; plan calls 3 and 6)
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import http from 'http';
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
    // The other member's session is ended too, so every kind of their row is there for a delete that over-reaches.
    expect(
      (await post('/ticks', other, { sessionId: o.body.sessionId, ticks: [tick(1)], finalSeq: 1 }))
        .status
    ).toBe(204);
    // Controls: every kind of row the withdrawal must delete exists before it.
    expect(countsFor(myKey)).toEqual({ ticks: 3, ends: 1, sessions: 2 });
    expect(countsFor(otherKey)).toEqual({ ticks: 1, ends: 1, sessions: 1 });

    const w = await post('/consent/withdraw', me);
    expect(w.status).toBe(200);
    expect(w.body.state).toBe('withdrawn');
    expect(countsFor(myKey)).toEqual({ ticks: 0, ends: 0, sessions: 0 });
    expect(countsFor(otherKey)).toEqual({ ticks: 1, ends: 1, sessions: 1 });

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

    // toEqual, not toStrictEqual, and enough: vitest's toEqual differs only on undefined-valued keys and on
    // prototypes of the same class name. It already refuses an Error in place of a plain object, and pino writes no
    // undefined key, so no logged line could pass one and fail the other.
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

describe('no route logs a request body or a parse message (§C268; research paths leave no line, spec §7.14)', () => {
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

  it('a short token placed where the parse fails stays out of every log argument, on a research path and on another', async () => {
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
    const other = spyLogs();
    expect((await post('/api/probe-not-research')).status).toBe(400);
    await new Promise((r) => setTimeout(r, 50));
    expect(lines(other).filter((l) => l.includes(SHORT))).toEqual([]);
  });

  it('the same malformed body to a mixed-case /API/RESEARCH/ticks leaves no timer line and no line with the token or path', async () => {
    const spies = spyLogs();
    const res = await send('/API/RESEARCH/ticks');
    expect(res.status).toBe(400);
    await new Promise((r) => setTimeout(r, 50));
    const all = lines(spies);
    expect(all.filter((l) => l.includes(TOKEN) || /\/api\/research/i.test(l))).toEqual([]);
  });

  it('the same body to a non-research path is logged with its path and parse kind, and without the token (§C268)', async () => {
    const spies = spyLogs();
    const res = await send('/api/probe-not-research');
    expect(res.status).toBe(400);
    await new Promise((r) => setTimeout(r, 50));
    const all = lines(spies);
    expect(all.some((l) => l.includes('/api/probe-not-research'))).toBe(true);
    expect(all.filter((l) => l.includes(TOKEN))).toEqual([]);
    // Control for every research-path "no line" assertion above: after the same wait, the request timer's
    // close-time line for this path has landed, so the wait is long enough for the line a research path must not
    // write. (The error handler's line above is written before the answer, so it cannot show this.)
    expect(
      spies.info.mock.calls.some(
        ([fields, msg]) => msg === 'request' && fields && fields.path === '/api/probe-not-research'
      )
    ).toBe(true);
  });

  // Both tokens in one body: the long one where only err.body can carry it, the short one exactly where the parse
  // fails, inside the window V8's message quotes.
  const SHORT = 'QZXWVUTSR1';
  const BOTH = `{"note": "${TOKEN}", "seq": ${SHORT}`;

  it('control: the error the handler receives carries both tokens (the body in err.body, the short one in its message)', async () => {
    const express = require('express');
    let seen;
    const probe = express();
    probe.use(express.json({ limit: '1mb', inflate: false }));
    probe.use((err, req, res, _next) => {
      seen = err;
      res.status(400).end();
    });
    const server = await new Promise((resolve) => {
      const srv = probe.listen(0, '127.0.0.1', () => resolve(srv));
    });
    try {
      const { port } = server.address();
      await fetch(`http://127.0.0.1:${port}/api/anything`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: BOTH,
      });
    } finally {
      await new Promise((r) => server.close(r));
    }
    expect(seen.type).toBe('entity.parse.failed');
    expect(seen.body).toContain(TOKEN);
    expect(seen.message).toContain(SHORT);
  });

  it('every route index.js mounts: a malformed body leaves neither token in any log line, and each request reaches the error handler once (§C268)', async () => {
    // The same router objects index.js mounts: routes/apiMounts.js, then views.js at '/' (the route census walks
    // them too, and fails on a nested router or a non-string path, so this list is every route). The body parsers
    // run before any router, so no route handler runs: each request ends in the error handler with its own path.
    const { API_MOUNTS } = require('../routes/apiMounts');
    const views = require('../routes/views');
    const { isResearchPath } = require('../lib/researchLogRules');
    const routes = [];
    for (const { prefix, router } of [...API_MOUNTS, { prefix: '', router: views }]) {
      for (const layer of router.stack) {
        if (!layer.route || typeof layer.route.path !== 'string') continue;
        const full = prefix + (layer.route.path === '/' ? '' : layer.route.path) || '/';
        const concrete = full.replace(/:[A-Za-z_$][\w$]*/g, 'p1');
        for (const method of Object.keys(layer.route.methods)) {
          if (method !== '_all') routes.push({ method: method.toUpperCase(), path: concrete });
        }
      }
    }
    expect(routes.length).toBeGreaterThan(200);
    expect(routes.some((r) => isResearchPath(r.path))).toBe(true);

    const { port } = new URL(app.url);
    const sendRaw = (method, urlPath) =>
      new Promise((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port,
            method,
            path: urlPath,
            headers: {
              'content-type': 'application/json',
              'content-length': Buffer.byteLength(BOTH),
            },
          },
          (res) => {
            res.resume();
            res.on('end', () => resolve(res.statusCode));
          }
        );
        req.on('error', reject);
        req.end(BOTH);
      });

    const spies = spyLogs();
    const notParseError = [];
    for (const r of routes) {
      const status = await sendRaw(r.method, r.path);
      if (status !== 400) notParseError.push(`${r.method} ${r.path} -> ${status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(notParseError).toEqual([]);
    expect(lines(spies).filter((l) => l.includes(TOKEN) || l.includes(SHORT))).toEqual([]);
    const errorLines = spies.error.mock.calls.filter(
      (args) => args[1] === 'Unhandled request error'
    );
    expect(errorLines.map((args) => args[0])).toEqual(
      routes.map((r) => ({
        method: r.method,
        ...(isResearchPath(r.path) ? {} : { path: r.path }),
        errType: 'entity.parse.failed',
        errorCode: undefined,
        status: 400,
      }))
    );
  });
});

describe('§C273: a numeric sub is one caller on every research route', () => {
  const jwt = require('jsonwebtoken');
  /** A cookie whose token carries `sub` exactly as given, of any JSON type: cookieFor insists on a string. */
  const subCookie = (sub) =>
    `auth_token=${jwt.sign(
      { sub, username: 'test-editor', name: 'Test Editor', avatar: '', role: 'editor', books: [] },
      process.env.JWT_SECRET,
      { issuer: 'namsbokasafn-pipeline', expiresIn: '1h' }
    )}`;
  const sessionBody = { page: 'segment-editor', book: STUDY_BOOK };

  it('the number finds the member the string finds: consent, session, ticks and withdrawal, keyed by value', async () => {
    researchConsentText._setTestApprovedTexts([V1]);
    makeUser('93101');
    const asString = cookieFor({ providerId: '93101' });
    const asNumber = subCookie(93101);

    // GET /consent: both tokens read one decision state.
    const before = await call('GET', '/consent', { cookie: asNumber });
    expect(before.status).toBe(200);
    expect(before.body).toEqual((await call('GET', '/consent', { cookie: asString })).body);

    // POST /consent with the string token mints the key; the numeric token then reads that consent.
    expect((await consentThroughRoute(asString)).status).toBe(200);
    const key = keyOf('93101');
    expect(typeof key).toBe('string');
    const consented = await call('GET', '/consent', { cookie: asNumber });
    expect(consented.body.state).toBe('consented');
    expect(consented.body).toEqual((await call('GET', '/consent', { cookie: asString })).body);

    // POST /session and /ticks with the numeric token: stored under the string token's key, and the string token
    // continues the same session, so the two tokens are one caller.
    const s = await post('/session', asNumber, sessionBody);
    expect(s.body).toMatchObject({ capture: true });
    expect(
      (await post('/ticks', asNumber, { sessionId: s.body.sessionId, ticks: [tick(1)] })).status
    ).toBe(204);
    expect(
      (
        await post('/ticks', asString, {
          sessionId: s.body.sessionId,
          ticks: [tick(2)],
          finalSeq: 2,
        })
      ).status
    ).toBe(204);
    expect(ticksOf(s.body.sessionId).map((r) => [r.seq, r.editor_key])).toEqual([
      [1, key],
      [2, key],
    ]);
    expect(countsFor(key)).toEqual({ ticks: 2, ends: 1, sessions: 1 });

    // POST /consent/withdraw with the numeric token ends the string token's interval and deletes its rows.
    const w = await post('/consent/withdraw', asNumber);
    expect(w.status).toBe(200);
    expect(w.body.state).toBe('withdrawn');
    expect(countsFor(key)).toEqual({ ticks: 0, ends: 0, sessions: 0 });

    // POST /consent with the numeric token records a decision too.
    const again = await consentThroughRoute(asNumber);
    expect(again.status).toBe(200);
    expect(again.body.state).toBe('consented');
  });

  // Controls: a number that names no member, and subs that are neither a string nor a whole number, are refused alike
  // on every route: a visitor's 403 on the consent routes and the one refusal on the session and tick routes.
  it.each([
    ['a number no member has', 93199],
    ['a fraction', 93101.5],
    ['a boolean', true],
    ['an object', { id: '93101' }],
  ])('%s is a visitor on every research route', async (_name, sub) => {
    researchConsentText._setTestApprovedTexts([V1]);
    if (!userService.findByProviderId('93101')) makeUser('93101');
    const cookie = subCookie(sub);
    const visitor = { error: 'Visitor', visitor: true };
    const get = await call('GET', '/consent', { cookie });
    expect([get.status, get.body]).toEqual([403, expect.objectContaining(visitor)]);
    const decide = await consentThroughRoute(cookie);
    expect([decide.status, decide.body]).toEqual([403, expect.objectContaining(visitor)]);
    const withdraw = await post('/consent/withdraw', cookie);
    expect([withdraw.status, withdraw.body]).toEqual([403, expect.objectContaining(visitor)]);
    const s = await post('/session', cookie, sessionBody);
    expect(s.body).toEqual({ capture: false, retryMs: B1_PARAMS.SESSION_RETRY_MS });
    const t = await post('/ticks', cookie, { sessionId: 'a'.repeat(32), ticks: [tick(1)] });
    expect(t.body).toEqual({ capture: false });
  });
});

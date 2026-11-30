// server/__tests__/activityTicks.test.js — the tick client (B1 spec §7.3, §7.4, §7.8; plan Task 11, calls 3–5)
/**
 * Runs public/js/activity-ticks.js as written, in a vm context with fakes for document, window,
 * performance.now, Date.now, localStorage, fetch, navigator.sendBeacon and a manual scheduler. The
 * fake monotonic clock moves in binary fractions (…​.25, …​.5), so a duration the script forgets to
 * round reaches the wire as a fraction and the contract test against the real
 * researchTicks.validateRecord sees it.
 *
 * Two tabs are two vm contexts sharing one local storage, one clock and one scheduler. `UI` is
 * declared as a top-level `const` in the context, as ui-strings.js declares it in the page (it is
 * not a property of window), with a sentinel in place of the Icelandic wording Task 13 adds.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Never let anything here open a real handle under pipeline-output/ (as researchTicksIngest.test.js).
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'activity-ticks-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-activity-ticks';

const researchTicks = require('../services/researchTicks');
const { B1_PARAMS } = require('../lib/b1Params');

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(here, '..', 'public', 'js', 'activity-ticks.js');

const SESSION_URL = '/api/research/session';
const TICKS_URL = '/api/research/ticks';
const PREFIX = 'research-ticks:';
const CAPTURE_LINE = 'CAPTURE-LINE-SENTINEL';
const ACTIVITY = ['keydown', 'mousedown', 'wheel', 'scroll', 'input', 'touchstart'];
const CONTEXT = Object.freeze({
  chapter: 3,
  moduleId: 'm68664',
  segmentId: 'm68664:para:fs-idm1',
  occurrence: 0,
});
/** Small limits, so a test runs in few steps. Each capture answer may override them. */
const LIMITS = Object.freeze({
  tickMs: 5000,
  idleCapMs: 60000,
  retryMs: 30000,
  queueMax: 50,
  beaconMaxBytes: 4000,
  prevSessionsMax: 3,
});
const REFUSAL = Object.freeze({ status: 200, body: { capture: false, retryMs: 30000 } });

const flush = () => new Promise((resolve) => setImmediate(resolve));

function memoryStorage() {
  const map = new Map();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(String(k), String(v)),
    removeItem: (k) => void map.delete(k),
  };
}

function throwingStorage() {
  const boom = () => {
    throw new Error('SecurityError: storage is disabled');
  };
  return {
    get length() {
      return boom();
    },
    key: boom,
    getItem: boom,
    setItem: boom,
    removeItem: boom,
  };
}

function element(tagName) {
  return {
    tagName,
    hidden: false,
    href: undefined,
    children: [],
    text: '',
    get textContent() {
      return this.text + this.children.map((c) => c.textContent).join('');
    },
    set textContent(v) {
      this.text = String(v);
      this.children = [];
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
  };
}

function eventTarget(target) {
  const listeners = [];
  target.listeners = listeners;
  target.addEventListener = (type, fn, options) => listeners.push({ type, fn, options });
  target.removeEventListener = (type, fn) => {
    const i = listeners.findIndex((l) => l.type === type && l.fn === fn);
    if (i >= 0) listeners.splice(i, 1);
  };
  target.dispatch = (type, props = {}) => {
    const event = { type, isTrusted: true, ...props };
    for (const l of listeners.filter((x) => x.type === type)) l.fn(event);
  };
  return target;
}

function response({ status, body }) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => {
      if (body === undefined) throw new SyntaxError('Unexpected end of JSON input');
      return body;
    },
  };
}

function makeWorld({ storage = memoryStorage() } = {}) {
  const clock = { perf: 1000.25, wall: Date.UTC(2026, 10, 29, 12) };
  const timers = [];
  const requests = [];
  let nextTimer = 1;
  let nextSession = 0;

  const schedule = (fn, ms, every) => {
    const id = nextTimer++;
    timers.push({ id, at: clock.perf + Math.max(0, Number(ms) || 0), fn, every });
    return id;
  };
  const cancel = (id) => {
    const i = timers.findIndex((t) => t.id === id);
    if (i >= 0) timers.splice(i, 1);
  };

  const world = {
    clock,
    storage,
    requests,
    timers: {
      setTimeout: (fn, ms) => schedule(fn, ms, null),
      setInterval: (fn, ms) => schedule(fn, ms, Number(ms)),
      clearTimeout: cancel,
      clearInterval: cancel,
    },
    newSessionId: () => (++nextSession).toString(16).padStart(32, '0'),
    capture: (over = {}) => ({
      status: 200,
      body: { capture: true, sessionId: world.newSessionId(), ...LIMITS, ack: [], ...over },
    }),
    // The server: replace either to change its answer. Throwing is a network failure.
    answerSession: () => world.capture(),
    answerTicks: () => ({ status: 204 }),
    /** Time passing while the page's thread is blocked: no timer fires. */
    pass(ms) {
      clock.perf += ms;
      clock.wall += ms;
    },
    async advance(ms) {
      const target = clock.perf + ms;
      for (;;) {
        const due = timers
          .filter((t) => t.at <= target)
          .sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        if (due.at > clock.perf) world.pass(due.at - clock.perf);
        if (due.every) due.at = clock.perf + due.every;
        else cancel(due.id);
        due.fn();
        await flush();
      }
      world.pass(Math.max(0, target - clock.perf));
      await flush();
    },
  };

  async function serve(tab, url, init) {
    const body = JSON.parse(init.body);
    requests.push({ tab: tab.name, url, body, init });
    const answer =
      url === SESSION_URL ? world.answerSession(body, tab) : world.answerTicks(body, tab);
    return response(await answer);
  }

  world.tab = (name = 'A', options = {}) => {
    const line = element('span');
    line.hidden = true;
    let lineInPage = options.line !== false; // `line: false`: a page without #research-capture-line
    const document = eventTarget({
      visibilityState: 'visible',
      focused: true,
      hasFocus() {
        return this.focused;
      },
      getElementById: (id) => (id === 'research-capture-line' && lineInPage ? line : null),
      createElement: (tagName) => element(tagName),
    });
    const window = eventTarget({});
    const beacons = [];
    const navigator = {
      sendBeacon:
        options.sendBeacon ||
        ((url, blob) => {
          beacons.push({ url, blob });
          return true;
        }),
    };
    const tab = { name, line, document, window, beacons };
    const context = vm.createContext({
      window,
      document,
      navigator,
      performance: { now: () => clock.perf },
      localStorage: options.storage || storage,
      fetch: options.fetch || ((url, init) => serve(tab, url, init)),
      Blob,
      ...world.timers,
      wallNow: () => Math.floor(clock.wall),
    });
    vm.runInContext('Date.now = () => wallNow();', context);
    // `ui: false` declares no UI; an object declares that UI in place of the sentinel's.
    if (options.ui !== false) {
      const ui =
        options.ui === undefined ? { research: { captureLine: CAPTURE_LINE } } : options.ui;
      vm.runInContext(`const UI = ${JSON.stringify(ui)};`, context);
    }
    vm.runInContext(fs.readFileSync(SCRIPT, 'utf8'), context, { filename: 'activity-ticks.js' });
    tab.context = context; // the tab's globals, for a test that swaps one (a clock that throws)
    tab.api = window.ActivityTicks;
    tab.start = (over = {}) =>
      tab.api.start({
        page: 'segment-editor',
        book: 'efnafraedi-2e',
        getContext: () => ({ ...CONTEXT }),
        ...over,
      });
    tab.hide = () => {
      document.visibilityState = 'hidden';
      document.dispatch('visibilitychange');
      document.focused = false;
      window.dispatch('blur');
    };
    tab.show = () => {
      document.visibilityState = 'visible';
      document.focused = true;
      document.dispatch('visibilitychange');
      window.dispatch('focus');
    };
    tab.act = (type = 'keydown', isTrusted = true) => document.dispatch(type, { isTrusted });
    tab.pagehide = (persisted = false) => window.dispatch('pagehide', { persisted });
    tab.pageshow = (persisted) => window.dispatch('pageshow', { persisted });
    tab.removeLine = () => {
      lineInPage = false;
    };
    return tab;
  };

  return world;
}

const requestsTo = (world, url, tab) =>
  world.requests.filter((r) => r.url === url && (!tab || r.tab === tab));
const sessionRequests = (world, tab) => requestsTo(world, SESSION_URL, tab);
const tickPosts = (world, tab) => requestsTo(world, TICKS_URL, tab);
const lastPost = (world) => tickPosts(world).at(-1);
const sentRecords = (world, tab) => tickPosts(world, tab).flatMap((p) => p.body.ticks);
const seqs = (records) => records.map((r) => r.seq);
const entry = (world, id) => JSON.parse(world.storage.getItem(PREFIX + id));
const headerOf = (init, name) =>
  Object.entries(init.headers || {}).find(([k]) => k.toLowerCase() === name)?.[1];
const beaconBodies = (tab) =>
  Promise.all(
    tab.beacons.map(async ({ url, blob }) => ({
      url,
      type: blob.type,
      size: blob.size,
      body: JSON.parse(await blob.text()),
    }))
  );

describe('activity-ticks.js: the session (§7.2, §7.3)', () => {
  it('asks for a session with page, book and prevSessions; on capture false nothing ticks and the line stays hidden', async () => {
    const world = makeWorld();
    world.answerSession = () => REFUSAL;
    const tab = world.tab();
    tab.start();
    await flush();

    const [request, ...more] = sessionRequests(world);
    expect(more).toEqual([]);
    expect(request.init.method).toBe('POST');
    expect(headerOf(request.init, 'content-type')).toBe('application/json');
    expect(request.body).toEqual({
      page: 'segment-editor',
      book: 'efnafraedi-2e',
      prevSessions: [],
    });

    for (const type of ACTIVITY) tab.act(type);
    await world.advance(25000);
    expect(tickPosts(world)).toEqual([]);
    expect(tab.line.hidden).toBe(true);
    expect(tab.api.sessionId()).toBe(null);
  });

  it('retries the session every retryMs while visible', async () => {
    const world = makeWorld();
    world.answerSession = () => REFUSAL;
    const tab = world.tab();
    tab.start();
    await flush();
    expect(sessionRequests(world)).toHaveLength(1);

    await world.advance(29999);
    expect(sessionRequests(world)).toHaveLength(1);
    await world.advance(1);
    expect(sessionRequests(world)).toHaveLength(2);

    tab.hide();
    await world.advance(30000 * 4);
    expect(sessionRequests(world)).toHaveLength(2); // never while hidden
    tab.show();
    await flush();
    expect(sessionRequests(world)).toHaveLength(3); // the retry that fell due while hidden goes at once

    world.answerSession = () => world.capture();
    await world.advance(30000);
    expect(sessionRequests(world)).toHaveLength(4);
    expect(tab.line.hidden).toBe(false);
    await world.advance(30000 * 2);
    expect(sessionRequests(world)).toHaveLength(4); // a capturing page asks no more
  });

  it('a failed session request with no retryMs known is asked again at the next activity or return to visible, once per burst, backing off by doubling, never in a loop', async () => {
    const failures = [
      [
        'a rejected fetch',
        () => {
          throw new TypeError('Failed to fetch');
        },
      ],
      ['a 500', () => ({ status: 500 })],
      ['a 429', () => ({ status: 429 })],
      ['a 200 with an unparseable body', () => ({ status: 200 })],
    ];
    for (const [name, fail] of failures) {
      const world = makeWorld();
      world.answerSession = fail;
      const tab = world.tab();
      tab.start();
      await flush();
      expect(sessionRequests(world), name).toHaveLength(1);

      // With no event nothing asks again, however long: no constant, no timer, no loop.
      await world.advance(600000);
      expect(sessionRequests(world), name).toHaveLength(1);
      tab.act('keydown', false); // an untrusted event is not activity
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(1);

      // The next activity asks again, once for a burst of events.
      tab.act('keydown');
      tab.act('scroll');
      tab.act('mousedown');
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(2);
      tab.act('wheel'); // it failed again: the next retry waits for the 2nd event after the failure (plan Task 11: the doubling retry)
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(2);
      tab.act('wheel');
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(3);

      // An activity and a return to visible before the request goes: one request, whichever came first.
      tab.act('keydown');
      tab.hide();
      tab.show();
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(4);
      tab.hide(); // a return to visible alone asks too
      tab.show();
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(5);

      // An activity, then hidden before the request goes (a tab-switch shortcut's keydown): nothing asks
      // while hidden, and the return to visible asks once.
      tab.act('keydown');
      tab.hide();
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(5);
      tab.show();
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(6);

      // A capture answer: ticking starts, activity asks for no more sessions, and it counts again.
      world.answerSession = () => world.capture();
      tab.hide(); // the backoff has grown past one event, so a return to visible is the quick way to ask
      tab.show();
      await world.advance(0);
      expect(sessionRequests(world), name).toHaveLength(7);
      expect(tab.api.sessionId(), name).not.toBe(null);
      for (const type of ACTIVITY) tab.act(type);
      await world.advance(5000);
      expect(sessionRequests(world), name).toHaveLength(7);
      expect(sentRecords(world), name).toEqual([
        expect.objectContaining({ seq: 1, acts: ACTIVITY.length }),
      ]);
    }
  });

  it('with every session request failing, 100 activity events make at most ceil(log2 100) + 1 session requests, and the first activity after the first failure still retries', async () => {
    const world = makeWorld();
    world.answerSession = () => ({ status: 500 });
    const tab = world.tab();
    tab.start();
    await flush();
    expect(sessionRequests(world)).toHaveLength(1);
    tab.act('keydown'); // the 1st event after the first failure retries (the M-1 behaviour)
    await world.advance(0);
    expect(sessionRequests(world)).toHaveLength(2);
    for (let i = 0; i < 99; i += 1) {
      tab.act('scroll');
      await world.advance(0);
    }
    expect(sessionRequests(world).length).toBeLessThanOrEqual(Math.ceil(Math.log2(100)) + 1);
    expect(sessionRequests(world).length).toBeGreaterThan(2); // a control: it does keep retrying
  });

  it('a successful answer resets the retry count: the next failure retries at the first activity again', async () => {
    const world = makeWorld();
    world.answerSession = () => ({ status: 500 });
    const tab = world.tab();
    tab.start();
    await flush();
    // Fail three retries in a row: the count has grown (the next wait needs 8 events).
    const events = async (n) => {
      for (let i = 0; i < n; i += 1) {
        tab.act('scroll');
        await world.advance(0);
      }
    };
    await events(1);
    await events(2);
    await events(4);
    const before = sessionRequests(world).length;
    expect(before).toBe(4);
    await events(7);
    expect(sessionRequests(world)).toHaveLength(before); // not yet: 8 are needed
    // An answer with no capture and no retryMs is a successful answer: it resets the count.
    world.answerSession = () => ({ status: 200, body: { capture: false } });
    await events(1);
    expect(sessionRequests(world)).toHaveLength(before + 1); // the 8th event
    world.answerSession = () => ({ status: 500 });
    await events(1); // the success reset the count, so this asks again...
    expect(sessionRequests(world)).toHaveLength(before + 2);
    await events(1); // ...and, the answer having failed, the failure count restarts at one event
    expect(sessionRequests(world)).toHaveLength(before + 3);
  });

  it('with retryMs known from an earlier answer, a failed session request is asked again every retryMs, and activity does not ask', async () => {
    const world = makeWorld();
    world.answerSession = () => REFUSAL; // retryMs: 30000
    const tab = world.tab();
    tab.start();
    await flush();
    world.answerSession = () => ({ status: 502 });
    await world.advance(30000);
    expect(sessionRequests(world)).toHaveLength(2);

    tab.act('keydown');
    await world.advance(0);
    expect(sessionRequests(world)).toHaveLength(2);
    await world.advance(29999);
    expect(sessionRequests(world)).toHaveLength(2);
    await world.advance(1);
    expect(sessionRequests(world)).toHaveLength(3);
  });

  it('shows the consent line, a link to /research reading UI.research.captureLine (§7.8)', async () => {
    const world = makeWorld();
    const tab = world.tab();
    expect(tab.line.hidden).toBe(true);
    tab.start();
    await flush();
    expect(tab.line.hidden).toBe(false);
    expect(tab.line.children).toHaveLength(1);
    const [link] = tab.line.children;
    expect(link.tagName.toLowerCase()).toBe('a');
    expect(link.href).toBe('/research');
    // Without one, a GET /research would carry the editor's page as its referer into the access log, showing that
    // capture was on for that editor; the server's helmet default is not relied on.
    expect(link.rel).toBe('noreferrer');
    expect(link.textContent).toBe(CAPTURE_LINE);
    expect(tab.api.sessionId()).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('activity-ticks.js: no capture where the consent line cannot be shown (§7.8, B-6)', () => {
  const NO_LINE = [
    ['the page has no #research-capture-line', { line: false }],
    ['UI is not defined', { ui: false }],
    ['UI.research.captureLine is missing', { ui: { research: {} } }],
    ['UI.research.captureLine is empty', { ui: { research: { captureLine: '' } } }],
  ];
  for (const [label, options] of NO_LINE) {
    it(`${label}: start() never throws, asks for no session and ticks nothing, through activity, an away, a restore and time`, async () => {
      const world = makeWorld();
      const tab = world.tab('A', options);
      expect(() => tab.start()).not.toThrow();
      await flush();
      for (const type of ACTIVITY) tab.act(type);
      tab.hide();
      tab.show();
      tab.pagehide(true);
      tab.pageshow(true);
      await world.advance(5 * LIMITS.retryMs);
      expect(tab.api.modal('other', () => 'v')).toBe('v');
      expect(world.requests).toEqual([]);
      expect(tab.beacons).toEqual([]);
      expect(tab.api.sessionId()).toBe(null);
      expect(tab.line.hidden).toBe(true);
    });
  }

  it('control: the same page with the line and its text asks for a session and captures', async () => {
    const world = makeWorld();
    const tab = world.tab('A');
    tab.start();
    await flush();
    expect(sessionRequests(world)).toHaveLength(1);
    expect(tab.api.sessionId()).toMatch(/^[0-9a-f]{32}$/);
    await world.advance(LIMITS.tickMs);
    expect(seqs(sentRecords(world))).toEqual([1]);
  });

  it('a start() that finds the line gone ends a running session as stop() does and asks for no new one', async () => {
    const world = makeWorld();
    const tab = world.tab('A');
    tab.start();
    await flush();
    const id = tab.api.sessionId();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    tab.removeLine();
    tab.start({ book: 'liffraedi-2e' });
    await flush();
    expect(tab.api.sessionId()).toBe(null);
    expect(entry(world, id)).toMatchObject({ ended: true });
    const bodies = await beaconBodies(tab);
    expect(bodies.at(-1).body).toMatchObject({ sessionId: id, finalSeq: expect.any(Number) });
    await world.advance(5 * LIMITS.retryMs);
    expect(sessionRequests(world)).toHaveLength(1);
    expect(tickPosts(world)).toEqual([]);
  });

  // The line is checked wherever a session is asked for or begun, not only in start(): a retry, a back-forward-cache
  // restore and an answer that arrives late all reach requestSession() or begin() without passing start() again.
  it('a retry after the line went asks for nothing, and nothing ticks', async () => {
    const world = makeWorld();
    world.answerSession = () => REFUSAL; // retryMs 30000
    const a = world.tab('A');
    const b = world.tab('B'); // the control: its line stays, so its retry asks and it captures
    a.start();
    b.start();
    await flush();
    a.removeLine();
    world.answerSession = () => world.capture();
    await world.advance(LIMITS.retryMs + LIMITS.tickMs);
    expect(sessionRequests(world, 'A')).toHaveLength(1);
    expect(tickPosts(world, 'A')).toEqual([]);
    expect(a.api.sessionId()).toBe(null);
    expect(sessionRequests(world, 'B')).toHaveLength(2); // control
    expect(b.api.sessionId()).not.toBe(null);
    expect(tickPosts(world, 'B').length).toBeGreaterThan(0);
  });

  it('a capture answer that arrives after the line went is ended at once and never used', async () => {
    const world = makeWorld();
    let release;
    world.answerSession = () => new Promise((resolve) => (release = resolve));
    const tab = world.tab('A');
    tab.start();
    await flush();
    tab.removeLine();
    const late = world.capture();
    release(late);
    await flush();
    expect(tab.api.sessionId()).toBe(null);
    expect(entry(world, late.body.sessionId)).toEqual({
      seq: 0,
      startMs: expect.any(Number),
      ended: true,
    });
    await world.advance(5 * LIMITS.tickMs);
    expect(tickPosts(world)).toEqual([]); // no interval was started: nothing ticked
    expect(sessionRequests(world)).toHaveLength(1); // and it asks for no other
  });

  it('a back-forward-cache restore after the line went asks for nothing', async () => {
    const world = makeWorld();
    const a = world.tab('A');
    const b = world.tab('B'); // the control: its restore asks again
    a.start();
    b.start();
    await flush();
    await world.advance(LIMITS.tickMs);
    a.pagehide(true);
    b.pagehide(true);
    a.removeLine();
    a.pageshow(true);
    b.pageshow(true);
    await world.advance(LIMITS.tickMs);
    expect(sessionRequests(world, 'A')).toHaveLength(1);
    expect(a.api.sessionId()).toBe(null);
    expect(sessionRequests(world, 'B')).toHaveLength(2); // control
  });

  // The tick timer enforces it too, while capturing: the client hides the line only in teardown, so a line that is
  // gone, hidden or detached during capture was taken away by something else, and nothing more may be captured.
  it.each([
    ['removed from the page', (tab) => tab.removeLine()],
    ['hidden', (tab) => (tab.line.hidden = true)],
    ['no longer connected', (tab) => (tab.line.isConnected = false)],
  ])(
    'the line %s while capturing: the next interval ends the session without recording the span since the last tick, and nothing more is sent',
    async (_label, takeAway) => {
      const world = makeWorld();
      world.answerTicks = () => ({ status: 500 }); // tick 1 stays queued, so the beacon must still carry it
      const tab = world.tab('A');
      tab.start();
      await flush();
      const id = tab.api.sessionId();
      await world.advance(LIMITS.tickMs);
      expect(seqs(sentRecords(world))).toEqual([1]); // control: it was capturing
      takeAway(tab);
      await world.advance(LIMITS.tickMs);
      expect(tickPosts(world)).toHaveLength(1); // no tick POST after the line went
      expect(tab.api.sessionId()).toBe(null);
      const bodies = await beaconBodies(tab);
      expect(bodies).toHaveLength(1);
      // The queued tick and finalSeq go by beacon; the span since the last tick, when the line may already have
      // been gone, is not recorded (design §7.3, §7.8, AMENDED 2026-11-30).
      expect(bodies[0].body).toEqual({
        sessionId: id,
        ticks: [expect.objectContaining({ seq: 1, kind: 'tick', durMs: LIMITS.tickMs })],
        finalSeq: 1,
      });
      expect(entry(world, id)).toMatchObject({ seq: 1, ended: true });
      await world.advance(5 * LIMITS.retryMs);
      expect(tickPosts(world)).toHaveLength(1);
      expect(tab.beacons).toHaveLength(1);
      expect(sessionRequests(world)).toHaveLength(1); // idle, as after stop(): it asks for nothing
    }
  );

  it('control: with the line left in place, ticking goes on', async () => {
    const world = makeWorld();
    const tab = world.tab('A');
    tab.start();
    await flush();
    await world.advance(3 * LIMITS.tickMs);
    expect(seqs(sentRecords(world))).toEqual([1, 2, 3]);
    expect(tab.api.sessionId()).not.toBe(null);
    expect(tab.line.hidden).toBe(false);
    expect(tab.beacons).toEqual([]);
  });
});

describe('activity-ticks.js: ticking (§7.3, §7.4)', () => {
  it('ticks every tickMs while visible, focused and not idle beyond idleCapMs, and resumes at the next activity', async () => {
    const world = makeWorld();
    world.answerSession = () => world.capture({ idleCapMs: 22000 });
    const tab = world.tab();
    tab.start();
    await flush();

    // The start is the activity baseline: ticks go until 22 s pass with no activity.
    await world.advance(25000);
    expect(seqs(sentRecords(world))).toEqual([1, 2, 3, 4]);
    expect(sentRecords(world).map((r) => r.idleMs)).toEqual([5000, 10000, 15000, 20000]);
    await world.advance(10000);
    expect(seqs(sentRecords(world))).toEqual([1, 2, 3, 4]); // idle beyond the cap: no tick

    await world.advance(3000.25);
    tab.act('keydown');
    await world.advance(1999.75);
    // It resumes at the activity, so the first tick counts from there, not from the last tick.
    expect(sentRecords(world).at(-1)).toMatchObject({
      seq: 5,
      kind: 'tick',
      durMs: 2000,
      idleMs: 2000,
      acts: 1,
    });

    tab.hide();
    await world.advance(10000);
    expect(seqs(sentRecords(world))).toEqual([1, 2, 3, 4, 5]); // hidden: no tick
    tab.show();
    await world.advance(5000);
    expect(seqs(sentRecords(world))).toEqual([1, 2, 3, 4, 5, 6]);

    tab.document.focused = false; // visible but not focused
    tab.window.dispatch('blur');
    await world.advance(10000);
    expect(seqs(sentRecords(world))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('durMs comes from performance.now, capped at tickMs; a Date.now jump changes only wallMs', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();

    await world.advance(5000);
    const [first] = sentRecords(world);
    expect(first.durMs).toBe(5000);
    expect(first.wallMs).toBe(Math.floor(world.clock.wall));

    world.clock.wall += 3600000; // the wall clock jumps an hour ahead; monotonic time does not
    await world.advance(5000);
    const second = sentRecords(world)[1];
    expect(second.durMs).toBe(5000);
    expect(second.wallMs - first.wallMs).toBe(3605000);

    world.clock.wall -= 7200000; // and two hours back
    await world.advance(5000);
    const third = sentRecords(world)[2];
    expect(third.durMs).toBe(5000);
    expect(third.wallMs - second.wallMs).toBe(-7195000);

    world.pass(12000.25); // a stalled thread: the next interval runs 17 s after the last tick
    await world.advance(0);
    const fourth = sentRecords(world)[3];
    expect(fourth.seq).toBe(4);
    expect(fourth.durMs).toBe(5000);
  });

  it('a return after being hidden carries awayMs and a capped durMs', async () => {
    const world = makeWorld();
    world.answerSession = () => world.capture({ idleCapMs: 1800000 });
    let segment = 'm68664:para:fs-idm1';
    const tab = world.tab();
    tab.start({ getContext: () => ({ ...CONTEXT, segmentId: segment }) });
    await flush();

    await world.advance(5000);
    expect(sentRecords(world)[0]).toMatchObject({ seq: 1, awayMs: null, sameSegment: null });

    await world.advance(1000);
    const hiddenAtWall = Math.floor(world.clock.wall);
    tab.hide(); // visibilitychange and blur: one away
    await world.advance(3 * 3600 * 1000);
    // The present second before the away is a partial tick, pushed as the page left (§7.3).
    expect(sentRecords(world)).toEqual([
      expect.objectContaining({ seq: 1, durMs: 5000 }),
      expect.objectContaining({
        seq: 2,
        kind: 'tick',
        durMs: 1000,
        awayMs: null,
        sameSegment: null,
        wallMs: hiddenAtWall,
      }),
    ]);
    tab.show();
    await world.advance(500.25);
    tab.act('mousedown'); // three hours idle: ticking resumes at this activity
    await world.advance(5000);
    const back = sentRecords(world)[2];
    expect(back).toMatchObject({ seq: 3, awayMs: 3 * 3600 * 1000, sameSegment: true, durMs: 3500 });
    expect(back.durMs).toBeLessThanOrEqual(5000);

    await world.advance(5000);
    expect(sentRecords(world)[3]).toMatchObject({ seq: 4, awayMs: null, sameSegment: null });

    // A short away to another segment, returning between two intervals. The partial tick carries the
    // segment the page left from; the first tick after the return carries the time away.
    await world.advance(1000);
    tab.hide();
    segment = 'm68664:para:fs-idm2';
    await world.advance(10000);
    tab.show();
    await world.advance(5000);
    expect(sentRecords(world).slice(4)).toEqual([
      expect.objectContaining({
        seq: 5,
        durMs: 2500,
        awayMs: null,
        segmentId: 'm68664:para:fs-idm1',
      }),
      expect.objectContaining({
        seq: 6,
        durMs: 2500,
        awayMs: 10000,
        sameSegment: false,
        segmentId: 'm68664:para:fs-idm2',
      }),
    ]);

    // Two aways between intervals: the partial tick before the second is the first tick after the
    // first return, so it carries that away; the next tick carries the second.
    await world.advance(500);
    tab.hide();
    await world.advance(2000);
    tab.show();
    await world.advance(1000);
    tab.hide();
    await world.advance(3000);
    tab.show();
    await world.advance(5000);
    expect(sentRecords(world).slice(6)).toEqual([
      expect.objectContaining({ seq: 7, durMs: 3000, awayMs: null }),
      expect.objectContaining({ seq: 8, durMs: 1000, awayMs: 2000, sameSegment: true }),
      expect.objectContaining({ seq: 9, durMs: 1000, awayMs: 3000, sameSegment: true }),
    ]);
  });

  it('a window blur alone is an away; an away while idle beyond idleCapMs records no partial tick', async () => {
    const world = makeWorld();
    world.answerSession = () => world.capture({ idleCapMs: 12000 });
    const tab = world.tab();
    tab.start();
    await flush();

    await world.advance(10000); // ticks 1 and 2; the start is the last activity
    await world.advance(4000); // 14 s since that activity: idle beyond the cap
    tab.hide();
    await world.advance(20000);
    expect(seqs(sentRecords(world))).toEqual([1, 2]); // the span before the away was idle: no tick

    tab.show();
    tab.act('keydown');
    await world.advance(5000);
    expect(sentRecords(world).at(-1)).toMatchObject({ seq: 3, awayMs: 20000 });

    // Control: present and not idle, a blur with the page still visible closes the span before it.
    await world.advance(1000); // tick 4
    await world.advance(1500.25);
    tab.document.focused = false;
    tab.window.dispatch('blur');
    await world.advance(10000);
    expect(sentRecords(world).slice(3)).toEqual([
      expect.objectContaining({ seq: 4, kind: 'tick', durMs: 5000 }),
      expect.objectContaining({ seq: 5, kind: 'tick', durMs: 1500, awayMs: null }),
    ]);
  });

  // Design §7.3, AMENDED 2026-11-30. The away is stamped at the first interval after it, up to tickMs late, so its
  // awayMs is short by at most tickMs.
  it.each([
    ['focus lost with no blur', (tab) => (tab.document.focused = false)],
    ['hidden with no visibilitychange', (tab) => (tab.document.visibilityState = 'hidden')],
  ])(
    'the tick timer notices an away no event announced (%s), so the first tick after the return carries awayMs',
    async (_label, leave) => {
      const world = makeWorld();
      const tab = world.tab();
      tab.start();
      await flush();
      await world.advance(LIMITS.tickMs); // tick 1
      await world.advance(1000);
      leave(tab);
      const away = 3 * LIMITS.tickMs;
      await world.advance(away); // past an interval, and no event
      tab.show();
      await world.advance(LIMITS.tickMs);

      const back = sentRecords(world).at(-1);
      expect(back).toMatchObject({ kind: 'tick', sameSegment: true });
      expect(back.awayMs).toBeGreaterThan(0);
      expect(back.awayMs).toBeGreaterThanOrEqual(away - LIMITS.tickMs);
      expect(back.awayMs).toBeLessThanOrEqual(away);
    }
  );

  it('an away the tick timer notices pushes no partial tick: time away never becomes a duration', async () => {
    // Design §7.3: time away never becomes a duration. The interval cannot tell when in the span since the last tick
    // the page left, so it pushes none of it; that span is never pushed later either. Up to one tickMs of present
    // time before an unannounced away goes unrecorded, the safe direction.
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();
    await world.advance(5000); // tick 1, at 5 s
    await world.advance(1000);
    tab.document.focused = false; // at 6 s, with no blur
    await world.advance(15000);
    tab.document.focused = true; // at 21 s, announced
    tab.window.dispatch('focus');
    await world.advance(9000); // to 30 s

    const records = sentRecords(world);
    // Present: 0–6 s and 21–30 s, 15 s in all.
    expect(records.reduce((sum, r) => sum + r.durMs, 0)).toBeLessThanOrEqual(15000);
    expect(records.map((r) => r.durMs)).toEqual([5000, 4000, 5000]);
    const back = records.find((r) => r.awayMs !== null);
    expect(back).toMatchObject({ seq: 2, durMs: 4000, sameSegment: true });
    expect(back.awayMs).toBeGreaterThan(0);
  });

  // Design §7.3, AMENDED 2026-11-30: with the span the timer drops go the acts counted in it, so a tick's acts counts
  // only events inside its own interval.
  it.each([
    ['a key in the dropped span is not counted', [5500], 0],
    ['control: a key after the return is counted', [5500, 22000], 1],
  ])(
    'an away the tick timer notices drops the acts of the span it drops (%s)',
    async (_label, keysAt, expectedActs) => {
      const world = makeWorld();
      const tab = world.tab();
      tab.start();
      await flush();
      const t0 = world.clock.perf;
      const elapsed = () => world.clock.perf - t0;
      /** Run to `ms` after the start, pressing a key at each of keysAt on the way. */
      const runTo = async (ms) => {
        for (const at of keysAt.filter((k) => k > elapsed() && k <= ms)) {
          await world.advance(at - elapsed());
          tab.act('keydown');
        }
        await world.advance(ms - elapsed());
      };
      await runTo(6000); // tick 1 at 5 s
      tab.document.focused = false; // at 6 s, with no blur
      await runTo(21000);
      tab.document.focused = true; // at 21 s, announced
      tab.window.dispatch('focus');
      await runTo(30000);

      const records = sentRecords(world);
      expect(records.map((r) => r.durMs)).toEqual([5000, 4000, 5000]); // as above
      expect(records[1]).toMatchObject({ seq: 2, acts: expectedActs });
      expect(records[1].awayMs).toBeGreaterThan(0);
    }
  );

  // Design §7.3, AMENDED 2026-11-30: time before first use is not an interruption, for example a glossary page
  // opened in a background tab. Active time is unaffected: durMs is asserted beside the two nulls.
  const STARTS_AWAY = [
    [
      'started hidden',
      (tab) => {
        tab.document.visibilityState = 'hidden';
        tab.document.focused = false;
      },
    ],
    ['started visible but unfocused', (tab) => (tab.document.focused = false)],
  ];

  it.each(STARTS_AWAY)(
    'a page that %s records no awayMs and no sameSegment on its first return; a later away does',
    async (_label, setUp) => {
      const world = makeWorld();
      const tab = world.tab();
      setUp(tab);
      tab.start();
      await flush();
      await world.advance(3600e3); // an hour in the background before first use
      tab.show();
      tab.act('keydown');
      await world.advance(LIMITS.tickMs);
      expect(sentRecords(world)).toEqual([
        expect.objectContaining({
          seq: 1,
          kind: 'tick',
          durMs: LIMITS.tickMs,
          acts: 1,
          awayMs: null,
          sameSegment: null,
        }),
      ]);

      // Control: an away after first use is an interruption, and carries its awayMs.
      await world.advance(1000);
      tab.hide();
      await world.advance(10000);
      tab.show();
      await world.advance(LIMITS.tickMs);
      expect(sentRecords(world).at(-1)).toMatchObject({
        kind: 'tick',
        awayMs: 10000,
        sameSegment: true,
      });
    }
  );

  it.each(STARTS_AWAY)(
    'a page that %s and returns with no event: the return the tick timer notices carries no awayMs either',
    async (_label, setUp) => {
      const world = makeWorld();
      world.answerSession = () => world.capture({ idleCapMs: 600000 });
      const tab = world.tab();
      setUp(tab);
      tab.start();
      await flush();
      await world.advance(30000); // in the background before first use
      tab.document.visibilityState = 'visible'; // back, with no visibilitychange and no focus event
      tab.document.focused = true;
      await world.advance(2 * LIMITS.tickMs);
      // The interval notices the return and ticks from it (a 0 ms tick at that moment), then a full tick.
      expect(sentRecords(world)).toEqual([
        expect.objectContaining({ seq: 1, durMs: 0, awayMs: null, sameSegment: null }),
        expect.objectContaining({ seq: 2, durMs: LIMITS.tickMs, awayMs: null, sameSegment: null }),
      ]);

      // Control: a later away and return, both unannounced, carry their awayMs.
      tab.document.focused = false;
      await world.advance(2 * LIMITS.tickMs);
      tab.document.focused = true;
      await world.advance(LIMITS.tickMs);
      expect(sentRecords(world).at(-1)).toMatchObject({ awayMs: 10000, sameSegment: true });
    }
  );

  it('each trusted keydown, mousedown, wheel, scroll, input and touchstart counts, heard in the capture phase', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();

    for (const type of ACTIVITY) {
      const heard = tab.document.listeners.filter((l) => l.type === type);
      expect(heard, type).toHaveLength(1);
      const { options } = heard[0];
      expect(options === true || options?.capture === true, `${type} in the capture phase`).toBe(
        true
      );
      expect(options?.passive, `${type} is passive: it never delays the page`).toBe(true);
    }
    expect(tab.window.listeners.filter((l) => ACTIVITY.includes(l.type))).toEqual([]);

    await world.advance(1000);
    for (const type of ACTIVITY) tab.act(type);
    await world.advance(4000);
    expect(sentRecords(world)[0]).toMatchObject({ seq: 1, acts: 6, idleMs: 4000 });
    await world.advance(5000);
    expect(sentRecords(world)[1]).toMatchObject({ seq: 2, acts: 0 }); // counted once, then reset
  });

  it('untrusted events are not activity', async () => {
    const world = makeWorld();
    world.answerSession = () => world.capture({ idleCapMs: 12000 });
    const tab = world.tab();
    tab.start();
    await flush();

    for (let i = 0; i < 30; i++) {
      for (const type of ACTIVITY) tab.act(type, false);
      await world.advance(1000);
    }
    // Ticks at 5 s and 10 s, before the idle cap; then none, though a synthetic event came every second.
    expect(seqs(sentRecords(world))).toEqual([1, 2]);
    expect(sentRecords(world).map((r) => r.acts)).toEqual([0, 0]);

    tab.act('keydown'); // control: a trusted event resumes ticking
    await world.advance(5000);
    expect(sentRecords(world).at(-1)).toMatchObject({ seq: 3, acts: 1 });
  });
});

describe('activity-ticks.js: transport (§7.3)', () => {
  it('a failed POST keeps the queue; beyond queueMax the oldest are dropped', async () => {
    const world = makeWorld();
    world.answerSession = () => world.capture({ queueMax: 4, idleCapMs: 600000 });
    world.answerTicks = () => ({ status: 500 });
    const tab = world.tab();
    tab.start();
    await flush();

    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1]);
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1, 2]); // the failed record is sent again
    await world.advance(5000 * 4);
    expect(seqs(lastPost(world).body.ticks)).toEqual([3, 4, 5, 6]); // beyond queueMax the oldest go

    world.answerTicks = () => {
      throw new TypeError('Failed to fetch');
    };
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([4, 5, 6, 7]);
    world.answerTicks = () => ({ status: 429 });
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([5, 6, 7, 8]);

    world.answerTicks = () => ({ status: 204 });
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([6, 7, 8, 9]);
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([10]); // acknowledged records leave the queue

    // A slow answer while the queue is full: the oldest are dropped meanwhile, and the success
    // removes only what was sent, never the records queued after it.
    world.answerTicks = () => ({ status: 500 });
    await world.advance(5000 * 4);
    expect(seqs(lastPost(world).body.ticks)).toEqual([11, 12, 13, 14]);
    let release;
    world.answerTicks = () => new Promise((resolve) => (release = resolve));
    await world.advance(5000); // POST [12, 13, 14, 15] in flight
    const inFlight = tickPosts(world).length;
    expect(seqs(lastPost(world).body.ticks)).toEqual([12, 13, 14, 15]);
    await world.advance(5000 * 2); // 16 and 17 are queued; 12 and 13 are dropped
    expect(tickPosts(world)).toHaveLength(inFlight); // one POST at a time
    release({ status: 204 });
    await flush();
    world.answerTicks = () => ({ status: 204 });
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([16, 17, 18]);
  });

  it('only a 204 acknowledges a ticks POST: a 200 with an unparseable body or any other JSON keeps the queue', async () => {
    const world = makeWorld();
    world.answerSession = () => world.capture({ idleCapMs: 600000 });
    const tab = world.tab();
    tab.start();
    await flush();

    world.answerTicks = () => ({ status: 200 }); // a truncated body, or a proxy's page
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1]);
    world.answerTicks = () => ({ status: 200, body: {} });
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1, 2]); // not acknowledged: sent again
    world.answerTicks = () => ({ status: 200, body: { capture: true } });
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1, 2, 3]);
    world.answerTicks = () => ({ status: 200, body: null });
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1, 2, 3, 4]);
    // None of them stops the page: only { capture: false } and a 401 do.
    expect(tab.api.sessionId()).not.toBe(null);
    expect(tab.line.hidden).toBe(false);

    world.answerTicks = () => ({ status: 204 }); // control: a 204 acknowledges
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1, 2, 3, 4, 5]);
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([6]);
  });

  it('pagehide sends the queue by sendBeacon in blobs under beaconMaxBytes, each carrying finalSeq', async () => {
    const world = makeWorld();
    const MAX = 1500;
    world.answerSession = () => world.capture({ beaconMaxBytes: MAX });
    world.answerTicks = () => ({ status: 500 });
    const tab = world.tab();
    // Two bytes per character: a size measured in characters would overrun the cap.
    tab.start({ getContext: () => ({ ...CONTEXT, segmentId: 'þ'.repeat(120) }) });
    const startWall = Math.floor(world.clock.wall);
    await flush();
    const id = tab.api.sessionId();

    await world.advance(5000 * 10); // ten ticks queued, every POST failing
    await world.advance(2500.5);
    tab.pagehide();

    const blobs = await beaconBodies(tab);
    expect(blobs.length).toBeGreaterThan(1);
    for (const b of blobs) {
      expect(b.url).toBe(TICKS_URL);
      expect(b.type).toBe('application/json');
      expect(b.size).toBeLessThanOrEqual(MAX);
      expect(b.body.sessionId).toBe(id);
    }
    expect(seqs(blobs.flatMap((b) => b.body.ticks))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(blobs.at(-1).body.ticks.at(-1)).toMatchObject({ seq: 11, kind: 'tick', durMs: 2501 });
    // Every blob carries finalSeq (design §7.3, AMENDED 2026-11-30): any one that arrives records the end.
    expect(blobs.map((b) => b.body.finalSeq)).toEqual(blobs.map(() => 11));
    expect(entry(world, id)).toEqual({ seq: 11, startMs: startWall, ended: true });

    expect(tab.api.sessionId()).toBe(null);
    expect(tab.line.hidden).toBe(true);
    const posts = tickPosts(world).length;
    await world.advance(30000);
    expect(tickPosts(world)).toHaveLength(posts); // torn down: nothing more goes
    expect(tab.beacons).toHaveLength(blobs.length);
  });

  it('every beacon blob carries finalSeq, so the end survives a blob the 64 KiB in-flight keepalive cap refuses', async () => {
    // The Fetch standard caps the keepalive bodies in flight from one document at 64 KiB in total. With blobs of
    // up to beaconMaxBytes (60,000), the second is refused while the first is still sending; this sendBeacon does
    // what a browser does there, and returns false.
    const IN_FLIGHT_CAP = 65536;
    const sent = [];
    let inFlight = 0;
    const sendBeacon = (url, blob) => {
      const accepted = inFlight + blob.size <= IN_FLIGHT_CAP;
      if (accepted) inFlight += blob.size;
      sent.push({ url, blob, accepted });
      return accepted;
    };
    const world = makeWorld();
    world.answerSession = () =>
      world.capture({
        beaconMaxBytes: B1_PARAMS.BEACON_MAX_BYTES,
        queueMax: 1000,
        idleCapMs: 3600000,
      });
    world.answerTicks = () => ({ status: 500 }); // every POST fails, so the queue grows
    const tab = world.tab('A', { sendBeacon });
    // About 2 KB a record: 35 records need two blobs, the second well over the 5.5 KB the cap leaves.
    tab.start({ getContext: () => ({ ...CONTEXT, segmentId: 'þ'.repeat(1000) }) });
    await flush();
    const id = tab.api.sessionId();
    await world.advance(LIMITS.tickMs * 35);
    tab.pagehide();

    const blobs = await Promise.all(
      sent.map(async ({ blob, accepted }) => ({
        accepted,
        size: blob.size,
        body: JSON.parse(await blob.text()),
      }))
    );
    const finalSeq = Math.max(...blobs.flatMap((b) => b.body.ticks.map((r) => r.seq)));
    expect(finalSeq).toBe(35);
    // Control: the queue needed two blobs, the first was accepted and the second refused by the cap.
    expect(blobs.map((b) => b.accepted)).toEqual([true, false]);
    expect(blobs.every((b) => b.size <= B1_PARAMS.BEACON_MAX_BYTES)).toBe(true);
    expect(blobs.every((b) => b.body.sessionId === id)).toBe(true);
    // The blob that arrived carries the end; so does every other.
    expect(blobs[0].body.finalSeq).toBe(finalSeq);
    expect(blobs.map((b) => b.body.finalSeq)).toEqual([finalSeq, finalSeq]);
    expect(entry(world, id)).toMatchObject({ seq: finalSeq, ended: true });
  });

  it('a page closed while hidden ends with a partial tick measured up to the moment it was hidden', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();
    await world.advance(5000); // tick 1
    await world.advance(1500.25);
    const hiddenAtWall = Math.floor(world.clock.wall);
    tab.hide(); // a background tab, later closed: time away never becomes a duration
    await world.advance(20000);
    tab.pagehide();

    // The partial tick is pushed as the page leaves, so it goes with the next POST, stamped with the
    // moment it covers; pagehide adds no record for the time hidden.
    const blobs = await beaconBodies(tab);
    expect([...sentRecords(world), ...blobs.flatMap((b) => b.body.ticks)]).toEqual([
      expect.objectContaining({ seq: 1, kind: 'tick', durMs: 5000 }),
      expect.objectContaining({ seq: 2, kind: 'tick', durMs: 1500, wallMs: hiddenAtWall }),
    ]);
    expect(blobs.at(-1).body.finalSeq).toBe(2);
  });
});

describe('activity-ticks.js: local storage and prevSessions (§7.2, §7.3; spec ✏️ AMENDED 2026-11-29)', () => {
  it('two sessions keep separate local-storage entries', async () => {
    const world = makeWorld();
    const a = world.tab('A');
    const b = world.tab('B');
    a.start();
    await flush();
    await world.advance(2000);
    b.start();
    await flush();
    const idA = a.api.sessionId();
    const idB = b.api.sessionId();
    expect(idA).not.toBe(idB);
    expect(sessionRequests(world, 'B')[0].body.prevSessions).toEqual([]);

    await world.advance(15000); // three ticks each
    expect(entry(world, idA)).toMatchObject({ seq: 3, ended: false });
    expect(entry(world, idB)).toMatchObject({ seq: 3, ended: false });
    a.api.modal('other', () => true); // a partial tick before the dialog, then the dialog
    expect(entry(world, idA).seq).toBe(5);
    expect(entry(world, idB).seq).toBe(3); // one tab's record never moves the other's entry

    // Once both pages have ended their sessions, the next request from this browser carries both.
    a.pagehide();
    b.pagehide();
    const c = world.tab('C');
    c.start();
    await flush();
    expect(sessionRequests(world, 'C')[0].body.prevSessions).toEqual([
      { sessionId: idA, finalSeq: entry(world, idA).seq },
      { sessionId: idB, finalSeq: entry(world, idB).seq },
    ]);
  });

  it('prevSessions are sent, oldest first, and the acknowledged ones removed', async () => {
    const world = makeWorld();
    const x = 'a'.repeat(32);
    const y = 'b'.repeat(32);
    const z = 'c'.repeat(32);
    world.storage.setItem(PREFIX + x, JSON.stringify({ seq: 7, startMs: 2000, ended: true }));
    world.storage.setItem(PREFIX + y, JSON.stringify({ seq: 3, startMs: 1000, ended: true }));
    world.storage.setItem(PREFIX + z, JSON.stringify({ seq: 9, startMs: 500, ended: false }));
    world.storage.setItem('saveRetryQueue', '[]');
    world.answerSession = () => world.capture({ ack: [y] });
    const tab = world.tab();
    tab.start();
    await flush();

    expect(sessionRequests(world)[0].body.prevSessions).toEqual([
      { sessionId: y, finalSeq: 3 },
      { sessionId: x, finalSeq: 7 },
    ]);
    expect(world.storage.getItem(PREFIX + y)).toBe(null);
    expect(entry(world, x)).toEqual({ seq: 7, startMs: 2000, ended: true }); // not acknowledged: kept
    expect(entry(world, z)).toEqual({ seq: 9, startMs: 500, ended: false });
    expect(world.storage.getItem('saveRetryQueue')).toBe('[]');
    expect(entry(world, tab.api.sessionId())).toMatchObject({ seq: 0, ended: false });
  });

  it("an open tab's entry is never sent as prevSessions", async () => {
    const world = makeWorld();
    const a = world.tab('A');
    a.start();
    await flush();
    await world.advance(10000);
    const idA = a.api.sessionId();
    expect(entry(world, idA)).toMatchObject({ seq: 2, ended: false });

    world.answerSession = (body, tab) => (tab.name === 'B' ? REFUSAL : world.capture());
    const b = world.tab('B');
    b.start();
    await flush();
    expect(sessionRequests(world, 'B')[0].body.prevSessions).toEqual([]);

    // Control: once A's pagehide marks its entry, B's next request carries it.
    a.pagehide();
    expect(entry(world, idA).ended).toBe(true);
    const finalA = entry(world, idA).seq;
    await world.advance(30000);
    expect(sessionRequests(world, 'B')).toHaveLength(2);
    expect(sessionRequests(world, 'B')[1].body.prevSessions).toEqual([
      { sessionId: idA, finalSeq: finalA },
    ]);
  });

  it('beyond prevSessionsMax the oldest entries are removed', async () => {
    const world = makeWorld();
    const id = (n) => String(n).repeat(32);
    for (const n of [1, 2, 3, 4, 5]) {
      world.storage.setItem(
        PREFIX + id(n),
        JSON.stringify({ seq: n, startMs: n * 100, ended: n % 2 === 1 })
      );
    }
    world.storage.setItem(PREFIX + id(9), 'not json'); // unreadable: counts as the oldest
    world.storage.setItem('saveRetryQueue', '[]');
    world.answerSession = () => world.capture({ prevSessionsMax: 3 });
    const tab = world.tab();
    tab.start();
    await flush();

    expect(sessionRequests(world)[0].body.prevSessions).toEqual([
      { sessionId: id(1), finalSeq: 1 },
      { sessionId: id(3), finalSeq: 3 },
      { sessionId: id(5), finalSeq: 5 },
    ]);
    const kept = [...world.storage.map.keys()].filter((k) => k.startsWith(PREFIX)).sort();
    expect(kept).toEqual([id(3), id(4), id(5), tab.api.sessionId()].map((k) => PREFIX + k).sort());
    expect(world.storage.getItem('saveRetryQueue')).toBe('[]');
  });

  it('a page restored from the back-forward cache asks for a new session', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();
    const first = tab.api.sessionId();
    await world.advance(5000);

    tab.pagehide(true);
    expect(entry(world, first)).toMatchObject({ ended: true });
    expect(tab.api.sessionId()).toBe(null);
    const finalFirst = entry(world, first).seq;

    tab.pageshow(false); // control: a pageshow that is no restore asks for nothing
    await flush();
    expect(sessionRequests(world)).toHaveLength(1);

    tab.pageshow(true);
    await flush();
    expect(sessionRequests(world)).toHaveLength(2);
    expect(sessionRequests(world)[1].body).toEqual({
      page: 'segment-editor',
      book: 'efnafraedi-2e',
      prevSessions: [{ sessionId: first, finalSeq: finalFirst }],
    });
    const second = tab.api.sessionId();
    expect(second).not.toBe(null);
    expect(second).not.toBe(first);
    expect(tab.line.hidden).toBe(false);
    await world.advance(5000);
    expect(lastPost(world).body.sessionId).toBe(second);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1]);
  });
});

describe('activity-ticks.js: answers that stop (§7.3)', () => {
  it('capture false from an ingest stops ticking, empties the queue and hides the line', async () => {
    const world = makeWorld();
    world.answerTicks = () => ({ status: 500 });
    const tab = world.tab();
    tab.start();
    await flush();
    const first = tab.api.sessionId();
    await world.advance(10000); // two records queued

    world.answerTicks = () => ({ status: 200, body: { capture: false } });
    world.answerSession = () => REFUSAL;
    await world.advance(5000);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1, 2, 3]);
    expect(tab.line.hidden).toBe(true);
    expect(tab.api.sessionId()).toBe(null);
    expect(entry(world, first)).toMatchObject({ seq: 3, ended: true });

    const posts = tickPosts(world).length;
    tab.act('keydown');
    await world.advance(29000);
    expect(tickPosts(world)).toHaveLength(posts); // stopped
    expect(sessionRequests(world)).toHaveLength(1);
    await world.advance(1000);
    expect(sessionRequests(world)).toHaveLength(2); // asking again every retryMs while visible

    world.answerSession = () => world.capture();
    world.answerTicks = () => ({ status: 204 });
    await world.advance(30000);
    const second = tab.api.sessionId();
    expect(second).not.toBe(null);
    await world.advance(5000);
    tab.pagehide();
    // The queue was emptied: neither the new session's POSTs nor its beacon carry an old record.
    expect(
      tickPosts(world)
        .slice(posts)
        .every((p) => p.body.sessionId === second)
    ).toBe(true);
    expect(seqs(sentRecords(world).slice(-1))).toEqual([1]);
    const blobs = await beaconBodies(tab);
    expect(blobs.length).toBeGreaterThan(0);
    expect(blobs.every((b) => b.body.sessionId === second)).toBe(true);
  });

  it('401 stops', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();
    await world.advance(5000);
    world.answerTicks = () => ({ status: 401, body: { error: 'Unauthorized' } });
    await world.advance(5000);
    const posts = tickPosts(world).length;
    expect(tab.line.hidden).toBe(true);
    expect(tab.api.sessionId()).toBe(null);

    tab.act('keydown');
    tab.hide();
    tab.show();
    await world.advance(600000);
    expect(tickPosts(world)).toHaveLength(posts);
    expect(sessionRequests(world)).toHaveLength(1); // and it asks for no new session

    // A 401 to the session request stops too, where a 500 is retried at the next return to view.
    const refused = makeWorld();
    refused.answerSession = () => ({ status: 401, body: { error: 'Unauthorized' } });
    const t401 = refused.tab();
    t401.start();
    await flush();
    t401.hide();
    t401.show();
    await refused.advance(600000);
    expect(sessionRequests(refused)).toHaveLength(1);

    const failing = makeWorld();
    failing.answerSession = () => ({ status: 500 });
    const t500 = failing.tab();
    t500.start();
    await flush();
    t500.hide();
    t500.show();
    await flush();
    expect(sessionRequests(failing)).toHaveLength(2); // control
  });
});

describe('activity-ticks.js: modals and book switches (§7.3; plan call 4)', () => {
  it("modal returns fn's value, pushes one modal record with its duration, and resets the tick baseline", async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();

    await world.advance(1000.25);
    const openedAtWall = Math.floor(world.clock.wall);
    let calls = 0;
    const value = tab.api.modal('propagation', () => {
      calls += 1;
      world.pass(2500.5); // the dialog blocks the thread
      return 'kept';
    });
    expect(value).toBe('kept');
    expect(calls).toBe(1);

    await world.advance(5000);
    const [partial, modalRecord, tick, ...rest] = sentRecords(world);
    expect(rest).toEqual([]);
    // The present time before the dialog is a partial tick, pushed as it opened (§7.3).
    expect(partial).toMatchObject({
      seq: 1,
      kind: 'tick',
      durMs: 1000,
      awayMs: null,
      ...CONTEXT,
      wallMs: openedAtWall,
    });
    expect(modalRecord).toEqual({
      seq: 2,
      kind: 'modal',
      durMs: 2501,
      idleMs: null,
      acts: null,
      awayMs: null,
      sameSegment: null,
      modal: 'propagation',
      ...CONTEXT,
      wallMs: expect.any(Number),
    });
    // Counted from the dialog's end, so its time is not counted again.
    expect(tick).toMatchObject({ seq: 3, kind: 'tick', durMs: 1499 });
    // Every present millisecond from the start to the first interval, counted once.
    expect(partial.durMs + modalRecord.durMs + tick.durMs).toBe(5000);

    expect(() =>
      tab.api.modal('other', () => {
        calls += 1;
        throw new Error('the page’s own error');
      })
    ).toThrow('the page’s own error');
    expect(calls).toBe(2);
    expect(tab.api.modal('not-a-purpose', () => 0)).toBe(0);
    await world.advance(5000);
    const modals = sentRecords(world).filter((r) => r.kind === 'modal');
    expect(modals.map((r) => r.modal)).toEqual(['propagation', 'other', 'other']);

    // With no session, and before any start, it only runs fn.
    const quiet = makeWorld();
    quiet.answerSession = () => REFUSAL;
    const refused = quiet.tab('A');
    refused.start();
    await flush();
    expect(refused.api.modal('other', () => 'x')).toBe('x');
    expect(quiet.tab('B').api.modal('other', () => 42)).toBe(42);
    await quiet.advance(10000);
    expect(tickPosts(quiet)).toEqual([]);
  });

  it("a dialog's close counts as activity: ticking goes on after a dialog longer than idleCapMs, and idleMs counts from the close", async () => {
    // Design §7.3, AMENDED 2026-11-30: a native dialog's clicks and keys never reach the page, yet its close is the
    // editor's own act. It sets the last-activity time and adds no act.
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();
    await world.advance(1000);
    tab.api.modal('other', () => world.pass(LIMITS.idleCapMs + 1)); // a dialog open past the idle cap
    await world.advance(LIMITS.tickMs);

    const records = sentRecords(world);
    const at = records.findIndex((r) => r.kind === 'modal');
    expect(records[at]).toMatchObject({ kind: 'modal', durMs: LIMITS.idleCapMs + 1 }); // control
    const after = records.slice(at + 1);
    expect(after.length).toBeGreaterThan(0);
    for (const r of after) {
      expect(r).toMatchObject({ kind: 'tick', acts: 0 });
      expect(r.idleMs).toBeLessThanOrEqual(LIMITS.tickMs);
    }
  });

  it("an unexpected throw in modal()'s own bookkeeping halts: ticking stops, the line hides, and fn's value is still returned", async () => {
    const world = makeWorld();
    let broken = false;
    const tab = world.tab();
    tab.start({
      getContext: () => {
        if (broken) throw new Error('a bug in the page');
        return { ...CONTEXT };
      },
    });
    await flush();
    const id = tab.api.sessionId();

    // A throwing getContext never reaches modal()'s guard: context() catches it, so the dialog is
    // recorded with a null context and the page keeps capturing.
    await world.advance(1000.25);
    broken = true;
    expect(tab.api.modal('other', () => 'first')).toBe('first');
    broken = false;
    expect(tab.api.sessionId()).toBe(id);
    await world.advance(4000);
    expect(sentRecords(world)).toEqual([
      expect.objectContaining({ seq: 1, kind: 'tick', segmentId: null }),
      expect.objectContaining({ seq: 2, kind: 'modal', segmentId: null }),
      expect.objectContaining({ seq: 3, kind: 'tick', segmentId: CONTEXT.segmentId }),
    ]);

    // A fault the guard does not expect: the partial tick's wall-clock stamp throws, once.
    await world.advance(1000);
    const wallNow = tab.context.wallNow;
    tab.context.wallNow = () => {
      tab.context.wallNow = wallNow;
      throw new Error('a broken clock');
    };
    let calls = 0;
    let value;
    expect(() => {
      value = tab.api.modal('propagation', () => {
        calls += 1;
        return 'kept';
      });
    }).not.toThrow();
    expect(tab.context.wallNow).toBe(wallNow); // control: the fault fired, inside the guard
    // Straight after the dialog, before any timer runs, so modal() itself halted.
    expect(value).toBe('kept');
    expect(calls).toBe(1);
    expect(tab.api.sessionId()).toBe(null);
    expect(tab.line.hidden).toBe(true);
    expect(entry(world, id)).toMatchObject({ ended: true });

    const posts = tickPosts(world).length;
    tab.act('keydown');
    await world.advance(60000);
    expect(tickPosts(world)).toHaveLength(posts); // no tick and no modal record after the halt
    expect(sessionRequests(world)).toHaveLength(1); // stopped, not waiting: no new session
  });

  it('switching book ends the session and asks for a new one', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start({ book: 'efnafraedi-2e' });
    await flush();
    const first = tab.api.sessionId();
    await world.advance(10000);

    // The same page and book keep the session; only the context source changes.
    tab.start({ book: 'efnafraedi-2e', getContext: () => ({ ...CONTEXT, segmentId: 'later' }) });
    await flush();
    expect(sessionRequests(world)).toHaveLength(1);
    expect(tab.api.sessionId()).toBe(first);
    await world.advance(5000);
    expect(sentRecords(world).at(-1)).toMatchObject({ seq: 3, segmentId: 'later' });

    await world.advance(1000);
    tab.start({ page: 'book-glossary', book: 'liffraedi-2e', getContext: () => ({}) });
    const blobs = await beaconBodies(tab);
    expect(blobs).toHaveLength(1);
    expect(blobs[0].body).toEqual({
      sessionId: first,
      ticks: [expect.objectContaining({ seq: 4, kind: 'tick', durMs: 1000, segmentId: 'later' })],
      finalSeq: 4,
    });
    expect(entry(world, first)).toMatchObject({ seq: 4, ended: true });

    await flush();
    expect(sessionRequests(world)).toHaveLength(2);
    expect(sessionRequests(world)[1].body).toEqual({
      page: 'book-glossary',
      book: 'liffraedi-2e',
      prevSessions: [{ sessionId: first, finalSeq: 4 }],
    });
    const next = tab.api.sessionId();
    expect(next).not.toBe(null);
    expect(next).not.toBe(first);
    await world.advance(5000);
    expect(lastPost(world).body.sessionId).toBe(next);
    expect(lastPost(world).body.ticks).toEqual([
      expect.objectContaining({ seq: 1, chapter: null, segmentId: null }),
    ]);
  });

  it('a session answer that arrives after a book switch is ended at once and never used', async () => {
    const world = makeWorld();
    let release;
    world.answerSession = (body) =>
      body.book === 'efnafraedi-2e'
        ? new Promise((resolve) => (release = resolve))
        : world.capture();
    const tab = world.tab();
    tab.start({ book: 'efnafraedi-2e' });
    await flush();
    tab.start({ book: 'liffraedi-2e' });
    await flush();
    const current = tab.api.sessionId();
    expect(current).not.toBe(null);

    const late = world.capture();
    release(late);
    await flush();
    expect(tab.api.sessionId()).toBe(current);
    expect(entry(world, late.body.sessionId)).toEqual({
      seq: 0,
      startMs: expect.any(Number),
      ended: true,
    });
    await world.advance(10000);
    expect(tickPosts(world).every((p) => p.body.sessionId === current)).toBe(true);
    expect(tickPosts(world).length).toBeGreaterThan(0);
  });

  it('a tick answer that arrives after a book switch never touches the new session', async () => {
    // Each case answers the old session's POST only after the switch: the whole answer late (a 401, a
    // capture false), or the answer on time with its body late, so each of send()'s token checks is reached.
    const cases = [
      {
        name: '401, late',
        late: { status: 401, body: { error: 'Unauthorized' } },
        bodyLate: false,
      },
      {
        name: 'capture false, late',
        late: { status: 200, body: { capture: false } },
        bodyLate: false,
      },
      { name: 'capture false, its body late', late: null, bodyLate: true },
    ];
    for (const c of cases) {
      const world = makeWorld();
      let first = null;
      let releaseAnswer;
      let releaseBody;
      world.answerTicks = (body) => {
        if (body.sessionId !== first) return { status: 204 };
        if (c.bodyLate) {
          return { status: 200, body: new Promise((resolve) => (releaseBody = resolve)) };
        }
        return new Promise((resolve) => (releaseAnswer = resolve));
      };
      const tab = world.tab();
      tab.start({ book: 'efnafraedi-2e' });
      await flush();
      first = tab.api.sessionId();
      await world.advance(5000); // the old session's POST, held open (or its body held)

      tab.start({ book: 'liffraedi-2e' });
      await flush();
      const second = tab.api.sessionId();
      expect(second, c.name).not.toBe(null);
      if (c.bodyLate) releaseBody({ capture: false });
      else releaseAnswer(c.late);
      await flush();

      expect(tab.api.sessionId(), c.name).toBe(second);
      expect(tab.line.hidden, c.name).toBe(false);
      const before = tickPosts(world).length;
      await world.advance(5000);
      expect(tickPosts(world), c.name).toHaveLength(before + 1);
      expect(lastPost(world).body.sessionId, c.name).toBe(second);
    }
  });
});

describe('activity-ticks.js: stop() (§7.2, §7.8)', () => {
  it('ends the session as a book switch does: a partial tick, one beacon carrying finalSeq, the entry marked ended; then nothing ticks and the line hides', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    const startWall = Math.floor(world.clock.wall);
    await flush();
    const id = tab.api.sessionId();
    expect(tab.line.hidden).toBe(false);
    await world.advance(10000); // ticks 1 and 2, posted
    await world.advance(1000);

    expect(() => tab.api.stop()).not.toThrow();
    const blobs = await beaconBodies(tab);
    expect(blobs).toHaveLength(1);
    expect(blobs[0].url).toBe(TICKS_URL);
    expect(blobs[0].type).toBe('application/json');
    expect(blobs[0].body).toEqual({
      sessionId: id,
      ticks: [expect.objectContaining({ seq: 3, kind: 'tick', durMs: 1000 })],
      finalSeq: 3,
    });
    expect(entry(world, id)).toEqual({ seq: 3, startMs: startWall, ended: true });
    expect(tab.line.hidden).toBe(true);
    expect(tab.api.sessionId()).toBe(null);

    const posts = tickPosts(world).length;
    expect(posts).toBe(2); // control: the session did tick before stop()
    for (const type of ACTIVITY) tab.act(type);
    tab.hide();
    tab.show();
    await world.advance(600000);
    expect(tickPosts(world)).toHaveLength(posts);
    expect(sessionRequests(world)).toHaveLength(1); // and it asks for nothing until the next start()
    expect(tab.beacons).toHaveLength(1);
  });

  it('before any session it changes nothing and never throws; a start() after it asks as usual', async () => {
    const world = makeWorld();
    const tab = world.tab();
    expect(() => tab.api.stop()).not.toThrow();
    await world.advance(60000);
    expect(world.requests).toEqual([]);
    expect(tab.beacons).toEqual([]);
    expect(world.storage.map.size).toBe(0);
    expect(tab.line.hidden).toBe(true);
    expect(tab.api.sessionId()).toBe(null);

    tab.start();
    await flush();
    expect(sessionRequests(world)).toHaveLength(1);
    expect(tab.api.sessionId()).not.toBe(null);
  });

  it('a start() after stop() asks for a new session for the same page and book, sending the ended one as prevSessions', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();
    const first = tab.api.sessionId();
    await world.advance(5000);
    await world.advance(500);
    tab.api.stop();
    expect(entry(world, first)).toMatchObject({ seq: 2, ended: true });

    tab.start(); // the same page and book
    await flush();
    expect(sessionRequests(world)).toHaveLength(2);
    expect(sessionRequests(world)[1].body).toEqual({
      page: 'segment-editor',
      book: 'efnafraedi-2e',
      prevSessions: [{ sessionId: first, finalSeq: 2 }],
    });
    const second = tab.api.sessionId();
    expect(second).not.toBe(null);
    expect(second).not.toBe(first);
    expect(tab.line.hidden).toBe(false);
    await world.advance(5000);
    expect(lastPost(world).body.sessionId).toBe(second);
    expect(seqs(lastPost(world).body.ticks)).toEqual([1]);
  });

  it('cancels a pending session retry, whether timed by retryMs or waiting for activity', async () => {
    // Each case: tab A is stopped while it waits; tab B, in the same world, is not, and is the control that the
    // retry it would have made was due.
    const timed = makeWorld();
    timed.answerSession = () => REFUSAL; // retryMs 30000
    const a = timed.tab('A');
    const b = timed.tab('B');
    a.start();
    b.start();
    await flush();
    a.api.stop();
    expect(a.line.hidden).toBe(true);
    await timed.advance(30000 * 3);
    expect(sessionRequests(timed, 'A')).toHaveLength(1);
    expect(sessionRequests(timed, 'B')).toHaveLength(4); // control

    const untimed = makeWorld();
    untimed.answerSession = () => {
      throw new TypeError('Failed to fetch'); // no retryMs known: the retry waits for activity or a return
    };
    const c = untimed.tab('C');
    const d = untimed.tab('D');
    c.start();
    d.start();
    await flush();
    c.api.stop();
    for (const t of [c, d]) {
      t.act('keydown');
      t.hide();
      t.show();
    }
    await untimed.advance(60000);
    expect(sessionRequests(untimed, 'C')).toHaveLength(1);
    expect(sessionRequests(untimed, 'D').length).toBeGreaterThan(1); // control
  });

  it('while the session request is in flight: its late answer is ended at once and never used', async () => {
    const world = makeWorld();
    let release;
    world.answerSession = () => new Promise((resolve) => (release = resolve));
    const tab = world.tab();
    tab.start();
    await flush();
    tab.api.stop();

    const late = world.capture();
    release(late);
    await flush();
    expect(tab.api.sessionId()).toBe(null);
    expect(tab.line.hidden).toBe(true);
    expect(entry(world, late.body.sessionId)).toEqual({
      seq: 0,
      startMs: expect.any(Number),
      ended: true,
    });
    await world.advance(30000);
    expect(tickPosts(world)).toEqual([]);
    expect(tab.beacons).toEqual([]);
  });

  it('after stop(), pagehide sends nothing more and a back-forward-cache restore asks for nothing', async () => {
    const world = makeWorld();
    const a = world.tab('A');
    const b = world.tab('B'); // the control: not stopped, so its restore asks again
    a.start();
    b.start();
    await flush();
    await world.advance(5000);
    a.api.stop();
    expect(a.beacons).toHaveLength(1);

    for (const t of [a, b]) {
      t.pagehide(true);
      t.pageshow(true);
    }
    await flush();
    expect(a.beacons).toHaveLength(1);
    expect(sessionRequests(world, 'A')).toHaveLength(1);
    expect(a.api.sessionId()).toBe(null);
    expect(a.line.hidden).toBe(true);
    expect(sessionRequests(world, 'B')).toHaveLength(2); // control
  });

  it('a client a 401 stopped stays stopped: stop() then start() for the same page and book asks for nothing', async () => {
    const world = makeWorld();
    const tab = world.tab();
    tab.start();
    await flush();
    await world.advance(5000);
    world.answerTicks = () => ({ status: 401, body: { error: 'Unauthorized' } });
    await world.advance(5000);
    expect(tab.api.sessionId()).toBe(null); // stopped by the 401

    tab.api.stop();
    expect(tab.beacons).toEqual([]); // that session was torn down at the 401: nothing more to send
    tab.start();
    await flush();
    await world.advance(600000);
    expect(sessionRequests(world)).toHaveLength(1);
    expect(tab.line.hidden).toBe(true);
    // The control is "a start() after stop() asks for a new session …", above: there stop() came while capturing.
  });

  it('never throws into the page: a throwing local storage, a throwing sendBeacon, a throwing getContext', async () => {
    const rejections = [];
    const onRejection = (reason) => rejections.push(reason);
    process.on('unhandledRejection', onRejection);
    try {
      const world = makeWorld({ storage: throwingStorage() });
      const tab = world.tab('A', {
        sendBeacon: () => {
          throw new TypeError('sendBeacon is broken');
        },
      });
      tab.start({
        getContext: () => {
          throw new Error('a bug in the page');
        },
      });
      await flush();
      expect(tab.api.sessionId()).not.toBe(null); // control: it was capturing
      await world.advance(7500);
      expect(() => tab.api.stop()).not.toThrow();
      expect(() => tab.api.stop()).not.toThrow(); // twice
      expect(tab.api.sessionId()).toBe(null);
      expect(tab.line.hidden).toBe(true);
      const posts = tickPosts(world).length;
      await world.advance(30000);
      expect(tickPosts(world)).toHaveLength(posts);
      await flush();
      expect(rejections).toEqual([]);
    } finally {
      process.off('unhandledRejection', onRejection);
    }
  });
});

describe('activity-ticks.js: robustness (§7.3)', () => {
  it('no handler throws into the page', async () => {
    const rejections = [];
    const onRejection = (reason) => rejections.push(reason);
    process.on('unhandledRejection', onRejection);
    const everyEvent = (tab) => {
      for (const type of ACTIVITY) tab.act(type);
      tab.hide();
      tab.show();
      tab.pagehide();
      tab.pageshow(true);
    };
    const pageBug = () => {
      throw new Error('a bug in the page');
    };
    try {
      // Before a session: a rejecting fetch, a throwing local storage, a throwing getContext. (A page with no UI
      // asks for no session at all: the consent-line tests cover it, §7.8.)
      const world = makeWorld({ storage: throwingStorage() });
      world.answerSession = () => {
        throw new TypeError('Failed to fetch');
      };
      const tab = world.tab('A');
      expect(() => tab.start({ getContext: pageBug })).not.toThrow();
      await flush();
      expect(sessionRequests(world)).toHaveLength(1); // the control: the request was made
      expect(() => everyEvent(tab)).not.toThrow();
      expect(tab.api.modal('other', () => 'v')).toBe('v');
      await world.advance(60000);

      // Capturing, with a throwing local storage, rejecting tick POSTs and a throwing getContext.
      const capturing = makeWorld({ storage: throwingStorage() });
      capturing.answerTicks = () => {
        throw new TypeError('Failed to fetch');
      };
      const t2 = capturing.tab('B');
      t2.start({ getContext: pageBug });
      await flush();
      expect(t2.api.sessionId()).not.toBe(null);
      await capturing.advance(15000);
      // The paths ran: records were built and sent, with the context left null.
      expect(seqs(lastPost(capturing).body.ticks)).toEqual([1, 2, 3]);
      expect(lastPost(capturing).body.ticks[0]).toMatchObject({
        chapter: null,
        moduleId: null,
        segmentId: null,
        occurrence: null,
      });
      expect(() => {
        expect(t2.api.modal('other', () => 1)).toBe(1);
        everyEvent(t2);
      }).not.toThrow();
      expect(t2.beacons.length).toBeGreaterThan(0);

      // A fetch that throws synchronously and a sendBeacon that throws.
      const broken = makeWorld();
      let calls = 0;
      const t3 = broken.tab('C', {
        fetch: () => {
          calls += 1;
          throw new TypeError('fetch is broken');
        },
        sendBeacon: () => {
          throw new TypeError('sendBeacon is broken');
        },
      });
      expect(() => t3.start()).not.toThrow();
      await flush();
      expect(calls).toBe(1);
      expect(() => everyEvent(t3)).not.toThrow();

      const beaconless = makeWorld();
      const t4 = beaconless.tab('D', {
        sendBeacon: () => {
          throw new TypeError('sendBeacon is broken');
        },
      });
      t4.start();
      await flush();
      const id4 = t4.api.sessionId();
      await beaconless.advance(5000);
      expect(() => t4.pagehide()).not.toThrow();
      expect(entry(beaconless, id4)).toMatchObject({ ended: true }); // the fallback the next session sends

      await flush();
      await flush();
      expect(rejections).toEqual([]);
    } finally {
      process.off('unhandledRejection', onRejection);
    }
  });
});

describe('activity-ticks.js: the records match the server (§7.4; plan Task 4)', () => {
  it('contract: a tick, the partial ticks before an away and a modal, a first tick after a return and a modal, as sent, all pass researchTicks.validateRecord', async () => {
    const world = makeWorld();
    world.answerSession = () =>
      world.capture({
        tickMs: B1_PARAMS.TICK_MS,
        idleCapMs: B1_PARAMS.TICK_IDLE_CAP_MS,
        retryMs: B1_PARAMS.SESSION_RETRY_MS,
        queueMax: B1_PARAMS.QUEUE_MAX,
        beaconMaxBytes: B1_PARAMS.BEACON_MAX_BYTES,
        prevSessionsMax: B1_PARAMS.PREV_SESSIONS_MAX,
      });
    const tab = world.tab();
    tab.start();
    await flush();

    await world.advance(B1_PARAMS.TICK_MS); // a tick
    await world.advance(1000.25);
    tab.hide(); // a partial tick before the away
    await world.advance(60000.5);
    tab.show();
    await world.advance(B1_PARAMS.TICK_MS); // the first tick after a return
    tab.api.modal('review-note', () => world.pass(3333.75)); // a partial tick, then a modal
    await world.advance(2000.25);
    tab.pagehide(); // and a final partial tick, by beacon

    const sent = [...sentRecords(world), ...(await beaconBodies(tab)).flatMap((b) => b.body.ticks)];
    expect(seqs(sent)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(sent.some((r) => r.kind === 'tick' && r.awayMs === null)).toBe(true);
    expect(sent.some((r) => r.kind === 'tick' && r.awayMs !== null)).toBe(true);
    expect(sent.some((r) => r.kind === 'modal')).toBe(true);
    // The partial ticks, by value: before the away, and before the modal.
    const modalAt = sent.findIndex((r) => r.kind === 'modal');
    expect(sent[1]).toMatchObject({ kind: 'tick', durMs: 1000, awayMs: null });
    expect(sent[2]).toMatchObject({ kind: 'tick', awayMs: 60001 });
    expect(sent[modalAt - 1]).toMatchObject({ kind: 'tick', durMs: 1001, awayMs: null });
    const ctx = { page: 'segment-editor', tickMs: B1_PARAMS.TICK_MS };
    for (const record of sent) {
      expect('book' in record, JSON.stringify(record)).toBe(false);
      expect(researchTicks.validateRecord(record, ctx), JSON.stringify(record)).not.toBeNull();
    }

    // Control: the validator refuses a fractional duration, so each pass above was a whole number.
    const tick = sent.find((r) => r.kind === 'tick');
    expect(researchTicks.validateRecord({ ...tick, durMs: tick.durMs - 0.25 }, ctx)).toBeNull();
  });
});

describe('the consent page clears the entries this script writes (design §7.15, §7.3)', () => {
  // research-consent.js does not load this script, so it keeps its own copy of the prefix. The pin keeps the two
  // equal: a drifted copy would clear nothing after a withdrawal, with every consent-page test still green.
  const CONSENT_SCRIPT = path.join(here, '..', 'public', 'js', 'research-consent.js');

  /** The problems with the two prefixes, as names; [] when the consent page clears exactly this script's keys. */
  function prefixDrift(ticksSrc, consentSrc) {
    const literal = (src, name) => {
      const found = [...src.matchAll(new RegExp(`const ${name} = '([^']*)';`, 'g'))];
      return found.length === 1 ? found[0][1] : undefined;
    };
    const ours = literal(ticksSrc, 'ENTRY_PREFIX');
    const theirs = literal(consentSrc, 'TICK_ENTRY_PREFIX');
    const problems = [];
    if (typeof ours !== 'string' || ours === '') problems.push('activity-ticks.js ENTRY_PREFIX');
    if (typeof theirs !== 'string' || theirs === '')
      problems.push('research-consent.js TICK_ENTRY_PREFIX');
    if (problems.length === 0 && ours !== theirs) problems.push('the prefixes differ');
    if (!/\.indexOf\(TICK_ENTRY_PREFIX\) === 0/.test(consentSrc))
      problems.push('the copy is not used');
    return problems;
  }

  const ticksSrc = fs.readFileSync(SCRIPT, 'utf8');
  const consentSrc = () => fs.readFileSync(CONSENT_SCRIPT, 'utf8');

  it('research-consent.js clears by the same prefix activity-ticks.js writes', () => {
    expect(prefixDrift(ticksSrc, consentSrc())).toEqual([]);
    expect(ticksSrc).toContain(`const ENTRY_PREFIX = '${PREFIX}';`); // the harness reads the same keys
  });

  it('control: a drifted, missing or unused copy is named', () => {
    const src = consentSrc();
    const copy = `const TICK_ENTRY_PREFIX = '${PREFIX}';`;
    expect(src.split(copy)).toHaveLength(2); // the anchor exists once
    expect(
      prefixDrift(ticksSrc, src.replace(copy, "const TICK_ENTRY_PREFIX = 'research-tick:';"))
    ).toEqual(['the prefixes differ']);
    expect(prefixDrift(ticksSrc, src.replace(copy, ''))).toEqual([
      'research-consent.js TICK_ENTRY_PREFIX',
    ]);
    expect(
      prefixDrift(ticksSrc, src.replace(/\.indexOf\(TICK_ENTRY_PREFIX\) === 0/g, '.length > 0'))
    ).toEqual(['the copy is not used']);
  });
});

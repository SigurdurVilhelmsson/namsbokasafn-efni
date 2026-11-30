// @ts-check
const fs = require('fs');
const { test, expect } = require('@playwright/test');
const Database = require('better-sqlite3');
const { getTestToken, loginAs } = require('./helpers/auth');
const { installPresence } = require('./helpers/presence');
const CAL = require('./calibration-paths');
const { CALIBRATION_TEXT } = require('./calibration-text');
const {
  CALIBRATION_BOOK,
  HELD_CHAPTER,
  HELD_MODULE,
  UNHELD_CHAPTER,
  UNHELD_MODULE,
  CALIBRATION_EDITORS,
  roleOf,
} = require('./calibration-seed');
const { readCalibrationRows } = require('../scripts/b1-calibration-report');
const { computeActiveTime } = require('../lib/b1ActiveTime');

/**
 * The B1 scripted calibration (design §8.4): the real tick client (public/js/activity-ticks.js) against the real server,
 * started on a throwaway database by calibration-server.js (the `b1-calibration` webServer in playwright.config.js).
 * Each case drives a page with a known timeline, reads the throwaway research file, runs computeActiveTime and compares
 * the computed active time with the case's truth BY VALUE. A row count is never the evidence.
 *
 * "Call N" in this file is a numbered call in the plan's "Calls beyond the spec":
 * docs/superpowers/plans/2026-11-30-b1-pr3-distance-active-time-calibration.md.
 *
 * - **A failing case is a finding about PR 2's client or server** (the plan's global constraints). Its truth, the
 *   one-tick tolerance and its emulation are never adjusted to make it pass; each case attaches the rows it read.
 * - **The tolerance is strict: |computed − truth| < one tick (5000 ms).** The client's durations are exact under
 *   page.clock, so a correct chain computes the truth itself; an error of a whole tick is the signature of a defect
 *   (b1ActiveTime's `− durMs` dropped computes the idle case exactly one tick short), and an inclusive bound would
 *   pass it.
 * - **The analysis parameters are this calibration's test values, not proposals** (P15 items 2, 3 and 6 are not
 *   ruled): idleThresholdMs 30000, lookupLimitMs 60000, lossLimitShare null; tickMs 5000 and idleCapMs from the
 *   session answer.
 * - **The clock.** `page.clock` drives the page's timers, performance.now() and Date.now() together. It is installed
 *   before the page loads and runs freely while the unit opens: the segment editor's URL autoload polls with
 *   setTimeout every 100 ms, so with the clock paused from the start the page never reaches its unit and never asks for
 *   a session (measured 2026-11-30). Once the session has begun the clock is paused, before the first tick, and the
 *   timeline is measured from the session's begin, which the client stores as `startMs` (Date.now() at begin, the same
 *   instant its tick interval is anchored on) in its local-storage entry. From there `runFor` moves time only as the
 *   case says, and `runFor` (not fastForward, which coalesces) fires the 5 s interval once per tick.
 * - **Activity** is trusted: page.keyboard typing into an open pane's textarea in the segment editor (keydown and input),
 *   a Shift key on the book glossary page. Nothing is saved, so nothing is written to the real books/ tree; no case
 *   navigates away from a pane with unsaved text, which would raise the editor's beforeunload prompt.
 * - **Flushing.** The client POSTs its queue from the tick timer, one POST at a time. A case flushes at a tick boundary:
 *   it waits until no ticks POST is in flight, then crosses the boundary and waits for that POST's 204. The batch must
 *   carry the boundary's tick, or the harness, not PR 2, failed (asserted so).
 * - **Presence** is emulated by helpers/presence.js (call 9). These cases leave every page present; the emulation is
 *   installed so every page starts from the same state as the cases that move it.
 * - **One consenting editor per case** (call 13; calibration-seed.js), consented through the real route (call 12).
 * - **A case runs once per server.** Its editor's sessions stay in the research file, so a second run of the same case
 *   against the same server (`--retries`, `--repeat-each`) puts a second session of that editor on the same page time,
 *   and overlap netting (design §8.3) leaves it about 0 active. That is not a PR 2 finding, so every case asserts the
 *   overlap it expects BEFORE its values, labelled as the harness's: such a rerun fails there, naming its cause. Each
 *   run of the project starts a fresh server and directory.
 */

const T0 = Date.UTC(2026, 0, 12, 9, 0, 0); // a fixed page time, never the real clock
const HOUR_MS = 3600000;
const TICK_MS = 5000; // the session answer must say the same (asserted in openPage)
const PARAMS = {
  idleThresholdMs: 30000,
  lookupLimitMs: 60000,
  tickMs: TICK_MS,
  lossLimitShare: null,
};
const KEY_EVERY_MS = 2000;
/** How long after the session's begin the clock is paused: before the first tick, after the page has settled. */
const PAUSE_AFTER_BEGIN_MS = 2000;
/** The least real time left before the pause point when the pause is asked for. */
const PAUSE_MARGIN_MS = 500;
const BASE_URL = `http://localhost:${CAL.port}`;
const LINE = '#research-capture-line';

/**
 * The token's `sub` as production mints it: a string (services/auth.js createToken takes it from the Microsoft account
 * id). researchTicks refuses a caller whose id is not a string, so a test token with a numeric `sub` (auth.js's default
 * shape) is refused a session (measured 2026-11-30: `{capture: false}` for every consenting editor).
 * @returns {any}
 */
const subOf = (editor) => String(editor.providerId);

const unitUrl = (chapter, moduleId) =>
  `/editor?book=${CALIBRATION_BOOK}&chapter=${chapter}&module=${moduleId}`;
const GLOSSARY_URL = `/book-glossary?book=${CALIBRATION_BOOK}`;

/** |computed − truth| < one tick (see the header). */
function expectWithinOneTick(computed, truth, what) {
  expect(
    Math.abs(computed - truth),
    `${what}: computed ${computed} ms, truth ${truth} ms (must differ by less than ${TICK_MS} ms)`
  ).toBeLessThan(TICK_MS);
}

/** Times from `from` (exclusive) to `to` (inclusive) at every multiple of `every`, all measured from the begin. */
const everyFrom = (from, to, every) => {
  const out = [];
  for (let t = Math.floor(from / every) * every + every; t <= to; t += every) out.push(t);
  return out;
};

/** Counts the page's ticks POSTs in flight (a beacon sent as a page is left is not seen; no case here leaves one). */
function trackTickPosts(page) {
  const tracker = { inFlight: 0, sent: 0 };
  const isTicks = (req) => req.method() === 'POST' && req.url().endsWith('/api/research/ticks');
  page.on('request', (req) => {
    if (!isTicks(req)) return;
    tracker.inFlight += 1;
    tracker.sent += 1;
  });
  const done = (req) => {
    if (isTicks(req)) tracker.inFlight -= 1;
  };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  return tracker;
}

/**
 * A signed-in page for one case's editor, with presence emulated and the clock installed at `t0`, and a
 * tracker of its ticks POSTs. Resolves once the page has been asked to load `url`, with the session answer.
 */
async function loadPage(context, editor, url, t0) {
  const page = await context.newPage();
  await loginAs(page, roleOf(editor), subOf(editor));
  await installPresence(page);
  await page.clock.install({ time: t0 });
  const tracker = trackTickPosts(page);
  const answered = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/api/research/session')
  );
  await page.goto(url);
  const answer = await (await answered).json();
  return { page, tracker, answer };
}

/**
 * Open `url` for a consenting editor and pause the clock once the session has begun. Resolves to the timeline:
 * `elapsed` is the page time since the session's begin, advanced only by advanceTo.
 */
async function openPage(context, editor, url, t0) {
  const { page, tracker, answer } = await loadPage(context, editor, url, t0);
  expect(answer, 'the session answer for a consenting editor').toMatchObject({
    capture: true,
    tickMs: TICK_MS,
  });
  expect(typeof answer.idleCapMs).toBe('number');
  await expect.poll(() => page.evaluate(() => ActivityTicks.sessionId())).toBe(answer.sessionId);
  const { startMs, wallNow } = await page.evaluate((id) => {
    const entry = JSON.parse(localStorage.getItem(`research-ticks:${id}`) || 'null');
    return { startMs: entry ? entry.startMs : null, wallNow: Date.now() };
  }, answer.sessionId);
  expect(typeof startMs, "the client's local-storage entry holds the session's begin").toBe(
    'number'
  );
  const pauseAt = startMs + PAUSE_AFTER_BEGIN_MS;
  // Harness precondition: the pause must land before the first tick and after now.
  expect(
    wallNow,
    'harness: the clock must be paused before PAUSE_AFTER_BEGIN_MS has passed'
  ).toBeLessThan(pauseAt - PAUSE_MARGIN_MS);
  await page.clock.pauseAt(pauseAt);
  await expect(page.locator(LINE)).toBeVisible();
  return { page, tracker, answer, sessionId: answer.sessionId, elapsed: PAUSE_AFTER_BEGIN_MS };
}

/** Open a pane in the segment editor and put the keyboard in its textarea (the click is activity too). */
async function openPane(tl) {
  const rows = tl.page.locator('#segments-body tr:has(.btn-edit)');
  await expect(rows.first()).toBeVisible({ timeout: 15000 });
  const row = rows.nth(Math.floor((await rows.count()) / 2));
  await row.locator('.btn-edit').first().click();
  const textarea = row.locator('.edit-panel.active textarea');
  await expect(textarea).toBeVisible();
  await textarea.focus();
}

/** Move page time forward to `t` (ms since the session's begin). */
async function advanceTo(tl, t) {
  if (t < tl.elapsed) throw new Error(`harness: cannot move back from ${tl.elapsed} to ${t}`);
  if (t > tl.elapsed) await tl.page.clock.runFor(t - tl.elapsed);
  tl.elapsed = t;
}

/** At each of `times` (ms since the begin, ascending), one trusted key: `x` in a pane, Shift elsewhere. */
async function keysAt(tl, times, key) {
  for (const t of times) {
    await advanceTo(tl, t);
    if (key === 'type') await tl.page.keyboard.type('x');
    else await tl.page.keyboard.press(key);
  }
}

/**
 * Cross the tick boundary `t` with nothing in flight, so its POST carries the whole queue, and wait for its 204.
 * Every record here is one tick, so the boundary's tick is seq t / TICK_MS.
 */
async function flushAt(tl, t) {
  if (t % TICK_MS !== 0) throw new Error(`harness: ${t} is not a tick boundary`);
  await advanceTo(tl, t - 1);
  await expect.poll(() => tl.tracker.inFlight, { timeout: 10000 }).toBe(0);
  await tl.page.waitForTimeout(100); // real time, for the page to run the last POST's answer
  const posted = tl.page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/api/research/ticks')
  );
  await advanceTo(tl, t);
  const response = await posted;
  expect(response.status(), 'only a 204 acknowledges a ticks POST').toBe(204);
  const seqs = (response.request().postDataJSON().ticks || []).map((r) => r.seq);
  expect(seqs, "harness: the flush's batch carries the boundary's tick").toContain(t / TICK_MS);
  await expect.poll(() => tl.tracker.inFlight, { timeout: 10000 }).toBe(0);
}

/** Read the throwaway research file (synthetic data; read-only) and analyse one editor's sessions. */
async function analyse(sessionId, idleCapMs) {
  const db = new Database(CAL.researchDb, { readonly: true, fileMustExist: true });
  let rows;
  try {
    rows = readCalibrationRows(db);
  } finally {
    db.close();
  }
  const own = rows.sessions.find((s) => s.sessionId === sessionId);
  expect(own, `the research file holds session ${sessionId}`).toBeTruthy();
  const sessions = rows.sessions.filter((s) => s.editorKey === own.editorKey);
  const records = rows.records.filter((r) => r.editorKey === own.editorKey);
  const result = computeActiveTime(sessions, records, { ...PARAMS, idleCapMs });
  const session = result.sessions.find((s) => s.sessionId === sessionId);
  await test.info().attach(`rows for ${sessionId}`, {
    contentType: 'application/json',
    body: JSON.stringify({ sessions, records, result }, null, 1),
  });
  return { session, records: records.filter((r) => r.sessionId === sessionId) };
}

/**
 * Harness check, run before any value: no session of this editor overlaps another. A rerun of a case on the same
 * server puts the editor's second session on the same page time (see the header); this names that cause.
 */
function expectNoOverlap(session) {
  expect(
    session.flags.overlapMs,
    'harness: no other session of this editor overlaps (a rerun on this server?)'
  ).toBe(0);
}

/** The id of the editor's consent interval (its starting `consented` row, the throwaway sessions.db), or null. */
function liveIntervalOf(editor) {
  const sdb = new Database(CAL.sessionsDb, { readonly: true, fileMustExist: true });
  try {
    const row = sdb
      .prepare(
        `SELECT c.interval_id AS intervalId
           FROM research_consent c JOIN users u ON u.id = c.user_id
          WHERE u.provider_id = ? AND c.decision = 'consented' AND c.interval_id = c.id`
      )
      .get(String(editor.providerId));
    return row ? Number(row.intervalId) : null;
  } finally {
    sdb.close();
  }
}

/** Record a case's computed figures in the test's annotations (read from a JSON report). */
function note(name, figures) {
  test
    .info()
    .annotations.push({ type: 'calibration', description: JSON.stringify({ name, ...figures }) });
}

/** A fresh browser context on the calibration server. */
const newContext = (browser) => browser.newContext({ baseURL: BASE_URL });

/** An active stretch: a key every 2 s from the pause to the last key, flushed at `ticks` ticks. */
async function activeStretch(tl, ticks, { onTick } = {}) {
  const end = ticks * TICK_MS;
  for (let k = 1; k < ticks; k += 1) {
    await keysAt(tl, everyFrom(tl.elapsed, k * TICK_MS, KEY_EVERY_MS), 'type');
    await advanceTo(tl, k * TICK_MS);
    if (onTick) await onTick(k);
  }
  await keysAt(tl, everyFrom(tl.elapsed, end - KEY_EVERY_MS / 2, KEY_EVERY_MS), 'type');
  await flushAt(tl, end);
}

test.describe('B1 calibration: the real tick chain against known truths (design §8.4)', () => {
  test.beforeAll(async ({ playwright }) => {
    // Each case's editor consents through the real route, which also mints its key (call 12); the decliner declines.
    for (const [name, editor] of Object.entries(CALIBRATION_EDITORS)) {
      const api = await playwright.request.newContext({
        baseURL: BASE_URL,
        extraHTTPHeaders: {
          Authorization: `Bearer ${getTestToken(roleOf(editor), subOf(editor))}`,
        },
      });
      try {
        const decision = name === 'decliner' ? 'declined' : 'consented';
        const res = await api.post('/api/research/consent', {
          data: { decision, textVersion: CALIBRATION_TEXT.version },
        });
        expect(res.status(), `consent for ${name}`).toBe(200);
        expect((await res.json()).state).toBe(decision);
      } finally {
        await api.dispose();
      }
    }
  });

  test('active_stretch_counts_n_ticks', async ({ browser }) => {
    // All real. Truth: typing every 2 s for 12 ticks, flushed at the 12th: `editing` active 12 × 5 s.
    const TICKS = 12;
    const TRUTH_MS = TICKS * TICK_MS;
    const context = await newContext(browser);
    try {
      const tl = await openPage(
        context,
        CALIBRATION_EDITORS.active,
        unitUrl(HELD_CHAPTER, HELD_MODULE),
        T0
      );
      await openPane(tl);
      await activeStretch(tl, TICKS);
      const { session } = await analyse(tl.sessionId, tl.answer.idleCapMs);
      note('active_stretch_counts_n_ticks', {
        truthMs: TRUTH_MS,
        editingActiveMs: session.byMode.editing?.activeMs,
        clockAnomalies: session.flags.clockAnomalies,
        lossShare: session.loss.share,
      });
      expectNoOverlap(session);
      expect(Object.keys(session.byMode)).toEqual(['editing']);
      expectWithinOneTick(session.byMode.editing.activeMs, TRUTH_MS, 'editing active time');
      expect(session.flags.clockAnomalies).toBe(0);
      expect(session.loss.share).toBe(0);
    } finally {
      await context.close();
    }
  });

  test('idle_stretch_counts_only_within_threshold', async ({ browser }) => {
    // All real. Typing every 2 s for 15 s, then 120 s with no activity. Truth: (last keystroke − the first tick's
    // start) + the idle threshold. The first tick starts at the session's begin, the timeline's origin.
    const TYPING_MS = 15000;
    const QUIET_MS = 120000;
    const KEYS = everyFrom(PAUSE_AFTER_BEGIN_MS, TYPING_MS, KEY_EVERY_MS).filter(
      (t) => t < TYPING_MS
    );
    const LAST_KEY_MS = KEYS[KEYS.length - 1];
    const FIRST_TICK_START_MS = 0; // the first tick runs from the begin (its durMs counts from there)
    const TRUTH_MS = LAST_KEY_MS - FIRST_TICK_START_MS + PARAMS.idleThresholdMs;
    const context = await newContext(browser);
    try {
      const tl = await openPage(
        context,
        CALIBRATION_EDITORS.idle,
        unitUrl(HELD_CHAPTER, HELD_MODULE),
        T0
      );
      await openPane(tl);
      await keysAt(tl, KEYS, 'type');
      const end = TYPING_MS + QUIET_MS; // a tick boundary
      for (let t = Math.ceil(tl.elapsed / TICK_MS) * TICK_MS; t < end; t += TICK_MS) {
        await advanceTo(tl, t);
      }
      await flushAt(tl, end);
      const { session } = await analyse(tl.sessionId, tl.answer.idleCapMs);
      note('idle_stretch_counts_only_within_threshold', {
        truthMs: TRUTH_MS,
        lastKeyMs: LAST_KEY_MS,
        activeMs: session.totals.activeMs,
        clockAnomalies: session.flags.clockAnomalies,
        lossShare: session.loss.share,
      });
      expectNoOverlap(session);
      expectWithinOneTick(session.totals.activeMs, TRUTH_MS, 'active time');
      expect(session.flags.clockAnomalies).toBe(0);
      // A lost tick 9 (the one carrying the threshold's last 4000 ms) computes 40000, inside the bound: loss says so.
      expect(session.loss.share, 'every tick the session issued arrived').toBe(0);
    } finally {
      await context.close();
    }
  });

  test('system_clock_jump_changes_nothing_but_one_flag', async ({ browser }) => {
    // All real: Date.now() moves +1 h after the 6th of 12 ticks (setSystemTime moves the wall clock only). Truth:
    // the active stretch's 12 × 5 s, unchanged, and exactly one clock anomaly.
    const TICKS = 12;
    const JUMP_AFTER_TICK = 6;
    const TRUTH_MS = TICKS * TICK_MS;
    const context = await newContext(browser);
    try {
      const tl = await openPage(
        context,
        CALIBRATION_EDITORS.clockJump,
        unitUrl(HELD_CHAPTER, HELD_MODULE),
        T0
      );
      await openPane(tl);
      await activeStretch(tl, TICKS, {
        onTick: async (k) => {
          if (k !== JUMP_AFTER_TICK) return;
          const wallNow = await tl.page.evaluate(() => Date.now());
          await tl.page.clock.setSystemTime(wallNow + HOUR_MS);
        },
      });
      const { session } = await analyse(tl.sessionId, tl.answer.idleCapMs);
      note('system_clock_jump_changes_nothing_but_one_flag', {
        truthMs: TRUTH_MS,
        activeMs: session.totals.activeMs,
        clockAnomalies: session.flags.clockAnomalies,
        lossShare: session.loss.share,
      });
      expectNoOverlap(session);
      expectWithinOneTick(session.totals.activeMs, TRUTH_MS, 'active time');
      expect(session.flags.clockAnomalies).toBe(1);
      expect(session.loss.share, 'every tick the session issued arrived').toBe(0);
    } finally {
      await context.close();
    }
  });

  test('each_mode_is_stamped_and_counted', async ({ browser }) => {
    // All real. Four active ticks on each page, flushed at the 4th. Truth: each mode's active time 4 × 5 s.
    // The holder opens two pages; they get page times an hour apart, as two visits in a row would, because overlap is
    // netted per editor on the wall clock and two visits of one editor at the same page time would overlap.
    const TICKS = 4;
    const END_MS = TICKS * TICK_MS;
    const TRUTH_MS = TICKS * TICK_MS;
    const visits = [
      {
        mode: 'editing',
        editor: CALIBRATION_EDITORS.modeHolder,
        url: unitUrl(HELD_CHAPTER, HELD_MODULE),
        t0: T0,
      },
      {
        mode: 'review',
        editor: CALIBRATION_EDITORS.modeReviewer,
        url: unitUrl(HELD_CHAPTER, HELD_MODULE),
        t0: T0,
      },
      {
        mode: 'unassigned',
        editor: CALIBRATION_EDITORS.modeHolder,
        url: unitUrl(UNHELD_CHAPTER, UNHELD_MODULE),
        t0: T0 + HOUR_MS,
      },
      {
        mode: 'term-decision',
        editor: CALIBRATION_EDITORS.modeGlossary,
        url: GLOSSARY_URL,
        t0: T0,
      },
    ];
    const figures = {};
    for (const visit of visits) {
      const context = await newContext(browser);
      try {
        const tl = await openPage(context, visit.editor, visit.url, visit.t0);
        const glossary = visit.url === GLOSSARY_URL;
        if (!glossary) await openPane(tl);
        const key = glossary ? 'Shift' : 'type';
        for (let k = 1; k < TICKS; k += 1) {
          await keysAt(tl, everyFrom(tl.elapsed, k * TICK_MS, KEY_EVERY_MS), key);
          await advanceTo(tl, k * TICK_MS);
        }
        await keysAt(tl, everyFrom(tl.elapsed, END_MS - KEY_EVERY_MS / 2, KEY_EVERY_MS), key);
        await flushAt(tl, END_MS);
        const { session, records } = await analyse(tl.sessionId, tl.answer.idleCapMs);
        figures[visit.mode] = {
          modes: Object.keys(session.byMode),
          activeMs: session.byMode[visit.mode]?.activeMs,
          clockAnomalies: session.flags.clockAnomalies,
          overlapMs: session.flags.overlapMs,
          acts: records.map((r) => r.acts),
        };
        expectNoOverlap(session);
        // Harness check: four ticks are within the idle threshold even with no activity at all, so the truth cannot
        // tell whether the keys registered. Every tick must have counted one (the Shift key on the glossary page
        // included); otherwise the harness, not PR 2, failed.
        expect(records.length, `harness: ${visit.mode}: the session has its ticks`).toBe(TICKS);
        for (const r of records) {
          expect(r.acts, `harness: ${visit.mode}: tick ${r.seq} counted activity`).toBeGreaterThan(
            0
          );
        }
        expect(Object.keys(session.byMode), `${visit.mode}: every record stamped so`).toEqual([
          visit.mode,
        ]);
        expectWithinOneTick(
          session.byMode[visit.mode].activeMs,
          TRUTH_MS,
          `${visit.mode} active time`
        );
        expect(session.flags.clockAnomalies).toBe(0);
      } finally {
        await context.close();
      }
    }
    note('each_mode_is_stamped_and_counted', { truthMs: TRUTH_MS, figures });
  });

  test('decliner_is_never_captured', async ({ browser }) => {
    // All real. Truth: the page shows no consent line; no session row and no tick row for the editor's key, and the
    // decliner has no key at all (declining starts no consent interval, and keys are minted per interval).
    const readIds = () => {
      const db = new Database(CAL.researchDb, { readonly: true, fileMustExist: true });
      try {
        return {
          sessions: db
            .prepare('SELECT session_id AS id FROM research_sessions ORDER BY 1')
            .all()
            .map((r) => r.id),
          ticks: db
            .prepare(
              `SELECT session_id || ':' || seq AS id FROM research_ticks ORDER BY session_id, seq`
            )
            .all()
            .map((r) => r.id),
          keyIntervals: db
            .prepare('SELECT interval_id AS id FROM editor_keys ORDER BY 1')
            .all()
            .map((r) => Number(r.id)),
        };
      } finally {
        db.close();
      }
    };
    const before = readIds();
    // Control: the instrument sees rows. Every consenting editor's key is minted at consent (beforeAll), in any case
    // order; the active-stretch case's editor's interval must be among the keys read.
    expect(
      before.keyIntervals,
      "control: the key query sees a consenting editor's interval"
    ).toContain(liveIntervalOf(CALIBRATION_EDITORS.active));
    const context = await newContext(browser);
    try {
      const { page, tracker, answer } = await loadPage(
        context,
        CALIBRATION_EDITORS.decliner,
        unitUrl(HELD_CHAPTER, HELD_MODULE),
        T0
      );
      // The page did ask (the control), and was refused.
      expect(answer).toMatchObject({ capture: false });
      await expect(page.locator('#segments-body tr').first()).toBeVisible({ timeout: 15000 });
      await page.clock.runFor(3 * TICK_MS); // three ticks' time: a capturing page would have posted by now
      expect(await page.evaluate(() => ActivityTicks.sessionId())).toBeNull();
      expect(tracker.sent).toBe(0);
      await expect(page.locator(LINE)).toHaveAttribute('hidden', '');
      await expect(page.locator(LINE)).toBeHidden();
    } finally {
      await context.close();
    }
    const after = readIds();
    expect(after.sessions, 'no session row was added').toEqual(before.sessions);
    expect(after.ticks, 'no tick row was added').toEqual(before.ticks);
    expect(after.keyIntervals, 'no key was minted').toEqual(before.keyIntervals);
    // The decliner's own consent rows (the throwaway sessions.db, synthetic): declined, with no interval, so no key.
    const sdb = new Database(CAL.sessionsDb, { readonly: true, fileMustExist: true });
    try {
      const rows = sdb
        .prepare(
          `SELECT c.decision, c.interval_id AS intervalId
             FROM research_consent c JOIN users u ON u.id = c.user_id
            WHERE u.provider_id = ?`
        )
        .all(String(CALIBRATION_EDITORS.decliner.providerId));
      expect(rows).toEqual([{ decision: 'declined', intervalId: null }]);
    } finally {
      sdb.close();
    }
  });

  test('research_paths_never_reach_the_server_log', async ({ page }) => {
    // All real; runs after the other cases (one worker, file order), so their research traffic is in the log. Truth:
    // no line of the server's output names /api/research/; control: it holds the line for a /api/health request made
    // now, after all research traffic. The logger writes through an async transport, so the control is awaited.
    const db = new Database(CAL.researchDb, { readonly: true, fileMustExist: true });
    try {
      const sessions = db.prepare('SELECT session_id FROM research_sessions').all();
      expect(
        sessions.length,
        'research requests reached this server during the run'
      ).toBeGreaterThan(0);
    } finally {
      db.close();
    }
    const offset = fs.statSync(CAL.logFile).size;
    await page.request.get('/api/health'); // any answer is logged, a degraded one included
    // `offset` counts bytes, and the log holds multi-byte characters, so the tail is cut from the bytes.
    await expect
      .poll(() => fs.readFileSync(CAL.logFile).subarray(offset).toString('utf8'), {
        timeout: 10000,
      })
      .toMatch(/\/api\/health/);
    const lines = fs.readFileSync(CAL.logFile, 'utf8').split('\n');
    expect(lines.filter((line) => /\/api\/research\//i.test(line))).toEqual([]);
  });
});

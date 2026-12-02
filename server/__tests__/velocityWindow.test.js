/**
 * The status page's velocity and weekly-progress figures count their whole period, not a page of rows (register
 * §C274).
 *
 * The analytics route read each velocity type through activityLog.search({ type, limit: 500 }), once per period, and
 * the approvals once per week, then cut by date in JavaScript; the dashboard read its 7-day velocity the same way with
 * limit 200. search caps every page at 200 rows, so each figure counted at most the newest 200 rows of its type,
 * whatever the period held. Rows are planted with explicit times; a batch planted in one second counts the same in
 * any order.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// Env BEFORE any server require: the DB path and JWT config are read at module load.
const work = mkdtempSync(path.join(tmpdir(), 'velocity-window-'));
process.env.SESSIONS_DB_PATH = path.join(work, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'prufa-leyndarmal';

const express = require('express');
const cookieParser = require('cookie-parser');

const MINE = 'efnafraedi-2e';
const OTHER = 'liffraedi-2e';
const DAY = 24 * 3600 * 1000;

const READERS = {
  admin: { id: 'p-admin', role: 'admin' }, // no row: the token's role stands
  head: { id: 'p-head', role: 'head-editor' }, // head editor of MINE
};

let server;
let base;
let createToken;
let db;

/** SQLite UTC "YYYY-MM-DD HH:MM:SS" of a time in ms. */
const sqlAt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
/** `minutes` before now, in created_at's form. */
const ago = (minutes) => sqlAt(Date.now() - minutes * 60_000);

/** Plant `count` rows of `type` at one time `at`, in `book`. */
function plant(type, count, at, book = MINE) {
  const ins = db.prepare(
    `INSERT INTO activity_log (type, user_id, username, book, chapter, section, description, created_at)
     VALUES (?, 'u-1', 'Ritstjóri', ?, '1', 'm1', 'x', ?)`
  );
  db.transaction(() => {
    for (let i = 0; i < count; i++) ins.run(type, book, at);
  })();
}

beforeAll(async () => {
  require('../services/migrationRunner').runAllMigrations();
  ({ createToken } = require('../services/auth'));
  const Database = require('better-sqlite3');
  db = new Database(process.env.SESSIONS_DB_PATH);
  const headId = Number(
    db
      .prepare(
        `INSERT INTO users (provider_id, provider_username, display_name, role, is_active)
         VALUES (?, 'head@skoli.example', 'head', 'head-editor', 1)`
      )
      .run(READERS.head.id).lastInsertRowid
  );
  require('../services/userService').assignBookAccess(headId, MINE, 'head-editor', 'test');
  const app = express();
  app.use(cookieParser());
  app.use('/api/status', require('../routes/status'));
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  rmSync(work, { recursive: true, force: true });
});

async function get(readerName, url) {
  const reader = READERS[readerName];
  const token = createToken({
    id: reader.id,
    username: `${readerName}@skoli.example`,
    name: readerName,
    role: reader.role,
    books: [],
  });
  const res = await fetch(base + url, { headers: { cookie: `auth_token=${token}` } });
  expect(res.status).toBe(200);
  return res.json();
}

const analytics = (reader = 'admin') => get(reader, '/api/status/analytics');
const dashboard = (reader = 'admin') => get(reader, '/api/status/dashboard');

/** The week in `weeks` whose span holds `atMs`, found by its start (weeks run back to back, 7 days each). */
function weekHolding(weeks, atMs) {
  return weeks.find((w) => {
    const start = Date.parse(w.weekStart);
    return start <= atMs && atMs < start + 7 * DAY;
  });
}

describe("the analytics velocity counts each period's rows, not 200 per type (§C274)", () => {
  it('a type past 200 rows in a period is counted whole, beside the other two types', async () => {
    db.exec('DELETE FROM activity_log');
    plant('segment_edit_approved', 250, ago(60)); // past the cap, inside every period
    plant('review_approved', 1, ago(10 * 24 * 60)); // inside 14 and 30 days
    plant('segment_edits_applied', 1, ago(20 * 24 * 60)); // inside 30 days
    plant('segment_edit_approved', 1, ago(40 * 24 * 60)); // control: outside every period
    plant('segment_edit_saved', 50, ago(60)); // control: not a velocity type
    plant('module_marked_done', 30, ago(60)); // control: not a velocity type
    const { velocity } = await analytics();
    expect(velocity.last7days.total).toBe(250);
    expect(velocity.last14days.total).toBe(251);
    expect(velocity.last30days.total).toBe(252);
  });
});

describe('the weekly progress counts each week whole (§C274)', () => {
  it("a week past 200 approvals is counted whole, and an older week keeps its own; other types don't count", async () => {
    db.exec('DELETE FROM activity_log');
    const before = (await analytics()).weeklyProgress;
    expect(before).toHaveLength(8);
    // Mid-week in past full weeks, so a week's turn between the two requests moves no row out of its week.
    const busyAt = Date.parse(before[6].weekStart) + 3.5 * DAY;
    const olderAt = Date.parse(before[4].weekStart) + 3.5 * DAY;
    const outsideAt = Date.parse(before[0].weekStart) - 3 * DAY;
    plant('review_approved', 250, sqlAt(busyAt));
    plant('review_approved', 1, sqlAt(olderAt));
    plant('segment_edit_approved', 5, sqlAt(olderAt)); // control: a velocity type, but not an approval
    plant('review_approved', 1, sqlAt(outsideAt)); // control: older than the eight weeks
    const weeks = (await analytics()).weeklyProgress;
    expect(weekHolding(weeks, busyAt).completedSections).toBe(250);
    expect(weekHolding(weeks, olderAt).completedSections).toBe(1);
    expect(weeks.reduce((sum, w) => sum + w.completedSections, 0)).toBe(251);
  });
});

describe("the dashboard's 7-day velocity counts the week's rows, not 200 per type (§C274)", () => {
  it('a type past 200 rows in the week is counted whole', async () => {
    db.exec('DELETE FROM activity_log');
    plant('segment_edit_approved', 250, ago(60));
    plant('review_approved', 1, ago(3 * 24 * 60));
    plant('segment_edits_applied', 1, ago(8 * 24 * 60)); // control: outside the 7 days
    plant('segment_edit_saved', 50, ago(60)); // control: not a velocity type
    const { metrics } = await dashboard();
    expect(metrics.velocity.sectionsPerWeek).toBe(251);
  });
});

describe("a head editor's velocity figures hold only their books' rows", () => {
  it('another book is left out of all three figures; an admin counts both', async () => {
    db.exec('DELETE FROM activity_log');
    const at = ago(60);
    plant('review_approved', 3, at, MINE);
    plant('review_approved', 5, at, OTHER);
    const atMs = Date.parse(at.replace(' ', 'T') + 'Z');
    const head = await analytics('head');
    expect(head.velocity.last7days.total).toBe(3);
    expect(weekHolding(head.weeklyProgress, atMs).completedSections).toBe(3);
    expect((await dashboard('head')).metrics.velocity.sectionsPerWeek).toBe(3);
    // Control: the other book's rows are there to leave out.
    const admin = await analytics('admin');
    expect(admin.velocity.last7days.total).toBe(8);
    expect(weekHolding(admin.weeklyProgress, atMs).completedSections).toBe(8);
    expect((await dashboard('admin')).metrics.velocity.sectionsPerWeek).toBe(8);
  });
});

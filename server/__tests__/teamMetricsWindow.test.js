/**
 * The status page's per-person figures count 30 days of activity, not a page of rows (register §C222's final review).
 *
 * The analytics route read them through activityLog.search({ limit: 1000 }), and search caps every page at 200 rows,
 * so the figures saw only the newest 200 rows of the reader's books, whatever the 30 days held. "Merkja sem lokið"
 * presses, which the figures skip, also took rows of that window before they were skipped. Rows are planted with
 * explicit times (rows logged in one second sort in no fixed order).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// Env BEFORE any server require: the DB path and JWT config are read at module load.
const work = mkdtempSync(path.join(tmpdir(), 'team-metrics-window-'));
process.env.SESSIONS_DB_PATH = path.join(work, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'prufa-leyndarmal';

const express = require('express');
const cookieParser = require('cookie-parser');

const BOOK = 'efnafraedi-2e';
let server;
let base;
let createToken;
let db;

/** SQLite UTC "YYYY-MM-DD HH:MM:SS", `minutes` before now. */
const ago = (minutes) =>
  new Date(Date.now() - minutes * 60_000).toISOString().slice(0, 19).replace('T', ' ');

function plant(rows) {
  const ins = db.prepare(
    `INSERT INTO activity_log (type, user_id, username, book, chapter, section, description, created_at)
     VALUES (?, ?, ?, ?, '1', 'm1', 'x', ?)`
  );
  db.transaction(() => {
    for (const r of rows) ins.run(r.type, `u-${r.username}`, r.username, BOOK, r.at);
  })();
}

beforeAll(async () => {
  require('../services/migrationRunner').runAllMigrations();
  ({ createToken } = require('../services/auth'));
  const Database = require('better-sqlite3');
  db = new Database(process.env.SESSIONS_DB_PATH);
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

async function teamMetrics() {
  const token = createToken({
    id: 'p-admin',
    username: 'admin@skoli.example',
    name: 'admin',
    role: 'admin',
    books: [],
  });
  const res = await fetch(`${base}/api/status/analytics`, {
    headers: { cookie: `auth_token=${token}` },
  });
  expect(res.status).toBe(200);
  return (await res.json()).teamMetrics;
}

const byName = (metrics) => Object.fromEntries(metrics.map((m) => [m.username, m.totalActions]));

describe('the per-person figures count 30 days, not 200 rows (§C222)', () => {
  it('an editor whose work is older than the newest 200 rows, within the 30 days, is counted', async () => {
    db.exec('DELETE FROM activity_log');
    plant([{ type: 'segment_edit_saved', username: 'Gamli', at: ago(10 * 24 * 60) }]); // 10 days ago
    plant(
      Array.from({ length: 250 }, (_, i) => ({
        type: 'segment_edit_saved',
        username: 'Fjöldi',
        at: ago(60 + i), // the last few hours, newer than Gamli's
      }))
    );
    plant([{ type: 'segment_edit_saved', username: 'Forn', at: ago(40 * 24 * 60) }]); // control: outside the 30 days
    const counts = byName(await teamMetrics());
    expect(counts.Gamli).toBe(1);
    expect(counts['Fjöldi']).toBe(250);
    expect(counts.Forn).toBeUndefined();
  });

  it('"Merkja sem lokið" presses take no rows from the window', async () => {
    db.exec('DELETE FROM activity_log');
    plant([{ type: 'segment_edit_saved', username: 'Eldri', at: ago(5 * 24 * 60) }]);
    plant(
      Array.from({ length: 250 }, (_, i) => ({
        type: 'module_marked_done',
        username: 'Ýtir',
        at: ago(60 + i),
      }))
    );
    const counts = byName(await teamMetrics());
    expect(counts.Eldri).toBe(1);
    expect(counts['Ýtir']).toBeUndefined(); // presses are never a per-person count ([USER], 2026-11-17)
  });
});

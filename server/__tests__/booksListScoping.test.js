/**
 * §C301 parts 2 and 3: the book a book list opens on.
 *
 * `public/js/bookSelector.js` keeps a select's own value, else the browser's stored choice, else
 * `books[0]` of GET /api/books/list. That list was alphabetical, so with nothing stored every page
 * opened on Eðlisfræði, whoever had signed in (PR #367's audit, 2026-08-06; seen again 2026-12-06).
 * PR #367 moved the session's `books` first, but sign-in fills that claim from `getHeadEditorBooks`,
 * so it names a head editor's books and never an editor's. The route therefore also asks the
 * account which books it works on: a book-access row or a chapter assignment
 * (`userService.getBooksWorkedOn`).
 *
 * The route stays PUBLIC: the anonymous feedback form fills its book list from it. A missing,
 * unreadable or row-less session must get the plain list, never a refusal. Do not "fix" a failure
 * here by adding requireAuth.
 *
 * Driven over HTTP through the real router and its middleware, with the session as a cookie, on a
 * database built by every real migration (freshMigratedDb).
 */
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// Env BEFORE any server require: resolveDbPath() and the JWT secret are read at module load.
const freshMigratedDb = require('./helpers/freshMigratedDb');
const built = freshMigratedDb();
process.env.SESSIONS_DB_PATH = built.path;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const CHEM = 'efnafraedi-2e';
const LIF = 'liffraedi-2e';
const ORV = 'orverufraedi';

// Invented personas; `sub` is the account id a users row's provider_id holds.
const ED_CHAPTER = { sub: 'u-ed-kafli', username: 'ed-kafli', role: 'editor', books: [] };
const ED_ACCESS = { sub: 'u-ed-adgangur', username: 'ed-adgangur', role: 'editor', books: [] };
const HE_ROW = { sub: 'u-he-orv', username: 'he-orv', role: 'head-editor', books: [] };
const VISITOR = { sub: 'u-gestur', username: 'gestur', role: 'viewer', books: [] };

let server;
let base;
let plain; // the anonymous answer, read once

function mint(p) {
  return jwt.sign(
    { sub: p.sub, username: p.username, name: p.username, role: p.role, books: p.books },
    process.env.JWT_SECRET,
    { issuer: 'namsbokasafn-pipeline', expiresIn: '10m' }
  );
}

async function list(cookie) {
  const res = await fetch(`${base}/api/books/list`, {
    headers: cookie ? { cookie: `auth_token=${cookie}` } : {},
  });
  return { status: res.status, books: (await res.json()).books };
}

const slugs = (books) => books.map((b) => b.slug);
const isAlphabetical = (books) => {
  const labels = books.map((b) => b.label);
  return (
    JSON.stringify(labels) === JSON.stringify([...labels].sort((a, b) => a.localeCompare(b, 'is')))
  );
};

beforeAll(async () => {
  const { db } = built;
  const addUser = db.prepare(
    `INSERT INTO users (provider_id, provider_username, display_name, role, is_active)
     VALUES (?, ?, ?, ?, 1)`
  );
  const id = (p) => Number(addUser.run(p.sub, p.username, p.username, p.role).lastInsertRowid);
  const edChapter = id(ED_CHAPTER);
  const edAccess = id(ED_ACCESS);
  const heRow = id(HE_ROW);
  db.prepare(
    `INSERT INTO user_chapter_assignments (user_id, book_slug, chapter) VALUES (?, ?, 1)`
  ).run(edChapter, CHEM);
  const access = db.prepare(
    `INSERT INTO user_book_access (user_id, book_slug, role_for_book) VALUES (?, ?, ?)`
  );
  access.run(edAccess, LIF, 'editor');
  access.run(heRow, ORV, 'head-editor');
  db.close();

  const app = express();
  app.use(cookieParser());
  app.use('/api/books', require('../routes/books'));
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  plain = (await list()).books;
});

afterAll(() => server?.close());

describe('GET /api/books/list with no usable session gives the plain list', () => {
  it('answers an anonymous request with every book, alphabetically', async () => {
    const r = await list();
    expect(r.status).toBe(200);
    expect(r.books.length).toBeGreaterThan(3);
    expect(isAlphabetical(r.books)).toBe(true);
  });

  it('answers an unreadable token with the plain list, not a refusal', async () => {
    const r = await list('not-a-jwt');
    expect(r.status).toBe(200);
    expect(slugs(r.books)).toEqual(slugs(plain));
  });

  it('answers a signed-in visitor with no account row with the plain list', async () => {
    const r = await list(mint(VISITOR));
    expect(r.status).toBe(200);
    expect(slugs(r.books)).toEqual(slugs(plain));
  });
});

describe("GET /api/books/list puts the session's own books first", () => {
  it('control: none of the books below is first in the plain list', () => {
    expect([CHEM, LIF, ORV]).not.toContain(plain[0].slug);
  });

  it('puts the book of an editor assigned a chapter in it first', async () => {
    const r = await list(mint(ED_CHAPTER));
    expect(r.books[0].slug).toBe(CHEM);
  });

  it('puts the book an editor holds a book-access row for first', async () => {
    const r = await list(mint(ED_ACCESS));
    expect(r.books[0].slug).toBe(LIF);
  });

  it("puts a head editor's book first, read from the account", async () => {
    const r = await list(mint(HE_ROW));
    expect(r.books[0].slug).toBe(ORV);
  });

  it('puts a book the token names first for a session with no account row', async () => {
    const r = await list(mint({ ...VISITOR, sub: 'u-gamall', books: [ORV] }));
    expect(r.books[0].slug).toBe(ORV);
  });

  it('keeps every other book, in alphabetical order, after the own book', async () => {
    const r = await list(mint(ED_CHAPTER));
    expect(r.books).toHaveLength(plain.length);
    expect(slugs(r.books).slice(1)).toEqual(slugs(plain).filter((s) => s !== CHEM));
  });
});

describe('GET /api/books/list when the account books cannot be read', () => {
  afterEach(() => vi.restoreAllMocks());

  it('still sends the list, in plain order, to an editor whose books it could not read', async () => {
    const userService = require('../services/userService');
    vi.spyOn(userService, 'getBooksWorkedOn').mockImplementation(() => {
      throw new Error('database is locked');
    });
    const r = await list(mint(ED_CHAPTER));
    expect(r.status).toBe(200);
    expect(slugs(r.books)).toEqual(slugs(plain));
  });
});

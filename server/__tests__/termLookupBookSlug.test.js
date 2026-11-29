/**
 * The segment-editor term-lookup route, end to end on a real migrated database.
 *
 * F13 (item 16 PR1) made it read the bookSlug the client actually sends. Register §C237 then moved it
 * off the old terminology tables onto the book's glossary: the concept model read through the book
 * glossary layer, as the export and the editor's term panel read it. So these tests seed the concept
 * model through the handle the route uses, and the old `lookupTerm` is patched to THROW: a route still
 * calling it answers 500, not a plausible empty list.
 * Harness idiom: handler extraction (bypasses router-level middleware), cf. statusChapterRoute.test.js.
 */
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const work = mkdtempSync(path.join(tmpdir(), 'termlookup-'));
process.env.SESSIONS_DB_PATH = path.join(work, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

let handler;
let terminology;
let origLookup;
let db;
let addExclusion;

function invoke(h, req) {
  let resolveResult;
  const done = new Promise((resolve) => {
    resolveResult = resolve;
  });
  const res = {
    statusCode: 200,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(body) {
      resolveResult({ status: this.statusCode, body });
    },
  };
  return Promise.resolve(h(req, res)).then(() => done);
}

beforeAll(() => {
  const { runAllMigrations } = require('../services/migrationRunner');
  runAllMigrations();
  db = require('../services/bookGlossaryDb').getDb();
  ({ addExclusion } = require('../lib/bookGlossaryLayer'));

  terminology = require('../services/terminologyService');
  origLookup = terminology.lookupTerm;
  terminology.lookupTerm = () => {
    throw new Error('the old terminology tables were read');
  };

  const router = require('../routes/segment-editor');
  const layer = router.stack.find(
    (l) => l.route && l.route.path === '/terminology/lookup' && l.route.methods.get
  );
  handler = layer.route.stack[layer.route.stack.length - 1].handle;

  const conceptId = Number(
    db.prepare("INSERT INTO concept (domain, collection) VALUES ('chemistry', NULL)").run()
      .lastInsertRowid
  );
  const ins = db.prepare(
    "INSERT INTO concept_term (concept_id, lang, text, rank, source) VALUES (?, ?, ?, 1, 'test')"
  );
  ins.run(conceptId, 'en', 'zeolon');
  ins.run(conceptId, 'is', 'zeólón');
});

afterAll(() => {
  terminology.lookupTerm = origLookup;
  rmSync(work, { recursive: true, force: true });
});

const ZEOLON = {
  english: 'zeolon',
  icelandic: 'zeólón',
  alternatives: [],
  domain: 'chemistry',
  bookEntry: false,
  tied: [],
};

describe('GET /terminology/lookup (segment-editor router)', () => {
  it('answers from the glossary of the book the client sends', async () => {
    const r = await invoke(handler, { query: { q: 'zeolon', bookSlug: 'efnafraedi-2e' } });
    expect(r).toEqual({ status: 200, body: { terms: [ZEOLON] } });
  });

  it('a headword the book excludes leaves the lookup, and only in that book', async () => {
    const before = await invoke(handler, { query: { q: 'zeolon', bookSlug: 'liffraedi-2e' } });
    expect(before.body).toEqual({ terms: [ZEOLON] }); // control: biology reaches chemistry's answer
    addExclusion(db, {
      book: 'liffraedi-2e',
      english: 'zeolon',
      conceptId: 0,
      reason: 'test',
      source: 'test',
      by: 'test',
      at: '2026-11-29T00:00:00.000Z',
    });
    const there = await invoke(handler, { query: { q: 'zeolon', bookSlug: 'liffraedi-2e' } });
    expect(there.body).toEqual({ terms: [] });
    const here = await invoke(handler, { query: { q: 'zeolon', bookSlug: 'efnafraedi-2e' } });
    expect(here.body).toEqual({ terms: [ZEOLON] }); // control: chemistry still answers
  });

  it('no book context: no terms', async () => {
    const r = await invoke(handler, { query: { q: 'zeolon' } });
    expect(r).toEqual({ status: 200, body: { terms: [] } });
  });

  it('a one-letter query: no terms', async () => {
    const r = await invoke(handler, { query: { q: 'a', bookSlug: 'efnafraedi-2e' } });
    expect(r).toEqual({ status: 200, body: { terms: [] } });
  });
});

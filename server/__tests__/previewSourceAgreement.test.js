/**
 * §C291: the server's publish path and the command-line inject read the SAME preview text.
 *
 * The 2026-12-04 decision (docs/decisions/2026-12-04-chemistry-preview-publishes-fable-layer.md)
 * makes chemistry's `mt-preview` track publish the layer its editors are served from. Four
 * places pick that track's source text, two in each licence tree:
 *   - server: the inject runner's `--source-dir` (pipelineService.runInject, behind "Vista + Birta"
 *     and "Publish MT preview") and the readiness check before a publish (publicationService);
 *   - tools: the command-line inject's default (cnxml-inject.js resolveInjectSource) and the
 *     pre-publish validation the server spawns (validate-chapter.js).
 * Before §C291 each held its own copy of `'mt-preview': '02-mt-output'`, so a server-side publish
 * would have put pure MT back on any chapter the command line had injected from the Fable layer.
 *
 * Every assertion drives a site's REAL code path (the spawn argv, the readiness answer, the
 * validator's path, the CLI's resolution), so a site that goes back to a literal diverges here.
 * Agreement alone is not enough (all four agreeing on the old answer would pass that), so
 * chemistry is also pinned to `02-mt-fable` and every other book to `02-mt-output`.
 */
import { mkdtempSync, rmSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
import { resolveInjectSource } from '../../tools/cnxml-inject.js';
import { trackConfigFor, validateChapter } from '../../tools/validate-chapter.js';

const require = createRequire(import.meta.url);

// pipelineStatusService resolves SESSIONS_DB_PATH at require time: point it at a throwaway DB
// before the first require, so nothing here can reach the real one (pipelineSpawnArgs.test.js).
const work = mkdtempSync(path.join(tmpdir(), 'preview-agree-'));
process.env.SESSIONS_DB_PATH = path.join(work, 'sessions.db');

const pipeline = require('../services/pipelineService');
const publication = require('../services/publicationService');
const servedLayer = require('../lib/servedLayer');
const shared = require('../../tools/lib/served-layer.cjs');

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const BOOKS = readdirSync(path.join(REPO_ROOT, 'books'), { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name);
const CASES = [...BOOKS, 'no-such-book'];

let spawned;
function fakeSpawn(command, args) {
  spawned.push(args);
  return {
    stdout: { on() {} },
    stderr: { on() {} },
    on(event, cb) {
      if (event === 'close') setImmediate(() => cb(0));
    },
  };
}

beforeAll(() => {
  require('../services/migrationRunner').runAllMigrations();
});
afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});
beforeEach(() => {
  spawned = [];
  pipeline._setTestSpawn(fakeSpawn);
});
afterEach(() => {
  pipeline._setTestSpawn(null);
});

/** The `--source-dir` the server's inject runner passes for this book's preview. */
async function serverInjectDir(book) {
  spawned = [];
  const { promise } = pipeline.runInject({ book, chapter: 1, track: 'mt-preview' });
  await promise;
  const args = spawned[0];
  return args[args.indexOf('--source-dir') + 1];
}

/** The directory the server's readiness check looked in, whether or not it exists. */
function readinessDir(book) {
  const r = publication.checkTrackReadiness(book, 1, 'mt-preview');
  const where = r.sourceDir || r.reason || '';
  const m = where.match(/(\d\d-[a-z-]+)\/ch01\b/);
  return m ? m[1] : `unparsed: ${where}`;
}

/** The directory validate-chapter's files-exist validator checks, read from a real run. */
async function validatorDir(book) {
  const root = mkdtempSync(path.join(tmpdir(), 'preview-agree-vc-'));
  try {
    const results = await validateChapter({
      book,
      chapter: 1,
      track: 'mt-preview',
      projectRoot: root,
    });
    const file = results.checks['files-exist'].issues[0]?.file || '';
    const m = file.match(new RegExp(`/books/${book}/([^/]+)/ch01$`));
    return m ? m[1] : `unparsed: ${file}`;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** The directory the command-line inject reads with no --source-dir. */
function cliDefaultDir(book) {
  const r = resolveInjectSource({ book });
  return r.ok ? r.sourceDir : `refused: ${r.error}`;
}

describe('§C291: one setting', () => {
  it('server/lib/servedLayer.js is the shared tools/lib module, not a copy of it', () => {
    expect(servedLayer).toBe(shared);
  });
});

describe("§C291: chemistry's preview is the Fable layer on every path", () => {
  const BOOK = 'efnafraedi-2e';

  it("the server's inject runner passes --source-dir 02-mt-fable", async () => {
    expect(await serverInjectDir(BOOK)).toBe('02-mt-fable');
  });

  it("the server's readiness check looks in 02-mt-fable", () => {
    expect(readinessDir(BOOK)).toBe('02-mt-fable');
  });

  it("validate-chapter's track config and its files-exist validator use 02-mt-fable", async () => {
    expect(trackConfigFor(BOOK, 'mt-preview').sourceDir).toBe('02-mt-fable');
    expect(await validatorDir(BOOK)).toBe('02-mt-fable');
  });

  it('a command-line inject with no --source-dir reads 02-mt-fable', () => {
    expect(cliDefaultDir(BOOK)).toBe('02-mt-fable');
  });
});

describe('§C291: for every book, the server and the command line pick the same preview source', () => {
  for (const book of CASES) {
    it(`${book}: every path reads the served directory`, async () => {
      const expected = shared.servedLayerDirFor(book);
      expect(expected).toBe(book === 'efnafraedi-2e' ? '02-mt-fable' : '02-mt-output');
      expect({
        serverInject: await serverInjectDir(book),
        serverReadiness: readinessDir(book),
        validateChapter: trackConfigFor(book, 'mt-preview').sourceDir,
        cliDefault: cliDefaultDir(book),
      }).toEqual({
        serverInject: expected,
        serverReadiness: expected,
        validateChapter: expected,
        cliDefault: expected,
      });
    });
  }
});

describe('§C291: the reviewed tracks are unchanged', () => {
  it('faithful and localized read their own directories on the server, for chemistry too', async () => {
    for (const [track, dir] of [
      ['faithful', '03-faithful-translation'],
      ['localized', '04-localized-content'],
    ]) {
      spawned = [];
      const { promise } = pipeline.runInject({ book: 'efnafraedi-2e', chapter: 1, track });
      await promise;
      const args = spawned[0];
      expect(args[args.indexOf('--source-dir') + 1]).toBe(dir);
      const r = publication.checkTrackReadiness('efnafraedi-2e', 1, track);
      expect(r.sourceDir || r.reason).toContain(`${dir}/ch01`);
    }
  });
});

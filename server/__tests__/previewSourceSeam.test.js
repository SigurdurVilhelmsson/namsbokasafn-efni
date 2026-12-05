/**
 * §C291: the argv the server's inject runner builds, run through the REAL command-line inject.
 *
 * previewSourceAgreement.test.js proves each site names the same directory, with the spawn faked.
 * That leaves the seam between them unexercised: the server passes `--source-dir <dir>` and never
 * `--track`, so the CLI infers the track from the directory name and then applies §C291 D3's
 * refusal. A change on either side (the server adding a flag, the CLI inferring a different track
 * for `02-mt-fable`, the refusal misfiring on the served directory) would leave every site agreeing
 * while the server's publish failed or wrote another track.
 *
 * So this captures `pipelineService.runInject`'s real argv, spawns `node` with exactly that argv in
 * a throwaway copy of the book (chemistry ch01, biology ch03 as the control), and reads WHICH text
 * reached WHICH track, as the whole value of the document title (CLAUDE.md: compare values at the
 * element, never count tokens). Never point it at the real tree.
 */
import { spawnSync } from 'child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
import { DOMParser } from '@xmldom/xmldom';

const require = createRequire(import.meta.url);

// pipelineStatusService resolves SESSIONS_DB_PATH at require time: point it at a throwaway DB
// before the first require, so nothing here can reach the real one (pipelineSpawnArgs.test.js).
const dbDir = mkdtempSync(path.join(tmpdir(), 'preview-seam-db-'));
process.env.SESSIONS_DB_PATH = path.join(dbDir, 'sessions.db');

const pipeline = require('../services/pipelineService');

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

const CHEM = 'efnafraedi-2e';
const CHEM_MOD = 'm68663';
const MT_TOKEN = 'SEAMMTk7d';
const FABLE_TOKEN = 'SEAMFABLEw3q';
const FAITHFUL_TOKEN = 'SEAMFAITHFULh6t';

const BIO = 'liffraedi-2e';
const BIO_CH = 'ch03';
const BIO_MT_TOKEN = 'SEAMBIOMTn2v';

/** Replace the text of `<mod>:title:auto-1` in a segments file with `token`. */
function withTitle(segmentsMd, mod, token) {
  const marker = `<!-- SEG:${mod}:title:auto-1 -->`;
  const at = segmentsMd.indexOf(marker);
  if (at < 0) throw new Error(`fixture: ${marker} not found`);
  const start = at + marker.length + 1;
  const end = segmentsMd.indexOf('\n', start);
  return segmentsMd.slice(0, start) + token + (end < 0 ? '' : segmentsMd.slice(end));
}

/** Book-level files plus one chapter of each stage inject reads (no 03-translated, no residue reports). */
function copyBookChapter(base, book, ch, stages) {
  const realBook = path.join(REPO_ROOT, 'books', book);
  const dest = path.join(base, book);
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(realBook, { withFileTypes: true })) {
    if (entry.isFile() && !entry.name.startsWith('residue-report.')) {
      cpSync(path.join(realBook, entry.name), path.join(dest, entry.name));
    }
  }
  if (existsSync(path.join(realBook, 'glossary'))) {
    cpSync(path.join(realBook, 'glossary'), path.join(dest, 'glossary'), { recursive: true });
  }
  for (const stage of stages) {
    cpSync(path.join(realBook, stage, ch), path.join(dest, stage, ch), { recursive: true });
  }
  return dest;
}

/** Write `<dest>/<layer>/<ch>/<mod>-segments.is.md` from a real layer file, titled `token`. */
function plantLayer(dest, book, layer, ch, mod, fromLayer, token) {
  const real = path.join(REPO_ROOT, 'books', book, fromLayer, ch, `${mod}-segments.is.md`);
  mkdirSync(path.join(dest, layer, ch), { recursive: true });
  writeFileSync(
    path.join(dest, layer, ch, `${mod}-segments.is.md`),
    withTitle(readFileSync(real, 'utf8'), mod, token)
  );
}

/** The first biology ch03 module that has an MT title segment. */
function pickBioModule() {
  const dir = path.join(REPO_ROOT, 'books', BIO, '02-mt-output', BIO_CH);
  for (const f of readdirSync(dir)
    .filter((n) => /^m\d+-segments\.is\.md$/.test(n))
    .sort()) {
    const mod = f.split('-')[0];
    if (readFileSync(path.join(dir, f), 'utf8').includes(`<!-- SEG:${mod}:title:auto-1 -->`)) {
      return mod;
    }
  }
  throw new Error('fixture: no biology ch03 module with a title segment');
}

let BASE;
let BIO_MOD;
beforeAll(() => {
  require('../services/migrationRunner').runAllMigrations();
  BASE = mkdtempSync(path.join(tmpdir(), 'preview-seam-base-'));
  const stages = ['01-source', '02-for-mt', '02-structure', '02-mt-output'];

  const chem = copyBookChapter(BASE, CHEM, 'ch01', stages);
  plantLayer(chem, CHEM, '02-mt-output', 'ch01', CHEM_MOD, '02-mt-output', MT_TOKEN);
  plantLayer(chem, CHEM, '02-mt-fable', 'ch01', CHEM_MOD, '02-mt-fable', FABLE_TOKEN);
  plantLayer(
    chem,
    CHEM,
    '03-faithful-translation',
    'ch01',
    CHEM_MOD,
    '02-mt-output',
    FAITHFUL_TOKEN
  );

  BIO_MOD = pickBioModule();
  const bio = copyBookChapter(BASE, BIO, BIO_CH, stages);
  plantLayer(bio, BIO, '02-mt-output', BIO_CH, BIO_MOD, '02-mt-output', BIO_MT_TOKEN);
}, 120_000);
afterAll(() => {
  if (BASE) rmSync(BASE, { recursive: true, force: true });
  rmSync(dbDir, { recursive: true, force: true });
});

let WORK;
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
beforeEach(() => {
  WORK = mkdtempSync(path.join(tmpdir(), 'preview-seam-work-'));
  cpSync(BASE, path.join(WORK, 'books'), { recursive: true });
  spawned = [];
  pipeline._setTestSpawn(fakeSpawn);
});
afterEach(() => {
  pipeline._setTestSpawn(null);
  if (WORK) rmSync(WORK, { recursive: true, force: true });
});

/** The argv the server's inject runner builds for one module. */
async function serverInjectArgv(book, chapter, moduleId, track) {
  spawned = [];
  const { promise } = pipeline.runInject({ book, chapter, moduleId, track });
  await promise;
  expect(spawned).toHaveLength(1);
  return spawned[0];
}

/** Run the real CLI with the server's argv, in the throwaway copy. */
function runAsServer(argv) {
  return spawnSync('node', argv, { cwd: WORK, encoding: 'utf8', timeout: 90_000 });
}

const OUT = (book, track, ch, mod) =>
  path.join(WORK, 'books', book, '03-translated', track, ch, `${mod}.cnxml`);

/** The whole text of the document's own <title> (the direct child of <document>). */
function documentTitle(file) {
  const doc = new DOMParser().parseFromString(readFileSync(file, 'utf8'), 'text/xml');
  for (let n = doc.documentElement.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && n.localName === 'title') return n.textContent.trim();
  }
  return null;
}

describe("§C291: the server's inject argv, run through the real CLI", () => {
  it('the server names a source directory and no track (the CLI infers the track)', async () => {
    const argv = await serverInjectArgv(CHEM, 1, CHEM_MOD, 'mt-preview');
    expect(argv).toContain('--source-dir');
    expect(argv).not.toContain('--track');
  });

  it("chemistry's preview: exit 0, no refusal or warning, the Fable title in mt-preview", async () => {
    const r = runAsServer(await serverInjectArgv(CHEM, 1, CHEM_MOD, 'mt-preview'));
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toMatch(/Refusing|Warning:/);
    expect(documentTitle(OUT(CHEM, 'mt-preview', 'ch01', CHEM_MOD))).toBe(FABLE_TOKEN);
    expect(existsSync(OUT(CHEM, 'faithful', 'ch01', CHEM_MOD))).toBe(false);
  });

  it("chemistry's faithful track: the reviewed title in faithful, nothing in mt-preview", async () => {
    const r = runAsServer(await serverInjectArgv(CHEM, 1, CHEM_MOD, 'faithful'));
    expect(r.status, r.stderr).toBe(0);
    expect(documentTitle(OUT(CHEM, 'faithful', 'ch01', CHEM_MOD))).toBe(FAITHFUL_TOKEN);
    expect(existsSync(OUT(CHEM, 'mt-preview', 'ch01', CHEM_MOD))).toBe(false);
  });

  // The two tests above assert stderr does NOT match /Refusing|Warning:/. These show each half can
  // match, on the server's own argv with the source directory swapped for pure MT.
  it('control: the same argv with a non-served source is refused, and stderr says so', async () => {
    const argv = await serverInjectArgv(CHEM, 1, CHEM_MOD, 'mt-preview');
    argv[argv.indexOf('--source-dir') + 1] = '02-mt-output';
    const r = runAsServer(argv);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/Refusing/);
    expect(existsSync(OUT(CHEM, 'mt-preview', 'ch01', CHEM_MOD))).toBe(false);
  });

  it('control: with --allow-unserved-source it runs, and stderr carries the warning', async () => {
    const argv = await serverInjectArgv(CHEM, 1, CHEM_MOD, 'mt-preview');
    argv[argv.indexOf('--source-dir') + 1] = '02-mt-output';
    const r = runAsServer([...argv, '--allow-unserved-source']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toMatch(/Warning:/);
    expect(documentTitle(OUT(CHEM, 'mt-preview', 'ch01', CHEM_MOD))).toBe(MT_TOKEN);
  });

  it("control: biology's preview gets its pure-MT title", async () => {
    const r = runAsServer(await serverInjectArgv(BIO, 3, BIO_MOD, 'mt-preview'));
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toMatch(/Refusing|Warning:/);
    expect(documentTitle(OUT(BIO, 'mt-preview', BIO_CH, BIO_MOD))).toBe(BIO_MT_TOKEN);
  });
});

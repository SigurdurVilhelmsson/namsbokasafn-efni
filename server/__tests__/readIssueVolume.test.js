/**
 * server/scripts/read-issue-volume.js, the read-only measurement behind register §C267: the term QA
 * issues the segment editor computes per segment on the text editors are served, over a freeze manifest.
 *
 * The in-process half drives measureIssueVolume against the C24 concept fixture and checks its tally
 * against a direct findTermsInSegments tally, so the measurement cannot drift from the matcher it reports
 * on. The CLI half runs the script as read-firing-rows.js is tested: from a file, the production way
 * (`node -` with the source on stdin), through a pipe beyond 64 KB, and with a box that has no git.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const freshMigratedDb = require('./helpers/freshMigratedDb');
const { seedBooks } = require('../scripts/lib/scratchCorpus');
const { seedC24Concepts } = require('./helpers/seedC24Concepts');
const terminologyService = require('../services/terminologyService');
const { measureIssueVolume, stratum, newestManifest } = require('../scripts/read-issue-volume');

const BOOK = 'efnafraedi-2e';
const SCRIPT = path.join(
  path.dirname(new URL(import.meta.url).pathname),
  '..',
  'scripts',
  'read-issue-volume.js'
);
const segments = JSON.parse(
  readFileSync(new URL('./fixtures/c24-segments.json', import.meta.url), 'utf-8')
);

function seededDb() {
  const fresh = freshMigratedDb();
  const realLog = console.log;
  console.log = () => {}; // seedBooks narrates to stdout
  try {
    seedBooks(fresh.db);
  } finally {
    console.log = realLog;
  }
  seedC24Concepts(fresh.db);
  return fresh;
}

const UNITS = [
  { chapter: 3, chapterDir: 'ch03', moduleId: 'm00001' },
  { chapter: 1, chapterDir: 'ch01', moduleId: 'm00002' },
  { chapter: 3, chapterDir: 'ch03', moduleId: 'chapter-metadata' },
];
const load = () => ({
  isSource: 'fable',
  segments: segments.map((s) => ({
    segmentId: s.segmentId,
    en: s.enContent,
    is: s.isContent,
    fableMeaning: null,
  })),
});
// MT text that carries none of the terms. Not empty: the matcher runs no Icelandic check on an
// untranslated segment, so empty MT would give zero issues, not more.
const termlessMt = (unit, served) => served.map((s) => ({ ...s, isContent: 'x' }));

const tmpDirs = [];
afterAll(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});

let fresh;
let direct;
beforeAll(() => {
  fresh = seededDb();
  terminologyService._setTestDb(fresh.db);
  direct = terminologyService.findTermsInSegments(segments, BOOK, 3);
});

const directIssues = () => Object.values(direct).flatMap((r) => r.issues || []);

describe('measureIssueVolume', () => {
  it('the fixture produces issues at all (the control)', () => {
    expect(directIssues().length).toBeGreaterThan(0);
  });

  it('the served tally of a unit equals a direct tally of findTermsInSegments', () => {
    const { strata } = measureIssueVolume({
      book: BOOK,
      units: [UNITS[0]],
      load,
      loadMtFor: termlessMt,
    });
    const t = strata.population.served;
    const issues = directIssues();
    expect(t.issues).toBe(issues.length);
    expect(t.missing + t.tieMissing + t.alternative).toBe(t.issues);
    // Each issue lands in its own type, as the matcher typed it.
    expect([t.missing, t.tieMissing, t.alternative]).toEqual([
      issues.filter((i) => i.type === 'missing' && !Array.isArray(i.options)).length,
      issues.filter((i) => i.type === 'missing' && Array.isArray(i.options)).length,
      issues.filter((i) => i.type === 'alternative').length,
    ]);
    expect(t.segments).toBe(segments.length);
    expect(t.histogram.reduce((a, b) => a + b, 0)).toBe(segments.length);
    expect(t.segmentsWithIssue).toBe(
      Object.values(direct).filter((r) => (r.issues || []).length).length
    );
  });

  it('places units in the B1 protocol strata', () => {
    expect([stratum(UNITS[0]), stratum(UNITS[1]), stratum(UNITS[2])]).toEqual([
      'population',
      'ch01-02',
      'chapter-metadata',
    ]);
    const { strata } = measureIssueVolume({
      book: BOOK,
      units: UNITS,
      load,
      loadMtFor: termlessMt,
    });
    expect(Object.keys(strata).sort()).toEqual(['ch01-02', 'chapter-metadata', 'population']);
  });

  it('measures the baseline on the MT text it is given, not on the served text', () => {
    const same = measureIssueVolume({
      book: BOOK,
      units: [UNITS[0]],
      load,
      loadMtFor: (unit, served) => served,
    }).strata.population;
    expect(same.mt.issues).toBe(same.served.issues); // control: the same text gives the same count
    const empty = measureIssueVolume({ book: BOOK, units: [UNITS[0]], load, loadMtFor: termlessMt })
      .strata.population;
    expect(empty.mt.issues).toBeGreaterThan(empty.served.issues);
  });

  it('adds one fired row per population missing or tie issue only when asked', () => {
    const without = measureIssueVolume({
      book: BOOK,
      units: [UNITS[0]],
      load,
      loadMtFor: termlessMt,
    });
    expect(without).not.toHaveProperty('fired');
    const withFired = measureIssueVolume({
      book: BOOK,
      units: [UNITS[0]],
      fired: true,
      load,
      loadMtFor: termlessMt,
    });
    const t = withFired.strata.population.served;
    expect(withFired.fired).toHaveLength(t.missing + t.tieMissing);
    expect(new Set(withFired.fired.map((r) => r[3]))).toEqual(
      new Set([...(t.missing ? ['missing'] : []), ...(t.tieMissing ? ['tie'] : [])])
    );
    expect(withFired.fired.every((r) => r.length === withFired.firedColumns.length)).toBe(true);
  });

  it('a fired row says whether the served segment already contains the expected term', () => {
    const issue = Object.entries(direct).find(([, r]) =>
      (r.issues || []).some((i) => i.type === 'missing')
    );
    expect(issue).toBeTruthy(); // control: the fixture has a missing issue to work with
    const [segmentId, { issues }] = issue;
    const expected = issues.find((i) => i.type === 'missing').expected;
    // The expected term glued into a longer token: a substring the matcher does not accept as the term.
    const glued = () => ({
      isSource: 'fable',
      segments: segments.map((s) => ({
        segmentId: s.segmentId,
        en: s.enContent,
        is: s.segmentId === segmentId ? `xq${expected}qx` : s.isContent,
      })),
    });
    const rows = measureIssueVolume({
      book: BOOK,
      units: [UNITS[0]],
      fired: true,
      load: glued,
      loadMtFor: termlessMt,
    }).fired.filter((r) => r[1] === segmentId && r[3] === 'missing');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => r[4] === 1)).toBe(true);
    const plain = measureIssueVolume({
      book: BOOK,
      units: [UNITS[0]],
      fired: true,
      load,
      loadMtFor: termlessMt,
    }).fired.filter((r) => r[1] === segmentId && r[3] === 'missing');
    expect(plain.every((r) => r[4] === 0)).toBe(true); // control: the unmodified segment lacks it
  });

  it('writes nothing to the filesystem', () => {
    const spies = ['writeFileSync', 'mkdirSync', 'appendFileSync'].map((n) => vi.spyOn(fs, n));
    try {
      measureIssueVolume({ book: BOOK, units: UNITS, fired: true, load, loadMtFor: termlessMt });
      expect(spies.map((s) => s.mock.calls.length)).toEqual([0, 0, 0]);
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });
});

/** A books dir with one chapter-3 unit of `copies` repetitions of the fixture, and a freeze manifest. */
function makeBooksDir(copies, { manifest = true } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'issue-volume-'));
  tmpDirs.push(root);
  const book = path.join(root, BOOK);
  const dirs = ['02-for-mt', '02-mt-fable', '02-mt-output'].map((d) => path.join(book, d, 'ch03'));
  dirs.forEach((d) => mkdirSync(d, { recursive: true }));
  let en = '';
  let is = '';
  for (let c = 0; c < copies; c++) {
    segments.forEach((s, i) => {
      en += `<!-- SEG:m00001:para:fs-c${c}-${i} -->\n${s.enContent}\n\n`;
      is += `<!-- SEG:m00001:para:fs-c${c}-${i} -->\n${s.isContent || 'x'}\n\n`;
    });
  }
  writeFileSync(path.join(dirs[0], 'm00001-segments.en.md'), en);
  writeFileSync(path.join(dirs[1], 'm00001-segments.is.md'), is);
  writeFileSync(path.join(dirs[1], 'm00001-tags.jsonl'), '');
  // The MT layer carries none of the terms, so a baseline read from the served text would show.
  writeFileSync(path.join(dirs[2], 'm00001-segments.is.md'), is.replace(/^(?!<!--).+$/gm, 'x'));
  if (manifest) {
    const cut = path.join(book, 'freeze', `freeze-${BOOK}-test`);
    mkdirSync(cut, { recursive: true });
    writeFileSync(
      path.join(cut, 'freeze.json'),
      JSON.stringify({
        units: [{ chapter: 3, chapterDir: 'ch03', moduleId: 'm00001' }],
        counts: { units: 1 },
      })
    );
  }
  return root;
}

const run = (args, dbPath, opts = {}) =>
  spawnSync('node', args, {
    env: { ...process.env, SESSIONS_DB_PATH: dbPath },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...opts,
  });

describe('read-issue-volume CLI', () => {
  it('runs exactly the production way: node - <book> with the source on stdin', () => {
    fresh.db.pragma('wal_checkpoint(TRUNCATE)');
    const r = run(['-', BOOK, '--books-dir', makeBooksDir(1)], fresh.path, {
      cwd: path.dirname(SCRIPT),
      input: readFileSync(SCRIPT),
    });
    expect(r.status).toBe(0);
    const doc = JSON.parse(r.stdout);
    expect(doc.schema).toBe('issue-volume/1');
    expect(doc.manifest.path).toBe(path.join('freeze', `freeze-${BOOK}-test`, 'freeze.json'));
    expect(doc.isSources).toEqual({ fable: 1 });
    expect(doc.strata.population.served.segments).toBe(segments.length);
    expect(doc.strata.population.served.issues).toBe(directIssues().length);
    // The baseline is read from 02-mt-output, whose text carries none of the terms.
    expect(doc.strata.population.mt.issues).toBeGreaterThan(doc.strata.population.served.issues);
  });

  it('prints one complete JSON document through a pipe even beyond 64 KB', () => {
    fresh.db.pragma('wal_checkpoint(TRUNCATE)');
    const r = run([SCRIPT, BOOK, '--fired', '--books-dir', makeBooksDir(240)], fresh.path);
    expect(r.status).toBe(0);
    expect(r.stdout.length).toBeGreaterThan(64 * 1024);
    expect(JSON.parse(r.stdout).fired.length).toBeGreaterThan(0);
  });

  it('refuses, writing nothing to stdout, when the book has no freeze manifest', () => {
    const r = run([SCRIPT, BOOK, '--books-dir', makeBooksDir(1, { manifest: false })], fresh.path);
    expect([r.status, r.stdout, /no freeze manifest/.test(r.stderr)]).toEqual([2, '', true]);
  });

  it('keeps log lines out of stdout when the book has no domain priorities', () => {
    const bare = freshMigratedDb();
    bare.db.prepare('DELETE FROM book_domain_priority').run(); // the matcher's warn-logging path
    bare.db.close();
    const r = run(['-', BOOK, '--books-dir', makeBooksDir(1)], bare.path, {
      cwd: path.dirname(SCRIPT),
      input: readFileSync(SCRIPT),
    });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).strata.population.served.issues).toBe(0);
  });

  it('reads the commit before any work, so a box without git fails before the database', () => {
    const notARepo = mkdtempSync(path.join(os.tmpdir(), 'issue-volume-nogit-'));
    tmpDirs.push(notARepo);
    const env = {
      ...process.env,
      SESSIONS_DB_PATH: path.join(notARepo, 'missing.db'),
      GIT_CEILING_DIRECTORIES: path.dirname(notARepo),
    };
    delete env.GIT_DIR;
    delete env.GIT_WORK_TREE;
    const r = spawnSync('node', [SCRIPT, BOOK, '--books-dir', makeBooksDir(1)], {
      cwd: notARepo,
      env,
      encoding: 'utf8',
    });
    expect([
      r.status !== 0,
      r.stdout,
      /git rev-parse HEAD/.test(r.stderr),
      /unable to open database/.test(r.stderr),
    ]).toEqual([true, '', true, false]);
  });

  it('chooses the newest freeze manifest by default', () => {
    const root = makeBooksDir(1);
    const older = path.join(root, BOOK, 'freeze', `freeze-${BOOK}-2026-01-01`);
    mkdirSync(older, { recursive: true });
    writeFileSync(path.join(older, 'freeze.json'), '{"units":[]}');
    // "freeze-…-test" sorts after "freeze-…-2026-01-01", so it is the newest here.
    expect(newestManifest(path.join(root, BOOK))).toBe(
      path.join('freeze', `freeze-${BOOK}-test`, 'freeze.json')
    );
  });
});

#!/usr/bin/env node
/**
 * READ-ONLY measurement of the term QA issues the segment editor computes, per segment, on the text
 * editors are served, for every unit of a book's freeze manifest (register §C267).
 *
 * Method, so a run can be reconstructed:
 *   - Units: the manifest's `units` (default: the newest `books/<book>/freeze/<cut>/freeze.json`), in the
 *     three strata the B1 measurement protocol uses: module files outside chapters 1-2 (`population`),
 *     module files of chapters 1-2 (`ch01-02`), and `chapter-metadata` units.
 *   - Served text: segmentParser.loadModuleForEditing, the loader the editor's /terms route uses.
 *   - Issues: terminologyService.findTermsInSegments(segments, book, chapter), as the /terms route calls
 *     it, against the concept model and the book glossary layer, with the database opened readonly.
 *   - Baseline: the same English segments paired with `02-mt-output`, processed as the loader processes
 *     MT text (unescapeMtMarkers, first copy wins, normalizeTermMarkers), so the comparison isolates the
 *     layer. ⚠️ A flag that fires on correct text fires on both layers, so the difference measures the
 *     flags, not the layer.
 *   - Counted separately, never added to the issues: segments carrying a Fable meaning flag.
 *   - With `--fired`: one row per `missing` or tie issue in the population, with two booleans computed on
 *     the served segment: it already contains an expected term (case-insensitive substring, so a lower
 *     bound: it misses inflected and compounded forms), and the English holds the headword with its exact
 *     case (false means the match was case-folded onto another token).
 * Nothing is written. No row-level personal data is read or printed.
 *
 * Usage (prints one JSON object, schema `issue-volume/1`, on stdout):
 *   node server/scripts/read-issue-volume.js <book> [--manifest <path under books/<book>>] [--fired]
 *        [--books-dir <abs path>]
 * `--books-dir` is a test seam (segmentParser._setTestBooksDir); the database is redirected with the
 * existing SESSIONS_DB_PATH variable.
 *
 * ⚠️ To run it on a box where this file is not deployed, send the SCRIPT on stdin, so the box receives
 * no file (cwd must be server/scripts so `../lib` and better-sqlite3 resolve):
 *   ssh -o BatchMode=yes <prod> "cd <repo>/server/scripts && node - efnafraedi-2e" \
 *     < server/scripts/read-issue-volume.js
 *
 * ⚠️ The server logger (pino) writes JSON to stdout in production. Both variables below are read when the
 * logger is first required, so they are set before any server `require`, and only when this file is the
 * entry point.
 */
// Under `node -` (script on stdin) require.main is undefined, but module.id is '[stdin]'.
const IS_ENTRY = require.main === module || module.id === '[stdin]';
if (IS_ENTRY) {
  process.exitCode = 1; // failure default: only a fully written document sets 0
  process.env.LOG_LEVEL = 'silent';
  process.env.NODE_ENV = 'production';
}

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { execFileSync } = require('node:child_process');
const Database = require('better-sqlite3');
const resolveDbPath = require('../lib/dbPath');
const terminologyService = require('../services/terminologyService');
const segmentParser = require('../services/segmentParser');

/** The B1 protocol's strata (P2, P9). */
function stratum(unit) {
  if (unit.moduleId === 'chapter-metadata') return 'chapter-metadata';
  return unit.chapter === 1 || unit.chapter === 2 ? 'ch01-02' : 'population';
}

function emptyTally() {
  return {
    units: 0,
    segments: 0,
    segmentsWithMatch: 0,
    segmentsWithIssue: 0,
    issues: 0,
    missing: 0,
    tieMissing: 0,
    alternative: 0,
    histogram: [0, 0, 0, 0, 0, 0], // segments with 0, 1, 2, 3, 4 and 5+ issues
  };
}

function addFound(t, found, segmentCount) {
  t.segments += segmentCount;
  for (const { matches, issues } of Object.values(found)) {
    if ((matches || []).length) t.segmentsWithMatch += 1;
    const n = (issues || []).length;
    if (n) t.segmentsWithIssue += 1;
    t.histogram[Math.min(n, 5)] += 1;
    t.issues += n;
    for (const i of issues || []) {
      if (i.type === 'alternative') t.alternative += 1;
      else if (Array.isArray(i.options)) t.tieMissing += 1;
      else t.missing += 1;
    }
  }
  // Segments the matcher returned nothing for still count in the zero bin.
  t.histogram[0] += segmentCount - Object.keys(found).length;
}

/** The unit's segments as the editor serves them. */
function loadServed(book, unit) {
  return segmentParser.loadModuleForEditing(book, unit.chapter, unit.moduleId);
}

/** The same English segments paired with 02-mt-output, processed as the loader processes MT text. */
function loadMt(book, unit, served) {
  const paths = segmentParser.getModulePaths(book, unit.chapter, unit.moduleId);
  const lookup = {};
  if (fs.existsSync(paths.mtOutput)) {
    for (const seg of segmentParser.parseSegments(fs.readFileSync(paths.mtOutput, 'utf-8'))) {
      const content = segmentParser.unescapeMtMarkers(seg.content);
      if (!Object.hasOwn(lookup, seg.segmentId)) lookup[seg.segmentId] = content;
    }
  }
  return served.map((s) => ({
    segmentId: s.segmentId,
    enContent: s.enContent,
    isContent: Object.hasOwn(lookup, s.segmentId)
      ? segmentParser.normalizeTermMarkers(s.enContent, lookup[s.segmentId])
      : '',
  }));
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Measure the term issues over `units`.
 *
 * Call `terminologyService._setTestDb(db)` first: the matcher reads that handle.
 *
 * @param {object} args
 * @param {string} args.book
 * @param {Array<{chapter: number, chapterDir: string, moduleId: string}>} args.units
 * @param {boolean} [args.fired] - also return one row per population missing or tie issue
 * @param {(unit: object) => {isSource: string, segments: Array<{segmentId: string, en: string, is: string, fableMeaning?: unknown}>}} [args.load]
 * @param {(unit: object, served: Array<{segmentId: string, enContent: string}>) => Array<{segmentId: string, enContent: string, isContent: string}>} [args.loadMtFor]
 */
function measureIssueVolume({
  book,
  units,
  fired = false,
  load = (unit) => loadServed(book, unit),
  loadMtFor = (unit, served) => loadMt(book, unit, served),
}) {
  const strata = {};
  const perUnit = [];
  const byHeadword = new Map();
  const isSources = {};
  const firedRows = [];
  let fableFlaggedSegments = 0;

  for (const unit of units) {
    const data = load(unit);
    isSources[data.isSource] = (isSources[data.isSource] || 0) + 1;
    const served = data.segments.map((s) => ({
      segmentId: s.segmentId,
      enContent: s.en,
      isContent: s.is,
    }));
    fableFlaggedSegments += data.segments.filter((s) => s.fableMeaning).length;
    const found = terminologyService.findTermsInSegments(served, book, unit.chapter);
    const foundMt = terminologyService.findTermsInSegments(
      loadMtFor(unit, served),
      book,
      unit.chapter
    );

    const s = stratum(unit);
    strata[s] = strata[s] || { served: emptyTally(), mt: emptyTally() };
    strata[s].served.units += 1;
    strata[s].mt.units += 1;
    addFound(strata[s].served, found, served.length);
    addFound(strata[s].mt, foundMt, served.length);

    const u = { served: emptyTally(), mt: emptyTally() };
    addFound(u.served, found, served.length);
    addFound(u.mt, foundMt, served.length);
    perUnit.push({
      unit: `${unit.chapterDir}/${unit.moduleId}`,
      stratum: s,
      isSource: data.isSource,
      segments: served.length,
      servedIssues: u.served.issues,
      mtIssues: u.mt.issues,
      servedSegmentsWithIssue: u.served.segmentsWithIssue,
    });

    if (s !== 'population') continue;
    const byId = new Map(served.map((x) => [x.segmentId, x]));
    for (const [segmentId, { issues }] of Object.entries(found)) {
      const seg = byId.get(segmentId);
      for (const i of issues || []) {
        const kind =
          i.type === 'alternative' ? 'alternative' : Array.isArray(i.options) ? 'tie' : 'missing';
        const key = `${i.english}\u0000${kind}`;
        const row = byHeadword.get(key) || {
          english: i.english,
          kind,
          expected: i.options ? i.options.join(' | ') : i.expected,
          used: {},
          count: 0,
        };
        row.count += 1;
        if (i.used) row.used[i.used] = (row.used[i.used] || 0) + 1;
        byHeadword.set(key, row);

        if (!fired || kind === 'alternative') continue;
        const isLower = (seg ? seg.isContent : '').toLowerCase();
        const options = Array.isArray(i.options) ? i.options : [i.expected];
        const hasExpected = options.some(
          (o) => o && isLower.includes(String(o).toLowerCase().replace(/-$/, ''))
        );
        const exactToken = new RegExp(
          `(?<![\\p{L}\\p{N}])${escapeRegExp(i.english)}(?![\\p{L}\\p{N}])`,
          'u'
        ).test(seg ? seg.enContent : '');
        firedRows.push([
          `${unit.chapterDir}/${unit.moduleId}`,
          segmentId,
          i.english,
          kind,
          hasExpected ? 1 : 0,
          exactToken ? 1 : 0,
        ]);
      }
    }
  }

  const out = {
    isSources,
    fableFlaggedSegments,
    strata,
    headwords: [...byHeadword.values()].sort((a, b) => b.count - a.count),
    units: perUnit,
  };
  if (fired) {
    out.firedColumns = [
      'unit',
      'segmentId',
      'english',
      'kind',
      'servedHasExpected',
      'enHasExactToken',
    ];
    out.fired = firedRows;
  }
  return out;
}

/** The newest freeze manifest of a book, as a path relative to its book directory, or null. */
function newestManifest(bookDir) {
  const freezeDir = path.join(bookDir, 'freeze');
  if (!fs.existsSync(freezeDir)) return null;
  const cuts = fs
    .readdirSync(freezeDir)
    .filter((d) => fs.existsSync(path.join(freezeDir, d, 'freeze.json')))
    .sort();
  return cuts.length ? path.join('freeze', cuts[cuts.length - 1], 'freeze.json') : null;
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    strict: true,
    options: {
      manifest: { type: 'string' },
      fired: { type: 'boolean' },
      'books-dir': { type: 'string' },
    },
  });
  const [book] = positionals;
  if (!book || positionals.length !== 1) {
    console.error(
      'usage: read-issue-volume.js <book> [--manifest <path under books/<book>>] [--fired] [--books-dir <abs path>]'
    );
    process.exitCode = 2;
    return;
  }
  // The commit first: a box where it cannot be read fails here, before the long work.
  const head = execFileSync('git', ['rev-parse', 'HEAD']).toString().trim();
  if (values['books-dir']) segmentParser._setTestBooksDir(values['books-dir']);

  const bookDir = path.join(segmentParser.BOOKS_DIR, book);
  const manifestPath = values.manifest || newestManifest(bookDir);
  if (!manifestPath) {
    console.error(`read-issue-volume: no freeze manifest under ${path.join(bookDir, 'freeze')}`);
    process.exitCode = 2;
    return;
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(bookDir, manifestPath), 'utf-8'));

  const dbPath = resolveDbPath();
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  terminologyService._setTestDb(db);

  const count = (sql, ...params) => db.prepare(sql).get(...params).n;
  const result = measureIssueVolume({ book, units: manifest.units, fired: Boolean(values.fired) });
  process.stdout.write(
    JSON.stringify({
      schema: 'issue-volume/1',
      book,
      head,
      readAt: new Date().toISOString(),
      manifest: {
        path: manifestPath,
        units: manifest.units.length,
        counts: manifest.counts || null,
      },
      bookLayer: {
        exclusions: count(
          'SELECT COUNT(*) n FROM book_glossary_exclusion e JOIN registered_books b ON b.id = e.book_id WHERE b.slug = ?',
          book
        ),
        entries: count(
          'SELECT COUNT(*) n FROM book_glossary_entry e JOIN registered_books b ON b.id = e.book_id WHERE b.slug = ?',
          book
        ),
      },
      conceptModel: {
        concepts: count('SELECT COUNT(*) n FROM concept'),
        terms: count('SELECT COUNT(*) n FROM concept_term'),
      },
      ...result,
    })
  );
  process.exitCode = 0;
}

if (IS_ENTRY) main();

module.exports = { measureIssueVolume, stratum, newestManifest };

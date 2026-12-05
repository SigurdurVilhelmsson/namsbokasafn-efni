#!/usr/bin/env node
/**
 * promote-fable-layer.js
 *
 * Writes the chemistry Fable layer (02-mt-fable) from the committed trial runs.
 *
 * Its output is `books/efnafraedi-2e/02-mt-fable/`, built from the committed Fable editor trial
 * runs. The layer is exactly the runs' output: this tool never edits text, and it refuses to
 * overwrite a file whose bytes differ. Spec:
 * docs/superpowers/specs/2026-11-24-fable-layer-serving-design.md §6.2.
 *
 *   node tools/promote-fable-layer.js [--chapter chNN]... [--dry-run]
 *
 * Which run supplies each chapter (and any module that was re-sent) is the chooser table
 * `experiments/fable-editor-trial/layer-sources.json`.
 *
 * A `segments` entry in that table (§C292, design
 * docs/superpowers/specs/2026-12-05-c292-fable-segment-rerequest-design.md §5.3–§5.5) composes a
 * unit from its chapter run and a segment re-request (run-trial.mjs --segment): each named
 * occurrence takes the re-request's answer, every other occurrence the chapter run's, and the
 * composed text at every named occurrence must equal the entry's `expect`, as a whole value, or
 * nothing is written. Such a unit's three files are the ONE case where an existing file is
 * replaced, and only under one proof: the existing files are exactly what promote builds from the
 * runs their own provenance names (provenance modulo `writtenBy`), the whole-unit run is the same,
 * and no earlier re-request is dropped from the record. So a ruling stays reversible ([USER]
 * 2026-12-05, docs/decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md): a later
 * re-request, or a declared revert (`run: null`) to the chapter run, replaces a composed unit, and
 * each earlier re-request stays in the unit's `runs` as `used: false`, with its reason.
 *
 * A replace is refused while the unit's MT lock (`02-mt-output/<chapter>/<stem>-segments.locked`)
 * holds anything but the freeze marker ([USER] 2026-12-05): an editing marker means someone has
 * edited or accepted the unit. A freeze marker alone does not refuse it, because replacing a frozen
 * unit is a re-cut, which [USER] authorises. ⚠️ On a frozen unit an editor's first save writes no
 * editing marker (writeMtLock leaves any marker alone), so promote cannot see an edit there. Every
 * chemistry unit is frozen, so for chemistry the re-cut authorisation is the only check, and this
 * refusal fires only on a unit nobody froze. Writing new files and leaving identical ones alone read
 * no marker. The MT-lock model (server/verification/mt-lock/) checks this against every other writer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { buildRows, feLayerText } from '../experiments/fable-editor-trial/compare.mjs';
import {
  REPO_ROOT,
  TRIAL_DIR,
  BOOK_DIR,
  unitSegments,
} from '../experiments/fable-editor-trial/lib.mjs';
import {
  LAYER_DIRS,
  resolveSafeDestination,
  readSelectedKeys,
  assertNoRedirect,
  parseLayerFile,
} from './lib/mt-layers.js';
import { buildFableUnit, serializeProvenance } from './lib/fable-layer.js';
import { freezeLockState, mtLockPathFor } from './lib/mt-lock.cjs';

const SOURCES_FILE = path.join(REPO_ROOT, TRIAL_DIR, 'layer-sources.json');
const SOURCES_FORMAT = 'fable-layer-sources/1';
const WRITER = 'tools/promote-fable-layer.js';

const fail = (msg) => {
  throw new Error(`promote-fable-layer: ${msg}`);
};

/**
 * @returns {{format: string, chapters: Record<string,string>,
 *   modules?: Record<string,{run: string, reason: string}>,
 *   segments?: Record<string,{run: string|null, segments: string[], expect: Record<string,string>,
 *     reason: string, history?: Array<{run: string, segments: string[], reason: string}>,
 *     reviewStatus?: 'provisional'|'confirmed'}>}}
 */
export function readSources(file = SOURCES_FILE) {
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (s.format !== SOURCES_FORMAT) fail(`${file}: format is not ${SOURCES_FORMAT}`);
  return s;
}

const SEGMENT_ENTRY_FIELDS = ['run', 'segments', 'expect', 'reason', 'history', 'reviewStatus'];
/**
 * Whether an entry's ruled wording (`expect`) is reviewed (§C295, [USER] 2026-12-05). Absent reads as
 * provisional. Promote checks the value and nothing else: the status never reaches the unit's
 * provenance, so changing it changes no layer byte.
 */
const REVIEW_STATUSES = ['provisional', 'confirmed'];
const HISTORY_FIELDS = ['run', 'segments', 'reason'];
const distinctIds = (ids) =>
  Array.isArray(ids) &&
  ids.length > 0 &&
  ids.every((id) => typeof id === 'string' && id) &&
  new Set(ids).size === ids.length;

/** Refuse a malformed `segments` entry before anything is read. */
function checkSegmentEntry(key, e) {
  const where = `segments entry ${key}`;
  if (!/^(ch\d{2}|appendices)\/[\w-]+$/.test(key))
    fail(`${where}: the key must be <chapter>/<stem>`);
  if (!e || typeof e !== 'object' || Array.isArray(e)) fail(`${where}: not an object`);
  const extra = Object.keys(e).filter((k) => !SEGMENT_ENTRY_FIELDS.includes(k));
  if (extra.length) fail(`${where}: unknown field(s) ${extra.join(', ')}`);
  if (e.run !== null && (typeof e.run !== 'string' || !e.run)) {
    fail(`${where}: run must be a run id, or null for a revert to the whole-unit run`);
  }
  if (typeof e.reason !== 'string' || !e.reason.trim()) fail(`${where}: a reason is required`);
  if ('reviewStatus' in e && !REVIEW_STATUSES.includes(e.reviewStatus)) {
    fail(`${where}: reviewStatus must be provisional or confirmed (absent reads as provisional)`);
  }
  const ids = e.segments;
  if (!distinctIds(ids))
    fail(`${where}: segments must be a non-empty list of distinct segment ids`);
  const ex = e.expect;
  const exKeys = ex && typeof ex === 'object' && !Array.isArray(ex) ? Object.keys(ex) : null;
  if (
    !exKeys ||
    exKeys.length !== ids.length ||
    !ids.every((id) => exKeys.includes(id) && typeof ex[id] === 'string')
  ) {
    fail(`${where}: expect must give one text for each named segment and no other`);
  }
  const history = e.history ?? [];
  if (!Array.isArray(history)) fail(`${where}: history must be a list`);
  history.forEach((h, i) => {
    const at = `${where}: history item ${i + 1}`;
    if (!h || typeof h !== 'object' || Array.isArray(h)) fail(`${at}: not an object`);
    const unknown = Object.keys(h).filter((k) => !HISTORY_FIELDS.includes(k));
    if (unknown.length) fail(`${at}: unknown field(s) ${unknown.join(', ')}`);
    if (typeof h.run !== 'string' || !h.run) fail(`${at}: no run`);
    if (typeof h.reason !== 'string' || !h.reason.trim()) fail(`${at}: a reason is required`);
    if (!distinctIds(h.segments)) fail(`${at}: segments must be a non-empty list of distinct ids`);
  });
  if (e.run === null && history.length === 0) {
    fail(`${where}: a revert (run null) must name, in its history, the re-request it reverts`);
  }
  const runIds = [...history.map((h) => h.run), ...(e.run ? [e.run] : [])];
  if (new Set(runIds).size !== runIds.length) {
    fail(`${where}: a run appears more than once in the entry and its history`);
  }
}

/** The files whose uncommitted changes would make `writtenBy.commit` a lie. */
const TOOL_FILES = [
  'tools/promote-fable-layer.js',
  'tools/lib/fable-layer.js',
  'tools/lib/mt-layers.js',
  'experiments/fable-editor-trial/layer-sources.json',
];

const realGit = {
  head: () =>
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim(),
  dirtyFiles: () =>
    execFileSync('git', ['status', '--porcelain', '--', ...TOOL_FILES], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean),
};

/**
 * Is an existing provenance file the one this run would write, `writtenBy` aside? The existing
 * bytes must also be exactly the canonical serialisation of themselves, so a hand edit or a
 * reformat is still refused.
 */
function sameProvenanceModuloWrittenBy(existingText, rebuiltText) {
  let existing;
  let rebuilt;
  try {
    existing = JSON.parse(existingText);
    rebuilt = JSON.parse(rebuiltText);
  } catch {
    return false;
  }
  if (serializeProvenance(existing) !== existingText) return false;
  const e = { ...existing };
  delete e.writtenBy;
  const r = { ...rebuilt };
  delete r.writtenBy;
  return isDeepStrictEqual(e, r);
}

/** Load one run through buildRows and refuse anything that is not a complete run of the chapter. */
function loadRun({ trialRoot, runId, bookDir, chapterDir, cache, inputOptions }) {
  let built = cache.get(runId);
  if (!built) {
    built = buildRows({ trialRoot, runId, bookDir, inputOptions });
    if (built.runEnd?.status !== 'complete') {
      fail(`run ${runId} did not complete (status ${built.runEnd?.status ?? 'missing'})`);
    }
    cache.set(runId, built);
  }
  if (built.chapterDir !== chapterDir) {
    fail(`run ${runId} is for ${built.chapterDir}, not ${chapterDir}`);
  }
  return built;
}

const requestKeysFor = (trial, stem) =>
  trial.requests.filter((r) => r.stem === stem).map((r) => r.key);

/** One run's rows for a unit, each with the key of the request that sent it. */
const rowsOf = (built, stem) =>
  built.rows
    .filter((r) => r.stem === stem)
    .map((r) => {
      const req = built.trial.requests.find((q) => q.stem === stem && q.keys.includes(r.key));
      return { ...r, requestKey: req?.key };
    });

/** The run fields a re-request must share with its chapter run (one prompt, one model, one setting). */
const SAME_RUN_FIELDS = ['model', 'effort', 'anthropicVersion'];

/**
 * Compose one unit from its chapter run (`built`) and a segment re-request (`seg`), for the
 * `segments` entry `e` (design §5.4). Returns the composed rows and accepted texts, and the
 * re-request's `runs` entry; refuses anything §5.4 lists.
 *
 * `seg` null is a declared revert (`run: null`): the named occurrences keep the whole-unit run's
 * rows, and only the expect gate applies. `e.expect` null skips the gate: that is the rebuild of a
 * unit already on disk from the runs its provenance names, which is a proof, not a new acceptance.
 */
function composeUnit({ built, seg, stem, key, e }) {
  if (seg) {
    for (const f of SAME_RUN_FIELDS) {
      if (seg.run[f] !== built.run[f]) {
        fail(
          `${key}: re-request run ${e.run} has ${f} ${seg.run[f]}, the chapter run ${built.run[f]}`
        );
      }
    }
    if (JSON.stringify(seg.run.prompts) !== JSON.stringify(built.run.prompts)) {
      fail(`${key}: re-request run ${e.run} used another prompt than the chapter run`);
    }
  }
  const baseKeys = requestKeysFor(built.trial, stem);
  const segKeys = seg ? requestKeysFor(seg.trial, stem) : [];
  const shared = segKeys.filter((k) => baseKeys.includes(k));
  if (shared.length) fail(`${key}: request key(s) ${shared.join(', ')} in both runs`);

  const baseEntry = built.units.find((u) => u.unit.stem === stem);
  const named = new Set(e.segments);
  const occurrences = unitSegments(baseEntry.unit);
  const segmentOf = new Map(occurrences.map((s) => [s.key, s.segmentId]));
  for (const id of named) {
    if (!occurrences.some((s) => s.segmentId === id))
      fail(`${key}: segment ${id} is not in the unit`);
  }
  const namedKeys = occurrences.filter((s) => named.has(s.segmentId)).map((s) => s.key);
  const segRows = new Map(
    seg
      ? rowsOf(seg, stem)
          .filter((r) => namedKeys.includes(r.key))
          .map((r) => [r.key, r])
      : []
  );
  for (const k of seg ? namedKeys : []) {
    const row = segRows.get(k);
    if (!row) fail(`${key}: ${k} was not sent by run ${e.run}`);
    if (row.status === 'unanswered' || row.status === 'refused-markers') {
      fail(`${key}: ${k} is ${row.status} in run ${e.run}`);
    }
  }

  const byKey = new Map(rowsOf(built, stem).map((r) => [r.key, r]));
  for (const [k, r] of segRows) byKey.set(k, r);
  const rows = occurrences.filter((s) => byKey.has(s.key)).map((s) => byKey.get(s.key));
  const feBodies = new Map(baseEntry.feBodies);
  const input = new Map(occurrences.map((s) => [s.key, s.is]));
  for (const k of namedKeys) {
    if (seg) {
      const row = segRows.get(k);
      if (row.status === 'edited') feBodies.set(k, row.fe);
      else feBodies.delete(k);
    }
    if (!e.expect) continue;
    const text = feBodies.has(k) ? feBodies.get(k) : input.get(k);
    const want = e.expect[segmentOf.get(k)];
    if (text !== want) {
      fail(
        `${key}: ${k} would read ${JSON.stringify(text)}, not the expected ${JSON.stringify(want)}; ` +
          'a departing answer stays on record, and a new re-request is the retry'
      );
    }
  }
  if (!seg) return { rows, feBodies, runEntry: null };
  const runEntry = {
    runId: e.run,
    used: true,
    reason: e.reason,
    segments: [...e.segments],
    requestKeys: segKeys,
    rulingSet: seg.run.rulingSet ?? seg.trial.rulingSet ?? null,
    harnessCommit: seg.run.harnessCommit,
    termsRule: seg.trial.termsRule ?? null,
  };
  return { rows, feBodies, runEntry };
}

/**
 * The text a unit's `runs` say it must hold: the used chapter (or override) run's fe-layer file,
 * with each re-request's named occurrences taken from that run's fe-layer file. The writer checks
 * its own build against this, and the corpus test checks the committed layer against it.
 * @param {{trialRoot: string, runs: Array<object>, stem: string}} p
 * @returns {string}
 */
export function expectedFeText({ trialRoot, runs, stem }) {
  const read = (runId) => {
    const f = path.join(trialRoot, 'results', runId, 'fe-layer', `${stem}-segments.is.md`);
    if (!fs.existsSync(f)) fail(`${stem}: the run's fe-layer file is missing: ${f}`);
    return fs.readFileSync(f, 'utf8');
  };
  const used = runs.filter((r) => r.used);
  const bases = used.filter((r) => !r.segments);
  if (bases.length !== 1) fail(`${stem}: ${bases.length} used whole-unit runs, need exactly one`);
  const baseText = read(bases[0].runId);
  const reruns = used.filter((r) => r.segments);
  if (reruns.length === 0) return baseText;
  if (reruns.length > 1) fail(`${stem}: more than one segment re-request is not supported`);
  const named = new Set(reruns[0].segments);
  const segBodies = new Map(
    parseLayerFile(read(reruns[0].runId))
      .records.filter((r) => named.has(r.segmentId))
      .map((r) => [r.key, r.body])
  );
  return feLayerText(parseLayerFile(baseText), segBodies);
}

/** An earlier re-request kept on record in a unit's `runs` (`used: false`, with its reason). */
function historyEntry({ key, h, built, stem }) {
  const requestKeys = requestKeysFor(built.trial, stem);
  if (requestKeys.length === 0) fail(`${key}: history run ${h.run} sent nothing for this unit`);
  return { runId: h.run, used: false, reason: h.reason, segments: [...h.segments], requestKeys };
}

/**
 * The proof that lets a unit's existing files be replaced (design §5.5, amended 2026-12-05). Only a
 * unit whose old or new state holds a segment re-request is in play. Its existing files must be
 * exactly what promote builds from the runs their own provenance names; its whole-unit run must be
 * the same; and no re-request its provenance records may be missing from the new `runs`.
 *
 * @returns {undefined | {refusal: string} | {segmentsText: string, fable: string, tags: string}}
 *   undefined when no replace is in play; a refusal saying why not; else the recorded build.
 */
function recordedBuild({ provPath, segEntry, runs, useId, plan, key, stem, load }) {
  if (!fs.existsSync(provPath)) return undefined;
  let prevRuns;
  try {
    prevRuns = JSON.parse(fs.readFileSync(provPath, 'utf8')).runs;
  } catch {
    return undefined;
  }
  if (!Array.isArray(prevRuns)) return undefined;
  const records = prevRuns.filter((r) => r.segments);
  if (!segEntry && records.length === 0) return undefined;
  if (!segEntry) {
    return {
      refusal:
        `it records re-request(s) ${records.map((r) => r.runId).join(', ')}, and dropping its ` +
        'segments entry would lose them: declare a revert (run: null) that lists them in its history',
    };
  }
  const prevBase = prevRuns.find((r) => r.used && !r.segments)?.runId;
  if (prevBase !== useId) {
    return {
      refusal: `the whole-unit run changed (${prevBase} to ${useId}); only re-requested occurrences may change`,
    };
  }
  const kept = new Set(runs.map((r) => r.runId));
  const dropped = records.filter((r) => !kept.has(r.runId)).map((r) => r.runId);
  if (dropped.length) {
    return {
      refusal: `the entry's history drops earlier re-request(s) ${dropped.join(', ')}; list them in it`,
    };
  }
  try {
    const rerun = prevRuns.find((r) => r.used && r.segments);
    const composed = rerun
      ? composeUnit({
          built: plan.built,
          seg: load(rerun.runId),
          stem,
          key,
          e: { run: rerun.runId, segments: rerun.segments, expect: null },
        })
      : null;
    const p = planUnit({ ...plan, runs: prevRuns, composed });
    return {
      segmentsText: p.segmentsText,
      fable: serializeProvenance(p.provenance),
      tags: p.tagsJsonl,
    };
  } catch (err) {
    return { refusal: `its provenance does not rebuild (${err.message})` };
  }
}

function planUnit({ built, stem, chapterDir, runs, bookDir, writtenBy, runId, composed = null }) {
  const entry = built.units.find((u) => u.unit.stem === stem);
  if (!entry) fail(`${chapterDir}/${stem}: not in run ${runId}`);
  const rows = composed ? composed.rows : rowsOf(built, stem);
  const unanswered = rows.filter((r) => r.status === 'unanswered');
  if (unanswered.length) {
    fail(`${chapterDir}/${stem}: ${unanswered.length} segment(s) unanswered in run ${runId}`);
  }
  const pin = built.trial.units.find((u) => u.stem === stem);
  const runMeta = {
    model: built.run.model,
    effort: built.run.effort,
    max_tokens: built.run.max_tokens,
    prompts: built.run.prompts,
    anthropicVersion: built.run.anthropicVersion,
    harnessCommit: built.run.harnessCommit,
    rulingSet: built.run.rulingSet ?? built.trial.rulingSet,
  };
  return buildFableUnit({
    chapterDir,
    unit: entry.unit,
    rows,
    feBodies: composed ? composed.feBodies : entry.feBodies,
    runs,
    runMeta,
    selectedKeys: readSelectedKeys({ bookDir, chapterDir, stem }),
    base: {
      layer1Sha256: pin.layer1Sha256,
      overlaySha256: pin.overlaySha256,
      enSha256: pin.enSha256,
      layer1Commit: built.trial.layer1Commit,
    },
    writtenBy,
  });
}

/**
 * Build (and, unless `dryRun`, write) the Fable layer.
 *
 * `git` is injectable for tests; when `writtenBy` is not given, a real run refuses unless the
 * tool's own files are committed, so `writtenBy.commit` names the code that wrote the layer.
 *
 * `inputOptions` is passed to the trial's `readPinnedInputs` (through `buildRows`). Tests pass a
 * `gitShow` there because CI checks out at depth 1, where the term pass's layer-1 commit is
 * absent; the CLI never sets it, so a real run checks the English against the real history.
 *
 * @param {{chapters?: string[], dryRun?: boolean, bookDir?: string, trialRoot?: string,
 *   sources?: object, writtenBy?: {tool: string, commit: string},
 *   git?: {head: () => string, dirtyFiles: () => string[]},
 *   inputOptions?: {gitShow?: (commit: string, repoRel: string) => string}}} [opts]
 * @returns {{written: string[], replaced: string[], unchanged: string[], counts: Record<string, object>}}
 */
export function promoteFableLayer({
  chapters,
  dryRun = false,
  bookDir = BOOK_DIR,
  trialRoot = path.join(REPO_ROOT, TRIAL_DIR),
  sources = readSources(),
  writtenBy,
  git = realGit,
  inputOptions,
} = {}) {
  const wanted = chapters?.length ? chapters : Object.keys(sources.chapters);
  for (const c of wanted) if (!sources.chapters[c]) fail(`${c}: no run in the chooser table`);
  for (const [key, e] of Object.entries(sources.segments ?? {})) {
    checkSegmentEntry(key, e);
    if (sources.modules?.[key]) fail(`${key}: both a module override and a segments entry`);
  }
  if (!writtenBy && !dryRun) {
    const dirty = git.dirtyFiles();
    if (dirty.length) {
      fail(
        `uncommitted changes in the tool's own files, so no commit names the writer:\n${dirty.join('\n')}`
      );
    }
  }
  const by = writtenBy ?? { tool: WRITER, commit: git.head() };
  const cache = new Map();
  const usedOverrides = new Set();
  const usedSegments = new Set();
  const files = [];
  const counts = {};

  for (const chapterDir of wanted) {
    const runId = sources.chapters[chapterDir];
    const built = loadRun({ trialRoot, runId, bookDir, chapterDir, cache, inputOptions });
    const c = (counts[chapterDir] = { units: 0, segments: 0, changed: 0, meaning: 0 });
    for (const { unit } of built.units) {
      const stem = unit.stem;
      const override = sources.modules?.[`${chapterDir}/${stem}`];
      let src = built;
      let useId = runId;
      let runs = [{ runId, used: true, requestKeys: requestKeysFor(built.trial, stem) }];
      if (override) {
        usedOverrides.add(`${chapterDir}/${stem}`);
        src = loadRun({ trialRoot, runId: override.run, bookDir, chapterDir, cache, inputOptions });
        useId = override.run;
        runs = [
          {
            runId,
            used: false,
            reason: override.reason,
            requestKeys: requestKeysFor(built.trial, stem),
          },
          { runId: useId, used: true, requestKeys: requestKeysFor(src.trial, stem) },
        ];
      }
      const plan = { built: src, stem, chapterDir, bookDir, writtenBy: by, runId: useId };
      const key = `${chapterDir}/${stem}`;
      const segEntry = sources.segments?.[key];
      const load = (id) =>
        loadRun({ trialRoot, runId: id, bookDir, chapterDir, cache, inputOptions });
      let out;
      if (segEntry) {
        usedSegments.add(key);
        const history = (segEntry.history ?? []).map((h) =>
          historyEntry({ key, h, built: load(h.run), stem })
        );
        const seg = segEntry.run ? load(segEntry.run) : null;
        const composed = composeUnit({ built: src, seg, stem, key, e: segEntry });
        runs = [...runs, ...history, ...(composed.runEntry ? [composed.runEntry] : [])];
        out = planUnit({ ...plan, runs, composed });
      } else {
        out = planUnit({ ...plan, runs });
      }
      const expected = expectedFeText({ trialRoot, runs, stem });
      if (expected !== out.segmentsText) {
        fail(`${chapterDir}/${stem}: rebuilt text differs from the runs' fe-layer files`);
      }
      const dir = path.join(bookDir, LAYER_DIRS.fable, chapterDir);
      const target = (suffix) =>
        resolveSafeDestination({
          bookDir,
          chapterDir,
          filePath: path.join(dir, `${stem}-${suffix}`),
        });
      const prior = recordedBuild({
        provPath: target('fable.json'),
        segEntry,
        runs,
        useId,
        plan,
        key,
        stem,
        load,
      });
      const add = (suffix, content, replaceable) =>
        files.push({
          chapterDir,
          provenance: suffix === 'fable.json',
          // the unit's MT lock is keyed on its pure-MT file, as the server's first save keys it
          mtOutput: path.join(bookDir, LAYER_DIRS.pure, chapterDir, `${stem}-segments.is.md`),
          path: target(suffix),
          content,
          replaceable,
          refusal: prior?.refusal,
        });
      add('segments.is.md', out.segmentsText, prior?.segmentsText);
      add('fable.json', serializeProvenance(out.provenance), prior?.fable);
      add('tags.jsonl', out.tagsJsonl, prior?.tags);
      c.units += 1;
      c.segments += out.provenance.counts.segments;
      c.changed += out.provenance.counts.changed;
      c.meaning += out.provenance.counts.meaning;
    }
  }

  for (const key of Object.keys(sources.modules ?? {})) {
    const chapterDir = key.split('/')[0];
    if (!sources.chapters[chapterDir])
      fail(`override ${key} names a chapter not in the chooser table`);
    if (wanted.includes(chapterDir) && !usedOverrides.has(key)) {
      fail(`override ${key} matches no unit of ${chapterDir}`);
    }
  }

  for (const key of Object.keys(sources.segments ?? {})) {
    const chapterDir = key.split('/')[0];
    if (!sources.chapters[chapterDir]) {
      fail(`segments entry ${key} names a chapter not in the chooser table`);
    }
    if (wanted.includes(chapterDir) && !usedSegments.has(key)) {
      fail(`segments entry ${key} matches no unit of ${chapterDir}`);
    }
  }

  // No symlink may redirect a write out of the book's own layer directory.
  for (const chapterDir of new Set(files.map((f) => f.chapterDir))) {
    assertNoRedirect(bookDir, LAYER_DIRS.fable, chapterDir);
  }

  // Check every target before writing any: one refusal leaves the tree untouched.
  const written = [];
  const replaced = [];
  const unchanged = [];
  const same = (f, existing, content) =>
    f.provenance ? sameProvenanceModuloWrittenBy(existing, content) : existing === content;
  // [USER], 2026-12-05: the unit's MT lock refuses the replace when it is an editing marker:
  // freezeLockState 'foreign' (an editing marker, or any marker whose bytes are not the freeze body,
  // an unreadable one included). A freeze marker alone does not refuse it, because replacing a frozen
  // unit is a re-cut that [USER] authorises; an edit to a frozen unit leaves the freeze marker, so it
  // is not seen here (see the header). Read once per unit, here, after every unit is built and before
  // any write; the path is named, the marker's body never is.
  const lockStates = new Map();
  const lockedForEditing = (f) => {
    if (!lockStates.has(f.mtOutput)) lockStates.set(f.mtOutput, freezeLockState(f.mtOutput));
    return lockStates.get(f.mtOutput) === 'foreign';
  };
  for (const f of files) {
    if (fs.existsSync(f.path)) {
      const existing = fs.readFileSync(f.path, 'utf8');
      if (same(f, existing, f.content)) unchanged.push(f.path);
      else if (f.replaceable !== undefined && same(f, existing, f.replaceable)) {
        if (lockedForEditing(f)) {
          fail(
            `${f.path} is not replaced: its unit is locked for editing ` +
              `(${mtLockPathFor(f.mtOutput)} holds a marker that is not the freeze marker), and ` +
              'promote does not replace the Fable text of a unit locked for editing'
          );
        }
        replaced.push(f.path);
      } else {
        fail(
          `${f.path} exists with different bytes; the layer is never overwritten` +
            (f.refusal
              ? `, and this unit may not be replaced: ${f.refusal}`
              : f.replaceable !== undefined
                ? ', and it is not the build its own provenance records'
                : '')
        );
      }
    } else written.push(f.path);
  }
  if (!dryRun) {
    const todo = new Set(written);
    const swap = new Set(replaced);
    for (const f of files) {
      if (todo.has(f.path)) {
        fs.mkdirSync(path.dirname(f.path), { recursive: true });
        fs.writeFileSync(f.path, f.content, { flag: 'wx' });
      } else if (swap.has(f.path)) {
        // A temp file beside the target, then a rename: a reader never sees a half-written file.
        const temp = `${f.path}.${process.pid}.tmp`;
        fs.writeFileSync(temp, f.content, { flag: 'wx' });
        fs.renameSync(temp, f.path);
      }
    }
  }
  return { written, replaced, unchanged, counts };
}

function main(argv) {
  process.exitCode = 1;
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        chapter: { type: 'string', multiple: true },
        'dry-run': { type: 'boolean', default: false },
      },
      strict: true,
    });
    const res = promoteFableLayer({ chapters: values.chapter, dryRun: values['dry-run'] });
    for (const [ch, c] of Object.entries(res.counts)) {
      console.log(
        `${ch}: ${c.units} units, ${c.segments} segments, ${c.changed} changed, ${c.meaning} meaning`
      );
    }
    console.log(
      `${values['dry-run'] ? 'would write' : 'wrote'} ${res.written.length} file(s), ` +
        `${values['dry-run'] ? 'would replace' : 'replaced'} ${res.replaced.length}; ` +
        `${res.unchanged.length} unchanged`
    );
    process.exitCode = 0;
  } catch (err) {
    console.error(err.message);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}

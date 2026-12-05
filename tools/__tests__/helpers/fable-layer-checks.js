/**
 * The checks a committed 02-mt-fable unit must pass, shared by the corpus test (the real layer) and
 * the §C292 composition test (a unit composed from a chapter run and a segment re-request, in a temp
 * book). One set of predicates, so the first composed unit the corpus test meets is not the first
 * composed unit these predicates have ever seen.
 *
 * Each check returns `{checked, offenders}`: callers assert `checked > 0` beside `offenders = []`, so
 * a check that looked at nothing cannot read as a pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseLayerFile, readBase } from '../../lib/mt-layers.js';
import { expectedFeText } from '../../promote-fable-layer.js';

export const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
export const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

/** Every unit under a 02-mt-fable directory, with the paths of its three files. */
export function readLayer(layerDir) {
  const units = [];
  if (!fs.existsSync(layerDir)) return units;
  for (const chapterDir of fs.readdirSync(layerDir).sort()) {
    const names = fs.readdirSync(path.join(layerDir, chapterDir));
    const stems = names
      .filter((n) => n.endsWith('-fable.json'))
      .map((n) => n.slice(0, -'-fable.json'.length))
      .sort();
    for (const stem of stems) {
      const p = (suffix) => path.join(layerDir, chapterDir, `${stem}-${suffix}`);
      units.push({
        chapterDir,
        stem,
        unit: `${chapterDir}/${stem}`,
        segmentsFile: p('segments.is.md'),
        provenanceFile: p('fable.json'),
        tagsFile: p('tags.jsonl'),
      });
    }
  }
  return units;
}

export const readTags = (u) =>
  fs
    .readFileSync(u.tagsFile, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

const served = (u) =>
  new Map(
    parseLayerFile(fs.readFileSync(u.segmentsFile, 'utf8')).records.map((r) => [r.key, r.body])
  );

const baseBodies = (bookDir, u) =>
  new Map(
    readBase({ bookDir, chapterDir: u.chapterDir, stem: u.stem }).parsed.records.map((r) => [
      r.key,
      r.body,
    ])
  );

/** Each check over every tags line of every unit. */
function overTags(units, bad) {
  const offenders = [];
  let checked = 0;
  for (const u of units) {
    for (const t of readTags(u)) {
      checked += 1;
      if (bad(u, t)) offenders.push(`${u.unit} ${t.key}`);
    }
  }
  return { checked, offenders };
}

/** The provenance's file hashes match the files on disk. */
export function provenanceHashOffenders(units) {
  const offenders = units
    .filter((u) => {
      const prov = readJson(u.provenanceFile);
      return (
        prov.files.segmentsSha256 !== sha256(fs.readFileSync(u.segmentsFile)) ||
        prov.files.tagsSha256 !== sha256(fs.readFileSync(u.tagsFile))
      );
    })
    .map((u) => u.unit);
  return { checked: units.length, offenders };
}

/** Every tags line names its run and its request. */
export const tagsWithoutRunOrKey = (units) => overTags(units, (_u, t) => !t.run || !t.requestKey);

/** Every segment with no tags line serves the base text, and the keys are the base's, in order. */
export function untaggedNotBase(units, bookDir) {
  const offenders = [];
  let checked = 0;
  for (const u of units) {
    const tagged = new Set(readTags(u).map((t) => t.key));
    const fable = parseLayerFile(fs.readFileSync(u.segmentsFile, 'utf8'));
    const bodies = baseBodies(bookDir, u);
    if (JSON.stringify(fable.records.map((r) => r.key)) !== JSON.stringify([...bodies.keys()]))
      offenders.push(`${u.unit} keys`);
    for (const r of fable.records) {
      if (tagged.has(r.key)) continue;
      checked += 1;
      if (r.body !== bodies.get(r.key)) offenders.push(`${u.unit} ${r.key}`);
    }
  }
  return { checked, offenders };
}

/** A tags line's beforeSha256 is the base body's hash at its occurrence. */
export function beforeHashOffenders(units, bookDir) {
  const cache = new Map();
  return overTags(units, (u, t) => {
    if (!cache.has(u.unit)) cache.set(u.unit, baseBodies(bookDir, u));
    const body = cache.get(u.unit).get(t.key);
    return body === undefined || t.beforeSha256 !== sha256(body);
  });
}

/** The body served at a tags line hashes to its afterSha256. */
export function afterHashOffenders(units) {
  const cache = new Map();
  return overTags(units, (u, t) => {
    if (!cache.has(u.unit)) cache.set(u.unit, served(u));
    const body = cache.get(u.unit).get(t.key);
    return body === undefined || sha256(body) !== t.afterSha256;
  });
}

/** No tags line records a change that is no change. */
export const equalHashOffenders = (units) =>
  overTags(units, (_u, t) => t.beforeSha256 === t.afterSha256);

/** Each unit's text is what its used runs' committed fe-layer files say (promote's own rule). */
export function feTextOffenders(units, trialRoot) {
  const offenders = [];
  for (const u of units) {
    let want = null;
    try {
      want = expectedFeText({ trialRoot, runs: readJson(u.provenanceFile).runs, stem: u.stem });
    } catch {
      want = null;
    }
    if (want === null || fs.readFileSync(u.segmentsFile, 'utf8') !== want) offenders.push(u.unit);
  }
  return { checked: units.length, offenders };
}

/**
 * Each unit counts as refused exactly the rows its whole-unit run (a module override's, else the
 * chapter's) reports as refused-markers, leaving out the occurrences its used re-request answers
 * (promote refuses a re-request whose named row was refused, so those rows count none). The
 * re-request is read from the unit's own provenance, not the chooser: a declared revert names
 * segments but keeps the whole-unit run's rows there. Per unit and per row, from the run's report
 * (`results/<run>/segments.jsonl`).
 */
export function refusedOffenders(units, sources, trialRoot) {
  const rowsCache = new Map();
  const rowsOf = (runId) => {
    if (!rowsCache.has(runId)) {
      const f = path.join(trialRoot, 'results', runId, 'segments.jsonl');
      rowsCache.set(
        runId,
        fs
          .readFileSync(f, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l))
      );
    }
    return rowsCache.get(runId);
  };
  const offenders = [];
  for (const u of units) {
    const runId = sources.modules?.[u.unit]?.run ?? sources.chapters[u.chapterDir];
    const rerun = readJson(u.provenanceFile).runs.find((r) => r.used && r.segments);
    const named = new Set(rerun?.segments ?? []);
    const want = rowsOf(runId).filter(
      (r) => r.stem === u.stem && r.status === 'refused-markers' && !named.has(r.segmentId)
    ).length;
    const got = readJson(u.provenanceFile).counts.refusedMarkers;
    if (got !== want) offenders.push(`${u.unit} counts ${got}, its run reports ${want}`);
  }
  return { checked: units.length, offenders };
}

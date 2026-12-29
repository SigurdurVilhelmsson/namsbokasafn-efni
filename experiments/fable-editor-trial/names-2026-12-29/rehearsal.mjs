#!/usr/bin/env node
/**
 * rehearsal.mjs: could perfect answers land with today's promote? FREE: a stub answers, nothing is sent, and everything
 * is written in a temporary folder.
 *
 * For each unit on the list, the real runner (run-trial.mjs) runs on a stub that returns the text by the rule, and the
 * real promote builds the unit in a temporary copy of the book. The result is compared, whole file, with Fable's text
 * as it is now plus the names and nothing else.
 *
 *   node rehearsal.mjs > rehearsal-<date>.txt
 *
 * The segments that wait for [USER] are rehearsed with the rest: this asks whether they could land, not whether they should.
 *
 * Four questions, each with its own line per unit:
 *   A  the trial's own prompt (prompt-v1.md): does the unit come out right?
 *   B  the same answers from a run that used the names prompt
 *   C  the unit's other text after A (a unit that already has a re-request is the case that matters)
 *   D  only where C finds other text changed: the same run, with the earlier re-request's segments asked again too and
 *      answered with their text of today
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promoteFableLayer, readSources } from '../../../tools/promote-fable-layer.js';
import { parseLayerFile } from '../../../tools/lib/mt-layers.js';
import { loadRulingSet } from '../../../tools/ai-review/ruling-set.js';
import {
  copyChapterRun,
  NO_HISTORY,
  segmentRun,
} from '../../../tools/__tests__/helpers/fable-segment-fixture.js';
import { BOOK_DIR, RULING_SET_PATH } from '../lib.mjs';
import { namesTarget } from './names.mjs';
import { buildNamesRequests, LIST_PATH, WAIT_REASONS } from './plan.mjs';

const LAYERS = [
  '02-for-mt',
  '02-structure',
  '02-mt-output',
  '02-mt-selected',
  '02-mt-revised',
  '02-mt-fable',
];

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fable-names-rehearsal-'));
const bookDir = path.join(temp, 'books', 'efnafraedi-2e');
const trialRoot = path.join(temp, 'trial');
const layerDir = (root, chapter) => path.join(root, '02-mt-fable', chapter);
const textFile = (root, u) => path.join(layerDir(root, u.chapter), `${u.stem}-segments.is.md`);

function copyChapter(chapter, layers = LAYERS) {
  for (const layer of layers) {
    const from = path.join(BOOK_DIR, layer, chapter);
    const to = path.join(bookDir, layer, chapter);
    fs.rmSync(to, { recursive: true, force: true });
    if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true });
  }
}

/** Build one unit with `run` as its re-request. Returns null, or why promote refused. */
function land(u, run, sources, targets) {
  const key = `${u.chapter}/${u.stem}`;
  const earlier = sources.segments?.[key];
  const entry = {
    run,
    segments: [...targets.keys()],
    expect: Object.fromEntries(targets),
    reason: 'rehearsal: official element names',
    ...(earlier
      ? {
          history: [
            ...(earlier.history ?? []),
            { run: earlier.run, segments: earlier.segments, reason: earlier.reason },
          ],
        }
      : {}),
  };
  try {
    promoteFableLayer({
      chapters: [u.chapter],
      bookDir,
      trialRoot,
      sources: { ...sources, segments: { ...sources.segments, [key]: entry } },
      writtenBy: { tool: 'tools/promote-fable-layer.js', commit: 'rehearsal' },
      inputOptions: NO_HISTORY,
    });
    return null;
  } catch (err) {
    return err.message;
  }
}

/** Segments of the built unit that are not Fable's text of today plus the names. */
function wrongSegments(u, targets) {
  const bodies = (root) =>
    parseLayerFile(fs.readFileSync(textFile(root, u), 'utf8')).records.map((r) => [r, r.body]);
  const now = new Map(bodies(bookDir).map(([r, body]) => [r.key, body]));
  return bodies(BOOK_DIR)
    .filter(([r, body]) => now.get(r.key) !== (targets.get(r.segmentId) ?? body))
    .map(([r]) => r.key);
}

/** Record `run` as made with another prompt. */
function usePrompt(run, prompts) {
  const file = path.join(trialRoot, 'runs', run, 'run.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...doc, prompts }));
  return doc.prompts;
}

const list = JSON.parse(fs.readFileSync(LIST_PATH, 'utf8'));
const { rulings } = loadRulingSet(RULING_SET_PATH);
const requests = buildNamesRequests({ list, rulings, prompt: '', include: WAIT_REASONS });
const sources = readSources();
const tally = { A: 0, B: 0, C: 0, D: 0, units: 0, segments: 0 };

try {
  for (const chapter of [...new Set(list.units.map((u) => u.chapter))]) {
    copyChapter(chapter);
    const runs = [
      sources.chapters[chapter],
      ...Object.entries({ ...sources.modules, ...sources.segments })
        .filter(([key]) => key.startsWith(`${chapter}/`))
        .flatMap(([, e]) => [e.run, ...(e.history ?? []).map((h) => h.run)]),
    ];
    for (const run of new Set(runs.filter(Boolean))) copyChapterRun(trialRoot, run);

    for (const u of list.units.filter((x) => x.chapter === chapter)) {
      const segments = requests
        .filter((r) => r.stem === u.stem && r.chapter === chapter)
        .flatMap((r) => r.segments);
      const targets = new Map(segments.map((s) => [s.segmentId, namesTarget(s)]));
      const runWith = (answers) =>
        segmentRun({
          trialRoot,
          chapter,
          segments: [...answers.keys()],
          edits: Object.fromEntries(answers),
          recordsDir: fs.mkdtempSync(path.join(temp, 'records-')),
        });
      const run = await runWith(targets);
      const say = (question, text) => console.log(`${chapter}/${u.stem}  ${question}  ${text}`);
      tally.units += 1;
      tally.segments += segments.length;

      const refusedA = land(u, run, sources, targets);
      if (refusedA) say('A', `refused: ${refusedA}`);
      else {
        tally.A += 1;
        const wrong = wrongSegments(u, targets);
        if (wrong.length === 0) tally.C += 1;
        say('A', 'lands');
        say('C', wrong.length ? `other text changed: ${wrong.join(', ')}` : 'nothing else changed');
        if (wrong.length) {
          copyChapter(chapter, ['02-mt-fable']);
          const today = new Map(
            parseLayerFile(fs.readFileSync(textFile(BOOK_DIR, u), 'utf8')).records.map((r) => [
              r.segmentId,
              r.body,
            ])
          );
          const earlier = sources.segments[`${chapter}/${u.stem}`].segments;
          const both = new Map([...earlier.map((id) => [id, today.get(id)]), ...targets]);
          const refusedD = land(u, await runWith(both), sources, both);
          const wrongD = refusedD ? [] : wrongSegments(u, targets);
          if (!refusedD && wrongD.length === 0) tally.D += 1;
          say(
            'D',
            refusedD
              ? `refused: ${refusedD}`
              : wrongD.length
                ? `other text changed: ${wrongD.join(', ')}`
                : 'lands, nothing else changed'
          );
        }
      }
      copyChapter(chapter, ['02-mt-fable']);

      const own = usePrompt(run, [{ path: 'prompt-names-v1.md', sha256: 'names' }]);
      const refusedB = land(u, run, sources, targets);
      if (!refusedB) tally.B += 1;
      say('B', refusedB ? `refused: ${refusedB}` : 'lands');
      usePrompt(run, own);
      copyChapter(chapter, ['02-mt-fable']);
    }
  }
  console.log(
    `${tally.units} units, ${tally.segments} segments: ${tally.A} land with prompt-v1.md, ` +
      `${tally.C} of them with nothing else changed, and ${tally.D} more once the earlier segments are asked again; ` +
      `${tally.B} land with the names prompt`
  );
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

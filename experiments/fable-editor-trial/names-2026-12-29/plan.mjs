#!/usr/bin/env node
/**
 * plan.mjs: the names re-request's segment list, its requests, and what they would cost. FREE: this file has no code
 * path that sends anything, and no flag that would (§C245, [USER] 2026-12-29: "without any paid calls").
 *
 *   node plan.mjs --make-list                 write segments.json from Fable's text as it is now
 *   node plan.mjs [--with-context]            check the list against the text, build the requests, print the cost
 *                 [--include <reason>]        send the segments that wait for this, too (repeatable)
 *                 [--ledger <file>]           also print the cap each way of running would need
 *                 [--show-request <key>]      print one request body
 *
 * What is sent is Fable's CURRENT text (02-mt-fable), not the machine translation run-trial.mjs sends. The list pins
 * the sha256 of every file it was made from, and a request is refused once one of them has changed.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { parseLayerFile } from '../../../tools/lib/mt-layers.js';
import { loadRulingSet } from '../../../tools/ai-review/ruling-set.js';
import { costUsd, worstCaseUsd } from '../../../tools/ai-review/pricing.js';
import { readLedger, summarizeLedger } from '../../../tools/ai-review/ledger.js';
import { CAP_USD } from '../../../tools/ai-review/config.js';
import {
  BOOK_DIR,
  DEFAULT_CHAR_BUDGET,
  DEFAULT_EFFORT,
  DEFAULT_MAX_TOKENS,
  MODEL,
  REPO_ROOT,
  RULING_SET_PATH,
  TRIAL_DIR,
  chunkSegments,
  outputSchema,
  responseText,
  segmentTerms,
} from '../lib.mjs';
import { LANTHANIDE, NAMES, namesTarget, offListNames } from './names.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const LIST_PATH = path.join(HERE, 'segments.json');
export const NAMES_PROMPT_PATH = path.join(HERE, 'prompt-names-v1.md');
export const LIST_FORMAT = 'fable-names-segments/1';
export const NAMES_FORMAT = 'fable-editor-names/1';
/**
 * Segments whose text another ruling of [USER]'s speaks about. They are on the list and left out of the requests, until
 * [USER] has answered and the reason is named with --include.
 *   lithium-ion-battery  the house ruling of that id (2026-10-11) has "Litíumjónarafhlaða"
 *   oid-alternatives     the -óíð words were to be dropped (2026-11-20), and a names-only request can only keep them
 */
const WAITS = [
  { reason: 'lithium-ion-battery', word: /^litíumjónarafhl/i },
  { reason: 'oid-alternatives', word: /óíð/i },
];
export const WAIT_REASONS = WAITS.map((w) => w.reason);

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const unitFile = (bookDir, dir, { chapter, stem }, lang) =>
  path.join(bookDir, dir, chapter, `${stem}-segments.${lang}.md`);

/** One unit's segments: Fable's text beside the English, by occurrence key. */
function readUnit(bookDir, unit) {
  const fable = fs.readFileSync(unitFile(bookDir, '02-mt-fable', unit, 'is'), 'utf8');
  const english = fs.readFileSync(unitFile(bookDir, '02-for-mt', unit, 'en'), 'utf8');
  const enRecords = parseLayerFile(english).records;
  const en = new Map(enRecords.map((r) => [r.key, r.body]));
  return {
    fableSha256: sha256(fable),
    enSha256: sha256(english),
    englishContext: enRecords.map((r) => r.body).join('\n\n'),
    segments: parseLayerFile(fable)
      .records.filter((r) => en.has(r.key))
      .map((r) => ({ key: r.key, segmentId: r.segmentId, en: en.get(r.key), is: r.body })),
  };
}

/** Every segment of Fable's text that has an element name off the official list. */
export function buildList({ bookDir = BOOK_DIR, rerequested = [] } = {}) {
  const units = [];
  const root = path.join(bookDir, '02-mt-fable');
  for (const chapter of fs.readdirSync(root).sort()) {
    for (const file of fs.readdirSync(path.join(root, chapter)).sort()) {
      const stem = /^(.+)-segments\.is\.md$/.exec(file)?.[1];
      if (!stem) continue;
      const unit = readUnit(bookDir, { chapter, stem });
      const segments = unit.segments.flatMap((s) => {
        const hits = offListNames(s.en, s.is, { segmentId: s.segmentId });
        if (hits.length === 0) return [];
        const waits = WAITS.filter((w) => hits.some((h) => w.word.test(h.word)));
        return [
          {
            key: s.key,
            names: hits.map((h) => ({ element: h.english, from: h.word, to: h.target })),
            ...(waits.length ? { waitsFor: waits.map((w) => w.reason) } : {}),
          },
        ];
      });
      if (segments.length === 0) continue;
      units.push({
        chapter,
        stem,
        fableSha256: unit.fableSha256,
        enSha256: unit.enSha256,
        hasRerequest: rerequested.includes(`${chapter}/${stem}`),
        segments,
      });
    }
  }
  return { format: LIST_FORMAT, units };
}

/** House rulings that carry a name off the official list, with their text by the rule. */
export function clashingRulings(rulings) {
  return rulings.flatMap((r) => {
    const byTheRule = namesTarget({ en: r.en.join(' ; '), is: r.is });
    return byTheRule === r.is ? [] : [{ id: r.id, is: r.is, byTheRule }];
  });
}

/** The names a request carries: every listed element its English names, the already official ones included. */
function namesFor(segments) {
  const rows = [...NAMES, LANTHANIDE]
    .filter((n) => segments.some((s) => n.anchor.test(s.en)))
    .map((n) => {
      const avoid = segments
        .flatMap((s) => offListNames(s.en, s.is, { segmentId: s.segmentId }))
        .filter((h) => h.english === n.english[0])
        .map((h) => h.word);
      return {
        en: n.english,
        is: n.nominative ?? n.official,
        ...(n.gender ? { gender: n.gender } : {}),
        ...(avoid.length ? { avoid: [...new Set(avoid)] } : {}),
      };
    });
  return rows;
}

/**
 * One request per unit (more when a unit is above the character budget), on Fable's own text.
 * The house terms follow [USER]'s ruling of 2026-12-26 (§C294 5a): every matching ruling, the satisfied ones too.
 * A segment that waits, and a house ruling that is waited for, go in only when `include` names the reason.
 */
export function buildNamesRequests({
  list,
  bookDir = BOOK_DIR,
  rulings,
  prompt,
  include = [],
  withContext = false,
  effort = DEFAULT_EFFORT,
  maxTokens = DEFAULT_MAX_TOKENS,
  charBudget = DEFAULT_CHAR_BUDGET,
}) {
  const unknown = include.filter((reason) => !WAIT_REASONS.includes(reason));
  if (unknown.length) throw new Error(`names plan: nothing waits for ${unknown.join(', ')}`);
  const waits = (reason) => WAIT_REASONS.includes(reason) && !include.includes(reason);
  const clash = new Map(clashingRulings(rulings).map((c) => [c.id, c.byTheRule]));
  const house = rulings
    .filter((r) => !(clash.has(r.id) && waits(r.id)))
    .map((r) => (clash.has(r.id) ? { ...r, is: clash.get(r.id) } : r));
  return list.units.flatMap((u) => {
    const unit = readUnit(bookDir, u);
    if (unit.fableSha256 !== u.fableSha256 || unit.enSha256 !== u.enSha256) {
      throw new Error(
        `names plan: ${u.chapter}/${u.stem} has changed since the list was made; make it again (--make-list)`
      );
    }
    const wanted = new Set(
      u.segments.filter((s) => !(s.waitsFor ?? []).some(waits)).map((s) => s.key)
    );
    const segments = unit.segments.filter((s) => wanted.has(s.key));
    if (segments.length === 0) return [];
    return chunkSegments(segments, charBudget).map((chunk, i) => {
      const doc = {
        format: NAMES_FORMAT,
        chapter: u.chapter,
        module: u.stem,
        ...(withContext ? { englishContext: unit.englishContext } : {}),
        names: namesFor(chunk),
        terms: segmentTerms({ chapterDir: u.chapter, segments: chunk, rulings: house }),
        segments: chunk.map((s) => ({ key: s.key, en: s.en, is: s.is })),
      };
      const targets = chunk.map((s) => ({
        key: s.key,
        text: namesTarget(s),
        tags: ['terminology'],
      }));
      return {
        key: `${u.chapter}/${u.stem}/n${String(i + 1).padStart(3, '0')}`,
        chapter: u.chapter,
        stem: u.stem,
        segments: chunk,
        answerChars: JSON.stringify({ edits: targets }).length,
        body: {
          model: MODEL,
          max_tokens: maxTokens,
          system: [{ type: 'text', text: prompt }],
          messages: [{ role: 'user', content: JSON.stringify(doc) }],
          output_config: { effort, format: { type: 'json_schema', schema: outputSchema() } },
        },
      };
    });
  });
}

// ── Cost ─────────────────────────────────────────────────────────────────────────────────────

const inputChars = (body) =>
  JSON.stringify(body.system).length + JSON.stringify(body.messages).length;

/** Least squares: output tokens (thinking included) = perRequest + perChar × answer characters. */
export function fitOutput(points) {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.chars, 0) / n;
  const my = points.reduce((s, p) => s + p.tokens, 0) / n;
  const sxy = points.reduce((s, p) => s + (p.chars - mx) * (p.tokens - my), 0);
  const sxx = points.reduce((s, p) => s + (p.chars - mx) ** 2, 0);
  const perChar = sxy / sxx;
  return { perRequest: my - perChar * mx, perChar };
}

/** Real token use of every recorded Fable answer: the trial's committed runs. */
export function calibrate(runsDir = path.join(REPO_ROOT, TRIAL_DIR, 'runs')) {
  const readLines = (file) =>
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  const points = [];
  let tokensIn = 0;
  let charsIn = 0;
  for (const run of fs.readdirSync(runsDir)) {
    const file = path.join(runsDir, run, 'responses.jsonl');
    if (!fs.existsSync(file)) continue;
    const bodies = new Map(
      readLines(path.join(runsDir, run, 'requests.jsonl')).map((r) => [r.key, r.body ?? r.request])
    );
    for (const r of readLines(file)) {
      const usage = r.response?.usage;
      if (!usage || r.response.stop_reason === 'max_tokens') continue;
      points.push({ chars: responseText(r)?.length ?? 0, tokens: usage.output_tokens });
      tokensIn += usage.input_tokens;
      charsIn += inputChars(bodies.get(r.key));
    }
  }
  return {
    answers: points.length,
    inputTokensPerChar: tokensIn / charsIn,
    output: fitOutput(points),
  };
}

/** Expected and worst-case cost of a set of requests, and the largest reservation each way of running makes. */
export function estimateCost({ requests, calibration, batch = false }) {
  let expectedUsd = 0;
  let worstUsd = 0;
  let largestRequestUsd = 0;
  const byChapter = new Map();
  for (const r of requests) {
    const inputTokens = Math.ceil(inputChars(r.body) * calibration.inputTokensPerChar);
    const { perRequest, perChar } = calibration.output;
    const outputTokens = Math.ceil(perRequest + perChar * r.answerChars);
    expectedUsd += costUsd({
      model: MODEL,
      usage: { input_tokens: inputTokens, output_tokens: outputTokens },
      batch,
    });
    const worst = worstCaseUsd({ model: MODEL, inputTokens, maxTokens: r.body.max_tokens, batch });
    worstUsd += worst;
    largestRequestUsd = Math.max(largestRequestUsd, worst);
    byChapter.set(r.chapter, (byChapter.get(r.chapter) ?? 0) + worst);
  }
  return {
    expectedUsd,
    worstUsd,
    // run-trial.mjs runs one chapter at a time: a batch reserves its chapter, an interactive run each request
    largestReservationUsd: batch ? Math.max(0, ...byChapter.values()) : largestRequestUsd,
  };
}

// ── The dry run ──────────────────────────────────────────────────────────────────────────────

const usd = (n) => `USD ${n.toFixed(2)}`;

/** @param {string[]} argv @param {{write: (s: string) => void}} [out] */
export function main(argv, out = process.stdout) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      'make-list': { type: 'boolean', default: false },
      'with-context': { type: 'boolean', default: false },
      include: { type: 'string', multiple: true, default: [] },
      ledger: { type: 'string' },
      'show-request': { type: 'string' },
    },
  });
  const say = (line) => out.write(`${line}\n`);
  if (values['make-list']) {
    const sources = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, TRIAL_DIR, 'layer-sources.json'), 'utf8')
    );
    const list = buildList({ rerequested: Object.keys(sources.segments ?? {}) });
    fs.writeFileSync(LIST_PATH, `${JSON.stringify(list, null, 1)}\n`);
    say(`${list.units.length} units written to ${path.relative(REPO_ROOT, LIST_PATH)}`);
    return 0;
  }

  const list = JSON.parse(fs.readFileSync(LIST_PATH, 'utf8'));
  const prompt = fs.readFileSync(NAMES_PROMPT_PATH, 'utf8');
  const { rulings } = loadRulingSet(RULING_SET_PATH);
  const requests = buildNamesRequests({
    list,
    rulings,
    prompt,
    include: values.include,
    withContext: values['with-context'],
  });
  if (values['show-request']) {
    const one = requests.find((r) => r.key === values['show-request']);
    if (!one) throw new Error(`names plan: no request ${values['show-request']}`);
    say(JSON.stringify(one.body, null, 2));
    return 0;
  }

  const listed = list.units.flatMap((u) => u.segments);
  const sentKeys = new Set(requests.flatMap((r) => r.segments.map((s) => s.key)));
  const sent = listed.filter((s) => sentKeys.has(s.key));
  const count = (segments) => {
    const kinds = { name: 0, 'lanthanide word': 0, wolfram: 0 };
    for (const { element } of segments.flatMap((s) => s.names)) {
      if (element === 'lanthanide') kinds['lanthanide word'] += 1;
      else if (element === 'tungsten') kinds.wolfram += 1;
      else kinds.name += 1;
    }
    const total = Object.values(kinds).reduce((a, b) => a + b, 0);
    return `${segments.length} segments, ${total} names (${Object.entries(kinds)
      .map(([k, n]) => `${k} ${n}`)
      .join(', ')})`;
  };
  for (const r of requests) {
    say(`  ${r.key.padEnd(28)} ${String(r.segments.length).padStart(3)} segments`);
  }
  say(
    `${requests.length} requests. Model ${MODEL}, effort ${DEFAULT_EFFORT}, max_tokens ${DEFAULT_MAX_TOKENS}.`
  );
  say(`on the list: ${count(listed)}, in ${list.units.length} units`);
  say(`in the requests: ${count(sent)}`);
  for (const reason of WAIT_REASONS) {
    const held = listed.filter((s) => s.waitsFor?.includes(reason) && !sentKeys.has(s.key));
    if (held.length) {
      say(`left out, waiting for ${reason}: ${held.length} (${held.map((s) => s.key).join(', ')})`);
    }
  }
  const again = list.units.filter((u) => u.hasRerequest).map((u) => `${u.chapter}/${u.stem}`);
  say(`units that already have a re-request: ${again.join(', ') || 'none'}`);
  for (const c of clashingRulings(rulings)) {
    const held = WAIT_REASONS.includes(c.id) && !values.include.includes(c.id);
    say(
      `house ruling with an unofficial name: ${c.id}, "${c.is}"; ` +
        (held ? 'left out, it waits' : `sent as "${c.byTheRule}"`)
    );
  }

  const calibration = calibrate();
  say(
    `cost, from the token use of ${calibration.answers} recorded Fable answers ` +
      `(${values['with-context'] ? 'with' : 'without'} the module's English):`
  );
  const spent = values.ledger ? summarizeLedger(readLedger(values.ledger)).committedUsd : null;
  for (const [name, batch] of [
    ['interactive', false],
    ['batch', true],
  ]) {
    const c = estimateCost({ requests, calibration, batch });
    say(
      `  ${name.padEnd(12)} expected ${usd(c.expectedUsd)}; if every answer used all of max_tokens ${usd(c.worstUsd)}` +
        (spent === null
          ? ''
          : `; needs a cap of about ${usd(spent + c.expectedUsd + c.largestReservationUsd)} ` +
            `(ledger ${usd(spent)}, cap now ${usd(CAP_USD)})`)
    );
  }
  say('dry run: nothing was sent, and this tool cannot send.');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = 1;
  process.exitCode = main(process.argv.slice(2));
}

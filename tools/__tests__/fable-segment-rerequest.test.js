/**
 * §C292's Fable segment re-request (design docs/superpowers/specs/2026-12-05-c292-fable-segment-rerequest-design.md):
 * the runner's `--segment` requests, built from the real chapter inputs. No test reaches the network,
 * and nothing is written under books/.
 *
 * The term rule is [USER]'s ruling of 2026-12-05 (design §5.1, option (i)): a segment request carries
 * every eligible ruling that matches a named occurrence, satisfied ones included, while a whole-unit
 * request keeps the work list's rule (a ruling only where the input breaks it, §C294). The
 * discriminating case is a title whose input already holds the ruled wording: the work list offers
 * nothing for it, so the re-request would reach Fable without the ruling it is meant to carry.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { validateRequestBody } from '../ai-review/harness.js';
import { loadRulingSet } from '../ai-review/ruling-set.js';
import {
  REPO_ROOT,
  MODEL,
  PROMPT_PATH,
  RULING_SET_PATH,
  DEFAULT_EFFORT,
  DEFAULT_MAX_TOKENS,
  TRIAL_RECORD,
  readPinnedInputs,
  buildRequests,
} from '../../experiments/fable-editor-trial/lib.mjs';
import { main, parseCli } from '../../experiments/fable-editor-trial/run-trial.mjs';

/** Read the "then" English as the English now (fable-editor-trial.test.js's NO_HISTORY). */
const NO_HISTORY = {
  gitShow: (_commit, repoRel) => fs.readFileSync(path.join(REPO_ROOT, repoRel), 'utf8'),
};

/** §C292's five segments, by chapter, with the ruled Icelandic each must be offered. */
const LATTICE = 'Grindargerðir í kristalkenndum fastefnum';
const NOBLE = 'Tilvist, framleiðsla og eiginleikar eðalgastegunda';
const COLLOIDS = 'Lausnir og svif';
const FIVE = {
  ch10: { 'm68773:title:auto-1': LATTICE, 'm68760:abstract-item:abstract-item-6': LATTICE },
  ch11: { 'chapter:title:ch11': COLLOIDS },
  ch18: { 'm68840:title:auto-1': NOBLE, 'm68828:abstract-item:abstract-item-12': NOBLE },
};

const tmpDirs = [];
const tmp = (name) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `fable-seg-${name}-`));
  tmpDirs.push(d);
  return d;
};
beforeEach(() => {
  vi.stubGlobal('fetch', () => {
    throw new Error('network forbidden in tests');
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  while (tmpDirs.length) fs.rmSync(tmpDirs.pop(), { recursive: true, force: true });
});

const prompt = () => fs.readFileSync(path.join(REPO_ROOT, PROMPT_PATH), 'utf8');
const rulingSet = () => loadRulingSet(RULING_SET_PATH);
const inputsCache = new Map();
const inputsOf = (ch) => {
  if (!inputsCache.has(ch)) inputsCache.set(ch, readPinnedInputs(ch, NO_HISTORY).inputs);
  return inputsCache.get(ch);
};
const build = (ch, extra) =>
  buildRequests({
    chapterDir: ch,
    inputs: inputsOf(ch),
    rulingSet: rulingSet(),
    prompt: prompt(),
    ...extra,
  });
const docOf = (req) => JSON.parse(req.body.messages[0].content);
const offers = (req, is) => docOf(req).terms.some((t) => t.is === is);
const booksStatus = () =>
  execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'books/'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });

describe('the ruling set the trial sends', () => {
  it('is the 2026-12-05 set, which carries the three ruled titles', () => {
    expect(RULING_SET_PATH).toBe(
      'experiments/terminology-consistency/results/2026-12-05/ruling-set-2026-12-05.json'
    );
  });
});

describe('buildRequests with segments', () => {
  it.each(Object.entries(FIVE))(
    '%s: one request per unit holding a named segment, keyed sNNN, carrying only those segments',
    (ch, named) => {
      const reqs = build(ch, { segments: Object.keys(named) });
      const stems = [...new Set(Object.keys(named).map((id) => id.split(':')[0]))];
      expect(reqs.map((r) => r.key).sort()).toEqual(
        stems.map((s) => `${ch}/${s === 'chapter' ? 'chapter-metadata' : s}/s001`).sort()
      );
      for (const r of reqs) {
        const sentIds = docOf(r).segments.map((s) => s.key.replace(/#\d+$/, ''));
        expect(sentIds.length).toBeGreaterThan(0);
        expect(sentIds.every((id) => id in named)).toBe(true);
        expect(docOf(r).segments.map((s) => s.key)).toEqual(r.keys);
        expect(
          validateRequestBody(r.body, {
            model: MODEL,
            effort: DEFAULT_EFFORT,
            maxTokens: DEFAULT_MAX_TOKENS,
          })
        ).toEqual([]);
      }
    }
  );

  it.each(Object.entries(FIVE))(
    '%s: every segment request carries its ruled title, satisfied or not (option (i))',
    (ch, named) => {
      const reqs = build(ch, { segments: Object.keys(named) });
      for (const [id, is] of Object.entries(named)) {
        const req = reqs.find((r) => docOf(r).segments.some((s) => s.key.startsWith(id)));
        expect(offers(req, is), `${id} offered ${is}`).toBe(true);
      }
    }
  );

  // The control that makes the line above mean something: under the work list's rule (a whole-unit
  // request) the four titles whose input already holds the ruled wording are offered NOTHING for it.
  it('control: whole-unit requests keep the work list rule and omit the satisfied title rows', () => {
    const whole = (ch, stem) => build(ch, { modules: [stem] });
    expect(whole('ch11', 'chapter-metadata').map((r) => docOf(r).terms)).toEqual([[]]);
    expect(whole('ch10', 'm68773').some((r) => offers(r, LATTICE))).toBe(false);
    expect(whole('ch18', 'm68840').some((r) => offers(r, NOBLE))).toBe(false);
    expect(whole('ch18', 'm68828').some((r) => offers(r, NOBLE))).toBe(false);
    // ...and the one input that breaks its ruling is offered it either way.
    expect(whole('ch10', 'm68760').some((r) => offers(r, LATTICE))).toBe(true);
  });

  it("sends each unit's whole English as context, as a whole-unit request does", () => {
    const seg = build('ch10', { segments: ['m68773:title:auto-1'] });
    const whole = build('ch10', { modules: ['m68773'] });
    expect(docOf(seg[0]).englishContext).toBe(docOf(whole[0]).englishContext);
    expect([docOf(seg[0]).module, docOf(seg[0]).chapter]).toEqual(['m68773', 'ch10']);
  });

  // Keyed on the English forms AND the target: two rulings may share a target (diffract and
  // diffraction both carry one), so the target alone does not name a ruling.
  it('every term it sends is one the set rules, in the trial shape', () => {
    const key = (en, is) => JSON.stringify([en, is]);
    const ruled = new Set(rulingSet().rulings.map((r) => key(r.en, r.is)));
    let checked = 0;
    for (const r of build('ch10', { segments: Object.keys(FIVE.ch10) })) {
      for (const t of docOf(r).terms) {
        checked += 1;
        expect(ruled.has(key(t.en, t.is)), `${t.en} → ${t.is}`).toBe(true);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('refuses a segment id no unit of the chapter holds', () => {
    expect(() => build('ch10', { segments: ['m68773:title:auto-1', 'm00000:para:nope'] })).toThrow(
      /no such segment in ch10: m00000:para:nope/
    );
  });

  it('refuses segments beside modules', () => {
    expect(() => build('ch10', { segments: ['m68773:title:auto-1'], modules: ['m68773'] })).toThrow(
      /segments or modules, not both/
    );
  });
});

describe('the CLI', () => {
  it('takes --segment more than once', () => {
    expect(parseCli(['--segment', 'a', '--segment', 'b']).segments).toEqual(['a', 'b']);
    expect(parseCli([]).segments).toBe(null);
  });

  it('refuses --segment beside --module', () => {
    expect(() => parseCli(['--segment', 'a', '--module', 'm68773'])).toThrow(
      /--segment or --module, not both/
    );
  });

  it('prints the segment plan for free and sends nothing', async () => {
    const out = [];
    const code = await main(
      [
        '--chapter',
        'ch10',
        '--segment',
        'm68773:title:auto-1',
        '--segment',
        'm68760:abstract-item:abstract-item-6',
      ],
      { stdout: { write: (s) => out.push(s) }, inputOptions: NO_HISTORY }
    );
    const text = out.join('');
    expect(code, text).toBe(0);
    expect(text).toMatch(/ch10\/m68773\/s001 +1 segments/);
    expect(text).toMatch(/ch10\/m68760\/s001 +1 segments/);
    expect(text).toMatch(/2 requests, 2 segments/);
    expect(text).toMatch(/dry run: nothing sent/);
  });
});

/** A mock transport that answers every request with no edits (a usable, empty answer). */
function emptyTransport() {
  let version = null;
  return {
    anthropicVersion: () => version,
    sdk: () => ({ name: '@anthropic-ai/sdk', version: 'mock' }),
    async countTokens() {
      version = '2026-10-21';
      return { input_tokens: 1000 };
    },
    async send() {
      version = '2026-10-21';
      return {
        id: 'msg_mock',
        type: 'message',
        role: 'assistant',
        model: MODEL,
        content: [{ type: 'text', text: JSON.stringify({ edits: [] }) }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 1000, output_tokens: 10 },
      };
    },
  };
}

async function mockRun(args) {
  const records = tmp('records');
  const out = [];
  const git = (a) => {
    if (a[0] === 'ls-files') return 'tracked\0';
    if (a[0] === 'status') return '';
    throw new Error(`unexpected git ${a.join(' ')}`);
  };
  const code = await main([...args, '--records', records, '--yes'], {
    stdout: { write: (s) => out.push(s) },
    git,
    inputOptions: NO_HISTORY,
    transport: emptyTransport(),
    harness: {
      harnessCommit: () => 'c'.repeat(40),
      harnessDirty: () => false,
      sleep: async () => {},
    },
  });
  const text = out.join('');
  const runDir = /^records: (\S+)$/m.exec(text)?.[1];
  const trial = runDir
    ? JSON.parse(fs.readFileSync(path.join(runDir, TRIAL_RECORD), 'utf8'))
    : null;
  return { code, text, trial };
}

describe('the trial record names what a run selected and its term rule', () => {
  it('a segment run records its segments and the all-matching rule', async () => {
    const before = booksStatus();
    const { code, text, trial } = await mockRun([
      '--chapter',
      'ch11',
      '--segment',
      'chapter:title:ch11',
    ]);
    expect(code, text).toBe(0);
    expect([trial.segments, trial.termsRule, trial.modules]).toEqual([
      ['chapter:title:ch11'],
      'all-matching',
      null,
    ]);
    expect(trial.requests.map((r) => r.key)).toEqual(['ch11/chapter-metadata/s001']);
    expect(booksStatus()).toBe(before);
  });

  it('control: a whole-unit run records the work-list rule and no segments', async () => {
    const { code, text, trial } = await mockRun([
      '--chapter',
      'ch11',
      '--module',
      'chapter-metadata',
    ]);
    expect(code, text).toBe(0);
    expect([trial.segments, trial.termsRule, trial.modules]).toEqual([
      null,
      'work-list',
      ['chapter-metadata'],
    ]);
  });
});

/**
 * A Fable segment re-request made the way the paid run will be made, with nothing paid and nothing
 * sent: the real runner (run-trial.mjs --segment) on a mock transport, then the trial's own promote
 * and report, inside a temporary trial root that holds a copy of one chapter's committed run.
 *
 * Shared by the §C292 promote tests (tools/__tests__/promote-fable-layer-segments.test.js) and the
 * MT-lock replay (server/verification/mt-lock/replay.mjs), so the replay replaces a unit exactly as
 * the tests do. Nothing here writes under the repository: every path it writes is one it is given.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, MODEL } from '../../../experiments/fable-editor-trial/lib.mjs';
import { main } from '../../../experiments/fable-editor-trial/run-trial.mjs';
import { promote } from '../../../experiments/fable-editor-trial/promote.mjs';
import { report } from '../../../experiments/fable-editor-trial/compare.mjs';

const TRIAL = path.join(REPO_ROOT, 'experiments', 'fable-editor-trial');

/** Read "then" English as English now: CI-style depth-1 clones lack the term pass's commit. */
export const NO_HISTORY = {
  gitShow: (_commit, repoRel) => fs.readFileSync(path.join(REPO_ROOT, repoRel), 'utf8'),
};

/** A mock transport answering each sent key from `edits` (key → text); other keys are left out. */
export function transport(edits) {
  let version = null;
  return {
    anthropicVersion: () => version,
    sdk: () => ({ name: '@anthropic-ai/sdk', version: 'mock' }),
    async countTokens() {
      version = '2026-10-21';
      return { input_tokens: 1000 };
    },
    async send(body) {
      version = '2026-10-21';
      const doc = JSON.parse(body.messages[0].content);
      const out = doc.segments
        .filter((s) => s.key in edits)
        .map((s) => ({ key: s.key, text: edits[s.key], tags: ['terminology'] }));
      return {
        id: 'msg_mock',
        type: 'message',
        role: 'assistant',
        model: MODEL,
        content: [{ type: 'text', text: JSON.stringify({ edits: out }) }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 1000, output_tokens: 10 },
      };
    },
  };
}

/**
 * Copy one committed chapter run into `trialRoot`: its records, its fe-layer files, and its report
 * rows (the corpus checks' refused count reads them).
 */
export function copyChapterRun(trialRoot, runId) {
  fs.cpSync(path.join(TRIAL, 'runs', runId), path.join(trialRoot, 'runs', runId), {
    recursive: true,
  });
  fs.cpSync(
    path.join(TRIAL, 'results', runId, 'fe-layer'),
    path.join(trialRoot, 'results', runId, 'fe-layer'),
    { recursive: true }
  );
  fs.copyFileSync(
    path.join(TRIAL, 'results', runId, 'segments.jsonl'),
    path.join(trialRoot, 'results', runId, 'segments.jsonl')
  );
}

/**
 * Run the real runner on `segments` of `chapter`, then promote and report the run into
 * `trialRoot`. Its raw records go to `recordsDir`. Returns the run id.
 * @param {{trialRoot: string, chapter: string, segments: string[], edits: Record<string, string>,
 *   recordsDir: string, inputOptions?: object, extraArgs?: string[]}} args
 */
export async function segmentRun({
  trialRoot,
  chapter,
  segments,
  edits,
  recordsDir,
  inputOptions = NO_HISTORY,
  extraArgs = [],
}) {
  const out = [];
  const git = (a) => {
    if (a[0] === 'ls-files') return 'tracked\0';
    if (a[0] === 'status') return '';
    throw new Error(`unexpected git ${a.join(' ')}`);
  };
  const code = await main(
    ['--chapter', chapter, ...segments.flatMap((s) => ['--segment', s]), ...extraArgs].concat([
      '--records',
      recordsDir,
      '--yes',
    ]),
    {
      stdout: { write: (s) => out.push(s) },
      git,
      inputOptions,
      transport: transport(edits),
      harness: {
        harnessCommit: () => 'd'.repeat(40),
        harnessDirty: () => false,
        sleep: async () => {},
      },
    }
  );
  const text = out.join('');
  const runId = /run (\S+): complete/.exec(text)?.[1];
  if (!runId) throw new Error(`fixture run did not complete (code ${code}):\n${text}`);
  promote({ runId, recordsDir, destRoot: path.join(trialRoot, 'runs'), env: {} });
  report({ trialRoot, runId, sampleSize: 4, inputOptions });
  return runId;
}

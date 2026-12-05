/**
 * §C153 — a failed step's output reaches the pipeline job, so its refusal reason reaches the editor.
 *
 * "Innsetja + Birta" and "Vista + Birta" run `runPipeline` (inject, then render). When a step
 * failed, `runPipeline` threw before copying that step's output into its own job, so the reason a
 * gate refused (inject's "SKIPPED — incomplete injection …", a render refusal) never left the
 * server: the editor saw only `Inject failed: Process exited with code 1`. The panel prints the
 * job's output, and "Vista + Birta" puts its last lines in the failed badge's title, so the fix is
 * that the output is there.
 *
 * The tools are not run: the service's spawn seam gets a fake that prints a line and exits with a
 * chosen code. `transitionStage` is stubbed, because a real stage transition syncs a tracked
 * `status.json` in the real tree whatever SESSIONS_DB_PATH says.
 */
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// Nothing here should open a database; if anything does, it opens a throwaway one.
const work = mkdtempSync(path.join(tmpdir(), 'pipe-fail-out-'));
process.env.SESSIONS_DB_PATH = path.join(work, 'sessions.db');

const pipeline = require('../services/pipelineService');
const pipelineStatus = require('../services/pipelineStatusService');

const INJECT_LINE = 'qzx inject: 1 module written';
const INJECT_REFUSAL = 'SKIPPED — incomplete injection: m99999 (qzx inject reason)';
const RENDER_LINE = 'qzx render: 1 page written';
const RENDER_REFUSAL = 'REFUSED — qzx render reason';

/** What each step prints and how it exits, per test. */
let plan;
function fakeSpawn(_command, args) {
  const step = args[0].endsWith('cnxml-inject.js') ? 'inject' : 'render';
  const { code, out } = plan[step];
  let onData = () => {};
  return {
    stdout: {
      on(event, cb) {
        if (event === 'data') onData = cb;
      },
    },
    stderr: { on() {} },
    on(event, cb) {
      if (event === 'close') {
        setImmediate(() => {
          onData(Buffer.from(`${out}\n`));
          cb(code);
        });
      }
    },
  };
}

let transitions;
beforeEach(() => {
  pipeline._setTestSpawn(fakeSpawn);
  transitions = vi.spyOn(pipelineStatus, 'transitionStage').mockImplementation(() => ({}));
});
afterEach(() => {
  pipeline._setTestSpawn(null);
  vi.restoreAllMocks();
});
afterAll(() => rmSync(work, { recursive: true, force: true }));

async function runIt() {
  const { jobId, promise } = pipeline.runPipeline({
    book: 'efnafraedi-2e',
    chapter: 1,
    track: 'faithful',
    userId: 'test-user',
  });
  await promise;
  return pipeline.getJob(jobId);
}

describe('runPipeline keeps a failed step’s output (§C153)', () => {
  it('control: a run where both steps succeed carries both steps’ output', async () => {
    plan = { inject: { code: 0, out: INJECT_LINE }, render: { code: 0, out: RENDER_LINE } };
    const job = await runIt();
    expect(job.status).toBe('completed');
    expect(job.output).toEqual(expect.arrayContaining([INJECT_LINE, RENDER_LINE]));
  });

  it('an inject refusal’s own text reaches the pipeline job', async () => {
    plan = { inject: { code: 1, out: INJECT_REFUSAL }, render: { code: 0, out: RENDER_LINE } };
    const job = await runIt();
    expect([job.status, job.phase]).toEqual(['failed', 'inject']);
    expect(job.error).toBe('Inject failed: Process exited with code 1');
    expect(job.output).toContain(INJECT_REFUSAL);
    expect(job.output).not.toContain(RENDER_LINE); // render never ran
    expect(transitions).not.toHaveBeenCalled(); // nothing advanced
  });

  it('a render refusal’s own text reaches the pipeline job, after inject’s output', async () => {
    plan = { inject: { code: 0, out: INJECT_LINE }, render: { code: 1, out: RENDER_REFUSAL } };
    const job = await runIt();
    expect([job.status, job.phase]).toEqual(['failed', 'render']);
    expect(job.error).toBe('Render failed: Process exited with code 1');
    expect(job.output).toContain(RENDER_REFUSAL);
    expect(job.output.indexOf(INJECT_LINE)).toBeLessThan(job.output.indexOf(RENDER_REFUSAL));
    // Control: the stub intercepted inject's advance, so no tracked status.json was written.
    expect(transitions.mock.calls.map((c) => c[2])).toEqual(['injection']);
  });
});

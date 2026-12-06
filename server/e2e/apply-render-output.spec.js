// @ts-check
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');

/**
 * "Vista + Birta" shows a failed run's whole output (register §C153, [USER]'s answer to P7, 2026-12-06: a visible
 * "show output" control on the failed badge).
 *
 * Before this, a failed run put its error and only the job's last six output lines into the badge's hover title. A
 * thrown FAILED's reason sits above a stack trace and the summary lines, so it never reached those six. The control
 * opens the job's whole output, as the pipeline panel prints it.
 *
 * The server is mocked: apply-status (so the button is enabled), apply-and-render, and the job poll. An unmocked run
 * would apply edits and spawn the real inject and render. So this spec tests the client alone; #930's server half,
 * which puts the failed step's output in the job, has its own test (server/__tests__/pipelineFailureOutput.test.js).
 *
 * The last describe block covers the publish poll on a unit switch (§C153, found while building P7). Opening another
 * unit happens in-page, and the poll's timer used to stop only when the job ended. So a run started on one unit painted
 * its result on the next unit's apply panel: its output behind the control, and that unit's buttons enabled.
 */

const UI = new Function(
  `${fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'ui-strings.js'), 'utf8')}; return UI;`
)();
const BOOK = '__e2e-fixture__';
const CHAPTER = '1';
const MODULE = 'm68664';
const MODULE_URL = `/api/segment-editor/${BOOK}/${CHAPTER}/${MODULE}`;
const JOB_ID = 'e2e-c153-apply-render-output';

// The reason sits above a stack trace and the summary lines, as a thrown FAILED's does under --verbose, and it carries
// a tag, so text written as HTML would lose it.
const REASON = 'm68664: FAILED — marker residue <term>pH</term> left in para-00007';
const OUTPUT = [
  '=== Phase 1: Inject ===',
  'Injecting chapter 1 (faithful)...',
  REASON,
  '    at injectModule (tools/cnxml-inject.js:1:1)',
  '    at main (tools/cnxml-inject.js:2:1)',
  '    at process.processTicksAndRejections (node:internal/process/task_queues:95:5)',
  '',
  'Summary: 0 injected, 1 failed',
  'Fidelity summary: 0 perfect',
  'Done.',
];
const ERROR = 'Inject failed: Process exited with code 1';
const FAILED_JOB = {
  id: JOB_ID,
  type: 'pipeline',
  status: 'failed',
  phase: 'inject',
  output: OUTPUT,
  error: ERROR,
};
const COMPLETED_JOB = {
  id: JOB_ID,
  type: 'pipeline',
  status: 'completed',
  phase: 'done',
  output: [],
  error: null,
};
// What the pipeline panel prints for a failed job.
const WHOLE_OUTPUT = `${OUTPUT.join('\n')}\nError: ${ERROR}`;

const backgroundLoads = (page) =>
  Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`${MODULE_URL}/terms`)),
    page.waitForResponse((r) => r.url().endsWith(`${MODULE_URL}/repetitions`)),
  ]);

/**
 * Mock the three calls before the page loads. `jobs` is the sequence of job states the poll returns, one per run.
 * @returns {Promise<{ runs: number }>} counts the apply-and-render requests the page sent
 */
async function mockServer(page, jobs) {
  const seen = { runs: 0 };
  await page.route(`**${MODULE_URL}/apply-status`, (route) =>
    route.fulfill({
      json: {
        held: null,
        unapplied_count: 1,
        unapplied_acceptances: 0,
        total_approved: 1,
        can_rebuild: false,
        applied_acceptances: 0,
      },
    })
  );
  await page.route(`**${MODULE_URL}/apply-and-render`, (route) => {
    seen.runs += 1;
    return route.fulfill({
      json: { success: true, applied: { appliedCount: 1, acceptedCount: 0 }, jobId: JOB_ID },
    });
  });
  await page.route(`**/api/pipeline/jobs/${JOB_ID}`, (route) =>
    route.fulfill({ json: { job: jobs[Math.min(seen.runs, jobs.length) - 1] } })
  );
  return seen;
}

async function openModule(page) {
  const background = backgroundLoads(page);
  await page.goto(`/editor?book=${BOOK}&chapter=${CHAPTER}&module=${MODULE}`);
  await expect(page.locator('#editor-container')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#segments-body tr').first()).toBeVisible({ timeout: 10000 });
  await background;
  await expect(page.locator('#btn-apply-render')).toBeEnabled();
}

const control = (page) => page.locator('#btn-apply-output');
const box = (page) => page.locator('#apply-output');
const boxText = (page) => box(page).evaluate((el) => el.textContent);

test.describe('"Vista + Birta" shows a failed run\'s whole output (§C153, P7)', () => {
  test('precondition: the reason is not in the last six lines the hover title already shows', () => {
    expect(OUTPUT.slice(-6)).not.toContain(REASON);
  });

  test('a failed run shows a visible control that opens and closes the whole output', async ({
    page,
  }) => {
    await loginAs(page, 'admin');
    const seen = await mockServer(page, [FAILED_JOB]);
    await openModule(page);

    await expect(control(page)).toHaveCount(1);
    await expect(control(page)).toBeHidden();
    await expect(box(page)).toBeHidden();

    await page.locator('#btn-apply-render').click();
    await expect(page.locator('#apply-badge')).toHaveText(UI.apply.phaseFailed('inject'), {
      timeout: 10000,
    });
    expect(seen.runs).toBe(1);

    await expect(control(page)).toBeVisible();
    await expect(control(page)).toHaveText(UI.apply.showOutput);
    await expect(control(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(box(page)).toBeHidden();

    await control(page).click();
    await expect(box(page)).toBeVisible();
    await expect(control(page)).toHaveText(UI.apply.hideOutput);
    await expect(control(page)).toHaveAttribute('aria-expanded', 'true');
    expect(await boxText(page)).toBe(WHOLE_OUTPUT);

    await control(page).click();
    await expect(box(page)).toBeHidden();
    await expect(control(page)).toHaveText(UI.apply.showOutput);
    await expect(control(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('control: a successful run shows no control', async ({ page }) => {
    await loginAs(page, 'admin');
    const seen = await mockServer(page, [COMPLETED_JOB]);
    await openModule(page);

    await page.locator('#btn-apply-render').click();
    await expect(page.locator('#apply-badge')).toHaveText(UI.apply.saveAndRenderDone, {
      timeout: 10000,
    });
    expect(seen.runs).toBe(1);

    await expect(control(page)).toHaveCount(1);
    await expect(control(page)).toBeHidden();
    await expect(box(page)).toBeHidden();
  });

  test("a later successful run leaves none of the failed run's output", async ({ page }) => {
    await loginAs(page, 'admin');
    const seen = await mockServer(page, [FAILED_JOB, COMPLETED_JOB]);
    await openModule(page);

    await page.locator('#btn-apply-render').click();
    await expect(page.locator('#apply-badge')).toHaveText(UI.apply.phaseFailed('inject'), {
      timeout: 10000,
    });
    expect(seen.runs).toBe(1);
    await expect(control(page)).toBeVisible();
    await control(page).click();
    await expect(box(page)).toBeVisible();

    await expect(page.locator('#btn-apply-render')).toBeEnabled();
    await page.locator('#btn-apply-render').click();
    await expect(page.locator('#apply-badge')).toHaveText(UI.apply.saveAndRenderDone, {
      timeout: 10000,
    });
    expect(seen.runs).toBe(2);

    await expect(control(page)).toBeHidden();
    await expect(box(page)).toBeHidden();
    expect(await boxText(page)).toBe('');
  });
});

// A unit the editor opens next. Many specs serve it; this one only reads it, and its apply-status is mocked.
const OTHER_MODULE = 'm68663';
const OTHER_URL = `/api/segment-editor/${BOOK}/${CHAPTER}/${OTHER_MODULE}`;
const RUNNING_JOB = {
  id: JOB_ID,
  type: 'pipeline',
  status: 'running',
  phase: 'inject',
  output: ['=== Phase 1: Inject ==='],
  error: null,
};
// The poll's interval is 1.5 s (segment-editor.js); this is long enough for two of its ticks.
const TWO_POLL_TICKS_MS = 4000;

/**
 * The first unit can be published; the other has nothing to apply, so its buttons stay disabled. The job poll answers
 * RUNNING until `ctl.switched` is set, then FAILED. Setting `ctl.hold` to a function hands it the next poll's route
 * unanswered, to be answered later.
 */
async function mockTwoUnits(page) {
  const ctl = { runs: 0, polls: 0, pollsAfterSwitch: 0, switched: false, hold: null };
  const status = (unapplied) => ({
    held: null,
    unapplied_count: unapplied,
    unapplied_acceptances: 0,
    total_approved: unapplied,
    can_rebuild: false,
    applied_acceptances: 0,
  });
  await page.route(`**${MODULE_URL}/apply-status`, (route) => route.fulfill({ json: status(1) }));
  await page.route(`**${OTHER_URL}/apply-status`, (route) => route.fulfill({ json: status(0) }));
  await page.route(`**${MODULE_URL}/apply-and-render`, (route) => {
    ctl.runs += 1;
    return route.fulfill({
      json: { success: true, applied: { appliedCount: 1, acceptedCount: 0 }, jobId: JOB_ID },
    });
  });
  await page.route(`**/api/pipeline/jobs/${JOB_ID}`, (route) => {
    ctl.polls += 1;
    if (ctl.switched) ctl.pollsAfterSwitch += 1;
    if (ctl.hold) {
      const take = ctl.hold;
      ctl.hold = null;
      take(route);
      return;
    }
    return route.fulfill({ json: { job: ctl.switched ? FAILED_JOB : RUNNING_JOB } });
  });
  return ctl;
}

/** Start a run and wait until the poll has painted a running phase: the poll is live. */
async function startRun(page, ctl) {
  await page.locator('#btn-apply-render').click();
  await expect(page.locator('#apply-badge')).toHaveText(UI.apply.renderPhase('inject'), {
    timeout: 10000,
  });
  expect(ctl.runs).toBe(1);
  expect(ctl.polls).toBeGreaterThan(0);
}

/** Back to the module list, then open the other unit, as an editor does, and wait until its apply panel has loaded. */
async function switchToOtherUnit(page) {
  await page.locator('#btn-back').click();
  const card = page.locator(`.module-card[title^="${OTHER_MODULE} "]`);
  await expect(card).toBeVisible({ timeout: 10000 });
  const background = Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`${OTHER_URL}/terms`)),
    page.waitForResponse((r) => r.url().endsWith(`${OTHER_URL}/repetitions`)),
  ]);
  await card.click();
  await expect(page.locator('#editor-container')).toBeVisible({ timeout: 15000 });
  await background;
  await expect(page.locator('#apply-status')).toHaveText(UI.apply.noApproved);
}

/** The other unit's apply panel shows nothing of the first unit's run. */
async function expectNothingOfTheRun(page) {
  await expect(control(page)).toBeHidden();
  await expect(box(page)).toBeHidden();
  await expect(page.locator('#btn-apply-render')).toBeDisabled();
  await expect(page.locator('#btn-apply')).toBeDisabled();
  await expect(page.locator('#apply-badge')).not.toHaveText(UI.apply.phaseFailed('inject'));
}

test.describe('the publish poll stops when its unit is left (§C153)', () => {
  test('a run that fails after the editor opens another unit paints nothing there, and its poll stops', async ({
    page,
  }) => {
    await loginAs(page, 'admin');
    const ctl = await mockTwoUnits(page);
    await openModule(page);
    await startRun(page, ctl);

    await switchToOtherUnit(page);
    ctl.switched = true; // from here the job answers FAILED
    await page.waitForTimeout(TWO_POLL_TICKS_MS);

    expect(ctl.pollsAfterSwitch).toBe(0);
    await expectNothingOfTheRun(page);
  });

  test('a poll answer in flight when the unit is left paints nothing when it lands', async ({
    page,
  }) => {
    await loginAs(page, 'admin');
    const ctl = await mockTwoUnits(page);
    await openModule(page);
    await startRun(page, ctl);

    // Hold the next poll's answer across the switch. Every other poll still answers RUNNING.
    const held = await new Promise((resolve) => {
      ctl.hold = resolve;
    });
    await switchToOtherUnit(page);
    const landed = page.waitForResponse((r) => r.request() === held.request());
    await held.fulfill({ json: { job: FAILED_JOB } });
    await landed;
    await page.waitForTimeout(1000);

    await expectNothingOfTheRun(page);
  });
});

const PIPELINE_JOB_ID = 'e2e-c153-pipeline-panel';

/**
 * The pipeline panel's "Innsetja" on the first unit. Its job poll answers RUNNING; setting `pipe.hold` to a function
 * hands it the next poll's route unanswered, to be answered later. Polls after `pipe.switched` is set are counted.
 */
async function mockPipelineRun(page) {
  const pipe = { runs: 0, polls: 0, pollsAfterSwitch: 0, switched: false, hold: null };
  await page.route('**/api/pipeline/inject', (route) => {
    pipe.runs += 1;
    return route.fulfill({ json: { success: true, jobId: PIPELINE_JOB_ID } });
  });
  await page.route(`**/api/pipeline/jobs/${PIPELINE_JOB_ID}`, (route) => {
    pipe.polls += 1;
    if (pipe.switched) pipe.pollsAfterSwitch += 1;
    if (pipe.hold) {
      const take = pipe.hold;
      pipe.hold = null;
      take(route);
      return;
    }
    return route.fulfill({ json: { job: { ...RUNNING_JOB, id: PIPELINE_JOB_ID } } });
  });
  return pipe;
}

const PIPELINE_BUTTONS = ['#btn-inject', '#btn-render', '#btn-pipeline'];

test.describe('the pipeline panel is idle on the next unit (§C153)', () => {
  test('a pipeline answer in flight when the unit is left paints nothing there, and the panel starts idle', async ({
    page,
  }) => {
    await loginAs(page, 'admin');
    await mockTwoUnits(page); // both units' apply-status
    const pipe = await mockPipelineRun(page);
    await openModule(page);

    // The panel at page load, the state the next unit should find it in.
    await expect(page.locator('#pipeline-badge')).toBeHidden();
    await expect(page.locator('#pipeline-output')).toBeHidden();
    for (const id of PIPELINE_BUTTONS) await expect(page.locator(id)).toBeEnabled();

    await page.locator('#btn-inject').click();
    await expect(page.locator('#pipeline-badge')).toHaveText(UI.pipeline.runningPhase('inject'), {
      timeout: 10000,
    });
    expect(pipe.runs).toBe(1);
    for (const id of PIPELINE_BUTTONS) await expect(page.locator(id)).toBeDisabled();

    // Hold the next poll's answer across the switch, then answer FAILED.
    const held = await new Promise((resolve) => {
      pipe.hold = resolve;
    });
    await switchToOtherUnit(page);
    pipe.switched = true;
    const landed = page.waitForResponse((r) => r.request() === held.request());
    await held.fulfill({ json: { job: { ...FAILED_JOB, id: PIPELINE_JOB_ID } } });
    await landed;
    // Two ticks, so a poll left running would be counted: a stopped timer's ticks paint nothing, so only the count
    // sees one that was never cleared.
    await page.waitForTimeout(TWO_POLL_TICKS_MS);

    expect(pipe.pollsAfterSwitch).toBe(0); // leaving stopped the poll (leaveModule already did)
    await expect(page.locator('#pipeline-badge')).toBeHidden();
    await expect(page.locator('#pipeline-output')).toBeHidden();
    expect(await page.locator('#pipeline-output').evaluate((el) => el.textContent)).toBe('');
    for (const id of PIPELINE_BUTTONS) await expect(page.locator(id)).toBeEnabled();
  });
});

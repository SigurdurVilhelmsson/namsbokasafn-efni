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

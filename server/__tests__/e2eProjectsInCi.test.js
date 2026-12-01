// server/__tests__/e2eProjectsInCi.test.js
//
// Every Playwright project runs in exactly one step of CI's e2e job, and the B1 calibration runs in a step of its own
// whatever the step before it found (register §C272). The calibration depends on `chromium` in the config only to run
// after it on a quieter machine; as a dependent project, a `chromium` failure skipped it and its verdict.
//
// This pins the workflow's TEXT: that the calibration's step passes --no-deps and that its condition admits a failed
// e2e step. It cannot run GitHub's `if:` semantics; what the condition means there is GitHub's documentation's to say.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const SERVER_DIR = path.join(__dirname, '..');
const WORKFLOW = path.join(SERVER_DIR, '..', '.github', 'workflows', 'test.yml');
const SCRIPTS = JSON.parse(fs.readFileSync(path.join(SERVER_DIR, 'package.json'), 'utf8')).scripts;

/** The config's projects, read in a child process so @playwright/test never loads into vitest. */
function configProjects() {
  const out = execFileSync(
    process.execPath,
    [
      '-e',
      "process.stdout.write(JSON.stringify(require('./e2e/playwright.config.js').projects.map((p) => p.name)))",
    ],
    { cwd: SERVER_DIR, encoding: 'utf8' }
  );
  return JSON.parse(out);
}

/** The steps of one job, from the workflow's text: {name, id, if, run} each, one-line values. */
function jobSteps(text, job) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l === `  ${job}:`);
  expect(start, `harness: the workflow has a ${job} job`).toBeGreaterThan(-1);
  let end = lines.findIndex((l, i) => i > start && /^ {2}\S/.test(l));
  if (end === -1) end = lines.length;
  const steps = [];
  for (const line of lines.slice(start + 1, end)) {
    const head = /^ {6}- name: (.*)$/.exec(line);
    if (head) {
      steps.push({ name: head[1].trim() });
      continue;
    }
    const field = /^ {8}(id|if|run): (.*)$/.exec(line);
    if (field && steps.length) steps[steps.length - 1][field[1]] = field[2].trim();
  }
  return steps;
}

/**
 * What a step's `run` hands Playwright: its npm script's own arguments plus those after `--`. A run that names no
 * project runs every project. Null for a step that runs no Playwright script.
 * @returns {{projects: string[]|'all', noDeps: boolean, output: string|null}|null}
 */
function playwrightRun(run) {
  const m = run && /npm run (\S+)(?: -- (.*))?$/.exec(run);
  if (!m || !SCRIPTS[m[1]] || !/playwright test/.test(SCRIPTS[m[1]])) return null;
  const args = `${SCRIPTS[m[1]]} ${m[2] || ''}`.split(/\s+/).filter(Boolean);
  const projects = [];
  args.forEach((a, i) => {
    if (a === '--project') projects.push(args[i + 1]);
  });
  const outputArg = args.find((a) => a.startsWith('--output='));
  return {
    projects: projects.length ? projects : 'all',
    noDeps: args.includes('--no-deps'),
    output: outputArg ? outputArg.slice('--output='.length) : null,
  };
}

describe("CI's e2e job runs every Playwright project once", () => {
  const projects = configProjects();
  const steps = jobSteps(fs.readFileSync(WORKFLOW, 'utf8'), 'e2e');
  const runs = steps
    .map((s) => ({ step: s, pw: playwrightRun(s.run) }))
    .filter((x) => x.pw !== null);

  it('harness: the config and the job were read', () => {
    expect(projects).toContain('chromium');
    expect(projects).toContain('b1-calibration');
    expect(steps.length, 'harness: the e2e job has its steps').toBeGreaterThan(3);
    expect(runs.length, 'harness: at least one step runs Playwright').toBeGreaterThan(0);
  });

  it('every_project_runs_in_exactly_one_step', () => {
    const ran = runs.flatMap((x) => (x.pw.projects === 'all' ? projects : x.pw.projects));
    expect([...ran].sort()).toEqual([...projects].sort());
  });

  it('the_calibration_runs_in_its_own_step_whatever_the_step_before_it_found', () => {
    const cal = runs.filter(
      (x) => x.pw.projects === 'all' || x.pw.projects.includes('b1-calibration')
    );
    expect(cal.length, 'one step runs the calibration').toBe(1);
    const [{ step, pw }] = cal;
    expect(pw.projects, 'that step runs the calibration alone').toEqual(['b1-calibration']);
    expect(pw.noDeps, 'with --no-deps, so it does not wait on chromium').toBe(true);
    // A run empties its output directory first (measured), so the calibration writes beneath the default one: after
    // a failure above, that step's artifacts are still there for the upload step.
    expect(pw.output, 'its own output directory inside test-results/').toMatch(
      /^test-results\/[^/]+/
    );
    // A step without `if:` runs only when every step before it passed; this one must also run after a failure.
    expect(step.if, 'its condition admits a failed e2e step').toMatch(/failure/);
    expect(step.if, 'and not a cancelled run').toMatch(/!cancelled\(\)/);
  });
});

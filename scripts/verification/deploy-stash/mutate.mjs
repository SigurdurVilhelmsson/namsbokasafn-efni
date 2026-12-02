// Prove check.mjs can fail: apply each mutant to a TEMP COPY of scripts/deploy.sh (never the real file),
// run `check.mjs --deploy <copy>`, and expect it to fail with the named scenario among the changed rows.
// BREAK mutants remove something steps 2-4 rely on; FIX mutants close a finding, so a real fix is seen
// (the pinned row changes and the pin must be updated on purpose).
//
// The cron's half of §C254 D1 (git-backup.sh taking the writers' lock before it touches the tree) is not
// mutated here: check.mjs runs the real cron only after each deploy, and its injected cron takes the lock the
// way git-backup.sh does. scripts/__tests__/git-backup.test.mjs pins the real cron's lock, red first.
//
// Usage: node scripts/verification/deploy-stash/mutate.mjs   (about eight minutes: one full check per mutant)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const DEPLOY = path.join(repo, 'scripts/deploy.sh');
const before = fs.readFileSync(DEPLOY);
const src = before.toString('utf8');

// Step 4's pop, anchored on the POPPED line so it cannot match the EXIT trap's own call to pop_back.
const STEP4_POP =
  '  POPPED=1 # from here on the EXIT trap must not pop again, whatever this pop does\n  if pop_back; then';
const MUTANTS = [
  {
    label: 'BREAK step 4 never pops the stash',
    from: STEP4_POP,
    to: STEP4_POP.replace('if pop_back; then', 'if true; then'),
    expect: 'clean|write:none|untracked:no|lock:none',
  },
  {
    label: 'BREAK step 2 never stashes (the rebase meets a dirty tree)',
    from: '  git stash push -m "$STASH_MSG"',
    to: '  :',
    expect: 'clean|write:none|untracked:no|lock:none',
  },
  {
    label: 'BREAK the ours merge driver is not registered',
    from: 'git config merge.ours.driver true\n',
    to: '',
    expect: 'manifest|write:none|untracked:no|lock:none',
  },
  {
    // The control for check.mjs's lost-change count: a mutant that really loses changes must
    // make that count non-zero, or the "0" it prints on the real script proves nothing.
    label: 'BREAK step 4 drops the stash instead of popping it',
    from: STEP4_POP,
    to: STEP4_POP.replace('if pop_back; then', 'if git stash drop; then'),
    expect: 'clean|write:none|untracked:no|lock:none',
    expectLost: true,
  },
  {
    // §C254 D4-A: without the early fetch, an unreachable origin fails after the stash again.
    label: 'BREAK the early fetch is removed',
    from: 'echo "Fetching from origin..."\ngit fetch origin main 9>&-\n',
    to: '',
    expect: 'unreachable|write:none|untracked:no|lock:B1',
  },
  {
    // §C254 D4-B: without the EXIT trap, a failed rebase leaves the changes in the stash.
    label: 'BREAK the EXIT trap is not installed',
    from: 'trap restore_after_failure EXIT\n',
    to: '',
    expect: 'adds-path|write:none|untracked:yes|lock:none',
  },
  {
    // #793 review: without the guard, a deploy started mid-rebase lets the trap abort that rebase and pop
    // the stash onto the wrong base.
    label: 'BREAK the guard against a rebase already in progress does not stop the deploy',
    from: 'first, then deploy again."\n  echo "  Nothing was changed."\n  exit 1\nfi\n',
    to: 'first, then deploy again."\n  echo "  Nothing was changed."\n  :\nfi\n',
    expect: 'mid-rebase|write:none|untracked:no|lock:none',
  },
  {
    // §C254 D5: without the abort, a rebase stopped on a conflict is left half-way.
    label: 'BREAK the trap does not abort a stopped rebase',
    from: '    git rebase --abort || echo',
    to: '    : || echo',
    expect: 'diverged|write:none|untracked:no|lock:none',
  },
  {
    // §C254 D1: with the service running, its write between the stash and the rebase refuses the rebase.
    label: 'BREAK the service is not stopped before the stash',
    from: 'stop_service\nSERVICE_STOPPED=1\n',
    to: 'SERVICE_STOPPED=1\n',
    expect: 'clean|write:B1|untracked:no|lock:none',
  },
  {
    // §C254 D1: without the writers' lock, a backup tick's index lock meets the rebase.
    label: "BREAK the deploy takes no writers' lock",
    from: 'exec 9>"$WRITERS_LOCK"\nif ! flock -n 9; then',
    to: 'exec 9>"$WRITERS_LOCK"\nif false; then',
    expect: 'clean|write:none|untracked:no|lock:B1',
  },
  {
    // §C254 D2: a git process that takes no lock is ridden out only by the retry (step 4 and the trap).
    label: 'BREAK putting the stash back is not retried',
    from: '  for try in 1 2 3; do\n',
    to: '  for try in 1; do\n',
    expect: 'clean|write:none|untracked:no|lock:B2-foreign',
  },
  {
    // §C254 D2: the old step 4, which warned and carried on to the install and the restart.
    label: 'BREAK a failed pop carries on (step 4 only warns)',
    from: '    LEFT_IN_STASH=1\n    echo "ERROR: re-applying the local changes failed (step 4).',
    to: '    echo "WARNING: Merge conflict"\n    : "ERROR: re-applying the local changes failed (step 4).',
    expect: 'same-file|write:none|untracked:no|lock:none',
  },
  {
    // §C254 D1 + D2: the service must stay stopped while this deploy's stash is not back in the tree.
    label: 'BREAK the trap starts the service with the stash still out',
    from: '  if [ "$LEFT_IN_STASH" -eq 1 ]; then\n    print_stash_left\n',
    to: '  if [ "$LEFT_IN_STASH" -eq 1 ]; then\n    print_stash_left\n    start_service\n',
    expect: 'same-file|write:none|untracked:no|lock:none',
  },
  {
    // §C254 D1: a deploy that fails with everything back in the tree starts the service again.
    label: 'BREAK the trap does not start the service after a failure',
    from: '    if ! start_service; then',
    to: '    if ! true; then',
    expect: 'diverged|write:none|untracked:no|lock:none',
  },
  {
    // §C254 D2: the next deploy refuses a tree an earlier pop left conflicted, rather than stopping at the
    // stash and letting the trap start the service on the conflict.
    label: 'BREAK the next deploy does not refuse an unresolved conflict',
    from: 'earlier deploy\'s stash pop)."\n  echo "  Resolve them (git status), drop that deploy\'s stash entry, start ritstjorn, then deploy again."\n  echo "  Nothing was changed."\n  exit 1\n',
    to: 'earlier deploy\'s stash pop)."\n  echo "  Resolve them (git status), drop that deploy\'s stash entry, start ritstjorn, then deploy again."\n  echo "  Nothing was changed."\n  :\n',
    expect: 'same-file|write:none|untracked:no|lock:none',
  },
  {
    // §C254 D2: a stopped deploy must say where the stash is and how to put it back (the row's restoreHint).
    label: 'BREAK the trap does not print where the stash is',
    from: 'print_stash_left() {\n  local ref\n',
    to: 'print_stash_left() {\n  return 0\n  local ref\n',
    expect: 'same-file|write:none|untracked:no|lock:none',
  },
];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-stash-mutants-'));
let fail = 0;
try {
  for (const m of MUTANTS) {
    const n = src.split(m.from).length - 1;
    if (n !== 1) {
      console.log(`ANCHOR: ${m.label}: found ${n} times in scripts/deploy.sh — update mutate.mjs`);
      fail = 1;
      continue;
    }
    const copy = path.join(tmp, 'deploy.sh');
    fs.writeFileSync(copy, src.replace(m.from, m.to));
    const r = spawnSync(process.execPath, [path.join(here, 'check.mjs'), '--deploy', copy], {
      encoding: 'utf8',
      timeout: 300000,
    });
    const out = `${r.stdout}${r.stderr}`;
    const lost = Number((out.match(/gone from every place looked at: (\d+)/) ?? [])[1] ?? NaN);
    const lostOk = m.expectLost ? lost > 0 : true;
    if (r.status === 1 && out.includes(`CHANGED ${m.expect}\n`) && lostOk) {
      console.log(`seen  ${m.label}${m.expectLost ? ` (lost-change count ${lost})` : ''}`);
    } else {
      console.log(`MISSED ${m.label}: exit ${r.status}, expected a CHANGED row for ${m.expect}`);
      console.log(
        out
          .split('\n')
          .filter((l) => /CHANGED|Error|FAIL/.test(l))
          .slice(0, 6)
          .map((l) => `    ${l}`)
          .join('\n')
      );
      fail = 1;
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
const untouched = fs.readFileSync(DEPLOY).equals(before);
console.log(`scripts/deploy.sh untouched: ${untouched ? 'yes' : 'NO'}`);
process.exitCode = fail || !untouched ? 1 : 0;

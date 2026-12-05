// Prove replay.mjs can fail: apply each mutant to the REAL code, run the replay, and expect the named
// line. Each mutant removes a guard and must print "GUARD BROKEN: <guard>". A mutant is one or more
// exact edits (`edits: [[from, to], ...]`, each `from` found exactly once), so two guards that back
// each other up can be removed together. Since §C253's F1-F4 fixes (2026-12-02) there are no FIX
// mutants: F2 and F3 are closed, and F1's and F4's residuals have no fix to show.
//
// Restore discipline (CLAUDE.md, mutation-test restore): golden copies are taken BEFORE the first
// mutation, in memory and ON DISK (a fresh mt-lock-mutate-golden-* directory under the OS temp dir, its
// path printed first), every round restores from them and compares byte for byte, and the end compares
// once more. Never git checkout / git stash. If this process dies mid-round, copy the four files back
// from the printed golden directory (each is stored under its repo-relative path) and compare.
//
// Usage: node server/verification/mt-lock/mutate.mjs   (nothing else may edit these files meanwhile)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const LOCK = path.join(repo, 'tools/lib/mt-lock.cjs');
const AT = path.join(repo, 'tools/api-translate.js');
const SWEEP = path.join(repo, 'server/e2e/helpers/mt-lock-sweep.js');
const PF = path.join(repo, 'tools/promote-fable-layer.js');
const golden = new Map([LOCK, AT, SWEEP, PF].map((f) => [f, fs.readFileSync(f)]));
const goldenDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-lock-mutate-golden-'));
for (const [f, bytes] of golden) {
  const dest = path.join(goldenDir, path.relative(repo, f));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, bytes);
}
console.log(`golden copies: ${goldenDir}`);

const MUTANTS = [
  {
    // [USER], 2026-12-05: the §C292 replace is refused while the unit is locked for editing
    label: 'BREAK promote replaces a composed unit while it is locked for editing',
    file: PF,
    edits: [["    return lockStates.get(f.mtOutput) === 'foreign';", '    return false;']],
    expect: 'GUARD BROKEN: pf fix: an editing marker refuses the §C292 replace',
  },
  {
    // the other direction: a freeze marker must not refuse the replace (a re-cut [USER] authorises)
    label: 'BREAK promote refuses the replace under a freeze marker too',
    file: PF,
    edits: [
      [
        "    return lockStates.get(f.mtOutput) === 'foreign';",
        "    return lockStates.get(f.mtOutput) !== 'absent';",
      ],
    ],
    expect: 'BY-DESIGN BEHAVIOUR CHANGED: pf re-cut',
  },
  {
    label: "BREAK writeFreezeLock's exclusive create ('wx' -> 'w')",
    file: LOCK,
    edits: [
      [
        "fs.writeFileSync(lock, FREEZE_LOCK_BODY, { encoding: 'utf8', flag: 'wx' });",
        "fs.writeFileSync(lock, FREEZE_LOCK_BODY, { encoding: 'utf8', flag: 'w' });",
      ],
    ],
    expect: "GUARD BROKEN: writeFreezeLock's exclusive create",
  },
  {
    // The existsSync no-op and (since §C253 F2) the exclusive create back each other up: removing
    // either alone leaves the marker safe, so the mutant removes both.
    label: 'BREAK writeMtLock loses its existsSync no-op AND its exclusive create',
    file: LOCK,
    edits: [
      ['  if (fs.existsSync(lock)) return;\n', ''],
      [
        "fs.writeFileSync(lock, body + '\\n', { encoding: 'utf8', flag: 'wx' });",
        "fs.writeFileSync(lock, body + '\\n', { encoding: 'utf8', flag: 'w' });",
      ],
    ],
    expect: 'GUARD BROKEN: writeMtLock leaves an existing freeze marker alone',
  },
  {
    label: "BREAK writeMtLock creates with 'w' (§C253 F2 undone)",
    file: LOCK,
    edits: [
      [
        "fs.writeFileSync(lock, body + '\\n', { encoding: 'utf8', flag: 'wx' });",
        "fs.writeFileSync(lock, body + '\\n', { encoding: 'utf8', flag: 'w' });",
      ],
    ],
    expect: 'GUARD BROKEN: F2 fix',
  },
  {
    label: 'BREAK writeMtLock rethrows EEXIST',
    file: LOCK,
    edits: [["    if (e.code !== 'EEXIST') throw e;\n  }\n}", '    throw e;\n  }\n}']],
    expect: 'GUARD BROKEN: writeMtLock returns quietly',
  },
  {
    label: 'BREAK isMtLocked reads an unreadable marker as unlocked',
    file: LOCK,
    edits: [['    return true; // indeterminate', '    return false; // indeterminate']],
    expect: 'GUARD BROKEN: isMtLocked',
  },
  {
    label: 'BREAK mtRunDecision loses its lock rule',
    file: AT,
    edits: [
      ["  if (locked) return 'locked-skip'; // absolute: editing has begun, never clobber\n", ''],
    ],
    expect: 'GUARD BROKEN: mtRunDecision',
  },
  {
    label: 'BREAK translateModule drops its re-read (§C253 F1 undone)',
    file: AT,
    edits: [
      [
        '  if (isMtLocked(outputPath)) throw lockedDuringRunError(outputPath, moduleId); // §C253 F1\n',
        '',
      ],
    ],
    expect: 'GUARD BROKEN: F1 fix',
  },
  {
    label: 'BREAK the origin check drops its fetch (§C253 F4 undone: reads a stale origin/main)',
    file: AT,
    edits: [
      [
        "  git(['fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/main:${ORIGIN_MAIN}`]);\n",
        '',
      ],
    ],
    expect: 'GUARD BROKEN: F4 fix',
  },
  {
    // ls-tree resolves pathspecs and prints names relative to its cwd (the book directory) unless
    // told otherwise; without --full-tree every lookup misses and the check reports nothing.
    label: 'BREAK the origin check lists origin/main relative to the book directory',
    file: AT,
    edits: [
      ["    '--full-tree', // pathspecs and names from the top, not relative to booksDir\n", ''],
    ],
    expect: 'GUARD BROKEN: F4 fix',
  },
  {
    label: 'BREAK the sweep ignores its snapshot',
    file: SWEEP,
    edits: [
      ['const ourLitter = known !== null && !known.has(rel);', 'const ourLitter = known !== null;'],
    ],
    expect: 'GUARD BROKEN: F3 control: an editing marker present at the snapshot is kept',
  },
  {
    label: 'BREAK the sweep deletes freeze markers (§C253 F3 undone)',
    file: SWEEP,
    edits: [["    return fs.readFileSync(abs, 'utf8') === FREEZE_LOCK_BODY;", '    return false;']],
    expect: 'GUARD BROKEN: F3 fix',
  },
  {
    label: 'BREAK the sweep keeps every marker',
    file: SWEEP,
    edits: [["    return fs.readFileSync(abs, 'utf8') === FREEZE_LOCK_BODY;", '    return true;']],
    expect: 'GUARD BROKEN: F3 control: an editing marker written during the run is still removed',
  },
];

const count = (s, sub) => s.split(sub).length - 1;
const restoreAll = () => {
  for (const [f, bytes] of golden) fs.writeFileSync(f, bytes);
};
const allRestored = () => [...golden].every(([f, bytes]) => fs.readFileSync(f).equals(bytes));

let fail = 0;
try {
  for (const m of MUTANTS) {
    let src = golden.get(m.file).toString('utf8');
    const bad = m.edits.find(([from]) => count(src, from) !== 1);
    if (bad) {
      console.log(
        `ANCHOR: ${m.label}: found ${count(src, bad[0])} times in ${path.relative(repo, m.file)} — update mutate.mjs`
      );
      fail = 1;
      continue;
    }
    for (const [from, to] of m.edits) src = src.replace(from, to);
    fs.writeFileSync(m.file, src);
    const r = spawnSync(process.execPath, [path.join(here, 'replay.mjs')], {
      encoding: 'utf8',
      timeout: 120000,
    });
    restoreAll();
    if (!allRestored()) {
      console.log(`RESTORE FAILED after: ${m.label} — stop and compare the files with git diff`);
      fail = 1;
      break;
    }
    const out = `${r.stdout}${r.stderr}`;
    if (r.status !== 0 && out.includes(m.expect)) console.log(`seen  ${m.label}`);
    else {
      console.log(`MISSED ${m.label}: exit ${r.status}, expected a line with "${m.expect}"`);
      console.log(
        out
          .split('\n')
          .filter((l) => /BROKEN|NO LONGER|Error/.test(l))
          .map((l) => `    ${l}`)
          .join('\n')
      );
      fail = 1;
    }
  }
} finally {
  restoreAll();
}
const ok = allRestored();
console.log(`targets restored byte for byte: ${ok ? 'yes' : 'NO'}`);
if (ok) fs.rmSync(goldenDir, { recursive: true, force: true });
else console.log(`golden copies kept for a hand restore: ${goldenDir}`);
process.exitCode = fail || !ok ? 1 : 0;

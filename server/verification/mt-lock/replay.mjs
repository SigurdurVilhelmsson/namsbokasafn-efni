// Replay MtLock.tla's findings, and the guards the model credits to the code, on the REAL functions.
//
// Every replay runs in a fresh temp tree (os.tmpdir()), never under the repository's books/: a
// study-freeze marker there must never be read, written or deleted (CLAUDE.md). The other process
// of each race is simulated by a one-shot hook on `fs.existsSync` for the marker path, which is
// exactly the gap the model names: the hook runs the other writer's REAL function, then lets the
// call under test continue. Nothing here spawns api-translate's CLI or creates a real MT client.
// F4's replay runs real git, in temp repositories only (a bare origin and two clones).
//
// Exit 0 only when every pinned finding still reproduces AND every guard holds. A finding that no
// longer reproduces is an error on purpose: a fix must remove the finding here and in check.sh.
//
// Usage: node server/verification/mt-lock/replay.mjs   (from any directory)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const require = createRequire(import.meta.url);
const lock = require(path.join(repo, 'tools/lib/mt-lock.cjs'));
const sweep = require(path.join(repo, 'server/e2e/helpers/mt-lock-sweep.js'));
const { mtRunDecision, translateModule, originMarkersMissingHere } = await import(
  path.join(repo, 'tools/api-translate.js')
);

const STUDY_BOOK = 'efnafraedi-2e'; // the e2e suite's real book, and the study book (STUDY_BOOKS)
const results = [];
const roots = [];
const record = (kind, name, ok, detail) => results.push({ kind, name, ok, detail });

/** A temp unit: <root>/<book>/02-mt-output/ch01/m1-segments.is.md (with an EN input beside it). */
function unit() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-lock-replay-'));
  roots.push(root);
  const dir = path.join(root, STUDY_BOOK, '02-mt-output', 'ch01');
  fs.mkdirSync(dir, { recursive: true });
  const mtOutput = path.join(dir, 'm1-segments.is.md');
  const enInput = path.join(root, 'm1-segments.en.md');
  fs.writeFileSync(enInput, '<!-- SEG:m1:para:p1 -->\nThe atom is small.\n');
  fs.writeFileSync(mtOutput, '<!-- SEG:m1:para:p1 -->\nGamla þýðingin.\n');
  return { root, mtOutput, enInput, lockPath: lock.mtLockPathFor(mtOutput) };
}

/** Run `fn` with a one-shot hook: the first existsSync(target) runs `other()` after reading. */
async function withGap(target, other, fn) {
  const orig = fs.existsSync;
  let fired = false;
  fs.existsSync = (p) => {
    if (!fired && p === target) {
      fired = true;
      const seen = orig(p);
      other();
      return seen;
    }
    return orig(p);
  };
  try {
    return await fn();
  } finally {
    fs.existsSync = orig;
  }
}

const echo = (onCall) => ({
  translateAuto: async (text) => {
    onCall();
    return { text, usage: { units: text.length, cost: 0 } };
  },
});

// F1 (§C253, narrowed 2026-12-02): api-translate checks the lock when it plans, and since the fix
// re-reads it just before its write. A marker written during the paid call now stops the write; one
// written between the re-read and the write (two system calls) still does not.
{
  const u = unit();
  const locked = lock.isMtLocked(u.mtOutput);
  const action = mtRunDecision({ exists: true, force: true, locked });
  const before = fs.readFileSync(u.mtOutput, 'utf8');
  let wrote = false;
  const client = echo(() => {
    if (!wrote) {
      wrote = true; // an editor's first save lands during the paid call
      lock.writeMtLock(u.mtOutput, { reason: 'editing-started', firstEditId: 1 });
    }
  });
  let code = null;
  try {
    await translateModule(client, u.enInput, u.mtOutput, null, false);
  } catch (e) {
    code = e.code;
  }
  const changed = fs.readFileSync(u.mtOutput, 'utf8') !== before;
  record(
    'guard',
    'F1 fix: a marker written during the paid call stops the write',
    action === 'write' &&
      lock.isMtLocked(u.mtOutput) &&
      !changed &&
      code === 'MT_LOCKED_DURING_RUN',
    `planned '${action}', marker now ${lock.isMtLocked(u.mtOutput) ? 'present' : 'absent'}, MT ${changed ? 'changed' : 'unchanged'}, threw ${code ?? 'nothing'}`
  );

  // The residual: the marker lands inside the re-read itself, after its existsSync looked. The hook
  // fires on the first existsSync of the marker path inside translateModule, which is the re-read.
  const r = unit();
  const rBefore = fs.readFileSync(r.mtOutput, 'utf8');
  await withGap(
    r.lockPath,
    () => lock.writeMtLock(r.mtOutput, { reason: 'editing-started', firstEditId: 1 }),
    async () => {
      try {
        await translateModule(
          echo(() => {}),
          r.enInput,
          r.mtOutput,
          null,
          false
        );
      } catch {
        // a closed residual would refuse here; the bytes below decide
      }
    }
  );
  const rChanged = fs.readFileSync(r.mtOutput, 'utf8') !== rBefore;
  record(
    'finding',
    'F1 residual: a marker written between the re-read and the write is followed by an overwrite',
    lock.isMtLocked(r.mtOutput) && rChanged,
    `marker ${lock.isMtLocked(r.mtOutput) ? 'present' : 'absent'}, MT ${rChanged ? 'changed' : 'unchanged'}`
  );

  // Control: the same marker present at planning time is refused (the decision, not main()'s loop).
  const c = unit();
  lock.writeMtLock(c.mtOutput, { reason: 'editing-started', firstEditId: 1 });
  const ca = mtRunDecision({ exists: true, force: true, locked: lock.isMtLocked(c.mtOutput) });
  record(
    'guard',
    'F1 control: a marker present at planning gives locked-skip',
    ca === 'locked-skip',
    `got '${ca}'`
  );
}

// F4 (§C253, narrowed 2026-12-02): before a live paid run api-translate fetches origin/main and
// refuses on a marker it holds that this tree lacks. Temp repos: a bare origin, `prod` (commits the
// marker; pushing it stands for the content backup) and `dev`, cloned before the push, so dev's
// origin/main is stale and only the fetch can see the marker. What stays unseen: a marker prod has
// not pushed yet (the backup runs every 2 hours), replayed as the residual.
{
  const gitEnv = {
    ...process.env,
    GIT_AUTHOR_NAME: 'replay',
    GIT_AUTHOR_EMAIL: 'r@example.invalid',
  };
  gitEnv.GIT_COMMITTER_NAME = gitEnv.GIT_AUTHOR_NAME;
  gitEnv.GIT_COMMITTER_EMAIL = gitEnv.GIT_AUTHOR_EMAIL;
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete gitEnv[k];
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], {
      cwd,
      env: gitEnv,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const rel = `books/${STUDY_BOOK}/02-mt-output/ch01/m1-segments`;
  /** origin, prod, dev; prod then commits the marker and, if `push`, pushes it. */
  const trees = (markerBody, push) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-lock-replay-f4-'));
    roots.push(root);
    const origin = path.join(root, 'origin.git');
    const [prod, dev] = [path.join(root, 'prod'), path.join(root, 'dev')];
    git(root, 'init', '-q', '--bare', '--initial-branch=main', origin);
    git(root, 'clone', '-q', origin, prod);
    fs.mkdirSync(path.dirname(path.join(prod, rel)), { recursive: true });
    fs.writeFileSync(path.join(prod, `${rel}.is.md`), '<!-- SEG:m1:para:p1 -->\nGamla þýðingin.\n');
    git(prod, 'add', '-A');
    git(prod, 'commit', '-q', '-m', 'base');
    git(prod, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
    git(root, 'clone', '-q', origin, dev);
    fs.writeFileSync(path.join(prod, `${rel}.locked`), markerBody);
    git(prod, 'add', '-A');
    git(prod, 'commit', '-q', '-m', 'content backup: marker');
    if (push) git(prod, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
    return { prod, dev };
  };
  const check = (t) =>
    originMarkersMissingHere({
      booksDir: path.join(t.dev, 'books', STUDY_BOOK),
      outputPaths: [path.join(t.dev, `${rel}.is.md`)],
    });

  const pushed = trees(lock.FREEZE_LOCK_BODY, true);
  const seen = check(pushed);
  record(
    'guard',
    'F4 fix: a marker origin/main holds and this tree lacks is found (after a fetch)',
    seen.length === 1 &&
      seen[0] === `${rel}.locked` &&
      !lock.isMtLocked(path.join(pushed.dev, `${rel}.is.md`)),
    `found ${JSON.stringify(seen)}; dev's own lock read: ${lock.isMtLocked(path.join(pushed.dev, `${rel}.is.md`))}`
  );

  const unpushed = trees(
    JSON.stringify({ reason: 'editing-started', firstEditId: 1 }) + '\n',
    false
  );
  const unseen = check(unpushed);
  record(
    'finding',
    'F4 residual: a marker on prod that the content backup has not pushed is not seen',
    unseen.length === 0 && lock.isMtLocked(path.join(unpushed.prod, `${rel}.is.md`)),
    `found ${JSON.stringify(unseen)}; prod's marker ${lock.isMtLocked(path.join(unpushed.prod, `${rel}.is.md`)) ? 'present' : 'absent'}`
  );
}

// F2 (§C253, fixed 2026-12-02): writeMtLock creates its marker exclusively, so a freeze marker
// written between its existsSync and its write is kept, and writeMtLock returns quietly.
{
  const u = unit();
  let threw = null;
  await withGap(
    u.lockPath,
    () => lock.writeFreezeLock(u.mtOutput),
    () => {
      try {
        lock.writeMtLock(u.mtOutput, { reason: 'editing-started', firstEditId: 1 });
      } catch (e) {
        threw = e.code || e.message;
      }
    }
  );
  const state = lock.freezeLockState(u.mtOutput);
  record(
    'guard',
    'F2 fix: writeMtLock keeps a freeze marker written between its check and its write',
    state === 'freeze',
    `marker after both writes: ${state}`
  );
  record(
    'guard',
    'writeMtLock returns quietly when a marker appears in its gap',
    threw === null,
    `threw ${threw ?? 'nothing'}`
  );
}

// Guard: writeMtLock no-ops on a marker that exists before it looks (model: SrvSave's no-op).
{
  const u = unit();
  lock.writeFreezeLock(u.mtOutput);
  lock.writeMtLock(u.mtOutput, { reason: 'editing-started', firstEditId: 1 });
  const state = lock.freezeLockState(u.mtOutput);
  record(
    'guard',
    'writeMtLock leaves an existing freeze marker alone',
    state === 'freeze',
    `marker: ${state}`
  );
}

// Guard: writeFreezeLock's exclusive create ('wx') never replaces an editing marker written in
// its own gap; it throws FOREIGN_LOCK instead (model: FzCreate's EEXIST branch).
{
  const u = unit();
  let code = null;
  await withGap(
    u.lockPath,
    () => fs.writeFileSync(u.lockPath, JSON.stringify({ reason: 'editing-started' }) + '\n'),
    () => {
      try {
        lock.writeFreezeLock(u.mtOutput);
      } catch (e) {
        code = e.code;
      }
    }
  );
  const state = lock.freezeLockState(u.mtOutput);
  record(
    'guard',
    "writeFreezeLock's exclusive create keeps an editing marker written in its gap",
    code === 'FOREIGN_LOCK' && state === 'foreign',
    `threw ${code ?? 'nothing'}, marker: ${state}`
  );
}

// F3 (§C253, fixed 2026-12-02): the e2e sweep keeps a freeze marker written after its snapshot.
{
  const u = unit();
  const snapshot = sweep.listLockFiles(u.root);
  lock.writeFreezeLock(u.mtOutput);
  const r = sweep.sweepStrayLocks(u.root, snapshot);
  const state = lock.freezeLockState(u.mtOutput);
  record(
    'guard',
    'F3 fix: the e2e sweep keeps a freeze marker written during the run',
    r.removed.length === 0 && state === 'freeze',
    `removed ${r.removed.length}, marker: ${state}`
  );

  // Controls, with EDITING markers (a freeze marker is now kept whatever the snapshot says, so it
  // cannot show the snapshot test working): one present at the snapshot is kept, one written
  // during the run is removed.
  const c = unit();
  lock.writeMtLock(c.mtOutput, { reason: 'editing-started', firstEditId: 1 });
  const cr = sweep.sweepStrayLocks(c.root, sweep.listLockFiles(c.root));
  record(
    'guard',
    'F3 control: an editing marker present at the snapshot is kept',
    cr.kept.length === 1 && lock.isMtLocked(c.mtOutput),
    `kept ${cr.kept.length}`
  );
  const d = unit();
  const dSnap = sweep.listLockFiles(d.root);
  lock.writeMtLock(d.mtOutput, { reason: 'editing-started', firstEditId: 1 });
  const dr = sweep.sweepStrayLocks(d.root, dSnap);
  record(
    'guard',
    'F3 control: an editing marker written during the run is still removed',
    dr.removed.length === 1 && !lock.isMtLocked(d.mtOutput),
    `removed ${dr.removed.length}`
  );
}

// Guard: mtRunDecision, all 16 inputs: a lock always wins (model: AtPlan's locked-skip).
{
  const bad = [];
  for (const exists of [false, true])
    for (const force of [false, true])
      for (const locked of [false, true])
        for (const topUp of [false, true]) {
          const got = mtRunDecision({ exists, force, locked, topUp });
          if (locked && got !== 'locked-skip')
            bad.push(JSON.stringify({ exists, force, locked, topUp, got }));
        }
  record(
    'guard',
    'mtRunDecision: every locked input is locked-skip (16 inputs)',
    bad.length === 0,
    bad.join(' ') || 'all 8 locked inputs refused'
  );
}

// Guard: isMtLocked treats an unreadable marker as locked (fail-safe).
{
  const u = unit();
  fs.writeFileSync(u.lockPath, '{not json');
  record(
    'guard',
    'isMtLocked: an unreadable marker counts as locked',
    lock.isMtLocked(u.mtOutput) === true,
    ''
  );
}

// Guard: promoteFableLayer never overwrites a Fable file whose bytes differ (model: PfCheck's refusal).
// Runs on a temp copy of one chapter's inputs; nothing under books/ is written.
{
  const { promoteFableLayer, readSources } = await import(
    path.join(repo, 'tools/promote-fable-layer.js')
  );
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-lock-replay-pf-'));
  roots.push(root);
  const book = path.join(root, 'books', STUDY_BOOK);
  const realBook = path.join(repo, 'books', STUDY_BOOK);
  for (const layer of [
    '02-for-mt',
    '02-structure',
    '02-mt-output',
    '02-mt-selected',
    '02-mt-revised',
    '03-faithful-translation',
  ]) {
    const from = path.join(realBook, layer, 'ch00');
    if (fs.existsSync(from)) fs.cpSync(from, path.join(book, layer, 'ch00'), { recursive: true });
  }
  const opts = {
    chapters: ['ch00'],
    bookDir: book,
    writtenBy: { tool: 'tools/promote-fable-layer.js', commit: 'replay' },
    // CI-style depth-1 clones lack the term pass's commit: read "then" English as English now
    inputOptions: {
      gitShow: (_commit, repoRel) => fs.readFileSync(path.join(repo, repoRel), 'utf8'),
    },
    sources: readSources(),
  };
  promoteFableLayer(opts);
  const file = path.join(book, '02-mt-fable', 'ch00', 'm68662-segments.is.md');
  const altered = `${fs.readFileSync(file, 'utf8')}x`;
  fs.writeFileSync(file, altered);
  let refused = false;
  try {
    promoteFableLayer(opts);
  } catch (e) {
    refused = /different bytes/.test(e.message);
  }
  record(
    'guard',
    'promoteFableLayer refuses a Fable file with different bytes and leaves it as it was',
    refused && fs.readFileSync(file, 'utf8') === altered,
    `refused: ${refused}`
  );
}

// The §C292 replace and the MT lock ([USER], 2026-12-05; model: PfCheck, PfWrite). A segment
// re-request is made with the shared test fixture (the real runner on a mock transport: nothing paid,
// nothing sent) into a temp trial root, so promote has a composed unit to replace. Every book here is
// copied WITHOUT any .locked file and plants the marker it is about; m68662's real freeze marker is
// never copied, opened or read.
{
  const { promoteFableLayer, readSources } = await import(
    path.join(repo, 'tools/promote-fable-layer.js')
  );
  const fixture = await import(path.join(repo, 'tools/__tests__/helpers/fable-segment-fixture.js'));
  const { readPinnedInputs, unitSegments } = await import(
    path.join(repo, 'experiments/fable-editor-trial/lib.mjs')
  );
  const CH = 'ch00';
  const STEM = 'm68662';
  const P1 = 'm68662:para:pref-p-001';
  const chapterRun = readSources().chapters[CH];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-lock-replay-pf-replace-'));
  roots.push(root);
  const trialRoot = path.join(root, 'trial');
  fixture.copyChapterRun(trialRoot, chapterRun);
  const input = unitSegments(
    readPinnedInputs(CH, fixture.NO_HISTORY).inputs.find((u) => u.stem === STEM)
  ).find((x) => x.key === P1).is;
  const text = input.replace(/^\p{L}+/u, 'SEGTOKENR');
  const run = await fixture.segmentRun({
    trialRoot,
    chapter: CH,
    segments: [P1],
    edits: { [P1]: text },
    recordsDir: path.join(root, 'records'),
  });
  const base = { format: 'fable-layer-sources/1', chapters: { [CH]: chapterRun } };
  const composed = {
    ...base,
    segments: {
      [`${CH}/${STEM}`]: {
        run,
        segments: [P1],
        expect: { [P1]: text },
        reason: 'replay: a re-request of one segment',
      },
    },
  };
  const realBook = path.join(repo, 'books', STUDY_BOOK);
  let n = 0;
  /** A book holding ch00's layers, no marker, and the chapter run's Fable unit already promoted. */
  const freshBook = () => {
    const book = path.join(root, `tree-${(n += 1)}`, 'books', STUDY_BOOK);
    for (const layer of [
      '02-for-mt',
      '02-structure',
      '02-mt-output',
      '02-mt-selected',
      '02-mt-revised',
    ]) {
      const from = path.join(realBook, layer, CH);
      if (fs.existsSync(from)) {
        fs.cpSync(from, path.join(book, layer, CH), {
          recursive: true,
          filter: (src) => !src.endsWith('.locked'),
        });
      }
    }
    promote(book, base);
    return book;
  };
  const promote = (book, sources) =>
    promoteFableLayer({
      chapters: [CH],
      bookDir: book,
      trialRoot,
      sources,
      writtenBy: { tool: 'tools/promote-fable-layer.js', commit: 'replay' },
      inputOptions: fixture.NO_HISTORY,
    });
  const mtOf = (book) => path.join(book, '02-mt-output', CH, `${STEM}-segments.is.md`);
  const fableText = (book) =>
    fs.readFileSync(path.join(book, '02-mt-fable', CH, `${STEM}-segments.is.md`), 'utf8');
  const attempt = (book) => {
    try {
      return { replaced: promote(book, composed).replaced.length };
    } catch (e) {
      return { error: e.message };
    }
  };

  // control: with no marker the replace happens, so the refusal below is not a replace that never runs
  {
    const book = freshBook();
    const r = attempt(book);
    record(
      'guard',
      'pf control: with no marker, promote replaces a composed unit',
      r.replaced === 3,
      JSON.stringify(r)
    );
  }
  // the fix: an editing marker present at the check refuses the replace, and nothing is written
  {
    const book = freshBook();
    lock.writeMtLock(mtOf(book), { by: 'replay' });
    const before = fableText(book);
    const r = attempt(book);
    record(
      'guard',
      "pf fix: an editing marker refuses the §C292 replace, and the unit's Fable text stays as it was",
      /locked for editing/.test(r.error ?? '') && fableText(book) === before,
      JSON.stringify(r).slice(0, 160)
    );
  }
  // by design ([USER], 2026-12-05): a freeze marker alone does not refuse it; replacing a frozen unit
  // is a re-cut [USER] authorises. Pinned so that a change in either direction is seen.
  {
    const book = freshBook();
    lock.writeFreezeLock(mtOf(book));
    const r = attempt(book);
    record(
      'bydesign',
      'pf re-cut: a freeze marker does not refuse the §C292 replace, and the marker stays',
      r.replaced === 3 && lock.freezeLockState(mtOf(book)) === 'freeze',
      JSON.stringify(r).slice(0, 160)
    );
  }
  // by design, and a limit: on a frozen unit an editor's first save writes no editing marker
  // (writeMtLock leaves any marker alone), so promote cannot see the edit and replaces. Every chemistry
  // unit is frozen, so there the refusal above never fires; a re-cut is [USER]'s to authorise.
  {
    const book = freshBook();
    lock.writeFreezeLock(mtOf(book));
    lock.writeMtLock(mtOf(book), { by: 'replay' });
    const state = lock.freezeLockState(mtOf(book));
    const r = attempt(book);
    record(
      'bydesign',
      "pf edit unseen under freeze: an editor's save on a frozen unit leaves the freeze marker, and the replace goes ahead",
      state === 'freeze' && r.replaced === 3,
      `marker after the save: ${state}; ${JSON.stringify(r).slice(0, 120)}`
    );
  }
  // residual: a marker written between promote's check (freezeLockState's existsSync) and its write.
  // The hook fires on the first existsSync of the marker path, which is that check.
  {
    const book = freshBook();
    const mt = mtOf(book);
    const before = fableText(book);
    const r = await withGap(
      lock.mtLockPathFor(mt),
      () => lock.writeMtLock(mt, { by: 'replay' }),
      () => attempt(book)
    );
    record(
      'finding',
      'pf residual: a marker written between the check and the write is followed by a replace',
      r.replaced === 3 && lock.isMtLocked(mt) && fableText(book) !== before,
      `replaced: ${r.replaced ?? r.error}; marker present: ${lock.isMtLocked(mt)}`
    );
  }
  // residual: promote reads only its own tree's marker, so one on another tree (prod's, before a pull
  // brings it) is not seen
  {
    const prod = freshBook();
    const dev = freshBook();
    lock.writeMtLock(mtOf(prod), { by: 'replay' });
    const r = attempt(dev);
    record(
      'finding',
      "pf residual: a marker on another tree is not seen, and this tree's unit is replaced",
      r.replaced === 3 && lock.isMtLocked(mtOf(prod)) && !lock.isMtLocked(mtOf(dev)),
      `replaced: ${r.replaced ?? r.error}; other tree's marker present: ${lock.isMtLocked(mtOf(prod))}`
    );
  }
}

for (const r of roots) fs.rmSync(r, { recursive: true, force: true });

let fail = 0;
for (const r of results) {
  if (r.kind === 'finding') {
    if (r.ok) console.log(`finding still present: ${r.name} (${r.detail})`);
    else {
      console.log(
        `PINNED FINDING NO LONGER REPRODUCES: ${r.name} (${r.detail}) — if fixed on purpose, remove it here, in check.sh and in the skill`
      );
      fail = 1;
    }
  } else if (r.kind === 'bydesign') {
    if (r.ok) console.log(`by design ([USER] 2026-12-05), still so: ${r.name} (${r.detail})`);
    else {
      console.log(
        `BY-DESIGN BEHAVIOUR CHANGED: ${r.name} (${r.detail}) — a frozen unit's replace is a re-cut [USER] authorises; ask before changing it`
      );
      fail = 1;
    }
  } else if (r.ok) console.log(`guard holds: ${r.name}`);
  else {
    console.log(`GUARD BROKEN: ${r.name} (${r.detail})`);
    fail = 1;
  }
}
console.log(
  fail ? '\nREPLAY FAIL' : '\nREPLAY OK: findings reproduce on the real code, guards hold'
);
process.exitCode = fail;

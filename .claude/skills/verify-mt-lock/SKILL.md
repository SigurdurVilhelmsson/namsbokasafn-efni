---
name: verify-mt-lock
description: Model-check the MT edit lock and the study-freeze marker against every writer of a unit's MT, with TLC, and replay the findings on the real functions (server/verification/mt-lock/). Use when a change touches tools/lib/mt-lock.cjs, api-translate's planning or write paths (mtRunDecision, translateModule, topUpModule, --rerequest), the server's first-save or first-acceptance lock hook, study-freeze.js markers, backfill-mt-locks.js, or the e2e stray-lock sweep — before you trust the change.
---

# Verify the MT lock and the study freeze

## What this protects, in plain words

**Promise** (`tools/lib/mt-lock.cjs`, `mtRunDecision`'s docstring, CLAUDE.md "NEVER CLEAR, EDIT OR DELETE A STUDY
FREEZE MARKER"): once a unit's `<module>-segments.locked` marker exists, the unit's served MT (`02-mt-output` plus the
`02-mt-selected` overlay) never changes; a freeze marker is never replaced or removed; a module someone has edited
always has a marker.

**Harm when it breaks:** editors' work sits on an MT baseline that changed under them; for a study unit (G1.7), the
MT the study compares against moves, which breaks the comparison the study exists to make. A replaced or deleted
freeze marker is a stop for [USER] under CLAUDE.md.

## How it is checked

Two legs, one command:

1. **A TLA+ model, `MtLock.tla`, checked by TLC** over every order of the actions below, for one unit, each process
   running once.
2. **`replay.mjs` on the real functions**, in temp trees: each finding TLC reports is reproduced on the real code, and
   each guard the model credits to the code is shown to hold. The other process of a race is simulated by a one-shot
   hook on `fs.existsSync` for the marker path, which runs the other writer's real function inside the gap.

| Model action                     | The code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AtPlan`                         | `tools/api-translate.js` `main()`: the work-list loop's `locked = isMtLocked(outputPath)`, then `mtRunDecision` (`locked` → `'locked-skip'`); `runRerequestMode`'s `isMtLocked` refusal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `AtFetch`                        | since §C253 F4: `main()` and `runRerequestMode`, before the client exists and only when something will be sent, call `originGateRefusal` → `originMarkersMissingHere`: `git fetch origin main`, then `ls-tree` of origin/main's marker names for the units to write; one there and absent here refuses the whole run (`'refused'`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `AtReread`                       | since §C253 F1: `translateModule`, `topUpModule` and `rerequestModule` re-read the lock (`isMtLocked`) just before their write; locked → `MT_LOCKED_DURING_RUN`, nothing written (`'skipped'`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `AtWrite`                        | `translateModule`'s and `topUpModule`'s `fs.writeFileSync(outputPath, …)`; `rerequestModule` → `writeSelectedOverlay`. After the paid call and the re-read; the two are separate system calls                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `SrvSave`, `SrvWrite`            | `server/services/segmentEditorService.js` `saveSegmentEdit` (and `acceptanceService`'s first acceptance): the row commits, then `writeMtLock`: `if (fs.existsSync(lock)) return;`, then (since §C253 F2) an exclusive create (`'wx'`); on `EEXIST` it keeps the marker that came first and returns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `FzCheck`, `FzCreate`            | `server/scripts/study-freeze.js` `markers --write` → `writeFreezeLock`: `freezeLockState`, then an exclusive create (`flag: 'wx'`); on `EEXIST` it re-reads and returns `'already'` or throws `FOREIGN_LOCK`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `E2eSnap`, `E2eSave`, `E2eSweep` | `server/e2e/global-setup.js` snapshot (`listLockFiles`), the suite's own first save on `efnafraedi-2e`, `server/e2e/helpers/mt-lock-sweep.js` `sweepStrayLocks` (unlinks every marker absent from the snapshot except, since §C253 F3, one whose bytes are `FREEZE_LOCK_BODY` or that it cannot read)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `PfCheck`, `PfWrite`             | `tools/promote-fable-layer.js` `promoteFableLayer`'s check phase, then its write. The check refuses an existing Fable file with other bytes; new files are created with `wx`. One replace (§C292, amended 2026-12-05): with a `segments` entry for the unit, files that are exactly the build their own provenance records are replaced by a temp file and a rename (`recordedBuild`). Since [USER]'s ruling of 2026-12-05 the check reads the unit's MT lock (`freezeLockState`, once per unit) and refuses the replace while it is `'foreign'` (an editing marker, or an unreadable one); a freeze marker does not refuse it (a re-cut [USER] authorises). The model sees only what promote reads: the constants `PfSegmentsEntry` and `PfExisting` (`built`, `recorded`, `other`), and the marker. Its mutants overwrite different bytes, replace without the proof, and ignore the editing lock. Reachability of the step, the replace and the lock refusal are witnesses in `check.sh`, not findings |
| `Backup`                         | `scripts/git-backup.sh` on prod (cron, every 2 hours): commits prod's marker and pushes it to origin/main. Until it runs, origin lacks the marker                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `Pull`, `Push`                   | git between a dev tree and prod: a dev `git pull` brings origin/main's marker (what `Backup` pushed, not prod's tree); a dev MT commit reaches prod by merge and deploy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

**What is ONE step, and why.** api-translate, the server, study-freeze and the Playwright run are separate OS
processes, so each filesystem call is its own step and another process can act between any two. Inside the server a
request is synchronous (better-sqlite3, no `await`), which orders requests against each other but not against other
processes. `E2eSave` is taken as one step; that can only hide an interleaving, never invent one.
`scripts/backfill-mt-locks.js` calls the same `writeMtLock`, so `SrvSave`/`SrvWrite` stand for it too.

**Rules** (`MtLock.tla` § RULES): `BaseFixedWhileLocked`, `FreezeKept`, `LockedOnceEdited` (holds once
`writeMtLock` has had its turn: between the edit row's commit and the marker write the code is unlocked by design).

With no two writers overlapping (every actor, one tree), every rule holds; `check.sh` prints the state count.

## Known findings (pinned; the check expects them)

[USER] ruled on all four on 2026-12-02 (register §C253). F2 and F3 are fixed; F1 and F4 are narrowed, each with a
residual pinned. Do not change product code to turn this check green.

- **F1, narrowed (fix 2026-12-02): a marker written between api-translate's re-read and its write.** Before the fix
  api-translate read the lock only at planning, so a marker written during the paid call (seconds to minutes) was
  followed by an overwrite. Now `translateModule`, `topUpModule` and `rerequestModule` re-read the lock just before
  their write and write nothing for a unit locked since the plan (`MT_LOCKED_DURING_RUN`, reported as "locked during
  the run"). The replay's guard `F1 fix` shows the paid-call window closed on `translateModule`; the unit tests in
  `tools/__tests__/api-translate-lock-at-write.test.js` cover all three. What remains is the gap between the re-read
  and the write, two system calls: TLC's shortest path (`F1-residual-editing-lock-in-reread-gap`, and
  `F1-residual-freeze-in-reread-gap` for a freeze marker) is `AtPlan`, `AtFetch`, `AtReread` (no marker), `SrvSave`,
  `SrvWrite`, `AtWrite`. Replayed: the marker is written inside the re-read's `existsSync`, and the MT changes with it present.
  Closing it needs a lock protocol between the writers, which no ruling asks for.
- **F2, fixed 2026-12-02.** `writeMtLock` used to check with `existsSync` and then write with flag `'w'`, replacing a
  freeze marker written in between. It now creates with `'wx'`, like `writeFreezeLock`, and returns quietly on
  `EEXIST`. The configuration `F2-freeze-replaced` now passes; the replay's guards `F2 fix` and `writeMtLock returns
quietly` hold, and `mutate.mjs` breaks each.
- **F3, fixed 2026-12-02.** The e2e sweep used to delete any marker absent from its snapshot without reading it, so a
  freeze marker arriving during a run (a freeze run on that tree, or a `git pull` between the snapshot and the sweep)
  was deleted. It now keeps a marker whose bytes are `FREEZE_LOCK_BODY`, or that it cannot read, whatever the
  snapshot says. `F3-sweep-deletes-freeze` and `F3-via-git-pull` now pass; the replay's guard `F3 fix` holds, and its
  controls use editing markers (one kept, one removed) so a sweep that ignores its snapshot, or keeps everything, is
  still seen.
- **F4, narrowed (fix 2026-12-02): a lock on another tree that origin/main does not hold yet.** `isMtLocked` reads
  only the local tree, so before the fix a dev tree that had not pulled prod's marker commit bought MT for a unit
  locked on prod, and the merge brought both, with nothing overlapping. Now, before a live paid run that will send
  anything, api-translate fetches origin/main and refuses the whole run on a marker it holds, for a unit the run
  would write, that the tree lacks (`originMarkersMissingHere`, `AtFetch`). The configurations
  `F4-lock-on-origin-before-run` and `F4-freeze-on-origin-before-run` (the marker on origin before the run, the dev
  tree not pulled) now pass; the model mutant `at-ignores-origin` breaks them; the replay's guard `F4 fix` holds
  (temp repos: a bare origin, and a dev clone made before the marker was pushed, so only the fetch can see it), and
  `mutate.mjs` breaks it twice (no fetch; `ls-tree` without `--full-tree`). **Two markers stay unseen**, each pinned
  in a configuration that can produce only that one:
  - `F4-residual-marker-not-yet-backed-up`: the marker is on prod when the run fetches, but the content backup
    (every 2 hours) has not pushed it. Path: `AtPlan`, `AtFetch`, `AtReread`, `AtWrite`, `Push`. Replayed: a marker
    prod committed and did not push is not found. The ruling accepted this one.
  - `F4-residual-lock-after-fetch`: the marker is made after the fetch, during the run or before the run's MT is
    merged and deployed (the configuration's `MarkersOnlyAfterFetch` action constraint starts prod's writers only
    after the fetch). Path: `AtPlan`, `AtFetch`, `AtReread`, `AtWrite`, `SrvSave`, `SrvWrite`, `Push`. This is the
    path TLC reported for F4 before the fix; no fetch before the run can see it, and no ruling covers it (the
    register records it). Closing it would need a check where the MT reaches prod (the merge or the deploy).

The pins are **narrow**: each finding has its own configuration and must fail on its own rule. A finding configuration
that passes, or fails on another rule, prints `PINNED FINDING CHANGED`; a replayed finding that stops reproducing
prints `PINNED FINDING NO LONGER REPRODUCES`. Either way a fix forces the pin's removal, here and in `check.sh` and
`replay.mjs`. A fixed finding's configuration stays in `check.sh` under "fixed" and must keep passing
(`FIXED FINDING BACK` otherwise). Two guards back each other up in places (api-translate's two lock reads; `writeMtLock`'s
`existsSync` and its exclusive create), so the mutants that remove them remove both, and the guard that is only seen in
an overlap has its own mutant in that configuration. F4's fetch is backed by the local reads only once the dev tree has
pulled, so its mutant (`at-ignores-origin`) runs in F4's passing configuration, where TLC also takes the path with no
pull. The F1 re-read has no model mutant (its overlap configuration still
fails on the residual); `replay.mjs` and `mutate.mjs` prove it on the code, and `check.sh` checks its skip is reachable.

### The §C292 replace and the MT lock ([USER] ruling 2026-12-05)

Since §C292 (amended 2026-12-05 so that a ruling stays reversible), promote replaces a unit's Fable files when the
chooser table holds a `segments` entry for the unit and the files are exactly the build their own provenance records.
For chemistry the Fable layer is the served MT (`servedLayerFor`), so the replace changes the served MT. As first
built it read no marker, and TLC gave three paths that break `BaseFixedWhileLocked`: an editing marker
(`SrvSave`, `SrvWrite`, `PfWrite`), a freeze marker (`FzCheck`, `FzCreate`, `PfWrite`) and an editing marker on
another tree. [USER] ruled on 2026-12-05:

- **An editing marker refuses the replace (fixed).** Promote's check phase reads the unit's lock and refuses while
  `freezeLockState` is `'foreign'`, naming the marker's path and never its body; nothing is written. With the writers
  never overlapping, `pf-replace-under-editing-lock` now passes; the model mutant `pf-ignores-editing-lock` breaks it;
  a witness shows the refusal is taken. On the code: the replay's guard `pf fix` (and its control, `pf control`), the
  unit tests in `tools/__tests__/promote-fable-layer-segments.test.js` (an editing marker, an unreadable one, a dry
  run, a declared revert), and `mutate.mjs`.
- **A freeze marker does not (by design).** Replacing a frozen unit is a re-cut, which [USER] authorises (G1.7 design
  §6.6); the freeze manifest (outside the model) hashes the unit's `-fable.json` and `layer-sources.json`, so
  `study-freeze check` sees it. Pinned so that a change in either direction is seen: `check.sh` expects
  `pf-recut-under-freeze` to fail on `BaseFixedWhileLocked` (`FzCheck`, `FzCreate`, `PfCheck`, `PfWrite`) and prints
  `BY-DESIGN BEHAVIOUR CHANGED` otherwise; the replay's `pf re-cut` does the same on the code, and a `mutate.mjs`
  mutant that refuses a freeze marker too must make it print that line.
- **A limit, pinned by design: on a frozen unit the refusal cannot see an edit.** An editor's first save on a
  frozen unit writes no editing marker (`writeMtLock`'s `existsSync` no-op), so the marker stays the freeze
  marker and the replace goes ahead as a re-cut. Every chemistry unit is frozen (the freeze manifest `freeze-efnafraedi-2e-2026-11-25` records a freeze marker for all 170 units; 170 marker files are tracked; read 2026-12-05, no marker opened), so on chemistry the refusal fires only on a unit nobody froze, and the
  re-cut authorisation is the only check. `check.sh` pins it as `pf-edit-unseen-under-freeze` (witness
  `PfNeverWritesAfterEditUnderFreeze`, expected violated: `FzCheck`, `FzCreate`, `SrvSave`, `PfCheck`); the
  replay's `pf edit unseen under freeze` does the same on the code, and the unit test of the same name. [USER]
  ruled on 2026-12-05 that the re-cut decision alone settles whether a unit was edited (register §C292), so this limit
  is accepted and nothing reads an edited-or-not signal.
- **Two markers stay unseen**, pinned like F1's and F4's residuals, each in a configuration that can produce only that
  one:
  - `pf-residual-lock-between-check-and-write`: a marker written between the check and the write, two filesystem
    calls. Path: `SrvSave`, `PfCheck`, `SrvWrite`, `PfWrite`. Replayed: the marker is written inside the check's
    `existsSync`, and the unit is replaced with it present.
  - `pf-residual-lock-on-another-tree`: promote reads only its own tree, so a marker on prod that the dev tree has not
    pulled is not seen. Path: `SrvSave`, `SrvWrite`, `PfCheck`, `PfWrite`, `Push`. Replayed with two trees. This is
    the normal case, not a corner: editing markers are written on prod and promote runs on a dev tree, so it sees one
    only after the content backup has pushed it and the dev tree has pulled. `originMarkersMissingHere` in
    api-translate is the existing shape for closing it.
  - [USER] accepted both as they are on 2026-12-05 (register §C292). They stay pinned, like F4's
    `marker-not-yet-backed-up`, so a change in either is seen.

The replace proof's own guards (a hand edit, another whole-unit run, a dropped record, an undeclared revert) are
pinned on the real promote by the same test file. The replay makes its composed unit with that test's fixture
(`tools/__tests__/helpers/fable-segment-fixture.js`: the real runner on a mock transport, nothing paid or sent).

## Does your change touch the verified code?

```sh
git diff --stat ff1c9c3b4 -- tools/lib/mt-lock.cjs tools/api-translate.js \
  server/services/segmentEditorService.js server/services/acceptanceService.js \
  server/scripts/study-freeze.js scripts/backfill-mt-locks.js \
  server/e2e/helpers/mt-lock-sweep.js server/e2e/global-setup.js server/e2e/global-teardown.js \
  scripts/git-backup.sh tools/promote-fable-layer.js
```

Empty: the model still describes the code. Any output: read the change against the action table above, then run the
check. `tools/api-translate.js` changes often for reasons unrelated to locking; what matters there is `mtRunDecision`,
the work-list loop, `runRerequestMode`, `originMarkersMissingHere` and the code between the dry-run exit and the
client in `main()`, and the write lines in `translateModule`, `topUpModule` and `rerequestModule`. In
`tools/promote-fable-layer.js` what matters is the check phase (its lock read, `lockedForEditing`) and the write in
`promoteFableLayer`, and `recordedBuild`, which decides what may be replaced.

## Run the check

Needs Java, Node and TLC v1.7.4 at `~/.cache/tla/v1.7.4/tla2tools.jar` (the jar `verify-assign-gate` uses; `check.sh`
checks its hash). If it is missing, ask the user to fetch it as that skill's SKILL.md describes. From the repo root
(about 15 seconds):

```sh
sh server/verification/mt-lock/check.sh
```

A clean run ends `OK: rules hold without overlap, known findings pinned, every mutant caught, replay agrees` and exits 0. It runs: the rules with no overlap (must pass); each finding's configuration (must fail on its rule, shortest path
printed); the freeze re-cut by design (must fail, as a finding does), and the edit a frozen unit hides (a witness
that must be violated); each fixed finding's configuration (must pass);
five reachability witnesses (the Fable writer's step, its §C292 replace, that replace's refusal for an editing lock,
the F1 re-read's skip, the F4 fetch's refusal) and, with a `segments` entry, the refusal of bytes that are not the
recorded build (must pass); the model mutants, each removing one guard the model credits to the code (api-translate's
lock reads, its origin fetch, `writeMtLock`'s `existsSync` no-op and its exclusive create, the Fable writer's refusal,
its replace proof and its editing-lock refusal, the sweep's snapshot test and its freeze rule); then `replay.mjs`.

To prove the replay can still fail (after editing it, or before trusting it on a new kind of change), run, with
nothing else editing those files (about a second; measured 2026-11-23):

```sh
node server/verification/mt-lock/mutate.mjs
```

It applies fourteen mutants to the **real** code (`mt-lock.cjs`, `api-translate.js`, `mt-lock-sweep.js`,
`promote-fable-layer.js`). One, promote refusing the replace under a freeze marker too, must print
`BY-DESIGN BEHAVIOUR CHANGED`; each of the others must print `GUARD BROKEN`: promote replacing a unit locked for
editing; `wx` → `w` in `writeFreezeLock`; `writeMtLock` without both its `existsSync` and its
exclusive create; `writeMtLock` with `'w'` (F2 undone); `writeMtLock` rethrowing `EEXIST`; `isMtLocked`'s catch
returning false; `mtRunDecision` without its lock rule; `translateModule` without its re-read (F1 undone); the origin
check without its fetch (F4 undone); the origin check's `ls-tree` without `--full-tree`; the sweep
ignoring its snapshot; the sweep deleting freeze markers (F3 undone); the sweep keeping every marker. Before the first
mutant it copies the four files to a fresh `mt-lock-mutate-golden-*` directory under the OS temp dir and prints its
path; every round restores from those copies and compares byte for byte, and the directory is deleted only when all
four match. If the run dies mid-round, copy the
files back from that directory (each sits under its repo-relative path) and compare. **Never restore with
`git checkout` or `git stash`.** Run `git status --porcelain` after it, and after any agent
that ran it goes quiet.

Read every TLC result with the `/statechart` skill: it tells a violation as its shortest path in plain words, and on a
pass draws how the unit's marker and MT move between states.

**Never point any of this at the real `books/` tree.** Every replay builds its own temp tree; a study-freeze marker
under `books/` must never be read, written or deleted.

## Reading a failure: real bug or modelling error?

- **`BROKEN: a rule fails even with no overlap`**: a guard the code relies on is gone (or the model changed). Map each
  step of the path to the action table, then reproduce it in `replay.mjs` on the real functions before calling it a
  finding.
- **`BY-DESIGN BEHAVIOUR CHANGED`**: promote now refuses, or no longer replaces, a unit holding only a freeze marker
  (`pf-recut-under-freeze` and `pf-edit-unseen-under-freeze` in the model, `pf re-cut` and `pf edit unseen under
freeze` in the replay). That replace is a re-cut [USER] authorises
  (ruling of 2026-12-05); a change in either direction is theirs to make, so ask before re-pinning.
- **`PINNED FINDING CHANGED`** or **`NO LONGER REPRODUCES`**: if the code was fixed on purpose, update the action that
  names it, remove the finding from `check.sh`, `replay.mjs` and this file, and keep a guard in `replay.mjs` that the
  fix holds. If nothing was meant to change, find what did.
- **`MUTANT MISSED`** or **`GUARD BROKEN`** outside `mutate.mjs`: the model or the code no longer has that guard. If
  every model mutant "passes" with the clean run's state count, TLC loaded the wrong module (it resolves the module
  from its working directory; `check.sh` runs each mutant from its own directory for that reason).
- **A path that needs a step finer than one filesystem call** (for example, a reader seeing a half-written marker) is a
  modelling question, not a finding: `writeFileSync` truncates then writes, and a reader in between sees an empty file,
  which `isMtLocked` treats as locked and `freezeLockState` as `'foreign'`. Both are the safe direction.

## When your change is intended: update the model

Change the action that names the code you changed, keep each action one filesystem call (or one synchronous request
inside the server), re-run `check.sh`, and keep every mutant caught. A new process that writes a marker or the MT needs
its own actions. A new guard needs a replay in `replay.mjs` and, where it can be broken, a mutant in `mutate.mjs`.

## Scope: what a pass covers, and what it does not

- **Covered:** every order of the actions above for one unit, each process running once, on one tree or on a dev tree
  and prod joined by git, with origin/main holding what prod's content backup last pushed.
- **Not covered:** several units at once (the processes act per unit, so a race on one unit is the same on many);
  repeated runs of one process; crashes mid-write; `cnxml-extract` re-extracting a frozen unit (it changes the English
  in `02-for-mt`, not the MT, and only warns; `study-freeze check` compares both); the freeze manifest itself; the
  served-version hashing; vefur; whether a unit has been opened (a research-data count that only [USER] reads).
  Promote reads the unit's MT lock, which the first save or acceptance writes on an unfrozen unit, not whether the unit
  was opened: a unit opened and never edited has no editing marker, and a frozen unit keeps its freeze marker when
  edited, so in both cases the replace goes ahead.
- **Which trees the findings need** is part of each finding above. The model does not decide how often two processes
  share a tree; that is a deployment fact.

## Coverage record

**Sync commit: `ff1c9c3b4`** (2026-12-05; moved from `4547da355`, §C295's `reviewStatus` on a `segments` entry, which had
moved from `fda9d0cc9`, [USER]'s ruling on the replace under a marker, which had moved from `8f7051fef`, itself moved from
`03bd44a49`). The model and replay were last confirmed to describe the code below at this commit. From `4547da355` only
`tools/promote-fable-layer.js` changed: `checkSegmentEntry` accepts an optional `reviewStatus` and refuses any other value
before anything is read. The status reaches no provenance, so it decides nothing `PfCheck` or `PfWrite` reads; no step
changed. `check.sh` and `mutate.mjs` ran on it. From `fda9d0cc9` to `4547da355` only `tools/promote-fable-layer.js`
changed, in comments and the refusal message's wording; no step changed. `check.sh` and `mutate.mjs` ran on it.
From `8f7051fef` only `tools/promote-fable-layer.js` changed: its check phase reads the unit's lock before a replace
(now `PfCheck`, with the write in `PfWrite`). From `03bd44a49` to `8f7051fef` two covered files changed:
`tools/promote-fable-layer.js` (the §C292 replace) and `scripts/git-backup.sh` (§C254 D1's writers' lock and §C283's
quiet-run push). At the model's grain `Backup` is still one step, the marker committed and pushed, or not yet: the lock only
delays or skips a tick, a quiet run pushes a rejected push later, and its add pathspecs did not change.
Move it forward only after re-reading the changed code against the action table and running `check.sh` and
`mutate.mjs`.

| Model part                        | Code (open it to check)                                                                                                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `IsMtLocked`, `AtPlan`'s decision | `tools/lib/mt-lock.cjs` `isMtLocked`; `tools/api-translate.js` `mtRunDecision`, `main()`'s work-list loop, `runRerequestMode`                                                           |
| `AtFetch`                         | `tools/api-translate.js` `originMarkersMissingHere`, `originGateRefusal` and its calls in `main()` and `runRerequestMode`                                                               |
| `AtReread`, `AtWrite`             | `tools/api-translate.js` `translateModule`, `topUpModule`, `rerequestModule` (`writeSelectedOverlay`)                                                                                   |
| `SrvSave`, `SrvWrite`             | `tools/lib/mt-lock.cjs` `writeMtLock`; `server/services/segmentEditorService.js` `saveSegmentEdit`; `server/services/acceptanceService.js`; `scripts/backfill-mt-locks.js` `lockModule` |
| `FzCheck`, `FzCreate`             | `tools/lib/mt-lock.cjs` `freezeLockState`, `writeFreezeLock`; `server/scripts/study-freeze.js` `planMarkers`, `writeMarkers`                                                            |
| `E2eSnap`, `E2eSave`, `E2eSweep`  | `server/e2e/global-setup.js`, `server/e2e/global-teardown.js`, `server/e2e/helpers/mt-lock-sweep.js` `listLockFiles`, `sweepStrayLocks`                                                 |
| `Backup`, `Pull`, `Push`          | `scripts/git-backup.sh` (stages `books/*/02-mt-output/*/*-segments.locked` and pushes); the deploy's pull                                                                               |
| `PfCheck`, `PfWrite`              | `tools/promote-fable-layer.js` `promoteFableLayer` (check phase, its `lockedForEditing` read of `freezeLockState`, and the write), `recordedBuild`, `checkSegmentEntry`                 |

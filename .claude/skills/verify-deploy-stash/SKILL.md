---
name: verify-deploy-stash
description: Check scripts/deploy.sh's stash → pull → pop (steps 2–4) against the live server and the git-backup cron, with real git in throwaway repos (scripts/verification/deploy-stash/). Use when a change touches deploy.sh's steps 2–4, how deploy.sh stops and starts the service, the writers' lock deploy.sh and git-backup.sh share, .gitattributes' merge drivers, git-backup.sh's add/commit/push or its PATHSPECS, record-deployed-commit.sh, or what the server writes into the tree — before you trust the change.
---

# Verify deploy.sh's stash → pull → pop

## What this protects, in plain words

**Promise** (`scripts/deploy.sh`'s header and steps 2–4; CLAUDE.md: deploy.sh "stashes and re-applies local editorial
changes instead of discarding them"): every uncommitted change on prod, and every file the live server writes while the
deploy runs, is back in the working tree (or committed) when the deploy's git steps finish; no conflict marker is
committed; the repo is not left mid-operation.

**Harm when it breaks:** editors' applied text, rendered pages or locks left in a `git stash` entry that no later
deploy restores, or conflict markers committed and pushed to `main` by the backup cron, from where they reach the next
sync to readers.

## How it is checked

**Tool: a bounded exhaustive run of the real code, with real git.** The outcomes depend on what git does (`stash pop`
on a conflict or a dirty file, `rebase` on a dirty tree or an untracked file in the way, a `merge=ours` driver
during a pop), which a hand model would have to guess. So `check.mjs` runs the **verbatim text of deploy.sh from
`# 2. Stash` to `# 5. Install`** in bash, inside a throwaway clone, for every scenario below, and pins each scenario's
outcome in `expected.json`.

Each run: a bare origin, a dev clone and a prod clone under the OS temp dir (this repo's `.gitattributes`,
`record-deployed-commit.sh` and `git-backup.sh` copied in). deploy.sh stops and starts the service through
`stop_service` and `start_service`, defined above `# 2.` and so not extracted; the check replaces them with stubs that
record a stand-in service's state. Prod's local changes are an applied text (`03-faithful-translation`), a rendered
page (`05-publication`) and a `merge=ours` manifest (`translation-errors.json`). The dev side pushes one commit. Then
deploy's steps 2–4 run with one line, `inject <boundary>`, between its steps; then one cron tick; then a second,
undisturbed run of steps 2–4 (the next deploy).

| Scenario dimension        | Values                                                                                                                                                                                                                                                                                                                           | What it stands for (open it to check)                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| origin                    | `clean` (dev touches another file), `same-file` (dev changed the page prod changed), `manifest` (dev changed `translation-errors.json`), `adds-path` (dev added a page), `diverged` (prod has an unpushed commit to the same page), `unreachable`, `mid-rebase` (prod already mid-rebase with a staged hand resolution; one row) | dev pushes to `main`; a prod cron commit whose push was rejected (CLAUDE.md "your own push to main can strand prod's content backup"); the network |
| server write              | none, at B1 (after the stash, before the rebase), at B2 (after the rebase, before the pop); it lands only while the stand-in service runs                                                                                                                                                                                        | the running server re-renders a page: `pipelineService.js` `runRender` ("Vista + Birta"); since §C254 D1 deploy.sh stops it before the stash       |
| untracked page            | no, yes (prod has a new page dev also adds in `adds-path`)                                                                                                                                                                                                                                                                       | a render on each side; the stash has no `-u`, so it stays in the tree                                                                              |
| lock                      | none, `.git/index.lock` held at B0 / B1 / B2 by a cron that first takes the writers' lock; `B1-foreign` / `B2-foreign` (origin `clean` only), held by a git process that takes no lock                                                                                                                                           | a `git-backup.sh` tick's `git add`/`commit` mid-flight (it waits while the deploy holds the writers' lock); an operator's git command              |
| cron tick (always, after) | the real `scripts/git-backup.sh`, committed into the clone and run there                                                                                                                                                                                                                                                         | the 2-hourly backup cron (its glossary-export step finds no exporter in the clone, warns and carries on)                                           |

**A lock holder** holds `.git/index.lock` from its boundary until the next one, or about a second if none comes (a
deploy waiting for the writers' lock reaches none). A cron holder first takes the writers' lock
(`pipeline-output/.deploy-backup.lock`) non-blocking, as `git-backup.sh` takes it: when the deploy holds it, the
holder does nothing (`lock@Bn:waits-for-deploy`) and the tick after the run stands for it.

**Each row records**, after the deploy plus one cron tick, and again after the next deploy: where each local change is
(`tree`; `head`; `branch`, committed on `main` while a stopped rebase has detached `HEAD`; `stash` only; or `gone`,
in none of those places; a file holding conflict markers is `conflict+<where the change survives>`, for example
`conflict+stash`), the steps' exit code, whether step 4 printed its warning, the stash count, whether conflict markers
are committed in `HEAD` or on origin's `main`, whether the repo is mid-rebase/merge, which injections landed (an
injection after the script stopped never happens, and the row says so), the stand-in service's state (`service`), and
the command the run printed to put its stash back (`restoreHint`: `pop`, or `drop` after resolving a conflicted pop,
each only when the `stash@{n}` it names exists; `bad-ref` when it does not; `none`).
A run that got through steps 2–4 leaves the service `stopped`: step 6, not run here, starts it. Before the next
deploy the service is `running` again if the first run got through, as steps 5–7 would leave it.

**What a row cannot see:** another process acting _inside_ one git command (a lock taken mid-`pull` rather than
before it). Steps 5–7 (npm, restart, health) are not run: a row reports what steps 2–4 leave, not what the deploy
finally exits with. Since §C254 D2 a pop that still fails after its retries stops the script in step 4, so nothing
after it runs.

## Findings (pinned in `expected.json`; register §C254)

Status lives in register §C254; this section describes what the check measures in the code at the sync commit.

**Each row's class is derived from its measured first-run outcome, not from its scenario name**: `check.mjs` labels
every row by the rules in its `label()` and prints the count per label; `--findings` lists the rows. The lists below
are that output at the sync commit. If they ever disagree, the `--findings` output is right and this file is stale.

What deploy.sh does now (steps 2–4), since §C254 D1/D2: **take the writers' lock** it shares with `git-backup.sh`
(waiting for a tick already running), **refuse a checkout already mid-rebase**, **refuse a tree an earlier pop left
conflicted**, **fetch first** (a network failure has moved nothing), install an **EXIT trap**, **stop the service**,
stash, **rebase onto `FETCH_HEAD`**, record, pop. A pop is **retried** (three tries, two seconds apart) when it was
refused outright, never when it conflicted. **A pop that still fails stops the deploy in step 4**, before the
install and the restart. On any failure the trap **aborts a stopped rebase**, **pops the stash back** (with the same
retry) and **starts the service again, unless this deploy's stash is still not back in the tree**: then it leaves
the service stopped and prints the stash entry, the command that restores it and the command that starts the
service. The cron refuses to commit unmerged entries, a rebase or merge in progress, or a staged marker line, and
takes the writers' lock before it touches the tree.

- **D3. When dev and prod both changed a file, the pop leaves conflict markers in the tree** (9): every `same-file`
  row (the server write and the cron lock no longer land, so they read like `same-file|write:none`):
  `F:conflict+stash`, the other changes back in the tree, exit 1, `service: stopped`, `restoreHint: drop`. The deploy
  stops in step 4 and names the stash; the cron refuses to commit that tree (`markersInHead`/`markersOnOrigin`
  `false`); the next deploy refuses on the unresolved conflict before it touches the service, which stays stopped
  until a person resolves it.
- **failed, every change back in the tree** (22): every `unreachable` row (the fetch fails before the service is
  stopped: `service: running`); `adds-path` with an untracked page (the rebase refuses it, the trap pops and starts
  the service); every `diverged` row (the rebase stops on prod's unpushed commit, the trap aborts it, pops and starts
  the service); `clean|…|lock:B1-foreign` (the rebase meets a foreign index lock; the trap's pop is retried and goes
  back). A `diverged` clash fails the same way on every deploy until a person resolves it.
- **refused: a rebase was already in progress (nothing moved)** (1): `mid-rebase|write:none|untracked:no|lock:none`.
  The deploy refuses before it fetches, stops the service or stashes; the hand resolution stays staged, the
  uncommitted edit stays in the tree, the rebase stays in progress, and the cron refuses to commit it.
- **restored** (25): every `clean`, `manifest` and `adds-path` row without an untracked page, including those with a
  server write at B1 or B2 (`write@Bn:service-stopped`), a cron lock at B1 or B2 (`lock@Bn:waits-for-deploy`) or at
  B0 (the deploy waits for the tick, then runs), and `clean|…|lock:B2-foreign` (step 4's pop is retried and goes back).
  Each ends `service: stopped`, for step 6 to start.
- **No row is left with changes in a stash except the D3 rows**, and **no row loses an applied text or a page**:
  measured on both runs, every change is in the tree, `HEAD`, on `main` (`branch`) or in a stash, including behind
  conflict markers; `check.mjs` prints the count of rows where one is gone, which is 0. No deploy leaves a rebase it
  started half-way.
- **Before §C254 D1/D2** (sync commit `fbc3b3fa1`) the same table held 15 rows labelled
  `failed, changes left in the stash (D1, D4)` and 11 labelled `D2 pop refused`, each a server write or a cron's
  index lock between the stash and the pop; step 4 then warned and carried on to a normal restart.

**By design, not a finding:** `manifest` rows show `T:gone`: the `merge=ours` driver keeps the pulled
`translation-errors.json` and drops prod's, as `.gitattributes` intends for that derived file.

**Controls:** the `restored` rows, on both runs; the `B1-foreign`/`B2-foreign` rows, where an index lock still lands
(no writers' lock keeps a foreign git process out) and only the retry rides it out; and the injected column, which
shows each server write and cron lock that the fix kept out (`service-stopped`, `waits-for-deploy`).

**On prod (read-only, 2026-11-23):** 17 stash entries, all untagged "WIP on main" from February to April 2026; none
carries deploy.sh's `deploy-<date>` tag (added with the script on 2026-03-25). So no stash left by the current script
is there now (one could have been dropped by hand): the findings are possible, not observed.

## Does your change touch the verified code?

```sh
git diff --stat c05a40ca3 -- scripts/deploy.sh .gitattributes scripts/git-backup.sh scripts/record-deployed-commit.sh
```

Empty: the check still describes the code. Any output: run the check. A change to deploy.sh outside steps 2–4 does
not change a row, but the check still runs it (the markers `# 2.`, `# 3.`, `# 4.`, `# 5.` must each appear exactly
once, and steps 2–4 must not run `sudo`, `npm` or `systemctl` outside an `echo`d message: the service goes through
`stop_service`/`start_service`, whose real bodies `scripts/__tests__/shell-syntax.test.mjs` checks).

## Run the check

Needs Node, git and `flock` (util-linux). From the repo root (about 30 seconds):

```sh
node scripts/verification/deploy-stash/check.mjs
```

A clean run ends `OK: every scenario matches its pinned outcome` and exits 0; it prints the git version it ran beside
the one the table was pinned with. To prove the check can still fail (after editing it), run (about eight minutes; it
never edits `scripts/deploy.sh`, only temp copies; edit nothing the check reads while it runs):

```sh
node scripts/verification/deploy-stash/mutate.mjs
```

Sixteen mutants, all BREAK: step 4 never pops; step 2 never stashes; the `ours` driver is not registered; step 4
drops the stash instead of popping it, which must also make the lost-change count non-zero (the control that the `0`
the real script gets is a measurement, not a blind counter); the early fetch is removed; the EXIT trap is not
installed; the guard against a rebase already in progress does not stop the deploy; the trap does not abort a
stopped rebase; and, for §C254 D1/D2: the service is not stopped before the stash; the deploy takes no writers' lock;
putting the stash back is not retried; a failed pop carries on (step 4 only warns); the trap starts the service with
the stash still out; the trap does not start the service after a failure; the next deploy does not refuse an
unresolved conflict; the trap does not print where the stash is. Each must print `seen`.

**The cron's half of the writers' lock is not mutated here.** The check runs the real `git-backup.sh` only after
each deploy, never beside it, and its injected cron takes the lock the way `git-backup.sh` does. The real cron's lock
is pinned by `scripts/__tests__/git-backup.test.mjs` (`takes the writers lock it shares with deploy.sh`), red first:
it gives up with an error after `WRITERS_LOCK_WAIT_SECONDS`, touching nothing, not even the glossary export; it waits
and then backs up when the lock is let go; and it holds the lock during its commit while a process its commit leaves
behind does not keep it (`9>&-`).

**The cron's quiet-run push (§C283) is not reached here either.** Every tick in the check has something to commit,
or refuses before committing, so none takes the branch that pushes an unpushed backlog when there is nothing new to
commit. Measured at `c05a40ca3` with a copy of `check.mjs` that logged each tick's `backup-status.json`, by origin:
25 pushes accepted (`clean`, `manifest`, `adds-path` without an untracked page); 13 refused as not a fast-forward
(every `diverged` row, `adds-path` with an untracked page, `clean|…|lock:B1-foreign`); 9 failed (`unreachable`); 10
refused before committing (`same-file`, `mid-rebase`). None carried the quiet run's `unpushed backlog:` prefix or
`no_changes`. So the check does reach `push_main`'s fast-forward-only refspec and its post-push backlog check, on the
commit path. The quiet run's push is pinned by `scripts/__tests__/git-backup.test.mjs` (its §C283 tests).

It never touches this repository's tree or stash: every git command runs in a temp clone whose toplevel and origin
are asserted first, with `GIT_*` variables removed and global and system git config disabled.

## Reading a failure

- **`CHANGED <scenario>`** prints the pinned row and the new one. Ask which field moved and why:
  - you changed deploy.sh, `.gitattributes` or the cron on purpose: confirm the new row is what you meant (a fix
    should turn a finding's `stash`/`conflict` into `tree`), then re-pin (below) and update this file and §C254;
  - you changed nothing there: the git version probably differs (the line under the rows names both). Prod ran git
    2.43.0 on 2026-11-23; the table was pinned with 2.53.0. A row that differs only by git version is a fact about git,
    worth recording, not a regression.
- **An error before any row** (a marker found 0 or 2 times, `sudo`/`npm`/`systemctl` in steps 2–4): deploy.sh's
  layout changed; update `extractSteps` in `check.mjs` deliberately.

**Re-pinning** is a reviewed act, never a reflex: `node scripts/verification/deploy-stash/check.mjs --print >
/tmp/rows.json`, read every changed row, then copy it over `expected.json`.

## Scope

- **Covered:** 57 scenarios, each followed by one cron tick and one more deploy: every origin crossed with every
  server-write and untracked-page value (36), plus every origin with each cron-lock position (18), plus a foreign lock
  at B1 and at B2 with origin `clean` (2), plus one `mid-rebase` row (prod already mid-rebase, with a staged hand
  resolution and an uncommitted edit). **A lock is varied only on its
  own** (no server write, no untracked page): the full product of the four dimensions would be 144.
- **Not covered:** a lock combined with a server write or an untracked page; overlap inside a single git command; steps 0, 1, 5–7; `git-backup.sh`'s glossary exporter (absent in the
  clone) and its quiet-run push (§C283, see above); more than one dev commit or more than three prod files; prod's git
  version (2.43.0, not run); the real `systemctl` (the service is a stub). **Since §C254 D1 the service is down from
  step 2 through the install**, so a failed `npm ci` (not run here) leaves it down until the trap starts it on the
  new code, where the old process used to keep running; and a deploy killed without its trap leaves it down.
- **Not covered, about the EXIT trap:** it stays installed through steps 5–7 (npm, restart, health), which are not
  run here; by its flags it pops nothing there (`POPPED=1` after step 4, and no rebase is in progress), and it starts
  the service only until step 6 has restarted it (`SERVICE_STOPPED=0` after step 6). `git stash pop`,
  in step 4 and in the trap, takes the TOP stash entry: the fixture starts with none, so a pop of the wrong entry is not
  seen (prod holds 17 older, untagged entries). The trap aborts any rebase it finds; that is only ever one this deploy
  started, because step 2 refuses a checkout already mid-rebase before the trap is installed (the `mid-rebase` row).

## Coverage record

**Sync commit: `c05a40ca3`.** The check was last confirmed to describe the code below at this commit. Move it forward
only after reading the change and running `check.mjs` and `mutate.mjs`.

| Part                   | Code                                                                                                                                                                                                                                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| steps run              | `scripts/deploy.sh` from `# 2. ` to `# 5. ` (the writers' lock, the mid-rebase and unresolved-conflict refusals, early fetch, `pop_back`, `print_stash_left`, the EXIT trap `restore_after_failure`, `stop_service` (stubbed), stash, `merge.ours.driver`, `rebase FETCH_HEAD`, `record-deployed-commit.sh`, pop) |
| `merge=ours` behaviour | `.gitattributes`                                                                                                                                                                                                                                                                                                  |
| cron tick              | `scripts/git-backup.sh`, run whole after each deploy (its §C254 D3 refusal and D1 lock included; the lock is never contended here, see above)                                                                                                                                                                     |
| server write           | `server/services/pipelineService.js` `runRender` (writes `05-publication`)                                                                                                                                                                                                                                        |

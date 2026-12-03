---
name: verify-research-withdrawal
description: Model-check the research-withdrawal lifecycle with TLC (server/verification/research-withdrawal/). Use when a change touches research consent or withdrawal, the withdrawal ledger (server/lib/withdrawalLedger.js, the research schema), researchLog's capture or loss path, researchTicks.js's session and tick writes, researchDb's open, research-withdrawal.js, research-backup.sh, research-restore.js, the sessions.db backup or restore runbook, or how research rows or loss rows are written or deleted — before you trust the change.
---

# Verify the research-withdrawal lifecycle

## What this protects, in plain words

**Promise (consent text, spec 2026-11-03 §5.15):** once an editor withdraws a consent interval, nothing more is
captured for it; its rows leave the live files, and the deletion is recorded done only when that is true; no research
copy taken after the withdrawal holds them.

**Harm when it breaks:** research data about someone who withdrew, or a record saying it was deleted when it was not.
That is a consent breach, and it cannot be undone by a later fix.

**Since §C252** ([design](../../../docs/superpowers/specs/2026-12-03-c252-withdrawal-ledger-design.md)) the promise
also survives a `sessions.db` restore from an older copy: the research file keeps a name-free **withdrawal ledger**
(interval id, its start, its withdrawal time) and every reconcile re-applies it. **NARROWED, not fixed:** two
residuals stay, pinned below.

## How it is checked

A TLA+ model, `ResearchWithdrawal.tla`, checked by TLC over every order of these actions: one editor, interval ids
{1, 2}, at most one copy of each file. **An interval is an (id, generation) pair:** `research_consent`'s AUTOINCREMENT
sequence lives in `sessions.db`, so a restore rolls it back and issues an id again; the generation is that issue (in
the code, the starting row's `given_at_ms`).

| Model action | The code |
|---|---|
| `Consent` | `researchConsent.recordDecision` 'consented' at id seq + 1 (+ `researchLog.ensureKey` when the file is open) |
| `WithdrawCommit(i)`, `RouteDelete(i)` | the withdraw route (and decline-while-live, and `research-paper-consent.js`): `researchConsent.withdraw`, then `researchDeletion.deleteIntervalRowsNow`, which writes the ledger row first (times from `researchConsent.withdrawalOf`); a crash can land between them |
| `OpenResearch` | `researchDb.attemptOpen` (`openAtBoot` before the server listens, or a lazy reopen): the reconcile (`withdrawalLedger.reconcileLedger`: gap fill, reapply, id floor); a failed reconcile fails the open |
| `Capture`, `CaptureWithOpen` | `researchLog.record`: `captureStateFor` (step 3), then `writeEvent`, whose write guard (`ledgerHolds`) refuses a ledgered interval; also `researchTicks.openSession` / `ingestTicks` (`writeSession` / `writeBatch`, same guard). `CaptureWithOpen` is the request whose `getHandle` opens the file: capture was decided before that open |
| `Lose`, `LoseWithOpen` | `researchLog.lose` → `researchConsent.recordLoss`. Until the file has opened since the start (`researchDb.openedSinceStart`), the loss carries no interval ([USER]'s ruling B, design §6); `LoseWithOpen` is the re-check (`isIntervalLive`) after a same-request open |
| `ScriptStart` … `ScriptRecord`, `ScriptCrash` | `research-withdrawal.js` `runWithdrawal`: the ledger steps (schema, reconcile; from `CONSENT_RECORDS` on, `emptyLedger` instead), `dueIntervals` (with the ledger-only clause), loss rows, research rows + key, record; a crash after any commit. Nothing due: it exits 0 having deleted nothing |
| `ResearchCopyTake`, `ResearchCopyKeep`/`Discard` | `research-backup.sh` runs the withdrawal script, then `research-backup.js` `takeCopy`: the online backup, then `dueIntervals` re-read AFTER the copy; kept only when nothing is due |
| `SessionsCopy` | `backup-db.sh`, on its own schedule |
| `ResearchRestore` | `research-restore.js`: the staged copy gets the withdrawal script's ledger steps and purge against the current `sessions.db`, then goes live; the server restarts |
| `SessionsRestore` | `docs/technical/backup-and-restore.md` "Restore runbook": copy a `sessions.db` copy into place; the server restarts (its open reconciles) |

**What is ONE step, and why.** The server is one synchronous Node process: better-sqlite3 is synchronous, nothing in
`record`'s chain or the withdraw route awaits, and the server does not cluster. So a request is atomic: no request can
land between another request's consent read and its write. `research-withdrawal.js` is a separate process, so each of
its commits is its own step. Restores need the service stopped. **If the server ever gains an `await` in that chain,
or a second process, this model's atomicity is wrong: split `Capture`/`Lose` into read and write steps.**

Rules (`ResearchWithdrawal.tla` § RULES):

- `NoCaptureAfterWithdrawal`;
- `DoneOnlyWhenTrue`;
- `CopyAfterWithdrawalClean`;
- `QuiescentClean`: when nothing is due, no deletion runs **and a reconcile has run since the last restart**, no
  withdrawn interval has a row in a live file. §C252 restated it: before that reconcile the server cannot know of a
  withdrawal a restore removed, and the reconcile then makes it due;
- `NoKeyShared`: no write under a key another generation minted, since `editor_keys` is keyed on the bare id;
- `NoWithdrawalOfOthers`: a reapply never withdraws a generation whose editor did not.

Ghost variables hold the truth a restore cannot erase (`withdrew`, `issued`).

## Residuals (NARROWED; the check pins each)

1. **Both files restored from copies older than the withdrawal.** TLC's shortest path:
   1. consent, then a research copy and a `sessions.db` copy;
   2. withdraw (the route writes the ledger row);
   3. the `sessions.db` restore, then the research restore, before any reconcile.

   Neither file knows of the withdrawal, so the restarted server captures for someone who withdrew. The runbook warns
   about this case and has the research file restored before the first start.
2. **The gap: a `sessions.db` restore before the withdrawal's ledger write was attempted.** This is the research file
   down or busy at the withdrawal, or a crash between the route's two commits, with no reconcile since. TLC: consent,
   copy, withdraw, restore, capture. The gap fill at every open and every cycle narrows it. Closing it would mean
   refusing withdrawals while the research file is down.

The id-reuse window (design §8.3) is the third. Both passing configs assume it closed, a consent only after the file
has opened since a restart; the reuse-window config checks the start-time match inside it.

## Does your change touch the verified code?

```sh
git diff --stat ae4c72280 -- server/services/researchConsent.js server/services/researchDeletion.js \
  server/services/researchLog.js server/services/researchTicks.js server/services/researchDb.js \
  server/lib/withdrawalLedger.js server/lib/researchSchema.js server/scripts/research-withdrawal.js \
  server/scripts/research-restore.js server/scripts/research-backup.js server/scripts/lib/researchPurge.js \
  scripts/research-backup.sh scripts/backup-db.sh server/routes/research.js docs/technical/backup-and-restore.md
```

Empty: the model still describes the code. Any output: read the
change against the action table above, then run the check.

## Run the check

Needs Java and TLC v1.7.4 at `~/.cache/tla/v1.7.4/tla2tools.jar` (the same jar `verify-assign-gate` uses; `check.sh`
checks its hash). If it is missing, ask the user to fetch it as that skill's SKILL.md describes. From the repo root
(about a minute; the reuse-window config takes ~45 s and ~1.2 GB):

```sh
sh server/verification/research-withdrawal/check.sh            # VERBOSE=1 also prints each caught mutant's path
npx vitest run server/__tests__/researchLedgerRestore.test.js server/__tests__/withdrawalLedger.test.js
```

A clean run ends `OK: rules hold, residuals pinned (NARROWED), every mutant caught` and exits 0. It runs four things:

- **The rules, in both passing configs** (both must pass):
  - `NoSessionsRestore.cfg`, with no `sessions.db` restore;
  - `SessionsRestoreOnly.cfg`, with the `sessions.db` restore on, the research restore off, and both assumptions
    below.
- **Each residual** (must still fail on `NoCaptureAfterWithdrawal`, with the trace shape above).
- **The reuse window:** `NoWithdrawalOfOthers` must hold there.
- **Sixteen mutants**, each removing one guard the model credits to the code (or, for the last, a stated assumption). Each must fail on that guard's rule,
  in a config where nothing else covers it.
  - **The four from before:** the key-row clause of `dueIntervals`, the research delete before the record, the
    copy's re-check, and capture only for a live interval.
  - **§C252's:**
    - the route's ledger write: alone, and together with the gap fill;
    - the gap fill alone;
    - the reapply at open;
    - the reapply in the cycle;
    - the write guard;
    - the loss re-check;
    - the id floor;
    - the ledger-only clause;
    - the start-time match;
    - ruling B's attribution (`Attributed`);
    - the copy-window assumption: not a code guard; it shows the assumption is load-bearing, so the runbook's
      pause of the research job matters.

`ResearchWithdrawal.cfg` puts both restores in the model: TLC finds the both-files residual on it.

Read every TLC result with the `/statechart` skill: it tells a violation as its shortest path in plain words, and on a
pass draws how the lifecycle moves between states.

## Reading a failure: real bug or modelling error?

- **`BROKEN: a rule fails (nosr|sronly)`**: a new path breaks the promise. Map each step of the path to the action
  table, then replay it on the real functions, as `researchLedgerRestore.test.js` does, before calling it a finding.
  A path that needs two server requests to interleave is a modelling error while the server stays synchronous (see
  "What is ONE step").
- **`residual ... no longer fails as pinned`**: someone edited the model. A code change alone cannot flip it, because
  the model is written by hand. If the restore path was changed on purpose, the model and this skill must say what
  closed the residual, and a test on the real code must show it.
- **`MUTANT MISSED`**: the model no longer depends on that guard, so the rule it protects is no longer tested. Fix the
  model; the tail of TLC's output is printed under the line. If every mutant "passes" with the same state count as
  the clean run, TLC loaded the wrong module file (it resolves the module from its working directory).

## When your change is intended: update the model

Change the action that names the code you changed, keep each action one indivisible step in the code, re-run
`check.sh`, and keep every mutant caught. A new process that writes either file needs its own actions. A new copy or
restore path needs its own action and a rule that it keeps the promise.

## Scope: what a pass covers, and what it does not

- **Covered:** every order of the actions above for one editor, two interval ids with up to two generations each,
  one copy of each file, crashes between the route's two commits and after any withdrawal-script commit, and a
  research file that opens late after a restart.
- **Not covered:**
  - retention (`research-retention.js`), apart from the ledger surviving it, which is tested in
    `researchRetentionScript.test.js`;
  - emptying the ledger at `CONSENT_RECORDS` (tested in `researchLedgerRestore.test.js`);
  - copy ageing (prune timing, the 7-day bound);
  - the byte scan and compaction (modelled as part of the record step);
  - exports (`research-exports/`);
  - several editors; more than one copy per file; the derived dataset; power loss.
- **Assumptions:**
  - the server is one synchronous process (above);
  - **no deletion run lands between a cron copy and its re-check.** `research-backup.sh` runs the withdrawal script,
    the copy and the re-check in sequence. Nothing locks against an admin's hand run of
    `research-withdrawal.js --write` or `research-restore.js` in those seconds, or an overlapping cycle.
    - If one did, the re-check would see nothing due and keep a copy holding an interval withdrawn just before it.
      That copy ages out within 7 days.
    - TLC finds the path as soon as the `~partial.has` guards on `ScriptStart` and `ResearchRestore` go, so the guard
      is the assumption, written down. A lock (`flock`) shared by the three would make it enforced.
  - **no `sessions.db` restore lands between a cycle's withdrawal run and its copy** (§C252, the `~scriptOk` guard on
    `SessionsRestore`).
    - Otherwise the copy's re-check reads the restored file before any reconcile, and could keep a copy holding a
      withdrawn interval's rows.
    - A research restore still purges those rows before they go live.
    - The `sessions.db` restore runbook pauses the research job for the restore, which makes this true. The
      `copy-window-assumption-off` mutant shows TLC finds the dirty copy without it.
  - **the gap and the reuse window** (residuals 2 and 3) are assumed closed in `SessionsRestoreOnly.cfg`
    (`GapAssumption`, `ReuseWindowOn = FALSE`). `check.sh` runs each one open as its own config.

## Coverage record

**Sync commit: `ae4c72280`** (§C252, 2026-12-03: the build at `1be1fb131`, the runbook at `888c6a681`, then the final review's fixes).
- **What changed:** the withdrawal ledger was built, and the model gained:
  - (id, generation) identity, the reconcile at open and in the cycle, and the write guard;
  - the loss re-check and ruling B, the id floor, and the ledger-only due clause;
  - two new rules.
- **Results:**
  - `check.sh` passes;
  - every residual is pinned with its trace shape;
  - sixteen mutants are caught, and each path was read by hand (`VERBOSE=1`);
  - the action table names the code;
  - the runbook's new steps fit the table: the pre-restore `research-withdrawal.js --write` run is a `ScriptStart`
    before `SessionsRestore`, which is what makes `GapAssumption` true in practice, and restoring the research file
    before the first start is `ResearchRestore`, then `OpenResearch`.
- **The final review's fixes:**
  - the server's open asks the same `ledgerRetired` rule as the cycle;
  - an empty ledger is never written;
  - two mutants added: ruling B, and the copy-window assumption;
  - the runbook pauses the research job.
- **Before it:** `a32ff553c` (§C271, 2026-11-30).

| Model part | Code (open it to check) |
|---|---|
| `Consent`, `WithdrawCommit`, `Capture`'s gate | `server/services/researchConsent.js` `recordDecision`, `withdraw`, `captureStateFor` (`latestAndLive`) |
| `RouteDelete` | `server/routes/research.js` consent handlers; `server/scripts/research-paper-consent.js`; `server/services/researchDeletion.js` `deleteIntervalRowsNow` (+ `researchConsent.withdrawalOf`) |
| `GapFill`, `Reapply*`, `Floor`, `Guard`, `LedgerOnly` | `server/lib/withdrawalLedger.js` `reconcileLedger`, `ledgerHolds`, `ledgerOnlyIntervals`; the table: `server/lib/researchSchema.js` step 4 |
| `OpenResearch`, `opened` | `server/services/researchDb.js` `attemptOpen`, `openAtBoot`, `openedSinceStart` |
| `Capture*`, `Lose*`, `ReCheck`, `Attributed` | `server/services/researchLog.js` `recordInner`, `writeEvent`, `lose`; `researchConsent.recordLoss`, `isIntervalLive`; `researchDb.openedSinceStart` (`Attributed`); `server/services/researchTicks.js` `openSession` / `writeSession`, `ingestTicks` / `writeBatch` |
| `Script*`, `DueFor` | `server/scripts/research-withdrawal.js` `dueIntervals`, `runWithdrawal` (`ledgerSteps`) |
| `ResearchCopyTake`/`Keep`/`Discard` | `scripts/research-backup.sh` (order: prune, withdrawal + retention, copy); `server/scripts/research-backup.js` `takeCopy`, `verifyCopy` |
| `SessionsCopy`, `SessionsRestore` | `scripts/backup-db.sh`; `docs/technical/backup-and-restore.md` "Restore runbook" |
| `ResearchRestore` | `server/scripts/research-restore.js` |

**Files** in `server/verification/research-withdrawal/`:
- `ResearchWithdrawal.tla`;
- `NoSessionsRestore.cfg` and `SessionsRestoreOnly.cfg`, which must pass;
- `ResearchWithdrawal.cfg`, with both restores (the residual);
- `check.sh`.

**The fix's own tests:** `server/__tests__/researchLedgerRestore.test.js` (on a pre-withdrawal copy) and
`server/__tests__/withdrawalLedger.test.js`. They replace the retired `researchSessionsRestore.test.js`.

Move the sync commit forward only after `check.sh` passes at the new commit and you have confirmed the action table
still names the code.

# §C252 Withdrawal Ledger Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a research withdrawal survives a `sessions.db` restore. A name-free ledger in the research file is
re-applied at the server's open of that file and in each research cycle, and the model check and runbook say so.

**Architecture:**

- **One shared module** `server/lib/withdrawalLedger.js` holds the reconcile:
  - gap fill (`sessions.db` → ledger);
  - reapply (ledger → `sessions.db`, exact id + start-time match);
  - the id floor (`sqlite_sequence`);
  - the write guard's lookup.
- **Two callers run the reconcile:** `researchDb.attemptOpen`, where a failed reconcile fails the open, and
  `runWithdrawal --write`.
- **Research writers** refuse a ledgered interval inside their own transaction.
- **`lose()`** records unattributed losses until the research file has opened once since start ([USER]'s ruling B).

**Tech Stack:** Node 22, better-sqlite3 13 (CJS under `server/`), vitest (ESM tests with `createRequire`), TLA+ / TLC
v1.7.4 (`server/verification/research-withdrawal/check.sh`).

**Spec:** `docs/superpowers/specs/2026-12-03-c252-withdrawal-ledger-design.md` (APPROVED 2026-12-03, §6 ruled B).
Section numbers below (§5.4 …) are the spec's.

## Global Constraints

- **Work on branch `fix/c252-withdrawal-ledger`.** One PR. Commit per task. Push and open the PR only after Task 8,
  and merge only on [USER]'s word.
- **No session reads research data** (CLAUDE.md § Purpose): no `research.db`, no `research_*` rows in a production
  `sessions.db`, no access logs or journal. Tests build their own temp files.
- **Red first:** every test is run and seen failing for the stated reason before its code is written.
- **Test files** are ESM: `import` vitest and node builtins, `createRequire(import.meta.url)` for server modules.
  Copy the header from `server/__tests__/researchWithdrawal.test.js`, setting `SESSIONS_DB_PATH` in a `mkdtemp` dir
  **before** any server require.
- **Run tests from the repo root:** `npx vitest run <file>`. The full suite is `npm test`. CI also runs
  `npm run lint`, `npm run format:check` and Playwright e2e.
- **The research handle reads integers as BigInt** (`defaultSafeIntegers(true)` in `attemptOpen` and
  `openResearch`). Every id or time read from the research file goes through `Number()` before it is compared,
  put in a `Set`, or bound against `sessions.db` values.
- **No log line names or counts a withdrawal, a reapply or the floor** (§5.9, §C269). Reports print interval ids,
  never row counts or keys.
- **The ledger table's name is `withdrawal_ledger`;** its columns are `interval_id`, `interval_started_at_ms`,
  `withdrawn_at_ms` (§5.1).
- **Verify skill order:** the fix commits come first. Then `verify-research-withdrawal`'s SKILL.md sync commit
  names the fix's last code sha. Call the item **NARROWED**, never fixed.
- **Never** `npm audit fix`. Never `git checkout`/`git stash` to restore a mutated file: use golden `cp` copies and
  `cmp`.

## Review Focus

1. **BigInt against number.** A research handle returns `1n`, and `sessions.db` returns `1`. Expected: the reapply
   and the gap fill still match. Pinned in Task 1, which runs the reconcile against a `defaultSafeIntegers(true)`
   research handle.
2. **No `sqlite_sequence` row for `research_consent`.** This happens when no consent was ever inserted, or after the
   consent step emptied the table. Expected: the floor inserts the row, and the next consent's id is above the
   floor. Pinned in Task 1.
3. **A renewed interval.** The latest row is a renewal carrying `interval_id`. Expected: the reapply touches only
   the starting row, and capture stops anyway. Pinned in Task 3.
4. **The reconcile run twice.** This can be a second open, a second cycle, or both after one restore. Expected: the
   second run fills, reapplies and raises nothing, and writes no byte. Pinned in Task 1 and Task 5.
5. **A withdrawal made by declining.** This is `recordDecision('declined')` during a live interval. Expected: the
   ledger row is written with the start row's times. Pinned in Task 2.

---

### Task 1: The ledger table and the shared reconcile module

**Files:**

- Modify: `server/lib/researchSchema.js` (add step 4; `RESEARCH_SCHEMA_VERSION = 4`)
- Create: `server/lib/withdrawalLedger.js`
- Test: `server/__tests__/withdrawalLedger.test.js` (new). Also update `server/__tests__/researchSchema.test.js`
  wherever it pins version 3 or the table list.

**Interfaces:**

- Produces: `withdrawalLedger.js` exports the following.

  ```js
  /** Whether the ledger holds this interval. research: a research.db handle. */
  ledgerHolds(research, intervalId: number, startedAtMs: number): boolean
  /** Gap fill, then reapply, then id floor (spec §5.3–§5.5). Writes only when write is true AND something changes. */
  reconcileLedger({ sessions, research, write: boolean }):
    { filled: number[], reapplied: number[], floor: number | null }   // ids ascending; floor = new seq, or null if unchanged
  /** Ledger interval ids with no research_consent row of that id at all (spec §5.5's ledger-only clause, minus the key test). */
  ledgerOnlyIntervals({ sessions, research }): number[]
  /** Deletes every ledger row; returns whether any was deleted (spec §5.8). */
  emptyLedger(research): boolean
  ```

  The schema step creates the table as spec §5.1 shows, without `STRICT`, keeping the
  `CHECK (interval_id >= 1)`. It adds `CHECK`s that both times are `> 0`.

- [ ] **Step 1: Write the failing tests** in `withdrawalLedger.test.js`. Build a `sessions` handle with
      `freshMigratedDb()` and a research handle with `ensureResearchSchema` on a temp file. Plant consent rows with
      plain `INSERT`s into `research_consent` (starting rows have `interval_id = id`). Tests:
  - `schema: user_version is 4 and withdrawal_ledger exists`;
  - `gap fill: a withdrawn starting row gets a ledger row with its id, given_at_ms and withdrawn_at_ms`;
  - `reapply: a live starting row with a matching (id, given_at_ms) ledger row gets withdrawn_at_ms = the ledger's value`;
  - `negative control: same id, different given_at_ms is not touched` (`withdrawn_at_ms` stays NULL;
    `reapplied` is `[]`);
  - `a renewal row is never touched; only the starting row is`;
  - `floor: sqlite_sequence for research_consent rises to max(editor_keys, ledger) and the next INSERT takes floor+1`;
  - `floor with no sqlite_sequence row inserts it` (Review Focus 2);
  - `BigInt research handle: the same three steps match with defaultSafeIntegers(true)` (Review Focus 1);
  - `write: false computes the same report and changes no byte of either file` (compare
    `fs.readFileSync` before and after, WAL included);
  - `a second write run reports [] / [] / null and changes no byte` (Review Focus 4);
  - `ledgerHolds is exact on (id, start)`;
  - `ledgerOnlyIntervals lists a ledger id with no consent row, and not one whose id has any row`;
  - `emptyLedger deletes all and returns true, then false`.

- [ ] **Step 2: Run** `npx vitest run server/__tests__/withdrawalLedger.test.js`. Expected: FAIL, because the
      module is not found.

- [ ] **Step 3: Add schema step 4** in `server/lib/researchSchema.js` and implement the four exports in
      `server/lib/withdrawalLedger.js`. Requirements:
  - **Research writes:** the gap fill's inserts go in one research transaction (`INSERT OR IGNORE`).
  - **`sessions.db` writes:** the reapply's `UPDATE … WHERE id = ? AND given_at_ms = ? AND withdrawn_at_ms IS NULL`
    and the floor's `sqlite_sequence` write go in one `.immediate()` `sessions.db` transaction.
  - **Each transaction is opened only when its list is non-empty,** or the floor rises.
  - **The floor is written** with `UPDATE sqlite_sequence SET seq = ? WHERE name = 'research_consent' AND seq < ?`,
    or with an `INSERT` when no row exists.
  - **File header:** state the module's role and that no log line is written here.

- [ ] **Step 4: Run** the new file and `npx vitest run server/__tests__/researchSchema.test.js`. Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git add server/lib/researchSchema.js server/lib/withdrawalLedger.js server/__tests__/withdrawalLedger.test.js server/__tests__/researchSchema.test.js
  git commit -m "feat(research): withdrawal_ledger table (schema 4) and the shared reconcile (§C252)"
  ```

---

### Task 2: Write the ledger row at the withdrawal

**Files:**

- Modify: `server/services/researchConsent.js` (add `withdrawalOf`)
- Modify: `server/services/researchDeletion.js` (`deleteIntervalRowsNow`)
- Test: `server/__tests__/researchDeletion.test.js`

**Interfaces:**

- Produces: `researchConsent.withdrawalOf(intervalId: number): { startedAtMs: number, withdrawnAtMs: number } | null`.
  It reads the interval's starting row, and returns null when the row is absent or not withdrawn. It throws on a
  failed read.
- `deleteIntervalRowsNow(intervalId)` keeps its signature and return shape. It reads the times through
  `withdrawalOf` and, when non-null, inserts the ledger row (`INSERT OR IGNORE`) as the **first** statement of its
  research transaction, so it is written even when the result is `no-key`.
- **This deviates from spec §5.2's mechanism, on purpose.** The spec has `withdraw`/`recordDecision` return the times
  and the three callers pass them. Reading them inside keeps the three callers (two routes,
  `research-paper-consent.js`) untouched, so none can drop the times. The behaviour is the same. Say so in the
  commit message.

- [ ] **Step 1: Write the failing tests** (added to `researchDeletion.test.js`, in its existing setup):
  - `the withdraw route's deletion writes a ledger row with the start row's given_at_ms and withdrawn_at_ms`;
  - `a decline during a live interval writes the ledger row too` (Review Focus 5);
  - `no key row: result.research is 'no-key' and the ledger row is still written`;
  - `called twice: one ledger row`;
  - `research file unavailable: nothing thrown, no ledger row, losses still deleted` (unchanged contract).

- [ ] **Step 2: Run** `npx vitest run server/__tests__/researchDeletion.test.js`. Expected: the new tests FAIL (no
      ledger row); the old ones pass.

- [ ] **Step 3: Implement** `withdrawalOf` and the ledger insert. Update `researchDeletion.js`'s header: the ledger
      row, why it comes first, and that a failed write is filled later (§5.3).

- [ ] **Step 4: Run** the file. Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git commit -am "feat(research): the immediate deletion writes the withdrawal's ledger row, even with no key (§C252)"
  ```

---

### Task 3: Reconcile at the server's open of the research file

**Files:**

- Modify: `server/services/researchDb.js` (`attemptOpen`, new `openedSinceStart`, `_reset`)
- Test: `server/__tests__/researchLedgerRestore.test.js` (new; **the fix's own test on a pre-withdrawal copy**)

**Interfaces:**

- Consumes: `reconcileLedger` (Task 1), `withdrawalOf` (Task 2).
- Produces:
  - **`researchDb.openedSinceStart(): boolean`**: true once `attemptOpen` has succeeded since the process started
    or since the last `_reset()` (a restart). It is also true whenever a `testDb` is set, which stands in for an
    open file, so tests that use `_setTestDb` keep attributed losses.
  - **`attemptOpen`'s order:** after `ensureResearchSchema` succeeds,
    `reconcileLedger({ sessions: researchConsent.getSessionsDb(), research: db, write: true })` runs inside the
    existing `try`.
    - A throw closes `db` and returns `fail('unavailable', err.code || err.name)`. That is not sticky, and nothing is
      logged.
    - Success sets the handle and the flag.

**Test file setup:** as `researchWithdrawal.test.js`: env first, `runAllMigrations()`, `resolveResearchDbPath()`.
Make the pre-withdrawal copy as `researchSessionsRestore.test.js` does:

1. consent;
2. `copy = live.serialize()`;
3. `researchConsent.withdraw` plus `deleteIntervalRowsNow`, which writes the ledger;
4. write `copy` to a temp file, open it, and `researchConsent._setTestDb(restored)`;
5. `researchDb._reset()`, standing for the restart.

- [ ] **Step 1: Write the failing tests:**
  - `at start: after openAtBoot, captureStateFor is not capturing, the starting row's withdrawn_at_ms equals the ledger's, and dueIntervals lists the interval`;
  - `a renewed interval in the copy: after openAtBoot, capture is off and only the starting row changed` (Review
    Focus 3);
  - `id floor: after openAtBoot the next recordDecision('consented') gets an id above every id in editor_keys and the ledger`;
  - `gap fill at open: a withdrawal whose ledger write failed (research write lock held by another connection at the time) is in the ledger after _reset() and the next open`;
  - `a reconcile that throws fails the open: getHandle throws RESEARCH_UNAVAILABLE, status().reason is 'unavailable', not sticky, no log line`.
    Make the `sessions.db` UPDATE throw, for example with a `BEFORE UPDATE` trigger on `research_consent` that
    raises.
  - `nothing to do: with an empty ledger and no withdrawn row, openAtBoot leaves sessions.db byte-identical`;
  - `openedSinceStart: false after _reset, true after a successful open, true with _setTestDb`.

- [ ] **Step 2: Run** `npx vitest run server/__tests__/researchLedgerRestore.test.js`. Expected: FAIL, with the
      restored interval still capturing.

- [ ] **Step 3: Implement** as in Interfaces. Update `researchDb.js`'s header: the reconcile and why a failed one
      fails the open (§5.4).

- [ ] **Step 4: Run** the file and `npx vitest run server/__tests__/researchDb.test.js`. Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git add server/services/researchDb.js server/__tests__/researchLedgerRestore.test.js
  git commit -m "feat(research): reconcile the withdrawal ledger when the server opens the research file (§C252)"
  ```

---

### Task 4: The write guard, the loss re-check and ruling B

**Files:**

- Modify: `server/services/researchLog.js` (`writeEvent`, `lose`)
- Modify: `server/services/researchTicks.js` (`consentingCaller`, `writeSession`, `writeBatch`, and their callers)
- Modify: `server/services/researchConsent.js` (add `isIntervalLive`)
- Test: `server/__tests__/researchLedgerRestore.test.js` (new `describe`s)

**Interfaces:**

- Consumes: `ledgerHolds` (Task 1), `openedSinceStart` (Task 3).
- Produces:
  - **`researchConsent.isIntervalLive(intervalId: number): boolean`**: the starting row exists and its
    `withdrawn_at_ms IS NULL`. It throws on a failed read.
  - **`writeEvent(intervalId, startedAtMs, row, items)`:** inside its transaction, before any key is read or
    minted, `ledgerHolds(db, intervalId, startedAtMs)` returns `{ status: 'skipped', reason: 'withdrawn' }`. It
    never throws for this. `recordInner` passes `capture.startedAtMs`, and `record`'s JSDoc gains `'withdrawn'`.
  - **`consentingCaller`** returns `{ userId, intervalId, startedAtMs }`. **`writeSession` and `writeBatch`** check
    `ledgerHolds` first in their transactions, and on a hit write nothing. Their callers then answer the existing
    `refusal()` / `notCapturing()`.
  - **`lose(err, ev, intervalId, fromResearchWrite)`:**
    - when `intervalId` is non-null, it first calls `isIntervalLive(intervalId)`;
    - `false` → return `{ status: 'skipped', reason: 'withdrawn' }`, with no loss row;
    - it throws, or `!researchDb.openedSinceStart()` → write the row through `recordLoss` with
      `intervalId: null, errorClass: 'consent-unknown'`, and do **not** set `consentFlag`;
    - otherwise → as today.
    - `noteFailure` is called as today.
    - `consentUnknown()` is unchanged.

**Setup for these tests:** the live file, a real user (`makeUser`), `consent`, then plant the ledger row
`(I, given_at_ms, now)` directly in the research file and `researchDb._reset()`. That is the exact state a restore
leaves (`sessions.db` says live, the ledger says withdrawn), with `userService` still on the live file.

- [ ] **Step 1: Write the failing tests:**
  - `write guard: record(saveEvent()) after the reset writes no event, no key, no loss row, and returns skipped/withdrawn`;
  - `loss re-check: another connection holds the research write lock; record() opens the file (which reapplies), its BEGIN IMMEDIATE fails busy: no loss row, skipped/withdrawn`.
    Hold the lock with `BEGIN IMMEDIATE` on a second connection to the research file, and release it in `finally`.
    This is the `lose(…, true)` path. The open still succeeds while the lock is held, because the schema is already
    at 4 and the file is already WAL, so the open writes nothing to the research file.
  - `ruling B: with the research file unopenable since start, a consenting editor's loss is a consent-unknown row with interval_id NULL, and consentLookupFailing() stays false`;
  - `ruling B, control: after one successful open, the same loss is attributed to the interval`;
  - `negative control: id reuse: an interval whose id matches a ledger row but whose given_at_ms differs captures normally (event written under its own key)`;
  - `ticks: openSession for a ledgered interval refuses, and ingestTicks writes nothing`.

- [ ] **Step 2: Run** the file. Expected: the new tests FAIL.

- [ ] **Step 3: Implement** as in Interfaces.

- [ ] **Step 4: Run** `npm test`. Expected: the new tests PASS.
  - Expected reds elsewhere: existing tests that assert an **attributed** loss row while the research file has
    never opened in that process (after `_reset()` with no successful open since).
  - Update each to ruling B (`consent-unknown`, `interval_id` NULL), unless it uses `_setTestDb`.
  - List every changed test by name in the commit message.
  - Any other red is a defect to fix, not to update.

- [ ] **Step 5: Commit**

  ```bash
  git commit -am "feat(research): ledger write guard, loss re-check, unattributed losses until the first open (§C252, ruling B)"
  ```

---

### Task 5: The research cycle: `research-withdrawal.js`

**Files:**

- Modify: `server/scripts/research-withdrawal.js` (`dueIntervals`, `runWithdrawal`, header)
- Modify: `server/__tests__/researchBoundary.test.js`: the `RESEARCH_SCRIPT_EXCEPTIONS` reason text only, now
  "finds withdrawn intervals, sets deletion_done_at_ms, re-applies ledgered withdrawals and raises the interval
  sequence (spec §5.15, §C252); computes no figure"
- Test: `server/__tests__/researchLedgerRestore.test.js`, `server/__tests__/researchWithdrawal.test.js`

**Interfaces:**

- Consumes: `reconcileLedger`, `ledgerOnlyIntervals`, `emptyLedger` (Task 1); `ensureResearchSchema`;
  `effectiveMs` and `CONSENT_RECORDS` from `server/lib/retentionDates.js`.
- **`dueIntervals(sessions, research)`** returns the old set plus `ledgerOnlyIntervals(...)` filtered to ids with a
  key row: one ascending list, numbers. `research-backup.js`'s re-check gets the clause through this function.
- **`runWithdrawal`'s order:**
  1. **on `--write`:**
     - `ensureResearchSchema(research)`; a non-ok result returns `{ ok: false, failed: 'schema' }`;
     - then, if `nowMs >= effectiveMs(CONSENT_RECORDS)`, `emptyLedger(research)`;
     - then `reconcileLedger({ write: true })`;
  2. **on a dry run:**
     - `reconcileLedger({ write: false })` when the ledger table exists;
     - with no table, a v3 file, `filled`/`reapplied` are computed as `[]`, and nothing is created;
  3. `dueIntervals` and the existing steps, unchanged.
- **The report** gains `filled: number[]`, `reapplied: number[]` and `ledger: 'emptied' | 'kept'`. Nothing else
  changes, and "nothing to do changes nothing" stays true.

- [ ] **Step 1: Write the failing tests:**
  - **In `researchLedgerRestore.test.js`:**
    - `in the cycle: pre-withdrawal copy, no server start: runWithdrawal --write on the copy reports the interval in reapplied, deletes its key, records done`;
    - `gap fill in the cycle: a withdrawal made while the research file was renamed away gets its ledger row on the next --write, after the file is renamed back`;
    - `ledger-only due: copy taken before the consent; withdrawal not done: --write deletes the key row and records the deletion; a second run finds nothing due`.
  - **In `researchWithdrawal.test.js`:**
    - `dry run reports filled/reapplied and changes no byte`;
    - `nothing to do: --write twice changes no byte of either file` (Review Focus 4);
    - `consent retention: at effectiveMs(CONSENT_RECORDS) --write empties the ledger (ledger: 'emptied'); at that minus 1 it is kept`;
    - `a v3 research file: --write brings it to version 4 before reconciling`.
  - **In `researchRetention.test.js`:** `a research file holding only withdrawal_ledger rows is not due for retention (anyResearchRow ignores the ledger)` (spec §5.8).

- [ ] **Step 2: Run** both files. Expected: the new tests FAIL.

- [ ] **Step 3: Implement.** Rewrite the header's THE ORDER, WHAT IS DUE and §5.22 paragraphs for the new steps.

- [ ] **Step 4: Run** both files and `researchRetention.test.js`, `researchBoundary.test.js`,
      `researchBackupNode.test.js` and `researchRestore.test.js`. Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git commit -am "feat(research-withdrawal): gap fill, reapply, id floor and ledger-only due each cycle; ledger emptied at CONSENT_RECORDS (§C252)"
  ```

---

### Task 6: A research restore keeps older copies restorable

**Files:**

- Modify: `server/scripts/research-backup.js` (`verifyCopy`, `RESEARCH_TABLES`)
- Modify: `server/scripts/research-restore.js` (header only, unless the test shows the staged run needs more)
- Test: `server/__tests__/researchRestore.test.js`

**Interfaces:**

- **`verifyCopy(file)`** accepts `1 <= user_version <= RESEARCH_SCHEMA_VERSION`, requiring the v3 table list. It
  also requires `withdrawal_ledger` when the version is ≥ 4. Return shape unchanged.
- **The staged copy reaches version 4** through `runWithdrawal --write` (Task 5), which the restore already runs on
  it.

- [ ] **Step 1: Write the failing tests:**
  - `a v3 copy verifies`;
  - `a v4 copy without withdrawal_ledger is refused 'tables'`;
  - `restoring a v3 copy yields a live file at version 4 whose ledger holds every withdrawal in the live sessions.db`.

- [ ] **Step 2: Run** `npx vitest run server/__tests__/researchRestore.test.js`. Expected: FAIL (`schema`).

- [ ] **Step 3: Implement** the `verifyCopy` change. Update `research-restore.js`'s header: the staged purge also
      gap-fills the ledger from the live `sessions.db`.

- [ ] **Step 4: Run** the file and `researchBackupNode.test.js`. Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git commit -am "feat(research-restore): older research copies stay restorable; the staged purge fills the ledger (§C252)"
  ```

---

### Task 7: The model, `check.sh`, and retiring the precondition test

**Files:**

- Modify: `server/verification/research-withdrawal/ResearchWithdrawal.tla`
- Modify: `server/verification/research-withdrawal/check.sh`
- Create or modify configs in that directory (names below)
- Delete: `server/__tests__/researchSessionsRestore.test.js`

**Decisions the encoding must honour** (spec §7.2; how to encode them is the implementer's):

- **Identity is (id, generation).**
  - `Consent(i)` may fire again after a restore returned `consent[i]` to `"none"`, and that starts a new
    generation.
  - The ghosts `withdrew` and `capturedAfter` are keyed by (id, generation). The key rows record which generation
    minted them.
- **New state:**
  - `ledger` in the research file and in `rcopy`;
  - `reconciled`, set FALSE by `SessionsRestore` (the restart) and TRUE by the server's open or by the script's
    reconcile;
  - `opened`, the server's handle since the restart, set only by the open;
  - `pending`, withdrawals whose second commit or cycle has not yet run.
- **New and changed actions:**
  - `RouteDelete` writes the ledger and clears `pending` for that interval;
  - a script step does the gap fill, reapply and floor, and clears `pending`;
  - `OpenResearch` is the server's reconcile: gap fill, reapply, floor; it sets `opened` and `reconciled`;
  - `Capture` needs a writer to have opened the file. A capture whose request performs the open, with the decision
    taken before it, writes only if the write guard passes;
  - `Lose` is unattributed (no ghost, no loss row for the interval) while `~opened`. It is skipped when the
    interval reads withdrawn after a same-step reapply;
  - `Consent` after a restore may not take an id at or below the floor once the floor has been applied;
  - `Due` gains the ledger-only clause.
- **Rules** (the four existing, plus two the new mutants need):
  - `QuiescentClean` gains the precondition `reconciled`;
  - **`NoKeyShared`:** no key row serves two generations;
  - **`NoWithdrawalOfOthers`:** reapply never marks withdrawn a generation that did not withdraw.
- **Configs:**

  | Config                          | `SessionsRestoreOn` | `ResearchRestoreOn` | Assumptions                                                                        | Must                                                                                                               |
  | ------------------------------- | ------------------- | ------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
  | `NoSessionsRestore.cfg` (kept)  | FALSE               | TRUE                | —                                                                                  | all rules hold                                                                                                     |
  | `SessionsRestoreOnly.cfg` (new) | TRUE                | FALSE               | `SessionsRestore` needs `pending = {}`; a `Consent` after a restore needs `opened` | all rules hold                                                                                                     |
  | residual: both files            | TRUE                | TRUE                | `pending = {}` assumption kept                                                     | `NoCaptureAfterWithdrawal` fails; trace names both `SessionsRestore` and `ResearchRestore`                         |
  | residual: the gap (§8.2)        | TRUE                | FALSE               | `pending` assumption off                                                           | `NoCaptureAfterWithdrawal` fails; trace has `WithdrawCommit`, then `SessionsRestore`, with no ledger write between |
  | the reuse window (§8.3)         | TRUE                | FALSE               | `Consent`-needs-`opened` off; checks `NoWithdrawalOfOthers` only                   | holds (the start-time match is what holds it)                                                                      |

- **Mutants** (in `check.sh`, each caught on its own rule, in a config where nothing else covers it):
  - route ledger write **and** gap fill removed together → `NoCaptureAfterWithdrawal`, `SessionsRestoreOnly`;
  - gap fill alone removed → `NoCaptureAfterWithdrawal`, `SessionsRestoreOnly` (path: crash between the commits,
    then a cycle);
  - reapply at open removed → `NoCaptureAfterWithdrawal`;
  - reapply in the cycle removed → `QuiescentClean` (path: the withdrawal's deletion not done, restore, script
    reconcile before any open);
  - write guard removed → `NoCaptureAfterWithdrawal` (path: capture in the request that opens);
  - id floor removed → `NoKeyShared`;
  - ledger-only clause removed → `QuiescentClean`;
  - start-time match removed (reapply by id only) → `NoWithdrawalOfOthers`, in the reuse-window config;
  - the existing four, kept.
- **`check.sh`** prints each config's verdict and, for each residual, its trace and the shape check.
  - It ends `OK: rules hold, residuals pinned (NARROWED), every mutant caught`.
  - The old "known finding still present" block goes.
  - Keep the jar hash pin and the run-from-the-mutant's-directory rule (its comment says why).
- **Runtime:** keep the whole `check.sh` under about 10 minutes on this box. If it is slower, cap the generation at
  2 and say so in a comment.

- [ ] **Step 1:** Copy the current `.tla` and `check.sh` to the scratchpad as goldens. Write the new configs and
      `check.sh` first, then run it against the **unchanged** model. Expected: `SessionsRestoreOnly` fails
      (`NoCaptureAfterWithdrawal`), which is today's finding. The mutant anchors are reported missing.

- [ ] **Step 2:** Change the model as above. Run `server/verification/research-withdrawal/check.sh`. Expected: exit
      0 and the OK line. Every mutant line says `caught`. Each residual trace passes its shape check.

- [ ] **Step 3:** For each new mutant, confirm by hand once that it fails for the stated path, not a different one.
      Read the trace, and record the path in the commit message.

- [ ] **Step 4:** `git rm server/__tests__/researchSessionsRestore.test.js`. Its own header says a fix brings its
      own test, which Tasks 3–5 did, and then it goes.

- [ ] **Step 5: Commit** (this commit's sha is "the fix sha" for Task 8's sync)

  ```bash
  git add server/verification/research-withdrawal/ && git rm -q server/__tests__/researchSessionsRestore.test.js
  git commit -m "test(verify-research-withdrawal): model the ledger; sessions.db restore alone now holds; both-files and gap residuals pinned (NARROWED) (§C252)"
  ```

---

### Task 8: The skill sync, documents, the register, and the PR

**Files:**

- Modify: `.claude/skills/verify-research-withdrawal/SKILL.md`
- Modify: `docs/technical/backup-and-restore.md`
- Modify: `docs/superpowers/specs/2026-11-03-served-version-and-event-log-design.md` (an `✏️ AMENDED 2026-12-03`
  note at §5.15 and §5.22, pointing to the §C252 spec)
- Modify: `docs/plans/2026-07-21-post-item17-followup-campaign.md` (edit by script only; it is not prettier-clean)

Steps:

- [ ] **Step 1: Sync the SKILL.md.** Update:
  - "Known finding" → "Residuals (NARROWED)": both files, and the gap;
  - "Does your change touch": add `server/lib/withdrawalLedger.js` and `server/lib/researchSchema.js`;
  - the action table: the new actions and the code each names;
  - the rules, including the restated `QuiescentClean`;
  - mutants;
  - **Coverage record:** sync commit = Task 7's sha.

  Commit it separately:

  ```bash
  git commit -m "docs(verify-research-withdrawal): sync commit <Task 7 sha> (§C252 ledger, NARROWED)" .claude/skills/verify-research-withdrawal/SKILL.md
  ```

- [ ] **Step 2: Update the runbook.**
  - **Drop:** "no tool does that for you".
  - **Say:**
    - the server re-applies the ledger when it opens the research file;
    - the cycle does it too;
    - the disaster path restores the research file with `research-restore.js`, service stopped, **before** the
      first start.
  - **Keep:** "only the newest copy" as [USER]'s rule.
  - **Add warnings** for both files restored from older copies, and for a restore inside the gap.

  Then add the spec amendment note.

- [ ] **Step 3: The register.**
  - **§C252's status line:** BUILT in this PR, NARROWED, with its residuals.
  - **A ⏭ entry**, in the style of the §C254 entry: what changed, ruling B, the tests, the model result.
  - **A new finding:** research rows of an interval consented after a `sessions.db` copy, and never withdrawn,
    outlive a restore with no consent row (spec §2 non-goal).

- [ ] **Step 4: Verify.**
  - `npm test` (read the summary line, not a pipe's exit code), `npm run lint`, `npm run format:check`,
    `npm run docs:check`;
  - `check.sh` once more;
  - `git status --porcelain` is clean apart from `logs/dev-journal.md`;
  - `cmp` the goldens: no stranded mutant.

- [ ] **Step 5: Run the verify skill.** Invoke `verify-research-withdrawal` and follow it.

- [ ] **Step 6: Push and open the PR.** Body:
  - what changed;
  - ruling B;
  - the tests, red first;
  - `check.sh`'s result;
  - NARROWED, and the residuals;
  - not deployed. The study cannot open until a consent text is approved anyway.

  Push and create:

  ```bash
  git push -u origin fix/c252-withdrawal-ledger && gh pr create --title "§C252: the withdrawal ledger (o12)" --body-file <scratch>/pr-body.md
  ```

  Merge, deploy and the dashboard roll for o12 wait for [USER].

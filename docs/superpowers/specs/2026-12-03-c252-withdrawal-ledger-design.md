# §C252: the withdrawal ledger — design

> **Status:** DRAFT, 2026-12-03. It becomes a frozen design record once [USER] approves it. Open work and its
> status live in the active register (§C252), never here.
>
> **Ruling it builds:** [USER], 2026-12-02 (register ⏭ 2026-12-02, the seven findings ruled; choice "ledger"):
> _"Keep a name-free record of each withdrawal (interval and time) in the research file, and re-apply it after a
> restore: at server start and in each research cycle."_ A design comes first. The fix brings its own test on a
> pre-withdrawal copy. Then the model's `SessionsRestore` is updated, the finding leaves `check.sh`, and
> `researchSessionsRestore.test.js`'s precondition test is retired. It must land before the study opens.

## 1. Intent

The consent text promises an editor that once they withdraw, nothing more is captured for them and their research
rows are deleted. Today that promise lives in one place only, `research_consent.withdrawn_at_ms` in `sessions.db`.
Restoring `sessions.db` from a copy taken before the withdrawal undoes it: the interval is live again, capture
resumes, and `research-withdrawal.js` no longer counts it due, so its key row stays.

`verify-research-withdrawal` pins this as its known finding. TLC's shortest path is Consent → SessionsCopy →
WithdrawCommit → SessionsRestore. `server/__tests__/researchSessionsRestore.test.js` replays its precondition on
the real consent functions. The restore runbook says so in prose (`docs/technical/backup-and-restore.md`, "Every
withdrawal made since that copy must be applied again … and no tool does that for you").

Nobody can consent yet (`APPROVED_CONSENT_TEXTS` is empty on `main`), so the finding is latent. It must be closed
before the study opens.

## 2. Goals, non-goals, anti-goals

**Goals**

- A withdrawal survives a `sessions.db` restore, provided the research file is newer than the withdrawal.
- After such a restore nothing is captured for the withdrawn interval, and its deletion becomes due again and runs.
- A new interval that reuses a restored id is never mistaken for the withdrawn one, in either direction. It is
  never refused, and it never writes under the old interval's key.
- The fix is proved on the real code by a test that restores a pre-withdrawal copy and runs the new step.

**Non-goals**

- **Both files restored from copies older than the withdrawal.** Neither file then knows of it. This is a stated
  limit (§8), and the runbook keeps a warning for it.
- **Research rows of an interval consented after the `sessions.db` copy and never withdrawn.** The restore loses
  that consent row, while its key and rows stay in the research file with no consent on record. That is a separate
  pre-existing gap: logged to the register, not built here. (§5.5 stops its id from being reused, so its rows can
  never mix with another editor's.)
- Changing which `sessions.db` copy the runbook allows into place ("only the newest copy"). That rule has other
  reasons (editing data) and stays [USER]'s.

**Anti-goals**: the fix fails, even if it technically works, if it:

- **names an editor in the research file:** no user id, name, email or editor key goes in the ledger;
- **refuses or withdraws a consenting editor who never withdrew:** this is the id-reuse trap, §5.5;
- **makes the server depend on the research file to boot or to record a decision:** consent must keep working
  while the research file is down, the reason it lives in `sessions.db` (`researchConsent.js` header);
- **puts a time on an editor's act in a log line** (§C269, B1 spec §7.14);
- **makes the backup job's every-cycle `--write` change anything when there is nothing to do.**

## 3. How it works today (what the change touches)

- **Consent** (`server/services/researchConsent.js`, `sessions.db`).
  - An interval is a starting `research_consent` row (`decision 'consented'`, `interval_id = id`) whose
    `given_at_ms` is its start.
  - `withdraw` sets `withdrawn_at_ms` once on that row. `recordDecision('declined')` during a live interval does
    the same and returns `withdrew`.
  - `research_consent.id` is `INTEGER PRIMARY KEY AUTOINCREMENT` (migration 055). Its sequence lives in
    `sqlite_sequence` inside the same file, so a restore rolls it back, and ids issued after the copy are issued
    again.
  - `captureStateFor` returns `{ capturing, intervalId, startedAtMs }`.
- **The immediate deletion.**
  - `researchDeletion.deleteIntervalRowsNow(intervalId)` deletes the interval's research rows by its key, then its
    loss rows. It returns `no-key` before anything else when there is no key row, and the key row stays.
  - Three callers: the withdraw route, decline-while-live on `POST /consent`, and `research-paper-consent.js`.
- **Completing the deletion.**
  - `research-withdrawal.js` (`dueIntervals`, `runWithdrawal`) deletes loss rows, research rows and the key, then
    compacts, byte-scans for the deleted keys, empties exports and records `deletion_done_at_ms`.
  - `research-backup.sh` runs it with `--write` every cycle, before the copy.
  - A dry run opens `sessions.db` read-only. Nothing due means nothing changes at all.
- **The research file** (`server/services/researchDb.js`).
  - `attemptOpen` runs `ensureResearchSchema` (`server/lib/researchSchema.js`, `user_version`-stepped
    `STEPS`, version 3), then sets the handle.
  - `openAtBoot` runs it once at start, after migrations and before `app.listen`.
  - `getHandle` reopens lazily inside requests (60 s retry) and logs nothing. `peekHandle`, which the tick paths
    use, never opens.
- **Research writes that name an interval.**
  - `researchLog.writeEvent` (via `record` → `recordInner`, after `captureStateFor`);
  - `researchTicks.writeSession` (via `openSession`) and `writeBatch` (via `ingestTicks`);
  - `researchLog.ensureKey` (at `started`).

  `writeEvent` and `writeSession` mint the key when it is missing. Every key lookup is by bare `interval_id`
  (`editor_keys.interval_id UNIQUE`).

- **A research restore.**
  - `research-restore.js` stages a copy, runs `runWithdrawal` and `runRetention` on the staged file, then swaps it
    in.
  - `research-backup.js` `verifyCopy` requires `user_version === RESEARCH_SCHEMA_VERSION` and every table in
    `RESEARCH_TABLES`.
- **Retention** (`research-retention.js`) deletes every table in `RESEARCH_ROW_TABLES`
  (`server/scripts/lib/researchAdmin.js`). `anyResearchRow` over those tables decides whether it is due.
- **The model** (`server/verification/research-withdrawal/ResearchWithdrawal.tla`) and `check.sh`.
  - `NoSessionsRestore.cfg` is the passing config. With the restore on, `QuiescentClean` and
    `NoCaptureAfterWithdrawal` are pinned as findings.
  - Four mutants.

## 4. Approaches

1. **A ledger in the research file, re-applied into `sessions.db` (CHOSEN, [USER]'s ruling).**
   - Each file holds a copy of every withdrawal, and each heals the other: the ledger refills `sessions.db` after
     its restore, and `sessions.db` refills the ledger after a research restore.
   - Only restoring both files from copies older than the withdrawal loses it.
   - The record duplicates facts `sessions.db` already holds (an interval id and two times), so no new category of
     data enters the research file.
2. **A runbook step only.** The operator re-applies withdrawals by hand after a restore. This is what the runbook
   says today, and it is the finding: the step needs the very facts the restore just destroyed.
3. **A third file holding withdrawals, beside both.** It would survive either restore. It is outside the ruling
   ("in the research file"), it is one more file to back up, purge and restore, and it fails the same way if
   restored with the others.

## 5. The design

### 5.1 The ledger table

Research schema step 4 (`RESEARCH_SCHEMA_VERSION = 4`):

```sql
CREATE TABLE IF NOT EXISTS withdrawal_ledger (
  interval_id             INTEGER NOT NULL CHECK (interval_id >= 1),  -- the starting row's research_consent.id
  interval_started_at_ms  INTEGER NOT NULL,   -- that row's given_at_ms
  withdrawn_at_ms         INTEGER NOT NULL,   -- that row's withdrawn_at_ms
  PRIMARY KEY (interval_id, interval_started_at_ms)
);  -- the other research tables' style: no STRICT, CHECKs where a value has a shape
```

Nothing else: no user id, no key, no text version.

- The start time is what tells two intervals that share an id apart (§3: a restore issues ids again).
- `withdrawn_at_ms` is the time put back on reapply.
- A pair can collide only for the same id issued in the same millisecond.

### 5.2 Writing it at the withdrawal

The ledger row is inserted inside `deleteIntervalRowsNow`'s research transaction, **before** the key lookup, so it
is written even when there is no key row. The function gains the interval's start and withdrawal times:

- `withdraw` returns `{ withdrawn, intervalId, startedAtMs, withdrawnAtMs }`;
- `recordDecision`'s `withdrew` outcome returns both times;
- the three callers pass them through.

`INSERT OR IGNORE` on the key makes a repeat harmless. It stays best-effort, as now: it never throws and never
changes a response. When the research file is down, nothing is written, and the gap fill (§5.3) writes it later.

### 5.3 Gap fill: `sessions.db` → ledger

`runWithdrawal --write`, before computing what is due, inserts a ledger row for every starting row in `sessions.db`
with `withdrawn_at_ms` set and no ledger row for its `(id, given_at_ms)`. This covers a withdrawal made while the
research file was down, a crash between the two commits, and any future writer.

`research-restore.js` runs `runWithdrawal` on the staged copy, so a restored research file gets every withdrawal
made since its copy from the live `sessions.db`.

### 5.4 Reapply: ledger → `sessions.db`

For every ledger row whose starting row exists with the same `id` **and** `given_at_ms`, and has
`withdrawn_at_ms IS NULL`: set `withdrawn_at_ms` to the ledger's value. Nothing else in `sessions.db` changes.

- `deletion_done_at_ms` is already NULL on such a row, since a deletion only follows a withdrawal.
- The interval then reads as withdrawn, `captureStateFor` stops capture, and `dueIntervals` counts it due, so the
  next run deletes whatever the research file holds for it.

It runs in two places, through one shared helper:

- **`researchDb.attemptOpen`**, after `ensureResearchSchema` and before the handle is set. This covers
  `openAtBoot`, which runs before `listen`, so after a restore and restart the reapply lands before any request.
  It also covers every lazy reopen and a file replaced under the handle.
  - **A reapply that fails, fails the open** with reason `unavailable`. It is not sticky, the 60 s retry applies,
    and nothing is logged in requests. `openAtBoot` logs as it does now.
  - So an open handle always means the ledger has been applied since it opened. The tick paths rely on that
    (§5.7).
- **`runWithdrawal --write`**, after the gap fill and before `dueIntervals`, in each research cycle as ruled.

**It writes only when something changes.** The helper reads first and issues an `UPDATE` only for matching rows.
The reopen path runs inside requests, which may hold `sessions.db` locks on other connections, so the common case
must never take the `sessions.db` write lock.

A dry run of `research-withdrawal.js` computes what it would fill and reapply and reports those interval ids
without writing.

The editor's own page reads `withdrawn` after a reapply, even if they withdrew by declining, because the restore
lost the `declined` row. That is accepted.

### 5.5 The id floor: a restored `sessions.db` never issues an id the research file has seen

`editor_keys` is keyed on the bare interval id, so a reused id is not only a reapply hazard. After a restore, a new
consenter given an old interval's id would get `exists` from `ensureKey` and write under the old interval's key.
Start-time matching cannot stop that.

So wherever the reapply runs (§5.4, both places), the same step raises `research_consent`'s AUTOINCREMENT sequence
to at least the highest interval id the research file knows, over `editor_keys` and `withdrawal_ledger`.

- It writes `sqlite_sequence`, inserting the row if absent, and only when it raises it.
- Once it has run, no id the research file has seen is issued again.
- It needs nothing from the editor and stores nothing new.

**Ledger-only due.** `dueIntervals` gains one clause: a ledger interval is due when **no** `research_consent` row
has its id **and** the research file still holds a key row for it. This is the case of a copy taken before the
consent itself, restored after a withdrawal whose deletion had not completed.

- The id floor means no new row can take that id, so the key row can only be the withdrawn interval's.
- The key clause makes the clause idempotent: once the key is deleted it is never due again.
- When a row with that id exists with a different start time, the clause does not fire, because the key cannot be
  attributed safely. That case exists only in the window in §8.

`runWithdrawal` handles such an interval as it does any other. Its `UPDATE … deletion_done_at_ms` matches no row,
and the `research_deletions` row is still written.

### 5.6 Case table

For an interval X, by the state of the `sessions.db` copy restored and what happened after it:

| Copy holds X as                   | After the copy, X was                                      | Research file holds X's key | What happens                                                |
| --------------------------------- | ---------------------------------------------------------- | --------------------------- | ----------------------------------------------------------- |
| live                              | withdrawn, deletion done                                   | no                          | Reapply sets withdrawn → due → run records done, verified 0 |
| live                              | withdrawn, not done                                        | yes                         | Reapply → due → full deletion                               |
| withdrawn, not done               | (anything)                                                 | either                      | Already due today; unchanged                                |
| withdrawn, done                   | (anything)                                                 | yes                         | Already due today (key-row clause); unchanged               |
| absent (consented after the copy) | withdrawn, done                                            | no                          | Nothing to do; id floor stops reuse                         |
| absent                            | withdrawn, not done                                        | yes                         | Ledger-only due (§5.5) → key and rows deleted               |
| absent                            | live, never withdrawn                                      | yes                         | Non-goal (§2): logged. Id floor stops reuse, so no mixing   |
| any                               | a new consent took a reused id **before** the id floor ran | maybe                       | Residual window (§8)                                        |

### 5.7 The write guard

Every research write that names an interval checks the ledger for `(intervalId, startedAtMs)` inside its own
transaction. A hit writes nothing.

- **`writeEvent`** returns `{ status: 'skipped', reason: 'withdrawn' }`. It must return, never throw: a throw
  becomes `lose(…, true)`, which writes an attributed loss row and marks the handle failed.
- **`writeSession` and `writeBatch`** return their existing refusal (`refusal()` / `notCapturing()`).
  `consentingCaller` gains `startedAtMs`.
- **`ensureKey`** is exempt. It runs only for a brand-new interval (`started`), whose start time is new by
  construction.

Why it is needed despite the reapply at open: `recordInner` decides capture (`captureStateFor`) **before**
`writeEvent` calls `getHandle`, and that call may be the one that opens the file and reapplies. In that single
synchronous request the decision is stale. The guard turns that write into nothing. The tick paths use
`peekHandle`, so they can only see a file already opened and reapplied. The guard there is for uniformity, so one
helper and one rule cover every writer.

### 5.8 Restore, backup and retention

- **A research restore** inherits the gap fill through its staged `runWithdrawal` (§5.3).
  - **A v3 copy stays restorable:** `verifyCopy` accepts a version up to the current one, and `research-restore.js`
    brings the staged file up to the current schema before the purge. _(My call. Before the study opens, the
    copies hold no rows, but refusing them would be a trap later.)_
  - `RESEARCH_TABLES` gains the ledger for current-version copies.
- **Research copies** carry the ledger, because it is in the file.
- **Retention leaves the ledger.** It is not added to `RESEARCH_ROW_TABLES`, so `anyResearchRow` does not count
  it. Otherwise retention would stay due forever on a file that holds only ledger rows.
  - _(My call.)_ The ledger is a copy of a consent fact, not research data. It lives as long as the consent record
    it mirrors, which outlives the research rows (§5.14, A3), and goes when that record goes.
- **Exports** name no ledger table, and nothing exports it.

### 5.9 What is logged and reported

- **The server logs nothing about the ledger, a reapply or the id floor.** A line would say a withdrawal exists, and
  a line inside a request would date it (§C269).
- **`research-withdrawal.js`'s JSON report** gains `filled` and `reapplied` (interval ids, as `due` already lists),
  never a count of rows and never a key.

## 6. The open question for [USER]

**After a `sessions.db` restore, if the research file cannot be opened at start, what happens to a withdrawn
editor's activity until it opens?**

The reapply's source is unreadable, so the restored row still reads live. The write guard and the reapply cannot
run. Every capture write fails over to `lose()`, which writes a content-free loss row attributed to the interval:
the book, chapter, module, event type and day of an editor who withdrew.

- When the file returns, the reapply makes the interval due, and the withdrawal script deletes those loss rows.
- The model counts such a row as capture after withdrawal (its `Lose` action).

- **A. Accept it, as a stated window (NARROWED).** The loss rows exist only while the research file is down after a
  restore, and they are deleted when it returns. No code beyond the design above. Cost: for that window the promise
  is kept late, not at once.
- **B. Until the research file has been opened once since the server started, a loss is recorded without an
  interval** (`interval_id NULL`, a new error class `ledger-unread`), like today's `consent-unknown` rows. One check
  in `lose()`, against a flag `researchDb` sets on its first successful open.
  - This closes the window: no row is ever attributed to a possibly withdrawn interval.
  - Cost: during any research outage that starts at boot, restore or not, lost events are counted unattributed, so
    per-interval loss counts undercount for that time.

**My pick: B.** It keeps the promise without exception, it costs a little loss accounting only during a rare
outage, and the model can then hold `NoCaptureAfterWithdrawal` with the `sessions.db` restore on.

## 7. Verification

### 7.1 The fix's own test (red first)

A new test file restores a pre-withdrawal copy and runs the new steps on real files.

- `researchDb` must be driven through `testPaths`, never `testDb`: `getHandle` returns `testDb` first and would
  never run the reconcile.

It asserts values (the starting row's `withdrawn_at_ms`, the due list, the key row's absence), not just a status.

| Case                           | What it shows                                                                                                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **At start**                   | Live `sessions.db` = pre-withdrawal copy; research file holds the ledger row. After `openAtBoot`, `captureStateFor` is not capturing, the row carries the ledger's withdrawal time, and the interval is due |
| **In the cycle**               | The same copy with no server start. `runWithdrawal --write` reports it reapplied, deletes the key, and records done                                                                                         |
| **Gap fill**                   | A withdrawal made with the research file absent leaves no ledger row; the next `runWithdrawal --write` writes it                                                                                            |
| **Negative control: id reuse** | After the restore, a new interval with the same id and a different start still captures. The reapply does not touch it, and its key is its own                                                              |
| **Id floor**                   | After the reconcile, the next consent's id is above every id the research file knows                                                                                                                        |
| **Ledger-only due**            | The copy predates the consent; withdrawal not done. The key row is deleted, and a second run finds nothing due                                                                                              |
| **Write guard**                | Capture decided before the open that reapplies: `writeEvent` writes nothing and records no loss                                                                                                             |
| **Nothing to do**              | Empty ledger, no withdrawn row: `runWithdrawal --write` changes no byte of either file, and the server's reconcile issues no write                                                                          |
| **Open question**              | Whichever way §6 is ruled, its behaviour                                                                                                                                                                    |

`researchSessionsRestore.test.js` is retired in the same PR: its header says a fix must bring its own test, and
then it goes.

### 7.2 The model and `check.sh`

`ResearchWithdrawal.tla` gains:

- the ledger, in the research file and in `rcopy`;
- the route's ledger write, inside `RouteDelete`, the second commit after `WithdrawCommit`;
- the gap fill and reapply, as script steps;
- the reapply at open, as a server step after a restore;
- the write guard on `Capture`;
- the id floor and ledger-only due.

`SessionsRestore` is rewritten to match: the restore, then a restart whose open reapplies. Acceptance:

- **Interval identity is id plus generation.** Today `withdrew` is keyed by id, and `Consent(i)` can fire again
  after a restore to `"none"`, so the model already contains id reuse and would report a reused id as capture
  after withdrawal. Green means nothing until the ghost tells a withdrawn interval from a later one with its id.
- **The rules hold with the `sessions.db` restore on and the research restore off.** This is the new passing
  config, beside `NoSessionsRestore.cfg`.
- **The residual is pinned, not dropped.** With both restores on, TLC still finds a path, and it must be the
  both-files path (its trace names both `SessionsRestore` and `ResearchRestore`). `check.sh` asserts that, and the
  skill calls the item **NARROWED**, never fixed.
- **Every new guard has a mutant that is caught in a config where nothing else covers it.** The reapply-at-open and
  the write guard back each other, and so do the route's ledger write and the gap fill. Mutate each pair together,
  and give each lone guard a config where its partner cannot cover. The other mutants are the id floor, the
  ledger-only clause and the start-time match.

`verify-research-withdrawal`'s SKILL.md is synced to the fix commit (fix first, then the sync commit naming that
sha).

### 7.3 The rest

`npm test` from the repo root, lint and `format:check`, and `docs:check`. The CI e2e job is not affected (no page
changes), but the PR waits for it.

## 8. Residuals (the item is NARROWED, not fixed)

1. **Both files restored from copies older than the withdrawal.** Neither holds it. Copies are taken every 6 h, so
   a disaster restore of both loses withdrawals from up to the last cycle. The runbook keeps a plain warning for
   this case.
2. **The id-reuse window.** The research file is unreadable at start after a `sessions.db` restore, and someone
   consents before it opens. That new interval can take an id the research file has seen. If that id's key row
   still exists (a consent made after the copy, §2's non-goal), the two would share a key. The ledger-only clause
   holds off. Rare, and named here.
3. Whatever §6 leaves, if [USER] rules A.

## 9. Documents changed in the same PR

- **`docs/technical/backup-and-restore.md`:**
  - the restore runbook drops "no tool does that for you" and says what the server does at start and what the
    cycle does;
  - it keeps "only the newest copy" as [USER]'s rule and adds the both-files warning (§8.1).
- **Script headers:** `research-withdrawal.js` (§5.22: it may now also set `withdrawn_at_ms` by reapply, and raise
  the sequence), `researchDeletion.js`, `researchDb.js`, `research-restore.js`.
- **Spec:** an `✏️ AMENDED 2026-12-03` note in `2026-11-03-served-version-and-event-log-design.md` at §5.15 and
  §5.22. That spec is frozen, so the note says what changed and points here.
- **The register:** §C252's status line and a ⏭ entry, and the non-goal of §2 logged as a new finding. Then the
  dashboard row o12, after the merge.

## 10. Left to the builder

- The ledger's exact DDL style and where the shared helper lives. A `server/lib/` module taking both handles is
  suggested; check it against the §5.22 boundary scans in `researchBoundary.test.js`, which pin which files may
  name `research_consent`.
- How `runWithdrawal`'s early return and dry-run read-only open change to let the gap fill and reapply run on
  `--write` only, keeping "nothing to do changes nothing" true.
- The exact refusal statuses on the tick paths.
- The model's encoding of identity, the restart and the configs, within §7.2's acceptance.

## 11. Calls made in this design (for [USER] to check)

1. **The id floor and ledger-only due (§5.5).** They were not in the short design. Without them a reused id can
   inherit an old interval's key.
2. **A failed reapply fails the open (§5.4).** An open handle then always means the ledger was applied.
3. **The ledger outlives retention (§5.8).** It mirrors the consent record, not the research rows.
4. **A v3 research copy stays restorable (§5.8).**
5. **The server logs nothing about the ledger (§5.9).**
6. **An editor who declined reads `withdrawn` after a reapply (§5.4).**

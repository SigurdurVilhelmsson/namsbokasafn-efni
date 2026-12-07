# Decision: the paid-AI ceiling CAP_USD rises from USD 100 to USD 150 for §C292's five-segment Fable re-request, on the run's branch only, and returns to USD 100 after the run

- **Date:** 2026-12-07
- **Status:** Superseded by `docs/decisions/2026-12-07-cap-usd-back-to-100-after-c292-run.md` (`CAP_USD` back to USD 100 after the run)
- **Context owners:** [USER] (ruled in chat on 2026-12-07, choosing option (a) of Q2 in the register's 2026-12-06
  overnight ⏸ block, which was Claude's recommendation); [CODE] measured the ledgers and the arithmetic below
- **Supersedes:** `docs/decisions/2026-11-24-cap-usd-back-to-100-after-fable-run.md`
- **Related:**
  - `tools/ai-review/config.js` (`CAP_USD`, the enforceable value) and `tools/__tests__/ai-review-config.test.js`,
    which pins it;
  - `tools/ai-review/ledger.js` (`reserve`, which applies the ceiling);
  - `experiments/fable-editor-trial/run-trial.mjs` (`--cap-usd`, which may not exceed `CAP_USD`);
  - `docs/superpowers/specs/2026-12-05-c292-fable-segment-rerequest-design.md` (§C292's design; its §2 costed the
    run against the trial's USD 40 run cap, without the ledger);
  - `docs/decisions/2026-11-24-cap-usd-raised-to-250-for-fable-run.md` and the record this supersedes (the
    precedent: a raise for one run, then a return);
  - the active register's §C292 and its 2026-12-06 overnight ⏸ block (Q2), which own what happens next.

> **FROZEN EVIDENCE — banner-dated 2026-12-07.** This record is *evidence*, never status.
> It describes what was decided on that date and why. **If it disagrees with the active
> register in `docs/plans/`, the register wins** — this file is dated, the register is live.
> Do not sync it, do not update it, do not edit it. Supersede it instead.

## Question

§C292 re-requests five Fable segments with the ruled title wording (the chapter 11 title; the titles of 10.6 and
18.12 and the chapter-outline lines that repeat them). It runs through the Fable editor trial's runner, whose
spend ledger is `ledger.jsonl` in the trial's records directory outside the repository. That ledger already holds
more than `CAP_USD`, so `reserve` refuses the run's first reservation: it adds the request's worst case to
everything committed and refuses any total above the ceiling.

How should the run get room to spend? At stake: whether the trial's ledger stays one history, whether the ceiling
of every other ledger moves, and whether `main` ever carries a raised value.

## Decision

`CAP_USD` becomes USD 150 on the run's branch (`content/c292-rerequest-2026-12-07`) only, for §C292's paid run,
which uses `--cap-usd 150`. It returns to USD 100 in its own commit on the same branch as soon as the run ends,
whether the run succeeds or fails, and before the branch is offered for merging. `main` never carries USD 150.

## Reasoning

### The ledgers, measured 2026-12-07 (read-only, with the harness's own `summarizeLedger`)

- The trial's ledger: 75 lines, USD 135.21 settled, nothing open, unchanged since the whole-book run of 2026-11-24.
- The book's AI-review ledger, `books/efnafraedi-2e/ai-review/ledger.jsonl`: 573 lines, USD 77.99 settled,
  nothing open.
- `reserve` (`tools/ai-review/ledger.js`) compares committed spend plus the new reservation with the cap, and
  `run-trial.mjs` refuses a `--cap-usd` above `CAP_USD`. Both were read on this date.

### USD 150 is a ceiling, not new spend

- The runner's free dry runs on 2026-12-06 put the five segments' interactive worst case at USD 13.06: chapter 10,
  two requests, USD 5.32; chapter 11, one request, USD 2.57; chapter 18, two requests, USD 5.17. Each request
  reserves its worst case before it is sent and settles its real cost afterwards.
- USD 150 less USD 135.21 leaves USD 14.79, which covers even the sum of all five worst cases. The 2026-12-06 ⏸
  block puts the measured cost of one try of each segment at about USD 0.45, from the first run's records.
- The money [USER] authorized for §C292's re-buy (at most USD 100, on 2026-12-06) is a separate limit. This record
  does not change it.

### One ledger history

The raise keeps the trial's records and ledger as one history. `promote.mjs` reads the run from the same records
directory as the whole-book runs, and the ceiling keeps capping a running total, which is what it was set to do.

### Branch-only, unlike the precedent

On 2026-11-24 the raise reached `main` in PR #805 and returned in PR #811 the same day, so `main` carried USD 250
for most of that day. While a raise stands it lifts the ceiling of every ledger, not only the trial's: the 2026-12-06
⏸ block named this as (a)'s cost, since the book's AI-review ledger could then commit up to USD 150. [USER]'s
standing word for this work is no merges to `main` unless asked, so this raise exists only on the run's branch.
Every checkout of `main` keeps USD 100 throughout. Only a process run from the run's branch sees USD 150.

## Consequences

- The run's branch carries two commits around the run: this raise, with the pinned test, and a return to USD 100,
  with a record that supersedes this one. The return lands even if the run fails or stops early.
- If the branch were merged with the raise and without the return, `main` would carry USD 150 for every ledger.
  That is why the return must land before the branch is offered for merging.
- Nothing is foreclosed. The return restores the state of 2026-11-24's second record.
- The run, its promotion, the openings count, the re-cut and the deploy are tracked in the register's §C292, not
  here.

## Alternatives considered

1. **A new records directory, so a new, empty ledger (the ⏸ block's option (b)).** No code change. Rejected: it
   restarts a cap meant as a running total, and `promote.mjs` would then read this run from a second records
   directory, which splits the trial's history.
2. **Raise on `main`, as on 2026-11-24.** Rejected: `main` would carry USD 150 for every ledger while the raise
   stood, and merging to `main` needs [USER]'s word.
3. **A larger raise, or leaving it raised after the run.** Rejected: USD 150 already covers every worst case with
   margin, and a standing raise lifts the ceiling for every other use with no planned run to justify it.
4. **Not running §C292.** Rejected: [USER] authorized the re-buy on 2026-12-06 and chose this route on 2026-12-07.

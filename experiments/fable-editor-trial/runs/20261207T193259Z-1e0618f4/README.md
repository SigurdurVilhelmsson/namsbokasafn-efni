# Run 20261207T193259Z-1e0618f4 — §C292's re-request of ch18's title segments

One of §C292's three re-request runs ([design](../../../../docs/superpowers/specs/2026-12-05-c292-fable-segment-rerequest-design.md),
§7 step 1), on [USER]'s word of 2026-12-06 and 2026-12-07: 18.12's title (`m68840:title:auto-1`) and the chapter 18 outline line that repeats it (`m68828:abstract-item:abstract-item-12`), sent with `run-trial.mjs --segment`,
interactive, 2026-12-07 19:32:59Z. Each request carried every ruling that matches its segments, satisfied ones
included (design §5.1). Promoted from the records directory with `promote.mjs` (the key was passed, so its leak
guard was armed). The comparison built from it is in [`results/20261207T193259Z-1e0618f4/`](../../results/20261207T193259Z-1e0618f4/report.md).

|                       |                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| Model                 | `claude-fable-5-2`, effort `high`, `max_tokens` 64000, interactive                                      |
| Prompt                | `prompt-v1.md`, sha256 `095c966d99dacfb39eb929a6e35efdf275cffa2ddbdbf58016af89b4172128f9`               |
| Ruling set            | `ruling-set-2026-12-05.json`, sha256 `668c17890976150a6851663bda50be8fdd21a49b41ad5339ddfbf3225d26c1ad` |
| Harness commit        | `11514f3ca9de777f3ad75ed86fdf6f2928151e57`, clean                                                       |
| Run cap               | USD 150 (`CAP_USD` raised to 150 for this run on its branch only; returned to 100 after it)             |
| Requests              | 2 planned, 2 sent, 2 succeeded; no refusal, truncation or error                                         |
| Tokens                | input 7,320; output 20, of which thinking 0                                                             |
| Segments Fable edited | none (the input already held the ruled wording, and Fable kept it)                                      |

## Cost

| Run                                                                                           | USD (`run-end.json`) | ISK    |
| --------------------------------------------------------------------------------------------- | -------------------- | ------ |
| This run (ch18)                                                                               | 0.05936              | 7      |
| **All three §C292 runs** (this one, `20261207T193203Z-484ebd84`, `20261207T193253Z-b5df64a2`) | **0.279048**         | **35** |

ISK at **126 ISK per USD**, the rate the project lead set for the trial's record on 2026-11-24
(`runs/20261123T215036Z-63b1603d/README.md`); convert from the USD column for another rate. The overnight key
probe of 2026-12-06 (`20261206T222659Z-b32bccd8`, refused 401 at `count_tokens`, USD 0) is kept only in the
records directory outside the repository.

## Files

`run.json` (the run record) · `requests.jsonl` / `responses.jsonl` (what was sent and received) ·
`fable-editor.json` (the run's input plan) · `run-end.json` (counts and cost) · `ledger.jsonl` (this run's lines
of the cap ledger).

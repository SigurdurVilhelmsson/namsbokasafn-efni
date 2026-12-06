# §C140 '6' PR-B step 8: [USER]'s figure verdicts, 2026-10-07 and 2026-10-08

> **Frozen evidence, copied 2026-12-06.** Byte for byte from the off-repo exports under
> `~/.cache/namsbokasafn-audit/c140-v6/pr-b/review/`, on [USER]'s answer to the sidecar-labels design
> (§C295 blocker 9), after every note was read for anything not to publish and none was found. This
> file states no status; the active register owns it.

## What the files are

[USER]'s verdict on each chemistry figure of the step-8 review page: one JSON file per figure
basename, `{ "at", "choice", "note" }`, all three strings and nothing else.

- `at`: when [USER] saved the verdict (UTC).
- `choice`: `fine`, `fix-wording`, `keep-june` or `other`.
- `note`: [USER]'s free text, in Icelandic and English. Most `fine` verdicts have none. "June" means
  the June copies of the figures, compared with composer version '6' ("v6").

| Folder | Figures | Saved | Export it copies |
|---|---|---|---|
| `round-1/` | 126 | 2026-10-07T15:25Z to 2026-10-08T11:30Z | `user-verdicts/` |
| `round-1-first-read/` | 1 | 2026-10-08T09:34Z | `user-verdicts-2026-10-08-first/` |
| `round-2/` | 51 | 2026-10-08T14:22Z to 16:20Z | `user-verdicts-r2/` |

`round-1-first-read/` holds the one file in which the first read of round 1 differs from the final
export: Qnumbers' earlier answer, which [USER] changed at 11:30Z. That export's `summary.tsv` repeats
its JSON and is not copied. A later export, `user-verdicts-recheck2/`, is byte-identical to
`round-1/` and is not copied either.

## What they led to

Three commits wrote the wording these verdicts asked for into chemistry's sidecars:

- `ea36477d6` (its message calls it "round 2, chunk 1"): round 1's explicit wording answers;
- `215450bbc` ("chunk 2"): June's wording for six figures, with [USER]'s exceptions;
- `52df55194` ("round 3"): round 2's answers.

Each sidecar block a ruling wrote is an entry under `sidecarLabels` in
`books/efnafraedi-2e/figure-label-status.json`, and its `commit` names the commit that wrote it. Some
notes ask for layout (alignment, kerning, colour), which no sidecar value can change; the commit
messages say where each of those went.

## The earlier review pages

The exports of two earlier review pages are in sibling folders:

- `../2026-10-04-c140-figure-review-verdicts/`: the 2026-10-04 figure review. Six of its answers
  checked values `e52bde89a` had already applied; four were decisions.
- `../2026-10-05-c140-composer-design-verdicts/`: the composer '6' rulings, with two follow-ups of
  2026-10-06.

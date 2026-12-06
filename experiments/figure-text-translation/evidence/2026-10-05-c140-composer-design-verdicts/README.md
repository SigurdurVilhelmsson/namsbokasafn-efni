# §C140 composer '6' design: [USER]'s rulings, 2026-10-05, with two follow-ups of 2026-10-06

> **Frozen evidence, copied 2026-12-06.** Byte for byte from off-repo exports under
> `~/.cache/namsbokasafn-audit/c140-composer-design/`, except `follow-up-2026-10-06/R-15g2.json`,
> which no export holds and which was read from the page's database (below), on [USER]'s word, after
> every note was read for anything not to publish and none was found. This file states no status; the active register
> owns it.

## What the files are

[USER]'s answers to the rulings the composer formatting-class design asked for
([design](../../../../docs/superpowers/specs/2026-10-05-c140-composer-formatting-class-design.md)):
one JSON file per ruling, `{ "choice", "note", "ruling", "savedAt" }`, all four strings and nothing
else. `choice` is the page's code for the option chosen, and the design describes each option.
`note` is [USER]'s free text; empty for most. `savedAt` is UTC.

| Path | Rulings | Saved | Export it copies |
|---|---|---|---|
| `verdicts/` | 31 | 2026-10-05T20:08Z to 21:43Z | `user-verdicts/verdicts/` |
| `summary.md` | the same 31 | with that export | `user-verdicts/summary.md` |
| `follow-up-2026-10-06/` | R-15a2, R-15w | 2026-10-06T06:57Z | `r15/verdicts-2026-10-06/verdicts/` |
| `follow-up-2026-10-06/R-15g2.json` | R-15g2 | 2026-10-06T06:59Z | none: the page's database, read 2026-12-06 |

- `summary.md` gives each choice by the page's label for it. The labels are the page's wording; only
  the quoted notes are [USER]'s.
- `r15/verdicts-2026-10-06/` holds the same 31 files byte for byte plus the two follow-ups, and only
  the two are copied. `r15/verdicts-after-republish/` is byte-identical to `verdicts/` and is not
  copied.
- The follow-ups answer questions the R-15 measurement added
  ([measurement](../../../../docs/superpowers/specs/2026-10-05-c140-foodlabel-r15-widening-measurement.md)).
- The third follow-up, R-15g2, is in no export: it was saved at 06:59Z, after the export was written,
  although the register's 2026-10-06 record says all 34 answers were exported. `R-15g2.json` was read
  from the page's database on 2026-12-06 (document `verdicts/R-15g2`, version 1, never re-saved) and
  written in the exports' format (`json.dumps(…, indent=2, ensure_ascii=False)` plus a newline). The
  control: that format reproduces `R-15w.json` byte for byte from R-15w's own database document.
- The page's database also holds a later save of R-15a2 (version 2, saved 2026-10-08T08:01:35.943Z),
  with the same choice, `yes-arrow`, and an empty note. `R-15a2.json` here is the 2026-10-06 export.
- `savedAt` is the browser's clock. On all three follow-ups the database's own write time is about
  24 seconds earlier, so that browser's clock ran about 24 seconds fast.

## What stands

The follow-ups change how six of the 31 read:

- **R-15w** ("the original wordings") supersedes the fallback wordings of R-15b, R-15d, R-15e, R-15f
  and R-15h. R-15c (*Úr fitu 110*) and R-10 (*Transfita 3 g*) stand.
- **R-15g2** (two lines, as in the source) supersedes R-15g's three-line form.
- **R-15a2** answers the question R-15a's note raised: widen the boxes, move the circle column with
  them, and lengthen the green arrow.

## What they led to

- **Most led to code, not to sidecar values:** composer version '6', built in the T1 to T11 commits
  of 2026-10-06 (for example `8b934a84d` R-17, `9df2dde55` R-19, `7900a6d0f` R-2a, `8ffd435d3` R-16).
- **Sidecar values:** `a35206114` (2026-10-07, PR-B step 4) wrote the values these rulings set for
  FoodLabel (R-15c), phscale (R-8d, R-5a) and SolTherm1 (R-18), and its message says R-15w and R-10
  were already committed. The same commit carries values for HazDiamond, aldket and Example2 from
  R-5c, R-5c3, R-5d and R-5e, ruled on 2026-10-07 and recorded in the register; no export of those is
  copied. Its entries under `sidecarLabels` (`books/efnafraedi-2e/figure-label-status.json`) have
  origin `review-answer`.

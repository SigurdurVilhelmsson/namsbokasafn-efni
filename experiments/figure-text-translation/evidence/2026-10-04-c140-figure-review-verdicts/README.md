# §C140 figure review, wording class: [USER]'s answers, 2026-10-04

> **Frozen evidence, copied 2026-12-06.** Byte for byte from the off-repo export
> `~/.cache/namsbokasafn-audit/c140-figure-review/user-verdicts/verdicts/`, on [USER]'s word, after
> every note was read for anything not to publish and none was found. This file states no status;
> the active register owns it.

## What the files are

[USER]'s answers to the ten questions on the 2026-10-04 figure-review page: one JSON file per
question, `{ "choice", "figure", "note", "savedAt" }`, all four strings and nothing else.

- `savedAt`: when [USER] saved the answer (UTC), between 22:14Z and 22:23Z.
- `choice`: the page's code for the option chosen (below).
- `note`: [USER]'s free text; empty for most.

The page asked two kinds of question.

- **"Does it read right now?"**, for the six figures `e52bde89a` had already changed: `correct`, or
  `problem` (the page's "Something is wrong").
  - `correct`: saltMass, ZnSStrctr, NaClStrctr, and chapter 11's Icepack.
  - `problem`: phscale and Nitrogen. Both notes are about layout (line placement, superscripts), which
    no sidecar value changes; `e52bde89a`'s message had already logged both for the composer plan.
- **Four decisions:**
  - `CNX_Chem_05_02_IcePack`: give chapter 5's copy chapter 11's ruling (INSTANT and SINGLE USE ONLY
    in English)? `yes`.
  - `FoodLabel-R1`: one term for "% Daily Value", offered as `viðmiðunarneysla` (MAST's), `dagsgildi`
    (June's) or other. `other`, with the note.
  - `FoodLabel-rows`: the other proposed rows. `apply` ("Apply as proposed").
  - `FoodLabel-bullets`: draw "5% or less" and "20% or" in Icelandic, as June had them? `yes`.

## Checked, not sourced

`e52bde89a` was committed at 22:06:46Z, before the first answer here (22:14:45Z). So the six
"Does it read right now?" answers check values already applied; they are not where those values came
from. The register's 2026-10-04 afternoon block quotes the values, and FoodLabel's proposals came
from the MAST page. The `sidecarLabels` entries whose `commit` is `e52bde89a`
(`books/efnafraedi-2e/figure-label-status.json`) have origin `review-answer`.

## What the decisions led to

- `37681bf72` (22:29Z): chapter 5's ice pack gets chapter 11's ruling. Its two `sidecarLabels`
  entries have origin `carried`.
- `a35206114` (2026-10-07, composer '6' PR-B step 4): FoodLabel's wording, among it R1's
  *% af RDS* (`Fljótleg leiðsögn um % af RDS`) and the proposed rows (`Mettuð fita`, `er lágt`, …),
  together with rulings from the next day's page (`../2026-10-05-c140-composer-design-verdicts/`).
- The two bullets: no sidecar block can reach them, so they are held values in
  `experiments/figure-text-translation/figure-text.config.json`, not `sidecarLabels` entries. Their
  final shape was settled by R-15g2 (see the sibling folder).

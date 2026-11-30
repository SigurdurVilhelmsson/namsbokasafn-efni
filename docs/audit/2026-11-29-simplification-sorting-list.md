# Simplification sorting list (2026-11-29)

> **A worksheet for [USER]'s rulings, measured on `main` at `7af29dd3e`.** It lists the candidates
> for the simplification quick wins: every `experiments/` folder, every `server/scripts/` file,
> every `tools/*.js` that nothing else references, and `tools/archived/`. Each row has a proposed
> label and an empty **Ruling** column.
> **Nothing is removed until the Ruling column says FINISHED.** Open-work status stays in the
> active register; this file holds only the sorting.

## How to rule

| Label | Meaning | What happens |
|---|---|---|
| **KEEP** | Part of the working pipeline, the server or a cron job | stays where it is |
| **SKERFUR** | Skerfur or an open register item needs it | stays until that work ends |
| **PAPER** | Evidence a report or paper will cite | stays, or moves to a dated read-only bundle — never deleted |
| **FINISHED** | One-off work that is over | removed from the tree, its path and last SHA logged in `docs/archive/removed-paths.md` so `git checkout <sha> -- <path>` restores it |

Write your ruling in the last column (`FINISHED`, `KEEP`, … or `?` to ask). A proposed label is
only a proposal.

**How the columns were measured.** *Last change* is `git log -1 -- <path>` on the full history.
*Code refs* counts files under `tools/`, `server/`, `scripts/`, `package.json` and `.github/` that
name the path (`git grep -aF`), excluding tests and the item itself; a mention in a comment counts,
so a non-zero number means "check before removing", not "imported". *Tests* and *Docs* count files
in the test folders and in `docs/` + `CLAUDE.md`. ⚠️ A test that names an item usually breaks when
the item goes, so a FINISHED item with tests takes its tests with it, which needs a check that the
test guards nothing else.

## 1. `experiments/` (11 folders, 2,397 files, about 99 MB)

The headline: **very little here is finished.** Two folders are production code that happens to
live under `experiments/`, and most of the rest is research evidence.

| Folder | Files | Size | Active | Code refs | Tests | Docs | Proposed | Why | Ruling |
|---|---:|---:|---|---|---:|---:|---|---|---|
| `figure-text-translation` | 1,236 | 24.6 MB | 2026-09-02 → 10-08 | 6 tools (`figure-run`, `publish-figure-svg`, `tools/lib/figure-*`) | 14 | 42 | **KEEP** | The figure-translation pipeline. CLAUDE.md names its `REGISTER.md` as owner of figure status, and its config holds `retiredFigures`. Belongs in `tools/` eventually, not in an archive (see the follow-up plan). | |
| `fable-editor-trial` | 500 | 56.1 MB | 2026-11-14 → 11-24 | `tools/lib/fable-layer.js`, `promote-fable-layer.js`, `study-freeze.js` | 2 | 7 | **SKERFUR** | Editors start from the Fable text (decision 2026-11-24); the study freeze reads it. | |
| `terminology-consistency` | 258 | 10.9 MB | 2026-10-10 → 11-19 | 7 (`tools/ai-review/*`, four `server/scripts`) | 19 | 19 | **KEEP / PAPER** | The AI term pass and four server scripts read it. | |
| `ai-review-pilot` | 124 | 0.9 MB | 2026-10-29 → 11-24 | — | 3 | 12 | **PAPER** | The AI-review layer's pilot; the three-layer comparison will cite it. | |
| `element-names` | 88 | 3.2 MB | 2026-11-20 → 11-21 | — | 0 | 4 | **SKERFUR / PAPER** | Frozen measurement from 10 days ago behind open term rulings. | |
| `mt-vintage-comparison` | 166 | 1.1 MB | 2026-10-11 | — | 0 | 5 | **PAPER** | Read by `terminology-consistency` scripts; MT-quality evidence. | |
| `cnxml-validation-gate` | 9 | 66 KB | 2026-07-25 → 08-26 | `tools/lib/remt-checks-output.js` | 1 | 9 | **KEEP** | CLAUDE.md sends readers to its `FINDINGS.md` before running the schema gate. | |
| `d11-glossary-test` | 10 | 112 KB | 2026-10-24 → 10-26 | `tools/api-translate.js` | 2 | 2 | **KEEP** | `api-translate` and two oracle tests read it. | |
| `c16-legacy-audit` | 3 | 13 KB | 2026-08-07 | — | 1 | 1 | **FINISHED?** | August audit; one inject test names it — check what it reads first. | |
| `tm-carryover-2026-10-24` | 2 | 4 KB | 2026-10-24 | — | 0 | 1 | **PAPER** | Frozen record, tiny. | |
| `lemmatisation-trial-2026-08` | 1 | 2 KB | 2026-10-24 | — | 0 | 0 | **PAPER** | Frozen record of pre-Skerfur work (Skerfur plan §2). | |

**What this means for the quick win:** archiving experiments saves almost nothing safely now. At
most `c16-legacy-audit` (13 KB) goes. The real gain is structural: moving the figure pipeline out of
`experiments/` and turning the research folders into dated, read-only evidence bundles. Both are in
the follow-up plan, not here.

## 2. `server/scripts/` (48 files)

Grouped. "§C36 B4" scripts are the August 2026 concept-model gate work (closed).

### 2a. Proposed FINISHED — August one-off measurements and benchmarks

| Script | Lines | Last change | Tests | Docs | Item | Note | Ruling |
|---|---:|---|---:|---:|---|---|---|
| `b4b-contamination.js` | 133 | 2026-08-10 | 0 | 0 | B4b | | |
| `b4b-control.js` | 68 | 2026-08-10 | 0 | 0 | B4b | | |
| `b4b-measure.js` | 131 | 2026-08-10 | 0 | 0 | B4b | | |
| `b4b-measure2.js` | 123 | 2026-08-10 | 0 | 0 | B4b | | |
| `b4b-shape.js` | 90 | 2026-08-10 | 0 | 0 | B4b | | |
| `bench-c24.js` | 589 | 2026-08-11 | 0 | 7 | §C36 B4b-1 | benchmark | |
| `bench-prepare-arms.js` | 162 | 2026-08-08 | 0 | 3 | B1 | benchmark | |
| `bench-resolve.js` | 93 | 2026-08-08 | 0 | 6 | B4 | benchmark | |
| `build-c24-fixture.js` | 236 | 2026-08-06 | 0 | 1 | C24 | fixture builder | |
| `capture-c24-golden.js` | 66 | 2026-08-06 | 1 | 8 | C24 | one test names it: check | |
| `verify-b4a-gates.js` | 1,069 | 2026-08-10 | 2 | 4 | §C36 B4a | has tests | |
| `verify-b4b0-gates.js` | 804 | 2026-08-11 | 1 | 12 | §C36 B4b-0b | CLAUDE.md cites its hash input as a worked example | |
| `verify-b4b1-gates.js` | 1,448 | 2026-08-11 | 0 | 4 | §C36 B4b-1 | | |
| `verify-resolve-gates.js` | 362 | 2026-08-08 | 0 | 4 | B1 | | |
| `read-term-resolutions.js` | 62 | 2026-10-11 | 0 | 3 | | one-off read | |

About 5,400 lines. `server/scripts/lib/scratchCorpus.js` serves several of these; it goes too if
nothing else uses it.

### 2b. Proposed KEEP — regenerators, cron and operational tools

`export-terminology.js` (cron), `editorial-backup.js`, `editorial-retention.js`,
`recover-from-backup.js`, `import-concepts.js`, `run-concept-import.js`, `verify-concept-import.js`,
`fetch-bin-inflections.js`, `derive-case-fold.js` (regenerates `server/lib/caseFold.data.js`),
`load-book-glossary.js`, `set-book-term-preferences.js`, `remove-wrong-sense-headwords.js`,
`check-glossary-payload.js`, `backfill-content-versions.js`, `backfill-concordance.js`,
`close-pending-edits.js`.

| Ruling for 2b as a group (or name exceptions) | |
|---|---|

### 2c. Proposed SKERFUR — the research study and its measurements

`study-freeze.js`, `research-backup.js`, `research-restore.js`, `research-retention.js`,
`research-status.js`, `research-withdrawal.js`, `research-paper-consent.js`,
`read-research-preconditions.js`, `read-apply-exposure.js`, `read-pending-edits.js`,
`read-firing-rows.js`, `read-issue-volume.js` (§C267, added 2026-11-29),
`suggestion-view-references.js` (G1.23), `snapshot-ruling-stores.js` (SD3).

| Ruling for 2c as a group (or name exceptions) | |
|---|---|

## 3. `tools/*.js` that nothing references (12 of 56)

None is wired into `package.json`, `server/`, `scripts/` or another tool.

| Tool | Lines | Last change | Tests | Docs | Proposed | Why | Ruling |
|---|---:|---|---:|---:|---|---|---|
| `repair-invented-markers.js` | 525 | 2026-09-02 | 1 | 2 | **FINISHED** | ⚠️ Writes into `02-mt-output/`. The 2026-11-05 ruling forbids hand repairs to pure MT, so this tool can no longer be used as designed. | |
| `test-malstadur-api.js` | 987 | 2026-09-02 | 0 | 8 | **PAPER?** | Phase T1 marker-survival test; its results file is cited. Keep if the paper may re-run it. | |
| `test-glossary-comparison.js` | 286 | 2026-03-19 | 1 | 2 | **FINISHED** | March glossary-arm experiment. | |
| `analyze-order-causes.js` | 248 | 2026-07-03 | 3 | 14 | **FINISHED?** | July diagnostic; 3 tests and 14 docs name it. | |
| `audit-equation-notation.js` | 377 | 2026-03-02 | 0 | 7 | **FINISHED?** | March validator, never wired in. | |
| `audit-equation-text.js` | 202 | 2026-03-02 | 0 | 2 | **FINISHED** | March scan. | |
| `check-openstax-errata.js` | 626 | 2026-03-02 | 0 | 2 | **FINISHED?** | Errata tracker for chemistry, unused since March. | |
| `apply-glossary-supplement.js` | 226 | 2026-06-25 | 1 | 2 | **FINISHED?** | Curation layer for `generate-glossary`; the book glossary layer (2026-11-19) may replace it. | |
| `normalize-svg-dimensions.js` | 187 | 2026-06-26 | 1 | 2 | **FINISHED?** | Figure SVG sizing; check the figure pipeline does not need it. | |
| `auto-insert-placeholders.js` | 372 | 2026-08-27 | 1 | 10 | **?** | Edits Icelandic segment files; check what it writes before ruling. | |
| `check-source-updates.js` | 718 | 2026-09-04 | 1 | 10 | **KEEP** | Compares local source with upstream, read-only; useful for licence provenance. | |
| `preintake-probe.js` | 134 | 2026-06-29 | 3 | 7 | **KEEP** | Read-only probe for onboarding a new book. | |

## 4. `tools/archived/` (16 files, 156 KB) and `scripts/archived/`

The retired Matecat / manual-MT pipeline (protect/unprotect, join, align, the per-book JSON
generators). Its README already says it is not used. **Proposed FINISHED** as a group; git history
keeps it.

| Ruling | |
|---|---|

## 5. Not in this list (on purpose)

- `books/` — never part of this clean-up (source licence rules, the pure-MT rule, freeze markers).
- CLAUDE.md and the register — later steps of the same prompt, done in their own quiet gaps.
- `test-results/` (198 files) and `docs/superpowers/` (247 files) — candidates for the follow-up
  plan's documentation step, since most are frozen evidence that reports cite.

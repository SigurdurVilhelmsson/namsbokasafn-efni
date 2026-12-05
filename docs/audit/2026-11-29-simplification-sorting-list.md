# Simplification sorting list (2026-11-29)

> **A worksheet for [USER]'s rulings, measured on `main` at `7af29dd3e`.** It lists the candidates
> for the simplification quick wins: every `experiments/` folder, every `server/scripts/` file,
> every `tools/*.js` that nothing else references, and `tools/archived/`. Each row has a proposed
> label and an empty **Ruling** column.
> **Nothing is removed until the Ruling column says FINISHED.** Open-work status stays in the
> active register; this file holds only the sorting.
> **Ruled 2026-12-03.** [USER] ruled all 41 cells on the rulings page: 24 FINISHED, 8 KEEP, 6 PAPER and 3 SKERFUR. Five were first ruled `?`; [USER] ruled them the same day, in a second round after Claude's answers (the questions are in the notes under §1 and §3).
> **Re-ruled 2026-12-03 (tools step).** [USER] changed three §3 tools from FINISHED to KEEP when the removal check found live uses (notes under §3). Totals now: 21 FINISHED, 11 KEEP, 6 PAPER and 3 SKERFUR.
> **Re-ruled 2026-12-04 (server-scripts step).** [USER] changed three §2a scripts from FINISHED, `bench-c24.js` and `bench-resolve.js` to SKERFUR and `read-term-resolutions.js` to KEEP, when the removal check found live uses (notes under §2a). Totals now: 18 FINISHED, 12 KEEP, 6 PAPER and 5 SKERFUR.
> A ruling is not a removal: each group ruled FINISHED is removed in its own step.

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
| `figure-text-translation` | 1,236 | 24.6 MB | 2026-09-02 → 10-08 | 6 tools (`figure-run`, `publish-figure-svg`, `tools/lib/figure-*`) | 14 | 42 | **KEEP** | The figure-translation pipeline. CLAUDE.md names its `REGISTER.md` as owner of figure status, and its config holds `retiredFigures`. Belongs in `tools/` eventually, not in an archive (see the follow-up plan). | KEEP |
| `fable-editor-trial` | 500 | 56.1 MB | 2026-11-14 → 11-24 | `tools/lib/fable-layer.js`, `promote-fable-layer.js`, `study-freeze.js` | 2 | 7 | **SKERFUR** | Editors start from the Fable text (decision 2026-11-24); the study freeze reads it. | SKERFUR |
| `terminology-consistency` | 258 | 10.9 MB | 2026-10-10 → 11-19 | 7 (`tools/ai-review/*`, four `server/scripts`) | 19 | 19 | **KEEP / PAPER** | The AI term pass and four server scripts read it. | KEEP |
| `ai-review-pilot` | 124 | 0.9 MB | 2026-10-29 → 11-24 | — | 3 | 12 | **PAPER** | The AI-review layer's pilot; the three-layer comparison will cite it. | PAPER |
| `element-names` | 88 | 3.2 MB | 2026-11-20 → 11-21 | — | 0 | 4 | **SKERFUR / PAPER** | Frozen measurement from 10 days ago behind open term rulings. | PAPER |
| `mt-vintage-comparison` | 166 | 1.1 MB | 2026-10-11 | — | 0 | 5 | **PAPER** | Read by `terminology-consistency` scripts; MT-quality evidence. | PAPER |
| `cnxml-validation-gate` | 9 | 66 KB | 2026-07-25 → 08-26 | `tools/lib/remt-checks-output.js` | 1 | 9 | **KEEP** | CLAUDE.md sends readers to its `FINDINGS.md` before running the schema gate. | KEEP |
| `d11-glossary-test` | 10 | 112 KB | 2026-10-24 → 10-26 | `tools/api-translate.js` | 2 | 2 | **KEEP** | `api-translate` and two oracle tests read it. | KEEP |
| `c16-legacy-audit` | 3 | 13 KB | 2026-08-07 | — | 1 | 1 | **FINISHED?** | August audit; one inject test names it — check what it reads first. | FINISHED |
| `tm-carryover-2026-10-24` | 2 | 4 KB | 2026-10-24 | — | 0 | 1 | **PAPER** | Frozen record, tiny. | PAPER |
| `lemmatisation-trial-2026-08` | 1 | 2 KB | 2026-10-24 | — | 0 | 0 | **PAPER** | Frozen record of pre-Skerfur work (Skerfur plan §2). | PAPER |

**[USER]'s notes with the rulings (2026-12-03):**

- `fable-editor-trial` (SKERFUR): "This might become a part of the pipeline. If the Skerfur project results show significant improvement from the base Miðeind MT, an edit run with the latest top-scorer in Icelandic would be a future step in the pipeline."
- `terminology-consistency` (KEEP): "This is the same as the Fable review step. Could be a vital part of the pipeline going forward."
- `c16-legacy-audit` (`?`, then FINISHED in round 2): "I need more info on the contents of the audit"

**What this means for the quick win:** archiving experiments saves almost nothing safely now. At
most `c16-legacy-audit` (13 KB) goes. The real gain is structural: moving the figure pipeline out of
`experiments/` and turning the research folders into dated, read-only evidence bundles. Both are in
the follow-up plan, not here.

## 2. `server/scripts/` (48 files)

Grouped. "§C36 B4" scripts are the August 2026 concept-model gate work (closed).

### 2a. Proposed FINISHED — August one-off measurements and benchmarks

| Script | Lines | Last change | Tests | Docs | Item | Note | Ruling |
|---|---:|---|---:|---:|---|---|---|
| `b4b-contamination.js` | 133 | 2026-08-10 | 0 | 0 | B4b | | FINISHED |
| `b4b-control.js` | 68 | 2026-08-10 | 0 | 0 | B4b | | FINISHED |
| `b4b-measure.js` | 131 | 2026-08-10 | 0 | 0 | B4b | | FINISHED |
| `b4b-measure2.js` | 123 | 2026-08-10 | 0 | 0 | B4b | | FINISHED |
| `b4b-shape.js` | 90 | 2026-08-10 | 0 | 0 | B4b | | FINISHED |
| `bench-c24.js` | 589 | 2026-08-11 | 0 | 7 | §C36 B4b-1 | benchmark | SKERFUR |
| `bench-prepare-arms.js` | 162 | 2026-08-08 | 0 | 3 | B1 | benchmark | FINISHED |
| `bench-resolve.js` | 93 | 2026-08-08 | 0 | 6 | B4 | benchmark | SKERFUR |
| `build-c24-fixture.js` | 236 | 2026-08-06 | 0 | 1 | C24 | fixture builder | FINISHED |
| `capture-c24-golden.js` | 66 | 2026-08-06 | 1 | 8 | C24 | one test names it: check | FINISHED |
| `verify-b4a-gates.js` | 1,069 | 2026-08-10 | 2 | 4 | §C36 B4a | has tests | FINISHED |
| `verify-b4b0-gates.js` | 804 | 2026-08-11 | 1 | 12 | §C36 B4b-0b | CLAUDE.md cites its hash input as a worked example | FINISHED |
| `verify-b4b1-gates.js` | 1,448 | 2026-08-11 | 0 | 4 | §C36 B4b-1 | | FINISHED |
| `verify-resolve-gates.js` | 362 | 2026-08-08 | 0 | 4 | B1 | | FINISHED |
| `read-term-resolutions.js` | 62 | 2026-10-11 | 0 | 3 | | one-off read | KEEP |

About 5,400 lines. `server/scripts/lib/scratchCorpus.js` serves several of these; it goes too if
nothing else uses it.

**Re-ruled during the server-scripts step (2026-12-04),** after the removal check found a live use of each:

- `bench-c24.js` and `bench-resolve.js` (FINISHED → SKERFUR): open register item §C238 is about `bench-c24.js`, which stops at its own corpus control, and its trigger is the next performance check of the resolver. `bench-resolve.js` was run in its place on 2026-11-19, in the book glossary layer's stage-1 build. Without the two, the resolver has no performance bench.
- `read-term-resolutions.js` (FINISHED → KEEP): the README of `experiments/terminology-consistency` (KEEP) names it as the producer of the input `prod-term-resolutions-2026-10-11.json`, and says its header shows how to run it on production without copying a file there.

`server/scripts/lib/scratchCorpus.js` has no ruling of its own, and it stays: five server tests import `seedBooks` from it, and `bench-c24.js` calls `buildCorpusDb`.

### 2b. Proposed KEEP — regenerators, cron and operational tools

`export-terminology.js` (cron), `editorial-backup.js`, `editorial-retention.js`,
`recover-from-backup.js`, `import-concepts.js`, `run-concept-import.js`, `verify-concept-import.js`,
`fetch-bin-inflections.js`, `derive-case-fold.js` (regenerates `server/lib/caseFold.data.js`),
`load-book-glossary.js`, `set-book-term-preferences.js`, `remove-wrong-sense-headwords.js`,
`check-glossary-payload.js`, `backfill-content-versions.js`, `backfill-concordance.js`,
`close-pending-edits.js`.

| Ruling for 2b as a group (or name exceptions) | KEEP |
|---|---|

### 2c. Proposed SKERFUR — the research study and its measurements

`study-freeze.js`, `research-backup.js`, `research-restore.js`, `research-retention.js`,
`research-status.js`, `research-withdrawal.js`, `research-paper-consent.js`,
`read-research-preconditions.js`, `read-apply-exposure.js`, `read-pending-edits.js`,
`read-firing-rows.js`, `read-issue-volume.js` (§C267, added 2026-11-29),
`suggestion-view-references.js` (G1.23), `snapshot-ruling-stores.js` (SD3).

| Ruling for 2c as a group (or name exceptions) | SKERFUR |
|---|---|

## 3. `tools/*.js` that nothing references (12 of 56)

None is wired into `package.json`, `server/`, `scripts/` or another tool.

| Tool | Lines | Last change | Tests | Docs | Proposed | Why | Ruling |
|---|---:|---|---:|---:|---|---|---|
| `repair-invented-markers.js` | 525 | 2026-09-02 | 1 | 2 | **FINISHED** | ⚠️ Writes into `02-mt-output/`. The 2026-11-05 ruling forbids hand repairs to pure MT, so this tool can no longer be used as designed. | FINISHED |
| `test-malstadur-api.js` | 987 | 2026-09-02 | 0 | 8 | **PAPER?** | Phase T1 marker-survival test; its results file is cited. Keep if the paper may re-run it. | PAPER |
| `test-glossary-comparison.js` | 286 | 2026-03-19 | 1 | 2 | **FINISHED** | March glossary-arm experiment. | FINISHED |
| `analyze-order-causes.js` | 248 | 2026-07-03 | 3 | 14 | **FINISHED?** | July diagnostic; 3 tests and 14 docs name it. | KEEP |
| `audit-equation-notation.js` | 377 | 2026-03-02 | 0 | 7 | **FINISHED?** | March validator, never wired in. | KEEP |
| `audit-equation-text.js` | 202 | 2026-03-02 | 0 | 2 | **FINISHED** | March scan. | KEEP |
| `check-openstax-errata.js` | 626 | 2026-03-02 | 0 | 2 | **FINISHED?** | Errata tracker for chemistry, unused since March. | SKERFUR |
| `apply-glossary-supplement.js` | 226 | 2026-06-25 | 1 | 2 | **FINISHED?** | Curation layer for `generate-glossary`; the book glossary layer (2026-11-19) may replace it. | KEEP |
| `normalize-svg-dimensions.js` | 187 | 2026-06-26 | 1 | 2 | **FINISHED?** | Figure SVG sizing; check the figure pipeline does not need it. | FINISHED |
| `auto-insert-placeholders.js` | 372 | 2026-08-27 | 1 | 10 | **?** | Edits Icelandic segment files; check what it writes before ruling. | FINISHED |
| `check-source-updates.js` | 718 | 2026-09-04 | 1 | 10 | **KEEP** | Compares local source with upstream, read-only; useful for licence provenance. | KEEP |
| `preintake-probe.js` | 134 | 2026-06-29 | 3 | 7 | **KEEP** | Read-only probe for onboarding a new book. | KEEP |

**[USER]'s notes with the rulings (2026-12-03):**

- `analyze-order-causes.js` (`?`, then KEEP in round 2): "Need more info on what this does and why."
- `check-openstax-errata.js` (`?`, then SKERFUR in round 2): "I think the purpose of this was to keep track of the official openstax errata list and update the Icelandic book when necessary. Might be useful."
- `normalize-svg-dimensions.js` (`?`, then FINISHED in round 2): "Can you check if the figure pipeline needs it? This might be necessary for publication to Vefur, so a cross check on that repo might be in order."
- `auto-insert-placeholders.js` (`?`, then FINISHED in round 2): "You inspect further to determine what this is and if it has a purpose."

**Re-ruled FINISHED → KEEP during the tools step (2026-12-03),** after the removal check found a live use of each:

- `audit-equation-notation.js`: one of the five "checks that count" toward the chemistry sync's "pass" in [USER]'s 2026-11-08 sync-path answers, a list carried by open register item §C206.
- `audit-equation-text.js`: the live dictionary `books/efnafraedi-2e/glossary/equation-text.json`, which `cnxml-render` loads, names it as its audit ("Run: node tools/audit-equation-text.js"). It still finds gaps (on ch05, 61% coverage).
- `apply-glossary-supplement.js`: the only thing that applies `books/efnafraedi-2e/glossary-supplement.json`, whose 6 hand-authored terms are in the published glossary. Nothing else applies the supplement, and `generate-glossary.js` does not read it.

## 4. `tools/archived/` (16 files, 156 KB) and `scripts/archived/`

The retired Matecat / manual-MT pipeline (protect/unprotect, join, align, the per-book JSON
generators). Its README already says it is not used. **Proposed FINISHED** as a group; git history
keeps it.

| Ruling | FINISHED |
|---|---|

## 5. Not in this list (on purpose)

- `books/` — never part of this clean-up (source licence rules, the pure-MT rule, freeze markers).
- CLAUDE.md and the register — later steps of the same prompt, done in their own quiet gaps. The register
  split's rulings are in §6.
- `test-results/` (198 files) and `docs/superpowers/` (247 files) — candidates for the follow-up
  plan's documentation step, since most are frozen evidence that reports cite.

## 6. Register split

> **Ruled 2026-12-04.** [USER] chose option A: a pilot that moves closed items only, and no superseded ⏩ RESUME block. A moved item is not removed: it goes word for word to [`docs/history/2026-12-04-register-closed-items.md`](../history/2026-12-04-register-closed-items.md) and leaves a one-line stub in the register. The proposal and its verification are in the pilot's PR.

| Item | Register line at `0fe157ca9` | Title (cut) | Ruling | Done |
|---|---|---|---|---|
| C137 | 10318 | THE M5 PLAN FAILED ITS BLIND REVIEW: 16 CONFIRMED, 4 PARTIAL, 0 REFUTED. … | MOVE | moved |
| C125 | 10863 | ✅ RESOLVED, NO RULING NEEDED: "ADD SEGMENT" IS NOT REQUIRED, BECAUSE THE PIPELINE ALREADY … | MOVE | moved in slice 2 |
| C65 | 13112 | ✅ NOTHING IS LOST IN MT, AND NO RENDER OR INJECT BUG CAN EVER FORCE A RE-MT — the answer … | MOVE | moved |
| C61 | 13133 | ✅ FIXED 2026-08-12 (`8f0d76db`) · `cnxml-render.js` HAD §C58's BLIND SPOT TOO — A … | MOVE | moved |
| C4 | 13264 | ✅ FIXED 2026-10-09 (`e3825c331`, inject-side; status → the ② bullet in the 2026-09-26 … | MOVE | moved |
| C19 | 13885 | ✅ MERGED 2026-08-05 — `GET /api/books/:bookId/download` threw on every call; `archiver` 8 … | MOVE | moved |
| C175 | 14439 | ✅ CLOSED 2026-09-22 (status → that day's afternoon ⏩ RESUME) — was: 📋 OPEN — THE SUITE'S … | MOVE | moved |
| C178 | 14675 | ✅ §C173's FIX SET ① SHIPPED 2026-09-22 — SMALLCAPS IS THE D/L NOTATION AND IT WAS TWO … | MOVE | moved in slice 2 |
| C55 | 14757 | ✅ MEASURED — "WIDENING CI LINT TO `server/` MAY SURFACE A LARGE BACKLOG" IS FALSE, AND … | MOVE | moved |
| C37 | 14815 | ✅ FIXED 2026-08-08 — `main` was RED on the `audit` gate, and no commit caused it — [CODE] … | MOVE | moved |

- **Held back at build time: C125 and C178.** [USER] ruled ten ids on Claude's report that none carried an open rider. Reading each in full before moving it found two that do:
  - **C125** closes with "📌 WHAT SURVIVES AS REAL WORK" and two items. One, "THE BRACKET-MARKER FAMILY HAS NO CONSERVATION RULE", is fixed, though the register never recorded it: G1.11's save-gate rules (§C248, merged in #770 on 2026-11-22) block a dropped `[[term:]]`, `[[span:]]` or `[[fn:]]` and the spaced `[[i: x]]`, and warn on a dropped `[[i:]]`. The other says re-extraction is unreachable from the web app; its 2026-11-16 note says it "is still unreachable from the web app; offering it would now need a new job", and §C226 points back to §C125 for it.
  - **C178** carries two "⏸ LOGGED" findings: `effect="italic"` (singular) is still flattened, and `renderCnxmlToHtml` drops 6 of 63 paras in m00328. Their only other copy is in the superseded 2026-09-22 evening block.
  - **[USER] ruled again on 2026-12-04:** both stay held. Their open riders are lifted into register items of their own, and C125 and C178 are then proposed for the next slice.
- **Slice 2, 2026-12-04: C125 and C178 moved.** Their open riders were lifted first into §C278, §C279 and §C280 ([#897](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/897)); C125's bracket-marker rider was found fixed by §C248, and C125 carries a note saying so. [USER] ruled that C178's two other flagged lines move with it: "the editor highlighter (cosmetic, untested — stated, not implied)" and "the other 6 … were not chased, since findings are 0 either way".
- **C19's open rider has a live home.** C19 says its route is "Still NOT proven end-to-end". §C22 carries that ("blocks: §C19 end-to-end proof"), and §C22 stays in the register. [USER] confirmed the move on 2026-12-04.
- **Not ruled, so not moved:** the 143 ids proposed to stay, and all 91 superseded ⏩ RESUME blocks. ✏️ *2026-12-04: the 91 blocks were ruled in the third round, below.* The 24 flagged ids were ruled on 2026-12-04, in the second round below.

### Second round: the 24 flagged ids (ruled 2026-12-04)

> **Ruled 2026-12-04.** [USER] ruled all 24 ids: 14 MOVE, 6 LIFT and 4 STAY, each the label Claude proposed. 23 were ruled on the register-split rulings page; C174 was first asked (`?`) and ruled MOVE the same day, in chat, after Claude's answer (below). **LIFT** means the item's open part first becomes a register item of its own, as C125's and C178's did in slice 2, and then the item moves. A ruling is not a move: each id is read in full when its slice is built, and that read can still hold one back, as it held C125 and C178.

| Item | Register line at `6af96c4ed` | Title (cut) | Ruling | Done |
|---|---|---|---|---|
| C92 | 12211 | ✅ CLOSED — NO REFRESH. `lifraen-efnafraedi`'s `01-source` STAYS AT `2a1f8284`, AND THE … | MOVE | moved in slice 3 |
| C80 | 12833 | ✅ [LEAD] SCOPE RULING FOR THE RE-MT — CHEMISTRY AND ORGANIC, BOTH IN FULL; EARLIER … | STAY |  |
| C59 | 13103 | ✅ EVERY KNOWN CONSUMER IS FIXED · ⚠️ THE CONDITION STANDS: `chapter-metadata` IS THE ONE … | STAY |  |
| C1 | 13160 | Appendices support batch — CODE-COMPLETE 2026-07-28 (PR-1 #323 · PR-2 #324 · PR-3 #325 · … | LIFT | moved in slice 4 |
| C3 | 13201 | Corpus/TM durability gap — FIXED 2026-08-06 on `fix/c3-tm-backup-pathspec`. Root … | LIFT | moved in slice 4 |
| C13 | 13306 | `<figure>`-in-`<para>`-in-`<note>` inject bug — reader-visible — [CODE] — P1 — ✅ MERGED … | LIFT | moved in slice 4 |
| C14 | 13328 | The glossary bridge — SHIPPED 2026-07-27, PR #343 MERGED, main `b09ede00` (branch … | STAY |  |
| C15 | 13501 | Two status/dashboard reporting defects found while doing C10 (both pre-existing, neither … | MOVE | moved in slice 3 |
| C17 | 13781 | 🟠 The held biology re-MT would have orphaned 12 editorial edits that existed ONLY in … | MOVE | moved in slice 3 |
| C23 | 13883 | ✅ A production request that ran past nginx's timeout left NO server-side trace — there … | LIFT | moved in slice 4 |
| C20 | 14035 | ✅ MERGED AND DEPLOYED 2026-08-07 — PR #368 → `main` `12fe0743`, live on prod since … | MOVE | moved in slice 4 |
| C30 | 14112 | ✅ DONE 2026-08-07 — 6 of 7 cleared, the 7th is §C29 and cannot be. `orverufraedi`'s … | MOVE | moved in slice 3 |
| C36 | 14126 | Terminology concept model, Part A — SHIPPED, inert by construction; eight findings … | STAY |  |
| C169 | 14344 | ✅ SHIPPED 2026-09-21 (`8a0ff45cb`) — THE MT INVENTS REAL MARKUP INSIDE A FIGURE `alt`, … | MOVE | moved in slice 3 |
| C174 | 14361 | ✅ CLASS CLOSED 2026-09-22 (`repairSegTags` digit strategy; status → the 2026-09-22 … | MOVE | moved in slice 3 |
| C197 | 14395 | ✅ CLOSED 2026-10-01 — MERGED AS PR #528 (`60dd70540`) AND DEPLOYED, VERIFIED ON PROD — … | MOVE | moved in slice 3 |
| C179 | 14586 | ✅ §C173's FIX SET ② SHIPPED 2026-09-22 — `<quote>` NOW SURVIVES AS A CALLOUT. THE LOSS … | MOVE | moved in slice 3 |
| C177 | 14599 | ✅ §C173's FIX SET ③ SHIPPED 2026-09-22 — THE MODULE TITLE. IT WAS NOT "UNREACHABLE", IT … | LIFT | moved in slice 4 |
| C173 | 14620 | ✅ THE FREE CORPUS-WIDE ROUND-TRIP CENSUS §C126 ASKED FOR, RUN 2026-09-21 — 10 SECONDS, 0 … | MOVE | moved in slice 4 |
| C52 | 14669 | ✅ FIXED SAME DAY — ORDINARY ENGLISH PROSE GENERATED ~7 FALSE TERMINOLOGY WARNINGS PER … | MOVE | moved in slice 3 |
| C141 | 14743 | ✅ ALL THREE FIXED: THE RETIRED MANUAL-MT PIPELINE WAS STILL LIVE IN THREE PLACES IN … | MOVE | moved in slice 3 |
| C145 | 14783 | 🔴 A RED FIDELITY MANIFEST WAS COMMITTED PAST, AND NO LATER STAGE CAN SEE A LOST `<term>` … | LIFT | moved in slice 4 |
| C163 | 14945 | two chemistry ch07 vectors are SUPERSEDED by the published figure; refused, ✅ [USER] … | MOVE | moved in slice 3 |
| C167 | 14967 | the PRE-BUY term scan — built, and it paid for itself on ch08 before a króna moved — … | MOVE | moved in slice 3 |

- **MOVE (14):** C15, C17, C20, C30, C52, C92, C141, C163, C167, C169, C173, C174, C179, C197.
- **LIFT (6):** C1, C3, C13, C23, C145, C177. The open part Claude's report named in each, quoted from the register; each is re-read in full before its rider is lifted: ✏️ *Re-read in full on 2026-12-04. Five bullets below are corrected; the LIFT rulings stand, because each item still has an open part.*
  - **C1:** "only the U3b backlog item remains (low value, no UI caller)"; "C1d follow-ups logged (all pre-existing / out-of-scope, none blocking):"
  - **C3:** "Left unlogged as its own item pending a lead call"; ~~"What remains: the TMX reaches git only by a manual commit"~~ ✏️ *2026-12-04, at the full read: that quote is from C3's retained original entry, and C3's own fix answered it (the `books/*/tm/` pathspec); both June TMX files are on GitHub's `main`. The first quote is the open part.*
  - **C13:** "C13 follow-ups logged (all out-of-scope, none blocking):"; "Kept-in-container figures bypass buildFigure's image localization."; "Every fixed para now renders as an empty" ✏️ *2026-12-04, at the full read: the figure half is closed for chemistry (44 of 44 kept figures with a mapped image carry the translated file in `03-translated`) and still open for biology (its 3 named figures carry the English image).*
  - **C23:** ~~"That spike is real and remains unexplained."~~ ✏️ *2026-12-04, at the full read: §C24 explained it (one production call peaked at 1,167 MB). The open part is another C23 line: "a client disconnect also emits the pre-existing `Unhandled request error` at level 50 (ERROR)".*
  - **C145:** "Not built here: it is server-side UX, not marker handling."; ~~"This does NOT fix ⑰."; "The corruption is still produced"~~ ✏️ *2026-12-04, at the full read: the first quote is §C153, which is defined inside C145, as §C152 is, so both are lifted. The struck two belong to ⑰, whose home is §C118's deferred-work ledger. Also open: "③ The render's `terms: n/n <dfn id> carry data-en` line cannot see a lost term".* ✏️ *2026-12-05: ⑰ is lifted into §C299 (R3).*
  - **C177:** ~~"ONE NAMED EXCEPTION, LOGGED NOT TOLERATED"~~ (✏️ *2026-12-04, at the full read: it discharged itself when §C178's fix set ① landed; the test now asserts an empty list*); "DEFERRED, WITH ITS GATE NAMED: the `<h1>` still FLATTENS markup"
- **STAY (4):** C14, C36, C59, C80.
- **C174 was asked first, then ruled MOVE.** [USER]'s question: "I need more info. What is this and what options were presented?" Claude's answer, 2026-12-04:
  - **What it is.** The 2026-09-22 defect where the paid MT rewrote digits inside a segment id (`fs-idm364999968-alt` came back as `fs-idm36499968-alt`). The segment count never moved, so no gate saw it; inject could not find the bought Icelandic and two chemistry pages published an English `alt`.
  - **The options its ⏸ line presented.** (1) Hand-repair the id in `02-mt-output`, which this repo keeps read-only. (2) Re-buy the two modules with `--force`, which could corrupt the ids again. (3) Close the class first with a new `repairSegTags` strategy.
  - **What happened.** [USER] chose option 3 on 2026-09-22, and it shipped that day (the 2026-09-22 afternoon ⏩ RESUME). The re-buy made under it exposed a double-escaped `alt` on one page, fixed the same day as §C176. Measured on `main` at `6af96c4ed`: the two pages now have 0 of 17 and 0 of 4 alts without an Icelandic letter, where the item counted 1 of 17 and 1 of 4. Its four other instances are in organic exercise bundles, which were never published, and the organic translation is stopped. No open part was found. [USER] then ruled MOVE, on 2026-12-04.
- **Slice 3, 2026-12-04: 12 of the 14 MOVE ids moved** (C15, C17, C30, C52, C92, C141, C163, C167, C169, C174, C179, C197). Each was read in full first. Every open line in them is one the rulings page named when [USER] ruled, or has a live home elsewhere in the register.
  - **Held back at build time: C20 and C173.** Both were ruled MOVE on the page's reasons. Reading each in full found open lines those reasons did not name, with no other home in the register:
    - **C20** records two download-route residuals as "logged, not fixed", and the route's code still has the shape of both: a file removed during the walk makes the browser save a `.zip` holding a JSON error, and a client that disconnects before the handler runs is not detected.
    - **C173** has five organic emphasis losses with "no named mechanism"; 229 nested emphasis elements of different effects left unhandled in organic (the same shape occurs 13 times in 4 chemistry modules); `mark-prefix` and `mark-suffix` dropped at inject, which it said to log in `docs/pipeline/cnxml-fidelity-gaps.md` (not done); and three organic-only notes (T3's manifest covers ch03 only; `group → flokkur` is wrong for organic; `enthalpy change → vermibreyting`).
  - **[USER] ruled on 2026-12-04, in chat: lift both, then propose them for slice 4.** Their open lines are lifted on their own branch (`docs/register-2026-12-04-lift-c20-c173`), the way C125's and C178's were before slice 2: C20's two residuals into §C288, and C173's into §C289 (the render check's id manifest, which limits chemistry too: it covers ch01 and ch03 only) and §C290 (three organic leftovers). C173's fidelity-gaps line is written in `docs/pipeline/cnxml-fidelity-gaps.md` as Gap 9 instead, and `enthalpy change → vermibreyting` needs no ruling (a correction dated 2026-09-23 found chemistry's MT already uses it). Their Done cells stay `held — see below` until slice 4, which is built from `main` after that branch merges, with a fresh full read.
- **Slice 4, 2026-12-05: the last 8 second-round ids moved** (C1, C3, C13, C20, C23, C145, C173, C177), from `main` at `8120b0a89`. With slice 3, all 14 MOVE ids and all 6 LIFT ids have now moved; the 4 STAY ids stay. Each of the 8 was read in full again before it moved. Every line in them that is still open names its home, in a ✏️ note or in its own text: §C5, §C22, §C118's deferred-work ledger, §C123, §C126, §C149, §C152, §C153, §C156, §C279, and §C281 to §C290. Each is defined outside the 8.
  - **What the full read found beyond the lift records:** C173's defect ② (`<quote>`) carries no ✏️ note, because §C179 (fix set ②, moved in slice 3) records its fix. C173's line on the two blockers its kickoff handoff omitted was answered by correcting the handoff in the same commit; the blockers themselves are §C123's (exercise `<img alt>`) and §C126's (`table@summary`, its row 4, ruled "translate" on 2026-09-22), not C173's. C145's two-nested `[[b:` markers in organic name no action and leave no residue; the ch16 one is nesting in OpenStax's own source, which the clean-CNXML rule accepts. C1d's follow-ups (2), (4) and (5) record an inert check, a value with no reader, and the reason Task 3 stays.
  - **Citations of the 8 elsewhere in the register were read,** the 54 lines in superseded ⏩ RESUME blocks included. They resolve through the stubs. Two, in the 2026-09-02 block that R3 keeps in place, name one of the 8 as the record of open work: line 12093 gives C13 as the record of its six follow-ups, and line 12095 says C1's U3b item remains. The archived items' ✏️ notes name where each went (§C284, §C148 and §C149 for C13; §C282 for U3b). The R3 report on that block will meet both.

### Third round: the 91 superseded ⏩ RESUME blocks (ruled 2026-12-04)

> **Ruled 2026-12-04.** [USER] ruled 8 questions and confirmed 3 block lists on the RESUME-block rulings page, each the option Claude proposed. The page was built from the register at `f65728899` (blob `ba3d85203d8e`). The answers were saved before Claude corrected some of the page's wording; only R5's correction changed what an option does, and [USER] confirmed R5 as reworded, in chat, the same day. A ruling is not a move: each block is read in full when its slice is built, and that read can still hold one back.

The three lists, by the line of each block's heading at `f65728899`:

- **Group 1, 70 blocks (382 KB): superseded in full, and cited nowhere as an owner.** Every block from line 7997 through line 10265 except line 8247, and the blocks at lines 11110 and 11139. All are from September.
- **Group 2, 20 blocks (179 KB): kept current by a newer heading, or cited as the home of open work.** Every block from line 6979 (2026-10-07) through line 7984 (2026-09-23 evening), and the 2026-09-21 night block at line 8247.
- **Group 3, 1 block (479 KB): the 2026-09-02 block at line 11435.** Its heading says the §C118 deferred-work ledger in it "owns EVERY open item from the QC campaign".

| | Question | Ruling |
|---|---|---|
| K1–K3 | Are the three lists right? | All three confirmed as listed. |
| R1 | Do it, and what goes first? | Group 1, as one slice. Groups 2 and 3 wait. |
| R2 | Group 2: lift first, or leave it? | Leave it in place. It goes when the live ⏩ RESUME block is rewritten or its owned work closes. |
| R3 | The 2026-09-02 block | Read it in full first: a read-only report of every open line in it, with its other home or none. No move until that report is ruled on. |
| R4 | How much to read before a block moves | A full read of every block that moves. |
| R5 | Ids whose register record is only inside a block | C121 stays an item: its section leaves the 2026-09-05 block and gets its own `## §C121` heading beside `## §C122`; only the heading level changes. C176, whose fix record is in the 2026-09-21 late-night block, gets a one-line stub linking to its archived record. (C199, C88 and C117 have such records only in Group 2 or Group 3 blocks, which are not moving.) |
| R6 | What stays in place of a moved block | One stub per block: its heading, cut after the label, then "· superseded, moved to the archive" with a link. |
| R7 | Which archive file | A new file, `docs/history/<date>-register-superseded-resume-blocks.md`: banner-frozen and append-only, with each block word for word in register order behind a provenance line. |
| R8 | Order against slice 4 | Slice 4 first (C20, C173, C1, C3, C13, C23, C145, C177). Then the verifier's id check is tightened, as the pilot's PR (#896) promised before any slice that moves blocks. Then the Group 1 slice. |

- **Found while the page was built, and fixed here:** a sub-bullet of the register's §C82 L138 entry said action ⓪ of the 2026-08-30 RESUME bullet "is NOT yet done". That bullet records ⓪ as done on 2026-08-31, and `main` agrees (`E9` is version 3 with `locked` and `handEdits` in `E9_ADVISORY_LEGS`; `K3` is advisory). The line carries a ✏️ note saying so.
- **Found, not fixed:** item line 10715 cites "the 2026-09-29 RESUME entry", and no ⏩ RESUME heading carries that date today. The Group 1 slice's full read will meet it.
- **R5, first half, 2026-12-05: §C121 re-headed.** Its section, lines 10360–10422 at `f49466205`, left the 2026-09-05 ⏩ RESUME block and now sits under its own `## §C121` heading, immediately before `## §C122`. Only the heading's level changed. No line was added or removed, so every line outside 10360–10441 keeps its number and every ⏩ RESUME heading stays on the line the three lists above give. The check inverts the edit and gets the base back byte for byte, and after it no id is defined only inside a superseded block. C176's one-line stub, R5's second half, goes in with the Group 1 slice, because it links to the new archive.
  - ✏️ **Corrected 2026-12-05:** "no id is defined only inside a superseded block" holds only for what the check measures, a heading or bullet that opens with the id. C119, C120 and C132 have no such line anywhere, so the check cannot see them, and their only records sit in moving blocks: C119's incident record (`#g1-11202`, with its quarantine record in `#g1-10357`), C120's description (`#g1-10357`), and C132's gate result with M1's glossary figures (`#g1-10266`, `#g1-10299`). [USER] accepted all three as archive-only; see the Group 1 bullet below.
- **Group 1 slice, 2026-12-05: 70 blocks moved, from `main` at `3b4abd647`.** Each ruled block is now in [the new archive](../history/2026-12-05-register-superseded-resume-blocks.md), word for word and in register order behind a provenance line (R7), and its place in the register holds one stub (R6). The register goes from 3,653,913 to 3,303,002 bytes; the archive is 376,113 bytes. #910 added 92 lines to the live ⏩ RESUME block after the three lists above were written, so at `3b4abd647` every superseded heading sits 92 lines below the line the lists give; the slice finds each block by its heading's exact text.
  - **R5's second half:** C176's one-line stub sits one blank line after the C175 stub and links to its record in the 2026-09-21 late-night block (`#g1-8290`).
  - **[USER]'s rulings on the read, 2026-12-05:** the seven organic-only lines with no other home are moot under §C190 (two drift-pin re-pins on an organic buy, the IUPAC-bracket check on the first organic exercise buy, vefur #233's CSS deploy, §C92's `m00130` errata on an organic ch11 buy, A2b's nine organic ch12 fails, and organic's fidelity allowlist rows). The bracket check's fault is not organic by mechanism, so it was measured on chemistry: 25 English alts carry a literal `[`, and 0 alts in chemistry's bought MT carry `[[lb:`. The figure-label swap detector's one-sided-collapse limit (`#g1-8556`), logged and never built, is moot too. The condition *"until after confirming with our colleagues"* on the chemistry sync hold (`#g1-8211`, `#g1-8250`) is superseded by the [classroom-timing ruling](../decisions/2026-09-16-chapters-prepared-sync-timed-by-classroom-use.md). Three records keep a one-line pointer, each directly under its block's stub: the drop of `docs/c119-closeout` (`#g1-8734`), [USER]'s answers of 2026-09-16 to four overnight questions (`#g1-8894`), and why `data-summary` is not exposed to screen readers (`#g1-8131`), which `tools/cnxml-render.js` reaches through §C126 row 4 and "the newest ⏩ RESUME".
  - **[USER]'s rulings on chunk 6, 2026-12-05:** turning `annotateEn` off keeps a one-line pointer with two links, to its blockers (`#g1-11231`) and to the durable fix for the index's English keys (`#g1-10357`), and the gate section of the [vefur handoff](../handoff/2026-09-02-vefur-term-english-contract.md) gains a ✏️ line marking the `<dt>` choice settled (ruled 2026-10-03) and linking to those blockers. Three more records keep a pointer: `docs/_generated/tools.md`, which lists no `.cjs` tool (`#g1-11202`); the inert translations left in chemistry's `math-label-map.json`, with the cheap fix (`#g1-11231`), which measured 6 at `3b4abd647` with the code's own `SHORT_LABEL_MAX` and allowlist, where the record says 7; and [USER]'s deferred request of 2026-09-04 for a math review and comment surface in the editor (`#g1-11231`). Four are moot: a server test that may fail in CI under load, the deferred check of the monthly backup-verification log, the caution on `install-cron.sh`'s heredoc quoting (all `#g1-11231`), and why organic's glossary file jumped on 2026-09-03 (`#g1-11202`). C119's incident record and C120's description are archive-only. The name §C122 is left as it is: in the 2026-09-05 block it meant the plus/minus removal set, while the item `## §C122` is numbered wire delimiters.
  - **[USER]'s rulings on chunks 4 and 5, 2026-12-05:** six records keep a pointer: hash coverage for chemistry's `01-source/media/` images, and rows for `books/<slug>/media/` and `figure-text/` in CLAUDE.md's permission table (both `#g1-10191`); [USER]'s decision on the deliberate §C88 `src` omission for table-cell media, the 29 appendices table-cell alts; pruning resolved entries from chemistry's glossary collisions baseline, which still lists 11 at `3b4abd647`; why a paid figure batch never runs alongside heavy work (these three `#g1-9304`); and the figure driver's false "hole here" message for raster-only figures, P5 (`#g1-9769`). Two staying items gain a ✏️ line that links to the closure that moved: the 169 media nodes with no `src`, fixed by P2 on 2026-09-12 (`#g1-9304`), where `main` at `3b4abd647` measures 1 left, the deliberate one; and step 1 of the glossary path, "Build a CORRECT chemistry removal set", done by 2026-09-06 (`#g1-10299`). Moot: the lesson against filtering figures by a `CNX_Chem_NN_` filename prefix, the lesson to drop identity pairs before counting figure-label residue, the test that checks corpus counts before violations, the box.com completeness check, the ban on an aspect-ratio or ink-extent gate for superseded artwork, the `fit_circle` guard's missing test, and the "look for the fifth" lesson. Settled by measurement, with no ruling needed: the per-asset-class MT-preview handover to vefur has a home, line 327 of the [figure-driver spec](../superpowers/specs/2026-09-06-m5-figure-driver-design.md); the 2026-09-06 "leave `SI` alone" exception is superseded by the c19 exclusion of `SI` and `Si` from chemistry's book layer (2026-11-18); Dependabot PR #427 was closed on 2026-09-10; and the two design questions once named in the figure code are settled or gone. C132's record is archive-only.
  - **The citation the second round left open resolves:** item line 10715's "the 2026-09-29 RESUME entry" is the entry dated 2026-09-29 inside the 2026-09-26 block of Group 2 (line 7756 at `f65728899`), which stays.
  - **The read (R4) is complete.** Six reader agents each read one chunk at `0201340a7`, whose 70 blocks are byte for byte the ones that move here, and all six reports pass the mechanical check (every quote is in its cited line; every home is outside Group 1 and is not a stub). Claude read five blocks itself before opening any report, and in each of them the readers found every open line Claude found. Claude read every line the reports mark as having no other home and checked each claim against `main` at `49ddebb36`, which settled four of chunk 5's verdicts without a ruling (above).
  - **Nothing is open before this slice lands.** The false test-header comment recorded at `#g1-8734` is fixed on `main` by #912 (`3b4abd647`). The slice was rebuilt on that commit; between `49ddebb36` and `3b4abd647` only that test file changed, so the register, `books/`, `tools/` and `server/lib/` are byte-identical and every measurement above holds at both.
- **Group 3, R3's read of the 2026-09-02 block, 2026-12-05.** Nine reader agents each read one chunk of its lines 9096–9787 at `4e97ab7fd` and reported every open item with its other home or none. All nine reports pass the mechanical check: 674 entries, 425 closed, 196 with a live home and 53 with none. Claude read every item marked as having no other home and checked it against `main`. Nothing has moved.
  - **[USER]'s ruling, 2026-12-05: every organic and withheld-book item with no other home is moot under §C190.** §C190 stops organic. Biology, microbiology and physics are withheld by the [2026-08-22 two-book ruling](../decisions/2026-08-22-two-book-focus-and-publication-withdrawal.md) (§C109), and their items are moot on the same terms. The ruling also covers the items some readers had already closed on the stop or the withholding alone, with no other record. Line numbers are at `4e97ab7fd`.
    - **Organic, ten items:** E2's blind spot on organic grew from 414 to 1,016 unmatchable markers at the re-extract, and a swallow inside one of them is invisible to E2 (9167); ⑮, the segment editor's marker highlighting (`server/public/js/marker-highlight.js`) has no `span` case (9178, 9230), and chemistry carries no `[[span:` marker against organic's 1,071; deferral ③'s trigger, any change to `tools/lib/exercise-html.js`, fired on 2026-09-22 (`362ea43c4`) and nobody re-checked the double-escape class on the exercise path (9259), which only organic has; organic's committed term count is 840, not the 841 §C73 records (9669), where line 10244 still reads "851 → 841"; organic's half of the owed vefur sync (9096); the redirect rows for organic ch03's three renamed pages (9107); organic has no `math-label-map.json` (9377); organic's first run (9423); publishing organic in mt-preview, step ③ of the [LEAD]'s sequence (9513); and the ~94 ISK six-term probe on `m00033`, on which nothing depended (9699).
    - **Withheld, thirteen items:** ⑥, physics `net → alhæfð runa`, which [USER] ruled log-only (9273; also 9199 and 9302) — since the 2026-09-04 short-label ruling, `resolveLabel` renders `net` in English with both a glossary row and an overlay entry for it (run 2026-12-05, with `ice` and `moles` translating as the controls), and physics's 15 published pages carry no `alhæfð runa`; the six physics words left unjudged beside it, `ice`, `box`, `gas`, `end`, `air` and `gap` (9273), five of which render in English for the same reason, while `ice` is on the allowlist; the withheld books' glossaries, never swept for wrong-sense homographs (9382, ⑤); physics's `01-source/media/README.txt`, OpenStax boilerplate with no provenance value, which the source archive's manifest and its completeness check both leave out (9532); the alt write-back pins in `tools/__tests__/alt-writeback-corpus.test.js`, which cover chemistry and organic only (9556); 41 physics alts on id-less `<media>` directly in a `note` (40) or a `problem` (1), never extracted because the `!media.id` guard skips them, a deliberate guard pinned by `tools/__tests__/cnxml-extract-bare-media-alt.test.js` (9574); alt segments the extractor emits from commented-out XML in four physics modules, m42296, m42456, m42493 and m42531 (9583); 6 commented-out `alt=` against 5 emitted segments in those modules, never reconciled (9583); the inject and render owed for microbiology ch05 (9672, 9720, 9725); the dropped bolds in microbiology `m58782` and `m58783`, which no live record names (only `m58781` is pinned, in `tools/__tests__/api-translate-bracket-delta-gate.test.js`; 9125); publishing biology's §C13 fix for ch03 and ch05 (9754, 9783); §C17's hand pass over biology's drift-prone pending edits, whose only other record is the closed-items archive (9763); and the two nginx redirects in the [LEAD] queue (9783), which Claude identified from CLAUDE.md at `e570ed0b0` as biology ch03's renamed sections `3-1-myndun-lifraenna-storsameinda` and `3-4-protein`, and which vefur's `sectionRedirects.ts` does not carry.
  - **[USER]'s rulings on the other 28 items with no home, 2026-12-05, ruled in chat.** These are R3's chemistry and general items; #916 had already settled two more in place (9381, §C73's closure line, and 9510, the source of §C80's "368"). Claude put each with a proposed choice and what was measured that day, on `main` at `cd5191e1a`, and [USER] accepted every proposal. LIFT gives an item's open part a register item of its own. FIX corrects it, so nothing stays open. DROP leaves the line to the archive with the block, with no live home. A ruling is not the work: the LIFT items are built on their own branch, the FIXes later. Line numbers are at `4e97ab7fd`.
    - **Plan C, asked first: superseded for good.** Two of the DROPs and one FIX below rest on it, and so does the last ruling on what breaks.
    - **LIFT, 3 items:**
      - 9178, 9261: no test checks either free QC tool's own verdict or exit code (⑩).
      - 9284: inject's fidelity manifest is built from the committed `03-translated` tree, so a module inject refuses is reported from its old file.
      - 9272: the goldens classification JSON's unfinished parts: passing tests whose premise is false, files never swept, and a third `readAlt(…, getSeg)` site.
    - **FIX, 10 items:**
      - 9199, 9273, 9305: the census rule for `.backup.*` files (count a `03-translated` tree with `find … -name '*.cnxml'`, never a bare `grep -r`) becomes one line in the project memory's lessons note, beside its notes on those backups; none exist on the dev box today, but `cnxml-inject` writes them again.
      - 9128: `test-malstadur-api.js --test <id>` runs one test but rewrites the tracked full-suite `test-results/api-marker-survival.md`; a one-test run gets a file of its own.
      - 9263: `source-roundtrip-check.js` lists at most 4 differences per category; its summary row already prints each total, so it gains an "N more (use --verbose)" line.
      - 9271, 9281: inject writes `list-type="bulleted"` where the source has none (⑤, not reader-visible); chemistry's 133 lists go into the row in `docs/pipeline/cnxml-fidelity-gaps.md`, with no code change.
      - 9135: CLAUDE.md's whole-segment-marker rule is narrowed to the colon form, citing the T1.22 probe (`test-results/c118-16-whole-segment-paired-probe-2026-09-02.md`) and the `[[b:]]` result, and pointing to `PAIRED_WIRE_TYPES` rather than listing types.
      - 9151: the `inline-markers` skill makes the same claim and its table has no paired wire form; fixed with CLAUDE.md's rule.
      - 9168: `cnxml-extract.js`'s "ORDER IS LOAD-BEARING" comment on the span pass says instead that the order was measured not to matter for three shapes and is kept as a precaution.
      - 9430: two `remt-ctx.js` comments name the two trees, `02-for-mt/` and `02-structure/`, instead of "the generated trees".
      - 9730: §C49's `Shape:` line gains a dated note that its raw U+0001 is deliberate evidence, so the warning outlives the block.
      - 9532: the off-box source archive's two open asks, further copies and [USER]'s sha256 check of the OneDrive copy, move into §C109, whose line hands them to "the top block".
    - **DROP, 15 items:**
      - 9219: m68662's 69 exact residues are contributor names and affiliations (68 list items and one bold author line), where English is correct.
      - 9562: the in-paragraph alt counts 233 and 214 were never reconciled; the line itself says "reported, not forced", and nothing depends on it.
      - 9148: `remt-checks-mt.js`'s docref pattern `[^\]|]*` cannot read nested brackets; chemistry's 111 docrefs hold none, and §C115 is closed.
      - 9150: the residue check needs a colon, so a colon-less `[[docref]]` leak is caught only by `api-translate.js`'s leak guard, which sits where that form is made.
      - 9145: positional docref id re-attachment cannot see a same-count reorder by the MT; an accepted risk, as for term and fn.
      - 9146: nested markers inside docref link texts are model-editable and a loss there is invisible to the gate; chemistry has none.
      - 9373: the MT wire's glossary filter matches SEG markers in the chunk text; the glossary is off the wire.
      - 9378: `findGlossaryCollisions` keys on identical headwords and cannot see a contradictory pair; the measured pairs' bad rows (`phases`, `rays`, `boil`) are gone from chemistry's export.
      - 9430: `remt-ctx-contract.test.js` derives read keys by regex and cannot see an aliased read; its named case, E9, has no live caller once Plan C is superseded.
      - 9262: the producer of the `-segments-links.json` sidecars (⑪) is named in §C224: `protect-segments-for-mt.js`, removed in #888.
      - 9197: the hold on raising vitest's `hookTimeout`; `findTermsGolden.test.js` passes on its own in under a second, and a later entry puts the full-suite timeouts down to concurrent load.
      - 9194: a sweep for non-vacuity guards that sum over their own set; the lesson is already in the project memory, and no other instance is known.
      - 9478: 17 stale prod stashes, benign and inert; dropping them is [USER]'s call on the box at any time.
      - 9297: a sixth live count for the L126 list; it counts organic's 8 modules.
      - 9413: a driver must read the raw `estimateIsk`, not the rounded print; Plan C's driver will not be built.
  - **[USER]'s rulings on what breaks if the block moves, 2026-12-05, ruled in chat, each as Claude proposed.** A pointer that cites the block as evidence is re-pointed to the archive. A pointer that relies on it for status, and a record held only here, get a live home first. All of this is built with the block's move, except ⑰'s lift, which goes with the LIFT items. Line numbers are at `4e97ab7fd`.
    - ⑰, `annotateInlineTerms` corrupting a term nested two levels deep (9176, 9208): its only home is §C118's ledger in this block, and three live lines send readers there (register line 237, the per-chapter loop plan's line 472, this list's line 232); lifted, and all three re-pointed.
    - §C116's full account is only here (9384–9409), while CLAUDE.md and `api-translate.js` point to "active register §C116": a closed one-line §C116 item linking to the archive, so both keep working unchanged.
    - `docs/archive/removed-paths.md` names this block as a place that mentions a removed tool: re-pointed to the archive.
    - §C109 and register line 9620 send readers to "the top block" (9532): covered by the off-box archive FIX above, and line 9620 is re-pointed to §C109.
    - `tools/lib/bracket-body-check.js` says no check validates `link`/`fn` body text against the source and calls it "a scope decision for the register", which no register line recorded: ruled out of scope, and the comment will cite this ruling.
    - §C88's done-record (9550, 9559), with no §C88 item anywhere: a closed one-line item linking to the archive.
    - §C117's record, held only here: a closed one-line item linking to the archive.
    - §C118's deferred-work ledger: a closed one-line item naming where each open entry went.
    - §C67's eliminations (9688–9698) and the chapter 20 gate's pre-registration (9702), research evidence: one pointer line in §C67 to their archive anchors.
    - Plan C superseded: the six CLOSED verdicts that rest on it stand (9429, 9430, 9432, 9449, 9472, and halves of 9436 and 9438); §C82's title ("12 TASKS REMAIN") gains a dated note, which also records that E9, declared driver-only by `remt-sweep.js`, has no caller; and `docs/superpowers/plans/2026-08-24-c82-plan-c-driver-and-ledger.md` gets a SUPERSEDED banner.
    - **Checked first:** Claude scanned the readers' 196 HOME verdicts for a home inside the block, in the archive, on one of the pointer lines, or naming §C88, §C116, §C117, §C118 or a ledger. All 24 hits point to a live home outside the block or are covered by the rulings above on ⑰, on `link`/`fn` body text, on §C117 and on Plan C.
  - **Two corrections found while building the FIX items, 2026-12-05. Neither changes a ruling.**
    - 9271, 9281 (`list-type`): the premise is false for chemistry today. Its 133 bare lists all sit in `<md:abstract>`, and none gains `list-type`: 0 of 133 in the committed `03-translated/mt-preview`, and 0 of 133 through today's in-memory extract → inject round-trip. A bare body list does gain it, which is the control. The row in `docs/pipeline/cnxml-fidelity-gaps.md` records that, not 133 affected lists.
    - 9135 (CLAUDE.md's whole-segment rule): "the colon form" does not tell the two cases apart, since `[[b:text]]` is a colon form too and translates. The rule is narrowed to the measured shape, a whole-segment `[[docref:text|target]]`, and the other types are called unmeasured.
- **Group 3 slice, 2026-12-05: the 2026-09-02 block moved, from the register at `fe939cde6`.** It is now Group 3 of [the archive](../history/2026-12-05-register-superseded-resume-blocks.md#g3-9183), word for word behind a provenance line (R7), and a stub holds its place in the register (R6). The register goes from 3,351,028 to 2,874,125 bytes and the archive from 376,113 to 855,965. Everything below is built on R3's rulings above on what breaks if the block moves.
  - **In the block first (W4):** its two "top block" lines, 9628 and 9707 at `18dd63a09` (9541 and 9620 at `4e97ab7fd`), gained ✏️ notes naming §C109 in this slice's first commit (`fe939cde6`), so the archive copy carries them. #919's seven ✏️ notes were already in the block.
  - **Closed one-line items (W2, W6, W7, W8):** C118, C117 and C116 above C115, and C88 between C89 and C87. The archive keeps one anchor per block, so the rulings' "archive anchors" are read as that anchor, and each line names its record's bullet by date and opening words. C118's line names where each of its open entries went, ④ to ㉑. ⑳ is split there: its organic entries were repaired on 2026-09-02, and of the four left, m58781 is the bracket-delta gate test's pinned firing case while m58782 and m58783 are moot on the withheld-book ruling above.
  - **§C67 (W9):** one pointer line above its severity line, to the eliminations and the chapter 20 pre-registration, both in the block's 2026-08-12 bullet on PRs #392 and #393.
  - **`docs/archive/removed-paths.md` (W3):** four rows name this block, not one: 51, 98, 101 and 184. Each row's removed tool occurs in the block, and each row now links the archive. Row 103 names a superseded block too, but its tool does not occur in this one, so it is unchanged.
  - **R5's parenthesis is overtaken:** it says C88 and C117 have records only in Group 2 or Group 3 blocks, "which are not moving". The Group 3 block moved on R3's rulings; C199's record stays in Group 2.
  - **A census after the move** found no other live pointer that loses its target. Two live lines cite a dated bullet inside the block, "the 2026-08-30 RESUME bullet": the register's §C82 L138 sub-bullet, whose ✏️ names the 2026-09-02 block, and this list's third round, which describes that line. Both resolve through the stub. Nine ids the block mentions have no top-level item (C35, C38–C41, C43–C46); each is defined as a nested sub-bullet outside the block, so none loses its record. No test or tool reads the four files changed here: the code and test files that name `removed-paths.md` or the register do so in comments.
  - **Checked** by `g3.py` (off-repo), on the committed tree: the block, less its nine ✏️ notes of 2026-12-05, is byte for byte the 692 lines the nine readers read (9096–9787 at `4e97ab7fd`); rebuilding the register from the archive gives `fe939cde6`'s; the live block is unchanged; no id is lost, and C88 and C116–C118 are each defined once; the closed-items archive is unchanged and the block archive is its base plus this entry; every new link resolves; `removed-paths.md` undoes to its base; the U+0001 count stays 3; and each entry ④–㉑ sits in exactly one bucket of C118's line, whose destinations all resolve. Fourteen controls, each damaging one thing, fail exactly the checks expected, and the clean build fails none.

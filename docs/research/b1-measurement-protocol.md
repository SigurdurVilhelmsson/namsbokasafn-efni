# B1 measurement protocol: post-editing extent and active time (G1.5)

Status: DRAFT — not frozen

This file fixes, before any data exists, how the B1 measurements of the chemistry editing study are taken and
analysed. Once frozen it is registered unchanged on OSF, which gives it an independent timestamp and a citable DOI
(design B-2). Until then it is a draft: it steers the builds of the ticks (PR 2) and of the calibration (PR 3), and it
is frozen after the scripted calibration and the stopwatch check pass, before any consented editor's first row (design
B-3 and §6.5).
In this draft, `[RULING NEEDED]` marks a value [USER] has still to rule, and `[PROPOSED]` marks a value no source fixes, which the draft proposes with its reasoning; the freeze replaces every one of them, and this sentence with them.

**Sources.** "The design" is
[`2026-11-28-b1-measurement-protocol-ticks-calibration-design.md`](../superpowers/specs/2026-11-28-b1-measurement-protocol-ticks-calibration-design.md).
"The served-version design" is
[`2026-11-03-served-version-and-event-log-design.md`](../superpowers/specs/2026-11-03-served-version-and-event-log-design.md).
"The Skerfur plan" is [`2026-10-23-skerfur-development-plan.md`](../plans/2026-10-23-skerfur-development-plan.md),
whose §4.1 lists what this protocol fixes and whose §8 holds the SD6 row of open parameters. Where two sources
disagree, the later decision record governs, and this file says which.

## P1. Purpose

B1 measures two figures for the chemistry book (the Skerfur plan, §4.1, "Contract"; the design, §1):

1. **The extent of change** from the machine translation to the approved final text, at character level and at word
   level, for every unit in the population (P2);
2. **The editors' active post-editing time** per 100 characters, measured systematically from the moment the
   instruments are live.

Both are reported only in aggregate, under the cell rule (P10), and never used to compare editors. **B1 data is never
used to verify, adjust or audit anyone's hours, pay or workload.** A throughput check uses pooled figures or unit
counts (the Skerfur plan, §4.1).

**There is no control arm.** Every unit starts from the same kind of text, Fable's edit of the frozen machine
translation (P3). The decision against a control arm was made on 2026-10-28
([record](../decisions/2026-10-28-ai-term-pass-as-editor-suggestions.md)) and kept when the starting text changed on
2026-11-24 ([record](../decisions/2026-11-24-editors-start-from-fable-text.md)). Those records also decided against a
pre-registration; that concerned a comparison between conditions, which does not exist. This file registers a
measurement method and its analysis, not a comparison.

The method is fixed before any data exists because a method chosen after seeing the data weakens every claim built on
it, and the results are meant for a final report and for publication.

## P2. Population

A **unit** is one module file (the Skerfur plan, "Words used"). The population is fixed by the study freeze: the tag
`freeze-efnafraedi-2e-2026-11-25` (commit `ab8a02302`) and its manifest,
`books/efnafraedi-2e/freeze/freeze-efnafraedi-2e-2026-11-25/freeze.json`, whose sha256 at the tag is
`8e8a28b6927ac0baeff546f19c2dd746a31c71fa9084b6a3bd0cb9bc9655ea89`.

- The manifest lists 170 units: 149 module files (a `moduleId` of `m` followed by digits) and 21 `chapter-metadata`
  units, one per chapter, each holding one segment (the chapter's title).
- **The population is the 134 module files outside chapters 1 and 2:** 120 in chapters 3–21, 1 in chapter 0 (the
  preface) and 13 appendices. This is the contract's 134 (the Skerfur plan counts 149 module files, less the 15 of
  chapters 1–2).
- **Chapters 1 and 2** (15 units) are captured and reported as their own stratum (P9).
- **The 21 `chapter-metadata` units** are not module files, so they are outside the 134. How they are reported is a
  proposal: `[PROPOSED]` (P15, item 12).

**Segment classes**, under D12 ([record](../decisions/2026-10-28-d12-and-editor-licence-answers.md)):
- **prose;**
- **alt texts**, which get full review and are timed like prose;
- **table summaries**, which get flag-only review (terms, numbers and flags), sit in their own tier and are never
  marked human-verified.

Distance and time are reported by class where the cell rule allows it (P10).

**Complete.** A unit is complete when a head editor who is not its owner has signed it off
([record, 2026-11-28](../decisions/2026-11-28-one-sign-off-per-unit-head-editors-own-terms.md)). Its final text is its
text after that sign-off (P3). Per segment, the end-of-editing export records `complete`, `reviewed-but-unapplied` or
`unreviewed` (the served-version design, §5.19).

**The pilot.** Pilot units are in the population. The pilot reads instrument health only (loss, coverage and
calibration), and no figure is reported from the pilot alone (the Skerfur plan, §4.1).

## P3. Text layers and data

Three layers are compared (the design, §6.2 P3):

- **Pure:** the machine-translation API output as received (`02-mt-output`), frozen by the manifest. Hand repairs made
  before the 2026-11-05 ruling (commits marked `HAND REPAIR`) and re-requests through the API are documented steps,
  reported separately.
- **Served:** Fable's edit of the frozen machine translation, which is the text editors start from
  ([record, 2026-11-24](../decisions/2026-11-24-editors-start-from-fable-text.md)). The manifest's `fable` layer fixes
  it. This supersedes the Skerfur plan's §4.1 note that every unit starts from pure MT.
- **Final:** the text after the head editor's sign-off, as it stands in `03-faithful-translation` at an end-of-editing
  tag, named when it is cut. `server/scripts/export-served-versions.js` exports it with each segment's hash and state
  (the served-version design, §5.19).

**What a research figure may read** (the served-version design, §5.22, as [USER] read it in answer A1):
- the research database, `research.db`;
- `served_text_versions`, joined by value (`version_key` or the hashes), never ordered or compared by its integer ids,
  whose order follows serve order and so acts as a clock;
- `module_opening_inflight`, the opening snapshot;
- a per-module yes/no, *opened after the first switch-on*, which an admin script derives and writes into
  `research-exports/`, never the times themselves;
- `research_capture_losses`, as counts per consent interval, never joined to an editing row;
- committed repository files: pure MT, the change logs, the freeze manifest and the end-of-editing text.

A research figure never reads an editing record: `segment_edits`, `segment_acceptances`, the opening times in
`module_openings`, the switch times in `book_switch_events`, the suggestion view's editing rows, `research_consent`,
`activity_log`, `analytics_events` or the request log. The end-of-editing export and the contract figure are not
research figures.

**Who reads the data.** No Claude Code session reads the research database, a named editing row or a log that names
an editor. Analysis code is written and tested on synthetic data, and [USER] runs it on real data.

## P4. Distance

**Normalisation** (the design, §8.1). Each text passes through, in order:
1. **the editor view:** the same normalisation as machine-translation acceptance
   (`acceptanceService.editorViewOf`, over `tools/lib/mt-normalize.cjs`);
2. **Unicode NFC;**
3. **markers:** each bracket marker type is classified as *keep inner text*, *one token* or *drop*, and each
   `[[MATH:n]]` becomes one token. The classification table is a proposal: `[PROPOSED]` (P15, item 10);
4. **characters:** Unicode code points, so þ, ð, æ and a composed á count as one each; each MATH token maps to one
   private-use code point, unique per `n`;
5. **words:** maximal runs of letters, digits and combining marks, with internal hyphens and apostrophes, plus each
   MATH token. Punctuation is not a word.

**Edit distance** (the design, §8.2) is the Levenshtein distance over those tokens, at character level and at word
level. It is computed by two independent implementations, Wagner–Fischer dynamic programming and Hyyrö's block-based
bit-parallel algorithm, and a value is reported only when the two agree. Segments are paired by segment id and
occurrence.

**Outputs** (the Skerfur plan, §4.1, "Two distance outputs"):
1. **The contract figure:** per unit, the distance from pure to final over every segment of any origin, for each of
   the 134 units, with the final text taken at the end-of-editing tag. It reports *n complete of 134*, plus the
   reviewed share of the rest.
2. **The research decomposition,** by origin and segment type:
   - pure → served, served → final and pure → final;
   - hand effort, measured from the text after the last whole-text assist (P7);
   - each unit as it stood at its first completion;
   - changes after completion (B3's term propagation) reported separately.

## P5. Time

**Where time is captured.** On the two pages where editing work is done: the segment editor, and the book glossary
page, where head editors decide terms (the design, B-1). Time on any other page is not captured, including the shared
terminology page `/terminology`, where chemistry's terms are not decided.

**The tick** (the design, §7.4). While the page is visible and focused, the browser records one tick every
`TICK_MS`, whether or not anything happened, until the time since the last activity exceeds `TICK_IDLE_CAP_MS`, and
resumes at the next activity. Activity is a trusted keydown, mouse-down, wheel, scroll, input or touch event. A tick
holds:
- `seq`, a sequence number per session (a gap is a loss, P8), and `kind`, `tick` or `modal`;
- `durMs`, from `performance.now()`, capped at `TICK_MS` for a tick; time spent away never becomes a duration;
- `idleMs`, the time since the last activity, and `acts`, the activities since the previous tick;
- on the first tick after the editor returns to the page, `awayMs` and whether they returned to the same segment;
- the active segment (chapter, module, segment, occurrence), on the segment editor;
- `wallMs`, the computer's clock, kept only to detect clock anomalies (P8);
- the **mode** and the server's time, both set by the server.

A **modal record** is written for each native confirm, prompt or alert, with its purpose (`propagation`,
`review-note` or `other`) and its whole length.

**The mode** is set by the server (the design, §7.6):

| Page | Condition | Mode |
|---|---|---|
| book glossary | — | `term-decision` |
| segment editor | a modal record with purpose `propagation` | `propagation` |
| segment editor | the editor holds the chapter | `editing` |
| segment editor | someone else holds it | `review` |
| segment editor | no one holds it, or the lookup failed | `unassigned` |

A head editor working in a unit someone else owns is in `review` mode, even while editing there: head editors may edit
anywhere in their book.

**Active time** is computed at analysis, never in the browser (the design, §8.3), so the idle threshold can be applied
across its whole range. A tick covers the interval `(t − durMs, t]`, and the last activity was at `t − idleMs`. Its
active part is the portion of that interval within the idle threshold after the last activity:
`clamp(idleThresholdMs − (idleMs − durMs), 0, durMs)`.
- **Reading time counts** as active time (the SD6 row).
- **A modal record** counts in its mode; how much of it counts is a proposal: `[PROPOSED]` (P15, item 9).
- **Lookup time:** an absence of at most the lookup limit that returns to the same segment is its own component and is
  never added to active time.
- **Overlapping sessions** of one editor, on two browsers or devices at once, never count the same span twice (P8).
- **Components reported separately:** review-mode time, lookup time and term-decision time (the SD6 row; B-1).

**Metric.** Active time per 100 English source characters is primary; per English source word and per 100 Icelandic
characters are secondary (the Skerfur plan, §4.1). The characters counted are defined in P6.

**Open:**
- the estimand's exact form, `[RULING NEEDED]` (P15, item 1);
- the idle threshold and its sensitivity range, `[RULING NEEDED]` (P15, item 2);
- the lookup limit, `[RULING NEEDED]` (P15, item 3).

**The parameter block.** Every number the code also uses is held once here, in the block below. Its keys are the
names of the code's constants, and a test asserts that the code and this block agree (the design, §6.2). `null` marks
a value not yet ruled; the freeze fills every one. `TICK_IDLE_CAP_MS` is provisional: it must be at least the top of
the sensitivity range once that is ruled (the design, §7.12). `CELL_FLOOR` is the cell rule's floor (P10).

```b1-params
{
  "TICK_MS": 5000,
  "TICK_IDLE_CAP_MS": 1800000,
  "QUEUE_MAX": 720,
  "BEACON_MAX_BYTES": 60000,
  "INGEST_MAX": 1000,
  "SESSION_RETRY_MS": 300000,
  "PREV_SESSIONS_MAX": 20,
  "OUTAGE_CHECK_MS": 300000,
  "CELL_FLOOR": 3,
  "IDLE_THRESHOLD_MS": null,
  "IDLE_SENSITIVITY_RANGE_MS": null,
  "LOOKUP_LIMIT_MS": null,
  "LOSS_LIMIT_SHARE": null
}
```

## P6. Character counting

Which characters enter the denominator is a proposal: `[PROPOSED]` (P15, item 5). It is the English source characters
of every segment in the unit, after P4's normalisation: a `[[MATH:n]]` counts as one character, and a marker counts
only its kept inner text. The Icelandic character count applies the same rule to the final text. Source words are
counted by P4's word definition.

## P7. Assists

The event log keeps three vocabularies apart (the served-version design, §5.10):
- **the write path**, set by the server: `editor-save`, `propagation`, `re-attach`, and reserved values for later
  routes. `propagation` (today's repetition route) and `propagated` (B3's term propagation in inflected forms) are
  different write paths and are never merged in analysis;
- **the item type**, claimed by the client for each item in a save: `repetition-insert`, `term-insert`,
  `markup-wrap`, `ai-suggestion`, `rule-suggestion`, `draft-restore`;
- **the acceptance origin** of a machine-translation acceptance: `single` or `keyboard-stream`.

Assists are labelled by type and reported as their own category. Hand effort is measured from the text after the last
whole-text assist (P4). Since the 2026-11-24 record, the term pass is no longer shown to editors, so some item types
may never occur; each is reported as found.

## P8. Data quality

- **Loss.** A session's loss is the share of its sequence numbers that never arrived, counted against its final
  sequence number where that is known, and otherwise against the highest one received. A loss limit is a proposal:
  `[PROPOSED]` (P15, item 6).
- **Sessions whose end is unknown** (no final sequence number ever arrived) are counted and reported as their own
  figure, and are never dropped.
- **Outages of the research file.** An in-process monitor records each change between available and unavailable,
  every 5 minutes, without naming anyone (the design, §7.5). Time lost to an outage is reported as outage windows, to
  the nearest 5 minutes, never as a per-session rate. A session refused during an outage leaves no row at all.
- **Clock anomalies** are flagged and reported: `[PROPOSED]` (P15, item 8).
- **Overlapping sessions** of one editor: `[PROPOSED]` (P15, item 7).
- **Units where a non-consenting editor acted.** An act by an editor who has not consented is never logged, so where
  such an editor approved, rejected or applied a consenting editor's work, the unit's completion cannot be derived
  from events alone (the served-version design, §5.9). How such units are counted: `[PROPOSED]` (P15, item 15).
- **Every exclusion is reported,** with its count and its share of the population.

## P9. Strata and exclusions

- **Chapters 1–2:** captured, and reported as their own stratum.
- **The `chapter-metadata` units:** `[PROPOSED]` (P15, item 12).
- **[USER]'s own edits:** a declared stratum or excluded, recorded in `editor_keys.stratum` (the served-version
  design, §5.16): `[RULING NEEDED]` (P15, item 4).
- **Calibration data,** from the scripted calibration and the stopwatch check, is never in the population. Both run on
  throwaway databases (the design, §8.4 and §8.6).

## P10. The cell rule

- Figures come only from pools of all editors, or from breakdowns along dimensions every editor contributes to.
- **Each cell holds units from at least three editors.** [USER] ruled three on 2026-11-26, checking the consent text
  against the data protection act (Act 90/2018, data minimisation): with about five editors, a cell of two would let
  each member work out the other's figures by subtraction (the SD6 row).
- Never by chapter, chapter group or calendar period.
- Never complementary cells, whose difference would expose a smaller group.

## P11. The intervention calendar

- Each change to the editing tool reaches every editor at once and is dated in this calendar.
- The line telling consenting editors that their active time is recorded is present from the first unit.
- Figures by period are descriptive only.
- Each unit's sequence number within its editor's work is a learning covariate.

## P12. No re-extraction

Chemistry is not re-extracted between the freeze and the end of editing, except as a dated protocol event with an old
→ new id map applied to every B1 table (the Skerfur plan, §4.1). Who writes the map is a proposal: `[PROPOSED]`
(P15, item 14).

## P13. The derived dataset

As [USER] decided it (the design, §6.3, decision B-4):

- **What it holds:** aggregate tables only, each cell at the three-editor floor (P10), with nothing about an
  individual editor; not de-identified per-unit rows. The tables are the published figures, plus the finer aggregates
  needed to check them.
- **Who makes it, and when:** [USER], after the last planned publication and before the raw research rows are deleted
  on **31 December 2029** (the retention dates,
  [record](../decisions/2026-11-21-retention-dates-2028-2029-2030.md)). It is built from the research database, so no
  Claude session makes or reads it.
- **Where it lives:** an encrypted file in [USER]'s own storage, off the server. Never in `research.db`, never in
  `research-exports/`, never in either backup tier.
- **Its server record:** one `research_derived_datasets` row holding its absolute path and sha256 as built. The
  retention script refuses to delete while no such row names a path outside everything that run deletes
  (`server/scripts/research-retention.js`, decision 12).
- **Its deletion:** on **31 December 2030**, [USER] deletes the file and every copy and records the deletion in the
  register; the server row stays as the record that the set existed. [USER] sets a calendar reminder at the freeze.

**Analysis copies** of the raw data: where they live, `[PROPOSED]` (P15, item 13).

## P14. Amendments

- **A frozen protocol is never edited.** A change after the freeze is a new, dated file in `docs/research/` that gives
  its reason and cites this file's sha256. Each amendment is registered on OSF as this file is.
- **B2's change categories and validation design** join as the first amendment,
  `b1-amendment-01-b2-categories.md`, before any B2 data exists (the design, §6.6).

**The freeze** (the design, §6.5), in order:
1. the scripted calibration passes on `main`;
2. [USER]'s stopwatch check passes, and its result is recorded in the register;
3. the log exemption for research routes is confirmed on production and recorded in the register;
4. [USER] rules every value in P15;
5. the freeze change fills the values in, replaces this file's banner with `Status: FROZEN <date>`, fills the
   parameter block and the code's constants together, and pins this file's sha256 in `server/lib/b1Protocol.js`;
6. a tag, `b1-protocol-v1`, on the merge commit;
7. [USER] registers the identical file on OSF, quoting the tag and the sha256;
8. a registration record, `b1-protocol-registration.md`, gives OSF's DOI, the date, the tag and the sha256. It is a
   new file, so this one is not touched.

From step 5 on, a test fails if this file changes, and no consent text can be listed before it.

## P15. Values open for [USER]

Each value below is ruled at freeze step 4 (P14). Items 1–4 are the SD6 parameters the Skerfur plan leaves open.
Items 5–15 have no source that fixes them, so this draft proposes each with its reasoning; all of them are applied at
analysis and change nothing the instruments capture. Items 16–17 are questions about the registered file itself.

| # | Value | Marker | Options, or the proposal and its reasoning | Fills |
|---|---|---|---|---|
| 1 | The estimand's exact form | `[RULING NEEDED]` | Total active time over total characters, or the mean of per-unit rates. The Skerfur plan leaves it open | P5 |
| 2 | The idle threshold and its sensitivity range | `[RULING NEEDED]` | Fixed before any data; no source gives a number. The range's top must not exceed the capture cap, `TICK_IDLE_CAP_MS` (provisionally 30 minutes) | P5; `IDLE_THRESHOLD_MS`, `IDLE_SENSITIVITY_RANGE_MS` |
| 3 | The lookup limit | `[RULING NEEDED]` | Fixed before any data; no source gives a number | P5; `LOOKUP_LIMIT_MS` |
| 4 | Whether [USER] is a participant | `[RULING NEEDED]` | A declared stratum, or excluded | P9 |
| 5 | Which characters enter the denominator | `[PROPOSED]` | The English source characters of every segment in the unit, after P4's normalisation; a `[[MATH:n]]` counts as one character, and a marker counts only its kept inner text. Every segment, because the contract figure covers every segment of any origin | P6 |
| 6 | The loss limit | `[PROPOSED]` | A session missing more than 10% of its sequence numbers is left out of the time figures; the left-out share is reported, and the figures are also reported with no session left out. Reasoning from the instrument: a failed send keeps its queue, the last beacon carries the tail, and the next session request recovers a lost final sequence number, so loss should be near zero; a session past a tenth has had a transport failure its time total cannot absorb | P8; `LOSS_LIMIT_SHARE` |
| 7 | Overlap | `[PROPOSED]` | Two sessions of one editor key whose tick intervals intersect. The intersecting span is counted once, and the overlap is flagged. Within one browser it cannot happen, since a tab ticks only while it has focus; it takes two browsers or devices | P8 |
| 8 | Clock anomalies | `[PROPOSED]` | A wall-clock step that disagrees with the summed tick durations by more than one tick. Flagged and reported, never a reason to exclude, because no duration comes from the wall clock | P8 |
| 9 | How a modal record counts | `[PROPOSED]` | In its mode, up to the idle threshold. Reading a confirm box is work, but an alert left open over lunch is not. The record keeps the modal's whole length, so this can be ruled otherwise | P5 |
| 10 | The marker classes | `[PROPOSED]` | The principle now (keep inner text, one token, or drop, for each marker type); the table lands with the distance library (PR 3), pinned by a test that every marker type the extractor emits is classified | P4, P6 |
| 11 | The stopwatch allowance for reaction time | `[PROPOSED]` | Proposed with the stopwatch runbook (PR 3; the design, §8.6): an allowance per stretch boundary, on top of the one-tick tolerance | P14, freeze step 2 |
| 12 | The `chapter-metadata` units | `[PROPOSED]` | Outside the 134, because they are not module files; captured like any unit; reported as their own stratum. Each holds one title segment, too little to pool with the population's units | P2, P9 |
| 13 | Where analysis copies of the raw data live | `[PROPOSED]` | Only in [USER]'s own encrypted storage, off the server and outside both backup tiers, never read by a Claude session, and deleted with the raw rows by 31 December 2029. They hold what the research database holds, so they keep its date and its protections | P13 |
| 14 | Who writes the re-extraction id map | `[PROPOSED]` | The change that re-extracts, as a dated amendment (P14) carrying the map as a committed file and the script that applies it to every B1 table; [USER] runs the script on production. The map is then reviewable and the research rows are touched only by [USER] | P12 |
| 15 | Units where a non-consenting editor acted | `[PROPOSED]` | A unit is *fully captured* only when its signed-off text can be derived by value from logged events and the end-of-editing text; otherwise it is *partly captured*: counted and reported, left out of per-unit time rates and of completion and suggestion-precision figures, and never imputed. The contract distance figure is computed from committed text, so it includes every unit | P8 |
| 16 | How the registered file names the investigator | `[RULING NEEDED]` | This draft writes `[USER]`, as every committed file in the repository does | the whole file |
| 17 | Whether the registered file carries the contract's credit sentence | `[RULING NEEDED]` | The sentence lives in a private file outside the repository and is not quoted here | the whole file |

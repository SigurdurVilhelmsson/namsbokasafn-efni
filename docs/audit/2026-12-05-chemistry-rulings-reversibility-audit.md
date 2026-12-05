# Audit: what would block or fail to record a reversal of a chemistry wording ruling

- **Date:** 2026-12-05
- **Asked by:** [USER], answer 3 of 4 on 2026-12-05: audit first, report before any change
- **Governing record:** [`docs/decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md`](../decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md)
- **Register item:** §C295 in [`docs/plans/2026-07-21-post-item17-followup-campaign.md`](../plans/2026-07-21-post-item17-followup-campaign.md). Status lives there, not here.

> **FROZEN EVIDENCE — banner-dated 2026-12-05.** This report describes the tree on branch
> `fix/c292-fable-title-rerequest` at the commit that adds it. It is *evidence*, never status. **If it
> disagrees with the active register in `docs/plans/`, the register wins.** Do not sync it; write a
> new audit instead.

**Nothing in this report has been changed.** The one exception the ruling allowed, the §C292 replace step, was fixed
on its branch before this audit (commit `7b1fdc3ef`; see *Already fixed*). Every other finding waits for [USER].

## How to read it

The ruling's test has three parts. A wording ruling must be:

1. **changeable in one clearly documented place;**
2. **reversible without rewriting history** (the earlier value and its reason stay recoverable);
3. **reversible with the tests still green** (a test may pin a frozen, dated artifact, never a ruled value as the
   current truth).

Each finding names the part it fails. *Blocks* means a correct reversal is refused or turns a test red. *Loses
history* means a reversal can be made but overwrites the earlier value in place. *Undocumented* means the place exists
but nothing tells a reviewer where it is.

## The answer in brief

- **No kind has one documented place to reverse a ruling today.** Every kind keeps its wording in two or more stores,
  and at least one store per kind overwrites in place.
- **Three things refuse a correct reversal outright:** the ruling-set compiler (a removal is final), the book term
  preferences (no path changes or removes a row), and the twelve kept figure copies (their wording exists only inside
  an SVG).
- **Several tests pin a ruled value as current truth,** so the first correct reversal turns them red (§ *Tests*).
- **No store marks a ruling as provisional.** The one field that looks like it, the export's `status`, is a selector
  fixed at `approved` that downstream code relies on.
- **Where a reversal can land depends on the layer** (§ *Layers*), and for the study units the Fable layer changes
  only by a re-cut, which is [USER]'s decision.

## Layers: where a reversal of any kind can land

| Layer | Can a reversal land here? | How |
|---|---|---|
| Pure MT (`02-mt-output`) | **Never** | CLAUDE.md § Purpose: "NO HAND REPAIRS TO PURE MT" ([USER] 2026-11-05). The 2026-09-27/28 `HAND REPAIR` commits that put the ruled titles there are recorded history, not a precedent. |
| Fable layer (`02-mt-fable`, chemistry's served MT) | **Yes, by a new recorded run** | A new amendments file, a newly compiled ruling set, the trial's `RULING_SET_PATH` moved to it, a segment re-request run, and a `segments` entry in `layer-sources.json`. Promote keeps every earlier run in the unit's `runs` (`used: false`). For a study unit this is a re-cut, [USER]'s decision; the freeze guard test goes red until the superseding manifest exists, by design. Since [USER]'s ruling of 2026-12-05 promote refuses the replace while the unit holds an editing marker. ✏️ On a frozen unit, which every chemistry unit is, an editor's save writes no editing marker, so for chemistry that refusal cannot fire and the re-cut authorisation is the only check. |
| Editors' layer (`03-faithful-translation`, the segment editor) | **Yes, once editors have the unit** | It ranks first for headings and slugs (`tools/lib/module-sections.js:252-255`), so it is also the only route that moves a URL today. It holds no chemistry text yet (a README only). |

## Already fixed on this branch (the one exception the ruling allowed, and what followed)

- **The §C292 replace allowed one change only** (a later re-request, or a return to the chapter run, was refused).
  Fixed in `7b1fdc3ef`: the replace proof now accepts any build its own provenance records, keeps every earlier
  re-request on record, and takes a declared revert (`run: null`).
- **The runner test pinned the ruling set's date** (`8f7051fef`), and **the promote test pinned it again**
  (`promote-fable-layer-segments.test.js`, found by this audit's terminology sweep). Fixed in `d068597ff`: it now
  asserts the set the run recorded.
- **Promote replaced a unit holding an editing marker.** [USER] ruled on 2026-12-05 that it must refuse; built in
  `fda9d0cc9`, modelled in `5fc946632`. A freeze marker does not refuse it (a re-cut [USER] authorises).
  - ✏️ *Measured after this report was first committed (same day):* on a frozen unit an editor's first save writes
    no editing marker (`writeMtLock` leaves any marker alone), so the marker stays the freeze marker and the refusal
    cannot see the edit. The freeze manifest `freeze-efnafraedi-2e-2026-11-25` records a freeze marker for all 170
    chemistry units, so for chemistry the refusal does not fire. Pinned by design in the test, the model and the
    replay; the question (which signal a re-cut authorisation should use) and [USER]'s ruling on it are in register §C292.

## 1. Terminology

### 1a. Compiled ruling sets (`tools/ai-review/compile-ruling-set.js`, `experiments/terminology-consistency/results/`)

- **Place:** a new dated amendments file plus a newly compiled set. Amendments files are append-only, and old sets stay
  on disk, so history is kept; a retarget keeps the old target as a competitor.
- **Blocks:**
  - **A removal is final.** `:509` documents it and `:531-532` enforces it ("names a headword an earlier file
    removed"); a test pins it (`ai-review-ruling-amendments-forms.test.js`). A removed headword can never be ruled
    again, so a removal cannot itself be reversed.
  - **A held (excluded) headword can never be ruled:** retarget, remove and forms refuse at `:556`; add refuses at
    `:538` ("already has rows").
  - **One amendments file per date, oldest first** (`:631-635`), and **one amendment per headword per file**
    (`:470`). A second reversal of the same headword on one date has nowhere to go.
- **Undocumented:** two consumers each hard-code their own "current" set: `tools/ai-review/term-pass.js:95`
  (2026-11-02) and `experiments/fable-editor-trial/lib.mjs:33-34` (2026-12-05). No document names one current set.
- **Resists, with a documented path:** the frozen-inputs test pins the 2026-11-02 set by path and hash; its header
  names the way out (a decision record that unfreezes it). `term-pass-apply.js` refuses a run made under another set
  (`stale-inputs`). So a reversal reaches the AI layer only through a new recorded run, which is the right shape.

### 1b. House-style terms (`server/lib/houseStyleTerms.js`, migration 051)

- **Place:** this file is the one owner (its header says so); migration 051 re-asserts it on every boot.
- **Blocks (tests):** five test files assert the live values: `houseStyleTerms.test.js:66-67` (`resonance` → `vok`)
  and the four dated ones (`houseStyleTerms2026-09-21`, `-09-23`, `-09-27`, `-11-01`), whose `RULED` tables run through
  a fresh database that 051 fills from the live file. They are not frozen artifacts. The trigonal-planar reversal set
  the precedent of deleting the entry and editing the test, and the file now says "Do not re-add it: the 2026-09-21
  test pins the reversal", so reversing back also goes red.
- **Loses history:** entries are edited in place (git only); 051 deletes a drifted `concept_term` row (`:110`) and a
  retired concept, and the deletes cascade, so editors' preference rows that pointed at the old term are lost.
- **Undocumented second store:** all 61 entries also sit in `ruling-set-2026-12-05.json` with the same Icelandic
  (recounted). Nothing keeps the two in step except a read-only snapshot script.

### 1c. Book glossary layer (`server/lib/bookGlossaryLayer.js`, migration 058, `books/efnafraedi-2e/glossary/book-glossary.json`)

- **Place:** this layer, which CLAUDE.md names for chemistry. History is kept: `book_glossary_change` is append-only
  with before and after values, and it reaches git.
- **Resists:** a preference row on the concept refuses the change; overriding a house-style term needs a confirm flag;
  a layer change holds the export until `--release-layer`, whose release check runs every test that mentions
  `glossary-unified.json`. Two of those may stop a correct reversal's release (inferred, not run):
  `remt-checks-glossary.test.js` asserts chemistry has carried no competition since c19, and
  `compute-glossary-subset.test.js` judges the live approved terms against a frozen corpus.

### 1d. Book term preferences (`server/scripts/set-book-term-preferences.js`)

- **Blocks:** the script only inserts (`:199`) and refuses to replace a different preference (`:177-183`, "not
  overwritten"). No code path changes or removes a row on purpose; only an upstream disappearance deletes one. The
  book layer refuses changes around these rows. No history (the header says the table has no column for who wrote a
  row). `setBookTermPreferences.test.js:77-79` pins `fjölatóma jón` as current.

### 1e. The export (`glossary-unified.json`, built by `server/lib/resolvedGlossary.js`)

- Built from the stores above, so not where a reversal is made. `status: 'approved'` is hard-coded (`:138`) and
  math-label substitution drops anything else, so **a provisional marker cannot reuse this field**.
- The 2026-11-14 rule against in-place correction of approved terms governs `terminology_translations`, which the
  export does not read; it does not reach the chemistry glossary.

## 2. Chapter and section titles

- **No single place, and the store that sets URLs is closed.** The ruled titles were hand-edited into `02-mt-output`
  (commits `f313fee32`, `42536323b`, `6417625c9`), which may no longer be hand-edited and is hash-pinned by the freeze.
  The slug comes from the reviewed-then-pure-MT order (`tools/lib/module-sections.js:244-255`, `:295`), so the Fable
  layer changes headings and contents labels but never a URL. The editors' layer is the only route that moves one.
- **A Fable reversal touches four inputs** (§ *Layers*), with the wording hand-written twice: in the amendment's `is`
  and in the `segments` entry's `expect`. The committed `layer-sources.json` holds no `segments` entry yet; they land
  with the re-cut.
- **Loses history:** `tools/lib/slug-map.js` is not regenerable (`:28`) and collapses chains on write
  (`:103-105`, `delete map.renames[to]`). A title that goes A → B → A keeps only B → A; the first hop survives only in
  git. Vefur's redirect rows (`src/lib/data/sectionRedirects.ts`, sister repo) are a hand-kept second copy.
- **A third title store, out of step:** `server/data/chemistry-2e.json` (editor UI, not reader slugs) was last changed
  2026-03-30 and differs from the rulings (ch04 reads "Stökkfræði efnahvarfa" against ruling K1's
  *Hlutfallaefnafræði*); `translate-chapter-titles.js` never updates a title already set.
- **Tests:** vefur's `sectionRedirects.test.ts:100` expects no redirect from `10-5-fastur-efnishamur`, the ruled K5
  slug. ✏️ It is a control against a from/to swap in the hand-kept table ("returns null for the NEW slug"); the
  sweep read it as a test a post-sync reversal would turn red, and that reading is the sweep's, not recounted. Two tests in
  `module-sections-served-layer.test.js` need at least one page where Fable differs from MT as a precondition; a
  reversal that brought every title into line would turn them red.

## 3. Math and equation labels

- **Two stores, one named:** the C160 record says a reversal is an edit to `books/efnafraedi-2e/math-label-map.json`
  and a re-inject, but its commit (`5c5dc6d95`) also changed `glossary/equation-text.json`, which the renderer reads
  and no test references.
- **Short labels need two places:** the short-label default sits above the overlay, so a short label localises only if
  it is on `LOCALIZABLE_SHORT_LABELS` (`tools/lib/math-label-inventory.js`); a map-only reversal is silently ignored.
  The allowlist's own comment documents this, and the `rxn` reversal is the precedent.
- **The opposite of provisional:** `RULED_ENGLISH_SHORT_LABELS` feeds `ruled: true` in `chapter-term-check.js`, which
  marks those rulings settled and drops them from each chapter's review questions.
- **Loses history:** the map and the constants are edited in place (git only); C160's answers and alternatives live
  off-repo (an artifact database and a local cache), and only the chosen values are in the repo.
- **A status field cannot go inline:** `resolveLabel` reads string values, so an object in the map would break the
  lookup.
- **Blocks (tests):** `math-label-short-labels-keep-english.test.js` (English for `cell`, `sys`, `surr` and others;
  `rxn` → `hvarf`; `mol`, `ice`, `day` allow-listed; the real map containing `rxn`); `chapter-term-check.test.js`
  (`rxn` via the overlay, reading the live map, though framed as a dated control; `cell` ruled);
  `cnxml-inject-equation-seam.test.js:61-68` (`rate` → `hraði`, on a copy of the real map).
- **Resists:** the render goldens byte-compare committed `03-translated` CNXML carrying ruled labels; a re-inject
  turns them red until regenerated with the documented `UPDATE_GOLDEN=1`.

## 4. Figure text

- **Blocks:** the twelve `keptCopies` in `experiments/figure-text-translation/figure-text.config.json` have no sidecar
  (recounted: 12 of 12); their wording exists only inside a June SVG that every run refuses to recompose, buy or publish
  over. Changing a word means un-keeping the figure and paying for a buy, or editing the SVG by hand.
- **Place, for bought labels:** editor approval (`figureReviewService.applyApprovedFigureEdits`), then a free
  recompose (`figure-run.js --stale`). A hand edit of a sidecar does not converge (read from the code, not run).
- **Loses history:** approval rebuilds the sidecar and overwrites `blocks` (the original MT survives only in git, or in
  `mtAlternatives` where two MT arms disagreed); `figure_block_edit` upserts in place.
- **A status field would be erased:** approval rebuilds the sidecar from a fixed field list, so any field it does not
  name is dropped.
- **Retire has no reverse tool:** `retire-translated-figure.js` deletes the copy (git is the backup) and has no
  un-retire mode.
- **Resists:** `heldBlockValues` are fingerprinted per composer version; reversing one means a composer version bump,
  a whole-book recompose, and every approval returned to `mt-preview`. The values are also held on a value sheet in
  `docs/handoffs/`.

## 5. Localizations

None exist for chemistry: `04-localized-content` and `04-localization` hold a README each. Nothing to reverse yet;
`docs/editorial/pass2-localization.md` already asks for per-change logs.

## Tests that pin a ruled value as current truth

A test may pin a frozen, dated artifact. These pin a live ruled value, so a correct reversal turns them red:

| Test | Pins |
|---|---|
| `server/__tests__/houseStyleTerms.test.js` and the four dated `houseStyleTerms2026-*.test.js` | the live house-style values, through 051 |
| `server/__tests__/setBookTermPreferences.test.js` | `fjölatóma jón` |
| `tools/__tests__/math-label-short-labels-keep-english.test.js` | the short-label rulings and the real map's `rxn` |
| `tools/__tests__/chapter-term-check.test.js` | `rxn` via the live overlay; `cell` ruled |
| `tools/__tests__/cnxml-inject-equation-seam.test.js` | `rate` → `hraði` on the real map |
| ~~`tools/__tests__/promote-fable-layer-segments.test.js`~~ | ~~the ruling set's date~~ (fixed, `d068597ff`) |

Not on the list, because they pin dated artifacts or resist with a documented regeneration: the dated ruling-set
tests, the frozen-inputs test, the render goldens, the study-freeze guard (by design until a re-cut), and the
`COMPOSER_TABLES_PIN`.

## Ranked: what blocks or fails to record a reversal

1. **The ruling-set compiler refuses a reversal of a removal, and any ruling on a held headword** (§1a).
2. **Book term preferences have no change or remove path and no history** (§1d).
3. **Titles: the ruled wording sits in pure MT, which decides URLs and may not be edited;** the slug map drops the
   middle of a chain; vefur's rows are hand-kept (§2).
4. **Twelve kept figure copies have no data source** (§4).
5. **Tests pin live ruled values** (§ *Tests*).
6. **One ruling, several stores, nothing linking them:** house-style terms and the compiled set (61 of 61); the math
   map and `equation-text.json`; the map and the short-label allowlist; two "current set" pointers.
7. **History lost on write:** 051's cascading deletes, figure approval, `figure_block_edit`, the math map and figure
   config edited in place, `server/data/chemistry-2e.json`.
8. **`RULED_ENGLISH_SHORT_LABELS` marks rulings as settled** (§3).
9. **No provisional field anywhere,** and the export's `status` cannot carry one (§1e).

## The status field: where it can live (a proposal; nothing built)

[USER] chose a status field in the data. The audit shows where a field can sit inline and where it would break a
consumer or be erased:

| Store | Inline field? | Why |
|---|---|---|
| Amendments files (ruling sets) | yes | a new dated amendment can carry it, and each compiled ruling already has an `id` (whether the compiler would carry a new field through is unchecked) |
| `houseStyleTerms.js` entries | yes | entries already carry `ruled` and `why` |
| Book glossary layer entries | yes | the change table keeps before and after |
| `layer-sources.json` `segments` entries | yes | entries already carry `reason` and `history` |
| `math-label-map.json` | **no** | `resolveLabel` reads string values |
| Figure sidecars | **no** | approval rebuilds them from a fixed field list |
| The export | **no** | `status` is a selector fixed at `approved` |
| `02-mt-output` | **never** | pure MT |

For the three "no" rows, one per-book file keyed on a ruling id (the math-label key; figure basename and block; the
title's segment id) would carry the field without touching the consumers. Titles, math labels and figure rulings have
no ruling id today, so the ids come first. A confirmed review, like a reversal, would be a new entry, not an edit.
Which states the field takes, and whether a confirmation is a new entry, are [USER]'s to decide.

## What was checked, and what was not

- **Recounted by hand** (read-only greps and `node -e`): the compiler's refusals and their lines; the house-style test
  pins in `houseStyleTerms.test.js` (✏️ the four dated files exist; their pins are the sweep's); 61 of 61
  house-style terms in the compiled set with the same Icelandic; the preference script's insert-only
  path; 051's deletes; the export's hard-coded `status`; the two current-set pointers; the slug source and the slug
  map's delete; the vefur test line's text (✏️ its reading is the sweep's); the freeze guard's real-tree assertion; 12 kept copies, all without a sidecar;
  the short-label and `hraði` test pins.
- **From the sweeps, not recounted:** line numbers not listed above; the inferred red tests on a glossary-layer
  release; the figure hand-edit loop (read from the code).
- **Not checked:** any database, on dev or production (titles in `book_chapters`, editors' history, preference rows);
  the off-repo C160 answers; the contents of the Fable and revised layer files (a read was refused); the study-freeze
  manifest's internals; `glossary-unified.csv`, `terminology-en-is.csv`; the book-layer routes and UI; other books.

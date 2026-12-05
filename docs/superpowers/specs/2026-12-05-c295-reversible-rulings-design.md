# §C295, first slice: a reversal can be recorded, and each ruling says it is provisional

- **Date:** 2026-12-05
- **Branch:** `fix/c295-reversible-rulings`, cut from `main` at `8f9271d7f`
- **Register item:** §C295. ⚠️ It, the audit it cites, the decision record and the CLAUDE.md rule arrive with
  PR #913, which is open and not merged; this branch is cut from `main`, so those files are not on it. The
  rulings this design rests on are therefore quoted here in full.
- **Size:** a short design, at [USER]'s request.

## [USER]'s rulings this rests on (quoted, 2026-12-05)

1. **The provisional ruling** (decision record `docs/decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md`,
   arrives with #913): chemistry's wording rulings are [USER]'s best judgment at the time; review may reverse
   any of them; a ruling's status lives as a field in the data; a reversal is a new superseding entry.
2. **This slice:** "§C295 (o18): fix blockers 1 and 2 first (the ruling-set compiler refusing a reversal, and
   book term preferences with no change/remove path), and put the status field inline where the audit says it
   can. Write the short design first, then build test-first on a new branch from main."
3. **The field:** "Go with (a), name it reviewStatus, and do the layer-sources.json field as a follow-up once
   #913 merges." Option (a), as put to [USER]: two states, `provisional` and `confirmed`; every existing
   ruling starts `provisional`; confirming is a new entry, as a reversal is (a new amendment, a new preference
   entry, a new review row in the layer); in `houseStyleTerms.js`, where entries are edited in place, the edit
   is the entry and git keeps the old value.

## Calls made here that [USER] has not seen

Each is mine, with its reason below; any can be overturned before or after the build.

- **C1.** In the compiler, `add` rules any headword with no ruling in force: none yet, held, or removed by an
  earlier file. `retarget`, `remove`, `forms` and the new `review` still need a ruling in force.
- **C2.** The same-date limit goes too: a second amendments file on one date carries `sequence: 2` (3, …).
- **C3.** A confirmation in the compiler is a new op, `review`, naming the current target. A file may also set
  `reviewStatus` for every ruling in force at that file, so one file can mark the whole set (today's
  provisional ruling; a later review of the whole book). The key appears in a compiled set only once a file
  declares it, so every set compiled before stays byte-identical.
- **C4.** Any change of value resets the status to `provisional` unless the amendment says otherwise: `add`,
  `retarget` and `forms` alike (new English forms were not reviewed either).
- **C5.** An absent `reviewStatus` reads as `provisional`, never `confirmed`. Nothing reads the field in this
  slice: the term pass, the gate, the work list and the Fable runner are untouched (the paid re-request is
  pending).
- **C6.** A removal carries no status in this slice; it reads as provisional, and `add` reverses it.
- **C7.** Book term preferences: the list in the script becomes an append-only log, and git holds its history.
  No history table.
- **C8.** The layer records a confirmation in a new table of its own, so a confirmation does not hold the
  unattended glossary export.
- **C9.** The register and the dashboard are updated after #913 merges: §C295 lives there.

## Goals, non-goals, anti-goals

- **Goals:** blocker 1 (the compiler refuses a reversal of a removal, and any ruling on a held headword) and
  blocker 2 (book term preferences have no change or remove path) are fixed; `reviewStatus` sits inline in
  the amendments files and compiled sets, the house-style entries, the book term preference log and the book
  glossary layer.
- **Non-goals:** the audit's blockers 3–9; any consumer acting on `reviewStatus`; the stores that cannot hold
  it inline (the math-label map, figure sidecars, the export); `layer-sources.json` (a follow-up once #913
  merges); a UI for the field.
- **Anti-goals:** a set compiled before this change compiling to different bytes; a confirmation that changes
  a value; a reversal that overwrites an editor's choice; a test that pins a ruled value as current (CLAUDE.md
  § *Chemistry's wording rulings are provisional*, arrives with #913).

## 1. The compiler: a reversal can always be written (blocker 1)

`tools/ai-review/compile-ruling-set.js`, `applyAmendments` and `applyAmendmentFiles`.

- **`add` on a headword with no ruling in force.** Today `add` refuses any headword that has rows, and every
  op refuses a removed one. Now `add` accepts a headword whose rows are all held or without a target, or one
  an earlier file removed. It drops those rows and mints the new ones, as for a new headword. The dropped rows'
  `sources` stay in the ruling's `sources`, and a removed target becomes a competitor, so the earlier value and
  its reason stay in the compiled set. The headword leaves `removed`, so it is no longer `excluded`.
- **Unchanged:** `retarget`, `remove` and `forms` still refuse a held or removed headword (they must name a
  current target). Their messages now say that `add` rules it. The tests that pin those refusals stay.
- **C2:** a file may carry `sequence` (an integer, 2 or more) when an earlier file has the same `recordedAt`;
  files are ordered by date, then sequence (absent = 1), each strictly after the one before. One amendment per
  headword per file stays: within a file the order of the list must not matter.
- **Why `add`, not a new `restore` op:** `add` already means "mint a ruling for a headword that has none in
  force". A held or removed headword has none, so a second op would duplicate it.

## 2. `reviewStatus` in amendments and compiled sets

- **Values:** `provisional` | `confirmed`.
- **File level:** an amendments file may carry `reviewStatus`, which sets it on every ruling in force before
  that file's amendments are applied.
- **Amendment level:** `add`, `retarget` and `forms` may carry `reviewStatus`; without one, once statuses are
  on, the changed ruling is `provisional` (C4). New op `{op: 'review', enNorm, is, reviewStatus, decision}`
  changes only the status; `is` must be the current target (case-insensitive, as elsewhere), so a review
  written against another value refuses; a review that changes nothing refuses.
- **When it is on:** from the first file that carries a file-level `reviewStatus`. An amendment-level
  `reviewStatus`, or a `review`, before that refuses, so a set is never half-marked.
- **Output:** every ruling carries `reviewStatus` once statuses are on; the key is absent otherwise. A count
  of each status sits in `counts`, and an `about` sentence like the existing ones, both only when on.
  `tools/ai-review/ruling-set.js` gains the optional key in `RULING_KEYS`, checked against the two values.
- **Byte identity:** each committed set recompiles byte for byte (the existing tests), on `main` and on the
  merge-order tree with #913 (its `ruling-set-2026-12-05.json` and `amendments-2026-12-05.json`).

## 3. Book term preferences: change and remove (blocker 2)

`server/scripts/set-book-term-preferences.js`, which [USER] runs on production (dry run by default).

- **The log.** `PREFERENCES` stays a list in the script, read as append-only. A later entry for the same
  English supersedes the one before and names it: `replaces: '<the Icelandic it supersedes>'`, checked
  against that entry. `icelandic: null` removes the preference. Each entry keeps `ruled` and `why`, and
  every entry carries `reviewStatus`. A confirmation is a new entry whose `icelandic` equals `replaces`, with
  `reviewStatus: 'confirmed'`. It changes no row. The first entry for a headword has no `replaces`.
- **Applying it.** Each headword's entries fold to the one in force:
  - a set: no row → insert; the row holds the ruled term → already set; the row holds a term an earlier entry
    for that headword ruled → replace;
  - a removal: that earlier term → delete; no row → already removed;
  - anything else is a problem, as today (an editor's answer, or a row this log never wrote, such as the
    2026-09 atom rows): one problem anywhere and nothing is written.
- **Writes:** each update or delete is guarded on the old `term_id` and must change exactly one row, all in
  the one transaction. A re-run after an Íðorðabankinn re-import still converges.
- **History:** git, through the log. No table holds who wrote a row (C7); the table never did, and a migration
  would hold this fix behind a deploy for no gain in the record.
- **The existing eight** are `reviewStatus: 'provisional'`; none is changed. The polyatomic-ion entry stays the
  first for its headword: the 2026-10-29 value it corrected was never in this log.
- **Tests** drive the mechanism through `planPreferences(db, entries)`, not the live list. The pin at
  `setBookTermPreferences.test.js` that asserts `fjölatóma jón` is in force becomes a pin on the dated
  2026-11-01 entry.

## 4. House-style terms

`server/lib/houseStyleTerms.js`: every entry gains `reviewStatus: 'provisional'`. A confirmation edits the
entry's field, and git keeps the old value (option (a)). Migration 051 reads named fields, so it ignores the
new one. The test asserts that every entry has one of the two values, never that all are provisional.
`server/scripts/snapshot-ruling-stores.js` reads the entries; it writes to stdout, and is checked for any
committed or compared output before the change.

## 5. The book glossary layer (last, separable)

- **Columns:** migration 062 adds `review_status` (`provisional` by default, checked against the two values) to
  `book_glossary_exclusion` and `book_glossary_entry`. It writes no change row and renumbers nothing, and like
  every migration here it must never throw.
- **A confirmation (C8):** a new append-only table, `book_glossary_review` (book, target, before, after, at,
  by, reason, source), written with the column in one transaction by a new `setReviewStatus` in
  `server/lib/bookGlossaryLayer.js`. A no-op refuses.
- **Why not a change row:** the export holds on `MAX(id)` of `book_glossary_change` (`lastLayerChangeId`). A
  confirmation changes no exported term, so it must not hold prod's unattended export. Writing it there would
  also need the `action` CHECK widened, which in SQLite means rebuilding the table. A separate table needs
  neither. The export writes the layer's git record first on every run, so a confirmation reaches git on the
  next tick without a release.
- **A change of value:** `changeEntry` resets the entry to `provisional`, and its change row's after-value
  says so. An exclusion has no change path: unexclude and exclude make a new row, which starts provisional.
- **The record** (`book-glossary.json`) gains `reviewStatus` on each exclusion and entry and a `reviews` list.
  The `by` of a review goes through the same person handling as the change table's (`surveyLayerPersons`,
  `stripLayerPersons`, `recordLabelFor`). Whatever validates the record is read before the record changes.
- **Checks:** `verify-migration-convergence`; `glossary-unified.json` byte-identical before and after the
  migration on a database copy built from fixtures; the export's stamp is not touched, so
  `verify-glossary-export` is not affected (confirmed by reading, not assumed).

## Build order and checks

1. compiler: `add` on held and removed, then `sequence`;
2. compiler: `reviewStatus`, `review`, the validator;
3. preferences: the log;
4. house style;
5. the layer.

- **Test-first throughout:** each test is seen red before its code.
- **Commits:** one per step, plus this design first.
- **Targeted tests** run after each step. Then lint, format and docs:check, and the byte reproduction of every
  committed set on `main` and on the merge-order tree with #913.
- **The full suite** runs at the end, if `/tmp` has room (it is a 4.9 GB RAM disk).

## Left to the builder

The exact messages; how the dropped rows' sources are ordered (by the existing `uniqueSorted`); whether the
record's schema id moves; the review table's columns beyond those named.

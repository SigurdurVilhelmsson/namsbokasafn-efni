# §C291 design: chemistry's preview reads the layer the book is served from

- **Date:** 2026-12-04
- **Register item:** §C291 (active register `docs/plans/2026-07-21-post-item17-followup-campaign.md`)
- **Decision it implements:** [`docs/decisions/2026-12-04-chemistry-preview-publishes-fable-layer.md`](../../decisions/2026-12-04-chemistry-preview-publishes-fable-layer.md)
  (option (i): the preview's source follows the served layer)
- **Branch:** `fix/c291-preview-follows-served-layer`, cut from `docs/decision-2026-12-04-chem-preview-fable`
  (`ec2fe224e`), so the decision commit ships in the same PR. Local only; nothing pushed.
- **How it was approved:** [USER] was away and asked Claude to finish the design and build without waiting.
  Every choice that would normally be theirs is listed in § *Decisions for [USER]* with the options and the reason,
  for them to confirm or overturn. Until they do, treat those choices as Claude's, not theirs.

> **FROZEN DESIGN RECORD, banner-dated 2026-12-04.** This file records the design and the reasons for it. Status
> (built, merged, deployed) lives in the register, never here.

## 1. Intent

From the next chemistry rebuild, chemistry's `mt-preview` track publishes `02-mt-fable` (Fable 5.2's edit of the MT),
the same text its editors are served. Pure MT (`02-mt-output`) stays frozen underneath.

**Why one setting and not a flag:** the server's "Publish MT preview" button and the command-line inject both publish
to that track. If each chose its own source, a later server-side publish would quietly put pure MT back into
whatever chapter it touched. So every place that picks the preview's text must follow
`servedLayerFor(book)`, the setting that already decides what editors see.

## 2. Goals, non-goals, anti-goals

**Goals**
- Every site that picks the preview's source text follows one setting, by book. For chemistry that is
  `02-mt-fable`; for every other book it is `02-mt-output`, unchanged.
- No `tools/` → `server/` import (MIT code may not depend on AGPL code; root `LICENSE`, gap E-2).
- A test that fails if the server's publish path and the command-line inject ever pick different preview text,
  driven through the real code paths (the server's spawn argv, the real CLI), not by comparing two lists.
- A value sentinel: a Fable-changed segment reaches the injected CNXML and the rendered page at its id, with a
  pure-MT control showing the instrument can see the difference.

**Non-goals**
- Running the 4.5 whole-book rebuild, any render into `books/`, any sync or publish. (§C291 *blocks* 4.5.)
- Fixing what the Fable text does at inject time (the m68698 skip below). That is the rebuild's QC.
- Changing what editors are served. The setting's value does not change.
- Reworking `scripts/chemistry-autorun-chapter.sh` (see D5).

**Anti-goals** (would make this a failure even if tests pass)
- Any write to `02-mt-output` or a study-freeze marker.
- Another book's preview changing source.
- A second copy of the book→layer mapping that can drift from the first.

## 3. What the code does today (read at `ec2fe224e`)

`servedLayerFor` (`server/lib/servedLayer.js`) maps `efnafraedi-2e → 'fable'`, everything else → `'mt-output'`. The
editor's loader, the assign gate and the suggestion view read it. **Nothing on the publish path does.**

### Census: every non-test reader of `02-mt-output` on the inject, render and publish path

Re-derived with `grep -rlaF 02-mt-output tools server scripts` (56 non-test files), then each read. Only the sites
below decide *which text the preview publishes*; the rest read pure MT for its own sake (buying, QC, research,
provenance, the editor's research layers) and are correct as they are.

| Site | What it decides | §C291 |
|---|---|---|
| `server/services/pipelineService.js` `TRACK_SOURCE_DIR` | the `--source-dir` the server passes to inject ("Vista + Birta", "Publish MT preview") | **changed** |
| `server/services/publicationService.js` `TRACK_SOURCE_DIRS` | the readiness check before a publish | **changed** |
| `tools/cnxml-inject.js` default `sourceDir` and `SOURCE_DIR_FOR_TRACK` | what a bare CLI inject reads; the dir its refusal message suggests | **changed** |
| `tools/validate-chapter.js` `TRACKS['mt-preview'].sourceDir` | the pre-publish validation the server spawns (`validateBeforePublish`) | **changed** (not in the register's list) |
| `tools/lib/module-sections.js` `segDirs` | each page's title, and from it the **URL slug**, the chapter's contents label and the text of links to the page | **changed** (not in the register's list; see D2) |
| `tools/cnxml-inject.js` `loadModuleInputs` → `resolveRestorePolicy({ mtOutputChapterDir })` | the marker-restore policy, from the MT *producer's* provenance sidecar | unchanged: the producer is still `api-translate`; `-provenance.json` lives only in `02-mt-output`, and the Fable layer's own provenance is `-fable.json` |
| `server/routes/publication.js` (overview route) | which chapters exist, by listing `02-mt-output/ch*` | unchanged: it lists chapters, not text, and the Fable layer holds the same 170 units in the same chapter folders (measured) |
| `server/routes/books.js` `'is-md'` download | a raw download of the MT files | unchanged: it is a download of the MT layer by name, not the preview |
| `scripts/chemistry-autorun-chapter.sh` prose triage | whether a skipped module's English is MT non-translation worth one paid re-buy | unchanged, see D5 |

The page **heading** is not on this list because it already follows the injected text: `renderModule` takes
`doc.title` from the injected CNXML (`tools/cnxml-render.js`, `options.titleOverride || doc.title`). That is why
module-sections matters: if it stayed on MT, a page would say "Fríorka" in its heading and "Frjáls orka" in the
contents list, its links and its URL.

### Measured: what changes when chemistry injects from the Fable layer

Base-commit `cnxml-inject.js`, every chemistry chapter (0–21 and appendices), once with `--source-dir 02-mt-output` and
once with `--source-dir 02-mt-fable`, in throwaway copies on disk (inputs linked read-only, outputs fresh; both real
trees verified clean afterwards). Per-module verdicts, diffed by name:

| Verdict (149 modules) | MT | Fable |
|---|---|---|
| COMPLETE | 136 | 138 |
| SKIPPED (English residue) | 9 | 7 |
| FAILED | 4: m68700, m68733, m68747, m68844 | the same 4 |

The differences:
- **Recovered under Fable:** m68744 (ch08), m68852 and m68856 (ch21). The ch21 pair are the segments that were
  English under pure MT, so the 2026-11-29 answer ⑤'s English fallback stops mattering for them.
- **Newly skipped under Fable:** m68698 (ch02), one segment: `m68698:problem:fs-idp282287440`. English
  `(e) cupric bromide (CuBr₂)`, pure MT `(e) koparbrómíð (CuBr₂)`, Fable `(e) „cupric bromide“ (CuBr₂)`. Fable kept the
  English name in quotes, so inject's residue gate refuses the module. This is a content question for the rebuild's QC
  (see D8), not for §C291.
- The FAILED four are refused identically under both layers, so they are not caused by Fable.

### Measured: the URLs that change if titles follow Fable

Fable changed 19 of 149 module titles and 5 of 21 chapter titles. Of chemistry's 128 non-introduction pages,
**19 get a new slug** (14 chapter sections, 5 appendices), for example ch16 m68819 `frjals-orka → friorka`, ch09 m68758
`hreyfiorkukenningin → kvikfraedi-sameinda`. Introductions keep the slug `introduction`.

## 4. Approaches considered (where the mapping lives)

1. **One MIT module both trees load (chosen).** Move the book→layer mapping into `tools/lib/served-layer.cjs`, add the
   layer→directory map and a `trackSourceDirFor(book, track)` resolver beside it, and make `server/lib/servedLayer.js`
   re-export it. `tools/lib/*.cjs` exists for exactly this: modules both trees must load. The server already loads one
   (`pipelineService` requires `tools/lib/source-manifest.cjs`), so the direction is established.
   *Trade-off:* about ten lines of mapping move from an AGPL file to an MIT file (D1). Every existing
   `require('../lib/servedLayer')` keeps working unchanged.
2. **Restate the mapping in `tools/` and pin the copies equal.** Keeps `servedLayer.js` untouched. *Rejected:* it is a
   second copy of the one setting, which `servedLayer.js`'s own header forbids ("no other file restates the mapping"),
   and the pinning test would have to live in `server/__tests__` to read both. It guards drift instead of removing it.
3. **Move the setting into `book-config.json`.** Both trees already read that file. *Rejected:* that file is
   multi-consumer and needs `NON_RENDER_KEYS` care; the assign gate's TLA⁺ model reads the setting through
   `servedLayer.js`; and it turns a code constant pinned by a test into data anyone can edit without one.

## 5. The design

### 5.1 `tools/lib/served-layer.cjs` (new, MIT)

Holds, moved verbatim from `server/lib/servedLayer.js`: `FABLE_LAYER`, `MT_OUTPUT_LAYER`, `SERVED_LAYER_BY_BOOK`,
`servedLayerFor`. Adds:
- `SERVED_LAYER_DIRS`: `{ fable: '02-mt-fable', 'mt-output': '02-mt-output' }`, frozen;
- `servedLayerDirFor(book)`: the directory a book is served from;
- `PREVIEW_TRACK` (`'mt-preview'`), `TRACKS` (`['mt-preview', 'faithful', 'localized']`);
- `trackSourceDirFor(book, track)`: `mt-preview` → `servedLayerDirFor(book)`; `faithful` → `03-faithful-translation`;
  `localized` → `04-localized-content`; anything else → `null`. Never throws.

It requires nothing, like the file it replaces, so any caller can load it without opening a database.
`server/lib/servedLayer.js` becomes `module.exports = require('../../tools/lib/served-layer.cjs')` with a header
saying where the setting now lives. Its existing test keeps passing unchanged.

### 5.2 The sites

- `pipelineService.runInject`: `--source-dir trackSourceDirFor(book, track)`, keeping today's fallback to
  `03-faithful-translation` for an unknown track (not in scope). The static `TRACK_SOURCE_DIR` export goes: nothing
  imports it.
- `publicationService.checkTrackReadiness`: `trackSourceDirFor(bookSlug, track)`; `null` keeps the
  "Unknown track" answer.
- `cnxml-inject.js`: the source/track decision moves into an exported pure function, `resolveInjectSource`, which
  `main()` calls before any write. Default `sourceDir` = `trackSourceDirFor(book, 'mt-preview')`. The existing
  §C210 refusals keep their rule; their suggested directory now comes from `trackSourceDirFor`. **New refusal (D3):** an
  explicit `--source-dir` whose track is `mt-preview` but which is not the book's served directory is refused before
  any write, unless `--allow-unserved-source` is given, which prints a warning and goes ahead.
- `validate-chapter.js`: the `mt-preview` track's `sourceDir` comes from `trackSourceDirFor(book, …)`.
- `module-sections.js`: titles are read from `03-faithful-translation`, then the served directory, then `02-mt-output`
  (first hit wins; duplicates removed, so other books read exactly what they read today).

### 5.3 Tests (each seen red first)

1. `tools/__tests__/served-layer.test.js`: the resolver for chemistry, another book, an unknown book and bad input;
   the directory names equal `tools/lib/mt-layers.js`'s `LAYER_DIRS.pure`/`.fable` (two independently written
   literals, so equality is a real drift check).
2. `server/__tests__/previewSourceAgreement.test.js`, **the enforcing test**: for every book folder under `books/`
   plus an unknown slug, the `--source-dir` in `pipelineService.runInject`'s real spawn argv, the directory
   `publicationService`'s readiness check reports, `validate-chapter`'s track config and `resolveInjectSource`'s
   default are all the same directory, and it is `servedLayerDirFor(book)`. Chemistry must come out as `02-mt-fable`,
   so the test is not satisfied by every site agreeing on the old answer.
3. `tools/__tests__/cnxml-inject-served-source.test.js`, the CLI sentinel, on a throwaway copy of chemistry ch01 (the
   pattern of `cnxml-inject-faithful-track-guard.test.js`): m68663's title carries a different token in
   `02-mt-output` and `02-mt-fable`.
   - A bare inject writes the Fable token, read as the whole value of the id-keyed title element, and not the MT token.
   - The same module rendered into the throwaway tree carries the Fable token as the page heading's whole value.
   - `--source-dir 02-mt-output` is refused before any write and names `02-mt-fable` and `--allow-unserved-source`.
   - With `--allow-unserved-source` it writes the MT token (the control that the instrument sees MT text).
   - A non-chemistry book (biology ch03) still injects its `02-mt-output` text by default.
4. `tools/__tests__/module-sections-served-layer.test.js`, on the real corpus: for ch16 m68819, chemistry's title is
   the Fable file's value and differs from the MT file's (a precondition read at test time, never hard-coded), and
   its slug follows it; a module whose title is the same in both layers is the control.
5. `cnxml-inject-faithful-track-guard.test.js` goes red by design: its chemistry fixture copies only `02-mt-output` and
   expects that directory in its messages. It is updated to copy `02-mt-fable` and expect the served directory.

### 5.4 Checks before calling it done

`npm test` (failing test *files* compared by name against the base commit, not counts), `npm run lint`,
`npm run format:check` (CI's Lint job runs both), and the `verify-assign-gate` check because `servedLayer.js` changes.
Playwright E2E is CI's separate job and is not run here unless it can be run locally; the report says which.

## 6. Decisions for [USER]

Each was Claude's call while [USER] was away. Overturning one changes the code noted.

**D1. Where the setting lives: move it into an MIT module both trees load.** Options: (a) move into
`tools/lib/served-layer.cjs`, `servedLayer.js` re-exports *(picked)*; (b) restate in `tools/` with an equality test;
(c) move into `book-config.json`. *Why (a):* one copy, no drift to guard, every existing caller unchanged, and the
direction (server loading `tools/lib`) is already used. *What it costs:* about ten lines of the project's own code move
from AGPL to MIT; the project owns them, so that is a choice, not a licence problem. Overturning it means approach 2 in
§4.

**D2. Page titles, and therefore URLs, follow the Fable layer.** Options: (a) titles follow the served layer *(picked)*;
(b) titles stay on pure MT. *Why (a):* the page heading already follows the injected text, so (b) leaves 19 pages
whose heading disagrees with their contents-list entry, their incoming links and their URL. *What it costs:* those 19
URLs change at the rebuild (list in §3). The release order already includes recomputing redirect rows from the final
titles and landing them in vefur before the sync; vefur's redirect for a page only activates once its target is
published, so readers see no 404 if that step is followed. Overturning it means removing the served directory from
module-sections' list.
- *Noticed while measuring, for the term-consistency leg:* Fable titles ch16 m68819 "Fríorka" but ch17 m68824
  "Spenna, frjáls orka og jafnvægi", so one concept has two names in neighbouring titles. Not §C291's to fix.

**D3. An explicit `--source-dir` that is not the book's served layer is refused for the preview track, with a
deliberate escape.** Options: (a) allow it silently (today); (b) warn and go ahead; (c) refuse with no way through;
(d) refuse unless `--allow-unserved-source` *(picked)*. *Why (d):* (a) and (b) leave the accident open. Older plans,
handoffs and the per-chapter loop still print `--source-dir 02-mt-output` for the MT preview, and copying one of them
would put pure MT back on chemistry's preview, with at most a warning in a long log. (c) would block a deliberate
comparison render (for example from `02-mt-revised`). Nothing scripted passes a non-served directory today (measured),
and the server always passes the served one, so the refusal can only meet a person. Overturning it to (b) means
turning the refusal into a warning.

**D4. Unknown-track behaviour in the server's inject runner is left alone.** `runInject` falls back to
`03-faithful-translation` for an unknown track. Changing that is outside §C291; noted only.

**D5. `scripts/chemistry-autorun-chapter.sh` is left alone.** Its bare inject will read the Fable layer for chemistry,
while its prose triage still reads `02-mt-output` to decide whether one paid MT re-buy could fix a skipped module.
That is still the right question for that script, which buys MT: a re-buy changes only the MT, and English that Fable
introduced (m68698) is not fixable by any purchase. Chemistry's buying is finished, so the mismatch can only arise if
someone runs the buying script on chemistry again. Overturning it means teaching the triage which layer it is
judging.

**D6. Chapter discovery (`routes/publication.js` overview) and the `is-md` download stay on `02-mt-output`.**
Neither picks preview text, and the two layers hold the same units in the same chapter folders.

**D7. Inject's marker-restore policy keeps reading the MT provenance.** The policy follows the producer of the base
text, still `api-translate`, and only `02-mt-output` holds `-provenance.json`.

**D8. The measured inject differences go to the 4.5 rebuild's QC, not into §C291.** After §C291 is deployed, a
server-side chemistry preview publish of ch02 would skip m68698 (loudly) until someone rules on "cupric bromide" in
that exercise (keep the old name, which may be the point of the exercise, or translate it, through the editors'
layer or an allowlist entry). ch08 and ch21 would inject completely. Only [USER] publishes, so nothing reaches readers
by itself.

**D9. No CLAUDE.md change proposed.** The rule that the preview follows the served layer is enforced by the agreement
test and documented in `simplified-workflow.md`; a CLAUDE.md line would restate it. If [USER] wants one, a single line
under § *Extract-Inject-Render Pipeline* pointing to `tools/lib/served-layer.cjs` is enough.

## 7. Left to the builder (Claude's calls, minor)

- The flag name `--allow-unserved-source`, and the refusal's wording.
- `simplified-workflow.md`: correct the MT-preview commands, the "editor falls back to `02-mt-output`" lines (for
  chemistry the editor serves `02-mt-fable`), and replace the banner section, which no efni code produces, with what
  readers actually see (vefur's preview note).
- A trailing `/` on `--source-dir` is ignored when comparing against the served directory.

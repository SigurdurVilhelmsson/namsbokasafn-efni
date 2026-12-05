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
  ✏️ *2026-12-05: [USER] reviewed them: D1–D13 and D15 accepted as picked, D14 overturned (see its note).*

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
| `tools/lib/module-sections.js` `segDirs` | each page's title, and from it the **URL slug**, the chapter's contents label and the text of links to the page | **changed** for labels only, not slugs (not in the register's list; see D2) |
| `tools/cnxml-inject.js` `loadModuleInputs` → `resolveRestorePolicy({ mtOutputChapterDir })` | the marker-restore policy, from the MT *producer's* provenance sidecar | unchanged: the producer is still `api-translate`; `-provenance.json` lives only in `02-mt-output`, and the Fable layer's own provenance is `-fable.json` |
| `server/routes/publication.js` (overview route) | which chapters exist, by listing `02-mt-output/ch*` | unchanged: it lists chapters, not text, and the Fable layer holds the same 170 units in the same chapter folders (measured) |
| `server/routes/books.js` `'is-md'` download | a raw download of the MT files | unchanged: it is a download of the MT layer by name, not the preview |
| `scripts/chemistry-autorun-chapter.sh` prose triage | whether a skipped module's English is MT non-translation worth one paid re-buy | unchanged, see D5 |

The page **heading** is not on this list because it already follows the injected text: `renderModule` takes
`doc.title` from the injected CNXML (`tools/cnxml-render.js`, `options.titleOverride || doc.title`). That is why
module-sections matters: if it stayed on MT, a page would say "Fríorka" in its heading and "Frjáls orka" in the
contents list and its links.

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
**19 would get a new slug** (14 chapter sections, 5 appendices) if slugs followed Fable, for example ch16 m68819
`frjals-orka → friorka`, ch09 m68758 `hreyfiorkukenningin → kvikfraedi-sameinda`. Introductions keep the slug
`introduction`. Under D2 as revised (option (c)), **none of them changes**: slugs stay on the reviewed-then-pure-MT
titles.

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
- `module-sections.js`: **labels** (`titleIs`, the chapter title) are read from `03-faithful-translation`, then the
  served directory, then `02-mt-output` (first hit wins; duplicates removed, so other books read exactly what they read
  today). The **slug** keeps reading `03-faithful-translation`, then `02-mt-output` (D2, option (c)).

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
   - The same module, rendered in memory from the injected file (`renderCnxmlToHtml`), carries the Fable token as the
     page heading's whole value.
   - `--source-dir 02-mt-output`, `02-mt-output/` and `02-mt-revised` are refused before any write (no output, no
     residue report, `translation-errors.json` byte-identical) and name `02-mt-fable` and `--allow-unserved-source`.
   - With `--allow-unserved-source` it writes the MT token (the control that the instrument sees MT text).
   - A non-chemistry book (biology ch03) still injects its `02-mt-output` text by default.
4. `tools/__tests__/module-sections-served-layer.test.js`, on the real corpus: a page the two layers title
   differently, with no reviewed title, has the Fable title as its label and a slug made from the MT title; a chapter
   the two layers title differently follows Fable; a page both layers title the same is the control; and no
   chemistry slug differs from the one its reviewed-or-pure-MT title gives. The probe page and chapter are found at
   test time, never pinned (first written against ch16 m68819 and ch11, which the first approved edit of either
   would have broken on `main`), and each search asserts it found one.
5. `cnxml-inject-faithful-track-guard.test.js` goes red by design: its chemistry fixture copies only `02-mt-output` and
   expects that directory in its messages. It is updated to copy `02-mt-fable` and expect the served directory.
   `validateChapterAppendices.test.js` read `TRACKS['mt-preview'].sourceDir`, which no longer exists; it reads
   `trackConfigFor(book, track)` instead.
6. *Added 2026-12-05, after the first full run on the branch failed five files that pass at `ec2fe224e`.* Each relied
   on the old mapping or an internal this change removes:
   - `pipeline-integration.test.js`: its ten inject calls name a source directory (nine `02-mt-output`, one
     `02-for-mt --lang en`) and met D3's refusal. They now pass `--allow-unserved-source` through one named constant
     (see D3's correction).
   - `cnxml-inject-robustness.test.js`: deleted or corrupted pure-MT files while its bare inject now reads the served
     layer; it now edits `servedLayerDirFor(book)`.
   - `validate-chapter.test.js`: its helper read `TRACKS[track].sourceDir`; now `trackConfigFor(book, track)`.
   - `publicationAppendices.test.js`: the appendices readiness directory is the served layer's.
   - `module-sections-no-legacy-for-mt.test.js` (§C113) reads module-sections' `const segDirs = [` literal, which the
     first version of D2 had dissolved. The literal is back as the one label list and the slug list is derived from
     it, so that guard passes unedited.
7. `server/__tests__/previewSourceSeam.test.js` (*added 2026-12-05*): test 2 fakes the spawn, so nothing ran the
   server's own argv through the CLI. This captures `runInject`'s real argv (a `--source-dir` and no `--track`) and
   spawns the CLI with exactly that argv on a throwaway copy: chemistry's preview exits 0 with no refusal or warning
   and writes the Fable title to `mt-preview`; its faithful run writes the reviewed title to `faithful` and nothing to
   `mt-preview`; biology's preview writes its pure-MT title. Three mutants turn it red: the server reading pure MT,
   the CLI inferring `faithful` for `02-mt-fable`, the refusal firing on the served directory. (The first two are also
   caught by tests 2 and 3; it passed on first run, being a check of the composition, so the mutants are its red.)
   Two controls show its "no refusal or warning" check can fire: the same argv with `02-mt-output` swapped in is
   refused (exit non-zero, `Refusing` on stderr, nothing written), and with `--allow-unserved-source` added it runs
   with `Warning:` on stderr and writes the pure-MT title.

### 5.4 Checks before calling it done

`npm test` (failing test *files* compared by name against the base commit, not counts), `npm run lint`,
`npm run format:check` (CI's Lint job runs both), and the `verify-assign-gate` check because `servedLayer.js` changes.
Playwright E2E is CI's separate job and is not run here unless it can be run locally; the report says which.

## 6. Decisions for [USER]

Each was Claude's call while [USER] was away. Overturning one changes the code noted.

✏️ *2026-12-05: [USER], in chat: "I accept D1–D13 and D15 as you picked them, and the three post-D15 picks." D14 was overturned (its note below).*

**D1. Where the setting lives: move it into an MIT module both trees load.** Options: (a) move into
`tools/lib/served-layer.cjs`, `servedLayer.js` re-exports *(picked)*; (b) restate in `tools/` with an equality test;
(c) move into `book-config.json`. *Why (a):* one copy, no drift to guard, every existing caller unchanged, and the
direction (server loading `tools/lib`) is already used. *What it costs:* about ten lines of the project's own code move
from AGPL to MIT; the project owns them, so that is a choice, not a licence problem. Overturning it means approach 2 in
§4.

**D2. Page labels follow the Fable layer; URLs do not.** *Revised 2026-12-05, after reading the 2026-09-27 title
rulings.* Options: (a) labels and slugs both follow the served layer; (b) labels and slugs both stay on pure MT;
(c) labels follow the served layer, slugs stay on reviewed-then-pure-MT *(picked)*.
- *Why not (b):* the page heading already follows the injected text, so (b) leaves 19 pages whose heading disagrees with
  their contents-list entry and the text of every link to them.
- *Why not (a), which was the first pick:* a slug is a published URL, and Fable's titles are not ruled. Three of the 19
  overrule [USER]'s 2026-09-27 title rulings
  (`docs/decisions/2026-09-27-chemistry-terms-and-titles-ruling-sheet.md`: ch11 *Lausnir og svif* → Fable *Lausnir og
  kvoður*; 10.6 *Grindargerðir …* → *Grindarbyggingar …*; 18.12 *… eðalgastegunda* → *… eðallofttegunda*). Under (a)
  those would become URLs, each needing a redirect now and another when D10 puts the ruled wording back.
- *What (c) costs:* a page's URL and its heading can differ in wording (ch16 m68819 is headed "Fríorka" at
  `…/frjals-orka`). Readers see the heading, not the slug, and the slug can move later in one deliberate step, with
  redirects, once titles are settled.
- *Redirect rows:* under (c) a page's slug is not its displayed title. Rows for vefur must be computed from
  `buildModuleSections`' `.slug` (which is what `cnxml-render.js` names the file after), never by slugifying the
  title readers see, or every Fable-retitled page gets a row for a URL that does not exist.
- *Overturning it:* to (a), make the slug read the label list (one line in `buildModuleSections`), and recompute the
  redirect rows for vefur before the sync; to (b), remove the served directory from the label list.
- *Noticed while measuring, for the term-consistency leg:* Fable titles ch16 m68819 "Fríorka" but ch17 m68824
  "Spenna, frjáls orka og jafnvægi", so one concept has two names in neighbouring titles. The ruled direction is
  *fríorka* (`gibbs-free-energy-change` → *Breyting á Gibbs fríorku* and `standard-free-energy-change` →
  *staðalfríorkubreyting* in Fable's ruling set), so 17.4's title is the outlier. Not §C291's to fix.

**D3. An explicit `--source-dir` that is not the book's served layer is refused for the preview track, with a
deliberate escape.** Options: (a) allow it silently (today); (b) warn and go ahead; (c) refuse with no way through;
(d) refuse unless `--allow-unserved-source` *(picked)*. *Why (d):* (a) and (b) leave the accident open. Older plans,
handoffs and the per-chapter loop still print `--source-dir 02-mt-output` for the MT preview, and copying one of them
would put pure MT back on chemistry's preview, with at most a warning in a long log. (c) would block a deliberate
comparison render (for example from `02-mt-revised`). Nothing scripted passes a non-served directory today (measured),
and the server always passes the served one, so the refusal can only meet a person. Overturning it to (b) means
turning the refusal into a warning.
- ✏️ *2026-12-05: "nothing scripted … can only meet a person" was wrong.* The census behind it read `tools/`,
  `scripts/` and `server/` code and missed two callers, which the first full test run found:
  `tools/__tests__/pipeline-integration.test.js` (ten inject calls with an explicit directory) and
  `scripts/verify-b2-idempotent.sh` (a hand-run B2 gate that kept its own `mt-preview) src=02-mt-output`). Both
  failed loudly, not silently, which is what (d) is for. The B2 script now passes no `--source-dir` for the preview,
  so it follows the setting. The tests keep pure MT on purpose and say so: `02-mt-output` is frozen, so the strings
  they pin cannot move when the Fable layer is re-requested (§C292 proposes one), while the served-layer default is
  covered by tests 3 and 5. The alternative, dropping `--source-dir` so they read Fable, would test the production
  path twice and tie ten fixtures to a layer that is expected to change. The English round-trip call
  (`--lang en`, `02-for-mt`) also needs the flag: it writes the preview's `03-translated` folder like any other run,
  so the refusal is right for it too. A second census, `git grep -a source-dir` over every tracked file outside `books/`
  (so `.claude/`, `.github/` and `package.json` too, which hold none), finds no other code that passes a non-served
  directory for the preview. The live docs give `--source-dir` only with the faithful and localized directories, except
  `docs/technical/cli-reference.md`, which still gave `02-mt-output` as the default and is now corrected. The dated
  plans and audits that print `--source-dir 02-mt-output` were left as written; the refusal is what meets a copy of one.
  ✏️ *The "Why (d)" above also names the per-chapter loop: wrong. `docs/plans/2026-09-05-per-chapter-loop.md`, the live
  procedure, calls inject with no `--source-dir`, as does `scripts/chemistry-autorun-chapter.sh` (four calls).*
  ▶ **So every bare inject of chemistry now reads `02-mt-fable`.** That is the decision's intent (its preview publishes
  the layer editors are served), but it changes what those two produce: a chapter run through either now injects the
  Fable text into `03-translated/mt-preview`, where it used to inject pure MT.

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

**D10. Fable's three title overrides block the 4.5 rebuild and the sync, not §C291.** §C291 changes which layer the
preview reads; it renders nothing into `books/`. Measured on Fable's own run record
(`books/efnafraedi-2e/02-mt-fable/ch11/chapter-metadata-fable.json`), whose `rulingSet` is
`experiments/terminology-consistency/results/2026-11-02/ruling-set-2026-11-02.json` (sha256 matches the file):
- **ch11 *kvoður*: Fable departed from a ruling it was given.** The set has `colloid → svif`. In ch11, pure MT has
  *kvoð-* 44 times and *svif* 7; Fable has *svif* 83 times and *kvoð-* exactly once, in the chapter title (occurrences,
  case-insensitive). That is a detected one-off defect.
- **10.6 and 18.12: Fable was never given those rulings.** The set holds no row for *Grindargerð-* or *eðalgas-*. The
  2026-09-27 sheet ruled both titles "kept live" (following *crystalline solid*, *noble gas*), and that never became a
  row in the set Fable read.
- *Correction to the earlier chat:* `frumeind → atóm` (391 of pure MT's 392 occurrences, counted segment by segment; the
  chat said 392 of 393) is not Fable overruling anything. The set has
  `atom → atóm`, competitor *frumeind*, as `book-preference` + `verdict`; its first source is marked "(not ruled)". So
  Fable followed its input; whether that input is [USER]'s ruling is the open question.

Options: (i) re-request those segments through the Fable layer, the ruled wording added to the request, recorded as a
new run in each unit's record (the layer already records several runs and re-requested segments per unit:
`tools/lib/fable-layer.js`) *(picked)*; (ii) publish Fable's titles in the preview and fix them in the editors' layer;
(iii) a title overlay at inject or render. *Why (i):* standing guidance is that a detected sporadic defect is retried,
not coded around ([USER]); a ruling is code; (ii) publishes wording [USER] ruled against; (iii) is a second mechanism
for one layer's defect, the shape CLAUDE.md forbids for figures and rulings. Not done here: it is a paid run, and
[USER] decides what gets bought. **For [USER]:** also rule whether `atom → atóm` (a book preference, not marked as
ruled) is the book's word, because the preview would publish *atóm* in 391 of the 392 places pure MT has *frumeind-*, including the ch02 title.

**D11. No separate implementation-plan document.** The brainstorming process normally writes a plan after the design.
§5 of this file is already a task list at that level (files, functions, tests), and [USER] was away, so a second
document would have restated §5. The build followed §5 in order, tests first.

**D12. What only [USER] can check, and what is outside §C291.** Not checked here, because they live in the
git-excluded `docs/grants/` or need [USER]'s judgement:
- that the research consent text and the funder's terms allow publishing the AI-edited layer as the preview;
- the preview's credit wording for an AI-edited layer, the D.3 notice, the SD10(a) check of Miðeind's terms, and the
  `metadata.json` method value. These belong to the release, which the register orders after §C291.

**D13. The `--track mt-preview` default changes for chemistry, by design.** A bare `--track mt-preview` inject of
chemistry now reads `02-mt-fable`. The faithful-track guard test said otherwise and was updated (§5.3, test 5).
Overturning D3 or the decision record would not change this; only changing the setting would.

**D14. The server's publish route refuses every chemistry chapter 1–21 on validation, before and after §C291; left
alone and logged as register §C293.** Found while checking that the validators accept the Fable tree (run over all
23 chemistry units at `ec2fe224e` and on the branch: no check changed, but chapters 1–21 fail on both).
`validate-chapter`'s `frontmatter` check skips files named `m<digits>-segments.*` and so reads
`chapter-metadata-segments.is.md`, a segment file with no YAML frontmatter, as an error. `publishChapter` (behind
`POST /api/publication/:book/:chapter/mt-preview`) refuses on any validation error. Both layers hold that file, so
it is not caused by §C291. The faithful track has no such file and passes. The pipeline routes (`POST
/api/pipeline/inject` and `/run`) check parameters, book scope and the held-book guard (so, while chemistry is held,
only an admin), and run no content validation, so the server can still inject the preview there, and §C291's change
is what decides its source. "Vista + Birta" always runs the faithful track. Measured: `validateBeforePublish('efnafraedi-2e',
16, 'mt-preview')` on a throwaway database returns `valid: false` with this one error; ch00 and the appendices return
`valid: true`. Options: (a) widen the skip to any `*-segments.*` file within
§C291; (b) leave it and log it *(picked)*; (c) drop the check. *Why (b):* it predates §C291 and is outside its
scope, and fixing it opens the server's publish route for chemistry's preview, closed since at least `ec2fe224e`,
while the sync is held. Whether to open it is [USER]'s call. Overturning it to (a) is a one-line change to the skip,
with a test.

✏️ *2026-12-05: [USER] overturned D14 to (a), in chat: "I'm overturning D14: fix §C293 on this branch." Fixed in `269dec983`, test first (register §C293 and its ⏭ 2026-12-05 entry hold the test and the measurements). Read while fixing it: "opens the server's publish route" overstated what (a) opens. The route runs G1.14's hold before validation, so for chemistry it opens to admins only, who could already inject the preview through the pipeline routes.*

**D15. `tools/exercise-assemble.js` keeps its own `mt-preview` → `02-mt-output`; left alone.** It reads
`02-mt-output/<ch>/exercises-segments.is.md` for the preview, and the agreement test does not cover it. Only organic
has exercise skeletons (31 chapters), and organic's translation is stopped (CLAUDE.md § Organic); chemistry has no
`exercises-segments` file in either layer. So it picks no chemistry preview text, and running it at all is barred.
Options: route it through `trackSourceDirFor` with a test (needs an exercise fixture), or leave it *(picked)*.
The served-layer module's header ("change `SERVED_LAYER_BY_BOOK` here and its tests, nothing else") is true for every
book without exercise assembly. Overturning it: one line at the `isPath` choice plus a fixture test.

## 7. Left to the builder (Claude's calls, minor)

- The flag name `--allow-unserved-source`, and the refusal's wording.
- `simplified-workflow.md`: correct the MT-preview commands, the "editor falls back to `02-mt-output`" lines (for
  chemistry the editor serves `02-mt-fable`), and replace the banner section, which no efni code produces, with what
  readers actually see (vefur's preview note).
- A trailing `/` on `--source-dir` is ignored when comparing against the served directory, and so is a leading
  `./`. Any other spelling of the served directory (an absolute path, say) is refused like any other directory, so
  the refusal fails closed.
- `validate-chapter.js`'s exported `TRACKS` keeps only `pubDir`, so nothing can read a stale source directory from it;
  `trackConfigFor(book, track)` adds the source.
- The refusal also applies to other books: biology with `--source-dir 02-mt-revised` is refused the same way, since its
  served layer is `02-mt-output`.
- A mutation check (ten mutants: each server or CLI site put back on its own answer, the server module made a copy,
  the refusal disabled, labels skipping the served layer, and the slug following it two ways) turned a test red for
  every mutant, re-run after the test rewrites in test 6. Not committed: the scripts are kept off-repo, with the suite
  logs.

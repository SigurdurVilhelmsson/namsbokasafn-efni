# Post-item-17 register — superseded ⏩ RESUME blocks (frozen)

> 🧊 **FROZEN — evidence, never status.** Superseded ⏩ RESUME blocks moved here word for word, in register order, from the active register, [`docs/plans/2026-07-21-post-item17-followup-campaign.md`](../plans/2026-07-21-post-item17-followup-campaign.md), on [USER]'s rulings, which are recorded in the third round of §6 of the [simplification sorting list](../audit/2026-11-29-simplification-sorting-list.md). Each block left a one-line stub in its place in the register: its heading, cut after the label, with a link here. Nothing here is edited after it lands; a later slice appends below the last one. Where this file and the register disagree, the register wins.

## Group 1 — 2026-12-05 (70 blocks, moved from `main` at `3b4abd647`)

<a id="g1-8089"></a>*From line 8089 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-23, afternoon — ✅ [USER] ANSWERED Q1–Q5. The four house-style rulings are CODED on `feat/organic-ch01-term-rulings` (with the lineup's docs commits), UNPUSHED. ⏹ The sync is still HELD** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **merge this branch → [USER] deploys → wait for one cron export tick (≤ 2 h) → `git pull --ff-only` → grep the PULLED `books/lifraen-efnafraedi/glossary/glossary-unified.json` for all five new heads → then the ch01 buy, in a FRESH session, by the midday block's N4–N7.**

✅ **2026-09-23 ~15:10 UTC — EVERY PRE-BUY GATE PASSED; THE NEXT ACTION IS THE BUY ITSELF (N5), IN A FRESH SESSION, ON THIS LOCAL BRANCH `organic/ch01-buy`.** #517 merged (`ee588ce8c`), [USER] deployed and ran `git-backup.sh` on prod → `975d7ed58`. **Pulled export, measured:** organic 276 → 281 terms, exactly the five ruled heads added with the ruled Icelandic, **0 removed, 0 changed**; chemistry 1,736 → 1,740, the four expected (no `line-bond structure`). All 14 subset heads present. **Tier 0:** blocking G1/G2/G3/G5 PASS in both books; advisory G4 warns on **`atom` only** — the same single cross-book disagreement as before the export, cleared once organic's `atom → atóm` book preference is set on prod. **Dry run** (0 ISK, tree untouched): *"Glossary restricted to 14 term(s)"*, 15 modules, 107,386 chars, ~1,074 ISK list. ▶ **Re-run the dry run immediately before paying** (a fresh pull may bring a newer export) — then N5.

⚖️ **[USER] 2026-09-23: *"atóm, yes to the rest, except use plural for bonds (tengjalengd, tengjahorn)."*** Record: [`docs/decisions/2026-09-23-organic-ch01-term-rulings.md`](../decisions/2026-09-23-organic-ch01-term-rulings.md).
- **Q1 `atom` → `atóm`**: `atom` and `atomic orbital` stay OFF ch01's wire. ▶ **Before editors open ch01, set organic's book preference `atom → atóm` on prod** (an editor action, as chemistry's is; not a house-style row — that would be global). Published organic ch03 then needs an editor substitution `frumeind → atóm`.
- **Q2 → four rows in `server/lib/houseStyleTerms.js`**: `line-bond structure → strikamynd` · `bond angle → tengihorn` · `bond length → tengilengd` · `condensed structure`/`condensed formula → þéttformúla` (the audit's pick among attested `þétt-` spellings — [USER] may still change it before the deploy). ⚖️ **The bond rows are SINGULAR `tengi-`**: [USER] first ruled the plural `tengja-` (0 occurrences in any committed MT), then reverted it the same day *"to maintain consistency. If a general ruling later reverts that, I'll make the change in editing."* → [`2026-09-23-bond-terms-singular-tengi.md`](../decisions/2026-09-23-bond-terms-singular-tengi.md). So both rows now **pin the model's own majority form** (`tengihorn-` 34 vs `tengishorn` 6; `tengilengd-` 11 of 15 vs `tengisfjarlægð` 2), and chemistry's bought chapters already agree. ⚠️ **Three of the four enter CHEMISTRY's export too** (its English has them); editor QA there flags only minority spellings and the other `þétt-`/`þjappað-` forms.
- **Q3 `shell → hvolf`** joins the subset. **Q4** ch01 runs by hand; the manifest is read per chapter (recorded in the loop plan). **Q5** the buy is authorised once Q2's heads are in the pulled export.

▶ **ch01's FINAL `--glossary-only` subset (14 heads):** `enthalpy,enthalpy change,hybridization,hybrid orbital,Lewis structure,lone pair,molecular formula,orbital,shell,line-bond structure,bond angle,bond length,condensed structure,condensed formula`. The dry run's *"Glossary restricted to N term(s)"* line must say **14**; fewer means a head is missing from the export — stop, do not buy.

✅ **Verified on the branch:** all five new heads resolve in organic's own scope and beat a seeded same-domain `tengihorn`/`tengilengd` competitor (§C164 tie-break), with a control that the competitor wins for an unruled head; every head is a shape the export census carries (§C187); `atom` deliberately has no house-style row. The new test is red (7 of 9) against the file without the rows. **All five heads are present in organic's source-English census** (measured), so the export can carry them.


<a id="g1-8104"></a>*From line 8104 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-23, midday — ✅ §C126 #4 MERGED (#516, `898bbd6aa`) AND DEPLOYED. ORGANIC ch01's PRE-BUY IS LINED UP AT 0 ISK — AND THE AUDIT REPLACED THE COMPUTED SUBSET, WHICH WAS WRONG IN BOTH DIRECTIONS. ⏹ The sync is still HELD** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **[USER]: answer Q1–Q3 below (Q4–Q5 have recommended answers). Then, in a FRESH session: the necessary steps N1–N8, by hand.** Nothing is bought until Q1 is answered.

✅ **#516 merged and deployed** (every CI check green on the PR and on `main`). Prod's content backup then pushed cleanly (`bb6d6e666 auto-backup`), so nothing was stranded. **The block below still says "UNPUSHED" — that is its dated state, not today's.**

🔴 **THE COMPUTED SUBSET FOR ch01 WAS NOT ch01's SUBSET — IT WAS THE SUBSET OF AN OLD EXERCISE FILE.** `compute-glossary-subset.js` feeds `alignedEn || fullEn` to `computeSubset`, so whenever ANY segment is translated it ranks candidates over the aligned slice only — for ch01 **206 of 586 segments (35.2%), ~15% of the characters, all of it the July `exercises-segments` file.** A term with fewer than 5 hits in that slice is never a candidate. **Result, measured by a 5-lane audit + critic (0 ISK, read-only, spot-checked by hand):** it proposed `valence → girðitala` — ***coordination number***, 26 segments incl. a section title; chemistry's MT has `girðitala` in **0 of 166** valence segments — and it DROPPED three [USER] rulings that ch01 uses: `hybrid orbital` (25 segs), `Lewis structure` (8), `lone pair` (19). → **§C186**. ▶ **It is structural for the whole organic campaign** (30 of 33 units are partly aligned or not at all), so it is necessary before ch02, not only noted.

**THE LINEUP — three bins, per [USER] 2026-09-23.**

❓ **USER INPUT (each with the recommended answer; evidence in the audit, `$C` = the audit's scratch scripts):**
- **Q1 (BLOCKING) · organic `atom`: `atóm` or `frumeind`?** 103 of ch01's 586 segments (+ `atomic orbital` ×16). **Recommended: `atóm`, and leave BOTH `atom` and `atomic orbital` OFF the wire.** Evidence: the lead's recorded preference is *"atóm, at least for now"* (`docs/decisions/2026-08-12-idordabankinn-rank-is-not-editorial-consent.md`); unprompted the model writes `frumeind` in only **9.0%** of chemistry segments (135/1500). But organic's glossary export resolves `atom → frumeind` (approved, `domain: chemistry` — re-measured by hand 2026-09-23), and published organic ch03, bought with that row on the wire, has `frumeind` in **45** of its 667 IS segments against `atóm` in **1** (hand count, unit = segment) — so `atóm` needs a later organic book-preference row and an editor substitution in ch03.
- **Q2 · rule ch01's no-row key terms BEFORE the buy?** line-bond structure **35** segs · bond angle **24** · condensed structure/formula **13** · bond length **7** (whole chapter). **Recommended: yes, in ONE deploy tick** — `line-bond structure → strikamynd` (fits the *-mynd* family; the model's attested forms split 4 ways over 11 segs), `bond angle → tengihorn` (chemistry 25/34), one `þétt-` form for condensed structure+formula, optionally `bond length → tengilengd` (12/15). Route: `houseStyleTerms.js` → deploy → boot → cron export → `git pull` → grep the PULLED export → fresh dry run. ⚠️ **`bonding MO` CANNOT reach the wire at all** — the census admits no 3-word head and no uppercase second word (→ §C187); leave it to editors. Skipping Q2 costs editor fixes, not a re-buy — but [USER]'s 2026-09-19 feedback is "one buy per chapter, find the terms first".
- **Q3 · send `shell → hvolf` (approved row, no deploy)?** 12 segs; unprompted the model is undecided (hvolf 58 / hvel 21 / skel 13 over 109 chemistry segs). **Recommended: yes**, it matches `subshell → undirhvolf`.
- **Q4 · run ch01 BY HAND, and read the loop's "red fidelity manifest is a stop" PER CHAPTER?** **Recommended: yes to both.** The autorun driver would stop AFTER paying at the figure step (no organic artwork configured) and never runs `exercise-assemble`; organic's book-level `green` cannot be true until all 342 modules are injected (`skippedUntranslated` 334).
- **Q5 · authorise the buy** once Q1–Q3 are settled: 15 units, **107,386 chars, ~1,074 ISK list** (≈730–970 billed at chemistry's ratio). **Recommended: yes**, `--glossary-only`, foreground. No locks and no hand repairs in ch01's MT history.

🔴 **NECESSARY (in order; N1–N4 cost 0 ISK):**
- **N1 · the subset, audited (replaces the tool's 5):** `--glossary-only "enthalpy,enthalpy change,hybridization,hybrid orbital,Lewis structure,lone pair,molecular formula,orbital"` — all 8 heads resolve on the current export (dry run exit 0). **Never add** `valence`, `group` (ch02-only ruling, mixed sense in ch01), `Lewis` (identity row, 9 of 11 hits inside *Lewis structure*), `ether` (15 of 18 hits inside *together/whether*), `node`, `cell`, `Solution`, `acid`, `compound`, `electron`, `molecule`. **Add** `shell` if Q3 = yes; `atom,atomic orbital` ONLY if Q1 = `frumeind`; Q2's heads only after they are in the pulled export.
- **N2 · Q1 answered.** **N3 · Q2's rulings, if any, through the deploy→export→pull route** (this dev box cannot export).
- **N4 · on the buy day:** `git pull --ff-only` → `node tools/remt-sweep.js --tier 0 --with-spawns > <file> 2>&1` (redirect, never pipe) → the final `api-translate --dry-run --force --glossary-only "<final>"`, checking its "Glossary restricted to N term(s)" line names every head. ch01's extraction is current: the HEAD extractor reproduced organic's whole committed `02-for-mt` byte-for-byte on 2026-09-23 before §C126 #4, and the #4 regeneration was then committed from that same extractor (the audit's critic re-derived the same for ch01's 13 modules + 56 exercises) — **pull, do not re-extract.**
- **N5 · the buy, by hand, foreground:** `node tools/api-translate.js --book lifraen-efnafraedi --chapter 1 --force --glossary-only "<final>"`. Read the summary, never the exit code: exit 1 with HELD BACK means paid and written. A hold-back from an MT-invented `[[sub:]]`/`[[sup:]]` (ch01's one table summary spells them out) is §C136 triage — **retried per module, never coded around** ([USER] 2026-09-06). Never `--force` chapter-wide twice.
- **N6 · post-buy, free, predicted numbers written down FIRST:** ① arm on all 15 provenance files = `glossary-only`, dated today · ② EN vs IS id SETS per file (586 EN), never counts · ③ `exercise-assemble --book lifraen-efnafraedi --track mt-preview --chapter 1` **before render** (else the 56 July sidecars render — §C181's shape) · ④ `cnxml-inject` — organic has no known-failure list, so any FAILED module stops · ⑤ manifest: 0 `unexplained` rows for ch01 modules (the per-chapter reading, Q4) · ⑥ `cnxml-render`, then census raw `[[` in ch01's pages against the MT's own marker count · ⑦ `source-roundtrip-check lifraen-efnafraedi ch01 --verbose` → exactly one row, `m00169 #list-00001 @list-type` · ⑧ `chapter-term-check` default mode **plus a hand count over `exercises-segments.is.md`** (the checker cannot see the bundle — 271 of 586 segments, §C188).
- **N7 · the buy commit (a branch on the pulled tree):** the register row the 2026-09-22 exception requires — **ch01 text-bought, figures pending, editors held off** (the instruction exists; the list does not yet — start it). Re-pin the battery pins the buy moves (predicted, inferred: A2b `driftIds` 2375→2310, `rawOnly` 33→32, pairs 207→221 — measure, do not copy). `node tools/generate-index.js --book lifraen-efnafraedi --track mt-preview`. ch01 was never rendered, so no vefur redirect rows. Remind [USER]: a merge strands prod's content backup until the next deploy; the loop stops at PREPARED.

➕ **OPTIONAL (none blocks ch01):** §C186's tool fix (necessary before **ch02**) · §C187 census predicate · §C188 organic mode for the driver + `chapter-term-check` covering the exercises bundle · §C189 the wrong `valence → girðitala` concept row (delete by concept id 4764, never by string — `coordination number` shares the Icelandic) · after the buy, `grep -aic 'sámeind'` in ch01's MO module (chemistry's MO module m68747 carries that non-word 27×; an editor item) · the IUPAC-bracket first-buy check (§C126 #3) is **NOT exercisable on ch01** (0 of 65 exercise alts contain `[`) — carry it to the first chapter that has one, never record it as passed · organic's `fidelity-allowlist.json` starts when its first verified-benign class appears.


<a id="g1-8131"></a>*From line 8131 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-23, morning — ✅ §C126 #4 IS BUILT: `table@summary` is a keyed segment, written back best-effort, rendered as `data-summary`. Organic re-extracted (+19, purely additive); chemistry's extraction HELD ([USER]). On `feat/c126-4-table-summary-segments`, UNPUSHED. ⏹ The sync is still HELD** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **[USER]: review and merge this branch's PR. Then organic ch01's first text buy: both organic §C126 blockers (#3 alts, #4 summaries) are now built, so re-run ch01's free checks and `api-translate --dry-run --force` on the merged `main`** (ch01 now carries one summary, `m00169`). ⚠️ **Merge BEFORE any organic buy** — a buy made from an extraction without summaries but stamped after `TABLE_SUMMARY_INTRODUCED` reads to the battery tests as damage (correctly, but as noise).

✅ **WHAT IS BUILT — one site per leg, because every one of the 210 summary tables passes through the same two functions** (all 210 have an id, all `[\w-]`):
- **Extract** — `processTable` emits `{m}:table-summary:{tableId}-summary` through **`addSegment.keyed`, which takes NO counter slot**. A plain `addSegment` would have put different English under **5,315 bought chemistry `entry:auto-N` ids** with every count reconciling (measured by a mapping lane). Type is deliberately **not** `alt` (dedupe, E5's blocking orphan leg and coverage key on `alt`). Value decoded at extract (0 of 210 carry an entity). Blank values emit nothing.
- **Inject** — `applyTableSummary` at `buildTable`'s id path, **best-effort via `peekSeg`**: absent/blank ⇒ the English stays and no miss is recorded. `peekSeg`'s §C169 marker unwrap is widened from `:alt:` to **`isAttributeValueSegmentId`** (alts + summaries), the shared-lookup shape. Quote-aware attribute scan, function replacer, `& < > "` escaped.
- **Render** — `renderTable` emits **`data-summary`**, exactly as OpenStax's published HTML does (measured on chemistry 1.5 and a Key Equations page).

✅ **MEASURED, not argued** (detail in each commit):
- **Sentinel, red on `main` first** (`table-summary-writeback-corpus.test.js`, tables / emitted / injected / rendered): chemistry body **120/0/0/0 → 120/120/120/120** · exercise **28/0/0/0 → 28/28/28/28** (end-of-chapter rollup) · key-equations **43/0/0/0 → 43/43/43/0** (the 0 is the harness excluding that section from a module page; §C184 is pinned by its own test) · organic **19/0/0/0 → 19/19/19/19**. Cell-text positive control on every table; best-effort arm keeps every English summary with an identical inject report; a raw-byte check pins the attribute's escaping. **Mutants killed:** unwrap narrowed back to `:alt:`, string replacer, render escape-only, empty-on-missing, `<` unescaped — and, after review, `&` alone and `>` alone (xmldom tolerates both, so the DOM check had let them survive).
- **`source-roundtrip-check`, all 56 chapter reports of both books, `main` vs branch: 0 of 56 differ** — the English round-trip writes all 210 summaries back by value, double spaces and apostrophe included.
- **Organic regeneration, pre-stated then checked**: 19 EN files +1 block each; removing the blocks reproduces `HEAD` byte-for-byte in 19/19; 0 ids lost, 0 texts changed. 19 structure JSONs differ only by `summarySegmentId`.
- **Adversarial review of the branch (4 lenses, a skeptic per finding): 6 survived, all fixed on the branch, 1 refuted as pre-existing.** ① `decodeEntities` (shared by extract, render, fidelity and `bracket-body-check`) decoded a numeric `&` twice (`a &#38;lt; b` → `a < b`) — now ONE pass; 0 tracked book files carry that shape, so corpus-identical. ② the drift view's provenance DISK READ was untested (a misnamed-path mutant survived 133/133) — now tested on real files, mutant killed. ③ the `&`/`>` escape gap above. ④ the key-equations `rendered 0` was the harness excluding that section, not `renderKeyEquations` — comment corrected, §C184 now pinned directly. ⑤ ch01's summary module is `m00169` (this block first said `m00019`, which is ch02). ⑥ "91 spell subscripts" is 79 subscript / 48 superscript / 91 either.
- **Full suite on the code change alone: exactly one file red** — 6 render goldens, each changed line equal to its old line plus `data-summary` (19/19).

⚖️ **[USER] RULED 2026-09-23, two questions:**
- **Chemistry's 191 summaries: HOLD its committed extraction until they are bought, via a new segment top-up buy mode → §C183.** Its `02-for-mt` therefore lags today's extractor by exactly the 191 summary blocks — the next re-extract of any chemistry chapter adds them. Editors see no change until then.
- **Extract ALL non-blank summaries, boilerplate included** (43× `key equations table`, `No Summary`, `2`, 2× `Alt Text Placeholder`) — one rule, no skip-list; OpenStax's gold carries the key-equations one too.

🔎 **WHAT `data-summary` IS FOR — [USER] asked; answered from OpenStax's own source (`openstax/enki`), not inferred:**
- `nebuchadnezzar/nebu/xsl/cnxml-to-html5.xsl`: *"Copy the summary attribute over to data-summary — This way screen readers ignore it but we can still use it where needed."* ▶ **Hiding it from assistive tech is OpenStax's DELIBERATE choice. Do not "fix" it by exposing it** (aria-describedby etc. — the longest is 24,833 characters of cell-by-cell narration).
- `bakery-src/scripts/pptify_book.py` → `get_alt_text`: a table on an **instructor PowerPoint slide** takes its alt text from `aria-label`, then **`data-summary`**, then a caption generated from the table. **That is the consumer.** We generate no slides, so today the translation's value is the CNXML, the TM and parity.
- The same XSL copies a table `aria-label` (which IS announced): **0 in either book's source**, measured.

🔴 **BATTERY: A VINTAGE-KEYED DRIFT VIEW, NOT A CONTENT ONE.** Only organic ch03's `m00032`/`m00033` have MT (2026-09-05, pre-type), so they are the whole EN/IS gap. `withoutPreSummaryDrift` subtracts it when the IS provenance's `generatedAt` predates `TABLE_SUMMARY_INTRODUCED` (missing ⇒ pre-type) — because **19 of 19 organic summary modules carry ONE summary**, and "the IS has no summary id" cannot tell pre-type from a post-type buy whose only token the MT destroyed. Composed with #3's view as `withoutPreTypeDrift`; every subtracted pin reproduces its old value, raw pins re-read (A2b rawOnly 31→33, A3 raw 40→42 / 51→53, id-charset population +2), and a MUST-TRIP pins the blind spot shut (mutant killed). ▶ **When chemistry is regenerated, these become +191 ids / +83 modules; when organic ch03 is re-bought, −2.**

📌 **LOGGED, not fixed:** **§C183** segment top-up buy mode (chemistry's route, with two pre-buy hazards) · **§C184** `renderKeyEquations` merges every module into one id-less table · **§C185** six side-findings (editor-typed markers in attribute segments, residue-report exemption, latent string replacers in the alt writers, the exercise track's one blank summary, two unexplained reach questions, and `buildTable`'s own `[^>]*` locator).


<a id="g1-8160"></a>*From line 8160 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-22, late night — ✅ §C126 #3 IS BUILT: exercise `<img>` alts are segments, measured four columns deep, 0 ISK. On `feat/c126-3-exercise-alt-segments`, UNPUSHED, stacked on the two docs commits below. ⏹ The sync is still HELD** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **[USER]: review and merge this branch's PR (it carries the two docs commits too). Then §C126 #4 (`table@summary`) in a FRESH session** — its design constraints are in the block below and do not change.

✅ **WHAT IS BUILT.** Each non-blank alt in a translated exercise field is a segment of TYPE `alt` — the type module alts already use — emitted right after its own field's runs: `{nickname}:alt:stimulus-m{n}` · `:alt:stem-{qid}-m{n}` · `:alt:sol-{qid}-m{n}`, `n` = the `[[MEDIA:n]]` index. A new TYPE, never a run, so it is **additive** (§C126's pinned shape). `exercise-assemble` writes a translated alt back **best-effort**: missing / blank / verbatim-English IS alts keep the English alt and are **reported** (`altFallbacks`, printed by the CLI), never refused — every organic exercise IS predates the type, so refusing would revert whole translated exercises. The one predicate and one id builder live in `tools/lib/exercise-html.js`.

✅ **MEASURED, not argued** (detail in each commit message):
- **Additive:** the HEAD extractor re-run first reproduced the committed tree byte-for-byte (6,664 segments). New: **9,039 = 6,664 + 2,375**; 31/31 files byte-identical to HEAD once alt blocks are removed; 0 non-alt ids moved; 0/31 skeletons changed.
- **Assemble is a no-op on today's MT:** old vs new over all 31 chapters — identical verdict sets, **1,960/1,960 sidecars byte-identical**, 2,374 fallbacks all `missing`.
- **Four columns, whole book, stub wire:** emitted **2,375** → reached the MT as PROSE **2,375** (an uppercase-prose stub returned every one uppercased) → assembled **2,375** → whole value at the `src`-keyed `<img>` **2,375**. The RENDERED column is pinned by a sentinel with a control (`exercise-assemble-render-seam.test.js`); the renderer is a pure pass-through for sidecar HTML (117/117 published ch03 exercise `<img>` tags byte-identical to its sidecars).

🔴 **THE BATTERY'S A2b / A1 / A3 PINS NOW RUN ON A VIEW WITH PRE-ALT-TYPE EXERCISE DRIFT SUBTRACTED — AND THEY MOVE AGAIN WITH EVERY ORGANIC BUY.** Raw, the EN/IS gap made **A2b (BLOCKING) 9 → 40 of 207 = 19.3%**, over Global Constraint 4's bar. It is vintage (every bundle was bought before the type), not damage. `withoutPreAltExerciseDrift` subtracts it **by predicate — only a bundle whose IS carries ZERO `:alt:` ids** — and every pin reproduces its pre-change value exactly on that view. ⚠️ **Without it A1 would have reclassified the four real MT id-corruption bundles as drift.** ▶ **When an organic chapter is bought, re-pin `driftIds` and the raw pins in that commit** (they fall by one bundle). A2b's blocking verdict is consumed only by `remt-battery`/`remt-sweep`, run by a person after a buy; the loop runs tier 0 only.

⚖️ **[USER] RULED 2026-09-22: *"The alts should be translated and we will have to get them to the editors eventually."*** → [`docs/decisions/2026-09-22-exercise-alts-translated-and-editor-reachable.md`](../decisions/2026-09-22-exercise-alts-translated-and-editor-reachable.md); the editor work is owned by **§C182** (promoted from §C82 L148).

⚠️ **UNTIL §C182 LANDS, EXERCISE ALTS ARE MT-ONLY — NO EDITOR CAN REACH THEM:** `segmentParser` excludes `exercises-segments.en.md` and nothing writes a faithful exercise IS. So §C125's "empty editable row" route does not apply to exercises, runs or alts; **a chapter's alts turn Icelandic when that chapter is bought** — see the next paragraph for why that needs no special buy.

✅ **NO BUY-SHAPE QUESTION — [USER] asked "aren't we re-MTing the whole book anyway?", and the loop says yes.** Loop Step 2 is `api-translate --chapter <N> --force`, and **`--force` is MANDATORY** there (`docs/plans/2026-09-05-per-chapter-loop.md`), which re-buys every file in the chapter — the exercise bundle included. So every organic chapter's planned buy already re-buys its exercises, and the alts ride along. **An earlier version of this block offered a whole-bundle-vs-segment-granular choice as open; it was never a choice.** ▶ **Priced by the free dry run, which counts file bytes, `SEG` markers included:** ch01 **96,591 → 105,669 chars (~966 → ~1,057 ISK list)**; whole book **+401,349 chars ≈ +4,013 ISK list** across the 31 bundles (≈ 2,700–3,600 billed, if organic bills at chemistry's 0.68–0.90× of list; short alts carry proportionally more marker bytes, so the billed share may be lower still). The 19 `"Alt Text Placeholder"` alts are covered by the ruling as worded (they are alts, so they are bought); excluding them would be a separate call. ✅ **Loop gate M3's alt condition now holds**, measured on ch01: exercise alts **65** > 0, control module alts **46**.

🔎 **FIRST-BUY CHECK (hypothesis, not observed): grep the 22 alts carrying literal IUPAC brackets (`bicyclo[2.2.2]octane`) in the first bought exercise bundle.** Runs escape `[` as `[[lb:]]`; alts are sent raw. If the model copies the runs' escape into an alt (§C118 ⑲'s pattern-copying shape), `stripAltMarkers` — executed — turns `bísýkló[[lb:]]2.2.2[[rb:]]oktan` into **`bísýkló2.2.2oktan`**, and no count sees it. If it happens, the fix is one case in the shared unwrap (`lb`→`[`, `rb`→`]`), safe because module alts never carry those types.

📌 **LOGGED, not fixed:** **§C181** — 31 committed exercise sidecars (ch12 ×19, ch14 ×1, ch23 ×11) predate their own chapter's exercise MT and were never re-assembled. The published unit (ch03) is not among them.


<a id="g1-8183"></a>*From line 8183 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-22, night — ✅ ORGANIC IS RE-EXTRACTED TO TODAY'S EXTRACTOR, WHOLE BOOK (`cc28de312`). ✅ §C92 CLOSED: no source refresh, errata carried by hand. ⏹ The sync is still HELD** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **§C126 #3: extract exercise `<img alt>` as segments (§C123), in the ADDITIVE shape §C126 pins — in a FRESH session ([USER] 2026-09-22).** Then #4. Organic's first text buy (ch01) waits for both.

⚖️ **[USER] ANSWERED BOTH OPEN QUESTIONS 2026-09-22, the same night:**
- **§C126 #4 `table@summary` → TRANSLATE IT, extract as segments, in BOTH books.** It is now a FIX, not a ruling, and it has the same design hazard as #3: **§C126's verified meta-rule says `addSegment` bumps the counter for EVERY segment before minting an id, so a new summary segment renumbers every later `auto-N` in its module** — harmless in organic today (no MT outside ch03/ch12), but **chemistry is fully bought — 191 non-blank summaries across 83 modules, re-measured 2026-09-22 (§C126's table says 189/82)** — and a renumber there shears committed MT under stable-looking ids. ⚠️ **Organic's 19 is NON-BLANK only, and it is right: 80 tables carry the attribute, 61 of them blank (`""` ×54, `" "` ×7), and 2 of the 19 read `"Alt Text Placeholder"`.** ▶ Emit nothing for blank values, and decide placeholders deliberately rather than paying to translate them. ▶ **The implementation must not consume a counter slot** (or must emit after every positional segment); prove it with a before/after id-set diff over chemistry, which must read **0 changed ids**. 🔴 **CORRECTED 2026-09-23 — AN ID-SET DIFF IS THE WRONG INSTRUMENT FOR THIS.** An additive change always changes the set, and a set diff cannot see a same-id TEXT swap: a naive `addSegment` would have put different English under 5,315 chemistry ids while the set diff showed only the 389 new tail ids. **What was used:** committed ids ⊆ fresh · every committed id's text byte-equal · fresh − committed === exactly the `table-summary` ids (organic 19/19 files; `source-roundtrip-check` 0 of 56 reports differing). Chemistry's bought chapters then carry the summaries as empty editable fields (§C125), or a per-module re-buy.
- **Artwork → organic's text may be bought BEFORE its figures, editors held off each such chapter until its figures land** → [`docs/decisions/2026-09-22-organic-text-before-figures-exception.md`](../decisions/2026-09-22-organic-text-before-figures-exception.md). ▶ **This register must therefore list every organic chapter that is text-bought and figure-pending** — nothing in the code tracks that state, and "editors held off" is procedural.

🔴 **CORRECTED THE SAME NIGHT — THIS HEADING FIRST SAID "price the first unit, then buy", AND THAT SKIPPED THREE PRECONDITIONS.** It was written from the handoff's five moves; §C126 owns the blocker list, and its checklist still carries two open organic rows. **Measured by running the free checks on ch01, which is how the gap surfaced:**
- ⛔ **§C126 #3 — exercise `<img alt>` → segments (§C123)**, organic-only, 2,375 strings. ch01's buy includes its `exercises-segments` bundle, so buying before the fix bills that bundle once now and again after. **Design already pinned:** emit alt as a NEW FIELD TYPE (additive) — a new RUN renumbers every later `b{k}`, all 6,664 exercise ids at worst.
- ⛔ **§C126 #4 — `table@summary`: a [USER] RULING, translate or not** (19 organic, 189 chemistry).
- ⛔ **Organic's translatable ARTWORK IS NOT ON THIS MACHINE.** `sources.local.json` carries one book key (`efnafraedi-2e`) and `Myndir/` holds only `chemistry-2e`. [USER]'s one-unit ruling runs a chapter's figures immediately after its text, before any editor opens it — **so a text buy now would either strand figures or reverse that ruling. [USER] decides which; do not infer it.** (Requested from OpenStax 2026-09-07 per the figure register.)
- 🔴 **CORRECTED 2026-09-23 — the "computed subset 5 terms" below is NOT ch01's subset** (it was ranked over the 35% of segments already translated — §C186) **and `valence → girðitala` must NOT be sent** (it means coordination number); **the `enthalpy change → vermibreyting` "0×" counts organic's MT only** — chemistry's has it in 62 of 63 segments where it was sent, so it needs no ruling. The audited subset is in the 2026-09-23 midday block.
- ✅ **ch01 IS OTHERWISE MEASURED AND READY, 0 ISK:** T2 round-trip **12 of 13 clean**, the 13th the known §C118 ⑤ `list-type` materialisation (log-only) · computed subset **5 terms** (`hybridization, molecular formula, valence, enthalpy, enthalpy change` — `valence → girðitala` flagged *approved form 0× in the whole book*, a §C73 question) · pre-buy (a): **7 of the book's own key terms have NO glossary row** (`line-bond structure` 16 segs, `bond angle` 14, `skeletal structure` 11, `bond length` 7, `condensed structures` 6, `antibonding MO`/`bonding MO` 5) — house-style questions for [USER]; its noise rows are §C180 · (b): 23 rows, incl. **`group → flokkur`** whose inherited ruling is wrong for a FUNCTIONAL group · **price: 15 units, 96,591 chars, ~966 ISK list** (chemistry billed 0.68–0.90× ⇒ ~660–870).
- ✅ **Organic's 275-term glossary export is CURRENT, and small by construction:** it keeps only chemistry-domain terms whose English occurs in organic's own `02-for-mt` (`collectSourceEnglish`). The two newest rulings (`submerged`, `trigonal planar`) are absent because organic's text contains them **0** times (control: `sp²` 107 hits) — chemistry's export, from the same cron tick, carries both.

The 0-ISK sequence is the kickoff handoff's moves 2–4 plus loop Step 1b: `source-roundtrip-check.js lifraen-efnafraedi <unit> --verbose` → `compute-glossary-subset.js` then audit it (and cross-check `houseStyleTerms.js`, which organic **inherits** from chemistry, where the check inverts) → `chapter-term-check.js --pre-buy` → `api-translate.js --dry-run --force`. ⚠️ Only ch03 is in the render oracle's manifest.

✅ **THE PREVIOUS BLOCK'S NEXT ACTION WAS ALREADY DISCHARGED WHEN THIS SESSION OPENED.** It said the two vefur CSS commits were "on a local branch and not pushed"; both are on vefur `origin/main` via merged PR #233 (`731199b`). **Merged — deploy NOT verified from here.**

✅ **THE RE-EXTRACT — measured, not assumed; detail in `cc28de312`'s message.** All 33 units exit 0, 342 modules. **262 of 342** segment files changed, **0 lost segments**, id moves are additions only (64 `figure-title`, 14 positional `entry` ids renumbered in 3 modules without MT). Sentinels: `[[sc:` **0 → 116** = source smallcaps; `[[span:` **31 → 1,071** = source `<span>`; the 15 fabricated `"Problems"` titles gone. `exercise-extract` byte-identical. A word-token loss check flagged 36 modules; an 18-agent adversarial review classified all 36 against source as intended fix or tokenizer artifact, **0 real losses, 0 duplications** — and found `c9f2f5354` restoring **704** empty cross-references in the glossary appendix alone. Suite by name: exactly 2 premise pins went red and were re-pinned with measurements; 0 other movement.
- 🔴 **organic ch12's committed MT is STALE UNDER STABLE IDS — 6 of its 9 modules changed English with no id change.** That is the `getSeg`-hit case no count sees. **Re-buy ch12; never inject it from the committed MT.** ch03 (the one published unit) is byte-identical.
- ⚠️ **Three instrument traps hit and corrected in the doing — all the known shapes:** `grep -r` over `02-for-mt` counts the gitignored `.backup.*` copies (1,164 "spans" vs 1,071); a set keyed on `basename.slice(0,6)` collapses every `exercises-segments` bundle into one id (A3 probe read 10 vs the true 13); a source normaliser that strips tags to SPACES makes `C<sub>6</sub>H<sub>14</sub>` unmatchable and reports `×0 in source` for text that is there. **Each was caught by a control that reproduced a known number first.**

✅ **§C92 CLOSED — [USER] 2026-09-22, route (c): no refresh.** Upstream re-measured, unchanged since 2026-07-01. The editor-applicable errata (**ch11 `m00130`: four edits in three segments**), the two figure-only errata and the nine `<thead>` additions no editor can insert are listed by name in §C92. ▶ **When ch11 is bought, apply §C92's `m00130` edits before it reaches PREPARED.**

⏹ **THE SYNC IS STILL HELD BY [USER] 2026-09-22**, and the **21 redirect rows must reach vefur BEFORE it** (`docs/handoffs/2026-09-20-vefur-chemistry-autorun-redirects.md`).


<a id="g1-8211"></a>*From line 8211 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-22, evening — ✅ §C173's WHOLE FIX SET IS SHIPPED. ① smallcaps (§C178) · ② `<quote>` (§C179) · ③ document title (§C177), in BOTH repos. Organic's unbought fidelity workload fell 101 → 67 red modules at 0 ISK. ⏹ The sync is still HELD** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **[USER] decides whether the two vefur CSS commits are pushed/deployed, then organic's first chapter can be priced.** Nothing is bought until that.

✅ **ALL THREE FIX-SET ITEMS ARE DONE, AND EACH FOUND SOMETHING THE CENSUS THAT NAMED IT DID NOT.**
- **③ §C177 — the module title was FABRICATED, not missing.** 29 of 32 organic titles were taken from a different element; chemistry 0 of 149, structurally. It took **two** commits: the extract fix alone moved m00163 from `{"emphasis":"32->31"}` (markup lost) to `32->33` (markup duplicated into the text-only `<md:title>`). **Neither is 0.** A third consumer — the page FILENAME — was found only by asking what else reads the string.
- **① §C178 — smallcaps was TWO defects.** 110 flattened; **6 nested ones were already being converted to ITALICS**, with the round-trip census reading `{}` over them because an `<emphasis>` went in and an `<emphasis>` came out. The renderer's unmapped-effect fallback is `<em>`, so a half-fix would have published an italic D — **wrong, where α/β are italic and D/L are not.**
- **② §C179 — `<quote>` lost the BOX for 3 of 4, and the PROSE for the 4th.** The register said "content loss" for all of them; measurement corrected that — and then an adversarial PR-body fact-check found the reverse error, that the one quote inside an `<example>` was losing its three paras entirely (pre-existing, `renderExample` had no handler). Its first draft also **duplicated** that same quote. All 4 now render.

📊 **THE CUMULATIVE MEASUREMENT, by name in both directions against the frozen §C173 census: organic 101 → 67 red modules, 0 newly red at any step, chemistry IDENTICAL across all 23 units at every step.** That is 34 modules removed from an allowlist that does not exist yet, at 0 ISK, before a chapter is priced.

⚠️ **TWO VEFUR COMMITS ARE ON A LOCAL BRANCH AND NOT PUSHED** — `feat/smallcaps-content-css`: `b861eaf` (.smallcaps) and `4d8a495` (.cnx-callout). **Landing CSS BEFORE the content is deliberate**, the same ordering as the section redirects: efni's `css-contract` test scans **published HTML**, so the gap would otherwise open at publish time. Neither can regress the published books — without a rule a browser shows a plain capital D and an indented blockquote, which is at worst today's behaviour.

🔴 **A LESSON WORTH CARRYING OUT OF ② — `<quote>` WAS THIS CODEBASE'S CANONICAL "UNHANDLED TAG" FIXTURE, AND PROMOTING IT MADE FOUR TESTS VACUOUS.** Three used it as their stand-in for *unrecognised*; one froze `HANDLED_BLOCK` at 28. The successor `<cite>` was **chosen by measurement** (in neither set, 0 corpus occurrences across all five books), and the chain `span → quote → cite` is now recorded in each comment. ▶ **When you teach the pipeline a construct, grep the test suite for that construct's name first** — a fixture that used it as a negative example turns green for the wrong reason.

⏹ **THE SYNC IS STILL HELD BY [USER] 2026-09-22 — *"I will not sync until after confirming with our colleagues."*** ⚠️ **The 21 redirect rows must reach vefur BEFORE that sync** (`docs/handoffs/2026-09-20-vefur-chemistry-autorun-redirects.md`).

⏸ **Two things logged rather than fixed, neither on a published path:** `effect="italic"` (singular) is still flattened — **4 occurrences corpus-wide**, organic `ch00/m00001` ×2 and `edlisfraedi-2e` ×2 — and `renderCnxmlToHtml` drops 6 of 63 paras in `ch26/m00328` for a reason unrelated to smallcaps. **§C126's blockers #3 (exercise `<img alt>`) and #4 (`table@summary`, wants a ruling) remain untouched and are still pointed at rather than measured.**


<a id="g1-8230"></a>*From line 8230 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-22, late afternoon — ✅ §C173's FIX SET ③ IS SHIPPED (§C177). Organic's unbought fidelity workload fell 101 → 77 red modules at 0 ISK. ① smallcaps and ② `<quote>` remain and BOTH NEED A [USER] RULING. ⏹ The sync is still HELD** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **[USER] rules on fix-set ① smallcaps and ② `<quote>`.** ③ needed no ruling and is done. ① is a two-repo change; ② probably is not. Nothing is bought until that ruling.

✅ **③ `extractDocumentTitle` — SHIPPED, TWO COMMITS, § C177 owns the detail.** It was not "titles with markup are unreachable"; it was **29 of 32 organic module titles FABRICATED from a different element** (`"Problems"` ×**15**, `"MECHANISM"` ×6, 8 singletons), 3 `'Untitled'`, chemistry 0 of 149 and structurally so.
- 🔴 **THE SECOND COMMIT IS THE LESSON: THE EXTRACT FIX ALONE MOVED THE DEFECT INSTEAD OF CLOSING IT.** m00163 went `{"emphasis":"32->31"}` (markup **lost**) → `{"emphasis":"32->33"}` (markup **duplicated** into `<md:title>`, which is text-only) → `{}`. **Neither of the first two is 0**, and only the frozen §C173 census distinguishes a fresh regression from a half-finished repair. **`<md:title>` is a consumer §C173 did not name.**
- ✅ **MEASURED, by name in both directions against the frozen census: organic 101 → 77 red modules · 24 cleared · 0 newly red · all 24 have a marked-up title · chemistry identical across all 23 units.** ▶ **24 modules removed from an allowlist that does not exist yet, before a chapter is priced.**
- ✅ **NO READER URL MOVES** — the title becomes the page filename, but ch03 is the only published organic unit and none of its 8 modules has a marked-up title. **No vefur redirect rows needed**, unlike chemistry's 21.
- ⏸ **The `<h1>` still flattens markup** (`sp³` → `sp3`) — typography, not identity. Deferred **with its gate named**: byte-diff all 149 chemistry renders before and after the swap; the neighbouring "output-neutral" comment is prose, not a measurement.

🔴 **① AND ② ARE UNCHANGED AND STILL WANT A RULING — and ③'s execution produced a fresh instance of ①.** `ch25/m00301`'s title is `<emphasis effect="smallcaps">D</emphasis>,<emphasis effect="smallcaps">L</emphasis> Sugars`; it round-trips to plain `D,L Sugars` and its body loses 19 more `emphasis` elements. It is **named in an exact-equality assertion** in §C177's test, so **when ① lands that test goes red and tells you to empty the list**. The ruling itself is unchanged: **① is a two-repo change** (a new marker type must reach `KNOWN_BRACKET_TYPES` — absent ⇒ **deleted on the paid wire** — plus `BRACKET_MARKER_TYPES`, `handled-tags.js`, `bracket-body-check.js` whose **blocking** base rate moves, `marker-highlight.js`, and probably vefur's `content.css`); **② `<quote>` may map to `<blockquote>` and need no vefur change — a question to answer, not to assume.**

⚠️ **TWO INSTRUMENT LESSONS FROM THIS WORK, both already cost a wrong number once:**
- **Fresh-vs-committed is a VINTAGE diff, not a CHANGE diff.** A renumbering probe run that way reported 83 chemistry count-differences that had nothing to do with the change — and said so in its own internals (**83 count differences with 0 id differences is not a shape one edit produces**). Re-run before-vs-after: **0 / 0 / 0**.
- **`git stash` is the wrong restore for a before/after measurement in this repo.** A dirty tracked `02-structure` manifest (an `extractedAt` timestamp, nothing more) turned the pop into a **`UU` conflict** mid-measurement. ▶ **`git show HEAD:<file> > <file>` for the before-arm, restore from a golden copy, `cmp` after.**

⏹ **THE SYNC IS STILL HELD BY [USER] 2026-09-22 — *"I will not sync until after confirming with our colleagues."*** Readers still see none of the six chemistry units. ⚠️ **The 21 redirect rows must reach vefur BEFORE that sync** (`docs/handoffs/2026-09-20-vefur-chemistry-autorun-redirects.md`) — vefur gates each on `exactSectionExists`, so landing them early is the only ordering with no 404 window.

✅ **§C174 and §C175 are CLOSED, the seven-PR stack is MERGED, `main` is GREEN IN CI, and [USER] has DEPLOYED** — detail in the block below, which this one supersedes. ⚠️ **That block contains a SECOND, now-stale `SINGLE NEXT ACTION` ("two [USER] decisions") — both were answered; read this block's, not that one's.**


<a id="g1-8250"></a>*From line 8250 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-22, afternoon — ✅ THE MT GATE IS DISCHARGED. §C174 and §C175 are CLOSED, the seven-PR stack is MERGED, `main` is GREEN IN CI for the first time since 2026-09-03, and [USER] has DEPLOYED. ⏹ THE SYNC IS HELD pending colleague confirmation** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **[USER] rules on §C173's fix set (① smallcaps · ② `<quote>` · ③ `extractDocumentTitle`), then organic's first chapter can be priced.** Nothing is bought until that ruling.

⏹ **THE SYNC IS HELD BY [USER] 2026-09-22 — *"I will not sync until after confirming with our colleagues."*** ▶ **So readers still see none of the six chemistry units.** That is a deliberate hold, not an oversight, and it is consistent with the 2026-09-16 ruling that a sync is timed against classroom use. ⚠️ **The 21 redirect rows must reach vefur BEFORE that sync** — vefur gates each on `exactSectionExists`, so landing them early is the only ordering with no 404 window (`docs/handoffs/2026-09-20-vefur-chemistry-autorun-redirects.md`).

✅ **MERGED AND DEPLOYED.** Seven PRs — #499 ch17 · #505 ch18 · #506 ch19 · #507 ch20 · #508 ch21 · #509 appendices · #510 the organic pre-flight + remediation — all as **merge commits, never squashes**, so every branch SHA this register cites still resolves. [USER] deployed on prod the same day.
- ✅ **`main` IS GREEN IN CI**: Tests · Lint · Security Audit · Validate all pass on `f59f73689`. **It had been RED BY DESIGN since 2026-09-03.** ⚠️ `Sync Content to Vefur` still fails and is **not** a result of this merge — it has failed on every run since 2026-06-16 and `gh secret list` is still empty, so `VEFUR_DEPLOY_TOKEN` was never created. First-time setup, not a rotation.
- 🔴 **A STACKED-PR TRAP, MEASURED THE HARD WAY: `gh pr merge --delete-branch` CLOSES THE DEPENDENT PR RATHER THAN RETARGETING IT.** Used on #499, it closed #505. Nothing was lost — deleting a branch destroys the REF, not the commits, and ch17's commit was already on `main` — but recovery meant restoring the ref, reopening, and retargeting. ▶ **Retarget every dependent PR to the new base BEFORE merging its parent; branch cleanup is a separate final step.** ⚠️ **And `gh pr edit` is unusable in this repo** — it queries the deprecated `projectCards`, prints only a deprecation NOTICE and exits **1**, so an edit silently does not apply. `gh api --method PATCH` is the working path for both retargeting and body edits.

⚠️ **THE CONTENT-BACKUP STRANDING SHOULD BE RESOLVED BY THAT DEPLOY** — `deploy.sh`'s `git pull --rebase` re-bases a stranded content commit cleanly. ▶ **But the deploy does NOT push, so releasing the commit is a separate step**, and `checks.content_backup` lags in BOTH directions: it is `ok: !stale` and nothing else, so it can read `degraded` for hours after a fix and `ok` while carrying a push-failure message. **Read what the check carries, not just what it concludes.**

### ⏭ SINGLE NEXT ACTION — **TWO [USER] DECISIONS: (a) how §C174's two LIVE pages get repaired on disk, and (b) whether `bracket-delta-corpus` is FROZEN or re-pinned.** No chapter of any book is bought until both are closed.

✅ **PROGRESS 2026-09-22 — §C174 IS FIXED AT THE SOURCE AND 13 OF §C175's 30 ARE CLEARED.**
- **§C174 strategy 3 SHIPPED** ([USER]-chosen route): `repairSegTags` now repairs a digit rewritten inside an element id, **fail-closed behind four guards, all mutation-verified**. ▶ **The gate [USER] set was measured before the code was written and it passed on the full corpus: 0 of 207 pairs reorder their matched ids** (192 id sequences byte-identical), and all 6 corruptions sit at identical ordinal positions. Counterfactual over the real corpus: **6 changed and correctly repaired, 0 still broken, 201 untouched** — the 201 being the over-firing control.
  - ⚠️ **THE CLASS IS CLOSED; THE SIX IDS ON DISK ARE NOT REPAIRED.** `repairSegTags` runs on freshly-returned MT; those files predate it. **Two chemistry pages still serve an English `alt`.** ▶ **That is decision (a)**, and the fix has changed which route is safe: a `--force` re-buy of the two modules is now *protected* where an hour ago it could have re-corrupted. The 0-ISK alternative is running the now-proven function over the two committed files, which writes to 🔒 READ-ONLY `02-mt-output`.
  - 🔴 **TWO THINGS CAUGHT THE WORK, BOTH WORTH CARRYING.** The **regression suite** rejected the first draft: a digit-skeleton test alone also matches `m68664:para:1` → `m99999:para:1`, re-opening exactly the unrelated-module mis-repair **F23** exists to prevent — hence the module-id guard, which makes strategy 3 own *element*-id damage only. Then **mutation testing rejected a REFUSE test of my own**: of four guards three fired and `no-reorder` did not, because its fixture used two *valid* ids, so the callback returned early and strategy 3 was never consulted. ▶ **A REFUSE test written before its feature exists passes for free; only mutation separates "the guard works" from "nothing reaches the guard".**
- **§C175 batch 1 — 13 cleared, none needing judgement:** `figure-run-free` **9** (one cause: 459 sidecars now exist so real figures short-circuit to `skipped-current`; `...PRISTINE` added at exactly the 9 sites, derived per failing test — **38 sites lack it and only 9 failed, so a sweep would have been wrong**), `pipeline-integration` **1** (the appendices buy moved the title slug), `cnxml-inject-m68710-table` **1** (`Hleðsla` → `hleðsla`, verified by parsing the segment). ✅ **The 2 render goldens were PREMISE-CORRECTING, not red-clearing**: the predicted number held (exactly 2 of 10 changed, 8 byte-identical) and ch04 shows **`<para>` 18 → 0 against `<p>` +20** — raw CNXML was leaking into the reader's HTML and the stale golden was enshrining it. **No published page carries the leak**, so the repair had shipped and only the golden lagged.
- 🔴 **AND THE RUN THAT MEASURED THIS FOUND A CONTAMINANT OF OUR OWN MAKING: GITIGNORED SCRATCH CAN REDDEN THE SUITE.** Vitest discovery does not consult `.gitignore`; review agents had written five `*.test.js` probes under `pipeline-output/`, adding **+5 files, +534 tests, +21 failures** in a directory git does not track. **The tell was a total moving in the wrong direction** — 6,918 → 7,452 tests between two runs that should have differed by a handful. ✅ Fixed at the cause (`**/pipeline-output/**` excluded), **verified with the files still on disk** so it is the exclude being tested: 5 present, 0 mentions, files back to 426 from 431. ▶ **A red no clone can reproduce corrupts the before/after failing-set diff — the very instrument this campaign uses to attribute regressions.**
- 📊 **17 remain, and they are exactly the judgement-carrying ones** — verified **identical by name in both directions** to the 17 predicted from the classification. `remt-checks-mt` 5 · `-gating` 4 · `bracket-delta-corpus` 3 · `remt-sweep` 2 · `-runrecord` 1 · `-glossary` 1 · `-extract-alt` 1.

🔴 **THE RULING, 2026-09-22 ([USER]):** *"This must be fixed before we continue the mt."* ▶ **That gates the organic campaign, not just the remediation** — the pre-flight work in §C173 stands, the fix set it asked for stands, and **neither is bought against until the suite is honest again.**

📌 **TWO ITEMS, DELIBERATELY SEPARATE, BECAUSE THEY HAVE DIFFERENT OWNERS AND DIFFERENT LIFETIMES:**
- **§C174 — the defect.** The paid MT rewrites **digits inside an element id**; the SEG count never moves, so `validateMarkers` (count-only) and `repairSegTags` (module-id only, both strategies needing an intact suffix) are **structurally** blind. **6 instances corpus-wide over 207 pairs.** **2 are live and reader-visible on published chemistry pages** — `ch11/11-4-sameiginlegir-eiginleikar.html` and `appendices/appendices-5-eiginleikar-vatns.html` each serve exactly **1 English figure `alt`** (of 17 and 4) whose Icelandic **we already paid for and is sitting in `02-mt-output`, unreachable**. The other 4 are organic `exercises` bundles — exposure **0** today, but ch06/ch12/ch26/ch29 are all in the organic path.
- **§C175 — the suite.** 30 reds across 11 files, each classified with a measured remedy. **~4 distinct causes, not 30** — nine of the thirty are one missing stub argument. **Not caused by the organic-kickoff branch:** the failing set is identical at HEAD and at `b43800120`, diffed by name in both directions, 0 either way.

🔑 **THE ONE NUMBER THAT EXPLAINS MOST OF §C175: chemistry segments +387 since `212df4acb`, and 100% of it is `:alt:` segments** — every other id kind nets exactly 0, and the EN side did not move (30,773 both times), **which is the control proving no re-extract happened**. The same +387 lands in three independent censuses. Legacy mustache dialects went the other way, **−1456 → 0**.

🔴 **DO NOT DISCHARGE §C175 BY UPDATING NUMBERS. TWO MEASURED CONSEQUENCES:**
- **`bracket-delta-corpus` becomes `expect({}).toEqual({})`** — the defects it pins were repaired by the 2026-09-21 re-buys, and its two justifying cells are now **0 of 220** (missing types) and **2** (cancellation, both organic ch12, both dying the moment ch12 is bought). ▶ **Freeze the `34f870ac9^` bytes as committed fixtures** (~302 KB) on `remt-checks-glossary.test.js`'s pattern.
- **A6's chemistry natural must-trip is GONE** — 1,456 → **0**, and `orverufraedi` is not in the sweep's population, so the sweep can no longer tell a working detector from a broken one. **Write the `0` and the lost discriminator side by side.**

⚠️ **A2b IS BLOCKING AND ITS 9 FAILS ARE REAL — all organic `ch12`, leg `cross-side`, summing to 58, the entire residual EN−IS gap. Pure vintage drift** (IS 2026-08-12 against EN re-extracted 2026-09-01). ✅ **It halts nothing today** — the autorun driver contains **0** references to `remt`/`battery` — **but it would halt a per-unit driver that pre-flights tier 2, i.e. the organic loop being prepared.** ▶ **Buying organic ch12 dissolves it.** ⚠️ **Its licence to block narrows from 0.000% to 4.3% against a ~5% bar — a 0.4-point margin, not a 5-point one.**

⏹ **Chemistry's six branches are unchanged and still await merge and the sync decision** (§C173's block below). ⚠️ **Five of the six still have no PR — only `content/chemistry-ch17` is [#499](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/499).** ⚠️ **And one of §C174's two live defects (`m68863`, appendices) was bought on `content/chemistry-appendices`, so it is in the merge queue now** — that does not make merging wrong, but it should be a decision rather than an accident.

⏹ **The loop still ends at PREPARED. The sync is [USER]'s, timed against classroom use.**


<a id="g1-8290"></a>*From line 8290 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-21, late night — ORGANIC PRE-FLIGHT RUN AT 0 ISK. Nothing bought, nothing synced. The driver is book-parameterised; the free census found 2 defects §C126's 26 agents did not, and re-confirmed its blocker #2 from a cold start** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER] rules on the FIX SET below, then the fixes land BEFORE the first organic buy.** Chemistry's six branches are unchanged and still await merge + the sync decision (see the block below this one; **five of the six still have no PR — only `content/chemistry-ch17` is PR #499**).

🔴 **READ `§C126`'s PRE-FLIGHT CHECKLIST, NOT THE KICKOFF HANDOFF'S "TWO BLOCKERS".** §C126 owns the must-fix-before-buying list and it has **four** rows, three organic-only. The handoff (`docs/handoffs/2026-09-21-organic-chemistry-kickoff.md`) named two and missed **#3 exercise `<img alt>` → segments (§C123 — 2,375 strings / 288,603 chars)** and **#4 `table@summary`, which wants a [USER] RULING not a fix**. ✅ **The handoff is corrected in the same commit as this block** — a wrong document is fixed, never logged as a to-do elsewhere. ✅ **And one blocker organic does NOT have: its glossary is clean** — §C126 measured 249/249 `domain: chemistry`, all three shadows absent. The glossary work is chemistry-only.

✅ **BLOCKER (a) IS DISCHARGED.** `scripts/chemistry-autorun-chapter.sh` is book-parameterised — `<book-slug>` required, validated against `books/<slug>/book-config.json`, no default (it spends money at step 3). The ⑰ known-inject-failure set is per book: chemistry keeps its four, every other book starts **empty** so any refusal halts. 13 pinned assertions, **mutation-verified** (8 go red against the pre-change driver). ⚠️ **Measured en route: `case "$M" in $VAR)` does NOT treat `|` in the expanded value as alternation** — alternation is parsed before expansion, so `grep -E` is used instead.

📋 **THE FIX SET, each with its consumer traced rather than assumed → full evidence at §C173:**

| # | what | scope | verdict |
|---|---|---|---|
| ① | **`<emphasis effect="smallcaps">` has NO case in the pipeline and is silently flattened** (`cnxml-extract.js:445-451` ends `return inner`; 0 hits for `smallcaps` anywhere in `tools/`+`server/`) | **116 occurrences, 12 organic modules, 0 chemistry** | 🔴 **FIX** — reader-visible; it is the D/L carbohydrate notation |
| ② | **`<quote>` is rendered by NOTHING** — in neither `HANDLED_INLINE` nor `HANDLED_BLOCK`, no `quote`/`blockquote` literal in the renderer | **4 elements, 3 modules — organic is the ONLY book in the repo with any** | 🔴 **FIX** — reader-visible content loss |
| ③ | **`extractDocumentTitle`'s `([^<]+)`** donates a later markup-free `<title>` or `'Untitled'` (`cnxml-parser.js:52`) | **32 of 342, SATURATED 32/32, chemistry 0/149** | 🔴 **FIX — already §C126 blocker #2**, re-confirmed cold by three agents given three different tags |
| ④ | `label` · `para` · `caption` | 23 · 24 · 1 elements | ⏸ **ALLOWLIST — benign**, consumers traced to nothing |
| ⑤ | `title` (section-level) | 15 elements, 11 modules | ⏸ **ALLOWLIST — known-loss-deferred, owned by §C156**; the renderer carries the byte-identical regex, so the reader sees no difference |
| ⑥ | `mark-prefix` / `mark-suffix` lost, `list-type` default materialised | 64 + 68 ATTR rows | 📝 **LOG ONLY** in `docs/pipeline/cnxml-fidelity-gaps.md` — `grep` for both attributes returns **0** readers in this repo; fidelity-only, matters for an OpenStax remerge |

🔴 **① AND ② ARE NOT EFNI-ONLY CHANGES, AND THAT BELONGS IN THE RULING RATHER THAN IN THE DOING.** Both add a construct the renderer must emit, so each needs a decision about what HTML it becomes and whether `namsbokasafn-vefur`'s `static/styles/content.css` has to carry it — the cross-repo CSS contract in CLAUDE.md. **① smallcaps** is the heavier of the two: a new bracket marker type must also be added to `api-translate.js`'s `KNOWN_BRACKET_TYPES` (absent ⇒ **deleted on the paid wire**) and `BRACKET_MARKER_TYPES` (absent ⇒ the conservation check has **no column**), plus `handled-tags.js`, `bracket-body-check.js` — whose **blocking** base rate moves — and the editor's `marker-highlight.js`. **② `<quote>`** may map to `<blockquote>`, which browsers style by default, so it may need no vefur change at all — **that is a question to answer, not to assume.** ▶ **A ruling on ① is a ruling on a two-repo change; a ruling on ② probably is not.**

⚠️ **AND THE CENSUS'S SCOPE IS NARROWER THAN "33 OF 33 UNITS" SOUNDS.** T2 reads `01-source` CNXML modules, so it is structurally blind to **§C126 #3 (exercise `<img alt>`, 2,375 strings in 1,961 exercise JSONs)** and to **#4 (`table@summary`)**. Neither was re-measured here; both are pointed at, and §C126 remains their owner. **"The census found everything" is not a claim this item makes.**

🔴 **T2 IS A FREE PRE-PURCHASE PREDICTOR OF THE FIDELITY MANIFEST — THE RESULT THAT MAKES THE REST CHEAP.** On chemistry, where both instruments are populated, `source-roundtrip-check.js`'s `tagCountDeltas` and the manifest's discrepancies share **15 of 17 pairs with the identical diff and 0 disagreements**; the 2 the manifest has alone are MT-side, which T2 structurally cannot see. ▶ **Organic's allowlist workload is therefore already known without spending: 71 tag-delta module-pairs across 55 modules**, against **1** discrepancy in its manifest today (8 of 342 injected). Fixing ①+③ removes most of it.

⚠️ **THE FREE QC TIER IS T2-ONLY FOR ORGANIC.** `openstax-id-manifest.json` covers **ch03 alone** (chemistry's has ch01+ch03) and **no committed tool can extend it** — its `_source` is fetched OpenStax pages, and `generate-source-manifest.js` writes an unrelated hash baseline. It does **not** fail open: out-of-scope exits **2** and names the chapters present. So the handoff's "run `render-oracle-check --control`" is not executable outside ch03, which is the chapter the handoff also says not to start with.

💰 **PRICED, two instruments agreeing to 0.4%: 354 modules to translate, 2,169,260 chars, ~21,693 ISK list** (`--dry-run`, no `--force`, cannot spend). The 50 already-translated are **~8,673 ISK** to re-buy — that split is why the handoff's ~30,000 is the whole-book figure, not the outstanding one. At chemistry's measured 0.79–0.84× actual/list, expect **~17,100–18,200 ISK** for the 354.

⚠️ **TWO THINGS THAT CHANGE HOW AN ORGANIC SUBSET IS AUDITED, BOTH MEASURED:**
- **`compute-glossary-subset.js` is structurally weaker here and says so** — 30 of 33 organic units have **no content MT at all**, so it prints `# control: full-glossary … may be glossary-induced` and `# aligned EN<->IS segments: 40% ⚠️ LOW`. **The chemistry audit's defect ① is organic's DEFAULT state.** It already flags `valence → girðitala` and `enthalpy change → vermibreyting` as appearing **0×** in the book — both need a ruling before they ride the wire.
- **Organic inherits all 41 `houseStyleTerms.js` rulings** (filed under `HOUSE_STYLE_DOMAIN = 'chemistry'`, which is first for both books), and **`group → flokkur`'s own `why` says it is wrong wherever the word means a FUNCTIONAL group** — which is organic's entire subject. ▶ **The chemistry cross-check inverts: for organic, an inherited entry whose `why` names a chemistry chapter is a candidate for EXCLUSION, not a dropped ruling.**

🔴 **INCIDENT, ~800 ISK, CONTAINED AND FULLY RESTORED — AND THE LESSON IS ABOUT THE HARNESS.** Mutation-testing the new driver test restored the OLD driver and fed it arguments valid under the OLD signature; it re-extracted chemistry ch17 and bought **5 modules / 79,615 chars** against a fake 2-term subset. Everything restored from git and verified `termCount: 18` module by module; **nothing shipped**. ▶ ① **A mutation test runs code that no longer exists, so its arguments must be refused by every version the file could revert to** — for a money-spending script, the only guarantee is to deny it the tree it needs, so all behavioural assertions now run a copy in a temp dir with no `tools/` and no `books/`. ② **`spawnSync`'s timeout kills the SHELL, not its orphaned children** — the test reported failure at 30 s and the `api-translate` child kept buying for two more minutes. **A timeout in a test is not a slow test; it is a test that did something.**

✅ **THIS WORK INTRODUCES NO SUITE REGRESSION, MEASURED THE WAY THIS FILE MANDATES — THE FAILING SET DIFFED BY NAME, BOTH DIRECTIONS, AGAINST THE BRANCH POINT: IDENTICAL, 0 IN EITHER DIRECTION.** The reds are inherited from the six chemistry content branches this is stacked on, which is the shape the campaign already records (*"every code change held the set; only buying new content moved it"*). ⚠️ **No count is written here** — re-run `npm test`; the sets are frozen in `test-results/c173-organic-preflight-2026-09-21/`. ⚠️ **AND THE PIPE TRAP FIRED TWICE IN ONE SESSION, ON A SESSION THAT HAD ALREADY CITED IT.** `npm test 2>&1 | tail` reports **`tail`'s** exit code, and a background wrapper ending in `echo done` reports the **wrapper's** — both said `0` over a suite that exited 1. ▶ **Redirect to a file and read the tool's own exit code into it; never judge a suite through a pipe or a wrapper.**

✅ **FIXED 2026-09-22 AS §C176 ([USER]: "close the gap at the eighth writer" — *it is not a writer*). §C174's RE-BUY HAD CLOSED ONE `alt` DEFECT AND OPENED A WORSE ONE ON THE SAME PAGE; FOUND BY A PR FACT-CHECK, NOT BY ANY GATE.** `appendices-5-eiginleikar-vatns.html` alt #2 went from `pK með lágvísi W` — correct Icelandic, exactly what OpenStax spells out for a screen reader — to `pK&amp;lt;sub&amp;gt;w&amp;lt;/sub&amp;gt;`, **double-escaped**, via `02-mt-output` `pK[[sub:w]]` → `03-translated` `pK&lt;sub&gt;w&lt;/sub&gt;`. ▶ **An English alt is comprehensible; this is gibberish, so the new defect is WORSE than the one it replaced.**
- 🔴 **§C169's FIX DOES NOT COVER THIS PATH, AND `peekSeg` IS NOT THE BUG.** `stripAltMarkers` on this exact segment returns `pKw` — verified in isolation — so the published value proves **an EIGHTH `alt` writer exists that calls neither `peekSeg` nor `readAlt`**. `cnxml-inject.js` carries **13** `alt="` sites and exactly **one** routes through `stripAltMarkers`; the inject-side comment already warned of *seven*. ▶ **A fix that lands in "the shared lookup" is only shared by the callers that use it — enumerate the writers, do not trust the claim that one exists.**
- ✅ **ROUTE ① TAKEN, AND THE DIAGNOSIS MOVED WHILE TAKING IT — THERE IS NO EIGHTH WRITER.** All FOUR `alt` writers call `readAlt`, and none of them is wrong. **The bug is ORDERING:** `getSeg` ends in `reverseInlineMarkup()`, which turns `[[sub:w]]` into `<sub>w</sub>`; `readAlt(alt, getSeg)` resolves THROUGH that conversion, and `stripAltMarkers`' fast path (`if (!s.includes('[['))`) then finds no brackets and returns the markup untouched. ▶ **Neither 🔒 READ-ONLY nor the ~60 ISK was spent: the fix is 0 ISK and caller-agnostic.**
- 🔴 **THE DURABLE RULE, AND IT AMENDS §C169's OWN LESSON RATHER THAN REPEATING IT.** §C169 concluded *"patching writers maintains an enumeration that rots; patching the shared lookup does not"* and landed in `ctx.peekSeg`. That was **necessary and not sufficient** — `peekSeg` reads `segments.get()` RAW and is genuinely immune, and is therefore **silent about `readAlt(…, getSeg)`, a SECOND shared resolution point.** ▶ **A FIX AT ONE SHARED POINT SAYS NOTHING ABOUT THE OTHER: ENUMERATE THE RESOLUTION PATHS, NOT JUST THE WRITERS.**
- ✅ **The invariant was WIDENED rather than a caller added — *an `alt` may not contain markup, in whatever form it arrived*** — so it holds regardless of which reader a caller was handed, which is the property the previous fix lacked. Quote-aware tag span (§C115: a bare `>` is legal in an attribute value, so `[^>]*` truncates), and a required tag NAME after `<`, because an alt is PROSE and descriptions really do contain `x < y`. Both pinned, with the prose control.
- ✅ **VERIFIED AT THE READER, NOT AT THE HELPER:** the page now serves **4 Icelandic alts, 0 English, 0 escaped markup**, against a control of 4 substantial alts found. **Blast radius 0** — over 161 translated modules and 1,266 `alt` attributes the widened strip changes nothing else; 132 tests across 10 alt suites pass.
- 🔴 **AND THAT IS EXACTLY THE CHECK THAT WOULD HAVE CAUGHT IT FIRST TIME.** `stripAltMarkers` was tested in isolation, returned `pKw`, and was read as *"the invented marker is handled"* — it is handled **by the caller that was looked at**. ▶ **A unit test of the correct helper says nothing about which callers reach it.** §C89's rule already prescribes the remedy, and this same session applied it correctly to the English alt and not to its neighbour on the same page: **compare the VALUE a reader is served, before against after.**
- ⚠️ **SCOPE: `m68863` ALONE, one alt of four, one appendices page. `m68783` (ch11) is unaffected and its fix stands.**
- ▶ **THE DURABLE LESSON IS ABOUT THE VERIFICATION, NOT THE DEFECT: I CHECKED THE RIGHT FUNCTION AND THE WRONG PATH.** `stripAltMarkers` was tested in isolation, returned `pKw`, and that was read as "the invented marker is handled". It is handled *by the caller I looked at*. **A unit test of the correct helper says nothing about which callers reach it** — the check that would have caught this is the one §C89 already prescribes and that this very session applied elsewhere: compare the VALUE on the page a reader is served, before against after.

⏹ **Nothing was bought for organic and nothing was synced. The loop still ends at PREPARED, and the sync is [USER]'s, timed against classroom use.**


<a id="g1-8379"></a>*From line 8379 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-21, evening (ch17 PREPARED ~1,132 ISK on `content/chemistry-ch17`; PR #498 MERGED and DEPLOYED, the eight rulings CONVERGED in the export. FIVE UNITS LEFT: ch18 · ch19 · ch20 · ch21 · appendices)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **ch18.** ⚠️ **Do NOT use its audited subset as written — see the held-terms table below; it is 27 terms and four of [USER]'s rulings belong in it.** Then ch19 … ch21, then the appendices. **The loop still ends at PREPARED — no session syncs.**

✅ **THE DEPLOY CHAIN COMPLETED AND WAS VERIFIED ON THE FILE, NOT ON THE FACT THAT A SCRIPT RAN.** PR #498 merged as a **merge commit** (`fb1175b2b`, 2 parents — all 39 commits keep their SHAs, so every register citation still resolves), [USER] deployed and ran the exporter, then `git-backup.sh` pushed `auto-backup: 2026-09-21 16:30`. **All 8 ruled headwords now resolve correctly in the pulled export** — checked BY HEADWORD, not by string presence, because an earlier check on the Icelandic side produced two false positives. ⚠️ **`stats.total` stayed at 1,736 across the change, which is the control**: the house-style concepts REPLACE winners for headwords that already existed, so the count must not move.

✅ **ch17 PREPARED — ~1,099 ISK text + ~33 ISK figures.** 9 units, `arm: 9 of 9 glossary-only`, figures 20 enumerated / 17 translated / 3 unresolved, inject 8 COMPLETE with `green=true unexplained=0 perfect=132`, **0 raw `[[` in 13 pages against a 279-marker positive control**, roundtrip clean apart from `meaning#` renames and one ALREADY-ALLOWLISTED title loss. **3 renames → 3 redirect rows** (slug map 42 → 45, added=3 changed=0 removed=0, from a before/after diff).

🔴 **THE AUDITED SUBSET DROPPED TWO TERMS [USER] HAD RULED, AND FINDING IT BEFORE THE BUY IS THE WHOLE VALUE.** `cell` and `cell potential` were excluded by the tool as *already-handled*. Measured: `cell` 379 EN against `ker` 268 / `rafhlað-` 98 — **a 73/27 split, not uniform** — and `cell potential` 74 EN against `kerspenna` 29 (39%). ⚠️ **The control behind the exclusion is unsound: ch17's MT is stamped `2026-06-30` with NO `arm`, i.e. the full-glossary era — the audit's own defect ①.** ▶ **What settled it was internal to the rulings:** `houseStyleTerms.js` records `galvanic cell → galvaníker` as *"ruled with the bare `cell` row below so the chapter is consistent"*, and the audit kept `galvanic cell` while dropping `cell` — **which puts `galvaníker` next to `rafhlaða` in one chapter**, the exact inconsistency the ruling exists to prevent.
- ✅ **It took, verified BY VALUE:** `galvaníker` in m68822 **0 → 21** · `ker` 65 → 92 · `gropin-/gljúp-` **5 / 0** · `á kafi`/`í kafi` **11 / 0**. ⚠️ **`rafhlöð-` stays at 68 and that is CORRECT** — ch17 is the batteries chapter and the English carries **116** `battery`/`batteries`. **Reading those as `cell` drift would be the wrong unit.**
- ▶ **Two of the three page renames were caused by the rulings themselves** (`rafefnafrumur` → `galvaniker`, `raftrods` → `rafskauts`). **A terminology ruling on a chapter moves page slugs, so its redirect rows are not hygiene — they are how the ruling lands without breaking links.**

🔴 **BEFORE EACH REMAINING BUY, DO THE TWO CHECKS ch17 NEEDED. The audited subsets were computed against the OLD glossary and with rulings still outstanding, so none of them is usable as written.**
1. **Add back the terms the audit itself HELD, now that they are ruled** — it marked them *"LEFT OFF pending your answer"*:

| unit | audited | ADD (now ruled) | still UNRULED / held |
|---|---|---|---|
| ch18 | 27 | `electronegative`, `amorphous`, `carbon monoxide`, `lone pair` | — |
| ch19 | 39 | `complementary color` | **`plane`** unruled |
| ch20 | 9 | `hydrocarbon`, `carbohydrate`, `carbohydrates` | **`substituted`** → committee |
| ch21 | 34 | `laser`, `steam` | **`alpha particle`** unruled · `fissionable`/`fissile` held · `radioactive material` DROPPED (both forms acceptable, so no row) |
| appendices | 25 | `lone pair` | — |

2. **Cross-check that chapter's `houseStyleTerms.js` entries against the audited subset.** That is how `cell` was caught: an entry whose `why` names the chapter (*"SEND IT IN ch17's SUBSET ONLY"*) but which the subset omits is a dropped ruling, not a considered exclusion. ⚠️ **Do NOT take the tool's raw output instead** — recomputed for ch17 it returned **54** terms including `case`, `learning`, `result`, `function`, `object`, `time`, `summary`. Its output is a CANDIDATE, not a subset.

📋 **ALREADY-BOUGHT REMEDIATION IS STILL ONE OPEN [USER] DECISION** — 40 `kolvetni` (ch04/05/10/11/12, and **ch05's 24 are the CARBOHYDRATE sense**, not hydrocarbon) + 43 `trigonal planar` (ch07 29 · ch08 14) + 12 `submerged` (ch01/04/05/11). Editor substitution versus targeted re-buy, for all of them together.

⚠️ **A KNOWN LOSS GOT ITS DIAGNOSIS CLOSED en route.** `m68826`'s allowlist entry pointed at *"investigate note-title extraction/inject"*. Now measured: extraction emits **only** `SEG:m68826:para:fs-idp5636784` and **no `para-title` segment**, so a `<para><title>` inside a `<note>` is folded into the para at EXTRACT and inject writes it as prose (source 4 `<title>`, injected 3). **Corpus-wide singleton across both kept books.** The entry and its pointer stay; only the "investigate" is discharged.

⏹ Readers see none of it until [USER]'s sync.

<a id="g1-8409"></a>*From line 8409 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-21, afternoon (ch16 PREPARED — the C171 unblock, 0 ISK; the six [USER] terminology rulings APPLIED to the file the code reads. SIX UNITS LEFT: ch17 · ch18 · ch19 · ch20 · ch21 · appendices)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER] merges PR #498 and DEPLOYS. Nothing else happens first.** ⚖️ **[USER] 2026-09-21: *"push it and buy ch17 after the deploy"*** — so ch17 is DELIBERATELY NOT BOUGHT YET, and this is an ordering decision, not a delay. ▶ **Then, and only then: pull, confirm the glossary export actually moved, and buy ch17** — audited subset in [`docs/handoffs/2026-09-21-glossary-subset-audit.md`](../handoffs/2026-09-21-glossary-subset-audit.md), driver and traps in [`docs/handoffs/2026-09-20-chemistry-autorun-handoff.md`](../handoffs/2026-09-20-chemistry-autorun-handoff.md). Then ch18 … ch21, then the appendices. **The loop still ends at PREPARED — no session syncs.**

🔴 **THE DEPLOY IS A PRECONDITION, AND THE NEXT SESSION MUST VERIFY IT RATHER THAN ASSUME IT.** Eight house-style rulings now sit in `server/lib/houseStyleTerms.js` and reach the wire ONLY after: merge → deploy → prod boots (migration 051 asserts them) → the 2-hourly cron runs `export-terminology.js` → it commits `glossary-unified.json` as an `auto-backup` → **pull**. ⚠️ **A dev box cannot shortcut any of this** — this checkout's `sessions.db` has no concept-model tables at all. ▶ **The check before buying ch17 is one grep of the pulled export, not a look at the clock:** the ruled values must be present (`á kafi`, `þríhyrnt flatt`, `vetniskolefni`, `leysir`, `gufa`, `rafneikvæður`, `fasabreyting`, `kolmónoxíð`). **If they are absent the deploy or the tick has not landed, and buying ch17 then spends money on the OLD glossary.**

🔴 **ALL 18 AUDIT QUESTIONS ARE NOW ANSWERED OR EXPLICITLY HELD — [USER] ruled the remaining nine on 2026-09-21 (afternoon).** Of those nine, **four needed NO change** (the approved row already WAS the ruling: `porous → gropinn`, `complementary color → fyllingarlitur`, `square planar → ferningslaga flatt`, `decay → sundrun`), **two are applied** (`submerged → á kafi`, `trigonal planar → þríhyrnt flatt`), and **three are HELD off the wire** (`substituted` → committee; `fissionable`/`fissile`; `radioactive material`). ⚠️ **THREE ITEMS REMAIN UNRULED and were never part of the nine:** `alpha particle` (ch21), bare `plane` (ch19), and the book-wide bad rows (`gray → grei`, `valence → girðitala`, `addition → álagning`, `crystalline`, `chlorophyll`). **Two further questions were RAISED by this round** — the `fissionable`/`fissile` collapse and the `decay` family's internal consistency; both are in the decision file's Addendum 2 with their measurements.

▶ **ch17's subset gains `porous` (rides immediately, no concept-model change) and `submerged` (rides only after the deploy).** `submerged` is 6 ch17 occurrences, all figure alt. ⚖️ **RULED: [USER] chose to WAIT** — *"buy ch17 after the deploy"* — so those 6 renderings are bought correct the first time rather than remediated later. **Branch pushed 2026-09-21 (`07f9fefcb..fc448bd6c`, 6 commits) on [USER]'s instruction; PR #498 is OPEN and MERGEABLE against `main`.**

✅ **ch16 PREPARED, 0 ISK — via the driver's step 6–7 sequence run BY HAND, which is an equivalent and not the same artifact.** `figure-run` (step 4) was deliberately skipped because ch16's figures are already paid for and the driver would re-run it; the driver's own `--control`/arm-check legs were therefore not exercised, and there is no `DONE=ok` summary line for this chapter. It was bought 2026-09-21 and stopped on a red fidelity manifest whose **only** discrepancy was `m68818 emphasis -1`. Diagnosed to root cause (**C171**), deferred with a pointer rather than explained away, then inject → render → index. Verified by the **predicted delta**, not a clean line: `unexplained 1 → 0`, `deferredLosses 14 → 15` (**+1 is the control proving the allowlist entry was read**), `green false → true`; `03-translated` output **byte-identical** to what was committed, so nothing else moved; **0 raw `[[` in 10 pages against a 365-marker positive control**; roundtrip `--verbose` showing no delta outside the known `meaning#` renames except C171's own para and one leading-space trim in an `alt`. **1 page rename → 1 redirect row** (slug map 41 → 42, added=1, changed=0, removed=0, taken from a before/after diff and not from the render log).
- ⚠️ **The render also published 7 translated SVGs that were STALE in `05-publication`**, because ch16 stopped before render. Their sources in `books/…/media/` are clean and were written by the ch16 buy — this render is what makes those paid figures reachable at all.
- 🔴 **RUN `source-roundtrip-check` WITH `--verbose` OR ITS SUMMARY LIES BY OMISSION.** Non-verbose it caps the listing at 4 per category and reported deltas consistent with *"all `meaning#` renames"*; verbose showed **both** non-rename deltas. The cap hid the very para this item is about.

✅ **THE SIX RULED CONCEPT-MODEL CHANGES ARE IN `server/lib/houseStyleTerms.js`** — hydrocarbon → *vetniskolefni* · laser → *leysir* · steam → *gufa* · electronegative → *rafneikvæður* · phase transition → *fasabreyting* · carbon monoxide → *kolmónoxíð*. **Every one of the six superseded rows sits in a NON-chemistry domain** (five `physics`, one `biology`), so a house-style concept filed under `chemistry` outranks them **without deleting anything**. §C73 control measured over the committed MT: every ruled form is one the model already produces, and in three cases the *currently approved* form is one it has **never** produced (`ljósleysir` 0, `koleinoxíð` 0, `rafeindadræg` 5 against `rafneikvæð` 140). Mutation-verified. **Four of the nine rulings deliberately added NO entry** (carbohydrate, carbohydrates, lone pair, amorphous were already stored correctly; they only had to ride the wire), and a control test asserts their absence.

🔴 **THE EXPORT DOES NOT CONVERGE UNTIL [USER] DEPLOYS, AND THIS BOX STRUCTURALLY CANNOT DO IT — THE DECISION FILE'S "a DB change needs no deploy" IS TRUE OF A HAND SQL EDIT AND FALSE OF THIS ROUTE.** `glossary-unified.json` is written by **prod's 2-hourly cron** from **prod's** `sessions.db`; the committed file's last author is `auto-backup: 2026-09-20 09:43`. A house-style ruling is **code**, so prod must boot with it before migration 051 can assert it and the cron can export it. **Measured here: this dev checkout's `pipeline-output/sessions.db` has 42 tables and NONE of the concept-model ones** (`concept`, `concept_term`, `book_domain_priority` are all absent), so a local `export-terminology.js` cannot produce a correct payload and would be refused by the shrink guard — correctly. ▶ **Order of operations: merge → deploy → the next cron tick writes the glossary → pull → THEN buy ch18/ch20/ch21.** ch17 needs none of it.

⚖️ **TWO DECISIONS ARE [USER]'s AND ARE NOT MINE TO TAKE:**
- **The 40 `kolvetni` occurrences in five ALREADY-BOUGHT chapters** (ch04 1 · ch05 24 · ch10 1 · ch11 12 · ch12 2). The ruling does not repair them. ⚠️ **Read them by SENSE, not by chapter — ch05's 24 are overwhelmingly *carbohydrate* (→ `sykra`), not *hydrocarbon*.** Editor substitution versus a targeted re-buy.
- **The already-bought exposure is ONE decision, not three** — the 40 `kolvetni` **plus** 43 `trigonal planar` (ch07 29 · ch08 14) **plus** 12 `submerged` (ch01/04/05/11). Editor substitution versus a targeted re-buy, for all of them together. The consolidated table is in the decision file's Addendum 2.
- **Two questions this round RAISED and could not close**, both with their measurements in Addendum 2: (a) `fissionable`/`fissile`, whose glossary rows are IDENTICAL while ch21 explicitly contrasts them and the MT already distinguishes them unprompted (`klofnanleg` 18 / `kleyf` 19); (b) the `decay` family's consistency — `nuclear decay → kjarnahrörnun` and `disintegration → hrörnun` both carry a `-sundrun` LISTED ALTERNATIVE, so making the family match `decay → sundrun` would be choosing an alternative, not coining one.
- **Three still unruled:** `alpha particle` (ch21), bare `plane` (ch19), and the book-wide bad rows.

📋 **REDIRECT ROWS OUTSTANDING.** [`docs/handoffs/2026-09-20-vefur-chemistry-autorun-redirects.md`](../handoffs/2026-09-20-vefur-chemistry-autorun-redirects.md) now carries ch16's row as well. **All of them must reach vefur BEFORE the next chemistry sync**, and vefur gates each on `exactSectionExists`, so landing them EARLY is the ordering with no 404 window.

🔴 **C169 HAD NO REGISTER ENTRY AT ALL AND NOW DOES.** The fix shipped in `8a0ff45cb` citing §C169, `MEMORY.md` pointed readers at the register, and a **byte census of this file found the number nowhere in it** — the items are written `C169`, not `§C169`, so every `§`-prefixed grep returned a confident zero. ▶ **Search this register by the bare `CNNN` form.** A shipped item whose owner does not exist is exactly the § One source of truth failure this campaign exists to prevent.

🟢 **SUITE: 10 failed files / 27 failed tests, and MY CHANGES ADDED NONE AND CLEARED NONE — measured BY NAME, not by count.** The same ten files were re-run against the pre-session tree (`books/` and `houseStyleTerms.js` reverted in place, then restored and `git status` verified clean), and the two failing sets were `comm`-diffed: **identical set, both directions empty.** A count alone could not have seen a swap. All are corpus premise pins moved by the ch11–ch16 buys, which is why the register's older floor of **26** no longer matches — that floor predates six chapters. ⚠️ **Only one of the ten even reads a path this session touched** (`remt-sweep`, whose single failure is `A2a skipped: expected 89 to be 183`, a run-record count).

⏹ Readers see none of it until [USER]'s sync.

<a id="g1-8440"></a>*From line 8440 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-20, night (BATCH B — ch09 + ch10 BOUGHT AND PREPARED on `content/chemistry-autorun-b`, ~4,804 ISK; the autorun DRIVER is now v3 after an adversarial audit found 38 verified defects in it)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **ch11**, then ch12 … ch21, then the appendices. Commands, curated subsets and measured prices → [`docs/handoffs/2026-09-20-chemistry-autorun-handoff.md`](../handoffs/2026-09-20-chemistry-autorun-handoff.md). PR after ch12; [USER] merges. **The loop still ends at PREPARED — no session syncs.**

✅ **ch09 ~1,909 ISK · ch10 ~2,895 ISK.** Both PREPARED and verified BY VALUE, independently of the driver's own verdict: inject 7/7 COMPLETE each, manifests green with 0 unexplained and the manifest mtime checked against this run's inject, 12 → 12 pages each, 0 raw `[[` with the control fired, roundtrips 20 = 20 and 24 = 24 with 0 deltas outside the known `meaning#` renames. **11 redirect rows filed** (5 + 6) — they must reach vefur BEFORE the next chemistry sync.

🔴 **TWO HELD-BACK MODULES, TWO DIFFERENT INVENTED-MARKER CLASSES, BOTH CAUGHT AND BOTH CLEARED BY ONE PAID RETRY — which is [USER]'s 2026-09-06 rule working exactly as written.**
- **ch09 m68754 — invented `[[sup:]]` in a figure `alt`.** OpenStax spells formulas out for screen readers (*"superscript 238 U F subscript 6"*) and the MT promoted the WORD into a marker ×4. **An `alt` is an ATTRIBUTE and cannot carry `<sup>`**, so inject REFUSED and the driver STOPPED — no raw `[[` reached a page. A census found those 4 are the ONLY bracket markers in any `alt` segment across 9 bought chapters. Retry (176 ISK): `sup +4 → 0`.
- **ch10 m68773 — invented `[[term:]]` in a paragraph** (`expected 3, got 8`), so B4-D11's count-guard refused the id reattach and **left 1,018 characters in English**. **The driver's own prose triage caught this one and retried it unattended** (587 ISK) — no human step.

🔴 **A PREDICTED NUMBER, NOW A LAW, AND IT IS WHAT MAKES THE PIN BUMPS EVIDENCE: A CHAPTER'S ids/markers/`examined` PINS ALL MOVE BY EXACTLY THAT CHAPTER'S FIGURE COUNT.** ch09 +49 = 49 figures; ch10 +82 = 82 figures. The March MT predates `alt` extraction, so those modules carried **0** `alt` segments. Four independent censuses agree on one delta each time. Run records move +8 per chapter (7 modules + `chapter-metadata`); module sidecars stay at 197 because the modules already existed. **0 new reds against the floor (26 failed / 10 files) after either chapter.**

🔴 **THE DRIVER HAD NEVER RUN BEFORE TODAY, AND AUDITING IT PAID FOR ITSELF.** A five-lens adversarial audit (54 agents) filed findings and then tried to refute each: **38 survived, 11 refuted.** Nearly every survivor was ONE SHAPE — *a step that did not run, reporting a reassuring null*. The blocking ones, all fixed in **v3**: inject's exit code unread while the fidelity manifest is a **book-level** file inject writes last (so a dead inject re-reads the PREVIOUS chapter's green and `DONE=ok` is printed over a re-render of the old vintage) · a non-zero buy asserted to be benign (an OOM-killed buy leaves modules on the March MT, the prose triage **structurally cannot see them**, and they fall through to `--allow-incomplete` → English injected and rendered) · the arm check passing on **ANY** module rather than ALL · a retry re-injecting into the log the FAILED sweep had already read · `FIG=$?` never read with 5 of 11 figure buckets ungrepped · the roundtrip counting PRINTED lines the tool CAPS · a positive control that was printed but never executed · and `--force` on every resume, so a halt re-bought the whole chapter (now `AUTORUN_SKIP_BUY=1`).
- ⚠️ **Five of the 38 claimed the pre-buy gate still fails open; it does not.** They audited an intermediate copy. `X=$(cmd 2>&1 >f); X=$(cat f)` discards the exit status; the installed `FLAGS=$(node …) || halt` does not — verified against a missing and a malformed input, both halt. ▶ **Concurrence is not corroboration when everyone inherited the same artifact.**
- ⚠️ **The self-match trap fired THREE times in one session, in three different dresses** (`pgrep -f`, `ps | grep`, even `pgrep -x bash` + `/proc/cmdline`): the querying shell's own command line contains the script name. **Judge liveness by a terminal marker in the log, never by a process name.**

🔴 **A SLUG-MAP CHAIN COLLAPSE MEANT ch10 NEEDED SIX REDIRECT ROWS AGAINST FIVE RENAME LINES.** An older entry's target was itself renamed, so the map rewrote it; vefur does ONE lookup with no transitive walk, so transcribing the render log would have left a live URL 404ing. **Diff the slug map before and after — never transcribe the render log.**

⏹ Readers see none of it until [USER]'s sync.


<a id="g1-8460"></a>*From line 8460 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-20, evening (BATCH B UNDER WAY — ch09 BOUGHT AND PREPARED on `content/chemistry-autorun-b`; the appendices are IN SCOPE; the autorun DRIVER's first live run found two defects in the driver itself)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **ch10, with `AUTORUN_RULED_TERMS="hydrogen bonding"`.** Then ch11 … ch21, then the appendices. Commands, subsets and measured prices → [`docs/handoffs/2026-09-20-chemistry-autorun-handoff.md`](../handoffs/2026-09-20-chemistry-autorun-handoff.md). PR after ch12; [USER] merges. **The loop still ends at PREPARED — no session syncs.**

⚖️ **[USER] 2026-09-20, two rulings on the pre-flight:** ① **the appendices ARE in scope** (13 modules, ~1,627 ISK — they were never named in the original authorisation, so they were asked rather than assumed); ② **`hydrogen bonding` needs NO glossary action** — §C73's unprompted control shows the existing MT already renders it `vetnistengi` with correct inflection, 47 hits, 0 English residue.

🔴 **THE FREE PRE-FLIGHT PAID FOR ITSELF BEFORE A KRÓNA MOVED, AND ITS VALUE WAS TURNING 13 POSSIBLE MID-RUN STALLS INTO ONE CONVERSATION.** Re-extract ch09–ch21 (`13b38eaa3`, 0 ISK) → pre-buy scan ×13 → real dry-run prices ×13 → subset-resolution check ×13. Results: **1 key-term flag in 13 chapters** (ch10's, now ruled) · **0 unruled short math labels** · **13/13 subsets resolve completely** to glossary rows · the two owning documents agree exactly on the subsets · **27,381 ISK** at list for all 14 units. `02-for-mt` moved in exactly ONE file corpus-wide — ch10/m68764, which is **§C149 ②**, so the re-extraction is what makes that fix reachable.

🔴 **THE PAID-MT HOOK DOES NOT GATE THE DRIVER — MEASURED, AND THE HANDOFF SAID THE OPPOSITE.** `.claude/settings.json` matches `*api-translate*` against the **tool-call payload**; `bash scripts/chemistry-autorun-chapter.sh …` contains no such substring, and `api-translate` runs as a child process, which a PreToolUse hook does not see. So nothing had to be cleared and nothing stalled — **but the spend guard is inert against the only command anyone uses.** Corrected in the handoff, which owns it. ▶ **A guard's existence is not its coverage.**

🔴 **THE DRIVER HAD NEVER RUN BEFORE TODAY** (written 14:03; batch A finished 12:16), and its first execution found **two defects in itself**, both of the same shape — a step that never ran, reporting a reassuring null:
- **D1, hit live:** step 2's pre-buy reader threw `MODULE_NOT_FOUND` (`require()` on a bare relative path resolves as a module name). `set -uo pipefail` **without** `-e` meant it printed a stack trace and walked into the PAID buy with its safety scan having produced nothing. Cost 0 only because that scan had already been run by hand for all 14 units.
- **D2, not yet hit:** `printf 'ch%02d' appendices` prints **`ch00`** while erroring to stderr, so every VERIFICATION step would have checked the preface and reported green on the appendices. [USER] added the appendices to scope hours earlier; this was one run from firing.
- Both fixed; the documented pre-buy STOP now actually halts (it only *printed* before), with `AUTORUN_RULED_TERMS` for terms [USER] has ruled.

✅ **ch09 PREPARED — ~1,909 ISK all in** (text 1,709 + one m68754 retry 176 + figures ~24). Inject 7/7 COMPLETE, manifest `green: true` / 0 unexplained / 130 perfect; 12 → 12 pages with **5 renames → 5 redirect rows**; **0 raw `[[` in HTML with a live positive control**; roundtrip 20 = 20, **0 deltas outside the known `meaning#` renames**, 0 ATTR/TEXT diffs. Figures 49 enumerated = 16 translated + 3 textless + 30 unresolved, `VERDICT ok`.
- 🔴 **A NEW DEFECT CLASS, caught by three gates in series and costing one 176 ISK retry:** OpenStax figure `alt` spells formulas out for screen readers (*"superscript 238 U F subscript 6"*), and the MT promoted the word *superscript* into a real `[[sup:238]]` marker ×4. **An `alt` is an ATTRIBUTE and cannot carry `<sup>`**, so inject REFUSED the module and the driver STOPPED — no raw `[[` reached a page. A census found those 4 are the **only** bracket markers in any `alt` segment across 9 bought chapters, i.e. *detected and sporadic*, which is [USER]'s retry condition; one retry cleared it (`sup +4 → 0`).
- **Premise pins bumped against their stories, 0 new reds** (floor 26 failed / 10 files): sidecars 208 → 209, run records 67 → 75; mustache 3,200 → 2,988, carriers 75 → 69; and ids/markers/examined **all +49** — which equals ch09's figure count exactly, the March MT having carried 0 `alt` segments. Four censuses, one delta.
- ⏹ Readers see none of it until [USER]'s sync; the 5 ch09 redirect rows must reach vefur **before** it.


<a id="g1-8480"></a>*From line 8480 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-20 (THE CHEMISTRY AUTORUN IS UNDER WAY — 4 of 17 chapters bought and prepared, ~5,400 ISK, PR #497 open)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **ch09 … ch21, UNATTENDED, in a new session.** ⚖️ **[USER] 2026-09-20: *"I approve an unattended run to finish the machine translation for efnafraedi-2e in a new session."*** Everything that session needs is [`docs/handoffs/2026-09-20-chemistry-autorun-handoff.md`](../handoffs/2026-09-20-chemistry-autorun-handoff.md) — the authorisation and its scope, the exact command and curated subset per chapter, what is known-and-not-a-stop, and the stop conditions. The driver is `scripts/chemistry-autorun-chapter.sh`. 🔴 **[USER] must first clear `.claude/hooks/guard-paid-mt.mjs` for this book, or the run stalls at ch09** (nothing is lost if it does).

⚖️ **[USER] 2026-09-20: budget approved for the remaining 17 chemistry chapters** (~25,000–34,000 ISK text + ~25–40 ISK figures each), to run autonomously, stopping only on a **fundamental problem — one that would force a re-purchase later**.
- **Owners:** the pre-buy review [`docs/handoffs/2026-09-19-chemistry-pre-buy-review.md`](../handoffs/2026-09-19-chemistry-pre-buy-review.md) (Section 3 = the curated per-chapter subsets; the stop conditions) and the running log [`docs/handoffs/2026-09-19-chemistry-autorun-log.md`](../handoffs/2026-09-19-chemistry-autorun-log.md) (small problems, one section per chapter). Status stays here.
- ✅ **Done: ch00 (~108), ch01 (~1,493), ch02 (~1,807), ch08 (~1,996).** All four: manifest `green: true` with 0 unexplained, 0 raw `[[` in HTML, roundtrip deltas confined to `meaning#` renames. **10 page renames → redirect rows** in [`docs/handoffs/2026-09-20-vefur-chemistry-autorun-redirects.md`](../handoffs/2026-09-20-vefur-chemistry-autorun-redirects.md), which must land in vefur BEFORE the next chemistry sync.
- 🔴 **§C167's pre-buy scan is now load-bearing and it paid immediately:** ch08's three rulings were made before a króna moved, and the per-chapter subsets are **curated for SENSE** — measured, ch01's 27 `ether` hits are all *together*/*whether*, ch02's `hole` is all *whole*, ch10's `cell` is 118× *unit cell* where `ker` would be wrong.
- ⚠️ **Recurring states, now handled without stopping:** a figure MT timeout (nothing persisted → one retry) · a module returning English prose (one paid per-module retry; ch08 m68745 went 5/5) · **⑰'s four named modules refusing inject (`--no-annotate-en`); ch19 will hit m68844.**
- 📋 **Logged, for editors:** ch08 `m68744:para:fs-idp92007424` (the π-bond definition) returns English on two paid attempts. A census of **all 8,080 bought segments** found 13 identical prose-shaped segments, **12 of them chemical-formula answers that are correctly identical** — so one paragraph, not a class, and no re-purchase.
- ⏹ Readers see none of it until [USER]'s sync.


<a id="g1-8492"></a>*From line 8492 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-19, night (CHEMISTRY ch07 PREPARED on `content/chemistry-ch07-m68740`, UNPUSHED · ~3,390 ISK all in · NEXT = the PR, then the PRE-BUY TERM SCAN)** (supersedes every block below)

### ⏭ SINGLE NEXT ACTION — **Push `content/chemistry-ch07-m68740`, read CI by name against `main`, [USER] merges.** No deploy is needed (no `server/` change) and **no vefur redirect row** (0 renames). Then the next [CODE] item: **the pre-buy term scan**, before ch08 is bought.

- **ch07 is PREPARED.** Inject 7/7 COMPLETE, manifest `green: true`, 0 unexplained; render 12 pages, **same page set**; `generate-index --track mt-preview` re-run. Source-roundtrip: 40 deltas, all `meaning#` id renames, missing = added per module, 0 attr/text diffs. `render-oracle` has no manifest for ch07 (ch01, ch03 only). 0 raw `[[` in the pages, with a positive control.
- **Spent ~3,390 ISK:** text 8/8 (~2,203) + electronegativity re-buy of m68738/m68742 (~838) + m68740 re-buy with the resonance/Lewis terms (~321) + 18 figures (~27). 55 textless figures recomposed, 16 translated figures kept.
- ⚖️ **[USER] 2026-09-19 — a 2–3,000 ISK re-MT for a few term replacements is not sustainable.** So the m68739/m68742 re-buy was cancelled and its terminology is ledger **M9**; and the next [CODE] item is **term discovery BEFORE the buy** — a free scan of the chapter's English proposing its `--glossary-only` subset, **including frequent terms with no glossary row** (§C164's blind spot) — so each chapter is bought once. After that, the English-keyed term-fix assistant in the editor.
- **§C164 closed the loop:** the house-style tie fix (#493, `181bef32d`) was deployed and the export landed **exactly** the predicted diff — +1 row (`resonance → vok`, `reason: house-style`), `ties` 337 → 336, nothing else. Effect on m68740: *resonance* 0/20 → 20/20, *Lewis structure* 7/54 → 54/54, controls held (enthalpy 28/28).
- **Titles:** the re-MT retitled 7.3 and 7.4; [USER] restored both to the March wording by a recorded HAND REPAIR in `02-mt-output` (`42536323b`), so **0 URLs change**. ⚠️ A future `--force` of m68736/m68739/m68740 reverts them.
- **Open for [USER]:** §C163's one remaining call — whether to retire the Cowork `Ques11ans` copy readers still see (its extra O₃ row). The two refusals themselves are confirmed.
- **Logged:** §C163 · §C164 (+ its [CODE] follow-up) · §C165 · §C166 · ledger M7 (re-measured), M8 (figure labels), M9 (ch07 terminology).
- ⏹ Readers see none of this until [USER]'s next chemistry sync; ch05/ch06's redirect rows still come first.


<a id="g1-8505"></a>*From line 8505 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-19, late (§C159 BUILT, RUN AND RE-RENDERED on `feat/c159-textless-recompose` · 0 ISK · NEXT = the PR, then the next chapter)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **#491 MERGED (`f9c3ae4b2`); §C162 ruled "keep print size for now". Deploy is [USER]'s. Then the next chemistry chapter** (ch07), per item 5 of the brief in the block below: `--glossary-only` + that chapter's own subset, `chapter-term-check`, (a)+(b) to [USER], then figures, which now include textless recomposition automatically.

- **§C159 done, 0 ISK:** 31 textless figures in chemistry ch03/04/06 were recomposed from source and published over their Cowork copies. mt-preview ch03/04/06 and faithful ch03 were re-rendered. The details, the raster exclusion that the first live run forced (ibuprofenmass), and the by-eye check are in §C159.
- **New, logged, not started:** §C161 (comment-annotation icons on 3 figures; [CODE]) · §C162 (pipeline figures display at ~0.48× the English JPG's width; **needs a [USER] display decision**) · §C158 ③ (`test_figrings.py` can no longer print `ALL PASS`: its corpus sweep hangs on Econfig, so the driver prerequisite is now "no FAIL through section 7's control line, plus section 8").
- ⏹ **Readers see none of this until [USER]'s next chemistry sync.** The vefur redirect rows for ch05/ch06 (`docs/handoffs/2026-09-19-vefur-chemistry-ch0{5,6}-redirect.md`) should land BEFORE that sync.


<a id="g1-8513"></a>*From line 8513 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-19, evening (PRs #488, #489, #490 MERGED AND DEPLOYED · chemistry ch04/ch05/ch06 PREPARED · NEXT = §C159)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **§C159: a `copied-textless` figure gets a FRESH COMPOSITION THROUGH THE PIPELINE ([USER] ruling 2026-09-19), replacing the Cowork-era `_IS.svg` readers get today.** Cost 0 ISK: a textless figure has nothing to buy.

📋 **Brief for a new session:**
1. 🔴 **Verify the premise FIRST, by reading the code, before writing any.** §C159 and the loop plan say *"`processFigureLive` publishes only `translated` figures"*, but `tools/figure-run.js` has `PUBLISH_BOUND = new Set(['translated', 'copied-photo', 'copied-textless'])` and a `DRIFTABLE` set that also names `copied-textless`. **Find out what each gates.** If textless figures are already recomposed or published somewhere, §C159 is smaller than it reads (CLAUDE.md § One source of truth: *"the plan says X is missing" is a hypothesis to execute*).
2. **The measured population:** 17 ch06 figures on its pages are served Cowork `_IS.svg` artwork through `image-mapping.json` (e.g. `CNX_Chem_06_03_subshells`, `CNX_Chem_06_05_Ionradii`, the `*_img` orbital diagrams), all classed `copied-textless`, and all already on the committed pages before 2026-09-19. ch05 had 0. **Re-census ch03–ch06** (the bought chapters) before building; do not carry the 17 forward as the population.
3. **Why it matters:** Econfig's Cowork version had a visible dark smudge behind "H" (§C158 ②), so Cowork artwork is not safe by default.
4. **Done =** each textless figure's published `_IS.svg` is composed from its source artwork by the pipeline and the chapter is re-rendered. Checked **by eye in Chromium against the source JPG and the previous `_IS.svg`** (the 3-panel method used for Econfig, `server/`'s bundled Playwright Chromium; the Playwright MCP server has no Chrome on this box). Paired with a by-value census.
5. **Then the next chapter.** Chemistry's arm is `--glossary-only` + that chapter's own subset → `docs/decisions/2026-09-19-glossary-subset-standard-per-chapter.md`; run `node tools/chapter-term-check.js --book <slug> --chapter <N>` after the text buy and bring (a)+(b) to [USER] before figures and inject.

✅ **DEPLOYED by [USER] 2026-09-19:** PR #488 (`df92a5f7b`: batched re-render, ch05, `--glossary-only`, `rxn → hvarf`), PR #489 (`4235b3990`: `chapter-term-check`, ch06), PR #490 (`23bad90b8`: §C160, the 6 equations restored to chemistry ch04's "Svar:" boxes). Each was merged by merge commit pinned to its tested SHA, with CI compared by name against `main`: #489 and #490 both 35 = 35, 0 new. ⏹ **Readers see none of it until [USER]'s next chemistry sync** (the loop stops at PREPARED); vefur's redirect rows for ch05 (1) and ch06 (1) are in `docs/handoffs/2026-09-19-vefur-chemistry-ch0{5,6}-redirect.md` and should land BEFORE that sync.

📋 **Open items from today, each with its owner:** §C157 glossary synonym review list (editor terminology assistant) · §C158 Econfig ring-census timeout plus a lost thin outline · §C159 (above) · §C160 ✅ fixed, and its "(complete ionic)/(net ionic)" English math-label remark is still open there · ledger M6 (2 `undirhvel` segments, editor).


<a id="g1-8528"></a>*From line 8528 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-19 (THE BATCHED RE-RENDER IS DONE · CHEMISTRY ch05 BOUGHT AS ONE TEXT+FIGURE UNIT AND PREPARED · all on local branch `content/batched-re-render-2026-09-19`, UNPUSHED)** (superseded by the block above)

⚖️ **[USER] ANSWERED ALL FOUR, 2026-09-19:** ① push → PR → merge → deploy. ② **The enthalpy subset is chemistry's STANDARD arm, and each chapter gets its own subset-candidate check (chapters are thematic)** → [`docs/decisions/2026-09-19-glossary-subset-standard-per-chapter.md`](../decisions/2026-09-19-glossary-subset-standard-per-chapter.md), which supersedes the ch05-only record; loop Step 2 amended. ③ **`rxn → hvarf`**, shipped as `a86e31530` (allowlist entry + test, mutation 2 red; ch05 re-injected, `rxn` 0 / `hvarf` 15), plus **a per-chapter short-label check**. ④ The glossary-off probe is kept at `test-results/c-ch05-glossary-arm-probe-2026-09-19/`.
✅ **DEPLOYED by [USER] 2026-09-19** (PR #488 merged as `df92a5f7b`; CI by name 35 vs `main`'s 36, 0 only-PR).
✅ **THE PER-CHAPTER CHECK IS BUILT on `feat/chapter-term-check`: `node tools/chapter-term-check.js --book <slug> --chapter <N>`**, free, read-only (the loop's Step 2 says how to read it). Both controls are pinned in `tools/__tests__/chapter-term-check.test.js`: (a) flags `enthalpy` on the kept glossary-off probe (18/80, with `varma-` (*thermal*) the top "also present" at ×38) and not on the committed ch05 MT (80/80); (b) flags `rxn` against the pre-`a86e31530` allowlist and not today. Plus a corpus-agreement test that (b) equals `resolveLabel`'s own `english-short-default` on four chapters. 10 of 10 mutants caught (golden copy + `cmp` each round). The 2026-09-04 ruling's named symbols are now data (`RULED_ENGLISH_SHORT_LABELS`), so ch10/ch16/ch17's `vap fus sys surr rev cell` report as ruled, not as questions.
- **Calibrated on ch03/ch04/ch05 before any test pinned it, and it changed four things:** word-boundary headword matching (`pound` was firing in *compound*, 81 segments), `ö → a` folding (*jöfnu*), 3-letter stems for vowel-final 4-letter targets matched only before a vowel (*orku*, *ediksýra*), and collisions filtered by ≥ 2× lift. Candidates per chapter after calibration: 14 / 29 / 24 (an English word the MT left untranslated counts as a miss; only symbol-shaped headwords such as `kg` or `pH` count as kept verbatim). **Expect most to be synonyms or wrong-sense homographs. It names questions, it does not answer them.**
✅ **CHEMISTRY ch06 — BOUGHT AND PREPARED (2026-09-19), text + 23 figures, on `feat/chapter-term-check` (unpushed, folded in per [USER]).** Text ~2,050 ISK list, plus a ~1,110 ISK estimate re-buy of m68733/m68734. Figures ~35 ISK list. The first real run of `chapter-term-check`: **subshell** was rendered four ways (undirhvolf 25/55), and **exclusion principle** as a calque (0/8 einsetulögmál). [USER] added both to ch06's subset, and the re-buy gave 53/55 and 8/8 (2 left → ledger M6). Its synonym findings → §C157.
- **The canary m68733** (a triple-nested `[[term:]]`) came back intact from the MT. The first pass was held back on `sub -1`, which was BENIGN: a subscripted full stop in the source. Inject refused it on ⑰, as the loop plan predicts, and `--no-annotate-en` cleared it: COMPLETE, 0 residue, `<term>` 38 = 38. Its fidelity allowlist entry was corrected −3 → −2 by count and by value: the m_l/m_s flatten is gone, and the 2 empty `<emphasis/>` remain. Manifest `green: true`, 0 unexplained.
- **Titles:** the re-MT retitled 4 sections. [USER] kept *Líkan Bohrs* and restored the March titles for the other 3 by a recorded HAND REPAIR in `02-mt-output`, so only 1 URL changes. Row: [`docs/handoffs/2026-09-19-vefur-chemistry-ch06-redirect.md`](../handoffs/2026-09-19-vefur-chemistry-ch06-redirect.md). ⚠️ A future `--force` of m68733/m68734/m68735 reverts the titles.
- **Figures:** 51 = 23 translated + 4 photo + 24 textless; all 23 carry `mtJoined`. **Econfig's ring census timed out** (§C158). It was checked by eye instead: no ring, but a thin outline is lost. **17 textless figures still serve Cowork artwork** (§C159, needs [USER]).
- Pins moved by the buys, bumped: `test_figrings.py`'s "no third carrier" (HeatMeas, from ch05). The step-4 checks ran by value on ch06: 0 raw `[[` in its html, 11 pages.
✅ **MERGED 2026-09-19: PR #489 (the tool + ch06) as `4235b3990`, PR #490 (§C160, the 6 restored ch04 equations) as `23bad90b8`**. Both are CI-identical to `main` by name (35 = 35), merge commits pinned to the tested SHA. **[USER] deploys next.** Readers get ch04, ch05 and ch06 at [USER]'s next chemistry sync.
▶ **NEXT after the deploy: build §C159 (ruled: a fresh composition through the pipeline for textless figures), then the next chapter.**

### ⏭ SINGLE NEXT ACTION (as first written, now answered above) — **[USER]: push the branch (a PR, since it carries a `tools/` change), merge, then `./scripts/deploy.sh`.** The push strands prod's content backup until that deploy (CLAUDE.md § Content delivery), and [USER] accepted that by choosing the dev box. **Then the next chapter**, [USER]'s pick. If it is chemistry ch07/ch10/ch16, answer the enthalpy question below first.

✅ **THE ONE BATCHED RE-RENDER — DONE on the dev box ([USER] 2026-09-19), commit `ad4375278`.** The census predicted `5 1 8 0 → 0 0 0 0` and measured exactly that. Positive control: page counts 11/12/13/13 unchanged, 0 pages added or deleted, no slug-map entry, 17 files modified, all inside the four chapters. The rest of the diff is already-merged `data-en` reaching these chapters for the first time, plus `>` escaped as `&gt;`; no `id` was lost. **§C149 ② is not in it** (extract-side), as the runbook said.

✅ **CHEMISTRY ch05 — BOUGHT AND PREPARED, text and figures as one unit, before any editor opened it.** The loop stops at PREPARED; the sync is [USER]'s.
- **Text** (`9cc6861e3`): 180,435 billed characters, about 1,800 ISK at the estimate rate. That includes a **discarded glossary-off probe of `m68727`** (51,774 characters). Every unit: 0 id-reattach mismatches (§C122's per-chapter count **= 0**, no offending id) and 0 bracket deltas.
- 🔴 **THE ENTHALPY EXCEPTION.** Glossary-off, `m68727` rendered *enthalpy* as `varmaorka`/`varmi`/`entalpía` (40 of 86 segments `varm-` only; the title became *Varmaorka*). The new `--glossary-only "enthalpy,enthalpy change"` gave 86 of 86 `vermi`, and `5-3-vermi.html` kept its URL. Flag `0be1958f4`; record [`docs/decisions/2026-09-19-enthalpy-glossary-subset-exception.md`](../decisions/2026-09-19-enthalpy-glossary-subset-exception.md); the loop plan's Step 2 is amended. ❓ **OPEN, [USER]'s: is the subset the standing arm for later chemistry chapters?** ch07/ch10/ch16 carry 37/38/27 `enthalpy`.
- **Figures** (`51b1696c7`): 24 enumerated = 16 translated + 3 photo + 5 text-less. ~33 ISK list. **The first live ㉔ run:** 16 of 16 sidecars carry `mtJoined: ok`, and 13 carry `mtAlternatives` (58 disagreements for the panel's **Nota**). `CNX_Chem_05_02_HeatMeas`: 2 soft-mask ring candidates **refused** by the counterfactual gate, none healed. `FoodLabel`: 2 undecodable labels ship in the English that decoded (the figure register's ① owns that class), with 0 drawn `(cid:N)`.
- **Inject/render** (`6878a811c`): 4 of 4 COMPLETE; the mt-preview manifest is `green: true`. `m68727` shows `para -7`, the known-deferred nested para/list class. 9 pages, and 16 `_IS.svg` on the pages = 16 bought. **One rename, `5-1-grunnatridi-orku → 5-1-grundvallaratridi-orku` (m68724), and the old slug is LIVE (207,578 B)**. `generate-index --track mt-preview` was re-run, and the vefur row is at [`docs/handoffs/2026-09-19-vefur-chemistry-ch05-redirect.md`](../handoffs/2026-09-19-vefur-chemistry-ch05-redirect.md). By value: 0 raw `[[` (the planted control fires); the §C115 `Systemqw` alt reaches the page as 462 characters of Icelandic.
- ⚠️ `render-oracle-check` could not run: the manifest covers ch01/ch03 only, a gap already logged (the `COVERS 2 OF 23 CHAPTERS` entry). `source-roundtrip-check` shows only the known `meaning#` renames, `m68727`'s para -7, and one English-round-trip `@alt` diff on the §C115 media.
- **Premise pins** (`79170e916`): `remt-checks-mt-runrecord` bumped to 203/28; it was **already red on `main`** (151 vs 152). In `figure-run-free`, the FoodLabel block silently assumed an unbought ch05, so `...PRISTINE` was added (the file's own idiom).
- **Verified:** vitest by name vs `origin/main` (worktree, both dependency trees + `pylibs`) over the touched suites: only-branch = those 5 (now green); only-main = the runrecord pin (now green). **Full suite, by name vs `origin/main`:** 36 = 36 failing (6,746 vs 6,737 tests); only-main = the runrecord pin (now green); only-branch = the byte-exact render golden `m68727`, **regenerated** because its `03-translated` input is today's re-MT. Tag skeleton 1904 = 1904, and two diffs, both explained: `data-figure-review="mt-preview"` on 4 now-bought figures, and `\text{hvarf}` → `\text{rxn}` (×3 on `5-3-vermi`). The second is the 2026-09-04 short-label ruling reaching a page last rendered 07-10: `rxn` is 3 chars and not on `LOCALIZABLE_SHORT_LABELS`, so chemistry's `math-label-map.json` entry `rxn → hvarf` is now inert **by design**. ❓ **[USER]: keep `rxn` in English, or add it to the allowlist?**
- 📋 **Step 6, logged here:** nothing needs a new §C or ledger item. Every surfaced defect already has an owner (above).


<a id="g1-8556"></a>*From line 8556 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-18 (§C140 ㉔ MERGED as `a3549cccf` + DEPLOYED · **THE 2026-09-13 BUYING STOP IS LIFTED** — figure-label buying and text/image-synced MT resume)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **Next chapter, text and figures as ONE unit** (per-chapter loop, `docs/plans/2026-09-05-per-chapter-loop.md`; paid-run traps → memory `m5-execution-handoff`) — **which chapter is [USER]'s call.** Still owed and independent: the ONE batched re-render (block below, [USER]'s box). ✅ **DEPLOYED by [USER] 2026-09-18.** Receipt from outside: prod's `/js/segment-editor.js` carries ㉔'s new panel string (`stakra merkinga` ×2) beside a pre-existing control string, and `/api/health` is `ok`. ⚠️ **That proves the PULL, not the restart** — a static file is read from disk; the server-side receipt is `mtFigure` in the authenticated figures payload. ▶ **With ㉔ on prod, [USER]'s 2026-09-18 ruling takes effect: the 2026-09-13 stop is lifted.** ✅ **PR #487 MERGED 2026-09-18 as `a3549cccf`** (merge commit, SHA-pinned to `d1fb15e9d`; all 13 evidence-cited SHAs verified reachable from `main` afterwards; branch deleted local + remote). **CI read BY NAME against `main`'s `f5dcfe9e5` Tests run**, parser proven on `main`'s own summary first (36 extracted = "36 failed" in its log): **36 = 36 failing, 0 only-PR, 0 only-main, 13 = 13 files**; 6,667 → 6,737 tests; `e2e`, `lint`, `audit`, `check-docs` all green. It touches `server/` (the figure review panel and `figureReviewService`), so prod's panel needs the deploy; ⚠️ **any push to `main` strands prod's content backup until the next `deploy.sh`** (CLAUDE.md § Content delivery — the mechanism is prod falling behind `main`, not which files moved; its only `books/` change is the E2E fixture), and the deploy is already the next step and re-bases it. ▶ **After merge + deploy, [USER]'s 2026-09-18 ruling takes effect: figure-label buying and text/image-synced MT resume.** Still owed and independent: the ONE batched re-render (block below, [USER]'s box choice).

✅ **§C140 ㉔ BUILT, 0 ISK.** Spec [`docs/superpowers/specs/2026-09-18-c140-c24-joined-label-mt-design.md`](../superpowers/specs/2026-09-18-c140-c24-joined-label-mt-design.md) · plan [`docs/superpowers/plans/2026-09-18-c140-c24-joined-label-mt.md`](../superpowers/plans/2026-09-18-c140-c24-joined-label-mt.md) · evidence [`experiments/figure-text-translation/evidence/2026-09-18-c24-joined-label-mt/`](../../experiments/figure-text-translation/evidence/2026-09-18-c24-joined-label-mt/) (`MUTATIONS.md` 9/9 red; `CI-FLOOR-COMPARISON.md` + two addenda). Every multi-label figure now also gets ONE newline-joined request; the joined wording is kept unless the split-back count, the measured formula guard (0/501 false positives on the 2026-09-15 answers) or the exact-swap detector rejects it; a thrown joined request becomes a status, never a lost purchase; each disagreement reaches the panel as a one-click **Nota** alternative. `wireChars` is now the one owner of the billed size (the dry-run and `billableFrom` count the joined request — before, ⑦'s estimate would have under-reported a ㉔ run by about half).
- **Verified:** vitest vs `main` (merge-base `f5dcfe9e5`) **by name** — 36 = 36 failing, 0 only-branch, 0 only-main, 13 = 13 files; branch 6,667 → 6,737 tests. `lint`, `format:check` exit 0. Full E2E **184 passed / 1 skipped at the branch head**, tree clean after.
- 🔴 **THE FINAL REVIEW CAUGHT A FALSE PREMISE IN THE SPEC, NOT THE CODE (C1).** The spec said the panel's "kept wording" is the sidecar's `blocks`; `applyApprovedFigureEdits` writes the EDITED text there, so after the first approval the warning compared the edit with itself and came back permanently, with a Nota that would replace a reviewed correction. Every per-task review passed because each compared code to spec. **Fix: each alternative carries its own `mt`.** ▶ **A value-keyed warning must be keyed on something no approval rewrites — trace every writer of the field it reads.** Same wave: I1 (a thrown joined request discarded paid per-label answers) and I2 (a correctly-counted, reordered joined reply was accepted) fixed.
- 📋 **Logged, not built (parked by the controller, safe direction):** the swap detector also fires on a one-sided collapse (`['y','y']` vs `['x','y']`) and then tells the editor "wrong order"; with an EMPTY per-label answer plus a sibling-equal joined line it drops that label (reported). Real rate 0/62. Tighten to a two-sided check + reword the note when next touched.
- ⚠️ **Panel alternatives exist only for figures bought AFTER merge.** The 34 bought ch03/ch04 figures have no `mtAlternatives`; their label corrections remain [USER]'s batch ㉕.


<a id="g1-8566"></a>*From line 8566 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-18 ([USER] RULING: THE 2026-09-13 BUYING STOP LIFTS WHEN ㉔ IS BUILT · ㉔ IN PROGRESS on `feat/c140-c24-joined-label-mt`)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **Build §C140 ㉔** (figure-label MT sent per label AND joined, joined wording kept, disagreements flagged — [`docs/decisions/2026-09-15-figure-label-mt-joined-and-per-label.md`](../decisions/2026-09-15-figure-label-mt-joined-and-per-label.md)): brainstorm → spec → plan → build → review → PR. Cost 0 ISK (stub client; no paid run on the branch).

⚖️ **[USER] RULED 2026-09-18: *"When 24 is built, we can start buying image labels and restart the text/image synced MT."*** So the 2026-09-13 stop (*"STOP BUYING FIGURES"*) is lifted **conditionally**, and ㉔ is the **only** remaining condition — ⑦, ④, ⑥a and ⑥b are all merged. ▶ **"Built" is read here as MERGED to `main` (and deployed where it touches `server/`), never as "on a branch"** — the paid leg runs from `main`. ▶ **"Text/image synced" is the one-unit rule unchanged:** a chapter's text and figures are bought and run together, before an editor opens it. ⚠️ **The batched re-render (block below) is still owed, independent of this, and still [USER]'s choice of box.**


<a id="g1-8572"></a>*From line 8572 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-18 (BOTH PRs MERGED — §C149 ② as `65358be08`, §C155 as `8de1fbf37` · DEPLOY RUN · THE BATCHED RE-RENDER IS THE ONLY THING OWED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **THE ONE BATCHED RE-RENDER.** 📖 **Procedure, traps and verification: [`docs/handoffs/2026-09-18-batched-re-render-runbook.md`](../handoffs/2026-09-18-batched-re-render-runbook.md)** — that file owns the HOW; this block owns only the status. Four merged render-side fixes (**§C148, §C146, §C154, §C149 ①**) have reached **no reader**. Four commands, ONE push:

```
node tools/cnxml-render.js --book efnafraedi-2e      --chapter 4
node tools/cnxml-render.js --book efnafraedi-2e      --chapter 10
node tools/cnxml-render.js --book efnafraedi-2e      --chapter 17
node tools/cnxml-render.js --book lifraen-efnafraedi --chapter 3
```

🔴 **THE DELTA IS PREDICTED AND CHECKABLE — REQUIRE IT, DO NOT HOPE FOR IT.** Measured 2026-09-18 by rendering each chapter's real `03-translated` input with current `main`, and **re-verified unchanged after §C155 merged**; the census script is committed at `test-results/c-batched-re-render-2026-09-18/`. **Re-run it before the render rather than trusting this table.**

| | figInP | rawCapInFig | paraInCell | raw `[[` | html pages |
|---|---|---|---|---|---|
| **before (live today)** | **5** | **1** | **8** | 0 | 11/12/13/13 |
| **after (required)** | **0** | **0** | **0** | 0 | **unchanged** |

▶ **The page count is the POSITIVE CONTROL** — a defect count of zero over a directory whose pages were deleted reads as a perfect pass. ✅ The `figInP` 5 independently reproduces this register's *"5 live published pages, not 1"*: two instruments, same answer.

🔴 **WHERE TO RUN IT IS A REAL CHOICE WITH OPPOSITE FAILURE MODES, AND `main` JUST MOVED.** Dev-side render → a `books/` push **strands prod's content backup** until the next deploy. Prod-side render → the cron **never fetches first**, so with `main` now at `65358be08` an unpulled prod push is **REJECTED** and the render sits uncommitted. ▶ **Cleanest given the deploy just ran: pull on prod → render on prod → `./scripts/deploy.sh`. That needs `sudo` and is [USER]'s box — ASK, do not decide.**

⚠️ **§C149 ② IS NOT IN THIS BATCH.** It is extract-side; a re-render does not re-extract and m68764 is un-injectable pending ch10's re-MT. **Do not read a clean re-render as "the ch10 credit duplication is gone."**

⏹ **The loop stops at PREPARED.** Only [USER] syncs, timed with classroom use, and a sync selects BOOKS not chapters → [`docs/decisions/2026-09-16-chapters-prepared-sync-timed-by-classroom-use.md`](../decisions/2026-09-16-chapters-prepared-sync-timed-by-classroom-use.md). Buying stays stopped.

✅ **§C149 ② MERGED 2026-09-18T08:19:54Z as `65358be08`** (PR #485, SHA-pinned to `393c7c509`, **merge commit not squash**). **Verified AFTER the merge that all four register-cited SHAs — `75503f28d`, `74cc9f298`, `cafd4ed7c`, `393c7c509` — are reachable from `main`**, which is the entire reason for refusing a squash. CI compared **BY NAME** against `43a0438c5` with the parser proven on each run's own summary first, and `main` re-confirmed unmoved at merge time: **13 files / 36 tests both sides, 0 only-PR, 0 only-main**; totals 6,636 → 6,655. Branch deleted local and remote.

✅ **DEPLOY RUN BY [USER], reported 2026-09-18 around the merge.** ⚠️ **Ordering unconfirmed; it decides ONE thing — whether prod's *Vista + Birta* path carries §C149 ②.** It does **not** gate the re-render. Settle it with `git log --oneline -1` on prod or the next deploy readout.

✅ **§C155 MERGED 2026-09-18T09:34:38Z as `8de1fbf37`** (PR #486, SHA-pinned to `06641009c`, **merge commit not squash**; all cited SHAs re-verified reachable from `main` afterwards). A figure's `<title>` is now extracted, injected and rendered — it previously reached readers **in no language at all**. CI compared **BY NAME against `main`'s `9d9dd0165`** — the exact head the branch contained, **not** the older floor, which has 19 fewer tests and would have compared two different denominators: **13 files / 36 tests both sides, 0 only-PR, 0 only-main**; totals 6,655 → 6,667 (+12, all passing). Branch deleted local and remote; a stale `fix/c149-figure-in-para-hoist` remote-tracking ref pruned.
- ✅ **THE STACKED-PR CI GAP WAS MEASURED, CLEARED, AND THEN PAID OFF — keep all three steps.** Based on another branch it had **`check-docs` alone**, `total_count = 1`: **that green was vacuous.** ⚠️ **Retargeting to `main` alone did NOT fix it** — re-measured, still 1, because retargeting emits no `synchronize` event. **Close + reopen took it to 6**, and only then was the comparison above possible. ▶ **Re-measure `total_count` for the head sha after retargeting; never infer from the base having changed.**
- ⚠️ **`gh pr edit --base` printed a GraphQL Projects-classic deprecation notice and SILENTLY DID NOT RETARGET.** `gh api -X PATCH repos/…/pulls/<n> -f base=main` did. **Re-read the field after any `gh pr edit`.** → memory `github-pr-tooling-traps`.



<a id="g1-8607"></a>*From line 8607 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-18 (ALL FOUR RENDER FIXES ARE ON `main` — §C145, §C146, §C154, §C149 ① · DEPLOY + ONE BATCHED RE-RENDER OWED, BOTH [USER]'s)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **DEPLOY. `./scripts/deploy.sh` on prod (needs `sudo`) — [USER]'s.** `main` is `7c22a4757`. Prod's *Vista + Birta* **spawns** `tools/cnxml-inject.js` and `tools/cnxml-render.js`, so until the deploy the editor's publish path keeps the unfixed pair — and it is now **four** merges behind: §C145's residue gates, §C146, §C154, §C149 ①. ▶ **Then: ONE BATCHED RE-RENDER** (its own bullet below). ▶ **After that, recommended coding work: §C149 ②** (the extract-side duplicate, which now has a measured detector — see its bullet) **or ㉔** (per-label + joined figure-label MT). Buying stays stopped; **the sync stays [USER]'s.**

✅ **§C149 ① MERGED 2026-09-18T05:55:23Z as `7c22a4757`** (PR #484, SHA-pinned to `780344761`, merge commit not squash; both branches deleted, local `main` fast-forwarded and clean). **CI compared BY NAME against `main`'s POST-MERGE head `6f3f4a9e7`** — not the stale pre-#483 floor, which had 20 fewer tests — parser proven on each run's own summary first: both **13 failed files / 36 failed tests**, **0 only-PR, 0 only-main, IDENTICAL on BOTH axes**; totals 6,619 → 6,636 (**+17**, all passing). `lint`, `e2e`, `audit`, `check-docs`, `Validate Status Files` all green.
- 🔴 **A REVIEW CAUGHT THE VERIFICATION STOPPING ONE COLUMN SHORT, AND THE JUSTIFICATION FOR STOPPING WAS THE TELL.** The first cut verified `renderExercise`'s fragment and argued the rollup "cannot be built per module". **`renderCompiledExercises` IS exported**, so `emitted → injected → RENDERED`'s third column was reachable throughout — and the fragment is output **no reader is served**. That is §C82 L149's exact shape (organic example titles: injected 102/102, RENDERED 0/102). ▶ **A reason an instrument CANNOT see something is a reason to find a better instrument, never a licence to stop.** Mutation M5 turns the added rollup leg red, so it is not vacuous.
- ✅ **§C149 ② NOW HAS A MEASURED DETECTOR, from a controlled pair on the same rollup page:** `01-source` rendered directly → **1** `Cory Zanker`; extract → inject → rendered → **2**. So the duplication is **extract-side** and the renderer is innocent of it, and **② is done when that number reads 1 on the rendered page.** This entry previously asserted the diagnosis; it is now measured.
- 🔴 **§C149'S LOGGED EXPOSURE COUNTED ONLY ITS SEVEREST SYMPTOM** — *"chemistry 1, organic 0"* was true of **captioned** figures only. Census: chemistry 1, organic **10**, physics (withheld) **37**; **5 live published pages, not 1**. ▶ **An exposure counted by its most conspicuous symptom understates the defect**; the caption duplication is what made m68764 visible and what hid the other 10.
- ✅ **The class is closed and the pattern says why:** of `renderBlockChildrenInOrder`'s four call sites, the two passing **no** `hoistTags` default to `Object.keys(dispatch)` and are self-maintaining; **the only two passing an explicit list were the two that broke.** Prefer the default when adding a container.

📋 **THE BATCHED RE-RENDER — four fixes, overlapping chapters, ONE push.** §C148, §C146, §C154 and §C149 ① are all on `main` and none has reached a reader. Chapters owed: **chemistry ch04, ch10, ch17** and **organic ch03**. Separate pushes cost a strand-and-deploy cycle each, because a `books/` push strands prod's content backup until the next deploy (CLAUDE.md § Content delivery). ⚠️ A one-module render publishes the **whole chapter's** referenced media. ⚠️ **§C149's live pages are all `mt-preview`** — checked per track: organic has **no `faithful` track at all** and chemistry's covers ch01/ch03, not ch10.

⚠️ **TWO INSTRUMENT FAILURES THIS SESSION, BOTH CAUGHT ONLY BECAUSE A SECOND INSTRUMENT DISAGREED — the argument for building two.** ① A **greedy** `/<p[^>]*>[\s\S]*<figure/` matched a figure emitted AFTER `</p>` and reported a **false RED on correctly-fixed output**; the corpus harness used the non-greedy form. ② A background Monitor built on the standalone **`jq` binary, which is NOT installed on this box** (`gh --jq` is gh's EMBEDDED engine and proves nothing about it), produced no output at all and **expired silent after 30 minutes** — stderr triggers no monitor notification, so silence was indistinguishable from "no events". ▶ **Run one iteration of a watch's exact pipeline in the foreground before arming it**, and give it a bounded poll count plus a terminal marker. → memory `jq-not-installed-gh-jq-is-embedded`.

📋 **Before chemistry's sync (unchanged):** vefur's 2 ch04 redirect rows → [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md); the copper caption on faithful 3-1 stays English (§C148 reach caveat); ledger M5's two MT errors, if [USER] wants them fixed first.

---


<a id="g1-8625"></a>*From line 8625 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-18 (§C146 + §C154 MERGED as PR #483 · §C149 ① FIXED on a local branch · DEPLOY + A BATCHED RE-RENDER OWED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **DEPLOY. `./scripts/deploy.sh` on prod (needs `sudo`) — [USER]'s.** It now carries **three** merges: §C145's residue gates, §C146 + §C154 (PR #483, merged `6f3f4a9e7`), and §C149 ① once it lands. Prod's *Vista + Birta* **spawns** `tools/cnxml-inject.js` and `tools/cnxml-render.js`, so until the deploy the editor's publish path keeps the unfixed tools. ▶ **Then: ONE BATCHED RE-RENDER** — see the bullet below; four render fixes are queued for overlapping chapters and each separate `books/` push strands prod's content backup until the next deploy. Buying stays stopped; **the sync stays [USER]'s.**

✅ **§C146 + §C154 MERGED 2026-09-18T00:20:39Z as `6f3f4a9e7`** (PR #483, SHA-pinned to `1eec42903`, merge commit not squash; branch deleted, local `main` fast-forwarded). **CI compared BY NAME against `main`'s own run** (`35285243721` on `0577af980`), parser proven on each run's summary first: both **13 failed files / 36 failed tests**, **0 only-PR, 0 only-main — IDENTICAL on BOTH axes**; totals 6,599 → 6,619 (**+20**, all passing). `lint`, `e2e`, `audit`, `check-docs`, `Validate Status Files` all green. ⚠️ `gh pr merge --delete-branch` **reported a failure that was only its local branch-switch** (an in-flight edit blocked the checkout) — **the merge had already landed**; verify with `gh pr view --json state` before retrying, or you will merge twice.

✅ **§C149 ① IS FIXED, 0 ISK — local branch `fix/c149-figure-in-para-hoist`, head `2d19d4ea3`, UNPUSHED.** Measured, frozen: [`test-results/c149-para-nested-figure-2026-09-18/VERIFICATION.md`](../../test-results/c149-para-nested-figure-2026-09-18/VERIFICATION.md). Full account → the §C149 entry in P2.
- 🔴 **THE LOGGED EXPOSURE COUNTED ONLY THE SEVEREST SYMPTOM.** The entry said *"chemistry 1, organic 0"* — true of **captioned** figures; a **bare** `<figure>` in a `<p>` is equally invalid markup. Census: chemistry 1, organic **10**, physics (withheld) **37**. **Live on published pages: 5, not 1.** ▶ **An exposure counted by its most conspicuous symptom understates the defect** — the caption duplication is what made m68764 visible, and it is what hid 10 organic instances.
- 🔴 **BOTH CALL SITES HAD THE OMISSION; MUTATION M2 (revert the EXAMPLE site alone) TURNS 9 TESTS RED.** The entry merely suggested checking that site. 16 tests, 4 mutation rounds, each killing only its own legs.
- ✅ **Corpus:** `<figure>` inside `<p>` **10 → 0**; **483 of 491 byte-identical**, the 8 changed exactly the 8 predicted by name; **text content byte-identical in all 8**; empty `<p>` **0 → 0**. **CI compared BY NAME against `main`'s POST-MERGE head `6f3f4a9e7`** (not the stale pre-merge floor): both **13 files / 36 tests**, 0 either direction on both axes, 6,619 → 6,635 (**+16**, all passing); every other check green.
- ✅ **THE ROLLUP — the page readers actually get — IS RENDERED AND ASSERTED**, via the exported `renderCompiledExercises`, not just `renderExercise`'s fragment. A controlled pair on that page (`01-source` → 1 credit, extract→inject → 2) proves §C149 ②'s duplication is **extract-side**, and gives it a detector. The faithful-overlay hazard was checked and does not apply (organic has no faithful track; chemistry's does not cover ch10), so the re-render list stands.
- ⚠️ **② IS NOT FIXED — the duplicated credit line REMAINS** (the extract half flattens the caption prose into the paragraph's segment). ① owns the raw markup and the caption element, not the duplicate. And m68764's caption stays **English** until that module is re-injected (§C148, refused today pending re-MT).

📋 **THE BATCHED RE-RENDER — four fixes, overlapping chapters, ONE push.** §C148 (merged+deployed), §C146 + §C154 (merged), §C149 ① (pending). Chapters owed: **chemistry ch04, ch10, ch17** and **organic ch03**. Doing them separately costs a strand-and-deploy cycle each, because a `books/` push strands prod's content backup until the next deploy (CLAUDE.md § Content delivery). ⚠️ A one-module render publishes the **whole chapter's** referenced media.

📋 **Before chemistry's sync (unchanged):** vefur's 2 ch04 redirect rows → [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md); the copper caption on faithful 3-1 stays English (§C148 reach caveat); ledger M5's two MT errors, if [USER] wants them fixed first.

---


<a id="g1-8644"></a>*From line 8644 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-18 (§C146 FIXED + §C154 FOUND AND FIXED — PR #483 OPEN; DEPLOY STILL OWED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **DEPLOY — still [USER]'s, still `./scripts/deploy.sh` on prod (needs `sudo`).** It now carries **two** merges' worth of value: §C145's residue gates (already on `main`) and, once this branch lands, §C146 + §C154. Prod's *Vista + Birta* **spawns** `tools/cnxml-inject.js` and `tools/cnxml-render.js`, so until the deploy the editor's publish path keeps the ungated, unfixed pair. ▶ **Also owed, and [USER]'s call: review + merge of [PR #483](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/483).** It touches **no `books/` content** (code + tests + docs only), so it does not strand prod's content backup. ▶ **After that, recommended: ㉔** (per-label + joined figure-label MT) **or a re-render of the 3 chapters §C146 affects.** Buying stays stopped; **the sync stays [USER]'s.**

✅ **§C146 IS FIXED AND §C154 IS A NEW DEFECT FOUND WHILE FIXING IT, 0 ISK.** [PR #483](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/483) — `fix/c146-c154-table-cell-blocks` off `main` `0577af980`, head `1c31bbe0d`, 3 commits (2 code, 1 docs). `npm run lint` and `npm run format:check` both clean locally. Measured, frozen: [`test-results/c146-c154-table-cell-blocks-2026-09-17/VERIFICATION.md`](../../test-results/c146-c154-table-cell-blocks-2026-09-17/VERIFICATION.md) — read it for every number. Full account → the §C146 and §C154 entries in P2.
- 🔴 **§C146'S LOGGED EXPOSURE WAS HALF THE REAL ONE, AND THE ENTRY CARRIED ITS OWN CAVEAT SAYING SO** (*"not yet censused beyond chemistry mt-preview"*). Parser census of `01-source`: **50 paras in 5 modules — 25 live, 25 LATENT**, against a logged 24 in 2. ▶ **A defect censused only over what is currently PUBLISHED understates itself by whatever is unpublished** — exactly 2× here, and one unpublished module (`m00327`, 24) exceeds the entire logged figure.
- 🔴 **§C154 WAS FOUND BY A PREDICTION MISSING A MEASUREMENT BY ONE: predicted 50, measured 49.** The missing module's para sits inside a `<tfoot>` — and `renderTable` had **no `tfoot` branch at all**, so every footer row was dropped silently. The corpus's single instance is a **footnote whose superscript marker is referenced from its own table title**, i.e. a dangling reference, and its segment was translated, so **MT was bought for text no reader could see** (§C89/§C148's shape, third mechanism). **Accepting "49 ≈ 50" would have shipped §C146 and left this in place.**
- ✅ **Corpus verification, EN round-trip over all 491 modules of both kept books:** raw `<para` **49 → 0**; **486 of 491 byte-identical**, the **5 changed being exactly the 5 predicted, by name**; the `<tfoot>` fix isolated to **1** module; `m00016`'s footnote string **0 before → 1 after**. The loud seam kept its positive control (still fires once corpus-wide, on the known `<quote>` in `m00155`).
- ✅ **20 new tests, mutation-verified against the broken code, 4 rounds** — M1 (revert §C146) kills 12, M2 (delete the `tfoot` branch) kills exactly 3, M3 (restore the half-blind seam) kills exactly 2, M4 (drop `media` from the ignore set) kills exactly 1. Each mutant kills only its own legs. Golden copy before the first mutation, `cmp` after every round, clean `git status` at the end.
- 🔴 **A REVIEW CAUGHT THE NEW LOUD SEAM BEING BLIND TO THE ONLY CASE IT EXISTED FOR, *AFTER* IT HAD BEEN DOCUMENTED AS WORKING IN THREE PLACES.** The scan sat inside the para branch and read only the tail, so organic `m00046`'s para-less `<figure>` cell was never examined and the corpus reported a **clean zero that the detector had manufactured**. Fixed, then re-measured against a **stated prediction**: fires on exactly **2** modules, predicted **2**. ▶ **A null from a detector is worth nothing until you have shown the detector reaches the case** — and the same session that wrote that rule down committed its violation.
- ⚠️ **SUITE: COMPARE FAILING *FILES*, NOT FAILING TESTS.** Failing **file** sets are IDENTICAL to `main`'s, both directions, in all three runs (13 = 13). Failing **tests** moved 31 → 36 with skipped swinging 135 → 124 → **1**, purely because an aborting test file reports its remainder as *skipped* rather than *failed*; all 5 "new" failures live in files already red on `main`. **+17 tests, exactly this change's file.**
- ⚠️ **A `git worktree` is an INCAPABLE INSTRUMENT until BOTH dependency trees are linked.** The first `main` floor read **137 failed files / 61 failed tests** — 105 of them `Cannot find module 'better-sqlite3'`. A worktree gets tracked files, not gitignored `node_modules`, and CLAUDE.md's own rule says that package lives **only** in `server/node_modules`. Comparing that 61 to the branch's 31 would have produced a confident, fabricated "fixes 30 tests".
- ⚠️ **`cnxml-render-golden.test.js`'s `m68710` red is PRE-EXISTING and is a TRANSLATION-VINTAGE difference, not a structural one** — deliberately NOT regenerated, because doing so would silently adopt every other drift since. **Whoever regenerates it must expect the `<para>` → `<p>` delta on top.**
- ⏭ **Owed, not done:** a re-render of the 3 published chapters §C146 touches (chemistry ch04 + ch17, organic ch03). Deferred deliberately — a `books/` push strands prod's content backup until the deploy.

📋 **Before chemistry's sync (unchanged):** vefur's 2 ch04 redirect rows → [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md); the copper caption on faithful 3-1 stays English (§C148 reach caveat); ledger M5's two MT errors, if [USER] wants them fixed first.

---


<a id="g1-8663"></a>*From line 8663 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C145 ① + ② MERGED — PR #482 as `54d6efabf`; DEPLOY OWED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **DEPLOY.** `./scripts/deploy.sh` on prod (needs a human for `sudo`). **Why it matters even though this PR touches no `books/` content:** prod's *Vista + Birta* **spawns** `tools/cnxml-inject.js` and `tools/cnxml-render.js`, so until the deploy the editor's own publish path keeps the UNGATED pair — the very path §C145 exists to protect. ▶ **After the deploy, recommended: ㉔** (per-label + joined figure-label MT) **or §C146** (raw `<para>` in table cells, reader-visible). Buying stays stopped; **the sync stays [USER]'s.**

✅ **MERGED 2026-09-17T23:04:46Z as `54d6efabf`** (a MERGE commit, not a squash — this register cites the branch's individual SHAs and a squash would break every one; the merge was SHA-pinned to `c3bfe707a` so nothing newer could slip in). Branch deleted; local `main` fast-forwarded and clean. The held docs branch `docs/c148-deployed-next` went in with it.
- **CI on the merged head `c3bfe707a`, compared BY NAME against `main`'s own run** (`35253974066` on `d7f6af41f`), parser proven on `main`'s known floor of 36 first: `main` **36 failed / 6,493 passed / 18 skipped (6,547)** · PR **36 failed / 6,545 passed / 18 skipped (6,599)**. **0 only-PR, 0 only-main — IDENTICAL**; +52 tests all pass. `lint`, `check-docs`, `audit`, `Validate Status Files` and **`e2e`** all passed.
- ⚠️ **Two log traps fired and both are SILENT:** `gh run view --log` returned **0 bytes** for `main`'s run while returning 2.1 MB for the PR's — a naive script would have read `main` as green and blamed the PR for all 36. The REST job-log fallback prefixes every line with an ISO timestamp and ANSI codes, which zeroes a naive `×`-matcher the same way. **Prove the parser on a number you already know before trusting either.**
- ⚠️ **Prod is now behind `main`.** No `books/` content moved, so nothing conflicts — but per CLAUDE.md § Content delivery a dev push strands the content backup whenever the cron has unpushed content at that moment, so deploy rather than leaving it.

📋 **Before chemistry's sync (unchanged):** vefur's 2 ch04 redirect rows → [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md); the copper caption on faithful 3-1 stays English (§C148 reach caveat); ledger M5's two MT errors, if [USER] wants them fixed first.

---


<a id="g1-8676"></a>*From line 8676 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C145 ① + ② — PR #482 OPEN, CI COMPARED; MERGE + DEPLOY OWED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER]'s review and merge of [PR #482](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/482) (`fix/c145-marker-residue-gates`, head `71fadc7e6`, 7 commits — 2 code, 3 docs, plus the 2 it carries from the held `docs/c148-deployed-next`), then deploy.**

✅ **PUSHED 2026-09-17 and PR #482 opened.** `main` was `d7f6af41f` at branch time, 0 behind, so it merges clean.
- **CI compared BY NAME against `main`'s own run** (`35253974066` on `d7f6af41f`), with the parser proven on `main`'s known floor of 36 first: `main` **36 failed / 6,493 passed / 18 skipped (6,547)** · PR **36 failed / 6,545 passed / 18 skipped (6,599)**. **0 only-PR, 0 only-main — the failing sets are IDENTICAL**, and +52 tests all pass. Local measurement agreed exactly.
- Every other check passed: `lint`, `check-docs`, `audit`, `Validate Status Files`, **`e2e`**.
- ⚠️ `gh run view --log` returned **0 bytes** for `main`'s run (the known trap); the REST job-log route worked, and the parser must strip an ISO timestamp and ANSI codes or it silently reports zero failures.

**Original next-action text, kept because it states what the merge and deploy must respect:** ~~Push it, open a PR, merge, then deploy.~~ It touches **no `books/` content**, so it does not strand prod's content backup — but the deploy still matters, because prod's own *Vista + Birta* spawns these two CLIs and would otherwise keep the ungated pair. ▶ **After that, recommended: ㉔** (the per-label + joined figure-label MT), or **§C146** (raw `<para>` in table cells, reader-visible). Buying stays stopped; **the sync stays [USER]'s.**

✅ **§C145 ① AND ② ARE BUILT, REVIEWED AND VERIFIED, 0 ISK.** Measured, frozen: [`test-results/c145-marker-residue-gates-2026-09-17/VERIFICATION.md`](../../test-results/c145-marker-residue-gates-2026-09-17/VERIFICATION.md) — read it for every number. Full account → the §C145 entry in P2.
- 🔴 **THE GATE IS NOT INERT, AND THIS ENTRY'S OWN PREMISE SAID IT WOULD BE.** §C145 ① read *"widening would not newly fire on today's corpus"* — true of the **committed** tree (repaired by `1b82049e`), **false of a fresh run**. The real CLI, old vs new, over all 491 modules of both kept books changes **exactly 4 verdicts, all chemistry, all one-directional**: `m68700` **WRITTEN → FAILED** (the old code wrote ⑰'s corruption and exited 0 — `5dbc9a6b` reproduced on demand) and `m68733`/`m68747`/`m68844` **SKIPPED → FAILED**. ▶ **The premise was falsified by running the tool, not by reading the tree.**
- 🔴 **A REVIEW CAUGHT A BLOCKER BEFORE IT SHIPPED: the gate's ORDERING would have cost a chapter its published pages.** Measured counterfactually on microbiology ch05 — pre-flight disabled: 12 pages swept, refused at write time, **11 left, a published page GONE**; enabled: refused before touching anything, 12 intact, 0 tree changes. 42 agents, 37 findings, **25 confirmed and 12 refuted on re-measurement**.
- ✅ **Suite: failing set IDENTICAL to the pre-change floor by name, both directions (36 = 36, 0 only-branch, 0 only-floor), 6,547 → 6,599 tests (+52).** The first cut was **+3** — all three organic corpus sweeps, one cause — and a count alone would have read as "roughly the same".
- 🆕 **Logged, not built:** **§C152** (a published microbiology page carries a literal `[[b:]]`, 101 days older than the gate; a ch05 re-render now refuses) · **§C153** (a gate refusal is invisible in the editor UI — only the CLI operator sees the reason).
- ⚠️ **③ and §C145's "process, not code" bullet:** the process half is **done** (loop plan Step 4 amended). **③ — the render's `terms: n/n data-en` denominator — is NOT built.**

📋 **Before chemistry's sync (unchanged):** vefur's 2 ch04 redirect rows → [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md); the copper caption on faithful 3-1 stays English (§C148 reach caveat); ledger M5's two MT errors, if [USER] wants them fixed first.

---


<a id="g1-8698"></a>*From line 8698 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C148 MERGED + DEPLOYED — PR #481 as `d7f6af41f`, verified on prod)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **Recommended: §C145 ① + ② — the opener-only residue gates at inject and render.** Cost 0 ISK. ① measured 0 corpus hits, so it cannot newly refuse today. These gates close the gap that let ⑰'s corruption reach a prepared page; today every chemistry ch03 inject still depends on remembering ⑰'s `--no-annotate-en`. ▶ **Alternative:** ㉔. Buying stays stopped; **the sync stays [USER]'s.**

✅ **DEPLOYED ([USER], 2026-09-17), verified read-only on prod:**
- reflog pull `d7f6af41` at 17:44:24Z (fast-forward); HEAD is that commit;
- service restart at 17:44:31Z, boot unchanged, so new code is running;
- tree: 0 changed, 0 unmerged; `/api/health` `ok` with every check true;
- prod's `tools/cnxml-inject.js` carries `applyFigureCaptionDom`, so the server's own publish path has the fix;
- prod's mt-preview pages carry the Icelandic hematite, brew-tank, vinegar, iodine and copper captions ×1 each, and English hematite ×0 (control: English copper ×1 on faithful 3-1, as expected); m68700 opener `[[` 0.

📋 **Before chemistry's sync (unchanged):**
- vefur's 2 ch04 redirect rows → [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md);
- the copper caption on faithful 3-1 stays English (§C148 reach caveat);
- ledger M5's two MT errors, if [USER] wants them fixed first.

✅ **PR #481 merged 2026-09-17T17:38:34Z as `d7f6af41f`** (merge commit; head `c7ff6ead0`, which includes the held docs branch's 2 commits).
- **CI on the head:** Lint, Documentation Check, Security Audit, Validate and e2e all passed.
- **CI `test` failed, on exactly `main`'s 36 names:** compared with `main`'s run on `ded4c3fb2` by name, with 0 only-PR, 0 only-main, and a planted control detected. The new `caption-writeback-corpus.test.js` passed in CI (2 tests, 6,547 total).
- Everything else about §C148 is unchanged → the block below.

---


<a id="g1-8721"></a>*From line 8721 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C148 FIXED + ch03/ch04 CAPTIONS DELIVERED ON A LOCAL BRANCH — since MERGED as #481)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER]'s review of `fix/c148-example-figure-captions` — local and UNPUSHED; it carries the held docs branch `docs/c140-c35-deployed-next` (2 commits). Push it and open a PR, merge, then deploy PROMPTLY:** it changes `books/`, so a push to `main` strands prod's content backup until the next deploy (CLAUDE.md § Content delivery), and the deploy also puts the fix on prod's own *Vista + Birta* inject path. **ON PROD, immediately before `./scripts/deploy.sh`:** `git status --porcelain -- books/efnafraedi-2e/05-publication/ books/efnafraedi-2e/03-translated/` and `git log --oneline origin/main..HEAD -- books/efnafraedi-2e/05-publication/ books/efnafraedi-2e/03-translated/` must both print nothing (the `ours` driver covers only `translation-errors.json`). ▶ **After that, recommended: §C145 ① + ② — the opener-only residue gates at inject and render (0 ISK; ① measured 0 corpus hits, so it cannot newly refuse today).** They close the gap that let ⑰'s corruption reach a prepared page, and today every chemistry ch03 inject still depends on remembering ⑰'s flag. Alternative: ㉔. Buying stays stopped; **the sync stays [USER]'s.**

✅ **§C148 is FIXED and delivered for the prepared chapters, 0 ISK** → §C148's ✅ bullet and [`test-results/c148-example-captions-2026-09-17/VERIFICATION.md`](../../test-results/c148-example-captions-2026-09-17/VERIFICATION.md). Predictions 9/9 met. An 18-agent adversarial review found nothing wrong in the code; its 6 actionable findings were all confirmed 2/2, and each is fixed on the branch or logged here. The suite is 36 = 36 failing names against `main`'s floor.
- **Readers, after a chemistry sync:** Icelandic captions on 3-2 (hematite, brew tank), 3-3 (vinegar) and 4-3 (iodine). 🔴 **The copper caption on 3-1 stays English.** Readers get 3-1 through the FAITHFUL overlay, whose segments were moved aside on purpose (§C112). It changes only when the faithful track is regenerated.
- **Still English in the committed chemistry tree: 27 captions.** 25 are in modules the injector refuses today; they arrive with each chapter's re-MT. 2 are injectable now (m68726 ch05, m68816 ch16) but belong to chapters the loop has not prepared.

📋 **Logged, not built:** 🆕 **§C149** (an eoc exercise figure nested in a para reaches its rollup page as raw CNXML, with its caption prose also leaked into the paragraph; m68764 live) · 🆕 **§C150** (m68818's table caption reaches readers in no language) · 🆕 **§C151** (a `<note>` whose `id` is not its first attribute skips `buildNoteDom`; latent, organic m00001) · ㉔ · ㊲ · ㊳ · §C145 · §C146 · §C147.
📋 **Before chemistry's sync (unchanged from below):** vefur's 2 ch04 redirect rows → [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md); ledger M5's two MT errors if [USER] wants them fixed first.

---


<a id="g1-8734"></a>*From line 8734 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ㉟ MERGED + DEPLOYED — PR #480 as `ded4c3fb` · CHEMISTRY ch03/ch04 PREPARED, NOT PUBLISHED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **Recommended: §C148. Write the translated caption for figures that are direct children of an `<example>`: 31 in chemistry, 5 of them on the prepared ch03 (4) and ch04 (1). Cost 0 ISK, because those captions' MT is already bought.** Verify with a sentinel run and a note-path control, then re-inject (re-applying ⑰'s m68700 command, §C145) and re-render. ▶ **The alternative, if [USER] prefers:** ㉔, the per-label + joined figure-label MT. It is the last known item that must land before buying resumes. But buying stays stopped by [USER]'s 2026-09-13 ruling, so ㉔ unblocks nothing on its own. **The sync stays [USER]'s.**

✅ **§C140 ㉟ is MERGED as PR #480 (`ded4c3fb`) and DEPLOYED** ([USER], 2026-09-17). Verified read-only on prod:
- pull `ded4c3fb` at 14:47:17Z (fast-forward), service restart at 14:47:24Z, uptime unchanged;
- tree 0 changed / 0 unmerged / 0-0 against `origin/main`; health `ok`;
- the shipped content: 3-1 has 0 raw `[[` (control: 4 `<dfn>`), page 3-2 is `reynsluformula-og`, and m68700's CNXML is clean.

The PR's pre-deploy check ran on prod first and printed nothing. CI `test` failed the same 36 tests by name as `main`'s run on `38dec598`, with a planted control; every other check was green. ⚠️ **An earlier `deploy.sh` run at 14:43Z, before the merge, restarted the service and pulled nothing.** Prod's reflog is what showed that; the report of a deploy did not.

📋 **Chemistry ch03 and ch04 are PREPARED, not published.** Before chemistry's sync: vefur's 2 ch04 redirect rows → [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md); and, if [USER] wants them fixed first, §C148's 5 English captions on those chapters and ledger M5's two MT errors. vefur shows nothing for the figure badge.
📋 **Still logged, not built:** ㉔ · ㊲ (sidecars written on prod never reach `main`; fix before the first figure-review transition on prod) · ㊳ · §C145 · §C146 · §C147.

⚠️ **This block sits on the UNPUSHED docs branch `docs/c140-c35-deployed-next`.** It rides the next code branch (memory `feedback-batch-docs-only-pushes`); do not push it alone.
🗑️ **`docs/c119-closeout` (`888f9473f`, 2026-09-05) was DROPPED 2026-09-17, local and remote, by [USER]'s rule: fold it in if it agrees with the register, drop it if not.** A 12-agent check with 2 refuters per contradiction confirmed **4 contradictions, all false when written, not merely superseded**. Three were re-measured here as well:
- "a SQL trim lasted 102 seconds": it held from 08-30 until a deploy restart; 102 s is the gap between the two backups either side of the revert.
- "179 of 180 `ants` hits are on reactants/plants/constants/locants": other words carry a real share.
- "`data-en` has 0 consumers in vefur `src/`": vefur `12d8389` (#224) had added three consumers 34 minutes before the branch commit.
- "organic ch03's render predates §C119 and was verified clean" (confirmed by the refuters only).

**Nothing true was lost:** its correct lessons (046 re-seeds before 047, so a revert alarm cannot live in a migration; the test that skipped 046) are already in `server/lib/domains.js` and this register. The first two errors had also reached `main` in the `domains.js` comment and `organicDomainScope.test.js`'s header; both comments are corrected on this branch. Evidence: workflow `wf_aafc2dfd-725`.

---


<a id="g1-8759"></a>*From line 8759 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ㉟ RENDERED + VERIFIED ON A LOCAL BRANCH · ⑰'s HOLDING STATE RESTORED · PUSH/MERGE/DEPLOY OWED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER]'s review of `content/c140-c35-rerender-ch03-ch04` — local and UNPUSHED; it also carries the held docs branch `docs/c140-c36-deployed-rerender-next`. Push it and open a PR, merge, then deploy PROMPTLY:** it changes `books/`, and a push to `main` strands prod's content backup until the next deploy (CLAUDE.md § Content delivery). **ON PROD, immediately before `./scripts/deploy.sh`:** `git status --porcelain -- books/efnafraedi-2e/05-publication/ books/efnafraedi-2e/03-translated/ books/efnafraedi-2e/residue-report.mt-preview.json` and `git log --oneline origin/main..HEAD -- books/efnafraedi-2e/05-publication/ books/efnafraedi-2e/03-translated/` must both print nothing. If either prints something, stop: an editor's *Vista + Birta* on a chemistry ch03/ch04 module since the last backup push would collide with this branch's pages, and the `ours` driver covers only `translation-errors.json`. **The sync stays [USER]'s** and is not unblocked by this. Buying stays stopped.

✅ **§C140 ㉟ is DONE on the branch (0 ISK):** render `6ee4232a` · repair `1b82049e` · evidence `52582132` → [`evidence/2026-09-17-c35-rerender/VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-17-c35-rerender/VERIFICATION.md). **Gate 0/26 · 0/28 · 0/21.** Every prediction written before the render was met. Three things moved that the ㉟ row had not named, and each is explained there: mt-preview ch03's text now carries §C133's no-glossary re-MT; m68702's page is renamed BACK to the name live serves, so ch03 needs no redirect; faithful ch03's rollups carry September MT.

🔴 **Verification caught a literal `[[term:` on the prepared mt-preview 3-1 page.** Its cause was ⑰'s holding state being lost at `5dbc9a6b`, which was committed past a `green: false` fidelity manifest. It was restored in `1b82049e`. **The inject-side residue gate exists and could not see it:** its pattern needs a closed marker, and the corruption eats the `]]` → **§C145**.

📋 **Before chemistry's sync, vefur needs exactly 2 redirect rows (ch04 m68713, m68716; both pre-existing), and none for ch03** → handoff [`docs/handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md`](../handoffs/2026-09-17-vefur-chemistry-ch03-ch04-redirects.md), which supersedes the 09-05 handoff's chemistry row (that row is now inverse to reality and is banner-marked). It also notes that vefur shows nothing for `data-figure-review`.
📋 **Logged, not built:** **§C148 (P1: every captioned figure directly inside an `<example>` keeps its English caption; 31 in chemistry, with the MT already bought and discarded at inject; 0 ISK to fix)** · §C145 (residue gates) · §C146 (raw `<para>` in table cells, reader-visible) · §C147 (published media never pruned; 9 orphans) · ledger **M5** (two MT errors on the faithful ch03 rollups, an editor fix).

---


<a id="g1-8772"></a>*From line 8772 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ㊱ MERGED + DEPLOYED · RE-RENDER CH03/CH04 IS NEXT)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **Re-render chemistry ch03 and ch04 so `05-publication/` carries every recomposed figure → §C140 ㉟**, which owns the gate, the route and its traps. Buying stays stopped; the sync stays [USER]'s.

✅ **PR #479 (§C140 ㊱) is MERGED as `38dec598` and DEPLOYED** ([USER], 2026-09-17). Verified on prod read-only the same minute: pull `38dec598` at 11:32:38Z, service restarted 11:32:44Z (so the running server holds `COMPOSER_VERSION '4'`), 34 of 34 sidecars at `composedVersion "4"`, working tree clean with 0 unmerged files, health `ok`. The prod-side pre-deploy check (spec V6) ran concurrently with the deploy rather than before it; what it guards held — `figure_review` 0 rows, `figure_block_edit` 0 rows, `figure-text/` clean — and the clean, conflict-free tree after the pull is the direct evidence. ㊱ left `books/efnafraedi-2e/media/` unchanged, so ㉟'s gate is as ㉟ records it.

📋 **Still logged, not built:** ㊲ (prod-written sidecars never reach `main` — fix before the first figure-review transition on prod) and ㊳ (a driver test reads the corpus's restamp state).

⚠️ **This block sits on the UNPUSHED docs branch `docs/c140-c36-deployed-rerender-next`** — it rides the next code branch (memory `feedback-batch-docs-only-pushes`); do not push it alone.

---


<a id="g1-8784"></a>*From line 8784 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ㊱ COMPOSER_VERSION BUMP BUILT + RESTAMPED — PR #479 OPEN)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER]'s review of ㊱'s PR #479 (`feat/c140-c36-composer-version-bump`, which also carries the held docs branch `docs/c140-c6b-merged-deploy-owed`) — merge; then, ON PROD, immediately before `./scripts/deploy.sh`: `git status --porcelain -- books/efnafraedi-2e/figure-text/` must print nothing and `SELECT state, count(*) FROM figure_review GROUP BY state` must return no rows — if either finds something, stop (a transition would conflict with the 34 restamped sidecars; see ㊲). Then deploy.** Then §C140 ㉟, the ch03/ch04 re-render — unchanged by ㊱. Buying stays stopped.

✅ **§C140 ㊱ is BUILT, VERIFIED and RESTAMPED on its branch** ([USER]: *do the COMPOSER_VERSION bump first*) — design: [`docs/superpowers/specs/2026-09-17-c140-c36-composer-version-bump-design.md`](../superpowers/specs/2026-09-17-c140-c36-composer-version-bump-design.md) · measured, frozen: [`evidence/2026-09-17-c36-composer-bump/VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-17-c36-composer-bump/VERIFICATION.md) — read it for every number. `'4'` closes the ④/⑥a/⑥b exception; the sidecars change one line each; the recomposed media were timestamp-only and were restored, so ㉟'s gate is not reopened.

📋 **Two findings from ㊱'s map are logged, not built:** ㊲ (prod-written sidecars never reach `main`) and ㊳ (a driver test reads the corpus's restamp state).

⚠️ **The ⑥b-deployed block below and its register commits are still UNPUSHED** — they ride this PR.

---


<a id="g1-8796"></a>*From line 8796 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ⑥b DEPLOYED · NO FIGURE APPROVAL IN PROD · RE-RENDER CH03/CH04 IS NEXT)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **Re-render chemistry ch03 and ch04 so `05-publication/` carries every recomposed figure → §C140 ㉟**, which owns the gate, the route and its traps. Buying stays stopped; the sync stays [USER]'s.

✅ **PR #478 (§C140 ⑥b) is DEPLOYED** ([USER], 2026-09-17). ✅ **At that deploy [USER] confirmed prod's database holds no figure-review approval**, so the approval window ⑥b's skipped `COMPOSER_VERSION` bump left open (spec K4) closed with nothing to re-open.

📋 **The `COMPOSER_VERSION` bump covering ④ + ⑥a + ⑥b is logged as its own PR → §C140 ㊱** ([USER], 2026-09-17). Not started. ⚠️ Read ㊱'s ordering note before running ㉟ — a bump's recompose reopens ㉟'s byte gate.

⚠️ **This block sits on the UNPUSHED docs branch `docs/c140-c6b-merged-deploy-owed`** — it rides ㊱'s PR (memory `feedback-batch-docs-only-pushes`); do not push it alone.

---


<a id="g1-8808"></a>*From line 8808 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ⑥b MERGED — PR #478 as `aac07682`; DEPLOY OWED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER] runs `./scripts/deploy.sh` on prod, and at that deploy confirms prod holds no figure-review approval — if one exists, re-open it by hand.** The approval window for ⑥b's skipped `COMPOSER_VERSION` bump closes at this deploy, not at the merge (spec K4). ⑥b changes no server code, but the merge puts prod behind `main`, and prod's content backup stays stranded until the deploy (CLAUDE.md § Content delivery). Buying stays stopped.

✅ **PR #478 (§C140 ⑥b) is MERGED** — [USER]'s instruction, 2026-09-17, as a merge commit so the SHAs the frozen evidence cites stay on `main`. It also carried the held docs branch `docs/c140-rerender-todo-kerning-font-prereq`. ⚠️ **CI's `test` job was red on the merged head, and identical by name to `main`'s own red before the merge** (the same 36 failing tests; e2e, lint, audit and docs green). That red predates ⑥b and is not addressed here.

📋 **Still [USER]'s, unchanged:** the ch03/ch04 re-render before chemistry's next sync (§C140 ㉟, which now also covers ⑥b's recomposed figures) · the optional single `COMPOSER_VERSION` bump covering ④ + ⑥a + ⑥b, offered in the PR.

⚠️ **This block sits on the UNPUSHED docs branch `docs/c140-c6b-merged-deploy-owed`** — it rides the next code branch (memory `feedback-batch-docs-only-pushes`); do not push it alone.

---


<a id="g1-8820"></a>*From line 8820 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ⑥b BUILT + VERIFIED + RECOMPOSED — PR #478 OPEN)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER]'s review of ⑥b's PR #478 (`feat/c140-c6b-unkerned-labels`, which also carries the held docs branch's commits) — merge, then deploy, and at that deploy confirm prod still holds no figure approval.** Buying stays stopped; no merge without [USER].

✅ **§C140 ⑥b is BUILT, VERIFIED and RECOMPOSED on `feat/c140-c6b-unkerned-labels`** (register ㉝) — every translated straight label (`path == 'layout'`) is drawn with an inline `style="font-kerning:none"`, so the browser draws the width `lin_advance` planned; kept and arc text are unchanged byte for byte. Design: [`docs/superpowers/specs/2026-09-17-c140-c6b-translated-labels-unkerned-design.md`](../superpowers/specs/2026-09-17-c140-c6b-translated-labels-unkerned-design.md) · measured, frozen: [`evidence/2026-09-17-c6b-build/VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-17-c6b-build/VERIFICATION.md) — read it for every number; this block carries none beyond that pointer.

⚠️ **No `COMPOSER_VERSION` bump — the third in a row (④, ⑥a, ⑥b).** The approval window closes at the prod **deploy** carrying the merge, not at the merge: editors approve against the prod checkout's own media. So [USER] confirms "no figure approval in prod" when running that deploy — and if one exists, re-opens it by hand. The exception, and what it gives up (`isStale` cannot tell pre-⑥b media from post-⑥b media), is recorded beside the constant in `tools/lib/figure-text-sidecar.cjs`; the PR offers one bump covering all three if [USER] wants the contract honoured literally.

📋 **The ch03/ch04 re-render to-do (§C140 ㉟) now also covers ⑥b's recomposed figures** once merged — same gate, same route; no session syncs.

---


<a id="g1-8832"></a>*From line 8832 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (④ + ⑥a DEPLOYED · NO FIGURE APPROVAL IN PROD'S DATABASE · ⑥b KERNING RULED (a) — THE NEXT BUILD)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **Build §C140 ⑥b to [USER]'s ruling (a): translated figure labels drawn with `font-kerning: none`** — [`docs/decisions/2026-09-17-translated-figure-labels-drawn-unkerned.md`](../decisions/2026-09-17-translated-figure-labels-drawn-unkerned.md). Same shape as ④ and ⑥a: the exploration is done (`evidence/2026-09-17-c6-explore/kerning.md`, `critic.md`), so spec → plan → build → final review → PR, with a 0-ISK recompose of the affected bought figures and the `COMPOSER_VERSION` question argued in the spec. The decision's Consequences name what the build must measure first. Buying stays stopped; no merges without [USER].

⚠️ **This block sits on the UNPUSHED docs branch `docs/c140-rerender-todo-kerning-font-prereq`** (docs-only changes ride the next code branch). **Start ⑥b's branch FROM it** so the docs land with ⑥b — [USER] 2026-09-17: *hold it for the ⑥b branch*; do not push it alone. ✅ The branch has no code changes.

✅ **PRs #476 and #477 are deployed** ([USER], 2026-09-17). ✅ **Prod's database holds no figure-review approval** ([USER], 2026-09-17), so neither PR's skipped `COMPOSER_VERSION` bump left an approval standing on a changed figure.

📋 **Before chemistry's next sync, ch03 and ch04 must be re-rendered → §C140 ㉟** ([USER]'s re-MT to-do, logged 2026-09-17). It covers every figure recompose to date, not only ④'s and ⑥a's.

🔤 **Figure-composing boxes need the STIX 1.1.0 font file.** This dev box has it (`test_figsym.py` ALL PASS, 2026-09-17). For any other box the prerequisite lives in `experiments/figure-text-translation/README.md` § Running it, and the per-chapter loop's Step 3 now points there.
---


<a id="g1-8845"></a>*From line 8845 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ④ AND ⑥a MERGED — PRs #476 AND #477; DEPLOY OWED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER] runs `./scripts/deploy.sh` on prod.** The merges put prod behind `main`; neither PR changes server code, but prod's content backup stays stranded until the deploy (CLAUDE.md § Content delivery). **After that, ⑥b (per-run kerning, §C140 ㉝) needs [USER]'s choice between its two options before it can be built.** Buying stays stopped.

✅ **PR #476 (§C140 ④) and PR #477 (§C140 ⑥a) are MERGED** — [USER]'s instruction, 2026-09-17, in that order, both as merge commits so the SHAs the frozen evidence cites stay on `main`. #476's merge is `047d0291`. This block was committed on ⑥a's branch before #477 merged, so `main` lands already saying so.

**Still [USER]'s, carried from the two PR descriptions:**
- **Figure-review approvals.** Neither PR bumps `COMPOSER_VERSION`, so an approval prod's database may hold for `CNX_Chem_04_05_combustion` or for any of ⑥a's 9 figures is not re-opened automatically — re-open it by hand if one exists.
- **Readers.** The recomposes wrote `books/efnafraedi-2e/media/` only; the figures reach readers after a ch03/ch04 re-render and [USER]'s sync, timed with the books' classroom users. No session syncs.
- **Font provisioning.** Any box that composes figures needs the STIX 1.1.0 font file first (a hash-pinned local path, never committed — see `figsym.py`); without it an affected figure refuses, naming the cause.

---


<a id="g1-8858"></a>*From line 8858 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ⑥a BUILT + VERIFIED + RECOMPOSED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER]'s review of PR #476 (④, `feat/c140-c4-strip-keeps-gstate`) and PR #477 (⑥a, `feat/c140-c6a-stix-regular`, stacked on it) — merge ④ first, then ⑥a; both are merge commits; deploy after.** Per-run kerning (⑥b, §C140 ㉝) is the next build item. Buying stays stopped.

✅ **§C140 ⑥a — the STIX half of ⑥ — is BUILT, VERIFIED and RECOMPOSED on `feat/c140-c6a-stix-regular`, stacked on ④'s PR #476.** Kept, run-exact `STIXGeneral-Regular` runs (incl. identity blocks) are now drawn in the official STIX 1.1.0 font, subset and renamed `FigSym`, meeting [USER]'s 2026-09-16 answer 4 (a family name containing neither "STIX" nor "TM Math", copyright/trademark notices kept verbatim, OFL licensing information in each SVG). Design: [`docs/superpowers/specs/2026-09-17-c140-c6a-stix-regular-design.md`](../superpowers/specs/2026-09-17-c140-c6a-stix-regular-design.md) · measured, frozen: [`evidence/2026-09-17-c6a-build/VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-17-c6a-build/VERIFICATION.md) — read it for every number; this block carries none beyond that pointer.

The recompose set is exactly the **9 figures with a kept STIX block** (ch03/ch04) — recomposed **on this branch**, at 0 ISK (`figure-run.js --stale --force`, `MT spawned for 0 figure(s)` on all 9). **⑥a's final review and its one fix wave are done; ⑥a is PR #477, stacked on ④'s open PR #476 — ④ must merge first.** The merge and the deploy stay [USER]'s, same as every other §C140 item so far — buying stays stopped either way. **Any box that composes a figure needs the STIX 1.1.0 font provisioned** (a local, hash-pinned path — never committed; see `figsym.py`) — a missing or mismatched file makes compose **refuse**, loudly, naming the reason. The recomposed figures reach readers only after a **ch03/ch04 re-render** and [USER]'s manual sync, timed with the books' classroom users, per the 2026-09-16 chapters-prepared-sync ruling — no session runs a sync. (The sync copies `05-publication/`; the recompose wrote `books/efnafraedi-2e/media/`.)

Two out-of-scope findings from ⑥a's build are logged, not built — see §C140 ㉝ (per-run kerning, ⑥b) and ㉞ (STIX Italic/Bold/BoldItalic + TrueType objects unmeasured).

---


<a id="g1-8870"></a>*From line 8870 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-17 (§C140 ④ BUILT + VERIFIED + RECOMPOSED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **§C140 ⑥'s STIX half on a new branch stacked on `feat/c140-c4-strip-keeps-gstate`: subset STIX 1.1.0 into the composed SVGs, per [USER]'s 2026-09-16 answer 4.** ⑥ is split — STIX re-embedding first; per-run kerning is its own remainder, taken up after. Buying stays stopped.

✅ **§C140 ④ is BUILT, VERIFIED and RECOMPOSED on `feat/c140-c4-strip-keeps-gstate`.** `strip-text.py` now
keeps the persistent graphics-state operators it finds inside BT..ET and refuses any other operator there,
loudly. Design: [`docs/superpowers/specs/2026-09-17-c140-c4-strip-keeps-gstate-design.md`](../superpowers/specs/2026-09-17-c140-c4-strip-keeps-gstate-design.md)
· plan: [`docs/superpowers/plans/2026-09-17-c140-c4-strip-keeps-gstate.md`](../superpowers/plans/2026-09-17-c140-c4-strip-keeps-gstate.md) ·
measured, frozen: [`evidence/2026-09-17-c4-build/VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-17-c4-build/VERIFICATION.md)
— read it for every number; this block carries none beyond that pointer.

The recompose set is exactly one figure, `CNX_Chem_04_05_combustion` (ch04) — the only bought figure whose
artwork the fix changes — recomposed **on this branch**, at 0 ISK (`figure-run.js --stale --force`,
`MT spawned for 0 figure(s)`). **④'s PR opens once its final review lands; the merge and the deploy stay
[USER]'s**, same as every other §C140 item so far — buying stays stopped either way. The recomposed figure
reaches readers only after a **ch04 re-render** and [USER]'s manual sync, timed with the books' classroom
users, per the 2026-09-16 chapters-prepared-sync ruling — no session runs a sync. (The sync copies
`05-publication/`; the recompose wrote `books/efnafraedi-2e/media/`.)

Four out-of-scope findings from ④'s build are logged, not built: the June-vintage `_IS.svg` population
(see §C140 ㉙) and three findings new to this build — see §C140 ㉙–㉜.

---


<a id="g1-8894"></a>*From line 8894 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-16 (⑦ MERGED + DEPLOYED; [USER] RULES THE OVERNIGHT SCOPE AND ANSWERS ⑥'S STIX CALL)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **§C140 ④ on `feat/c140-c4-strip-keeps-gstate`: census → spec → plan → build → reviews → PR, then ⑥'s remainder the same way — no merges.** Buying stays stopped.

✅ **§C140 ⑦ is MERGED and DEPLOYED.** PR #475 merged as `7a45f050` (a merge commit; parents `ceadeca6`, `605af0d0`).
Measured on prod: HEAD `7a45f050` by fast-forward at 22:34:41 UTC, `ritstjorn` restarted 22:34:51 UTC, 0 ahead / 0
behind `origin/main`, clean tree — so PR #474 went out in the same deploy. CI on the PR head matched `main`'s failing
test names in both directions, with the same failed-file count.

⚖️ **[USER], 2026-09-16, before leaving an overnight session — four questions, answered:**
1. **④'s design is approved and ④ then ⑥ run end to end to PRs without check-ins** (answer: *"Approve; run to PRs"*).
   The design: inside BT..ET, `strip_text_ops` drops only text operators and keeps the operators whose effect outlives
   ET; any other operator found inside a text object is settled by a corpus census, not guessed; predictions first;
   old-vs-new artwork renders over the 34 bought figures and the corpus; every ruling logged with its cost if wrong.
2. **A fix that changes a bought figure's output may be recomposed at 0 ISK on the feature branch**, writing
   `books/efnafraedi-2e/media/*_IS.svg` and sidecars (answer: *"Yes, recompose on branch"*). Nothing is synced — the
   sync stays [USER]'s.
3. **No merges overnight; PRs are left open** (answer: *"No merges; leave PRs"*).
4. **⑥'s re-scoped STIX call is ANSWERED: accept, meeting the strict readings** (answer: *"Accept, meeting strict
   readings"*). As put to [USER]: subset STIX 1.1.0 into the composed SVGs with a font-family name containing
   neither "STIX" nor "TM Math", keep its copyright and trademark notices, and put OFL licensing information in each
   SVG — which satisfies every stricter reading the licence evidence names; **whether that is enough was stated to be
   unsettled, and accepting that residual risk is [USER]'s decision.**

---


<a id="g1-8920"></a>*From line 8920 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-16 (⑦ SPEND GATES BUILT + VERIFIED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — ~~**[USER]'s merge of the ⑦ PR (branch `feat/c140-c7-spend-gates`; a merge commit, not a squash — the evidence cites its SHAs) → `./scripts/deploy.sh` → §C140 ④.**~~ **Merged and deployed — see the block above.** Buying stays stopped.

✅ **§C140 ⑦ IS BUILT AND VERIFIED ON `feat/c140-c7-spend-gates`, MERGED-PENDING.** The read layer repairs the
three known misread MathematicalPi glyph names where the text is read (`figglyphs.py`), and `sources.py` now
refuses a production-page candidate at resolution instead of resolving it as a figure, with fall-through to
the next candidate inside the same edition. All 34 already-bought figures re-prepare to byte-identical
`blocks.json` with zero glyph repairs; a dry run now lists what a live run would buy, in billable characters
and an ISK estimate. Design:
[`docs/superpowers/specs/2026-09-16-c140-c7-spend-gates-design.md`](../superpowers/specs/2026-09-16-c140-c7-spend-gates-design.md)
· plan:
[`docs/superpowers/plans/2026-09-16-c140-c7-spend-gates.md`](../superpowers/plans/2026-09-16-c140-c7-spend-gates.md)
· measured, frozen:
[`evidence/2026-09-16-c7-build/VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-16-c7-build/VERIFICATION.md)
— predictions P1–P10 all met.

⚠️ **Buying stays stopped.** The two live June whole-sheet SVGs readers already see
(`CNX_Chem_11_04_rvosmosis_IS.svg`, `CNX_Chem_18_07_N2O5_IS.svg`) stay live — **neither is retired by
this work.** **Both are now named by the run report as paper-size sheets.** The final whole-branch review
found the run named only rvosmosis's copy — §3.5's still-mapped line fires only for a refusal, and N2O5
now resolves past the InDesign placement page to its real EPS — which left ruling S1 unmet on N2O5 (it
was a gap, not design). The fix wave names every live translated copy whose viewBox is a paper size,
whatever the figure's outcome: dry ch11 names rvosmosis's, dry ch18 N2O5's; over every `*_IS.svg` under
`books/*/media/` exactly those 2 of 692 are sheets
([`VERIFICATION.md` § Fix wave](../../experiments/figure-text-translation/evidence/2026-09-16-c7-build/VERIFICATION.md),
P11–P13; spec Amendment (d)). Retiring either June sheet is a publication step [USER] times (S1/S2), not
built here.

---


<a id="g1-8951"></a>*From line 8951 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-16 ([USER] ORDERS ⑦, THEN ④ AND ⑥)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — ~~**§C140 ⑦ (spend checks) on a new branch: brainstorm → spec → plan → build.**~~ **Done — see the block above.** Buying stays stopped.

⚖️ **[USER], 2026-09-16, verbatim: *"Merge 474 and start ⑦. Then do 4 and the rest of 6."*** So the order is ⑦, then ④, then ⑥'s remainder (STIX re-embedding, per-run kerning). ⚠️ **⑥'s re-scoped [LEAD] call — whether to accept subsetting STIX's archived font into our SVGs under the licence grey area — is NOT read as settled by that sentence; it is put to [USER] explicitly when ⑥ starts.** PR #474 (this block's branch) is merged on the same instruction; CI on its head matched `main`'s 36 failing tests by name, plus a one-off 10 s `beforeAll` timeout in `server/__tests__/findTermsGolden.test.js` that `main`'s own run of `6d8ead0c` did not show.

---


<a id="g1-8959"></a>*From line 8959 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-16 (DEPLOYED; ⑥ LICENCE MEASURED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — ~~**[USER] authorises the next coding item — §C140 ⑦ (spend checks) is recommended — and rules whether ④ and ⑥'s remainder must also land before buying resumes.**~~ **Ordered by [USER] — see the block above.** Buying stays stopped.

✅ **PR #473 IS DEPLOYED — measured on prod, not inferred.** Prod's reflog: `pull --rebase origin main: Fast-forward` to `6d8ead0c` at **2026-09-16 11:33:02Z**; `ritstjorn` started 11:33:08Z. Tree clean, 0/0 with `origin/main`; `/api/health` `ok` on all seven checks. **The healed brain figure on prod's disk is byte-identical to `main`'s** (git blob `25fd65c7…`), so a *Vista + Birta* on ch03 now copies the healed one.

🔎 **§C140 ⑥'s STIX licence was measured at [USER]'s request** (frozen evidence: [`evidence/2026-09-16-stix-licence/`](../../experiments/figure-text-translation/evidence/2026-09-16-stix-licence/README.md)). All 162 Regular STIX subsets in the source PDFs match STIX's own archived 1.1.0 file, so extraction is not needed for that face; but no fetched text addresses an SVG with an inlined font, so **⑥'s [LEAD] call is RE-SCOPED, not answered** — whether to accept that residual risk. ⑥'s remainder (STIX re-embedding, per-run kerning) is still unbuilt. The reviews also found that **the fonts already inside translated figures carry no licence record, and the 656 whose copies sit in `05-publication/` embed Liberation Sans 1.07.4, which ships under GPLv2 with exceptions, not the OFL → ㉗ (logged; no verdict recorded)**.

---


<a id="g1-8969"></a>*From line 8969 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-16 (PR #473 MERGED)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **`./scripts/deploy.sh` on prod ([USER], `sudo`) → then the next coding item, §C140 ⑦ (spend checks), which is recommended and NOT yet authorised.** Buying stays stopped.

✅ **PR [#473](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/473) is MERGED** — [USER]'s instruction, 2026-09-16; a merge commit, so the SHAs the frozen evidence cites stay on `main`. This block was committed on the branch so that `main` lands already saying so. It carries §C140 ⑩'s healed brain figure (`books/`, so prod needs the pull) and [USER]'s publication ruling; no `server/` code. CI on the branch head was compared **by name** with `main`'s: the same 36 unit-test failures, nothing new.

⏭ **The two items that must land before the next chapter is bought, both verified unbuilt in code on 2026-09-16:** **⑦** spend checks (misread MathematicalPi glyphs sent as translatable text; production pages resolved as figures) and **㉔** per-label + joined figure-label MT. **Recommended order: ⑦ first** — smaller, detection-only, and it protects every figure bought. ❓ **Not ruled:** whether **④** (strip-text drops non-text graphics state) and **⑥**'s remainder (STIX re-embedding — a [LEAD] provenance call — and per-run kerning) must also land before buying resumes. §C142 (the sync selects books, not chapters) is [USER]'s design choice and does not block buying.

---


<a id="g1-8979"></a>*From line 8979 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-16 ([USER] PUBLICATION RULING)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER]'s merge of PR [#473](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/473) (a merge commit, not a squash) → `./scripts/deploy.sh`.** There is no publication call left for a session to wait on. Buying stays stopped.

⚖️ **[USER] RULED 2026-09-16: the pipeline PREPARES each chapter for publication once its text and figure MT are done; when it reaches readers is [USER]'s manual sync on prod, timed with the books' users** — per chapter, per batch, or holding back chapters in use this semester. **No session runs a sync.** Record: [`docs/decisions/2026-09-16-chapters-prepared-sync-timed-by-classroom-use.md`](../decisions/2026-09-16-chapters-prepared-sync-timed-by-classroom-use.md) (supersedes in part `2026-09-02-validated-chapters-skip-the-release-queue.md`); the loop plan's Step 5 now stops at *prepared*. **This resolves §C140 ㉖ and the ch03/ch04 figure publication call.** [USER]'s 2026-09-06 improvement condition still applies to every publication.

🔴 **MEASURED THE SAME DAY: THE SYNC SELECTS BOOKS, NEVER CHAPTERS** — so every chapter already in a book's `05-publication/` ships on that book's next sync, and holding one chapter back while releasing another is not yet possible → **§C142**.

⚠️ **Still open, unchanged:** ⑭ Firefox/WebKit (a pre-check before a sync that includes recomposed figures; this box has Chromium only) · ㉔ before the next paid figure purchase · ㉕ is [USER]'s editorial batch.

---


<a id="g1-8991"></a>*From line 8991 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-16 (AFTER A REBOOT)** (superseded by the block above — its "㉖ hold choice and the publication call" are ruled there)

### ⏭ SINGLE NEXT ACTION — **[USER]'s merge of PR [#473](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/473) (branch `feat/c140-c10-brain-heal-run`; a merge commit, not a squash — the evidence cites its SHAs) → `./scripts/deploy.sh` → [USER]'s §C140 ㉖ hold choice and the ch03/ch04 figure publication call.** Buying stays stopped.

✅ **THE DEPLOY IS DONE — measured on prod 2026-09-16, not inferred.** Prod's reflog: `pull --rebase origin main: Fast-forward` to `aea24558` (PR #472's merge) at **07:53:23Z**; `ritstjorn` started **07:53:34Z**, 11 s later, on a box up since 2026-09-05. Tree clean, 0 ahead / 0 behind `origin/main`; `/api/health` `ok`, `content_backup` `no_changes` on a fresh heartbeat. **Nothing is owed from PR #471 or #472.** The deploy after #473 is for the pull alone — it carries no `server/` code, but a *Vista + Birta* copies figures from **prod's own disk**, so the healed brain is not publishable there until prod pulls it.

🔴 **THE BLOCK BELOW WAS ALREADY STALE WHEN IT WAS WRITTEN, AND SO WAS ㉖'s PREMISE.** Prod's reflog shows an earlier pull to `0895fd7e` — which contains PR #471's merge, i.e. the ACCEPTED recomposes — at **2026-09-15 16:41:05Z**. The block below (committed 17:13Z) called that deploy owed, and ㉖ (17:40Z) said prod still held the REJECTED E vintage, both inferred from this register rather than read from prod. **So since 16:41Z 09-15 one ch03/ch04 click would publish the accepted figures with the UNHEALED brain.** The hole ㉖ describes is unchanged; what it would publish is not. ▶ **A "prod is behind" claim is a question for prod's reflog, not for this file.**

⚠️ **Still open, unchanged:** ⑭ Firefox/WebKit, a publication pre-check — this box has Chromium builds only · ㉔ must land before the next paid figure purchase · ㉕ is [USER]'s editorial batch. **Before any `figure-run.js` run, `test_figrings.py` must print `ALL PASS`** (this box's `pylibs/` has numpy since 2026-09-15).

---


<a id="g1-9003"></a>*From line 9003 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-15 (LOCAL-BOX RUN)** (superseded by the block above — ⚠️ its "still owed: the deploy" was false when written, see there)

### ⏭ SINGLE NEXT ACTION — **[USER]'s merge of branch `feat/c140-c10-brain-heal-run` → `./scripts/deploy.sh` (a human, `sudo`; still owed from PR #471) → [USER]'s ch03/ch04 figure publication call.** Buying stays stopped.

🔴 **READ §C140 ㉖: the publication call is not a gate in code.** Any head editor's *Vista + Birta* on any ch03/ch04 module copies every recomposed figure the chapter references into `05-publication/`, the cron pushes it, and a routine vefur sync ships it. Not fired as far as GitHub shows. **On prod that click is live today with the figures [USER] REJECTED (E vintage); the owed deploy swaps in the accepted ones** — so it is not a reason to hold the deploy. **[USER] decides how to hold the click** (options in ㉖).

✅ **§C140 ⑩'s run is DONE, 0 ISK: brain is healed and the refusal side protected exocytosis.** §C140 ⑩ owns the result; the measurements are frozen at [`evidence/2026-09-15-c10-local-run/`](../../experiments/figure-text-translation/evidence/2026-09-15-c10-local-run/README.md). Nothing is rendered or synced.

🔴 **The first live attempt healed nothing and still printed `VERDICT ok`** — this box's gitignored `pylibs/` had no numpy, so the gate failed closed and its warning dropped the cause. The branch carries the fix (the warning names the child's error; the README install line lists numpy) and replaces a `test_figrings.py` corpus anchor that went red the moment the heal was used. **Before any `figure-run.js` run on a box, `test_figrings.py` must print `ALL PASS`.**

⚠️ **Still owed, unchanged:** the deploy (PR #471 is a server change; prod behind `main` ⇒ the content-backup alarm is expected until it runs) · ⑭ Firefox/WebKit, a publication pre-check · ㉔ must land before the next paid figure purchase · ㉕ is [USER]'s editorial batch.

---


<a id="g1-9017"></a>*From line 9017 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-15 (HANDOFF)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **continue ON THE LOCAL BOX: `./scripts/deploy.sh` (a human, `sudo`), then `node tools/figure-run.js --book efnafraedi-2e --chapter 3 --figure CNX_Chem_03_01_brain-ec0b --force` (0 ISK), then the ch03/ch04 publication call.** Buying stays stopped.

📦 **HANDOFF, READ FIRST: [`docs/plans/2026-09-15-c140-c10-local-box-handoff.md`](2026-09-15-c140-c10-local-box-handoff.md)** — what the remote container could not do and why, the exact commands, the refusal control to watch for, the regression that happened on the branch and what caused the miss, and the memory lines to apply on that box.

✅ **§C140 ⑩ IS BUILT AND WIRED — [USER] ruled Q1–Q4 on 2026-09-15** (heal ships gated · as a `figure-run.js` step between prepare and compose · publish the healed brain · a refused candidate gets a named warning). §C140 ⑩ owns the measurements. **Nothing under `books/` has been touched**; ⑩ no longer blocks the publication decision — only the run does. PR [#472](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/472) is **merged** (2026-09-15, [USER]'s instruction; merge commit, and the failing test set was compared **by name** with `main`'s first).

⚠️ **THE REMAINING WORK IS LOCAL-BOX-ONLY, AND THAT WAS MEASURED RATHER THAN ASSUMED:** a remote container for this repo has **no poppler, no OpenStax source PDFs, no `server/node_modules`** (so the full `npm test` dies on `better-sqlite3`) **and no project memory**. Figure preparation and the whole test suite are local-box work.

⚠️ **STILL OWED FROM PR #471: the deploy.** It is a SERVER change (`COMPOSER_VERSION` `'3'`, required by `figureReviewService.js`); prod is behind `main`, so the next content-backup tick is expected to fail until it runs (CLAUDE.md § Content delivery).

⚖️ **[USER] RULED 2026-09-15 — figure-label MT sends each figure's labels both per label and joined, keeps the joined wording, flags every disagreement for an editor:** [`docs/decisions/2026-09-15-figure-label-mt-joined-and-per-label.md`](../decisions/2026-09-15-figure-label-mt-joined-and-per-label.md). **Not built** — §C140 ㉔, and it must land before the next paid figure purchase.

🗓 **[USER] will run a batch of label corrections at a later date** (editorial, through figure review) — §C140 ㉕. ⏹ **⑭ (Firefox/WebKit never measured) is still open**, a publication pre-check.

---


<a id="g1-9035"></a>*From line 9035 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-15 (LATE)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **on a box with poppler and the OpenStax source PDFs, run `node tools/figure-run.js --book efnafraedi-2e --chapter 3 --figure CNX_Chem_03_01_brain-ec0b --force` (0 ISK), look at the recomposed figure, then make the ch03/ch04 publication call.** The deploy below is still owed and is a human's (`sudo`). Buying stays stopped.

✅ **§C140 ⑩ IS BUILT AND WIRED — [USER] ruled Q1–Q4 on 2026-09-15** (heal ships gated · as a `figure-run.js` step between prepare and compose · publish the healed brain · a refused candidate gets a named warning). §C140 ⑩ carries the measurements and the one command that remains. **Nothing under `books/` has been touched**, and ⑩ no longer blocks the publication decision — only that run does.

⚠️ **STILL OWED FROM THE MERGE: `./scripts/deploy.sh` on prod (a human, for `sudo`), verify the figures route, then push the content commit the deploy re-bases.** PR #471 is a SERVER change (`COMPOSER_VERSION` `'3'`, required by `figureReviewService.js`) and nothing has been deployed; prod is behind `main`, so the next content-backup tick is expected to fail until that runs (CLAUDE.md § Content delivery).

⚖️ **[USER] RULED 2026-09-15 — figure-label MT sends each figure's labels both per label and joined, keeps the joined wording, and flags every disagreement for an editor:** [`docs/decisions/2026-09-15-figure-label-mt-joined-and-per-label.md`](../decisions/2026-09-15-figure-label-mt-joined-and-per-label.md). **Not built** — §C140 ㉔.

🗓 **[USER] will run a batch of label corrections at a later date** (editorial, through figure review) — §C140 ㉕. Not a coding item.

⏹ **⑭ (Firefox/WebKit never measured) is still open** and is a publication pre-check.

---


<a id="g1-9051"></a>*From line 9051 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-15 (EVENING)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER] answers §C140 ⑩'s four open rulings (Q1–Q4), starting with Q3 by looking at [`crops/brain-outline-before-after.png`](../../experiments/figure-text-translation/evidence/2026-09-15-c10-ring-gate/crops/brain-outline-before-after.png).** The deploy below is still owed and is a human's (`sudo`). Buying stays stopped.

✅ **§C140 ⑩'s VISIBILITY GATE — the thing [USER]'s 2026-09-13 ruling required before any heal ships — is BUILT, TESTED AND MEASURED at 0 ISK**, on branch `claude/funny-cray-8z1629`. §C140 ⑩ carries what it found and the four rulings it needs; the design, plan and frozen evidence are linked there. **Nothing under `books/` was touched, and the heal is not authorised.**

⚠️ **STILL OWED FROM THE MERGE: `./scripts/deploy.sh` on prod (a human, for `sudo`), verify the figures route, then push the content commit the deploy re-bases.** PR #471 is a SERVER change (`COMPOSER_VERSION` `'3'`, required by `figureReviewService.js`) and nothing has been deployed; prod is behind `main`, so the next content-backup tick is expected to fail until that runs (CLAUDE.md § Content delivery).

⚖️ **[USER] RULED 2026-09-15 — figure-label MT sends each figure's labels both per label and joined, keeps the joined wording, and flags every disagreement for an editor:** [`docs/decisions/2026-09-15-figure-label-mt-joined-and-per-label.md`](../decisions/2026-09-15-figure-label-mt-joined-and-per-label.md). **Not built** — §C140 ㉔.

🗓 **[USER] will run a batch of label corrections at a later date** (editorial, through figure review) — §C140 ㉕. Not a coding item.

⏹ **Publication of the ch03/ch04 figures stays [USER]'s call**; ⑭ (Firefox/WebKit never measured) is still open.

---


<a id="g1-9067"></a>*From line 9067 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-15, after the merge** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **`./scripts/deploy.sh` on prod (a human, for `sudo`), verify the figures route, then push the content commit the deploy re-bases → §C140 ⑩ (the brain outline) on a new branch: brainstorm → spec → plan → SDD.** [USER] ruled 2026-09-15 that ⑩ comes **before** any ch03/ch04 figure publication decision. Buying stays stopped.

✅ **§C140 ② ③ ⑨ ⑫ and [USER]'s review fixes R12–R15 are MERGED** — [PR #471](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/471), merge commit `8e697c6a` (2026-09-15, on [USER]'s instruction; the failing test set was compared by name with `main`'s before merging). The block below carries the design, plan and evidence links; nothing there is restated.

⚠️ **The merge is a SERVER change** (`tools/lib/figure-text-sidecar.cjs` `COMPOSER_VERSION` `'3'`, required by `figureReviewService.js`) and **nothing has been deployed**. ⚠️ This push and the merge put prod behind `main`: the next content-backup tick is expected to fail until the deploy re-bases it and a human pushes it (CLAUDE.md § Content delivery).

⚖️ **[USER] RULED 2026-09-15 — figure-label MT sends each figure's labels both per label and joined, keeps the joined wording, and flags every disagreement for an editor:** [`docs/decisions/2026-09-15-figure-label-mt-joined-and-per-label.md`](../decisions/2026-09-15-figure-label-mt-joined-and-per-label.md). **Not built** — §C140 ㉔. It changes no figure already bought.

🗓 **[USER] will run a batch of label corrections at a later date** (editorial, through figure review) — §C140 ㉕. Not a coding item.

⏹ **Publication of the ch03/ch04 figures stays [USER]'s call**, after ⑩; ⑭ (Firefox/WebKit never measured) is still open.

---


<a id="g1-9083"></a>*From line 9083 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-15** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER]'s merge of the PR for branch `feat/c140-t23-scripts-reflow-decimals` (a merge commit, not a squash — the evidence cites individual SHAs) → `./scripts/deploy.sh` → [USER]'s publication decision for ch03/ch04.** Buying stays stopped.

✅ **§C140 ② ③ ⑨ ⑫ and [USER]'s review fixes R12–R15 are BUILT and VERIFIED on the branch, at 0 ISK.** Design and rulings:
[`docs/superpowers/specs/2026-09-13-c140-t23-scripts-reflow-decimals-design.md`](../superpowers/specs/2026-09-13-c140-t23-scripts-reflow-decimals-design.md)
(its **Amendments — 2026-09-14** and **Amendments — 2026-09-15** win over the text above them) · plan:
[`docs/superpowers/plans/2026-09-14-c140-t23-scripts-reflow-decimals.md`](../superpowers/plans/2026-09-14-c140-t23-scripts-reflow-decimals.md)
(Tasks 1–11, then its Addendum's Tasks 13–19) · measurements, frozen — the build:
[`VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-14-t23-build/VERIFICATION.md) against
[`PREDICTIONS.md`](../../experiments/figure-text-translation/evidence/2026-09-14-t23-build/PREDICTIONS.md); the review fixes:
[`VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-15-t23-review-fixes/VERIFICATION.md) against
[`PREDICTIONS.md`](../../experiments/figure-text-translation/evidence/2026-09-15-t23-review-fixes/PREDICTIONS.md).
No number is restated here.

✅ **The 34 bought ch03/ch04 figures are recomposed on the branch** (`figure-run.js --stale --force`, no MT spawned).
**[USER] reviewed them twice** — the first look did not accept and produced R12–R15 — and **accepted on 2026-09-15**
("They pass, go ahead with the PR"): [acceptance page](https://claude.ai/code/artifact/936ae390-b328-485a-bf7e-bf278422f69b).
Nothing is rendered or synced. **The merge is [USER]'s call only.**

⚠️ **`tools/lib/figure-text-sidecar.cjs` changes (`COMPOSER_VERSION` `'2'` → `'3'`), and `figureReviewService.js` requires it — so
the merge is a SERVER change.** Deploy after merging and verify the figures route. ⚠️ Pushing to `main` strands prod's content
backup; the deploy re-bases it, then a human pushes it (CLAUDE.md § Content delivery).

⏹ **Publication of ch03/ch04 figures stays [USER]'s call**, and still waits on ⑩ (the brain outline) and ⑭ (Firefox/WebKit never
measured). §C140's rows carry what remains open, including the logged limits and [USER]'s future-work note.

🔎 **A side experiment [USER] paid for (about 109 ISK): per-label vs joined figure-label MT** →
[`evidence/2026-09-15-label-context-mt/`](../../experiments/figure-text-translation/evidence/2026-09-15-label-context-mt/README.md), frozen;
pointer in §C140 ⑪. Not a pipeline change — whether the figure MT leg changes is [USER]'s decision.

---


<a id="g1-9116"></a>*From line 9116 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-14** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **execute the plan [`docs/superpowers/plans/2026-09-14-c140-t23-scripts-reflow-decimals.md`](../superpowers/plans/2026-09-14-c140-t23-scripts-reflow-decimals.md) (subagent-driven) on branch `feat/c140-t23-scripts-reflow-decimals`, from its Task 1.** Buying stays stopped.

✅ **[USER] approved the written spec 2026-09-14** (floor stays 7.5 pt) and **ruled R9 symbols only** (a lowercase `af`/`og` may end
a line) — both in the spec's rulings table and its **Amendments — 2026-09-14** section, not restated here.

✅ **The design was BUILT and verified in scratch before the plan was written** — reference build, predictions and
reports, frozen: [`experiments/figure-text-translation/evidence/2026-09-14-t23-build/`](../../experiments/figure-text-translation/evidence/2026-09-14-t23-build/README.md).
The plan installs that build by copy/patch, RED-first, and holds the repository implementation to its `PREDICTIONS.md`
(which supersedes every prototype number in the spec). 0 ISK; nothing under `books/` touched.

⚠️ A cloud session ("README and docs review") is editing the README and `docs/` on its own branch; it was told which paths
this branch touches. Expect a merge conflict here only if it edits this RESUME block or §C140.

---


<a id="g1-9133"></a>*From line 9133 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-13 (NIGHT)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **[USER] reviews the written spec; then `writing-plans` → SDD on branch `feat/c140-t23-scripts-reflow-decimals`.** Buying stays stopped.

✅ **§C140 ② ③ ⑨ + ⑫ ARE DESIGNED, section by section with [USER]** — spec
[`docs/superpowers/specs/2026-09-13-c140-t23-scripts-reflow-decimals-design.md`](../superpowers/specs/2026-09-13-c140-t23-scripts-reflow-decimals-design.md),
evidence (frozen, 13 reports, instruments, data) [`experiments/figure-text-translation/evidence/2026-09-13-t23/`](../../experiments/figure-text-translation/evidence/2026-09-13-t23/README.md).
0 ISK; nothing under `books/` touched; nothing rendered or synced. The branch is cut from `docs/2026-09-13-e-handoff`
and carries its two docs commits.

**[USER]'s rulings are in the spec's rulings table (R1–R11) and in the §C140 rows — not restated here.** The two that
change scope: ⑩ is **deferred** to its own item (its heal damaged real shading on exocytosis), and ⑫ (exocytosis never
loads in a browser) is **folded in** — its fix is exact and sits in the same post-`pdftocairo` step.

⚠️ **Predictions in the spec come from a prototype that predates four verifier corrections** (linear metrics, measured
sibling-edge tolerance, non-inverting script base, token de-dup) and [USER]'s short-token ruling. **The plan's first task
re-derives every predicted number under the final rules; do not use the prototype's numbers as pass marks.**

⏹ **Publication of ch03/ch04 figures stays [USER]'s call** — and now also waits on ⑩ for brain, ⑫ for exocytosis, and
the never-measured Firefox/WebKit rendering (⑭).

---


<a id="g1-9156"></a>*From line 9156 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-13 (EVENING)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **§C140 ② + ③ + ⑨ + ⑩ on a new branch: brainstorm → spec → plan → SDD.** E is merged ([PR #464](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/464), `bd69d0d6`) and deployed; [USER] confirmed 2026-09-13 that the recomposed figures show in the editor's review panel. Buying stays stopped.

✅ **§C140 ① E IS BUILT, VERIFIED, [USER]-ACCEPTED ON ITS OWN SCOPE AND MERGED** — PR #464, `bd69d0d6`. CI: lint, e2e, security audit and docs check green; `test` red with a failing set identical by name to `main`'s (36 = 36), merged under [USER]'s rule for exactly that case. Design: [`docs/superpowers/specs/2026-09-13-c140-e-run-exact-kept-text-design.md`](../superpowers/specs/2026-09-13-c140-e-run-exact-kept-text-design.md);
plan: [`docs/superpowers/plans/2026-09-13-c140-e-run-exact-kept-text.md`](../superpowers/plans/2026-09-13-c140-e-run-exact-kept-text.md);
measurements (frozen): [`experiments/figure-text-translation/evidence/2026-09-13-e-build/VERIFICATION.md`](../../experiments/figure-text-translation/evidence/2026-09-13-e-build/VERIFICATION.md).
The 34 bought figures are recomposed on the branch at 0 ISK (`MT spawned for 0 figure(s)`, sidecars changed only in
`composedVersion`). **Nothing is rendered or synced.**

⚠️ **`tools/lib/figure-text-sidecar.cjs` changed (`COMPOSER_VERSION` → `'2'`), and `figureReviewService.js` requires it — so the
merge is a SERVER change.** Deploy after merging, or the review panel runs the old constant.

🔴 **[USER] LOOKED AT ALL 34: MOST ARE STILL WRONG — BUT NOT IN ANYTHING E DRAWS.** Verbatim notes:
[`evidence/2026-09-13-e-build/USER-REVIEW.md`](../../experiments/figure-text-translation/evidence/2026-09-13-e-build/USER-REVIEW.md).
Every figure where E changed a label reads fine. What remains is classified in §C140 and **[USER] RULED 2026-09-13: land E now; the
next coding work is ② + ③ + ⑨ + ⑩; MT wording (⑪) stays out of scope.**

⏹ **Publication of ch03/ch04 figures stays [USER]'s call** — the review shows translated-label defects on most figures, so a
render + sync now would ship E's improvement alongside them. ⑧ (the corrupt June HClsoln readers are served) is cured only by that
render + sync.

---


<a id="g1-9180"></a>*From line 9180 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-13 (AFTERNOON)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **BUILD E (§C140 ①): draw English-kept figure text run-exact.** ✅ **[USER] RULED 2026-09-13: E** (over E′, B′ and D). Per item: brainstorm → plan → SDD/TDD, one PR. Buying stays stopped.

✅ **THE IMAGE QUALITY PROBLEM IS UNDERSTOOD — investigated at 0 ISK, evidence in
[`experiments/figure-text-translation/COMPOSE-FIDELITY.md`](../../experiments/figure-text-translation/COMPOSE-FIDELITY.md), open work in §C140.**

🔴 **THE MORNING AGENDA BELOW RESTED ON TWO WRONG PREMISES, AND THE ORDER IT SET IS REVERSED.**
- **② was false:** sub/superscript and italics are **present in `runs.json`** and discarded at
  **compose** (`compose.py:147`, `:264-291`), not lost at extraction.
- **③'s mechanism was wrong for the named case:** the arrow collision is **whitespace collapse** in
  `wrap()` (`compose.py:252`) — the source typed 10 spaces and the font was identical.
- **So ① is DOWNSTREAM, not first.** Composing an all-identity figure damages it only because the
  composer re-lays English it could draw exactly — and it does that to **191 of 367 drawn blocks in
  every figure**, not just the 3 all-identity ones. **The decision that governs the damage is whether
  to build E; the sidecar question mostly dissolves under it.**
- **M0:** `compose.py --control` (the figure's own English, no MT) emits `<text>` **identical** to the
  published SVG. The model is not involved.

**What a ruling on ① unlocks, measured:** a scratch prototype takes kept-block damage **21/191 → 2/191**
and leaves translated blocks byte-identical; the repair of all 34 bought figures is a
`COMPOSER_VERSION` bump + `figure-run --stale` — **its selection/staleness/restamp logic ran on the
real driver with prepare/compose spawns faked: 34 selected, 0 MT spawns, converges. A real compose was
not run.** **What it does not fix** is the translated text: formula formatting (§C140 ②, feasible) and
re-flow collisions (§C140 ③, ~44/176 blocks, needs per-block design). ⚠️ **A cheaper-looking
alternative, E′ (leave kept text objects in the artwork, strip only translated blocks), is named but
unmeasured** — see §C140 ①.

🔴 **LIVE TODAY, NOT CAUSED BY THIS RUN:** the June `CNX_Chem_04_02_HClsoln_IS.svg` pupils are served is
corrupt in its bytes, and 8/700 published SVGs carry the same signature (§C140 ⑧). A hold shields no
one from it.

⚠️ **Nothing from this investigation touched `books/`; nothing was synced.**

---


<a id="g1-9216"></a>*From line 9216 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-13** (superseded by the block above — ⚠️ its agenda ② and ③ premises were FALSE, see there)

### ⏭ SINGLE NEXT ACTION — 🔴 **STOP BUYING FIGURES. GET TO THE BOTTOM OF THE IMAGE QUALITY PROBLEM FIRST.** ([USER] 2026-09-13)

🔴 **A FIGURE CAN PASS EVERY AUTOMATED CHECK AND STILL BE VISIBLY WORSE THAN BEFORE.** This session
reported ch03+ch04 as `96/96 labels reached, 0 English residue, 0 structural problems` — **every one
of those numbers is true** — and [USER] then LOOKED AT TWO PICTURES and found them mangled. ▶ **I
checked that TEXT ARRIVED; the question is whether THE PICTURE IS STILL RIGHT.** The repo's
*"a count cannot see a substitution that did not happen"* has a sibling: **a VALUE check cannot see
FORMATTING that was destroyed**, because every character is present and in the right order.

### 🔴 THE NEXT SESSION'S AGENDA, IN THIS ORDER ([USER])

#### ① THE SIDECAR QUESTION — in detail, first

**3 of the 34 bought figures had EVERY block come back `EN == IS`** — chemical formulae and equations
the model correctly left alone — **and were recomposed anyway, mangling the layout for no gain
whatever.** `CNX_Chem_04_02_HClsoln` (3/3 identical) · `CNX_Chem_04_01_basehyd_img` (1/1) ·
`CNX_Chem_04_04_GreenChem` (1/1). ⚠️ **Such a figure passes every check BY CONSTRUCTION** — reach
100%, residue 0. **The cost is not money; it is damage.**

**The decision, and it is NOT binary:** when every block is identity the driver should not compose —
**but should it still write a sidecar?**
- **Write one** → marked done, never re-bought or re-damaged; but it asserts a composition that never
  happened, and `composedHash` is the publish-success marker.
- **Write none** → stays eligible, and the next chapter-wide run re-buys and re-damages it.

⚠️ **AND IT DOES NOT SOLVE THE WHOLE PROBLEM.** `CNX_Chem_14_03_FishLemon` is **2 of 6 blocks
identical**: it genuinely needs composing for its 4 real translations, and its 2 formulas are damaged
regardless. **All-identity is the clean SUBSET, not the problem.**
⚠️ **You cannot know a figure is all-identity before paying**, so any guard is post-hoc.

#### ② SUB/SUPERSCRIPT — second

❌ **FALSIFIED 2026-09-13 (afternoon): NOT lost at extraction — present in `runs.json`, discarded at compose. See the block above / §C140.** The text below is kept as written.

**Destroyed, and lost at EXTRACTION rather than at composition.** The stored block text is FLAT —
`H2O`, `H3O+`, `Cl–`, `CH3COOH` — so the composer cannot restore what it never received. **Affects
every figure containing a formula, including the 30 genuinely-translated ones.** This is the defect
that decides whether figure translation is worth running at all on formula-heavy chapters.

#### ③ TEXT RE-LAID-OUT AGAINST ARTWORK THAT DID NOT MOVE — third

An equation's arrow is **artwork, not text**, so the reader captures the text either side and records
the gap as **whitespace**: `'HCl(aq) + H2O(l)          H3O+(aq) + Cl–(aq)'`. Recomposed at different
metrics, the text lands **on top of** the untouched arrow. Same class: a product split across two
lines. Full account → `[[figure-compose-damages-formulas]]`.

### ✅ WHAT THIS SESSION SHIPPED (2026-09-12–13), ALL MERGED AND PUSHED

| | | |
|---|---|---|
| **P0** | security — `audit` green in both trees | closed |
| **#462** | G1 subtracts the §C18 baseline — **M1's gate PASSES** | merged |
| **#463** | P2 — container-built media carry `src`; 168 → 0 defective nodes | merged |
| **M5** | **gate MET IN FULL** — 34 figures, and [USER] confirmed the panel renders them with editable labels | done |
| figures | ch03 15/15 · ch04 19/19, **~34 ISK** | bought |

**ch03 and ch04 are complete units — text AND figures — which is what the one-pass editing rule
requires.** ⚠️ **But see the agenda above before treating the figures as usable.**
✅ **NOTHING REACHED A READER** — no sync ran. All 3 all-identity figures REPLACED a pre-existing SVG
and are revertible from git.

### ❓ STILL OPEN FOR [USER] (unchanged from the 09-12 block, which retains the detail)

- **Which chapter next** — ch13 ~1,287 / ch16 ~1,237; avoid ch18. **Blocked behind the agenda above.**
- **The 29 appendices table-cell alts** — same consumer predicate, DELIBERATE §C88 omission.
- **The ~304 June-vintage SVGs** — the one replaced today was visibly broken; the rest UNMEASURED.
- **Q1 residue** — the `si`/`SI` ruling is still unapplied; **`Si`-only remains a measured regression**.
- **The three in-domain glossary rows** (`addition → álagning` · `valence` · `chemical substance`).

### ⚠️ OPERATIONAL, MEASURED THIS SESSION

- 🔴 **Run paid figure work in the FOREGROUND, in modest batches.** Four long-running BACKGROUND
  tasks were killed; **the driver was never the cause** — the suspect figure run ALONE peaked at
  2,823 MB of 9.7 GB with ~7 GB available at every kill. ▶ **A remedy that appears to work is not
  evidence for the diagnosis that motivated it** — per-figure invocation got 13 through, which read
  as confirmation and was coincidence. Three theories recorded as WRONG: concurrent load, large
  artwork, figure count. → `[[figure-run-oom-buy-per-figure]]`
- ✅ **Nothing is lost when a run is killed** — all-or-nothing per figure held across four kills.
- ⚠️ **Do not filter figures by a `CNX_Chem_NN_` name prefix.** `CNX_Chem_14_03_FishLemon` lives in a
  **ch04** module and routed correctly everywhere; two ad-hoc counts here filtered by name and
  undercounted.
- ⚠️ **Give a todo file a TRAILING NEWLINE** — `while read` drops the last line, and it silently
  skipped a figure. Caught only by comparing attempted against expected.

---


<a id="g1-9304"></a>*From line 9304 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-12 (EVENING)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — 🔴 **FINISH ch03 AND ch04'S FIGURES. ~35 ISK. DO NOT BUY A NEW CHAPTER FIRST.**

🔴 **CORRECTED BY [USER] 2026-09-12, AND THE ERROR IS INSTRUCTIVE.** The first version of this
block said *"buy a chapter: text AND figures, together, as one unit"* — correct as a RULE and wrong
as the NEXT ACTION, because **two chapters already have their text and are sitting half-done**:

| chapter | text | figures | |
|---|---|---|---|
| **ch03** | bought (twice, ~2,120 ISK) | **15 translated, 0 bought** | **incomplete unit** |
| **ch04** | bought (~1,423 ISK) | **18 translated, 1 bought** | **incomplete unit** |

▶ **Buying a new chapter's text while these two wait is exactly the second-editor-visit failure the
one-unit rule exists to prevent** — and it is the same thing [USER] already ruled on 2026-09-06
(*"do not buy chapter 5's text before a chapter's figures have actually been run"*). **The rule was
written into the loop plan and then not applied to the state the project was actually in.** A rule
stated in the abstract does not apply itself to the case in front of you.

✅ **AND IT IS THE CHEAPEST THING AVAILABLE: 33 figures at ~1 ISK measured ≈ 35 ISK**, against
~1,240 for the cheapest new chapter. It converts **~3,540 ISK of already-spent text** from two
half-finished chapters into two chapters an editor can actually be handed.
✅ **All 33 are reachable** — the 9 + 8 that were invisible this morning were closed by P2 today.
✅ **And it is the real M5 gate**, which asks for *one chapter's figures processed end to end
unattended* — something one more single figure would not demonstrate.

✅ **ch03 IS DONE — 15 of 15 translated figures bought, ~15 ISK, VERIFIED BY VALUE: 66 of 66
translated labels present in the published SVGs, 0 English residue, negative control confirms the
matcher can still miss.** All 15 structurally clean (basename matches, `composedHash` stamped, no
`state` key). 26 figures correctly classified `copied` and never paid for.

✅ **ch04 IS DONE TOO — 19 of 19, 103 of 103 labels reach the published SVGs, 0 real English
residue.** Both chapters are now whole units: text and figures, ready for an editor's single pass.

🔴 **RUN PAID FIGURE WORK IN THE FOREGROUND, IN MODEST BATCHES — A LONG-RUNNING *BACKGROUND* TASK
IS KILLED, AND THE DRIVER IS NOT THE CAUSE.** Four background kills on 2026-09-12; the same work in
the foreground did 6 figures at a time, twice, cleanly. ⚠️ **An earlier version of this entry, and of
the loop plan and memory, claimed "a chapter-wide paid run exhausts memory; buy one figure per
invocation" — WRONG about cause and remedy, and committed before the controlling measurement
existed.** A per-figure loop was then killed too. What settled it: the supposedly-guilty figure run
ALONE succeeded at **2,823 MB peak of 9.7 GB**, with ~7 GB available after every figure and at each
kill. ▶ **A remedy that appears to work is not evidence for the diagnosis that motivated it** —
per-figure DID get 13 through, which read as confirmation and was coincidence. Full account → the
loop plan's Step 3 and `[[figure-run-oom-buy-per-figure]]`.
✅ **Nothing was lost across any of the four kills** — all-or-nothing per figure held every time.
⚠️ **Three theories that were WRONG:** concurrent load, large artwork, figure count per invocation.
⚠️ **Two verification false alarms, both from my own checker, both instructive:** a contiguous
14-char probe misses a label the composer WRAPS across `<text>` elements (tell: `is=0` with
`en_residue=0` describes a blank figure — not physically possible); and a residue check fires on
EN == IS pairs like `HCl(g)` or `H2, Raney Ni`, where the model correctly changed nothing.
**Exclude `norm(EN) == norm(IS)` before counting residue.**

**THEN, and only then, the next new chapter** — text and figures together, as one unit:

✅ **EVERYTHING THAT WAS BLOCKING IS MERGED. THE LOOP IS READY AND THE PAID PATH IS PROVEN.**

| | | |
|---|---|---|
| **#462** | G1 subtracts the §C18 baseline — **M1's gate PASSES on `main`** (G1 0.0% both books, over-bar section absent, `examined` still 1954) | merged |
| **#463** | P2 — container-built media carry `src`; **the editor can now see them** | merged |
| — | **First real paid figure run**, `CNX_Chem_04_03_flowchart`, ~1 ISK, verified end to end | `7fe87d6f` |

🔴 **THE ORDERING IS THE RULING AND IT IS NOW IN THE LOOP DOC (Step 3): FIGURES IMMEDIATELY
AFTER THAT CHAPTER'S TEXT, BEFORE ANY EDITOR OPENS IT.** One-pass edit + one-pass approval means
the editor sees a module **once**. ▶ **Text and figures are ONE unit of work per chapter; batching
several chapters' figures "later" is the same reversal by another name.**

### ✅ WHAT THE FIGURE TRACK ACTUALLY DOES NOW — measured, not asserted

**The paid path works.** Sidecar minted, SVG composed and published, `image-mapping.json` already
carrying the swap, identity seam held **through** payment. With **no glossary on the wire**:
`Molar mass → Mólmassi` · `Stoichiometric factor → Efnajöfnustuðull` · `Avogadro's number → Tala
Avogadros`. Verified **by VALUE with English controls at 0**, and 19 sendable blocks → 15 unique
keys → 15 sidecar entries with the set difference **empty both directions** (the 4-block gap is 4
genuinely duplicated labels; the ×2 counts in the SVG corroborate it).

**P2's effect, book-wide:** media nodes with `src` **97 → 265**; without `src` **169 → 1** (ch13/
m68801's alt-less stub, which MUST stay); **without `src` but carrying a PAID alt segment 168 → 0**
— the defect class is empty. Chemistry panel-unreviewable **197 → 29**. ch03 and ch04 R7 gap
**gone**. Text-bearing AND panel-invisible: **62 → 6**.
⚠️ **`02-for-mt/` diff EMPTY book-wide — the ~2,480 ISK of paid MT is untouched, and the fix mints
ZERO segments** (the three sites already called `addSegment`), so no positional `auto-N` id moved.
**21 added lines in ch03+ch04 and 168 book-wide, both predicted exactly.**

### ❓ OPEN FOR [USER]

- **Q2 — which chapter, and authorise the spend.** ch13 ~1,287 ISK est. (figure pre-flight already
  run: 14 figures, 9 translated) · ch16 ~1,237 (pre-flight not run) · avoid ch18 ~3,132. Billed
  ≈ 0.68–0.75×, **ratio not constant — quote a range**. Figures add ~1 ISK each.
- **Q1b — the collisions baseline is a WORKLIST that has silently shrunk.** Chemistry lists 11
  accepted competitions, only `si` still fires; organic lists 3 and fires 0. G1 now names the
  resolved ones on every run. Data change, no gate effect.
- **Q1 residue — the 2026-09-05 "a chemical symbol keeps its symbol" ruling is STILL UNAPPLIED.**
  The `si` competition is still in the data; **`Si`-only remains a measured regression** (un-omits
  the survivor onto the paid wire, 1,703 → 1,704, against 141 occurrences).
- **Q4 — the three in-domain rows** (`addition → álagning` 4649 · `valence` 4764 · `chemical
  substance` 4815). Unblocking only because the glossary is off the wire.
- **NEW — the 29 appendices table-cell alts.** Same consumer predicate as P2, but `buildTable`
  omits `src` `if (!media.id)` **deliberately and documented twice (§C88)**. Lifting it reverses a
  written ruling and would close the last 6 text-bearing invisible figures. **Your call, not a
  fourth line of a patch.**
- **NEW — the ~304 other June SVGs.** `CNX_Chem_04_03_flowchart_IS.svg` was REPLACED, not created:
  the committed version came from `9269fcda` (2026-06-26, "localize chapter 1-9 figures (305
  translated SVGs)") and is visibly broken — 8 `<text>` elements where the new one has 25, labels
  DOUBLED (`MólstyrkurMólstyrkur`) and distinct labels MERGED into one element. 🔴 **Whether the
  other ~304 share it is UNMEASURED, and "305" comes from a commit subject, not a count.**

### ⚠️ TRAPS MEASURED TODAY, FOR THE NEXT PAID RUN

- 🔴 **DO NOT RUN A PAID FIGURE BATCH CONCURRENTLY WITH ANYTHING HEAVY.** The first attempt was
  killed by the OOM killer while a full vitest suite and a 10-agent workflow shared the box.
  ✅ **Nothing was stranded** — no sidecar, no tree change, no evidence of a billed call, figure
  stayed eligible: the all-or-nothing design surviving an *external kill*, not just a non-zero
  exit. But a chapter is ~20 min of Ghostscript/pdfplumber at 200 dpi on a 9.7 GiB box.
  **`free -h` and `df -h /tmp` first.**
- 🔴 **A SUITE THAT BREAKS WHEN THE PIPELINE IS USED FOR REAL IS MEASURING THE WRONG THING.**
  `7fe87d6f` — the first purchase — turned **7 tests red on `main`** with no code change, because
  they assert against the REAL corpus and assumed nothing had ever been bought (one was named
  *"… no figure has a sidecar (the real corpus today)"*). Repaired in #463 at the seam:
  `sidecarExists` is injectable alongside `readSidecar`, and one `PRISTINE` helper stubs **both
  halves of the same question**. ▶ **A pin on "how much have we bought so far" is a countdown.**
- 🔴 **NEVER SEARCH `02-structure` FOR AN IMAGE BASENAME TO ASK WHETHER ITS NODE EXISTS.** The
  basename only enters via `src`, so a node missing `src` returns 0 **BY CONSTRUCTION** — "absent
  entirely" and "present but unkeyable" are indistinguishable to it, and they are different
  defects with different fixes. **Key on the media ID.** Made three times against
  `figure-enumerate.cjs` now, including by this session, which reported "P2 is refuted" on it
  before a peer session's independent census corrected it.

✅ **RESOLVED 2026-09-13 BY [USER]: DEPLOYED, AND THE PANEL RENDERS REAL SIDECARS WITH EDITABLE
LABELS.** Observed on **m68710**, which lists exactly `CNX_Chem_04_02_HClsoln` and
`CNX_Chem_14_03_FishLemon`, labels below each, suggestions saveable. ✅ **Cross-checked against the
source and it is the COMPLETE and CORRECT set**: m68710 references 6 images, the other 4 are
photographs classified `copied` with no text — so *text-less figures skipped and counted* is
confirmed by their ABSENCE from the panel, not merely by a tally.

🔴 **M5's GATE IS THEREFORE MET IN FULL, AND THE LAST CLAUSE WAS THE ONE NOTHING HERE COULD CHECK.**
It reads *"one chapter's figures processed end to end unattended, writing a sidecar AN EDITOR CAN
ACTUALLY SEE"* — 34 figures across two chapters, verified by value, and now seen by an editor. That
half had been UNVERIFIED since the machinery was built; a session cannot authenticate, and
`renderFigureCards([])` renders identically on empty, on `!res.ok` and inside a bare `catch{}`, so
the UI could never have settled it either.

⚠️ **`CNX_Chem_14_03_FishLemon` IS A ch14-NAMED FIGURE LIVING IN A ch04 MODULE, AND EVERYTHING
ROUTED IT CORRECTLY** — the pipeline keys on the module that references an image, never on the
chapter number in its filename. ▶ **Do not filter figures by a `CNX_Chem_NN_` name prefix**; two
ad-hoc counts in this session did exactly that and undercounted.

---


<a id="g1-9453"></a>*From line 9453 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-12** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — 🔴 **M6, AND THE GATE THAT GUARDS IT IS UNMET. READ ① BEFORE PICKING A CHAPTER.**

🔴 **THE 2026-09-10 BLOCK'S HEADLINE — "P0 IS GONE; NOTHING BLOCKS IT NOW" — IS TRUE OF P0 AND OF
NOTHING ELSE, AND THE GAP IS NOT SUBTLE: M6's OWN STATED PRECONDITION IS M1, WHOSE GATE FAILS TODAY.**
P0 really is closed (`npm audit --audit-level=high` exits 0 in both trees, re-measured 2026-09-12).
▶ **But "P0 no longer blocks" was written as "nothing blocks", and the two are not the same
sentence.** Three things sit between `main` and an authorised paid chapter, all measured 2026-09-12,
all free to re-derive. ⚠️ **None was introduced by the P0 work** — two pre-date it by a week and the
third by three days; they were simply never in front of the session that wrote the headline.

#### ① M1's GATE FAILED — ONE ROW, AND THE [USER] RULING ON IT IS A WEEK OLD AND WAS NEVER APPLIED TO THE DATA

✅ **RESOLVED 2026-09-12, AS THE GATE ONLY — see Q1 below for exactly what moved and what did not.**
[USER] chose option (c): G1 now subtracts the §C18 baseline it was always specified to subtract, and
tier-0 passes. 🔴 **THE RULING IS STILL UNAPPLIED AND THE `si` COMPETITION IS STILL IN THE DATA.**
Everything below is the evidence as measured while the gate was red; it is kept because the exposure
analysis (MT wire, render side, the `Si`-only trap) is what makes options (a)/(b) decidable, and
none of it changed.

`node tools/remt-sweep.js --tier 0 --with-spawns` (redirect, never pipe) → **`efnafraedi-2e` G1
FAIL**, exactly one finding:

```json
{"kind":"glossary-competition","english":"si","candidates":["alþjóðlega einingakerfið","kísill"],"chosen":"kísill"}
```

G2/G3/G5 pass both books; G4 warns both (non-blocking); `lifraen-efnafraedi` passes G1. **This is the
identical row the loop plan's own Preconditions table names**, against which [USER] ruled
**2026-09-05**: *"a chemical symbol keeps its symbol. Neither casing may be translated."* ▶ **THE
RULING WAS MADE AND THE DATA WAS NEVER CHANGED. A RULING IS NOT A COMMIT** — the data-side twin of
this file's own *"a stated rule is not a guarantee the code honours it"*, and no gate anywhere watches
for a ruling that never landed.

⚠️ **BUT CLASSIFY IT HONESTLY: THE EXPOSURE IS ALREADY ZERO ON BOTH CONSUMER SIDES, SO THIS IS A RED
DETECTOR OVER A MITIGATED ROW, NOT A CORRECTNESS BLOCKER.** Measured on the real 1,705-term payload:
`formatGlossary` puts **1,703 on the wire** with `omitted = [SI, Si]` (control: `silicon → kísill`
still on the wire), and `resolveLabel` returns `Si → {value:'Si', source:'english'}` behind **two
independent** guards — the ≤ 2-char symbol guard and a pre-existing `"si":"si"` self-map in the
book's overlay (controls `silicon→kísill`, `mol→mól`, `Rate→hraði` all fire). `si` is also already
in `glossary-collisions-baseline.json`, so the C18 gate correctly does not fail on it.

🔴 **AND THE OBVIOUS REMEDY IS A MEASURED REGRESSION — NEVER DELETE `Si` ALONE.** Deleting **one**
`lang='en'` row removes the *omission* and puts the survivor **onto the paid wire** (1,703 → 1,704),
against **64 `SI` occurrences in 9 files / 77 `Si` in 21 files** across the 219-file chemistry
`02-for-mt` corpus. Deleting **both** is safe but **exactly wire-neutral** (1,703 → 1,703): it changes
not one byte reaching the paid MT, turns a detector green, and reddens three further pinned
assertions. ▶ **So the three options are (a) accept the gate as satisfied in substance, (b) delete
both rows knowing it is cosmetic, or (c) narrow G1 to subtract `glossary-collisions-baseline.json`,
which G1's own spec row already says it operates beyond. This is a [USER] call, not an engineering
one.** ⚠️ Removing `SI` costs the physics book conceptId 110, a correct uncontested entry — mitigated
only by that book being retired from the site under the 2026-08-22 ruling.

⚠️ **AND DO NOT LET ① LAUNDER THE THREE LIVE IN-DOMAIN ROWS.** `addition → álagning` (4649),
`valence → girðitala` (4764), `chemical substance → hreint efni` (4815) are present byte-identically
in **both** books. A same-segment A/B (identical SEG id, identical English) settles 4649, which the
register had contradicted itself on: glossary arm gave *"requires regular **additions** of various
chemical compounds"* → *"krefst reglulegrar **ÁLAGNINGAR** ýmissa efnasambanda"* (**a regular
levying**); the no-glossary arm produced it 0 times in **both** re-buys — a same-arm repeat, so not
§C133's 25.4% noise floor. **4649 is harmful in chemistry**, and it is unblocking today only because
the glossary is off the wire. Unprompted, the model picks `samlagning` for the reaction class and
`bæta við` for the ordinary sense, so the remedy is sense- or book-scoped, not keep-vs-delete.

#### ② THE RULING TO TAKE THE GLOSSARY OFF THE WIRE WAS HALF-APPLIED — ✅ **FIXED IN THE LOOP PLAN 2026-09-12**

🔴 **THIS, NOT ①, IS THE FINDING THAT COULD HAVE COST REAL MONEY.** [USER] ruled 2026-09-06 (quoted
verbatim in **§C133** — cited by section, never by line, because inserting this very block
moved that line by ~197)
to take the glossary off the MT wire. It was implemented for the **figure** leg (`153858a3`) and
**never for the text leg**: `tools/api-translate.js:1290` declares `noGlossary` **`default: false`**,
consumed at `:1826` — and the loop plan's **primary buy command omitted the flag entirely**, showing
it only bracketed, in the *retry* subsection 30 lines below. **Nothing gates on the arm — measured, with a
repaired control.** `glossaryArm` reaches `tools/lib/run-record.js` and IS written into the run record
as `arm:`, and remt checks DO read run records (`readRunRecord`, `remt-checks-mt.js:842`, consumed by
A2a/A4/A8) — **but the five fields they read are `chars`, `estimatedIsk`, `markersNormalized`,
`unwrappedCount`, `unwrappedByType`.** The token `arm` appears in the whole check layer exactly twice,
both in a **comment** calling it *"an input to the §C82 ③ glossary-arm decision"* — i.e. an input to a
HUMAN decision, not a gate. ⚠️ **The first attempt at this null was uninterpretable and looked fine:**
its control grepped `runRecord` while the function is `readRunRecord`, so the control silently matched
nothing and the "no check reads it" answer rested on an instrument never shown to work. `defineCheck`
(43 hits across the 5 files) is the control that fires. ▶ So the ruling was enforced by nothing but the
operator remembering an optional flag the documented command did not show.

▶ **PRACTICE WAS CORRECT, AND THAT IS PRECISELY WHAT MADE IT INVISIBLE:** all 13 ch03+ch04
provenance sidecars read `arm: "no-glossary"`. **A rule obeyed by habit reads exactly like a rule
enforced by the system, right up until the habit lapses.** `addition` is 8 chars →
`filterGlossaryForText` selects it by case-insensitive **substring**, in **23 of 23** chemistry
chapters; the damage lands *inside* the paid translation and the repair is a **paid re-run**.
✅ **`docs/plans/2026-09-05-per-chapter-loop.md` Step 2 now carries `--no-glossary` on the buy line,
the reason, and a post-buy `grep` that proves the arm.** Its `--dry-run` line was wrong in the same
block for a second reason and is also fixed — without `--force` it reports `To translate: 0` and
prices nothing.

#### ③ THE SUITE HAS DRIFTED BEYOND §C118's AUTHORISED RED SET

**A DATED READING, NOT A STATUS — live gate state is the Actions tab, per CLAUDE.md, and this number
is stale the moment anything merges.** Measured 2026-09-12 from the job log of run **34587995884**
(`gh api repos/…/actions/jobs/<id>/logs`, **1,156,741 bytes** — the byte-count control matters, because
`gh run view --log` returns exit 0 with **zero bytes** on a completed job and a by-name diff then reads
as *"the entire floor cleared"*):

| reading | Test Files | Tests |
|---|---|---|
| §C118-authorised baseline (run of 2026-09-03) | **9** failed / 373 | **19** failed / 5,805 |
| HEAD, run 34587995884 (2026-09-11) | **12** failed / 405 | **28** failed / 6,466 |

▶ **+3 files and +9 assertions beyond what §C118 signed off.** The `e2e` job is a **separate job** and
its conclusion is its own — read it there, not from this row. 🔴 **THE PART THAT MATTERS FOR THE LOOP:
four of the newly-red pins are CORPUS-INDEXED and drift FURTHER with every chapter bought**, and
at `tools/__tests__/remt-checks-mt.test.js:699` the three assertions run in the order
`expect(files).toBe(414)` → `expect(ids).toBe(60380)` → `expect(violations).toBe(0)` **inside one
`it()`**, so either corpus pin throwing leaves the third — the assertion that licenses the **blocking**
A2b charset gate — **unreachable in CI**. The live sweep still runs; CI
is blind to it. ⚠️ **Judge any merge from here by a BY-NAME diff of the failing set, never by "main is
red anyway"** — a red floor that grows on its own is the exact condition under which a real
regression arrives looking like weather.

#### ④ CORRECTIONS TO THE 2026-09-10 BLOCK

- 🔴 **"THE FIGURE PRE-FLIGHT CANNOT BE RUN FROM A FRESH CLONE — IT MUST HAPPEN ON [USER]'S BOX … IS
  [USER]'S TO RUN, not something a session can discharge remotely" — HALF RIGHT, AND THE HALF THAT IS
  WRONG COST AN OUTSTANDING ITEM A WEEK.** The *fresh-clone* clause is correct: `sources.local.json`
  is gitignored. But **a session running ON this box can run it**, and did, 2026-09-12:
  `node tools/figure-run.js --book efnafraedi-2e --chapter 13 --dry-run` → exit 0, VERDICT ok, **14
  figures = 9 translated / 2 copied-photo / 1 copied-textless / 2 unresolved, ~6.76 ISK** (0.5% of
  ch13's text cost), 3 of the 9 translated **not reviewable**. ▶ **"[USER] must run it" and "a session
  cannot" are different claims, and the block asserted the second from the first.** It is a
  **per-chapter** step and is discharged **for ch13 only**.
- **#459's "18 newly resolving figures" is +17, not +18** (875 → 892), reproduced by running both real
  resolvers over the same 1,148 basenames. 8 of them land in ch18.
- **Readers are on the 2026-08-19 build.** 249 of 251 chemistry content files return 200 sharing one
  `last-modified: Wed, 19 Aug 2026 14:37:16 GMT` — **and that timestamp is identical ACROSS BOTH
  BOOKS** (re-confirmed 2026-09-12 on chemistry ch03 + ch10 and organic ch03: one value, to the
  second), which is a single deploy snapshot rather than a per-file coincidence. **Decisive control**:
  organic `3-6-afbrigdi-etans.html` existed in the tree only 2026-09-02→09-05 and is **404** live,
  while a nonsense URL returns the same 404/162 b — so the instrument distinguishes *absent* from
  *present*, which a set of uniform 200s alone cannot. ▶ **September's re-MT of chemistry ch03 and organic ch03 has
  reached ZERO readers**, so every "hold" currently in force withholds an improvement and shields
  nobody — the trade this campaign has repeatedly stated and repeatedly re-inherited backwards.
- **Nothing is stranded.** `/api/health` → `status: ok`, `content_backup.last_status: "no_changes"`,
  and **[USER] confirmed 2026-09-12 that prod is up to date.**
  🔴 **A "12 COMMITS BEHIND" FIGURE WAS COMPUTED FOR THIS BLOCK AND IS WRONG — KEPT HERE BECAUSE THE
  WAY IT WAS WRONG IS THE POINT.** `git rev-list --count --first-parent c3cda2a0..main` really does
  return 12; the command was right and the **baseline** was invented, by reading the 09-09 block's
  "#458 deployed" as if it were the LAST deploy rather than *a* deploy. ▶ **The number was flagged in
  this same block as carrying an unverified premise, and the premise was falsified within the hour by
  asking the one person who knew.** A local repo cannot see prod's HEAD: `/api/health` carries no SHA,
  so **there is no instrument on this side that could have settled it** — which makes it a question to
  ASK, not a number to compute. ⚠️ **The standing hazard is unchanged and is not retired by this
  correction:** the cron never fetches by design, so a dev push to `main` still strands the next
  content tick until a deploy runs, and `/api/health` still reports `ok` throughout because it answers
  *"is the cron alive?"*, never *"is anything unpushed?"*. **The mechanism is armed; it simply is not
  triggered right now.** **The
  loop's first content commit is a rejected non-fast-forward unless a deploy runs first**, and
  `/api/health` will keep saying `ok` throughout, because it answers *"is the cron alive?"*, never
  *"is anything unpushed?"*.

### ✅ SATURDAY RUNBOOK — the 2026-09-10 list, amended. Stop at the first surprise.

0. **①'s decision first** — it is the only item that gates the buy, and it is one question (below).
1. **Deploy** (`./scripts/deploy.sh`, on prod). It does **not** push — `grep -n 'git push' scripts/deploy.sh`
   returns nothing (control: `grep -an 'git '` → 6 lines) — so releasing a re-based content commit is
   the next cron tick or a human. Its `git pull --rebase origin main` (`:73`) is what levels prod.
2. **Pick the chapter and authorise that figure explicitly.** Estimates from the free
   `--dry-run --force` sweep; billed ≈ 0.68–0.75×, **ratio not constant — quote a range, never a point**:
   **ch13 ~1,287** (pre-flight done, figures ~7 ISK) · **ch16 ~1,237** (pre-flight NOT run) ·
   ch0 ~156 but 1 module — *does a 1-module chapter demonstrate M6?* · **avoid ch18 ~3,132**.
3. **Re-extract before paying.** `api-translate` reads the GENERATED `02-for-mt` and spawns no extractor.
4. **Figure `--dry-run`** on the chosen chapter — and read the *"translated but NOT reviewable"* list,
   not only the tally.
5. **Free source-anchored checks**: `source-roundtrip-check.js` (`--verbose`; it truncates at 4 per
   category otherwise) and `render-oracle-check.js --control`. **Run `--control` before believing a
   clean render result.**
6. **Then buy, with `--no-glossary --force`**, and verify the arm from the sidecars afterwards. Judge
   the run by `emitted → injected → RENDERED` **plus the paid-leg column**.
7. **Hand vefur its redirect rows BEFORE any sync.** **Measured by fetch 2026-09-12, with a
   nonsense-URL control returning 404/162 b in the same run** — the three `slug-map.mt-preview.json`
   files hold **13** rename rows (chemistry 5, organic 4, physics 4), and they are in **three
   different states**, so the row count is not the work:

   | state | rows | action |
   |---|---|---|
   | new name **404**, old name **200 serving** | **5** | ← **these need a redirect entry** |
   | new name **200 serving**, old name 404 | 4 | already migrated on or before the 08-19 build — **leave alone** |
   | physics (`edlisfraedi-2e`) | 4 | book retired from the site (2026-08-22 ruling) — out of scope |

   **The five, by their OLD path** (the redirect's `from`; the `to` is that row's value in the map):
   `efnafraedi-2e` → `chapters/03/3-2-akvordun-reynsluformula-og-sameindaformula.html` (499,575 b),
   `chapters/04/4-3-hlutfallaefnafraedi-efnahvarfa.html` (266,708 b),
   `chapters/04/4-5-magnbundin-efnagreining.html` (278,338 b) ·
   `lifraen-efnafraedi` → `chapters/03/3-2-alkanar-og-hverfur-alkana.html` (16,608 b),
   `chapters/03/3-7-afbrigdi-annarra-alkana.html` (14,864 b).
   ⚠️ **Organic ch03 3-2 has TWO old names collapsing onto one new one and only ONE of them serves**
   (`…-hverfur-alkana` is live; `…-alkanhverfur` is already 404). **Take the row by its measured state,
   never by its presence in the map** — a count of rename rows would have put 13 or 9 rows in front of
   vefur, 8 of them pointless and 4 of them for a retired book.

   Vefur gates each entry on `exactSectionExists`, so an entry landing early is **inert**; landing late
   is a reader-facing 404 window. **Early is the only ordering with no window.**

### ❓ OPEN FOR [USER] — ✅ Q1 IS ANSWERED; the buy is no longer blocked by a gate

- **Q1 — ✅ ANSWERED 2026-09-12 ([USER] chose option (c)): G1 now subtracts the §C18 collisions
  baseline, and the tier-0 gate PASSES — G1 0.0% on both books, over-bar section absent, `examined`
  still 1954 (unchanged, so the same population is judged).** Shipped as a PR off `main`, not a
  direct push. 🔴 **READ THE SCOPE, BECAUSE THE GATE AND THE RULING ARE DIFFERENT THINGS AND ONLY
  ONE MOVED.** What shipped is **SPEC CONFORMANCE**: the check's own spec row
  (`docs/superpowers/specs/2026-08-13-remt-check-battery.md:93`) has always read *"beyond
  `glossary-collisions-baseline.json`"* — and *"**reuse** `tools/validate-glossary.js`"* — while the
  implementation subtracted nothing, so a blocking gate was red on a row it was specified to
  ignore, and `validate-glossary.js` had been reading that same row as accepted all along.
  ⚠️ **WHAT DID *NOT* HAPPEN: the 2026-09-05 [USER] ruling that a chemical symbol keeps its symbol
  is STILL UNAPPLIED.** The `si` competition is still in the data; options **(a)** accept in
  substance and **(b)** delete both concept rows remain open, and **`Si`-only is still a measured
  regression — never do it** (it un-omits the survivor onto the paid wire, 1,703 → 1,704, against
  141 occurrences). ▶ **So "the gate is green" must not be read as "the glossary is clean", and G1
  will not tell you otherwise — measured, both arms, with a positive control: its message carries a
  COUNT, and the only headwords it names are the 10 RESOLVED ones. What names `si` is the baseline
  JSON and `node tools/validate-glossary.js --book efnafraedi-2e`.**
  ⚠️ **AND THE EXPOSURE WAS ALREADY NIL BEFORE ANY OF THIS, WHICH IS WHY (c) WAS SAFE:**
  `formatGlossary` omits both `si` candidates from the MT wire, and on the render side all 21 `Si`
  math labels resolve to `english` behind two independent guards.
- **Q1b — NEW, and free: chemistry's collisions baseline is a WORKLIST that has silently shrunk.**
  It lists **11** accepted competitions and only `si` still fires; the other ten
  (`am at cd er ir in no os pd pr`) were resolved and never removed. Organic: 3 listed, 0 firing.
  The file's own `_note` says *"Shrink it by resolving terms … do not grow it to silence the gate"*,
  and G1's message now names the resolved ones on every run. **Removing them is a data change with
  no gate effect — own item, or fold into whichever of (a)/(b) you pick.**
- **Q2 — which chapter, and authorise the spend.** Table in runbook step 2.
- **Q3 — P2's `src` fix (169 media nodes / 47 modules) before or after M6?** Free **if** it lands
  before the chosen chapter's step-1 re-extract: the alt segment id is `altElementId(media.id, 0)`,
  a function of the media id and **not** of `src`, and 147 of 168 carry no committed MT to invalidate
  (the other 21 are ch03+ch04, current vintage). **Against:** an extractor change minutes before the
  first authorised paid run is exactly what *"clean preconditions / stop at the first surprise"*
  exists to prevent.
- **Q4 — the three in-domain rows** (4649 / 4764 / 4815). None blocks M6 while the glossary is off the
  wire. Own item, or folded into the M1 PR?
- **Q5 — publication.** Readers are on the 2026-08-19 build. What *"demonstrated better"* evidence do
  you want before a chapter goes live?

⚠️ **UNVERIFIED — DO NOT READ AS CLEAN:** (a) **production's concept model** — the local
`sessions.db` holds 42 tables and **zero** `concept_*` (control: `terminology_translations` present),
so every DB-side glossary claim here is derived from the committed payload + the exporter code and is
**prod-only to confirm**; ✅ **(b) RESOLVED by [USER] 2026-09-12 — prod is up to date**; it had
read *"whether any deploy has run since 2026-09-08"*, and `/api/health` carrying no SHA is why no
session can answer it unaided; (c) box.com delivery completeness; (d) what the editor's
`findTermsInSegments` would suggest for `Si` on prod.

---


<a id="g1-9704"></a>*From line 9704 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-10** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — 🔴 **M6, SATURDAY 2026-09-12 AFTER THE 07:00 RESET. P0 IS GONE; NOTHING BLOCKS IT NOW.**

✅ **P0 IS CLOSED AND THE GATE AGREES.** `Security Audit` on `main` is **`success`** (run 1631,
`c9d21020`) — the job had failed on every run since 2026-09-09. Both trees exit **0** on
`npm audit --audit-level=high`. Landed as **seven merges**: #429 multer 2.3.0 · #453
express-rate-limit 8.7.0 · #413 uuid 14.0.2 · #426 mammoth 1.12.2 · #454 globals 17.12.0 · #456
eslint 10.10.0 + lint-staged 17.4.1 · **#460** nodemailer **9.1.1** (the in-range fix no Dependabot
PR offered). Full reasoning and the falsified premise → the amended **P0** block below, and the two
durable rules it produced are now in **CLAUDE.md § npm advisories**.

🔴 **THE M6 PRE-FLIGHT NUMBER, MEASURED TODAY — AND IT IS ROUGHLY DOUBLE WHAT THE DASHBOARD SAID.**
`node tools/api-translate.js --book efnafraedi-2e --chapter <N> --dry-run --force`, swept over
every chapter, **free, no paid call**:

| ch | mods | ISK | ch | mods | ISK | ch | mods | ISK | ch | mods | ISK |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1 | ~156 | 6 | 7 | ~2,452 | 12 | 9 | ~2,188 | 18 | 14 | **~3,132** |
| 1 | 8 | ~1,877 | 7 | 8 | ~2,856 | 13 | 6 | ~1,287 | 19 | 5 | ~2,052 |
| 2 | 9 | ~2,349 | 8 | 6 | ~1,645 | 14 | 9 | ~2,129 | 20 | 6 | ~2,099 |
| 3 | 6 | ~1,408 | 9 | 8 | ~2,175 | 15 | 5 | ~1,357 | 21 | 8 | ~2,114 |
| 4 | 7 | ~1,884 | 10 | 8 | ~2,772 | 16 | 6 | ~1,237 | app | 13 | ~1,627 |
| 5 | 5 | ~1,624 | 11 | 7 | ~1,813 | 17 | 9 | ~1,399 | | | |

**Whole book: 170 modules · 4,363,109 chars · ~43,631 ISK estimated.** Mean **~1,909**/chapter,
range **156 → 3,132**. ▶ **CONTROLLED, not asserted: the per-chapter sweep and an independent
whole-book run agree to the BYTE (4,363,109 both ways), and the module counts sum to exactly 170.**
⚠️ **This is an ESTIMATE and the register's own billing evidence says actuals run under it** — the
2026-09-05 re-MT billed **0.68× its estimate**, described there as *the bottom of the measured
band*. **Do not treat 0.68 as a constant; it is one chapter.** ▶ **The correction that matters is
not the estimator, it is the EXTRAPOLATION: the "~1,060–1,423 ISK/chapter → ~21,000 remaining"
figure generalised a narrow early sample. ch03 estimates at 1,408 — inside that band — so the band
was never wrong about ch03; it was wrong about every chapter unlike ch03.** Chapters vary **20×**.
⚠️ **`--dry-run` WITHOUT `--force` is useless here and reports `To translate: 0`** (file-existence
skip, per CLAUDE.md). The pre-flight command is the one above, `--force` included.

🔴 **THE FIGURE PRE-FLIGHT CANNOT BE RUN FROM A FRESH CLONE — IT MUST HAPPEN ON [USER]'S BOX.**
`figure-text.config.json` points at **`sources.local.json`**, which is gitignored and holds
machine-specific absolute paths to the two box.com artwork trees. A clean checkout has neither.
▶ **So the 09-09 instruction "run `--dry-run` on the chapter first and read the tally" (18 newly
resolving figures, ch18/ch19 gained most) is still OUTSTANDING and is [USER]'s to run**, not
something a session can discharge remotely.

### ✅ SATURDAY RUNBOOK — in order, stop at the first surprise
1. **Pick the chapter from the table above** and authorise that figure explicitly. ch0 (~156) is
   the cheapest live rehearsal; ch13/ch16 (~1,240–1,290) are the cheapest *real* chapters; **avoid
   ch18 (~3,132) for a first loop.**
2. **Deploy first if it has not happened** — eight pushes to `main` on 2026-09-10 strand prod's
   content backup until a deploy runs (bounded, released by `deploy.sh`'s rebase; the deploy does
   **not** push, so releasing the commit is a second manual step).
3. **Re-extract before paying.** `api-translate` reads the GENERATED `02-for-mt/`; a bare `--force`
   without re-extraction re-translates the old English and exits 0.
4. **Run the free source-anchored checks** — `tools/source-roundtrip-check.js` (with `--verbose`,
   it truncates at 4 per category otherwise) and `tools/render-oracle-check.js --control`. **Run
   `--control` before believing a clean render result.**
5. **Figure `--dry-run` on the chapter** and read the tally, per the block above.
6. **Then buy**, and judge the run by `emitted → injected → RENDERED` plus the paid-leg column.

⚠️ **UNCHANGED AND STILL TRUE — everything in the 2026-09-09 block below except its P0 section**:
both figure PRs merged (#458 deployed, #459 needs no deploy), the raster ruling, [USER]'s priority
order (**structure → text → images**), and P1–P5. Read it for those.

---


<a id="g1-9769"></a>*From line 9769 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-09** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — 🔴 **M6: THE FIRST *AUTHORISED* PAID FIGURE RUN. THE FIGURE TRACK IS AS READY AS IT WILL GET.**

Resuming after the weekly usage reset (**Saturday 2026-09-12, 07:00 Atlantic/Reykjavik**). Mission
unchanged: **re-MT the text and the images, chapter by chapter.**

✅ **BOTH FIGURE PRs ARE MERGED AND ON `main`. NOTHING IS UNCOMMITTED OR UNPUSHED.**
- **#458 `c3cda2a0`** — §C139 tier 1, the review panel reads **four** constructs, not one.
  **DEPLOYED by [USER] 2026-09-08.** Chemistry panel reach 627 → **951** of 1,148; organic
  1,918 → **2,163 (all of them)**.
- **#459 `0b325cb5`** — artwork lookup tolerance. Chemistry resolution 875 → **892**.
  🔴 **NO DEPLOY NEEDED** — `experiments/figure-text-translation/` is Python invoked by the CLI
  driver; `server/` never loads it. (Contrast #458, which did need one.)

⚠️ **BEFORE THE NEXT PAID RUN: 18 FIGURES NOW RESOLVE THAT NEVER DID.** They will be classified for
the first time and some will enter the spend path. **Run `--dry-run` on the chapter first and read
the tally** — ch18 and ch19 gained most.

🔴 **THE RASTER-ONLY QUESTION IS SETTLED AND IT IS NOT A CODING PROBLEM.** [USER] eyeballed all 256
chemistry images with no vector: **~176 need nothing** (clean Lewis structures, photographs),
**~60 are simple label swaps** (≈5 min each, ≈6–7 h total), **~20 are complex**. Ruling: translate
what the vector track can, **pipe the rest through untranslated**, and replace by hand on an
official, registered route. ▶ **Design + procedure + what was decided against:
[docs/plans/2026-09-09-raster-figure-manual-replacement.md](2026-09-09-raster-figure-manual-replacement.md).**
Five automated approaches were explored and all rejected; the reasoning is in that file so nobody
rebuilds them.

🔴 **[USER] PRIORITY ORDER, AND IT GOVERNS EVERYTHING: 1. STRUCTURE (CNXML to OpenStax standards)
· 2. TEXT (all source text through the pipeline and editable) · 3. IMAGES (MT what is possible, pipe
the rest, log the remainder in the editor UX).** ▶ Structure and text are where the **silent**
failures live; images are where the **loud** ones do. Image work never pre-empts text work.

### 📋 OUTSTANDING WORK, BY PRIORITY — nothing here is in flight

**P0 — SECURITY.** ✅ **CLOSED 2026-09-10 — both HIGH advisories are gone and `audit` exits 0 in BOTH
trees, measured (`found 0 vulnerabilities`, all levels, paired with `npm ls`).** Landed as six
Dependabot merges (#429 multer 2.3.0 · #453 express-rate-limit 8.7.0 · #413 uuid 14.0.2 · #426
mammoth 1.12.2 · #454 globals 17.12.0 · #456 eslint 10.10.0 + lint-staged 17.4.1) plus one in-range
`npm update nodemailer`. 🔴 **THE BLOCK BELOW IS KEPT AS EVIDENCE AND ONE OF ITS CLAIMS WAS FALSE —
READ THE AMENDMENT.** History, as written 2026-09-09: **Not caused by any recent change**: all four
dependency files are byte-identical across
#459, and `main` passed on 2026-09-08 14:25Z then failed 2026-09-09 08:11Z, because `npm audit`
reads the LIVE advisory database.
- **`nodemailer` ≤9.1.0 (high)** — recipient-domain validation bypass via RFC 5322 comment
  mis-parsing **and** IDN/punycode, both leading to **delivery to an attacker-controlled domain**;
  plus quadratic-time DoS in the address parser. 🔴 **The server sends editor notifications, so this
  is not theoretical.**
- **`multer` ≤2.2.0 (high)** — four DoS advisories plus a file-size-limit bypass via a `fileFilter`
  race.
- **`vitest`/`@vitest/mocker` (moderate, root)** — path traversal / arbitrary file read.
⚠️ **CLAUDE.md's rules apply and are not optional:** never `npm audit fix`; check whether the
EXISTING semver range already admits the patched version (`npm update <pkg>`, a three-line diff)
before reaching for `overrides`; a bare `>=X` override crosses majors silently; pair a green `audit`
with `npm ls <pkg>`, because a green audit is not evidence an override resolved sanely.

✅ **BOTH FIXES ARE ALREADY OPEN AS DEPENDABOT PRs — DO NOT HAND-ROLL THEM.** Found 2026-09-09 by
listing open PRs rather than assuming there were none:
- **[#429] multer 2.2.0 → 2.3.0.** `server/package.json` declares **`^2.2.0`**, so the caret range
  **ALREADY ADMITS** the patched version — this is the three-line `npm update multer` case, exactly
  the check CLAUDE.md says to make before reaching for anything heavier. **Take it first; it is the
  cheap one.**
- **[#455] nodemailer 9.0.5 → 10.0.0.** `server/package.json` declares **`^9.0.5`**, which does
  **NOT** admit 10.x. 🔴 **This is a MAJOR bump, not a patch** — it needs the API surface checked
  against `server/services/notifications.js`'s `sendEmail`/`generateEmailHtml` path before merging,
  and it is the one whose advisories matter most (recipient-domain bypass on a server that sends
  editor mail).
⚠️ **Neither PR has been rebased since the advisories were published**, and `mergeable=UNKNOWN` on
both — re-run the checks after rebasing rather than trusting a stale green. **8 other Dependabot PRs
are also open** (#413, #414, #426, #427, #453, #454, #456) plus the UX audit #367; none is on the
P0 path.

🔴 **AMENDED 2026-09-10 — THE `#455 IS A MAJOR BUMP, SO WE MUST TAKE IT` PREMISE WAS FALSE, AND THE
RULE THE BLOCK ITSELF QUOTES IS WHAT REFUTES IT.** The entry above reasoned: `^9.0.5` does not admit
`10.x`, therefore the major bump is the route. **It never asked whether a patched 9.x exists.**
`npm view nodemailer versions` lists **9.1.1**, and every one of the four advisories is scoped
**`<=9.1.0`** — so the existing caret range **already admitted the fix**, exactly as it did for
multer. ▶ **THE TELL WAS IN THE ADVISORY RANGE ALL ALONG: `<=9.1.0` names a boundary, and a boundary
implies something on the other side of it.** A range ending at `9.1.0` is not evidence that `10.0.0`
is the next release; it is evidence that **something above 9.1.0 is fixed**, and the registry says
what. ⚠️ **The generalisation, because this is the second premise in two days to survive by never
being executed: `npm view <pkg> versions` is two seconds and settles it — run it before classifying
any advisory as forcing a major.**
- ▶ **AND #455 COULD NOT HAVE BEEN VALIDATED EVEN IF TAKEN.** `sendEmail`/`isEmailConfigured` have
  **zero** references outside `notifications.js` — no test calls them — and **no `SMTP_*` variable is
  set in any workflow**, so `isEmailConfigured()` is false in CI and the **lazy**
  `require('nodemailer')` at `notifications.js:224` never executes. **A green CI on #455 would have
  proved that nodemailer 10 installs, not that it works.** Its own advisories are the ones that
  matter most (recipient-domain bypass on a server that really does send editor mail), which is
  precisely why the untestable route was the wrong one. ✏️ *Corrected 2026-09-30 (§C197): prod has no `SMTP_*` configured at all. None is in `server/.env`, the unit or the live process, and the journal holds no email line since 2026-09-01. So it sends no editor mail today. The reasoning about the untestable route stands.*
- ✅ **Shipped instead:** `npm update nodemailer` → **9.1.1**, a 4-line lockfile diff, `found 0
  vulnerabilities` at all levels. **#455 to be CLOSED, not merged.**

⚠️ **`vitest` (moderate, root) IS DELIBERATELY NOT FIXED, AND THE REASON IS MECHANICAL RATHER THAN A
JUDGEMENT CALL.** It does **not** gate: `security.yml` runs `npm audit --audit-level=high` and the
advisory is **moderate**, so the root tree exits **0** with it present — the red was **only ever the
server tree**. And the in-range bump is **not currently installable**: `vitest@4.1.11` exists and
`^4.1.10` admits it, but **every** route to it (`npm install`, `npm install vitest@4.1.11`,
`npm update --package-lock-only`) dies on **npm 10.9.7** with `Cannot read properties of null
(reading 'edgesOut')`. **Controlled twice:** the identical command on the identical tree **without**
the vitest bump exits **0**, and removing the `overrides` block does **not** help — so it is neither
a broken tree nor the overrides, it is vitest 4.1.11 specifically under this npm. ▶ **This is a
second, independent reason to want npm 11** — see the Node 22→26 note in CLAUDE.md, which already
frames that upgrade as an npm-10→11 lockfile migration rather than a runtime bump. **Do not reach
for an `overrides` pin to force it**; a bare `>=` there is the documented way to cross a major
silently, on the package that runs every test.

⚠️ **TWO DEPENDABOT PRs REMAIN OPEN ON PURPOSE — they are not oversights.** **#427** (`@xmldom/xmldom`
0.9.11 → 0.9.12) is **already satisfied**: `745d2766` closed that advisory in-range and main's
lockfile has carried **0.9.12** since; the PR only raises the declared floor and changes **no
installed version**. **#414** (`@monyone/aho-corasick` 1.5.8 → 1.5.10) is the **only exact-pinned
dependency of the 17** in `server/package.json`, its consumer `server/lib/termAutomaton.js` opens by
warning that occurrence enumeration must keep **byte-identity with the old behaviour**, and the
strongest guard on it — `server/__tests__/findTermsGolden.test.js` — is the **pre-existing §C118 ㉑
red that dies in `beforeAll`**. **No advisory forces either.** ▶ **A behaviour-sensitive bump whose
golden guard is currently dead is one to take deliberately, with the guard repaired first — not as
dependency hygiene.**

**P1 — the editor-UX gap that the raster ruling depends on.** The figures route skips any figure with
no sidecar (`server/routes/segment-editor.js:612`), so a raster-only image cannot appear in the panel
and there is nowhere to record "does not need translation". `figure_review` is keyed on
`(book_id, basename)` alone and needs no sidecar, so this is a route change plus a state vocabulary,
not new infrastructure. 🔴 **`replaced` must be DERIVED from the file + the mapping row, never a
ticked box.** Full design → the raster plan above.

**P2 — [CODE] the extractor drops `src` on 169 `type:'media'` nodes across 47 chemistry modules.**
Those images ARE in `02-structure` carrying a full alt segment; only the `src` is missing, so they
cannot be keyed and stay out of the panel. **Re-extraction with today's extractor reproduces it byte
for byte — the fix is at the EXTRACTOR.** Only 62 of the 197 remaining hidden images carry text at
all (7.5% of chemistry's figure text), so this is **not urgent and not a prerequisite for M6**.

**P3 — [CODE] the render-side badge is `<figure>`-scoped.** `cnxml-render.js` emits
`data-figure-review` only inside the `<figure>` renderer, so a newly-reviewable inline image lists in
the panel with no badge in the rendered preview. Needs a re-render to reach anyone once fixed.

**P4 — [CODE] two comments that name consumers which do not exist.** `structureOnly` filters
chapter-wide while the guard it is cited as protecting is per-module; `resolveFigureRequest`'s
comment justifies itself by naming `idx_figure_review_module` when **no production query filters on
`chapter` or `module_id` at all**. Pre-existing; the "a comment stating the rule is not the rule"
class.

**P5 — the driver's `unresolved` message is now known FALSE.** It says the artwork delivery "has a
hole here". [USER] has confirmed box.com is fully downloaded: there is no hole, the vector never
existed. Fix when the P1 states land, and split the outcome into honest names.

### 🔬 What this session measured that outlives it
- **Aspect ratio does NOT detect superseded artwork.** A scan flagged 38 chemistry figures at >25%
  disagreement with the published raster; of 4 checked by eye, **3 were false positives** (canvas
  padding, not layout change). Comparing INK EXTENT instead improves 20 of 38 and still flags all
  three. **No gate is built on it and none should be.** Exposure is nil anyway:
  `processFigureLive` returns early for anything but `translated`, so only `translated` figures can
  carry an artwork defect to a reader — **that predicate is what to check, not the ratio.**
- **Two REAL artwork defects were found and are refused in `figure-text.config.json`:**
  `CNX_Chem_19_03_Pattern_img` (published 2e re-oriented; box holds the old strip) and
  `CNX_Chem_19_01_BlastFurn` (artboard holds an OLD revision as an embedded bitmap beside the current
  vector — text extraction correct, published picture would show **two furnaces**).
- **`-dEPSCrop` is mandatory when converting EPS.** Without it Ghostscript pads to A4 (ratio 0.707)
  and every EPS reads as a geometry mismatch — it cost one good recovery a false verdict before it
  was caught.

---


<a id="g1-9931"></a>*From line 9931 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-08** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — 🔴 **DEPLOY §C139 TIER 1. THEN M6, THE FIRST *AUTHORISED* PAID FIGURE RUN.**

✅ **MERGED 2026-09-08 as [PR #458](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/458)
→ `c3cda2a0`, a **merge commit, not a squash** (this register cites the branch's individual SHAs;
spot-checked after the merge: 5 of 5 are ancestors of `main`). Branch deleted. 0 ISK, nothing under
`books/` touched.** The panel now reads **four** constructs instead of one. **Counts are §C139's and
are deliberately not restated here.**
✅ **Verified on `origin/main` BY CONTENT, never by the merge report:** `cellAlt` and `viaRank` are in
`tools/lib/figure-enumerate.cjs` there, and the corrected R7 string is in `tools/figure-run.js`.
🔴 **MERGED IS NOT DEPLOYED AND NOT LIVE — [USER] is deploying.** Until `./scripts/deploy.sh` runs,
**the panel serves the OLD predicate**, and the diff hides that: the only change under `server/` is a
**docstring**. `figureReviewService` requires the shared `.cjs`, so behaviour moves with the deploy,
not with the merge. ▶ **Verify by hitting the figures route once, not by reading the deploy's output**
— the code path is new even though the panel will still look empty (the route returns only figures
that already have a sidecar, and none exist yet; that quiet is expected, not evidence).
🔴 **THE PLAN'S CENSUS WAS AN UNDERCOUNT, AND SO WAS MY FIRST CORRECTION OF IT.** Obeying §C139's own
*"re-derive these numbers"* line found a **third** construct the plan never named. A five-lens
adversarial review then found a **fourth**, on the book neither the plan nor I had measured —
organic's entire remaining gap — plus the fact that my replacement diagnosis of the residue was
**itself false**, and green only because the guarding test's instrument was blind to the class it
claimed to bound. ▶ **Both corrections came from re-deriving rather than from reading, and the
second came from an adversary rather than from me.** Full account, with the measurements: §C139.

🔴 **DEPLOY IS NOT OPTIONAL AND THE REASON IS NOT OBVIOUS FROM THE DIFF: the only change under
`server/` is a DOCSTRING, and it is still a server change.** `figureReviewService` requires
`tools/lib/figure-enumerate.cjs`, so **the panel runs the old predicate until `./scripts/deploy.sh`
runs**. ▶ **Buying a chapter's figures before that deploy spends the editor's ONE pass on a panel
that cannot show the new constructs — the exact failure tier 1 exists to prevent.** Verify by
hitting the figures route, never by reading the deploy's own output.

⚠️ **A CLAIM THIS BLOCK MADE FOR ONE COMMIT — "organic barely benefits, this tier is
overwhelmingly a chemistry win" — WAS FALSIFIED BY THE REVIEW, AND IT WOULD HAVE STEERED M6.** It was
true of the three constructs then implemented and false of the book: organic's gap was a **fourth**
construct nobody had looked for, and reading it takes organic to **zero** unreviewable images —
proportionally a better result than chemistry's. ▶ **A "this book barely benefits" conclusion drawn
from constructs measured on the OTHER book is not a measurement of that book.**

**The gate — re-derive it, do not quote it:** the property that matters is that the full-suite
failing set is **identical BY NAME to `main` in both directions**, with the volatile `NNms` suffix
stripped and a planted sentinel row proving the comparator fires. `main` is red by design, so a count
means nothing here.
⚠️ **A PASSING-TEST DELTA IS A MOVING TARGET AND THIS BLOCK GOT IT WRONG ONCE.** It read *"passing
moved 6,410 → 6,424, and the +14 reconciles exactly"* — measured before the branch's own later
commits added more tests, so it was stale within the hour it was written. **A reconciliation is
evidence only against the run it was computed from.** Re-run the suite; the by-name set diff is the
gate.

✅ **DEPLOYED 2026-09-08 09:30 UTC BY [USER], AND VERIFIED BY CONTENT ON PROD RATHER THAN BY THE
DEPLOY'S OWN OUTPUT.** `633f60a9` is an ancestor of prod's HEAD; `tools/lib/figure-enumerate.cjs` is
on disk there and `figureReviewService.js` requires it, so **the shared enumeration predicate is
live** — the review panel and the driver can no longer drift. ⚠️ **The ordering was checked, not
assumed:** the file was written at 09:30:11 and the unit restarted at 09:30:21, so the running
process holds the new code. `/api/health` → `status: ok`.
🟢 **THE PREDICTED `content_backup: degraded` DID NOT MATERIALISE, AND THE REASON IS CHECKABLE
RATHER THAN LUCKY — the cron had `"Nothing to commit"`, so the merge push stranded nothing.** ▶ **So
the durable rule keeps its precondition: a dev push to `main` strands the backup only when the cron
has UNPUSHED CONTENT at that moment.** That is now twice in a row; do not read it as the rule being
wrong, and deploy promptly anyway.

⚠️ **THE ORDER OF THE LAST TWO IS A [USER] RULING (2026-09-08) AND IT REVERSES WHAT THIS BLOCK
FIRST SAID — IT HELD, AND THE BUILD VINDICATED IT.** §C139 lands **before** any chapter's figures
are bought. **The reason is the one-pass
ruling:** an editor sees a module ONCE, so a figure that is bought, composed and published but
cannot appear in the review panel ships **uncorrectable**. The two chapters whose text is already
paid for are exactly the ones that would suffer — **ch03 hides 22 of 41 images and ch04 hides 12 of
30** — while ch05 hides none, so the gap is not a constant and the chapter chosen for M6 changes how
much it costs. ▶ **Accepted cost of this order: tier 1 lands UNVERIFIABLE against live data**, because
the route returns only figures that already have a sidecar and none exist yet. Its tests carry the
proof instead of a live run; do not treat a quiet panel as evidence it works.
✅ **THAT DEBT IS PAID IN THE SHAPE IT WAS PROMISED: 7 ROUTE-LEVEL TESTS, 6 OF THEM WATCHED RED
AGAINST THE UN-WIDENED PREDICATE.** The predicate's own suite proves only that the function returns
records — **not** the claim the ruling rests on, which is that an editor can SEE and APPROVE one in
their single pass. ▶ **Widening the predicate also widened the WRITE surface**: the membership guard
in `resolveFigureRequest` now admits ~324 more chemistry basenames to approve and block-edit, and
nothing had exercised it. The suite carries its own negative control (a figure from another module
is still refused, and serves nothing), so deleting the guard outright cannot leave it green.

✅ **THE DRIVER IS BUILT AND MERGED. M5'S BOOTSTRAP DEADLOCK IS BROKEN.** All of Tasks 0b and 1–6b,
plus the §C138 `withComposedHash` fix.
→ **PR [#457](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/457) MERGED 2026-09-08**
as **`633f60a9`** — a **merge commit, not a squash**, deliberately: this register cites the branch's
individual SHAs throughout and a squash would break every one (spot-checked after the merge: 8 of 8
cited SHAs are ancestors of `main`). Branch deleted. **46 commits.**
✅ **Verified on `origin/main` BY CONTENT, never by the merge report:** `tools/figure-run.js`,
`tools/lib/figure-outcomes.js`, `figure-classify.js`, `figure-enumerate.cjs`,
`experiments/…/figure-prepare.py`, `figure-compose.py` and the committed PDF fixture are all present.

🔴 **DEPLOY IS THE NEXT ACTION AND IT IS NOT OPTIONAL THIS TIME — THIS BRANCH CARRIES A `server/`
CHANGE AND THE LAST ONE DID NOT.** `figureReviewService.js` now requires the shared
`tools/lib/figure-enumerate.cjs`, so the driver and the review panel cannot drift ([USER] chose this
over shipping it driver-only). **Behaviour is unchanged** — the moved body is byte-identical and the
five server figure suites report the same counts either side — **so nothing breaks by delaying, but
the panel runs the OLD copy of the predicate until a deploy.**
⚠️ **The merge pushed `main`, so prod's content backup may be stranded until that deploy**
(§ *Content delivery* in CLAUDE.md). ⚠️ **And `checks.content_backup` will read `degraded` for a
while afterwards — that is NOT a defect:** the check is `ok: !stale` and **only the cron writes the
heartbeat**, so fixing the condition by hand never clears it; it clears on the next healthy tick.
⚠️ **A deploy verification should hit the figures route once** — the code path is new even though the
behaviour is not.

✅ **THE `require(esm)` FLOOR IS CONFIRMED AGAINST PRODUCTION, NOT ASSUMED.** Both `engines` floors
moved `>=22.0.0` → `>=22.12.0` (pinned by an assertion in `ci-node-version.test.js`, mutation-verified).
Checked over SSH: `ritstjorn.service` runs `/usr/bin/node`, and that binary clears the floor.
🔴 **"WHAT NODE DOES PROD RUN" HAS THREE TRUE ANSWERS THAT DISAGREE IN THE MINOR — the system binary
the SERVICE runs, and nvm's own 22 (plus a v20 and a **v24**, the 2026-05-10 ABI incident's live
ingredient, defused only by `deploy.sh`'s `export PATH="/usr/bin:$PATH"`). The METHOD is the durable
part — resolve the service's MainPID to its own binary; the number moves on every apt upgrade.**
⚠️ **`engines` is ADVISORY here** (no `.npmrc`, `engine-strict` false, Node never reads it), so the
floor documents the requirement and does **not** enforce it. **What keeps `server/` safe is
structural — the ESM parser is required LAZILY and the server's path never reaches it.** Do not
flatten that to a top-level require on the strength of the floor.
✅ **Swept rather than assumed: `tools/lib/figure-enumerate.cjs` is the ONLY `require(esm)` site in
the repo**; every other `server/ → tools/lib` edge targets a `.cjs`.

**0 ISK. Nothing under `books/` was touched. No chapter published.** The first live paid run is a
separate [USER]-authorised step; `--dry-run` spawns the paid stage **zero** times, asserted on a
spawn counter.

**Acceptance is FREE and re-derivable — run it, do not quote it:**
`node tools/figure-run.js --book efnafraedi-2e --chapter 4 --dry-run` → exit 0, the tally sums to
the enumerated count (the driver asserts that itself), `failed-prepare` 0. **Chapter 11 went from
`VERDICT needs a human` to `VERDICT ok`** once the charset defect below was fixed.
🔴 **No test count and no CI verdict is recorded here** (§ One source of truth). What IS recorded is
the *property*: the failing set is **identical BY NAME to the branch point in both directions**,
with the volatile `NNms` suffix stripped and a planted row on each side proving the comparator
fires. Baseline and final sets are in the PR; re-derive from the Actions tab.

### 🔴 THE PLAN'S CENTRAL DESIGN DECISION WAS REFUTED BEFORE IT WAS BUILT — AND THIS IS THE LESSON
The plan keys `unreadable-text` on **`formTextXObjects > 0`**, because the OLD extractor could not
see text inside `/Form` XObjects (274 chemistry vectors — §C138, measured and correct **when
written**). **PR #452 replaced that reader the day after**, and pdfplumber descends into forms.
▶ Measured over the 817-figure read population: the rule fires on **216 figures, is wrong on 216 of
216, and has ZERO true positives anywhere in the corpus.** The plan's own named true positive,
`CNX_Chem_04_04_limiting`, is cited as `blocks: 0`; it measures **4 blocks, 4 sendable, clean
English**, and short-circuits to `translated` before the discriminator is reached.
✅ Now keyed on **`undecodedBlocks > 0`** (positive evidence), with `chars === 0 &&
formTextXObjects > 0` kept ONLY as a read-layer regression sentinel that has no corpus exerciser
today and says so in the code.
🔴 **A PREMISE DOES NOT ACQUIRE A DATE FROM THE DOCUMENT THAT CARRIES IT.** CLAUDE.md already states
this; here it cost nothing only because a read-only recon pass checked **193 plan claims against the
tree** before any code was written. **That pass is the reusable part of this session, not the code.**

### 🔬 The adversarial review — 30 raised, 27 confirmed by execution, 3 refuted, 25 fixed, 2 disputed
Five lenses over the whole branch, every finding handed to a separate agent told to REFUTE it.
**All three blocking defects live in SEAMS**, and each was found by running the code, never by
reading it:
- **Two ch21 figures de-hashed to ONE artwork file** — `…RadioDecay-d92b` (particle types) and
  `-e619` (decay types). Double spend, wrong picture published, `VERDICT ok`. 🔴 **Nothing
  downstream could see it: `figure-prepare.py` stages artwork AS the requested basename, so the
  identity check compared the name with itself.** Every guard was downstream of the substitution.
- **An unreadable sidecar was treated as "no sidecar"** — `readSidecar` returns `null` for *absent*
  and *malformed* alike, and "no sidecar = spendable" is what protects an editor's work, so a
  git-conflicted sidecar was re-bought and overwritten, destroying an approval, under a green
  verdict. **Same class as §C14 ③'s null glossary: a gate keyed on one representation of "nothing",
  walked past by another.**
- **A pdfminer debug token drawn on a published figure** — `CNX_Chem_05_02_FoodLabel` (chapter 5,
  the next chapter the loop reaches) has 28 sendable and 2 undecodable blocks; `sendable > 0`
  short-circuits, so it bucketed `translated` and the composed SVG carried two live `<text>`
  elements reading `(cid:127) 5% or less`. ▶ **The control that settles it: `artwork.svg` holds
  ZERO `<text>` elements** — strip-text removes every one and compose redraws them all, so there is
  no path where the original English survives instead. **Two earlier agents had flagged this exact
  gap as an "open concern" and moved on; running the chain turned it from a taxonomy quibble into a
  reader-visible defect.**
⚠️ **The 2 disputes were REFUSALS ON MEASUREMENT and both were right** — one proposed fix would have
made the driver print "could not decode this text" over figures with a complete font table; the
other's named trigger provably cannot produce the failure. **An agent that implements a finding it
measured as wrong is worse than one that argues back.**

### ⚠️ Found while doing the above — each with an owner, none blocking the merge
| what | where |
|---|---|
| **`strip-text.py` blanks 8 figures whose text is a CLIPPING path (`7 Tr`)** — bisected, scoped, **recorded not fixed**. Live exposure 0 (all 8 classify `copied-photo`) and **nothing enforces that**. Every text-based check passes on the wreckage; only pixels see it | `strip-text.py` docstring |
| **root `LICENSE`'s MIT→AGPL enumeration was stale** — 8 drifted lines, 1 edge whose file no longer exists, 2 real edges never written down. CLAUDE.md says re-derive it and never trust it; nobody had | root `LICENSE` |
| **`tools/figure-run.js` has been an unclassified `01-source` reader since it existed** — invisible to `source-write-guard` because every path literal lived in a variable, not the string the guard greps for. **A guard keyed on a SPELLING rather than a BEHAVIOUR** | `source-write-guard.test.js` |
| **A hand-picked basename charset refused a real figure and cost chemistry ch11** — `CNX_Chem_11_02_Fe(NO3)3_img`, the ONLY rejection among 3,311 enumerated figures across 56 chapters | `figure-prepare.py` |
| `applyPartialDriftGuard`'s refusal semantics, and `figure-compose.py`'s recompose-drift question | open design items, named in the code |
| **Enumeration is ALL images; the review panel showed only the `<figure>` subset.** ⏳ **MERGED, NOT DEPLOYED — the ⏩ RESUME owns that, and merged is not live.** The panel now reads four constructs; the residue is images `02-structure` has **no src-keyed node** for. ⚠️ **Do not restate the ch04 number here** — an earlier version of this row said "the driver names 8, not 10", which is a **`--dry-run` prediction** (the R7 line fires only on `outcome === 'translated'` and no chemistry figure run has ever happened), and it belongs to a command anyone can re-run | `figure-enumerate.cjs` |

⚠️ **`docs-check` fires on any `tools/**` change and regenerates `docs/_generated/`.** This branch
adds a tool, so the gate was red and no vitest run could see it. Regenerated and committed —
**expect this on every branch that adds a tool.**

---


<a id="g1-10117"></a>*From line 10117 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-07** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **BUILD THE DRIVER (M5 Tasks 0b, 1–6b).**

✅ **THE READ-LAYER ADAPTER IS BUILT, MERGED AND DEPLOYED.** The previous block's single next
action is DONE, and so is the merge decision that replaced it.
→ **PR [#452](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/452) MERGED
2026-09-07 16:33Z** as `3f28d9e1` (a merge commit — the 49 commit messages are the record, so it
was deliberately not squashed). Branch deleted. **[USER] deployed it the same day.**
✅ **Verified on `origin/main` BY CONTENT, not by the merge report:** `readlayer.py`,
`read_layer_accept.py` and `blockkey.py` are present, and a commit from every task is an ancestor.
⚠️ **The deploy shipped NO functional code — `git diff … -- server/` over the whole campaign is
empty.** Its job was the `git pull --rebase` that un-strands prod's content backup after a push
to `main`. **Do not read that deploy as having changed anything a pupil can see.**
⚠️ **`checks.content_backup` may still read `degraded` for a while, and that is NOT a defect** —
the check is `ok: !stale` and only the **cron** writes the heartbeat, so fixing the condition by
hand never clears it; it clears on the next healthy tick.

**What it did — the numbers are the harness's, re-run at close, not quoted from a report:**
figures the reader can read **530 → 816 of 817** · oracle disagreements (C3) **286 → 0** ·
C1 regressions **0** · per-run shape violations **6 → 0**. The one unread figure is genuinely
textless and the old reader *crashed* on it. **0 ISK — nothing was bought, nothing under
`books/` was touched.**

**Built:** `readlayer.py` (pdfplumber, behind the unchanged on-disk seam) · `read_layer_accept.py`
(the corpus-wide judge) · `strip-text.py` `/Form` descent that does not destroy artwork ·
`blockkey.py` (the ONE block-key rule, imported by four consumers) · `experiments/` declared
**MIT** in the root `LICENSE`.

**Evidence and its blindnesses:** `experiments/figure-text-translation/READ-LAYER-ACCEPTANCE.md`;
**figure-text STATUS is owned by `experiments/figure-text-translation/REGISTER.md`** — read it
there, it is not restated here.

### ⏭ AFTER THE MERGE DECISION — the driver, and NOTHING ELSE FIRST
🔴 **M5 IS STILL A BOOTSTRAP DEADLOCK AND THE DEADLOCK IS UNCHANGED.** The editorial correction
loop is already built (`figureReviewService.js`, the `…/figures…` routes, `figure-review-section`).
**Nothing runs because nothing mints the sidecar**, and both `writeSidecar` callers refuse if one
does not already exist. **The read layer was the blocker to building the driver; it is not the
driver.** → M5 plan Tasks 0b, 1–6b.
🔴 **`tools/figure-run.js` DOES NOT EXIST — it is Task 1's deliverable.** *(A plan line asserted
in the present tense that it did, and that claim reached the root `LICENSE` before the R5
implementer caught it. Corrected `3649bd58`. **A plan's present tense is a hypothesis.**)*
🔴 **DO NOT BUY CHAPTER 5's TEXT BEFORE M5 WORKS.** One-pass edit + one-pass approval means the
editor sees a module ONCE, so its figures must be present in that pass. ch03 and ch04 are bought
and unedited.

### ⚠️ Carried forward, each with an owner — none of these blocks the merge
| what | owner |
|---|---|
| `/Type0 /Identity-V` labels are one run per glyph, so some labels would be **bought as fragments** — a cost at PURCHASE time | register § ⑤ |
| the `fit_circle` guard is verified end-to-end but **has no committed assertion** — a regression there CRASHES, which is loud | register § ⑤ |
| **`C2b` now GATES.** 0 today; **its first red is a real finding, not a harness fault** | the harness |
| R3's `/Form` walk is a **no-op on EPS-sourced figures** — a property of ghostscript's `pdfwrite`, which emits no forms, not of EPS | `READ-LAYER-ACCEPTANCE.md` |
| C4 geometry: **143 of 530 figures move a block >1pt**; "just axis ticks" is refuted by its own control. Prior favours *correction*; the deciding instrument is a **composed-image diff**, which belongs with the driver | register § ④ |

### ⏭ §C139 — **MOVED TO ITS OWN NUMBERED SECTION**

It post-dates this block — measured and ruled **2026-09-08**, inside a ⏩ RESUME dated **2026-09-07** — so its census and its cheap tier now live beside §C137/§C138 as **§C139**, where `experiments/figure-text-translation/REGISTER.md`'s own pointer to "§C137/§C138/§C139" can land. **Ordering — when it lands relative to M6 — is the newest ⏩ RESUME's, not this block's.**

### 🔬 How this campaign was run, in one line each — the parts that changed outcomes
- **A five-lens adversarial review** of the whole branch, every finding handed to a separate agent
  told to REFUTE it: **31 raised, 21 confirmed, 10 refuted.** It found a `/Separation` tint read
  as a DeviceGray *level*, publishing solid-black labels **pure white** — invisible, with the
  English already stripped underneath. **No acceptance criterion compared fills at all.**
- 🔴 **FOUR separate instances of ONE defect shape: a membership test asking "does this exist
  somewhere?" where the question is "did we lose one we needed?"** — the block-key compare, C1's
  oracle tiebreak, the H2 font-vs-block gate, and C1b certifying a figure "decoded" on **one**
  shared character. **Look for the fifth.**
- **Ruling R-9 reproduced independently:** `pdf.make_stream` drops a figure from **8,927 to 435
  non-white pixels** while the text assertion passes on the wreckage. **Only pixels separate
  "text removed" from "figure destroyed".**

---


<a id="g1-10191"></a>*From line 10191 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-06 (EVENING — context handoff)** (superseded by the block above)

### ⏭ SINGLE NEXT ACTION — **BUILD THE READ-LAYER ADAPTER, against its written contract.**

✅ **THE PLAN IS REVISED TWICE AND COMMITTED** (`bfeb7887`, `61db65d7`, `237aff38`). §C137's 16 findings are folded in; a blind closure review of that revision then confirmed **8 more, 0 refuted** → §C138.
🔴 **AND THE READ LAYER IS NOW BEING REPLACED, NOT REPAIRED — [USER] 2026-09-06, recorded at [`docs/decisions/2026-09-06-figure-read-layer-respec.md`](../decisions/2026-09-06-figure-read-layer-respec.md).** The census that settled it is committed: `experiments/figure-text-translation/TEXT-COVERAGE.md` — **the hand-written extractor reads 496 of 779 text-bearing chemistry figures**, and `_deps.py`'s own docstring says *"this is an experiment, not a pipeline tool"*. **The LAYOUT half is kept.** Scope: re-spec the read side, bake off MIT readers first. ✅ **The contract is written** → [`docs/superpowers/specs/2026-09-06-figure-read-layer-contract.md`](../superpowers/specs/2026-09-06-figure-read-layer-contract.md) — nine `runs.json` fields, eight handling requirements (H1–H8) each with a measured exposure, and a five-part acceptance derived from the committed census. **The bake-off candidate reads 779 of 779 against our 504, with 0 real regressions on the measured `.pdf` set.**

✅ **THE CENSUS IS DONE AND COMMITTED — it is no longer a task, it is evidence.** `experiments/figure-text-translation/TEXT-COVERAGE.md` + its three runnable producers. That is what settled the replacement decision, and **Tasks 1–6b are no longer gated on producing it.**

✅ **R10 IS DISCHARGED, NOT CONTRADICTED — READ THIS BEFORE ACTING ON EITHER RULING.** [USER] ruled at ~17:30 (§C138 R10) that P9's size be **measured before being scoped**: repair + census + a **timeboxed spike** on hand-writing `/Form` descent. **The census and the bake-off ARE that measurement, and they returned an answer**: an off-the-shelf MIT reader already does `/Form` descent, CID decoding and `/Differences` — reading **779 of 779** against our **504** and correcting **107** figures we get wrong. ▶ **So the spike is COMPLETE and its verdict is "do not hand-write it."** The 19:05 decision record is R10's *outcome*, not its rival. **Nobody should run the P9 spike; nobody should hand-implement `/Form` descent.**

⚠️ **WHAT SURVIVES OF TASK 0, precisely — the split is NOT "read side dies, rest lives":**
| repair | file | verdict |
|---|---|---|
| P1, P2 | `extract.py` | **superseded** — the read layer is replaced. P2's *requirement* (an unreadable font must be REPORTED, never silently skipped) survives as contract **H2** |
| **P3** | `figtext.py` | ✅ **SURVIVES — `figtext.py` is the LAYOUT layer, which is KEPT.** *(A banner in the plan mis-filed this as read-side; it is not.)* |
| P4 | `emit-blocks.py` | **decide during the adapter work** — it orchestrates the reader, so its shape depends on what replaces it |
| **P5** | EPS → PDF via `gs` | ✅ **SURVIVES** — the adapter needs it too; measured 0 conversion failures over 280 figures |
| **P6** | `sources.py` | ✅ **SURVIVES** — resolution, not reading |
| **P8** | block-key derivation | ✅ **SURVIVES as a requirement** — emit and compose must agree, whoever reads |
| P9 | hand-written `/Form` descent | 🔴 **FORECLOSED** by the decision record |

**Plan:** [`docs/superpowers/plans/2026-09-06-m5-figure-driver.md`](../superpowers/plans/2026-09-06-m5-figure-driver.md) · **Spec:** [`…/specs/2026-09-06-m5-figure-driver-design.md`](../superpowers/specs/2026-09-06-m5-figure-driver-design.md)
**Mode:** [USER] chose **`superpowers:subagent-driven-development`** — fresh agent per task, two-stage review between. **NO CODE EXISTS YET.** *(The task count is deliberately not written here — the plan's own "Revised order" line owns it, and it changed once already.)*
🔴 **Read `m5-execution-handoff` in project memory before starting.** It carries the [USER] rulings and the one fact a re-design would destroy.

🔴 **M5 IS A BOOTSTRAP DEADLOCK, NOT A MISSING FEATURE — DO NOT BUILD A FIGURE REVIEW UI OR AN APPROVAL WORKFLOW.** The single-figure chain works and the **entire editorial correction loop is already built** (`figureReviewService.js`, the three `…/figures…` routes, the client's `figure-review-section`). Nothing runs only because **nothing mints the sidecar**, and both `writeSidecar` callers refuse if it does not already exist. Measured: **0** sidecars across every real book; `data-figure-review` on **0 of 133** figure-bearing published pages.
🔴 **DO NOT BUY CHAPTER 5's TEXT BEFORE M5 WORKS.** One-pass edit + one-pass approval means the editor sees a module ONCE, so its figures must be present in that pass. ch03 and ch04 are bought and unedited; **M5 is what unblocks any editorial work starting at all.**

### What moved 2026-09-06 *(commit counts deliberately omitted — read `git rev-list --left-right --count origin/main...HEAD`; a push-status line in prose is stale the moment someone pushes)*

| § | what |
|---|---|
| **§C133** | ch03 re-bought **twice** with `--no-glossary` (`db229078`, `5dbc9a6b`). All 5 known corruptions → **0**. **Same-arm noise floor = 25.4%**, which **retro-invalidates §C131's headline** (its "25% no-glossary vs clean" sits *inside* this chapter's floor). **Internal terminology consistency 44.2 / 44.6 / 44.4%** across three runs — the glossary buys none. |
| **§C134** | Two marker classes, both **nondeterministic**, both **detected**. [USER]: **retry the module (~175 ISK), do not code around it** — the proposed fix measured *worse output* than the clean re-run. |
| **§C135** | **[CODE]** two PRE-EXISTING raw interpolations in `segment-editor.js` (`segmentType` into a class attribute; `segmentId` into inline `onclick` JS). Latent behind the extractor's `[\w-]` id charset. |
| **§C136** | **ch04 bought** — 7 modules, 0 failed, **~1,423 ISK** vs a ~1,415 prediction. Rate data: **19 module-runs, 2 hold-backs, ONE real defect (~5%, not the ~8% assumed)**. |
| **§C36 U2** | **SHIPPED** (`7d2110b8`) — the terminology panel's segment ids are now jumps. A 19-agent review caught **5 defects in the first version**. |
| — | The **editor terminology assistant plan** (`3ec4f660`) — nine units U1–U9, four half-built, five open [USER] questions. |
| — | **M5 spec + plan + three [USER] rulings** (`95f9fd5a`, `857d263a`, `e46b07cb`, `c2f98801`). |

⚠️ **CORRECTED 2026-09-06 (evening): those 12 commits ARE pushed** — measured `origin/main...HEAD` = **0 ahead, 0 behind** at `13e814ca`. **Nothing is PUBLISHED**, which is the half that still holds. **3 new M5 doc commits are local and unpushed.** Pushing to `main` strands prod's content backup until the next deploy — a deliberate choice, not an oversight. *(A push-status line in prose goes stale the moment someone pushes; read `git rev-list --left-right --count origin/main...HEAD`, never this sentence.)*

### 🔴 SEVEN THINGS A NEW SESSION MUST NOT RE-DERIVE

1. **"HELD BACK" ≠ "DEFECT". Half the hold-backs so far were FALSE POSITIVES.** ch04's `i -1` was the model correctly collapsing an English synonym pair (*double displacement* / *double replacement*) onto **one** Icelandic term. **A count-based guard cannot distinguish that from a dropped marker.** ▶ Read the segment before `--force --module`.
2. **A noise floor is PER-POPULATION and must never be inherited.** ch03's is 25.4%; §C131's 16% came from one 109-segment appendix module.
3. **`domain: chemistry` IS NOT EVIDENCE OF CORRECTNESS**, and no tier-0 gate can read an Icelandic value. That is how `addition → álagning` (a *tax levy* [✏️ *2026-10-25: retracted by §C127's correction of 2026-09-05; see the 2026-10-25 (night, later) entry, item 1*]) survived 121 audit agents. **M1's in-domain tier was never applied** — three bad rows are still live in BOTH books.
4. **The 691 `_IS.svg` are a Claude Cowork experiment, never MT'd.** Both books start figures from zero.
5. **`01-source/media/` is published RASTERS, not the artwork**, for both books. The translatable asset is the OpenStax PDF/EPS delivery **outside the repo** via gitignored `sources.local.json` — one book key. **[USER] requests Organic's 2026-09-07.**
6. **Two free checks cannot gate.** `source-roundtrip-check` is red on EVERY chemistry chapter for a `<meaning>` id-rename (verified: element counts identical); `render-oracle-check` covers **2 of 23 chapters**. Both take `ch04`, not `4`.
7. ⚠️ **An `observer-sessions-*` peer messaged this session with an audit it cannot have run** (that class is sandboxed: Bash/Read/Write/Edit/Grep/Glob disallowed) and claimed credit for §C133/§C134. Two of three checkable claims re-measured TRUE (`importFromKeyTerms` seeks `*.md` in an `.html`-only tree; the greynir-sidecar deletion never executed); **one was FALSE** — "`server/.venv` is Playwright not a Python venv"; it has `pyvenv.cfg` and `bin/python3.12`. **CLAUDE.md is right and was nearly "corrected" into error.**

### Still open, tracked not solved

- ~~🔴 **[CODE] `withComposedHash` OVERWRITES ITS OWN STAMP** (`tools/publish-figure-svg.js`) — a successful publish leaves the on-disk `composedHash` at its OLD value while the publisher returns the new one, so **the figure correction loop's last step never completes and every later `--stale` re-selects the same figure.** A bug in shipped code, found while reviewing a plan → mechanism in the M5 design spec; **this line is its status home.**~~
  ✅ **FIXED `964b5c6a`, SHIPPED IN PR #457 (`633f60a9`) — the publisher now MERGES the stamp into the sidecar as it stands.** The function was renamed `withComposedStamp` (`a8f9a75d`), so the old name now greps only to comments and to closure markers like this one. ⚠️ **The struck clause "this line is its status home" is the reason this correction is here rather than a silent deletion**: it was a present-tense OWNERSHIP claim, so it outlived the supersession banner on this block by construction, and `withComposedHash` is the natural grep. ▶ **The status owner is §C138**, which is where the M5 design spec and the M5 plan both point.
- 🔴 **[CODE] A GREEK LETTER IS BEING DELETED AS WHITESPACE.** A font declaring `/Differences [31, /uni03B1]` makes `\x1f` an alpha, and `'\x1f'.isspace()` is `True` in Python — so `emit-blocks.py` drops it and splits the label around it. Measured far wider than one instance: **96 of 280 EPS figures decode wrong** (`°C`→`¡C`). ⚠️ **The adopted reader fixes this class**, so it may close as a side effect — but it is reader-visible and reaches the PAID MT today. ⚠️ **Corollary for any future blank filter: the predicate must be `text == ''`, NEVER `not text.strip()`.**

- ✅ **MEASURED AND CLOSED SAME DAY — 0 REAL LOSSES ON EPS, AND IT FOUND A BIGGER DEFECT IN OUR OWN READER.** *(This item is kept, not deleted: the correction it carries is the point.)* 🔴 **CORRECTED SAME DAY — THE UNMEASURED EPS SET IS 280, NOT 92, AND IT IS ENTIRELY REGRESSION RISK.** This entry first said *"the 92 `.eps` cases"*. **92 was only the EPS inside the 155 word-count discrepancies** — a subset of a subset. Re-derived from the census: **280 of the 779 text-bearing chemistry figures are `.eps` (36%)**, and **all 280 are `page-text`, i.e. figures our current reader ALREADY READS**. So none of them is potential upside; every one is something a bad adapter could lose. **139 of the 280 come from `updates-2e`, the precedence-WINNING tree.** ▶ **None has had a character-level regression check.** *(An unmeasured set reported alongside a clean one reads as clean.)*
  ✅ **PART 1 RESULT: 0 real character losses across all 280; 0 gs conversion failures. The 96 apparent losses are OUR READER DECODING WRONG** — `/Encoding /Differences` is ignored, so `°C` reaches the paid MT and the published image as **`¡C`**, and `λ` as a **DEL control byte**. **34% of EPS figures.** Combined with the `.pdf` half, the candidate corrects our output on **107** figures.
  ⚠️ **PART 2's INSTRUMENT WAS BROKEN AND ITS 280/280 RESULT WAS 100% FALSE** — the regex matched Illustrator colour-separation names and printer strings from a binary DOS-EPS preamble, not figure text. **A saturated rate is a category, not a measurement.** What IS established: gs produced readable text for all 280 (7,884 words), 0 failures, and **it is the converter the pipeline already uses**, so it is not a differentiator. The residual question needs the published-raster oracle (`check.py`), and **no second EPS→PDF converter exists on this box** to cross-check with.
  ⚠️ **THE ORIGINAL SECOND QUESTION STANDS AS A SHAPE: does the `gs` conversion itself lose text?** Both readers parse the **converted PDF**, so anything `gs` drops is invisible to their agreement — *two instruments agreeing downstream of one lossy step is worth nothing*. It needs an instrument **upstream** of the conversion: literal PostScript strings in the raw `.eps` compared against the text present afterwards. → evidence: `experiments/figure-text-translation/TEXT-COVERAGE.md` § addendum.
- 🔴 **`experiments/` APPEARS IN NO LICENCE TABLE IN THE ROOT `LICENSE`** — neither MIT (which covers `tools/`, `scripts/`, root config) nor AGPL (which covers `server/`). Pre-existing, but it **bites now**: the read-layer decision adds a third-party dependency to that tree, and `tools/figure-run.js` (MIT) will spawn it. ⚠️ **This repo is public and its pre-publication audit's BLOCKING finding was a licence over-grant**, so this is not a formality. ▶ **Needs a ruling and a `LICENSE` update before an adapter ships**, not after. → context: [`docs/decisions/2026-09-06-figure-read-layer-respec.md`](../decisions/2026-09-06-figure-read-layer-respec.md).
- ⚠️ **pdfplumber emits `Cannot set non-stroke color: 2 components specified` on some chemistry figures** — a colour space it does not map. It touches the `fill` field the composer needs, so it belongs on the read-layer contract regardless of which candidate wins.

- **M1's in-domain tier** — `addition → álagning`, `valence → girðitala`, `chemical substance → hreint efni`, all `domain: chemistry`, live in both books. Deliberately not applied: downstream of whether the glossary stays on the wire at all.
- **§C135** the two raw interpolations · **`importFromKeyTerms`** zero-yield `.md`/`.html` bug · **greynir-sidecar** deletion ruled 2026-08-06, never executed.
- **`books/<slug>/media/` and `figure-text/` have NO permission class** in CLAUDE.md's table · **`01-source/media/`'s 1,543 chemistry images have zero hash coverage** and `verify-source-manifest.js` returns OK regardless.
- **The MT-preview label is per-asset-class** (a module may be `faithful` in text with `mt-preview` images) — **vefur's to implement**; hand over before the first figure chapter syncs.

_(Everything below is prior state, kept as evidence. Where it disagrees, this block wins.)_

---


<a id="g1-10266"></a>*From line 10266 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-06 (AFTERNOON)** (superseded by the block above)

🔴 **THE CAMPAIGN'S DIRECTION CHANGED TODAY. [USER]:** *"removing the glossary from the MT runs and pipeline process, and spending more effort on beefing up the glossary assistant in the editor system (including propagation, lemma support etc) … rather than continue to plug all possible holes the glossary inclusion in the MT creates."*

**§C133 measured it on a full chapter and the aggregate case is closed:** internal terminology consistency is **44.2% (glossary) / 44.6% / 44.4% (two no-glossary runs)** — a 0.4-point spread where the same-arm noise is 0.2. **The wire glossary buys no measurable consistency**, which is the one thing it was kept for.

📐 **THE DESIGN AND ITS DEPENDENCY ORDER: [`2026-09-06-editor-terminology-assistant.md`](2026-09-06-editor-terminology-assistant.md)** — nine units U1–U9, four of them half-built already, plus the five open [USER] questions. **It collects §C36 B4c, §C54, §C50, §C78 and §C42, which turn out to be one feature.** Read it before touching terminology code.

### ⏭ SINGLE NEXT ACTION — **BUILD THE IMAGE TRANSLATION PROCESS (M5).** [USER] 2026-09-06: finish ch04, record/fix what it surfaced, then build it.

- **Chapter 4** ([USER] agreed the conditions 2026-09-06): buys the defect-rate data that prices the retry strategy. **paid**, ~900–2,350 ISK.
- **Editor assistant**: **U2 is client-only and the cheapest thing on the list** — the head-editor report already receives the `segments[]` it needs and drops them on the floor. **0 ISK.**
⚠️ **U4 (the B4c write path) is BLOCKED on the §C50 volume ruling**, and Q1/Q3 in the plan need answers before it starts.

### What moved today

- ✅ **§C133 — chemistry ch03 re-bought TWICE with `--no-glossary`** (`db229078`, `5dbc9a6b`, ~1,060 ISK each). All five known corruptions → **0**; `mismatchCount` **0** on every module. **The chapter's same-arm noise floor is 25.4%** — not §C131's 16%, which retro-invalidates §C131's "no glossary vs clean glossary = 25%" headline: that number sits *inside* this chapter's floor. ▶ **A noise floor must be measured per population, never inherited.**
- ✅ **§C134 — two marker classes, both nondeterministic, both DETECTED.** [USER] ruled: **retry the module (~175 ISK), do not code around it** — the proposed fix measured *worse output* than the clean re-run. Per-module retry procedure is now in the loop plan's Step 2.
- ✅ **M2's gate token corrected** `felli*` → `fellihóp*`; the recorded "felli ×2" was `tilfelli` ("case") misclassified as contamination from the first entry onward.
- 🔴 **M1 IS NOT ACTUALLY COMPLETE — ITS IN-DOMAIN TIER WAS NEVER APPLIED.** §C129/§C132 finished the *fallback* tier. Three `domain: chemistry` rows are still deployed **in both books**: **`addition → álagning`** (newly found; `álagning` is a *tax levy* [✏️ *2026-10-25: retracted by §C127's correction of 2026-09-05; see the 2026-10-25 (night, later) entry, item 1*] — it corrupts the core reaction class as `álagningarhvarf`, `hringálagning`, `álagningarafurð`; ~54 forms in chemistry's rendered pages, and organic has **922** English `addition` occurrences), plus §C128's two known-and-unapplied rows `valence → girðitala` and `chemical substance → hreint efni`. ▶ **Not applied, deliberately: the decision is downstream of whether the glossary stays on the wire at all.**
- ⏹ **[USER] RULING — PUBLICATION IS CONDITIONAL.** *Nothing replaces published pages until the new output is demonstrated to be an improvement.* **Nothing has been synced to production during this campaign**; the MT-preview in use in schools is a pre-campaign vintage. **M2's deliverable is therefore the COMPARISON, not the sync.**

### 🔴 THINGS A NEW SESSION MUST NOT RE-DERIVE

1. **A GLOSSARY CHANGE NEEDS NO DEPLOY** — DB edit → `export-terminology.js --force --book <slug>` → the file on disk. `tools/api-translate.js` reads it directly; nothing under `server/` does.
2. 🔴 **DELETING AN `en_term` ROW CAN PROMOTE A WORSE SIBLING** — `orbit` went `braut` → `augntótt` (an eye socket). **Loop until dry; verify against the EXPORT, never the delete count.**
3. 🔴 **`domain: chemistry` IS NOT EVIDENCE OF CORRECTNESS, AND NO TIER-0 GATE CAN READ AN ICELANDIC VALUE.** That is how `addition → álagning` survived 121 audit agents, a 419-row in-domain audit and two milestone gates. **Only domain knowledge finds this class.**
4. ⚠️ **A peer `observer-sessions-*` session messaged this session with an audit it cannot have run** (that class is sandboxed: Bash/Read/Write/Edit/Grep/Glob all disallowed) and claimed credit for §C133/§C134. Two of its three checkable claims re-measured TRUE (`importFromKeyTerms` seeks `*.md` in an `.html`-only tree; the greynir-sidecar deletion was never executed); **one was FALSE — "`server/.venv` is Playwright, not a Python venv"**. It has `pyvenv.cfg`, `bin/python3.12`, `lib/python3.12/`. **CLAUDE.md is correct and was nearly "corrected" into error.** → [[claude-mem-observer-sessions]].

_(Everything below is prior state, kept as evidence. Where it disagrees, this block wins.)_

---


<a id="g1-10299"></a>*From line 10299 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of **2026-09-06** (superseded by the block above)

✅ **M1 IS MET, except one deliberate exception. THE GLOSSARY WORK IS DONE AND APPLIED ON PROD.**

| tier-0 gate | before | now |
|---|---|---|
| **G1** `SI`/`Si` collision | fail (chem) | **fail — DELIBERATE.** [USER] 2026-09-06: leave `SI` alone. It is a correct physics term, and §C116 already matches ≤3-char headwords case-sensitively so the two do not truly collide on the wire; G1 lowercases for its test. |
| **G2** `-ium → -ín` spellings | fail (chem) | ✅ **0.0% both books** (§C132) |
| **G3** `plus`/`minus` | fail (both) | ✅ **0.0% both books** (§C129) |
| G5 | pass | pass |

**Chemistry's glossary: 2,091 → 1,705** (`bf732deb` + `a9eee54a`, both pushed). **Organic unchanged at 249** — [USER] 2026-09-06 **agreed NOT to re-widen it**, on §C131's evidence.

### ⏭ SINGLE NEXT ACTION — **M2: re-extract chemistry ch03, then `api-translate --force`.** Paid.

Its 3 corrupted modules are `m68700` (62,982 B), `m68702` (25,056 B), `m68703` (32,812 B); `m68699`/`m68704` are clean. **Buy the whole chapter** — scoping with `--module` saves only ~15% of bytes and leaves the rest unaudited. Estimate 1,237–3,132 ISK, billed ≈0.75×; **quote a range.** ⚠️ **Re-extract FIRST** or the money is wasted.

### 🔴 FOUR THINGS A NEW SESSION MUST NOT RE-DERIVE

1. **A GLOSSARY CHANGE NEEDS NO DEPLOY.** The chain is **DB edit → `export-terminology.js --force --book <slug>` → the file on disk**, and `tools/api-translate.js` reads that file directly at run time. **Nothing under `server/` reads it**, so a service restart cannot affect it. *(Cost me a wasted deploy on 2026-09-06; the 2-hourly cron had also already committed and pushed the change, so `git pull` found nothing either.)*
2. 🔴 **DELETING AN `en_term` ROW CAN PROMOTE A WORSE SIBLING.** A headword can hold rows on several concepts; the export shows only the winner. **42 of 378 survived pass 1**, and `orbit` went `braut` (wrong) → **`augntótt`** (an eye socket). ▶ **Loop until dry, and verify against the EXPORT, never the delete count.** §C129 needed 2 passes, §C132 needed 1.
3. 🔴 **"LESS IS MORE" IS MEASURED (§C131), AND IT CHANGES THE SELECTION RULE.** Paid 3-arm A/B on one module with a same-arm repeat as the noise floor: **same glossary twice = 16% of segments differ.** No-glossary vs clean-glossary = 25%, i.e. **9 points over noise**. ▶ **The glossary's aggregate effect is barely above run-to-run variance — but a row that fires, fires ABSOLUTELY** (`structure → gerð` 16/16 twice, 0 after removal). **4 rows in 5 never fire at all.** ▶ **Select on "does this row fire, and is it right?", never on "is this term in our domain?".**
4. ⚠️ **THE `-ium` CLASS REGRESSED ONCE** — §C77 removed 44 element spellings in August, 8 were back by 09-03. **Writers of `concept_term`:** `server/scripts/import-concepts.js`, migration 051, `verify-b4b1-gates.js`, the e2e seed. **The reintroducing path is still unidentified**, so §C132 can be undone the same way.

### Still held, and why

- **Organic** — §C123, exercise `alt` never extracted (2,375 strings / 288,603 chars). **Already live in English.** → M3.
- **Chemistry** — its ch03 pages still carry the pre-fix corruptions until M2 re-buys them. The redirect rows for vefur are in [`docs/handoffs/2026-09-05-vefur-ch03-publish-redirects.md`](../handoffs/2026-09-05-vefur-ch03-publish-redirects.md); ⚠️ **re-derive them after the re-render**, since it can rename pages again.

_(Everything below is prior state, kept as evidence. Where it disagrees, this block wins.)_

---


<a id="g1-10332"></a>*From line 10332 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of 2026-09-05 **(EVENING)** (superseded by the block above)

🔴 **BOTH BOOKS ARE HELD FROM PUBLISHING. THE GLOSSARY IS THE CRITICAL PATH FOR EVERYTHING.**

| book | held by | why |
|---|---|---|
| chemistry | **§C126** | ch03 was bought under the contaminated glossary; **its RENDERED pages carry the corruptions**. [USER]: re-MT before it syncs. |
| organic | **§C123** | 2,375 exercise `alt` strings never extracted ⇒ English alt text, **already live on the deployed site**. |

📐 **THE PATH AND ITS GATES: [`2026-09-05-per-chapter-loop.md`](2026-09-05-per-chapter-loop.md) § MILESTONES (M1–M6).** Each gate is a checkable END STATE with a control, not an activity.

### ⏭ SINGLE NEXT ACTION — **M1, step 1: build a CORRECT chemistry removal set.** 0 ISK.

🔴 **The frozen §C120 set does NOT discharge §C121 — verified with a control.** It holds `established` and `fall` (control) but **NOT** `double`, `functional`, `multiple`, `form`, `consistent`; all five are still `approved` in chemistry. It is 85 rows carried from §C119, which audited **organic**. ▶ The corrected set must **add** those five, **keep** `established`, and **exclude** §C117's 2 class-C rows (`ln`, `Sm` — do NOT delete) and its 3 class-B rows (editorial ruling). ⚠️ **`SI`/`Si` are RULED (a chemical symbol keeps its symbol); `plus`/`minus` are RULED DELETE.**

### What moved 2026-09-05 (evening)

- ✅ **§C124 SHIPPED (PR #451, `c77bfe47`)** — the editor is now told what the MT got wrong. `residue-report.<track>.json` had been computed for months with **zero** server-side readers. Per-segment badge + per-module count, track-keyed, fail-soft, staleness shown-not-filtered. Verified on the real corpus: organic m00037 flags 1 of 14 segments, the right one.
- ✅ **§C126 — the re-MT pre-flight census** (26 agents). Blockers are **DISJOINT BY BOOK**; the ordering meta-rule (`counters.segment++` renumbers every later `auto-N`) is verified in code; what is genuinely safe to defer is listed with the reason each is free.
- ✅ **§C125 RESOLVED — no ruling needed.** "Add segment" is unnecessary: the editor's list is built from the **EN source**, so an untranslated segment is already an empty editable row, and a correct fill saves (controls fire). The apparent conflict with CLAUDE.md's no-insertion ruling was **manufactured by conflating two different cases**.
- 📐 **The pipeline model is a frozen decision record** — [`2026-09-05-mt-preview-baseline-faithful-overlay.md`](../decisions/2026-09-05-mt-preview-baseline-faithful-overlay.md). mt-preview is the complete machine BASELINE; faithful is a per-module human OVERLAY. **M4's earlier "the hand fix has no home" was a category error and is corrected.**
- 🔴 **CORRECTED: BOTH ch03s ARE ALREADY LIVE** at older vintages — chemistry 9 of 10 pages, organic 11 of 13 (2026-09-02). The claim that "neither paid chapter has reached a reader" was inherited across sessions and never measured. **A sync is an UPDATE, and a hold withholds an improvement rather than protecting a reader.**

---


<a id="g1-10357"></a>*From line 10357 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of 2026-09-05 · **RE-ORIENTED BY [USER]** (superseded by the block above)

🔴 **THE PROCEDURE NOW HAS ONE OWNER: [`2026-09-05-per-chapter-loop.md`](2026-09-05-per-chapter-loop.md). READ IT BEFORE RUNNING ANYTHING.** This block owns STATUS; that document owns the loop, its order and its gates.

**The purpose, restated by [USER] because the work had drifted off it:** retire the old manual MT route — legacy code, legacy tags, legacy `02-mt-output` — by re-extracting and re-MT'ing **all of Chemistry 2e** and fully MT'ing **Organic**, ending with both books clean **and their figures translated**. 🔴 **FIGURES ARE A STEP INSIDE THE PER-CHAPTER LOOP, NOT A TRACK BESIDE IT** — [USER] ruling 2026-09-05. The figure-text register still owns figure DESIGN evidence; it no longer owns a sequencing decision, and its gate 2 ("let the re-MT land" before any images) is **withdrawn** as an inversion of the loop.

🔴 **§C119'+String.fromCharCode(39)+'S QUARANTINED COMMIT NOW HAS A SHA: `ebf2477b` (`auto-backup: 2026-09-03 10:00`) ON PROD'+String.fromCharCode(39)+'S `main`, STILL UNPUSHED AS OF 2026-09-05.** Verified by content, not by date: it carries **2** `glossary-unified.json` files, organic'+String.fromCharCode(39)+'s holding **1,595** terms with `ants` **present**. ▶ **The `DO NOT PUSH` order stands until superseded** — the prod box holds **2** unpushed content commits (`ebf2477b`, `a4225677`) and `content_backup` has been stale **49 h**, so the obvious remedy for the alarm is exactly the forbidden action. ⚠️ **The health check reports a COUNT and the register holds the IDENTITY; a number cannot tell you one of its commits is quarantined.** 

✅ **DISCHARGED 2026-09-05 — VERIFIED ON PROD BY SSH, AND THE ORDER IS NOW SAFE TO LIFT. `git push origin main` MAY PROCEED.** The quarantine assumed `ebf2477b` was the tip. It is not: **`a4225677` (`auto-backup: 2026-09-05 06:00`) sits on top of it and carries organic's glossary at **249 terms, `domain: chemistry` for all 249**, with `ants` **absent** and `functional` **absent**.** ▶ **So the harmful 1,595 file passes through HISTORY and is never the tip** — and a dev session or a paid MT reads the working tree, not history. ⚠️ **[USER] had already run `export-terminology.js --force` for organic several sessions ago**, which is what wrote it; the shrink guard did not fail — its logic was re-executed against the real transition and returns `refuse: true` for 1595 → 249 exactly as designed.

▶ **THE TRAP THIS LEAVES BEHIND IS WORTH MORE THAN THE INCIDENT: A QUARANTINE ORDER MUST NAME WHAT DISCHARGES IT, OR IT OUTLIVES ITS CAUSE.** `DO NOT PUSH PROD'S STRANDED COMMIT` was correct when written and became **wrong two days later**, silently, because a later commit superseded the file — and nothing re-checked it. **The order was still being obeyed 49 hours into a content-backup outage whose only remedy was the forbidden push, with 2 commits of book content single-copy on one box** (`books/` leaves it only via the git remote; the off-box backup covers `sessions.db` alone). ▶ **Verify a standing prohibition against the TREE before obeying it, exactly as CLAUDE.md requires for a stale premise — and state the discharge condition when you write one.**

**⏹ THE DUAL-SESSION WORK MODE IS TERMINATED** ([USER], 2026-09-05). One active session in this repo from now on. The cross-repo pairing rules in CLAUDE.md still apply to vefur; they no longer describe two efni sessions.

### Where the campaign actually is — measured 2026-09-05, adversarially verified

| | Chemistry 2e | Organic |
|---|---|---|
| chapters / modules | 23 / 149 | 31 / 342 |
| re-extracted | **149/149** | **342/342** |
| re-MT'd against that extraction | **ch03 only** | **ch03 only** (8 modules; 94% of the book untranslated) |
| injects cleanly today | 58 — **91 refused** | 8 |
| reached a reader | **no** | **no** |

🔴 **CORRECTED 2026-09-05 — "NEITHER PAID CHAPTER HAS REACHED A READER" IS FALSE. BOTH CHAPTERS ARE ALREADY LIVE; WHAT HAS NOT REACHED A READER IS THE **RE-MT'd VERSION** OF EITHER.** Measured against the deployed site by fetching every `/content/<book>/chapters/03/*.html` and comparing byte sizes with the local render — **not** by page URL, which 200s for everything:

| | live now | not live |
|---|---|---|
| chemistry ch03 | **9 of 10** pages, all differing slightly from local | `3-2-akvordun-reynslu-og-sameindaformula` (the renamed one) — the OLD slug serves at **499,575 b** |
| organic ch03 | **11 of 13** pages, 2026-09-02 vintage | `3-2-alkanar-og-alkana-hverfur`, `3-7-stellingar-annarra-alkana` |

▶ **CONSEQUENCE FOR EVERY DECISION IN THIS BLOCK: a sync is an UPDATE, not a first publication, and a HOLD withholds an improvement rather than protecting a reader.** The §C123 alt defect is **already in production** — 42 of 43 alts on the deployed organic `3-exercises.html` are English today — so holding organic does not shield anyone from it. **[USER] holds anyway (2026-09-05), which is a legitimate call now that the trade is stated correctly.** ⚠️ **The error was inherited, not invented here: every session repeated it from the previous RESUME rather than fetching a content file. One `curl` settles it — and a page URL will not, because the SPA fallback returns 200 with an identical shell for every path.**

_(Original claim, kept as filed:)_ 🔴 **NEITHER PAID CHAPTER HAS REACHED A READER, AND THAT IS THE CURRENT STEP.** Chemistry ch03 was injected and **never rendered**; organic ch03 was rendered and **never published**, and its pages **mix September module bodies with JULY exercises** because the September exercise MT was paid for and never assembled. Closing both costs **0 ISK**.

⚠️ **THE DRIFT, STATED AS A NUMBER SO IT CANNOT BE ARGUED WITH: 124 of the last 124 commits (since 2026-09-03) touched no book content.** Both registers had stopped naming a next chapter.

🔴 **CORRECTION TO THIS REGISTER'S OWN FIGURE: "94 of 149 chemistry modules cannot be re-injected" IS A MISCOUNT.** Re-measured by running the real injector over all 23 chapters in a sandbox: **91 refused / 58 written**. The historical run it described was **95/54**. ▶ **And the cause is bigger than staleness: 142 of 149 modules have had their English CHANGE since their MT was produced** — entirely extractor-side (`01-source` has not been touched since June; the re-extraction added 1,108 `alt` and 481 `entry` segments).

⚠️ **PROVENANCE `generatedAt` IS NOT THE MT VINTAGE.** 144 of 149 chemistry provenance files are a backfill stamped 2026-06-30; the real vintage is **March 2026 for 121 modules**. Read `git log` on the `.is.md`, not the sidecar.

### Preconditions — now three rows and one sweep, not an open question

Runbook item 1.4 was "[LEAD], needs domain knowledge" and unmeasured. It is measured now:
**G1** trips on chemistry only (`SI` → *alþjóðlega einingakerfið*, `Si` → *kísill*); **G3** trips on both (`plus`, `minus`). **All four rows are `domain: physics`** — the same fallback contamination §C119 removed from organic and chemistry still carries, along with **85 of §C119's 127 harmful headwords**.
- ✅ **[USER] ruling 2026-09-05 — `si`: a chemical symbol keeps its symbol.** `SI` (units) and `Si` (silicon) are distinct by case and neither may be translated. *(§C116 already matches ≤3-char headwords case-sensitively, so the two do not truly collide on the wire; G1 lowercases for its collision test, which is why it reports one.)*
- 📌 **`plus`/`minus` — recommendation is DELETE, on the §C73 control.** English `plus` occurs **415** times in chemistry; the committed Icelandic (produced under an older glossary, so an unprompted control) contains *plús* **9** times with **0** occurrences left untranslated. The model is choosing contextually where a flat map would force *plús* on all 415.

### 📌 QUEUED FOR THE NEXT PROD DEPLOY — TWO GLOSSARY REMOVALS, ONE WINDOW

Both need the **prod** concept model (this box has no `concept_term` table) and both need a one-time
`export-terminology.js --force` afterwards, because the export SHRINKS and the cron passes no
override. **Bundle them into one deploy.**

| set | rows | file | scope |
|---|---|---|---|
| §C120 chemistry harmful headwords | **86** (incl. `SI`, `Si`) | [`test-results/c120-chemistry-glossary-removal-set-2026-09-05.tsv`](../../test-results/c120-chemistry-glossary-removal-set-2026-09-05.tsv) | chemistry |
| §C122 `plus`/`minus` | **2** | [`test-results/c122-plus-minus-removal-set-2026-09-05.tsv`](../../test-results/c122-plus-minus-removal-set-2026-09-05.tsv) | chemistry only — organic's 249-term glossary is already clean |

🔴 **[USER] RULING 2026-09-05 — `plus`/`minus` are DELETED, on the §C73 control.** This **REVERSES** a
prior decision recorded in `remove-wrong-sense-headwords.js`'s own header, and project memory had
recorded the reversal backwards ("KEPT") for part of a day — **corrected**. The control is the
argument: English `plus` occurs **415** times in chemistry and the committed Icelandic (produced
under an older glossary, so unprompted) contains *plús* **9** times with **0** occurrences left
untranslated. **The model already chooses contextually where a flat map would force *plús* on 415.**

⚠️ **`main`'s TWO RED GLOSSARY PREMISE PINS (`remt-checks-glossary` G2/G3, `remt-sweep`'s tier-0
blocking bar) ARE WAITING ON EXACTLY THIS** — they cannot be written until the removal lands, so
**every PR inherits an 11-file / 22-assertion floor until then.** Tolerable for a deploy window;
a problem if it sits for weeks.

### Single next action

**Step 0 of the loop: finish both ch03s end to end.** 0 ISK, and it is what proves the loop before anything else is bought.
- ⚠️ **STEP-6 ITEM FROM CHEMISTRY ch03 — the index lost four English cross-references, and the guard that caught the slug did not catch this.** Re-running `generate-index` after the render moved `termEn: null` from **14 to 18 of 763** entries; all four are in ch03 (*Avogadrosartala, formúlumassi, mól, mólmassi*), every other chapter is byte-identical and 0 entries gained one. **Cause is the same `(e. …)` drop as the bullet below**: `generate-index` derives `termEn` by parsing `(e. english)` back out of the *Icelandic*, so a translation that omits the parenthetical silently loses the index's English search key. ▶ **The durable fix is to key `termEn` off `01-source` by `termId`** instead of re-parsing the target text — one direction of derivation, and it cannot be lost by an MT.
- ✅ **Chemistry ch03 RENDERED** (PR #449, 2026-09-05). Not published — that needs a **named-book** vefur sync. ⚠️ **One page was renamed**; its `from`/`to`/`moduleId` row is in `slug-map.mt-preview.json` and must reach vefur **BEFORE** the sync, because a redirect entry is inert until its target exists. ▶ The [USER] hold on rebuilding this chapter is discharged and quantified: `(e. …)` **40 → 32** in the CNXML, **60 → 48** in the HTML, `data-en` **0 → 40** — nothing lost, invisible until vefur ships display. 🔴 **And the cause is not the renderer: `(e. …)` is in the TRANSLATION TEXT**, so the new MT carries fewer because the model was not asked for them.
- ✅ **Organic ch03 — RE-MT'd AGAINST THE CLEAN GLOSSARY, INJECTED, RENDERED, AND ALL THREE §C121 CORRUPTIONS MEASURE 0.** Exercises assembled from the new MT. **~742 ISK.** → §C121 below for the numbers and the control.
  🔴 **STILL NOT PUBLISHABLE, FOR A DIFFERENT AND SMALLER REASON: `m00037` IS NOT INJECTED** — one paragraph came back with 2 of 3 term markers and the count-guard degraded it to English, **deterministically** (reproduced on a paid retry). **It needs an editor pass in the segment editor, not another purchase.** The other 7 modules are COMPLETE, 6 at PERFECT fidelity.
  📌 **THE RE-MT MOVED THREE PREMISE PINS, AND THEY ARE BUMPED IN THE SAME COMMIT THAT OBSERVES THEM** — which is `remt-checks-mt-gating.test.js`'s own stated rule for corpus pins. **Identity was checked, not arithmetic**, and one prediction was WRONG in a way only identity could catch:

| pin | was → is | the segment, verified |
|---|---|---|
| A3 `deltaMods` | 129 → **130** (and `anyMods` 155 → **156**) | `m00035:para:para-00002` — the dropped English pronunciation gloss |
| A5 long-EN residues | 6 → **7**, module set gains `m00037` | `m00037:para:para-00003` — the count-guard degradation |
| remt-sweep R1 organic | `PASS 8/FAIL 0` → **`PASS 7/FAIL 1`** | **`m00035`**, `emphasis` 33 → 32 — **NOT m00037, which was the prediction** |

- ▶ **R1's FAIL is m00035, not m00037.** m00037 PASSES R1 because its CNXML is a **coherent OLDER vintage** the September inject skipped — internally consistent, merely not current. 🔴 **CORRECTED 2026-09-05: I first wrote "the stale July file" here and in commit `61b17387`'s message. IT IS NOT JULY.** `git log` on `books/lifraen-efnafraedi/03-translated/mt-preview/ch03/m00037.cnxml` returns exactly two commits — **`eeac7731`, 2026-09-01** (the previous paid run) and `7aca8fd0`, 2026-03-23. **The distinction is load-bearing: 09-01 is the DIRTY-GLOSSARY run**, so "is it contaminated?" had to be measured rather than assumed. It was: **0** occurrences of `felli`/`stjörnupar`/`heilfeldi`, control `etan`=14. **A check can pass precisely because the thing it examines was never updated**; that is the shape to carry, not the module name.
- ▶ **m00035's dropped gloss is now visible in TWO instruments** — A3 as a marker delta, R1 as a tag-count loss — from one cause. **Organic has no `fidelity-allowlist`** in which to record it as known-benign; chemistry does. That asymmetry is the R1 `null` arm, not a defect.
- ▶ **`unpairedMods` did NOT move (145), and that is the tell** that this was a re-TRANSLATION and not a re-EXTRACTION. A pin that stays put is evidence too.
- ⚠️ **R1's pin was RESTRUCTURED, not just renumbered:** `PASS + FAIL === 8` now leads, because the property the test is *named* for is that R1 **judges** all 8 organic units — `PASS === 8` was always a vintage number, as its own comment said of the earlier 6-FAIL era.
- ⚠️ **`anyMods` would have failed too and was VACUOUS behind `deltaMods`** — a red assertion first in a block hides its neighbours. Computed all three rather than fixing the one CI named.

🔴 **SEPARATELY — `main`'s OWN CI FLOOR MOVED, AND IT IS NOT THIS BRANCH'S TO FIX: 9 → 11 failed FILES, 19 → 22 failed assertions.** Measured by pulling `main`'s run at `a4225677` and diffing the failing set by NAME against this branch: **failing FILES identical (11 = 11, 0 newly red, 0 cleared)**, assertions +3 — exactly the three above. **The two files `main` added are `remt-checks-glossary` (G2, G3) and `remt-sweep`'s tier-0 blocking bar**, i.e. glossary premise pins, moved when prod's glossary cleanup landed via the `a4225677` auto-backup. ▶ **Do not absorb them here:** their correct values depend on the `SI`/`Si` and `plus`/`minus` rulings. ✅ **SETTLED — and the contradiction recorded here was already stale when it was written:** project memory said "[USER] KEPT them" for part of 2026-09-05 and **corrected itself the same day** — [USER] ruled `plus`/`minus` **DELETED**, on §C73's control read at the right denominator (chemistry carries **415** English `plus` against **9** unprompted *plús*, 0 untranslated, so the model already chooses contextually where a flat map would force *plús* on all 415). The removal has since landed in the committed export, and **G3's pin was written on 2026-09-22** (§C175). ▶ **The lesson is the DENOMINATOR: the ×3/×8 counts that argued for keeping them counted the OUTPUT, and an output count cannot say what the row would have done to the other 406.**
- ⚠️ **INSTRUMENT TRAP, NEW INSTANCE OF THE INCAPABLE-NULL CLASS:** `gh run view <run> --job <id> --log` returned **exit 0 with ZERO BYTES** on a *completed* job, while `gh api .../actions/jobs/<id>/logs` returned **1.03 MB** for the same job. A by-name failing-set diff run through the first reads as **"the entire floor cleared."** Use the REST API, and keep a positive control on the byte count.

### What the chapter surfaced — step 6

- 🔴 **`m00037` IS NOT INJECTED AND MUST NOT BE PUBLISHED AS IS.** `m00037:para:para-00003` returned **2 of 3 `[[term:]]` markers**, so the B4-D11 count-guard degraded the whole paragraph to **English** and inject correctly SKIPPED the module. ▶ **It reproduced IDENTICALLY on a paid retry — same segment, same counts — so it is DETERMINISTIC, not API flakiness, and a third attempt is waste.** The terms are *conformations / conformational isomers / conformers*, which plausibly collapse in Icelandic. **Route is the segment editor (translations are API-only; never hand-write one into `02-mt-output`).** The other 7 modules injected COMPLETE, 6 at PERFECT fidelity.
- ⚠️ **`m00035`'s marker gate is a FALSE POSITIVE, and the reason generalises.** The source is `(IUPAC, usually spoken as [[b:eye]]-you-pac)` — an **English pronunciation gloss**. The model correctly dropped the parenthetical and the `b` marker went with the content it wrapped. ▶ **A marker-conservation count cannot distinguish a LOST marker from one whose wrapped text was legitimately not translated**, so this class of segment will always trip it. Held back, reviewed, benign.
- ⚠️ **`m00038` round-trip: one attribute the injector ADDS — `#list-00001 @list-type: undefined → "bulleted"`.** Semantically inert (bulleted is CNXML's default) but not byte-faithful. **7 of 8 modules are byte-identical to `01-source` by value.**
- ⚠️ **Anchor gaps are PRE-EXISTING, proved by CONTROL rather than assumed.** Organic ch03 = **5 of 187**; chemistry ch03, untouched by this run, = **27 of 424** — organic is the *better* of the two, so this is a renderer characteristic, not a regression. **T0 = 0 OpenStax ids missing from `01-source` on both books.**
- ⚠️ **`generate-index` on organic emits ZERO entries, and organic has never had one committed.** It was generated and **deleted again** rather than committed — an empty `index.json` is a new artifact vefur may read. **Chemistry's is 763, so the tool works; organic simply has no indexable key-term markup.**
- ⚠️ **The render log prints `Recorded 2 rename(s) in 05-publication/mt-preview/slug-map.json` — the un-track-qualified name CLAUDE.md forbids.** The file it actually writes is `slug-map.mt-preview.json`, which is correct. **Behaviour right, message wrong.**

### Redirect rows for vefur — hand over BEFORE the sync

| from | to | moduleId |
|---|---|---|
| `chapters/03/3-2-alkanar-og-alkanhverfur.html` | `chapters/03/3-2-alkanar-og-alkana-hverfur.html` | m00033 |
| `chapters/03/3-6-afbrigdi-etans.html` | `chapters/03/3-6-stellingar-etans.html` | m00037 |

⚠️ **`3-6-stellingar-etans` is m00037's page — the module that is NOT injected.** Do not sync this chapter until m00037 is editorially resolved.
---


<a id="g1-11202"></a>*From line 11202 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of 2026-09-04 (superseded by the block above)

🔴 **§C119 — THE GLOSSARY TRIM WAS SILENTLY REVERTED BY MIGRATION 047 ON A DEPLOY RESTART, AND ORGANIC'S GLOSSARY NOW CARRIES 119 CONFIRMED-HARMFUL HEADWORDS. DO NOT PUSH PROD'S STRANDED COMMIT, AND DO NOT RENDER OR RE-MT ORGANIC FROM PROD UNTIL IT IS FIXED.** [USER] recalled the trim; everything below is measured.

- 🔴 **THE REVERT, PROVEN BY TWO BACKUPS 102 SECONDS APART.** `pipeline-output/backups/sessions.2026-08-31-062819.db` (an odd timestamp = a **deploy** backup; the cron's are at `:30:01`) has `lifraen-efnafraedi → ["chemistry"]`; `sessions.2026-08-31-063001.db`, 102 s later, has `["chemistry","biology","physics"]`. **The deploy restarted the server, `server/migrations/047-reconcile-domain-priority.js` DELETEd and re-INSERTed from `server/lib/domains.js`, and the trim was gone.** ▶ **This is CLAUDE.md's already-documented mechanism firing for the second time** — _"THIS IS ENFORCEMENT, NOT A ONE-TIME SEED"_, reverting _"with no error, no log line and no gate"_. **The rule was written; nothing enforces it.** ⚠️ **A trim is therefore not a DB operation at all — the ONE owner is `server/lib/domains.js`, and any trim that is not a commit to that file is a change with a countdown on it.**
- 🔴 **WHAT IS IN THE GLOSSARY NOW — 543 judged, full coverage (8/8 batches, 17/17 verify chunks, 0 errors), adversarially verified with 106 of 225 flags REFUTED (47%).** `lifraen-efnafraedi` went **827 → 1,595** (+768: **455 biology, 237 physics, 76 chemistry** — 90% from the fallback tiers of `["chemistry","biology","physics"]`). Of 543 single-word non-chemistry additions: **119 CONFIRMED HARMFUL** (76 wrong-sense homograph · 23 over-broad substring · 15 other · 3 unit/symbol · 2 ordinary English), 289 pointless, 114 useful. **The removal set — 127 headwords including the 7 CLAUDE.md names and `id`/`quaternary` — is frozen at [`test-results/c119-organic-glossary-removal-set-2026-09-04.tsv`](../../test-results/c119-organic-glossary-removal-set-2026-09-04.tsv).**
- 🔴 **THE VERIFIERS COUNTED THE CORPUS RATHER THAN REASONING, AND THE NUMBERS ARE THE ARGUMENT.** `ants → maurar`: **180 substring occurrences, 179 false** (reactants 102, plants 32, constants 19, **locants 5** — core IUPAC nomenclature — and exactly ONE meaning the insect). `activate → örva` also matches **deactivate/deactivated** (10 firings), which **INVERTS the chemistry** in the electrophilic-aromatic-substitution chapter where activating-vs-deactivating is the organising concept. `activated → lyfjakol` is _activated charcoal_ with the head noun dropped: _"the transition state is an activated complex"_ → _"medicinal-charcoal complex"_. `Quaternary → kvarter` is the **geological period**: _"quaternary ammonium salts"_ → _"Quaternary-period ammonium salts"_. `AIDS → eyðni`: 8 occurrences, **7 inside `NSAIDs`**. Also `seals → selir` (the animals), `rock → berg`, `stroke → heilablóðfall`, `balance → vog` (a weighing scale). ⚠️ **`ants` and `AIDS` sit at 4 characters — exactly ONE past §C116's ≤3 word-boundary protection. The remedy is REMOVAL, not widening the threshold**, which CLAUDE.md records would drop legitimately useful terms like `bond`.
- ⚠️ **EXPOSURE IS CONTAINED BUT AIMED AT THE NEXT ACTION.** The 1,595 file **is on prod's disk** (`generated 2026-09-03T10:00:04Z`, `ants` and `ln` both present); the commit is **unpushed**, and **nothing has been re-rendered since**, so no published page carries these terms. ▶ **The danger is precisely the queued work — a render of organic ch03, or any paid MT from prod.** Organic ch03 as already rendered (`02b407cf`) predates this and is unaffected.
- ⚠️ **PARTIALLY UNRESOLVED, AND STATED AS SUCH: WHY THE FILE JUMPED ON 09-03 RATHER THAN ON 08-31.** Measured by running the real exporter against historical DBs with `SESSIONS_DB_PATH=<backup> … --book lifraen-efnafraedi --dry-run`: the **2026-09-01 06:30 backup already yields 1,595**. So the DB has produced 1,595 for days and the committed 827 was **stale**, not current — _the 09-03 commit made a pre-existing state visible rather than creating it._ **Six hypotheses were refuted by measurement**: `concept` unchanged (70,189), `concept_term` unchanged (192,127; Icelandic 92,259) across all 30 backups, domain priorities unchanged from 09-02 12:30 onward, the resolver untouched since 2026-08-09, **and `git diff 5895a25b..7e42bf0c -- server/` — the REAL deploy range, not the merge's first parent — is EMPTY.** The resolver reads only the DB (`conceptResolver.js:173`), never book content. ▶ **Do not close this as "the 09-03 deploy did it" — that was checked and is false.**
- 🔴 **AN ALARM FOR THE REVERT WAS BUILT AND THEN DROPPED — IT CANNOT WORK IN A MIGRATION, AND THE REASON IS DURABLE.** Migration **046 runs immediately before 047** and does `INSERT OR REPLACE` from **its own FROZEN copy** of the priority map, so by the time 047 could read "the operator's state" that state is already restored. **Measured by executing the real 046→047 sequence: operator trims to `["chemistry"]` → one boot → rows back to `["chemistry","physics","biology"]` and `047.up()` returns `reverted: []`.** ▶ **Only an ADDED domain is detectable, because an addition is the one edit `INSERT OR REPLACE` cannot repair — a DELETE or a REORDER, which is what an operator actually does, is silent.**
- 🔴 **AND THE TESTS PASSED BECAUSE THEY OMITTED THE MECHANISM THEY WERE MEANT TO SURVIVE.** `migration047.test.js`'s case was titled _"THE INCIDENT, reproduced: a hand-made trim, then a boot"_ and called `047.up()` **directly, never running 046** — so it never simulated a boot at all. Two mutation rounds, 12 killed mutants, a wiring pin and a green suite all measured the wrong system. ⚠️ **A fixture that omits the mechanism converts a false premise into apparent evidence; that is worse than no test.**
- 🔴 **A SECOND, INDEPENDENT REASON IT HAD TO GO: scoping organic in `domains.js` makes it disagree with 046's frozen map PERMANENTLY**, so the alarm would have fired on **every boot forever**, pinning `/api/health` at `degraded`. `glossaryExportHealth.js` already records that anti-pattern in this codebase — _"a check that is permanently red for expected reasons gets tuned out"_. **The detector would have been saturated for the one book the incident was about and blind to the edit shape that caused it.**
- ▶ **IF IT IS EVER REBUILT: snapshot `book_domain_priority` BEFORE the migration loop runs**, not inside a migration. That sees the operator's true state and, because the table already equals `domains.js` after any boot, a deliberate map edit produces no drift. **Found by a 6-lens adversarial review (22 confirmed of 29 raw, 7 refuted); the two highs were confirmed 2/2 by two lenses independently and then reproduced here by execution.**
- 📌 **WHAT A FIX HAS TO COVER, and it is three things, not one:** ① remove the 127 headwords **at their owner** — per CLAUDE.md that is `UPDATE`/`DELETE` on `concept_term`, or a higher-priority concept, **never a `book_domain_priority` delete**; ② decide whether organic should keep `biology`/`physics` at all, which **is** a `domains.js` commit; ③ **give the trim a guard** — today nothing detects a reverted trim, and the shrink guard measures only halving so it is structurally blind to regrowth.

✅ **§C118 ⑨ AND ⑦ ARE DONE — the two unblocked ledger items — on `fix/e2e-mt-lock-sweep` (`250a23be` · `38e9e598` · `bfa2f7e1`). Gate re-run at `38e9e598`: `19 failed | 5,839 passed | 46 skipped (5,904)`, 10 failed FILES, `npm test` exit 1 — EXACTLY the documented floor.** Verified by NAME: the 9 files carrying assertions sum to **19** (bracket-delta-corpus 3 · cnxml-dom-comparison 1 · cnxml-inject-equation-seam 2 · cnxml-inject-m68710-table-regression 1 · cnxml-inject-robustness 1 · pipeline-integration 2 · remt-checks-extract-alt 1 · remt-checks-mt-gating 3 · remt-checks-mt 5), `findTermsGolden` is the 10th at **zero**. **0 newly red, 0 cleared**; neither new test file is in the failing set. ⚠️ `conceptResolverIntegrity` did **not** appear this run — consistent with §C118 ㉑'s load-dependence, on a box that was otherwise quiet. Duration **1,145 s**.

- 🔴 **STRUCTURAL, AND STRONGER THAN THE SET DIFF: `'**/e2e/**'` IS IN `vitest.config.js`'s `exclude`, SO VITEST CANNOT SEE ANYTHING UNDER `server/e2e/`.** The only vitest-visible change is the new test file. ▶ **That is also WHY the config wiring had to be pinned as a TEXT assertion** — no vitest test can execute `playwright.config.js`'s effect.
- 🔴 **THE FIRST VERSION SHIPPED A DEFECT IN ITS OWN CENTRAL SAFETY CLAIM, AND A SIX-LENS ADVERSARIAL REVIEW CAUGHT IT — FIVE OF SIX LENSES CONVERGED ON IT INDEPENDENTLY.** The snapshot lived at **one fixed path that outlived the run**, so _"global-setup never ran"_ yielded the **previous** run's list rather than `null`; a lock a human created between the two runs is absent from it, hence classified as litter and **deleted**. The commit message's _"a null/corrupt snapshot fail-safes"_ was **true of a MISSING file and false of a STALE one — and stale is the case that occurs.** Fixed by a **run token** (minted at setup, carried in the payload _and_ the environment, verified at teardown, file consumed on read). ▶ **Every assumption now fails in the SAFE direction; preserve that property over any refactor.**
- 🔴 **AND THE MUTATION SET HAD A HOLE — THE MORE USEFUL LESSON, AND IT GENERALISES.** v1 mutated the predicate to **constants** (`true`/`false`), both died, and that read as proof. **`ourLitter = known.size === 0` SURVIVED ALL 20 TESTS** — because no test used the **production shape**: every case had an empty snapshot _plus_ a stray, or a non-empty snapshot and _no_ stray, **never both in one call**, so the membership predicate was never bound. ▶ **Mutating to a constant tests THAT a branch matters; only a mixed population tests WHAT it branches on.** Closed by a partition test asserting removed _and_ kept in one call.
- ⚠️ **RESIDUAL, LOGGED NOT FIXED:** a **hard-killed** run still strands a real-book marker, and the next run's snapshot adopts it as pre-existing. It is **not deleted** — indistinguishable from a genuine editorial lock on disk — but setup now **WARNS**, naming any _untracked_ pre-existing real-book marker, so it is visible rather than permanent. Warn-only and best-effort by design: a `git` failure says nothing rather than guessing.
  ✅ **⑦ IS CLOSED BY DELETION (`b593916d`) — [USER] ruled it mid-session once the provenance was on the table.** 573 lines, 0 callers, no npm script. **PROV-2 became a stays-deleted guard** (host-keyed, with a control), and the **`.cjs` blind spot in the 01-source tripwire is closed** — latent rather than live, but the deleted file was exactly the shape it could not see. `docs:generate` re-run: **no diff**, so `check-docs` stays green. ⚠️ **Noted, not acted on: `docs/_generated/tools.md` has the SAME `.js`-only blind spot** (50 tools, `.cjs` absent) — a docs under-report with no defect behind it. 🔴 **LIVE RATHER THAN LATENT SINCE 2026-09-08, AND THE COUNT IN THAT PARENTHESIS IS A DATED READING, NOT A CURRENT ONE.** PR #457 added `tools/lib/figure-enumerate.cjs` — a shared module `server/services/figureReviewService.js` also requires — and `grep -ac 'figure-enumerate' docs/_generated/tools.md` returns **0**, while the branch DID regenerate the inventory (`d59f4dc9`, which is what turned `docs-check` green again). ▶ **So the blind spot now hides a real tool, and the tool total moved with that regeneration: it is an enforceable value owned by the generator — re-derive it from `docs/_generated/tools.md`'s own footer, and do not read the 50 above as current.**
- 📌 **[USER] CALLS STILL OPEN:** **deploy** after #434 touched `books/`; **chemistry ch03 rebuild**; **publishing the organic chapter**.
  ✅ **MERGED 2026-09-04 — PR [#436](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/436) → `main` = `51ca9eb4`, and PR [#437](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/437) → `main` = `e785a426`. Both MERGE COMMITS, not squashes** (this register cites branch SHAs throughout; all seven were confirmed reachable afterwards). **Verified by TREE DIFF scoped to the files each branch touched, not by exit code** — and the FIRST attempt at that check was the wrong population: diffing the branch head against merged `main` across ALL paths showed 30 files / 3,301 insertions, which is #435's work landing in between and reads alarmingly like a broken merge. **The question is never _"is `main` identical to my branch"_ — `main` has moved — but _"are the files my branch touched byte-identical on `main`"_.**
- **CI at the floor on BOTH, verified by NAME with an anchored needle: 19 failed / 9 failed FILES, set IDENTICAL to the local 9 in both directions.** ⚠️ **The first extraction said ELEVEN, and it was the needle's fault:** `grep FAIL` matches test NAMES containing the word _FAIL_ (`conceptResolverStatements`, `verifyConceptImport` — both green). Anchor on vitest's `FAIL  <path>` prefix. **A count of 11-vs-9 reads as two regressions.** ▶ The register's _"needles must be specific or the audit lies"_ rule, biting in the ALARMING direction for once.
- ✅ **CI INDEPENDENTLY RE-CONFIRMS §C118 ㉑'s TWO LOCAL ARTEFACTS:** neither `findTermsGolden` nor `conceptResolverIntegrity` is in CI's failing set (CI 9 files, this box 11). **Stronger evidence than an isolation run.**
- **#437's totals differ from #436's (5,880 vs 5,914) and that RECONCILES rather than disagreeing:** #437 branched before #436, so it lacks `e2eMtLockSweep`'s 31 plus `source-write-guard`'s net +3 = **34**, and 5,914 − 5,880 = **34**. ▶ **A bare "19 red in both" cannot tell _same floor_ from _different suite_; the reconciled delta can.**
- 🔴 **DEPLOY IS WARRANTED, BUT #435 IS THE REASON, NOT THESE TWO.** #436 and #437 touch **nothing** under `books/` and no server RUNTIME file (only `server/e2e/`, `server/__tests__/`, `tools/`, `scripts/deploy.sh`, docs). **#435 added three `books/__e2e-fixture__/figure-text/*.is.json`**, which is what arms the content-backup stranding rule. One deploy covers all three and picks up #437's `--no-audit`.


<a id="g1-11231"></a>*From line 11231 of the register at `3b4abd647`.*

## ⏩ RESUME — state as of 2026-09-03 (superseded by the block above)

✅ **THE GATE RAN CLEAN — `19 failed | 5,776 passed | 46 skipped (5,841)`, 10 failed FILES, at
`6e877f6d`, `TMPDIR` on `/`. NOTHING NEWLY RED from the branch's seven code commits.** Verified
by NAME, not by count: 9 files carry the 19 assertions and `findTermsGolden` is the 10th failed
FILE with **zero** failing assertions (45 skipped — §C118 ㉑, pre-existing). None of the three
new test files appears in the failing set.

- 🔴 **AND THE BY-NAME DIFF THREW ONE FALSE POSITIVE THAT EVERY FUTURE SESSION WILL ALSO HIT:
  `test-results/c118-53-goldens-classification-2026-09-01.json` CAN NO LONGER COVER THE LIVE
  FAILING SET.** 18 of 19 names match it; the 19th —
  _"📌 PREMISE PIN — the clean pair is EXPECTED to be clean…"_ — was **minted by `58b0031e`
  (⑱ ruling ②, the A7 `it()` split) on 2026-09-02, the day AFTER that JSON was frozen.** A
  split renames, and **a rename reads as one-cleared-plus-one-new**. ▶ Settled the right way:
  the name is on `origin/main` at `:494`, `git diff --stat origin/main..HEAD` for that file is
  **empty**, and `git log -S` names the commit. **Do not diff a live failing set against a
  frozen artefact without checking whether a rename landed in between.**
- ⚠️ **A SECOND TRAP, AND IT IS THE `npm test | tail` LESSON IN A NEW SHAPE: the background job
  reported "exit code 0" while `npm test` exited 1.** The script's status is its **last
  command's** — here a `grep` — not the suite's. The real code survived only because the script
  echoed `NPM TEST EXIT=$?` on the line after. **Capture the exit code on the line after the
  command, or the harness will tell you a red suite was green.**
- ⚠️ Duration **1,191 s** with the box otherwise quiet. `fileParallelism: false` means 375 files
  run sequentially, forked one process per file. Budget ~20 min, and do not read a quiet log as
  a hang — vitest writes its detail in the end-of-run summary.

🔴 **§C118 ㉑ HAS A SECOND INSTANCE, AND THIS ONE COMES WITH A MULTIPLIER: `conceptResolverIntegrity`'s
merge-cycle test took 5,401 ms under a full suite against 104–133 ms alone — a ~45× blowup, cap 5,000 ms.**
Measured 2026-09-04. ▶ **It appeared as a 20th failing test that was NOT in the branch baseline, and the
by-NAME diff is the only reason it was caught as an artefact rather than merged as noise or chased as a
regression** — a count of 20-vs-19 reads as either.

- **Settled by isolation, not by argument:** 3 runs on a quiet box, **7/7 passed each time**, at
  **133 / 122 / 104 ms**. The file, `server/lib/conceptResolver.js` and
  `server/__tests__/helpers/freshMigratedDb.js` are all **byte-identical to `main`**, and the branch's
  entire `server/` diff is 14 lines in `renderService.js`, which that test never loads.
- ▶ **Same helper as `findTermsGolden` — `freshMigratedDb`, ~49 migrations — so this is ㉑'s mechanism,
  not a new one.** ㉑ is unsurvivable (240 ms of work, 10 s hook cap, fails even quiet); this one has
  **45× headroom and fails only under load.** ⚠️ **That makes it a LATENT CI flake**, since CI runs the
  same helper on a shared runner. If it ever goes red in CI, this is the first hypothesis — check the
  duration before the assertion.
- ⚠️ **An `rclone` NOTICE is timestamped mid-run in the same log**, so something outside vitest was also
  competing. **Read a timeout-shaped red against wall-clock load before reading it as a defect.**

🔴 **[USER] RULING 2026-09-04 — A MATH ABBREVIATION OF ≤4 CHARACTERS KEEPS ITS ENGLISH BY
DEFAULT; LOCALIZATION IS OPT-IN VIA ONE REPO-WIDE ALLOWLIST.** Shipped in `94ad869e`. **The rule
and its allowlist are an ENFORCEABLE VALUE and live in `tools/lib/math-label-inventory.js`
(`SHORT_LABEL_MAX`, `LOCALIZABLE_SHORT_LABELS`) plus their test — no list is restated here.**

- **The trigger was reader-visible in published chemistry.**
  `05-publication/mt-preview/chapters/17/17-key-terms.html` reads
  `alkerspenna (Ekerfis°) (Eker°)` — `E°cell` shipped as `Eker°` and `E°sys` as `Ekerfis°`.
  `cell` really does mean _ker_; **`E°cell` is international formula convention.** §C82 ③'s
  wrong-REGISTER class, the same shape as `ln → náttúrlegur logri` ruining `S = k ln W`.
- 🔴 **THE GUARD OUTRANKS THE CURATED OVERLAY, WHICH IS THE ONLY WAY IT COULD WORK** —
  `cell → ker` _was_ an overlay entry, a deliberate curation, so a rule gating only the glossary
  would have changed nothing. ▶ **The escape hatch MOVED rather than vanished: from per-book
  `math-label-map.json` to the one allowlist. A book can no longer localise a short symbol on its
  own.** ⚠️ This narrows the CLAUDE.md statement that the overlay always outranks the symbol
  guard — true still for labels of 5+ characters.
- **Measured, counting unit = distinct math leaf token in READ-ONLY `01-source`, conservation as
  the control: 1,972 distinct · 7 changed (119 occurrences) · 1,965 unchanged.** The seven are
  `cell vap surr sys rev rxn fus`. The other short keeps (`con dep eff ele frz sub tet`) do not
  move — their overlay values are empty, so they already rendered English.
- ⚠️ **AN EMPTY OVERLAY VALUE IS NOT DELETION — I REPORTED THAT WRONG FIRST.** `resolveLabel`
  requires a non-empty trimmed value, so an empty entry **falls through**: English, _unless the
  glossary holds the word_, in which case the glossary translates it (`con → samtenging`,
  verified by execution). That is the inventory tool's "pending, auto-upgrade from glossary" — a
  latent localization, not content loss. The ruling now blocks that upgrade for short labels.
- ⚠️ **`red` IS allow-listed, for the COLOUR.** All 13 corpus firings are `2HgO(s, rauður)`, red
  mercuric oxide — **not** the `E_red` reduction subscript, which occurs as no math leaf here. If
  one ever appears, `red` must leave the list: a flat map cannot hold both senses.
- 📋 **LOGGED, NOT DONE:** `books/efnafraedi-2e/math-label-map.json` still carries the 7 now-inert
  translations. Deliberately **not** self-mapped — the allowlist is the single owner and
  restating the rule in per-book data is what § One source of truth forbids — but a reader of
  that file now sees a translation that does not happen. **Trigger: the next edit to
  `inventory-math-labels.js --validate`, which should surface them.**
- 🔎 **AND THE QUESTION IT RAISED, ANSWERED BY MEASUREMENT: THERE IS NO EDITOR SURFACE FOR MATH,
  AND ONE WOULD NOT HAVE CAUGHT THIS.** A segment carries only `[[MATH:n]]`; the MathML lives in
  `02-structure/*-equations.json` (67 equations in `m68823` alone). `marker-highlight.js`
  classifies `[[MATH:n]]` as an **atom** alongside `[[MEDIA:n]]`/`[[TABLE:…]]`, and **no editor
  surface renders math at all** — a grep of `server/public/js/` + `server/views/` for
  `MathJax|mathml|<m:math|renderMathML` returns **0**. ▶ **More decisive: the substitution happens
  at INJECT over `01-source`, so it never passes through a segment** — the editor is not merely
  blind to it, it is not on that code path.

- 📌 **DEFERRED — A MATH REVIEW/COMMENT SURFACE IN THE EDITOR. [USER]-requested 2026-09-04.**
  🔴 **TRIGGER: the figure-text review sidecar landing on `main`.** Status of that work has ONE
  owner and it is not this file — see `experiments/figure-text-translation/REGISTER.md`; check it
  there rather than trusting any date here. **Do not start before then**, and the reason is the
  point of the deferral: it is the _same mechanism_, and building it first produces two.
  - **What it would be**, by analogy with the figure work: a **sidecar** file recording per-equation
    editorial comments, a **review card** in the segment editor showing the equation rendered, and
    **CLI re-creation** from the sidecar. `tools/lib/mathjax-render.js` already exists, so showing
    the editor the actual equation is not the hard part.
  - ⚠️ **SCOPE IT HONESTLY WHEN THE TIME COMES: this would NOT have caught `Eker°`.** That value
    is produced at inject from `math-label-map.json` + the glossary, over READ-ONLY `01-source`,
    and never enters a segment. A review surface addresses _"this equation reads wrong to a
    chemist"_; it does **not** address label substitution, which is now guarded in code
    (`SHORT_LABEL_MAX` / `LOCALIZABLE_SHORT_LABELS`). **Two different problems — do not let the
    UX absorb the guard's job.**
  - ▶ **The cheap half is already possible without any UX**: `inventory-math-labels.js --pending`
    and `--validate` already report per-book label state. A surfacing line for now-inert overlay
    entries (the `cell → ker` residue) is the smallest useful step and needs no editor work.

✅ **MERGED 2026-09-04 — PR [#434](https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/pull/434)
→ `main` = `57f846f9`, a MERGE COMMIT (not a squash, deliberately: this register cites the branch's
individual SHAs throughout and a squash breaks every one — same call as #431–#433).** 24 commits,
38 files, +2,837/−367. **Merge verified by TREE DIFF against the branch head (`5a7b2512`), which came
back EMPTY** — not by exit code.

- **CI: 5 pass · 1 fail.** `lint` · `e2e` · `check-docs` · `Validate Status Files` · `audit` all green.
  `test` red **at exactly the documented floor** — CI's failing set is **19 names, IDENTICAL to the
  local baseline in BOTH directions, 0 newly red, 0 cleared**, with a planted-row control.
- 🟢 **AND CI INDEPENDENTLY RETIRED TWO LOCAL-ONLY REDS: it reports 9 failed test FILES where this box
  reports 11.** `findTermsGolden` (§C118 ㉑) and `conceptResolverIntegrity`'s merge-cycle pin **both
  PASS in CI.** ▶ Both are local-environment artefacts; do not chase either as a defect from a local run.
- 🔴 **`audit` FAILED FIRST, AND THE REASON IS A DURABLE TRAP: `npm audit` EXITS 1 ON A SERVICE OUTAGE
  EXACTLY AS IT DOES ON A REAL FINDING.** The log said
  `503 Service Unavailable — POST registry.npmjs.org/-/npm/v1/security/audits/quick`, after 7 minutes
  of retries. ▶ **Read the LOG, never the exit code** — the code cannot distinguish _"vulnerabilities
  found"_ from _"could not ask"_. Settled four ways: the same workflow **dispatched on `main` failed
  identically** (lockfiles byte-identical, so the input was unchanged); a direct probe of that endpoint
  **timed out at 25 s while the registry root answered in 0.06 s** (control); local
  `npm audit --audit-level=high` in `server/` reported **`found 0 vulnerabilities`**; and a plain
  **re-run of the job passed**. ⚠️ _Duration is the diagnostic here too_ — minutes of retries, not the
  ~3 s infra signature.
- ⚠️ **A MONITOR WAS DEFEATED BY ITS OWN GUARD, and it cost 40 minutes of silence: `gh pr checks` EXITS
  NON-ZERO WHEN ANY CHECK FAILS**, so a `|| { sleep; continue; }` wrapper skipped every iteration
  forever and emitted nothing. **Silence from a watcher is not "still pending".**
- 🔴 **DEPLOY OR EXPECT A STRANDED CONTENT TICK.** This merge touches `books/` (13 `02-structure/ch03`
  manifests), and the durable rule applies: prod's cron commits and pushes without fetching, so a push
  to `main` strands its content backup **until the next deploy**. Prod was clean at the last check, but
  that is not a standing property.

✅ **TASKS 1–5 AND 7 OF THE `data-en` UNIT ARE DONE. ONLY TASK 6 REMAINS AND IT IS BLOCKED ON A
[USER]/[LEAD] PUBLISHING DECISION, NOT ON ENGINEERING.**

- **Gate, re-run after Tasks 4–5:** `19 failed | 5,802 passed | 46 skipped (5,867)`, 10 failed
  FILES, `npm test` exit 1. **Failing set IDENTICAL to the branch baseline by NAME, both
  directions — 0 newly red, 0 cleared — with a planted-row control proving the comparator
  fires.**
- ⚠️ **`books/` IS TOUCHED IN EXACTLY ONE PLACE: the 13 regenerated `02-structure/ch03`
  manifests.** Nothing in `01-source` (licence-locked), nothing in `02-for-mt` (the tree the
  paid MT reads), nothing in `05-publication`. Verified with
  `git diff --name-only origin/main..HEAD -- books/`.
- ✅ **Reach, measured at the RENDERED OUTPUT with a control:** ch03 `<dfn>` **20/20** chemistry
  and **39/39** organic carry `data-en`; with no map supplied the same render gives **20 `<dfn>`
  and 0 `data-en`**, so the 100% is map-driven rather than stamped.
- 🔴 **A THIRD PRE-EXISTING DEFECT WAS FOUND AND FIXED ON ITS OWN COMMIT (`700b1800`), AND IT IS
  DOM-VISIBLE: render required `id` to be a `<term>`'s FIRST attribute and silently discarded it
  otherwise**, while extract reads attributes order-independently and writes that very key —
  §C89's producer/consumer shape. Corpus census: **81 class-first `<term id>` against 1,325
  id-first**. Before/after over both live books, counting unit = rendered `<dfn>` element:
  **withId 810 → 891, idLess 83 → 2, conservation 893 UNCHANGED** — the fix MOVED elements
  between buckets rather than creating any. Three byte-exact goldens regenerated; the diff was
  verified programmatically (6 lines, all identical once `<dfn>` ids are stripped from BOTH
  sides, 0 other changes). ▶ **81 published `<dfn>` gain an `id=`, so any vefur selector keyed on
  `dfn[id]` presence shifts** — recorded in the handover doc.
- 🔴 **TASK 6 STEP 6 IS THE ONLY `books/` WRITE LEFT AND IT IS A PUBLISHING DECISION.** Verified
  rather than repeated: `m68700`'s committed CNXML carries **0** `(e. …)` glosses (the
  `--no-annotate-en` holding state) while its ch03 siblings carry 4, 18 and 10, and its manifest
  holds **8 keys (4 inline + 4 definition)**. ▶ **Re-rendering chemistry ch03 today trades 8
  visible glosses for 8 `data-en` attributes that stay invisible until vefur ships its half.**
- 📋 **The handover contract is written** →
  [`docs/handoff/2026-09-02-vefur-term-english-contract.md`](../handoff/2026-09-02-vefur-term-english-contract.md).
  🔴 **It names a cross-repo decision nobody has taken: efni emits `data-en` on TWO shapes —
  `<dfn>` on section pages and `<dt>` on `*-key-terms.html` — and vefur's `glossaryTerms.ts`
  walks `dfn.term` only, so the `<dt>` half has NO CONSUMER.** Retiring `annotateInlineTerms`
  (spec §4.7, the cause of ⑰) is blocked until vefur widens its walker or efni wraps the `<dt>`'s
  term in a `<dfn>`. ✏️ **2026-10-03: the `<dt>` half is SETTLED — [USER] ruled (i), vefur widened its gloss
  selector to `dt[data-en]` (vefur #241, deployed 2026-10-03), and efni needs NO change** (keep emitting
  `data-en` on `<dt>`; vefur PR #243's handoff). ⚠️ **But retiring `annotateInlineTerms` is STILL BLOCKED, on
  efni's side and on vefur's:** efni's two aggregators still scrape the inline marker — re-measured here on
  `origin/main` `0c2f06d01`, lines containing `termEnglish`: `tools/generate-glossary.js` 0,
  `tools/generate-index.js` 0, control `tools/cnxml-render.js` 9 — and vefur's `/print/*` routes (the PDFs)
  do not read `data-en` yet. **Keep `annotateEn` on until vefur says its print path reads `data-en`.** vefur's
  half went live only on 2026-10-03 (its 2026-09-05 "live" meant merged; prod ran the 2026-08-19 build until then).
- ⚠️ **The frozen spec is amended in place under §4.2 and §8** — its three-site enumeration was
  wrong in KIND, and §8's "✅ ANSWERED" resolves scoping inside `renderGlossary`, which **never
  runs**: `<glossary>` is a SIBLING of `<content>` in **109 of 109** modules that have one, 0
  inside. Unexercised is not the same as dead — a synthetic nested glossary does reach it, so it
  was left alone.

_(historical framing follows)_ 🔴 **THE `data-en` UNIT WAS IN FLIGHT: TASKS 3–6 WERE MEASURED
UNSAFE AS WRITTEN AND WERE REPLACED WHOLESALE.** This supersedes the
line-61 RESUME's _"THE NEXT ACTION IS THE TWO RULINGS ⑱ COULD NOT TAKE"_ — **both rulings were
already merged** (`5a01f2b7`, `58b0031e`, confirmed by `git merge-base --is-ancestor`), so that
sentence had been stale since 2026-09-02. ⚠️ **This is the third time a "next action" line in
this file has outlived the commits that discharged it.** The unit is §C118 ⑰'s designed
successor: [spec](../superpowers/specs/2026-09-01-term-english-attribute-design.md) ·
[plan](../superpowers/plans/2026-09-02-term-english-attribute.md), whose 🔴 AMENDMENTS block now
owns the corrections and **must be read before any task**.

- ✅ **SHIPPED:** `b0abe8d8` term-text primitives · `cd615b9c` the inject rewire · `92f1ab81`
  `termEnglish` in the manifest + 13 regenerated ch03 manifests · `6e877f6d`/`44a2ffe5` the plan
  amendments · `fb64e653` a CLAUDE.md durable rule that had inverted.
- 🔴 **THE PLAN'S OWN TASK 1 WOULD HAVE CORRUPTED CHEMISTRY NOTATION, AND THE INVARIANT WAS
  ALREADY WRITTEN IN THE CODE IT WAS EDITING.** `stripTermMarkersToText` folds case **before**
  substituting MathML, so symbols escape the fold; the prescribed rewire substitutes first.
  Measured with the real equations maps: **6 real inputs** — `ΔHf° → δhf°`, `ΔGf° → δgf°`,
  `Eker° → eker°`. Both call sites **write** the value into output CNXML as `(e. …)`, and the
  affected glosses are in **published HTML today**
  (`05-publication/mt-preview/chapters/05/5-key-terms.html`, `.../17/17-key-terms.html`).
  `stripTermMarkersToText`'s own docstring names it _"the m68852 invariant"_ and spells out
  _"ΔHf° must not become δhf°"_. ▶ **A COMMENT STATING A RULE IS NOT THE RULE.** Fixed by
  splitting the lib into three primitives; verified **by value over 82,979 real call-site inputs,
  0 divergences**, with a control that catches the prescribed version, and the guards proven
  non-vacuous by mutation (4 red / 20 green — the 20 are the control).
- ⚠️ **AND THE PLAN'S OWN SAFETY NET WOULD HAVE SHIPPED IT.** Its Step 6 acceptance is a red
  COUNT; the whitespace half of the same change breaks three _committed_ assertions, so the
  suite goes red for the whitespace reason only, and Step 6's remedy text points the fixer at
  whitespace. Repair that and Step 6 goes green with `δhf°` shipped — **no existing test covered
  the case invariant, because its MathML fixture is the already-lowercase `x`.**
- 🔴 **`60 failed / 18 files` WAS NEVER A TEST COUNT.** The plan's own cited source,
  `test-results/c118-53-goldens-classification-2026-09-01.json`, reads
  `totals: {files: 16, findings: 60}` — **60 counts agent FINDINGS over 16 files.** A transposed
  counting unit, then used as a gate. The live floor is this file's own 19 assertions / 10 files
  (+ `findTermsGolden` as an 11th red FILE with zero failing assertions).
- 🔴 **TASKS 3–6 ARE BLOCKED ON A RE-DERIVATION, NOT A TWEAK — the consumer architecture is
  wrong.** Confirmed by execution: `renderTerm` (`tools/lib/cnxml-elements.js`) has **zero
  callers and zero tests** — patching it changes no rendered byte; a glossary definition's
  `<term>` **never reaches the id-less `<dfn>` branch**, so Task 4 as written annotates **0 of
  763**; there is a **fourth site the plan never names, `renderCompiledGlossary`**, which builds
  the key-terms page; and Task 5's vintage guard compares **two hashes of the same immutable
  file** (across 14 committed vintages of one manifest, `sourceHash` is byte-identical while
  `segmentCount` moves 282 → 312).
- ✅ **THE PATH-RESOLUTION QUESTION IS SETTLED, AND THE ANSWER IS AN EXISTING IDIOM: pass
  `termEnglish` through `options`, never read it from a `BOOKS_DIR`-relative path inside
  render.** `BOOKS_DIR` is a bare relative literal set only in `main()`, and
  `renderService.renderModule` never calls `main()` — but the file **already solved this for
  `embedMap`**, with a comment naming the server-preview case and _"future callers"_.
  `renderService.js` resolves against an intrinsic `PROJECT_ROOT`. ⚠️ **Severity, measured with
  the figure-text session: the in-process path is the editor PREVIEW, not the publisher** —
  `renderModule` returns `{html}` and writes nothing — so published output is correct and this
  is a UX gap, not a reader defect.
- 🔎 **LATENT, LOGGED, NOT FIXED:** 8 of the 10 `render-golden` fixtures carry `<dfn>` (98
  occurrences). No golden breaks today **by luck** — the only ch03 golden, `m68699`, has
  `dfn=0` — but a full re-extract populates `termEnglish` for every chapter and turns all 8 red
  at once. The plan has no step for it.

✅ **2026-09-03 ~15:52Z — THE CRONTAB HAS BEEN RE-PASTED ON PROD** ([USER] reports it done). Both DB
cron lines should now carry `>> ${DEPLOY_PATH}/pipeline-output/<script>.log 2>&1`, so `backup-db.sh`
failures stop going to cron's local mail, which nobody reads.
🔴 **ONE PROOF IS DEFERRED AND CANNOT BE PULLED FORWARD — AND THE TWO CLAIMS ARE DIFFERENT.**
`crontab -l` NOW proves the paste **landed**; only a run proves the redirect **works**. `backup-db.log`
should exist and be non-empty after the **18:30Z** tick (`30 */6 * * *`). ⚠️ **`verify-db-backup.log`
not until 1 Oct** (`0 4 1 * *`, monthly) — **its absence proves nothing before then**, so do not read
that as a failed paste.
⚠️ **The paste was safe to prescribe, and that was CHECKED rather than assumed:**
`scripts/install-cron.sh:11` is an **unquoted** `cat <<EOF`, so `${DEPLOY_PATH}` and
`${BACKUP_REMOTE:-secret:}` expand to literals before printing (verified by running it: full paths,
`BACKUP_REMOTE=secret:` intact, matching prod's existing line). ▶ **A _quoted_ heredoc would have
emitted `${DEPLOY_PATH}` verbatim into the crontab** — a path that never resolves, failing every tick,
with the redirect target equally broken so output returns to mail. **Re-check the quoting if that
script is ever edited.**
▶ **DURABLE, and it is why this sat open at all: `deploy.sh` pulls CODE, and a crontab is NOT code.**
Nothing in the automated path can ever close a cron change → [[deploy-infrastructure]].

✅ **EVERYTHING ELSE FROM 2026-09-02/03 IS MERGED AND DEPLOYED.** `main` = `1a0145d1`; prod pulled it.

- `7e42bf0c` (#431) §C118 full-corpus loop — [USER]-ruled to land RED · deployed, FAST-FORWARD, healthy
- `4e2aed09` (#432) both moderate advisories closed inside ranges that already admitted the fix
- `1a0145d1` (#433) off-box threshold **derived** from the cron (26→14), backup logging, **CI now lints `server/`**
- vefur `31c22f54` (#222) three organic ch03 redirects — **MERGED TO vefur `main`, NOT DEPLOYED**
  🔴 **CORRECTED SAME DAY — I FIRST WROTE "live" HERE, AND vefur's CI CANNOT TELL YOU THAT.**
  vefur's CLAUDE.md § Deployment: **"CI does not deploy."** `ci.yml` went green on `main` at 13:16Z
  (run `33760133797`) and that is ALL it proves. `deploy.yml` has **no successful run since
  2026-06-17, which FAILED** — yet vefur's own notes record a deploy on 2026-08-19, so the real route
  is the **manual rsync fallback, which leaves NO RUN RECORD ANYWHERE**. ▶ **A green CI on vefur is
  not evidence of a deploy, and the absence of a deploy run is not evidence of no deploy.** Neither
  direction is decidable from the Actions tab; ask the operator or probe the live bytes.
  ⚠️ **Probing cannot settle THIS one either, and that is a property of the design, not a gap:**
  `load` gates each entry on `exactSectionExists(to)`, so an undeployed table and a deployed-but-inert
  one are **byte-identical from outside** until the target publishes. **Pair the null with a control
  that CAN fire, or do not run the probe** — there is no active entry to serve as one (the physics
  block is dormant too).
  ✅ **No action follows from this, and that is the point of recording it:** the vefur publish run
  (sync → build → deploy) carries the redirect code and the new pages in ONE upload, so the
  no-404-window ordering still holds. **The error would only have bitten if someone had concluded
  the redirects were already serving and skipped the vefur deploy.**
  🔴 **`main` IS RED BY DESIGN AT 19 ASSERTIONS / 10 FILES, AND THAT IS THE FLOOR** — 15 REGRESSION +
  2 BLOCKED + 2 QUIET, clearing only on re-MT. **Diff the SET by name, never the count**, strip vitest's
  per-run `NNms` first, and check BOTH directions: a `beforeAll` timeout converts a file's assertions to
  SKIPS, so a real failure can go MISSING rather than appear. `findTermsGolden` is an 11th red FILE with
  **zero** failing assertions (§C118 ㉑, pre-existing on `main`, undiagnosed, reproduced on two trees).
  ⚠️ **TWO FULL VITEST SUITES ON THIS BOX PUSH A ~3 s FILE TO 141 s AND MANUFACTURE TIMEOUT-SHAPED REDS.**
  A run showing 23 was four such artefacts; isolated they pass 24/24, independently confirmed 24/24 by the
  sister session. **Detector must discriminate on the EXECUTABLE, not the command line** —
  `pgrep -f vitest` matches the waiting script itself and deadlocks; use `comm=node`.
  📌 **Docs-only commits are BATCHED and UNPUSHED on `docs/claude-md-stale-staleness-default`**, per the
  standing [USER] preference that a register/CLAUDE.md commit rides with the next code branch: `da6d5e8d`
  (CLAUDE.md carried `default 26` for hours after it became 14 — both defaults removed in favour of a pointer
  to the owning libs) plus this RESUME update. ⚠️ **Not pushing loses nothing for a session on THIS box, which
  reads the working tree** — but a fresh clone would not see either. Push them with the next code PR.


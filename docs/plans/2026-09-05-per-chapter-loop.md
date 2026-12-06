# The per-chapter loop — the plan of record for the clean-break re-MT

**Date:** 2026-09-05 · **Owner of:** the PROCEDURE and its ORDER.
**Status lives in** [`2026-07-21-post-item17-followup-campaign.md`](2026-07-21-post-item17-followup-campaign.md)'s ⏩ RESUME block — this document carries no status verbs and no progress counts.
**Supersedes as the operative plan:** the run-shaped Phase 3 of
[`2026-08-23-clean-break-re-mt-runbook.md`](2026-08-23-clean-break-re-mt-runbook.md). That runbook's
Phases 0–2 (captures, decisions, locks) are DONE and still authoritative as evidence; its Phase 4–5
delivery steps are folded in below. **Read it for the gates it names; run the loop from here.**

---

## Why this document exists

[USER], 2026-09-05: the campaign's purpose is to **retire the old manual MT route** — legacy code,
legacy tags, legacy `02-mt-output` — by **re-extracting and re-MT'ing all of Chemistry 2e** and
**fully MT'ing Organic**, ending with both books clean and with **their figures translated**.

The work drifted off that. Measured on the day this was written: **124 of the last 124 commits
touched no book content**, and neither register named a next chapter. The image work had become a
parallel track with its own register and its own gates — one of which *inverted* the loop by making
all images wait for a book-wide text re-MT.

🔴 **THE CORRECTION THIS DOCUMENT MAKES: FIGURES ARE A STEP INSIDE THE LOOP, NOT A TRACK BESIDE IT.**
A chapter is not done until its text AND its figures are done. That is what removes the second
editor visit, and it is the reason the loop is per-chapter rather than per-book.

---

## 🎯 MILESTONES — the ordered path from today to a running loop

**Added 2026-09-05 (evening).** The loop below is the PROCEDURE; this is the PATH TO BEING ABLE TO RUN IT.
Status of each milestone lives in the register's ⏩ RESUME, never here. **Each has a GATE — a checkable
end state, not an activity** — because "we did the work" and "the work had its effect" have come apart
repeatedly in this campaign (a merged PR is not a deployed one; a deployed migration is not an exported
glossary).

🔴 **BOTH BOOKS ARE HELD FROM PUBLISHING TODAY.** M1–M2 unblock chemistry; M3–M4 unblock organic.

| # | milestone | gate — how you know it is done | cost |
|---|---|---|---|
| **M1** | **Chemistry's glossary is clean** | 🔴 **CORRECTED — the gate is `node tools/remt-sweep.js --tier 0 --with-spawns` PASSING on the DEPLOYED payload** (redirect, never pipe). **NOT "the removal-set intersection is zero"** — eight `-ium → -ín` rows are in no removal set, so that check can read zero while blocking gate G2 still halts the run. Sequence: deploy → concept edits → one FORCED export tick → re-run tier 0. ⚠️ Merge ≠ deploy ≠ export tick. → §C127 | 0 ISK |
| **M2** | **Chemistry ch03 re-MT'd and published** | The rendered pages contain **0** of `tilbrigði`/`sjálfkvæm*`/`ílend*`/`fellihóp*` (control: a term that SHOULD be there, e.g. `mól`), and `/content/efnafraedi-2e/chapters/03/…html` is live **by byte size** with a 404 control. | **paid** |
| **M3** | **Organic's extraction gaps closed** | A re-extract of any organic chapter emits **alt segments > 0** for its exercises (control: module alt segments still emitted), and the 32 markup-bearing `<document><title>` modules emit their real title rather than a donated one. **`table@summary` has a written [LEAD] ruling** either way. | 0 ISK |
| **M4** | **Organic ch03 completed and published** | **0** English alt attributes on its rendered pages (control: the Icelandic ones still score Icelandic), and its pages live by byte size. | **paid** |
| **M5** | **Step 3 is runnable** | One chapter's figures processed end to end **unattended**, writing a `books/<slug>/figure-text/<basename>.is.json` sidecar an editor can actually see — with text-less figures SKIPPED and counted, not crashing. | small |
| **M6** | **The loop is running** | A chapter bought under clean preconditions completes all six steps and reaches a reader, and step 6 surfaces a defect class **already known** rather than a new one. | **paid** |

🔴 **M2's GATE WAS CORRECTED 2026-09-06 — IT LISTED A TOKEN THAT FIRES ON CORRECT ICELANDIC, AND A
GATE THAT CANNOT PASS IS AS BROKEN AS ONE THAT CANNOT FAIL.** The row read `…/felli*`. Measured on
chemistry ch03: **every** `felli` match — in `02-mt-output` and in the rendered pages — is
`tilfelli`, the ordinary word for *case*, rendering the English "in the case of". Its source row
`case → tilfelli` [biology] is **correct and still in the glossary**; so is `precipitation →
útfelling` [chemistry], which generates `felli` forms book-wide.
▶ **AND THE ROW BLAMED FOR IT NEVER FIRED HERE AT ALL:** `functional → felli` [physics] was the
organic defect (`fellihóp*`), and English *functional* occurs **0 times** in chemistry ch03
(control: 48 in ch20). **The `felli* ×2` this register recorded for chemistry ch03 was `tilfelli`
misclassified as contamination from the first entry onward.**
▶ **Anchored to `fellihóp*`, not dropped** — three adversarial refuters agreed: dropping it loses
coverage of the real organic shape, while the substring form trips on two correct chemistry rows.
⚠️ **"Unpassable" is the wrong word and the refuters were right to correct it: the model splits
roughly 50/50 between `tilvik` and `tilfelli`, so the old token would have failed *by luck* on one
run and passed *by luck* on the next.** A gate that passes by luck is the same defect as one that
fails by luck.

⏹ **AND M2's "published" HALF IS NOW CONDITIONAL — [USER] RULING 2026-09-06:** *nothing replaces
published pages until the new output is demonstrated to be an improvement.* Nothing has been synced
to production during this campaign; the MT-preview in use in schools is a pre-campaign vintage.
**So M2's deliverable is the COMPARISON, not the sync** — corruption count at 0 with a live control,
terminology consistency measured against the prior version, mechanics unregressed, and a sampled
read by [USER] of the segments that moved most.
▶ **Since 2026-09-16 the sync itself is [USER]'s call on prod, timed with the books' users** (Step 5);
this improvement condition is unchanged by that — it is still a condition on publishing a chapter.

⚠️ **M1 AND M3 ARE THE REAL WORK; M2 AND M4 ARE THEIR PROOF.** Do not treat M2 as "publish chemistry" —
it is "demonstrate the glossary fix reached readers". A milestone whose gate cannot fail is not a gate.

⚠️ **M3 CARRIES A DESIGN DECISION THAT MUST BE MADE BEFORE THE CODE**: emit exercise alt as a new
**field type** (purely additive) rather than a new **run** (shifts every later `b{k}` id — 855 fields
have k≥1, and an insertion at k=0 shifts all 6,664). → register §C126.

⚠️ **M5 IS THE ONE THAT COULD BE DESCOPED, AND ONLY [LEAD] CAN DO IT.** [USER] ruled figures are a step
INSIDE the loop, so as written M6 waits on M5. **If the loop ships text-only chapters instead, that is a
deliberate reversal that books a second editor visit per chapter** — record it as a decision, do not
let it happen by drift.

---

## The loop

For one chapter, in this order. **The chapter is not finished until step 5.**

| # | Step | Cost |
|---|---|---|
| 1 | **Re-extract** the chapter from `01-source` | 0 ISK |
| 2 | **Re-MT** the chapter's text | paid |
| 3 | **MT that chapter's figures** — the vector ones only | paid, small |
| 4 | **Inject → render**, and run the free source-anchored checks | 0 ISK |
| 5 | **Prepare for publication** — `generate-index`, redirect rows to vefur. **The sync is [USER]'s, not the loop's** (amended 2026-09-16, see Step 5) | 0 ISK |
| 6 | **Fix what the chapter surfaced — or LOG it**, then go to the next chapter | — |

⚠️ **Step 6 is not optional and it is why the loop is a loop.** Every chapter bought so far has
surfaced a defect class that the previous one did not. Fixing before the next buy is what stops a
defect being paid for 23 times.

📐 **The pipeline model this loop runs on — `mt-preview` baseline, `faithful` per-module overlay — is a frozen design record: [`docs/decisions/2026-09-05-mt-preview-baseline-faithful-overlay.md`](../decisions/2026-09-05-mt-preview-baseline-faithful-overlay.md). Read it before reasoning about where an editorial fix lands.**

🔴 **STEP 6 HAS A DESTINATION NOW, AND IT DID NOT BEFORE — ADDED 2026-09-05 AFTER [USER] ASKED WHETHER
EDITOR-FIXABLE ISSUES WERE ACTUALLY BEING LOGGED. BY THIS ROUTE THEY WERE NOT.** This row said only
*"fix what the chapter surfaced"* and named no artifact, so run-surfaced items landed in the register's
running prose **by convention**, while the [LEAD] ruling of 2026-08-23 had already designated one home
for exactly this class. **A step with no destination is not a step.** Route every step-6 item, in the
SAME COMMIT that observes it:

| what you found | where it goes |
|---|---|
| a defect **deferred to a HAND fix** (an editor can do it in the UX) | ⚒️ **Post-run manual-fix ledger** in the campaign register. ⚠️ **Admission rule 3 is binding: name WHERE the hand fix is performed.** An item whose hand fix has no home reads as handled and is not — that is what killed M1. |
| a defect needing a **CODE** fix | a numbered **§C…** section in the register, as a [CODE] item. **Not the ledger** — its predicate is *"cheaper by hand than by code"*. |
| a **premise pin** the corpus moved | bump it in the commit that observes it; the pin files say so themselves. |
| §C122's per-chapter **id-reattach mismatch count** | the chapter's step-6 entry — the count **and** the offending segment id. |

⚠️ **"It is in a commit message" and "it is in the register prose" are NOT the same as being logged.**
Neither is reachable by a human editor opening the segment editor, and neither is machine-readable.
▶ **And the per-book `translation-errors.json` is NOT a substitute — it is structurally blind to the
worst case**: a module the injector REFUSES is never "checked", so it is folded anonymously into
`skippedUntranslated`, while the *stale* file left on disk can still be scored **PERFECT**. Measured on
organic ch03: `m00037` sits inside `"perfect": 7`. **The more severe the failure, the less visible it is
in that file.** → register §C123 and the M4 ledger entry.

---

## Step 0 — before any new chapter: finish the two that are bought

🔴 **REWRITTEN 2026-09-05 (evening) — EVERY CLAIM IN THE PREVIOUS VERSION OF THIS BLOCK WAS STALE, INCLUDING ITS HEADLINE.** It read *"TWO CHAPTERS HAVE BEEN PAID FOR AND NEITHER HAS REACHED A READER"*. **Measured by fetching the content files: BOTH are live** — chemistry 9 of 10 pages, organic 11 of 13 (2026-09-02 vintage). **What has not reached a reader is the RE-MT'd version of either.** ▶ **A sync is an UPDATE, and a hold withholds an improvement rather than protecting a reader.** *(A page URL 200s for everything — only the content file and its byte size mean anything.)*

⏹ **BOTH CHAPTERS ARE NOW HELD, AND NEITHER HOLD IS FREE TO LIFT:**

- **Chemistry ch03** — re-extracted, re-MT'd 2026-09-01, injected, **rendered** (PR #449). 🔴 **HELD: it was bought under the CONTAMINATED glossary and its RENDERED pages carry the damage** — `tilbrigði` ×1, `sjálfkvæm*` ×2, `ílend*` ×1 (control `mól` = 334). **[USER] 2026-09-05: re-MT it against a clean glossary before it syncs.** → **M1 then M2**. The repair is **paid**; no free re-run reaches it, because the wrong words are in the translation itself.
- **Organic ch03** — re-MT'd against the clean glossary, September exercises **assembled**, injected (7 of 8; `m00037` refused), **rendered**. 🔴 **HELD on §C123: 117 of 198 `alt` attributes on its pages are English**, and they are **already live** — so the hold withholds the §C121 terminology fix rather than shielding readers from the alts. → **M3 then M4**. ⚠️ `m00037` is ledger item **M4 (⚒️)**, editor-fixable, and its route is now proven — see the frozen pipeline model.

---

## Preconditions the loop CONSUMES and does not regenerate

⚠️ **Tier 0 reads the GLOSSARY. Every other tier reads something the loop rewrites.** That is why
a tier-0 failure is a precondition and a tier-1..4 rate is a statement about the committed vintage.
Reproduce with `node tools/remt-sweep.js --tier 0 --with-spawns` — **redirect, never pipe** (the
tool exits with stdout in flight).

**Measured 2026-09-05 — the list is now short:**

| Gate | Where | Row | Ruling |
|---|---|---|---|
| G1 | chemistry | `SI` → *alþjóðlega einingakerfið*, `Si` → *kísill* | **[USER] 2026-09-05: a chemical symbol keeps its symbol.** Neither casing may be translated. |
| G3 | both books | `plus` → *plús*, `minus` → *mínus* | see the §C73 control below |
| — | chemistry | harmful headwords remain in the committed glossary | chemistry still resolves through the `physics + biology` fallback that was removed from organic |

🔴 **THAT ROW USED TO SAY "85 of §C119's 127" AND CITING IT AS THE FIX IS THE TRAP.** The frozen §C120 set built from it **does NOT discharge §C121** — verified with a control: it holds `established` and `fall` but **NOT** `double`, `functional`, `multiple`, `form`, `consistent`, all five still `approved` in chemistry. §C119 audited **ORGANIC**; only `Si` is new. **Build a corrected set — the count is not the point, the coverage is.** → register **§C126**, milestone **M1**.

▶ **All four contested rows are `domain: physics`.** They are the same fallback contamination
§C119 fixed for organic, still present in the book the loop is about to spend money on.

▶ **The §C73 control says delete rather than keep.** The committed MT was produced under an older
glossary, so it is the unprompted control: English `plus` occurs **415** times in chemistry and the
Icelandic output contains *plús* **9** times, with **0** occurrences of `plus` left untranslated.
The model is already choosing contextually (*og*, *auk*, a `+` sign) where a flat map would force
*plús* on all 415. **A glossary entry that overrides a choice the model makes better than a flat map
can is one to delete.**

🔴 **A glossary fix goes in the file the code reads, never in SQL** — a hand `UPDATE`/`DELETE` is
reverted on the next boot by the migration that re-asserts these values, with no error and no log
line. → CLAUDE.md, and `server/lib/houseStyleTerms.js` for the ruling shape.

---

## Step 1 — re-extract

```bash
node tools/cnxml-extract.js --book <slug> --chapter <N>
```

⚠️ **Flags, never positionals** — the positional this tool declares is `input`, a file path.
⚠️ **`--output-dir` is accepted, printed in `--help`, and IGNORED.** It writes into the real tree
and exits 0. Do not reach for it to make a run safe.

**Chemistry's re-extract is already done and current** — today's extractor reproduces the committed
`02-for-mt` and `02-structure` byte-for-byte across all 149 modules. **Organic's is mandatory per
chapter**: 255 of 342 segment files differ from what today's extractor produces.

---

## Step 1b — the PRE-BUY term scan (free, and it decides what Step 2 buys)

```bash
node tools/chapter-term-check.js --book <slug> --chapter <N> --pre-buy        # 0 ISK
```

⚖️ **[USER] RULED 2026-09-19: a 2–3,000 ISK re-MT per chapter is not sustainable when the issue
is a few term replacements.** ch05 (enthalpy), ch06 (subshell) and ch07 (electronegativity,
resonance, Lewis structure) each paid for a re-buy because the terms were found AFTER the buy.
▶ **Settle the chapter's subset here, before any money moves.**

It reads the chapter's English only, so it runs before the buy and costs nothing. It prints
**(a)** frequent terms with **no glossary row** — the book's own `[[term:…]]` key terms first —
**(b)** frequent terms that have one, as `--glossary-only` candidates, and **(c)** the short math
labels. 🔴 **(a) is the case the post-buy check structurally cannot see (§C164)**: with no row,
ch07's *resonance* came back as COVALENCE in 15 of 24 segments, a section title among them.
A term in (a) that matters needs a **house-style ruling** (`server/lib/houseStyleTerms.js`, which
migration 051 asserts on boot) → **deploy → export tick → then buy**, because `--glossary-only`
refuses a headword the committed glossary does not carry.
⚠️ **Every row is a QUESTION, not a finding** — the model renders most chemistry correctly
unprompted (§C73). One-word fragments of longer candidates are hidden unless `--all-fragments`.

---

## Step 2 — re-MT the text

```bash
node tools/api-translate.js --book <slug> --chapter <N> --dry-run --force --no-glossary   # 0 ISK — see below, --force is REQUIRED; the arm too, so the rehearsal mirrors the buy
node tools/api-translate.js --book <slug> --chapter <N> --force --no-glossary
```

🔴 **`--no-glossary` IS MANDATORY AND THE DEFAULT IS THE WRONG ONE.** [USER] ruled 2026-09-06 to
take the glossary off the MT wire (§C133 measured its effect *inside* the same-arm noise floor; the
verbatim ruling is quoted in the register’s **§C133**). **That ruling was implemented for the FIGURE leg (`153858a3`)
and never for the TEXT leg**: `parseCliArgs` in `tools/api-translate.js` declared
`{ name: 'noGlossary', flags: ['--no-glossary'], default: false }`. **Nothing
gated on the arm** — `glossaryArm` was read by two test files and by no check — so the ruling was
enforced only by the operator remembering an optional flag this command did not show. Practice has
been correct (all 13 ch03+ch04 provenance sidecars read `arm: "no-glossary"`), which is exactly what
makes the omission easy to miss. ▶ **The damage lands INSIDE the paid translation and the repair is
a paid re-run**: `addition → álagning` (*a tax levy*) is 8 chars, so `filterGlossaryForText` selects
it by case-insensitive SUBSTRING, in 23 of 23 chemistry chapters. **Verify the arm after every buy:**

```bash
grep -ah -o '"arm"[^,}]*' books/<slug>/02-mt-output/ch<NN>/*-provenance.json | sort | uniq -c
# every module must read arm: "no-glossary"
```

> **AMENDED 2026-09-28 — THERE IS NO DEFAULT ARM ANY MORE.** A live run now **refuses** (exit 2)
> unless exactly one of `--no-glossary`, `--glossary-only <list>` or `--full-glossary` is given;
> `--full-glossary` spells out what a flagless run used to send silently. `--dry-run` does not
> refuse, but its last line says whether the live run would. → `resolveGlossaryArm`, pinned by
> `tools/__tests__/api-translate-glossary-arm.test.js`. ⚠️ **The tool forces you to STATE an arm;
> it does not choose one for you** — `--no-glossary` is still the ruling, and the post-buy
> `grep` above is still how you confirm what was sent.

> **AMENDED 2026-09-19 (chemistry ch05) — ONE BOUNDED EXCEPTION: `--glossary-only "enthalpy,enthalpy change"`.**
> A paid probe of `m68727` with `--no-glossary` rendered *enthalpy* as `varmaorka` / `varmi` / `entalpía`: 40 of 86
> enthalpy segments were `varm-` only. With the two-term subset, 86 of 86 were `vermi`. [USER] chose the subset for ch05.
> Record, and why only a measured mirror case qualifies:
> [`docs/decisions/2026-09-19-enthalpy-glossary-subset-exception.md`](../decisions/2026-09-19-enthalpy-glossary-subset-exception.md).
> On a chunk without either headword nothing is sent, so the wire is identical to `--no-glossary`. ▶ **The arm check
> above therefore accepts `arm: "glossary-only"` as well as `"no-glossary"`.** A bare `"glossary"` is still wrong.
> ✅ **[USER] 2026-09-19: the subset is chemistry's STANDARD arm, and each chapter gets TWO checks of its own**
> ([`docs/decisions/2026-09-19-glossary-subset-standard-per-chapter.md`](../decisions/2026-09-19-glossary-subset-standard-per-chapter.md)):
> **(a) subset candidates.** Chapters are thematic, so look for this chapter's own mirror-case terms: approved
> glossary headwords the chapter's MT renders inconsistently or collapses onto another term's Icelandic. A term
> joins the chapter's `--glossary-only` list only on measured evidence, re-buying with `--module` only the
> affected modules. **(b) short math labels.** Look for labels the book's `math-label-map.json` translates but the
> short-label default renders in English. [USER] rules on each one, and the ruling goes into
> `LOCALIZABLE_SHORT_LABELS` with its reason (`rxn → hvarf` was the first). Inject applies the substitution, so a
> ruling needs a re-INJECT, not only a re-render.
> ▶ **Run both checks with ONE free command, after the text buy and before inject:**
> `node tools/chapter-term-check.js --book <slug> --chapter <N>` (`--top 0` lists every candidate, `--json` everything).
> It prints the MT arm the chapter was bought under, then (a) terms whose approved Icelandic reaches under half their
> segments, with other glossary targets over-represented there ("also present", a hint, not proof), and (b) short
> labels, marking the 2026-09-04-ruled ones so only ❓ rows are questions. ⚠️ **Every (a) row is a question, not a
> finding:** most are synonyms the MT rightly chose or wrong-sense homographs (`yield` the verb). A mirror case looks
> like ch05's enthalpy: a high segment count, and another term's word in the uncovered segments. **Take the list to
> [USER]; confirm a candidate with a paid per-module re-buy only after [USER] picks it.**
> ⚠️ **Never pass `--force` chapter-wide to redo one module** — use `--module` (below). ch05's probe module would
> otherwise have been bought a third time.

⚠️ **AND `--dry-run` WITHOUT `--force` IS USELESS — it reports `To translate: 0` and prices
nothing**, because `mtRunDecision` skips on file existence. The pre-flight is the `--dry-run --force`
form above; it costs **0 ISK**, exiting before `createClient()` is ever constructed.

🔴 **`--force` IS MANDATORY.** `mtRunDecision` skips on FILE EXISTENCE, not a content hash, so a
bare run reports `To translate: 0 / Already done: N` and translates nothing while exiting 0.

🔴 **RE-EXTRACT FIRST OR THE MONEY IS WASTED.** `api-translate` reads the GENERATED `02-for-mt`,
never `01-source`, and spawns no extractor — so a `--force` after an extraction fix re-translates
the OLD English, reproduces the defect exactly, and exits 0.

**Measured cost, chemistry:** 1,237–3,132 ISK estimated per chapter (median ~1,884); billed runs
**~0.75× the estimate** and the ratio is not constant (0.68–0.75 by book, 0.535–0.896 per module).
**Quote a chapter as a range, never a point.**

### Retrying a HELD-BACK module — the per-module path

🔴 **EXIT 1 IS NOT A FAILED RUN.** A module with a bracket-marker delta or an id-reattach mismatch
is **held back** (a per-module ⛔ line) and forces `process.exit(1)` — but **its output IS written
and the API call IS paid for either way**. Read the summary, not the exit code. `Failed: 0` with
exit 1 means every module was bought and at least one needs review.

🔴 **NEITHER OBVIOUS RETRY IS CORRECT.** `mtRunDecision` keys on FILE EXISTENCE, so after a
held-back module:
- a **bare re-run** reports `To translate: 0 / Already done: N`, translates nothing, exits 0;
- a **bare `--force`** re-buys **every module in the chapter**, paying twice for the good ones.

✅ **The retry is per-module** (verified 2026-09-06 by dry-run — `--module` is singular, one id per
invocation, and requires `--chapter`):

```bash
# which modules were actually rewritten? today's date = already done
grep -a generatedAt books/<slug>/02-mt-output/ch<NN>/*-provenance.json
node tools/api-translate.js --book <slug> --chapter <N> --module <mNNNNN> --force --no-glossary
# the arm is REQUIRED since 2026-09-28 — use the SAME arm the chapter was bought with
```

**Measured:** scoping to chemistry ch03's largest module priced at **~623 ISK** against **~1,408 ISK**
for the whole chapter — so a retry costs its own module, not the chapter.

▶ **[USER] RULING 2026-09-06 — A SPORADIC MARKER DEFECT IS RETRIED, NOT CODED AROUND.** Measured on
two same-arm ch03 runs: 1 module of 12 module-runs was held back, and **the second run got both
defects right unaided**. Retry ≈ 175 ISK for an average module. ▶ **And the proposed code fix
measured WORSE than the retry**: unwrapping the invented markers yields `C2H5O2N`, while the clean
run naturally produced `C neðanskrift 2 H neðanskrift 5 …` — spelling "subscript" out in words, which
is what the English does deliberately for screen readers. **Spend on guards and the occasional
in-loop re-MT, not on code that ships inferior text.** → register §C134 for the two classes and the
one measured blind spot.

⚠️ **THE RULING DEPENDS ON THE DEFECT BEING DETECTED, AND THAT IS VERIFIED — DO NOT EXTEND IT TO A
SILENT ONE.** Four guards cover invented/dropped markers: `bracketMarkerDelta` (**per segment, per
type** — deltas that sum to zero are still counted in `segmentsWithDelta`, so it does not fall into
the cancelling-tally trap), `reattachIds`' count guard, inject's residue check (which **refuses the
module**), and `unwrapInventedMarkers` for unknown types. **A defect no guard sees is a different
decision.**


---

## Step 3 — MT that chapter's figures

🔴 **RUN THIS IMMEDIATELY AFTER STEP 2, FOR THE SAME CHAPTER, BEFORE ANY EDITOR OPENS IT. THE
ORDERING IS THE WHOLE POINT AND IT IS [USER]'s RULING** (2026-09-06, restated 2026-09-12).
One-pass edit + one-pass approval means the editor sees a module **once**, so its figures must
already be there when they do. A chapter whose text is bought and whose figures are not books a
**second editor visit** — which is a cost paid in the scarcest thing this project has, not in ISK.
▶ **Text and figures are ONE unit of work per chapter. Do not batch the figures of several
chapters "later"; that is the same reversal by another name.**
⚖️ **ONE SCOPED EXCEPTION — `lifraen-efnafraedi` ONLY ([USER] 2026-09-22):** its artwork delivery
has not arrived, so its text may be bought first, **on the condition that editors stay off each
such chapter until its figures are done.** Every other book keeps this rule unchanged. →
[`docs/decisions/2026-09-22-organic-text-before-figures-exception.md`](../decisions/2026-09-22-organic-text-before-figures-exception.md)

🔧 **BEFORE ANY `figure-run.js` RUN, ON ANY BOX: CHECK ITS LOCAL PREREQUISITES.** They are not repo dependencies, and two of them fail quietly or per figure rather than up front: the Python libraries (numpy included), poppler's `pdftocairo`, and the official STIX 1.1.0 font file (§C140 ⑥a; never committed). **The list, the paths and the download source live in [`experiments/figure-text-translation/README.md`](../../experiments/figure-text-translation/README.md) § Running it — read them there.** Gate, run from `experiments/figure-text-translation/`: `FIGTEXT_PYLIBS=./pylibs python3 test_figrings.py` and `FIGTEXT_PYLIBS=./pylibs python3 test_figsym.py` each print `ALL PASS`. ⚠️ `--dry-run` cannot catch a missing font: it composes nothing.

✅ **THE PAID PATH IS PROVEN — first real run 2026-09-12, `CNX_Chem_04_03_flowchart`, ~1 ISK.**
Sidecar minted, SVG composed and published, `image-mapping.json` already carrying the swap, and the
identity seam held *through* payment. Translation quality with **no glossary on the wire**:
`Molar mass → Mólmassi`, `Stoichiometric factor → Efnajöfnustuðull`, `Avogadro's number → Tala
Avogadros`. Verified by VALUE with English controls at 0, not by tally.

🔴 **RUN PAID FIGURE WORK IN THE FOREGROUND, IN MODEST BATCHES. A LONG-RUNNING *BACKGROUND* TASK
IS KILLED — AND IT IS NOT THE DRIVER'S FAULT.**

⚠️ **CORRECTED SAME DAY. The first version of this block said "a chapter-wide paid run exhausts
memory; buy one figure per invocation" — WRONG ABOUT BOTH CAUSE AND REMEDY, and it was committed
before the controlling measurement was taken.** A per-figure loop was then killed too, which
refuted it. What settled it: **running the supposedly-guilty figure ALONE succeeded at a peak of
2,823 MB used out of 9.7 GB**, and the box reported ~7 GB *available* after every figure and at the
moment of each kill. ▶ **The driver is not exhausting memory.** Four kills, all of long-running
BACKGROUND tasks; the same work run in the FOREGROUND completed 6 figures at a time, twice, without
incident. **The common factor is the background task's lifetime, not the figure count, not the
module, and not the artwork.**

▶ **THE LESSON UNDER THE LESSON: a remedy that appears to work is not evidence for the diagnosis
that motivated it.** Per-figure invocation DID get 13 figures through — which read as confirmation,
and was coincidence. A cheap control (run one figure, watch peak memory) was available the whole
time and would have refuted the story in one command.

```bash
# the working shape — note the TRAILING NEWLINE on the todo file (see below)
while read -r f; do
  node tools/figure-run.js --book <slug> --chapter <N> --figure "$f"
done < todo.txt
```

⚠️ **A clean `--dry-run` still tells you cost and classification, not survivability** — the
chapter-wide rehearsal succeeded on that chapter twice while live runs were being killed. That much
holds; it simply is not evidence about the driver's memory, since the kills were not memory-bound.

✅ **NOTHING IS LOST WHEN IT DIES.** The paid stage is all-or-nothing per figure, so every completed
figure is whole — sidecar *and* published SVG — and the rest stay eligible. Re-running skips what was
bought. Proven twice: an OOM kill mid-chapter and an earlier one mid-figure both left a clean tree.

⚠️ **THREE THEORIES THAT WERE WRONG** — do not re-run them. NOT concurrent load (7 GiB free,
nothing else running). NOT large artwork (the offending module's biggest source is 2.3 MB; the 38 MB
photographs sit in a module that ran fine). NOT figure count per invocation (the single-figure
control peaked at 2.8 GB and a 6-figure foreground batch ran clean).

⚠️ **GIVE THE TODO FILE A TRAILING NEWLINE** — `while read` drops a final line without one, and it
silently skipped a figure. **State the denominator and check it:** enumerated = copied +
already-bought + todo, and total labels expected. Every error in this run surfaced as an arithmetic
mismatch, never as an intuition.

```bash
node tools/figure-run.js --book <slug> --chapter <N> --dry-run   # free: classify + name, buys nothing
node tools/figure-run.js --book <slug> --chapter <N>             # the paid run
node tools/figure-run.js --book <slug> --chapter <N> --stale     # recompose only, 0 ISK
```

The driver enumerates the chapter's figures, resolves each source (PDF, EPS or AI), classifies it,
sends only the vectors whose text it can actually read to the paid MT, and **writes the
`books/<slug>/figure-text/<basename>.is.json` sidecar** that the editor's review panel and
`publish-figure-svg.js` both read. Text-less figures and photographs land in a `copied-*` outcome —
**counted and NAMED, never crashed on and never paid for**. ⚠️ **The driver publishes `translated`
figures, plus one kind of copy:** a pure-vector `copied-textless` figure that already has an `.svg`
image-mapping row is recomposed from its source artwork and published at 0 ISK (§C159). Every other
`copied-*` bucket records a decision about a figure; it does not move the artwork onto the page.
⚠️ **The dry run's buy list is its `would buy` line**, with billable characters and an ISK estimate
— not the `translated` count, which also holds figures whose stale sidecar is recomposed for 0 ISK.
It also names every figure and asserts its own partition. *(Corrected 2026-10-01: this said the
driver publishes only `translated` figures, that the dry run prints no cost estimate, and that the
`translated` count is the buy list; all three went stale with §C140 ⑦ and §C159.)* Its design is
[`docs/superpowers/specs/2026-09-06-m5-figure-driver-design.md`](../superpowers/specs/2026-09-06-m5-figure-driver-design.md).

🔴 **NEITHER `--stale` NOR `--force` CAN RE-BUY A FIGURE THAT HAS A SIDECAR.** `--stale` recomposes
it when it is stale and `--force` even when it is current, both from the sidecar's own blocks — and
after an editorial correction those blocks ARE the corrected Icelandic, so re-running the MT would
overwrite the correction *and* charge for it. **To re-buy a figure, a human DELETES
`books/<slug>/figure-text/<basename>.is.json`** and runs `--figure <basename>` without `--stale`,
dry-running that command first: a chapter-wide plain run buys EVERY figure in the chapter that has
no sidecar. There is no `--retranslate`. The paid stage runs for exactly one class of figure: one
with **no sidecar file** that classifies `translated`. ⚠️ **Only `--stale` spends nothing at all**
(§C140 ㊴): it refuses the paid step outright, and it also reaches the textless figures, which carry
no sidecar. **`--force`, like a plain run, still buys any figure with no sidecar file that classifies
`translated`.** *(Corrected 2026-10-01: this said neither flag "CAN SPEND", which was never true of
`--force`.)*

⚠️ **`--chapter` is required on EVERY invocation, `--stale` included** — the CLI refuses without it.
*(Corrected 2026-09-08 before it was written down: a bare `--stale` was proposed for this block,
from a misreading of the driver's own docstring, which says that putting `--stale`/`--force` in
`VALUED_FLAGS` would make the bare flag a usage error — a statement about value-taking, not about
`--chapter` being optional. `parseCli` throws `--chapter is required`.)*

⚠️ **Do NOT read a clean run here as M5's gate being met.** That gate is one chapter's figures
processed end to end unattended, and **whether it has happened is the register's ⏩ RESUME to say**,
never this document.

🔴 **CORRECTED 2026-09-06 [USER] — THE 691 `_IS` SVGs ARE NOT MT OUTPUT AND ARE NOT A STARTING POSITION.** This paragraph said they were *"MT-preview quality by construction"*. **They are not: they are a Claude Cowork experiment and were never run through Miðeind's MT at all**, and the approach has moved on considerably since (the working sessions of the last ~week). ▶ **So chemistry does NOT start ahead of organic — BOTH books start from zero**, and any plan that sequences the two on that supposed asymmetry is built on a false premise. *(This paragraph was itself cited that way on 2026-09-06 before the correction; it is exactly the "a wrong 'already built' is the expensive error" shape.)*

▶ **[USER] RULING 2026-09-06 — EVERY IMAGE IS RE-PROCESSED, AND THE SPLIT IS BY IMAGE KIND, NOT BY BOOK:**
- **photographs move over UNTRANSLATED** — they carry no text paths, so there is nothing to translate and nothing to pay for;
- **vector images WITH TEXT PATHS go through the MT.**
▶ **That split is the driver's first job**, and it is what makes a figure the reader finds no text in a *classification* problem rather than an error-handling one: a text-less vector and a photograph are both "copy it over", not "crash", and not "pay for it". *(Reworded 2026-09-08: this cited a numbered gap that has since been closed and deleted above, and a figure population from a superseded census. **Figure populations are owned by [`experiments/figure-text-translation/TEXT-COVERAGE.md`](../../experiments/figure-text-translation/TEXT-COVERAGE.md); this document restates none.**)*

⚠️ The 691 are git-tracked, so `git checkout` remains the restore — but treat them as **an artifact to be replaced**, never as coverage already achieved. **Do not count them in any figure-progress number.**

---

## Step 4 — inject, render, and the free checks

```bash
node tools/exercise-assemble.js --book <slug> --track mt-preview --chapter <N>   # ORGANIC ONLY — before render
node tools/cnxml-inject.js --book <slug> --chapter <N>
node tools/cnxml-render.js --book <slug> --chapter <N>
node tools/source-roundtrip-check.js <slug> ch<NN> --verbose
node tools/render-oracle-check.js  <slug> ch<NN> --control
```

🔴 **CORRECTED 2026-09-23 — THE TWO FREE CHECKS TAKE THE DIRECTORY NAME, `ch<NN>` (`ch01`, `appendices`), NOT THE NUMBER.** This block said `<N>`; measured: `source-roundtrip-check lifraen-efnafraedi 1` prints *"No such chapter"* and `render-oracle-check lifraen-efnafraedi 3` prints *"Chapter 3 not in the manifest. Present: ch03"*. The render oracle's manifest covers **organic ch03 only**.
⚠️ **ORGANIC HAS AN EXERCISES BUNDLE THAT CHEMISTRY DOES NOT, AND THIS PLAN NEVER NAMED ITS TWO TOOLS** (register §C188). Its English is produced by `node tools/exercise-extract.js --book <slug> --chapter <N>` (Step 1, beside `cnxml-extract`) and bought by Step 2's `--force` with the rest of the chapter. Its Icelandic reaches pages only through **`exercise-assemble`, run before render** — skip it and the render publishes whatever sidecars were assembled last (§C181: 31 committed sidecars predate their own chapter's MT). `chapter-term-check` cannot see the bundle (§C188 ①), so count a subset term's coverage there by hand.

⚠️ **Run `source-roundtrip-check` with `--verbose`** — it caps its detail listing at 4 per category
per module, so a non-verbose read is a truncated view that looks complete.
⚠️ **Run `render-oracle-check` with `--control` before believing a clean result.**

> **AMENDED 2026-09-17 (§C140 ㉟, register §C145): four checks Step 4 was missing, each learned from one incident.**
> 1. **A red fidelity manifest is a stop.** If `books/<slug>/translation-errors.json` reads `green: false` after the inject, stop before committing. ⚖️ **ORGANIC, [USER] 2026-09-23: read it PER CHAPTER** — 0 `unexplained` rows for the chapter's modules in `tracks['mt-preview'].modules`. The book-level `green` cannot be true until all 342 organic modules are injected (it also requires `skippedUntranslated` 0), so as a book-level stop it would halt every organic chapter. → [`docs/decisions/2026-09-23-organic-ch01-term-rulings.md`](../decisions/2026-09-23-organic-ch01-term-rulings.md) On 2026-09-06 it did, the commit went ahead, and a literal `[[term:` reached a prepared page 11 days later.
> 2. **Chemistry ch03 only:** after ANY inject, re-apply ⑰'s holding state: `node tools/cnxml-inject.js --book efnafraedi-2e --chapter 3 --module m68700 --no-annotate-en`. This applies until ⑰ is fixed (register §C118 ledger). ✏️ *2026-12-05: ⑰ is now register §C299, and its known set is four modules: m68700 (ch03), m68733 (ch06), m68747 (ch08) and m68844 (ch19). `scripts/chemistry-autorun-chapter.sh` re-injects all four with `--no-annotate-en`; a manual inject of those chapters must do the same.*
>    ✅ **AMENDED 2026-09-17 (§C145 ① shipped) — FORGETTING THIS IS NO LONGER SILENT.** A default chemistry inject now **REFUSES** m68700 by name (`FAILED — Marker residue … [[term: TRUNCATED`) instead of writing the corruption and exiting 0. The remedy command is unchanged; what changed is that the run stops rather than looking clean. **The same refusal now fires on m68733 (ch06), m68747 (ch08) and m68844 (ch19)** — ⑰'s other three modules, previously masked by an unrelated incompleteness skip. For those three `--no-annotate-en` clears the residue but they stay skipped for missing segments, so **do not read their refusal as something your inject broke.**
>    ✏️ *2026-12-06 (register §C297, PR #932): measured on temporary copies, all four now inject COMPLETE under `--no-annotate-en`, so "they stay skipped for missing segments" no longer holds. And inject now lists the modules it refused in the manifest's `refused`, which keeps it from reading green. So on a ⑰ chapter the chapter inject's own manifest is not green: check that every module its `refused` lists is one of the four, apply this item, and then read item 1's `green` from the manifest the last re-run wrote. That manifest lists only its own run's refusals (register §C297, P8), which is why the first check comes first.*
> 3. **The two free checks above cannot see the translated output.** They render `01-source` English in memory. ✅ **The opener-only census this point used to prescribe is now MECHANICAL at both stages (§C145 ①②):** inject refuses a module whose output carries a surviving marker, and render refuses a page that does. **Run the manual census only over the tree as it already EXISTS** — pages written before those gates were never checked by them — and pair it with a positive control: `grep -rlaE '\[\[[A-Za-z][A-Za-z0-9_]*:' books/<slug>/05-publication/`.
> 4. **A render is not "figures only" if `03-translated` moved.** Before rendering, compare `git log -1` on the chapter's `03-translated` directory with `git log -1` on its `05-publication` directory. If the injected CNXML is newer, the render also publishes a text change, so predict it.

🔴 **`02-mt-output`, `03-translated` and `05-publication` ARE NOT CORRECTNESS REFERENCES.** The gold
is `01-source` and OpenStax's published HTML. A diff against previous output answers *"did anything
change"*, never *"is this right"*.

---

## Step 5 — prepare for publication (the sync is [USER]'s)

> **AMENDED 2026-09-16 — [USER] ruling:** the loop ends when the chapter is **prepared**. Whether and when
> it reaches readers is [USER]'s manual sync on prod, timed with the books' users — one chapter, a batch,
> or a selection that holds back chapters in use this semester. **No session runs the sync.**
> Record: [`docs/decisions/2026-09-16-chapters-prepared-sync-timed-by-classroom-use.md`](../decisions/2026-09-16-chapters-prepared-sync-timed-by-classroom-use.md).
> 🔴 **The sync selects BOOKS, never chapters** — every chapter in a book's `05-publication/` ships on the
> next sync of that book, so holding one chapter back while releasing another is not yet possible →
> campaign register §C142.

The loop's part: render → `generate-index` → **hand the redirect rows to vefur**. Then stop.
[USER]'s part, when they choose to publish: **named-book** sync → build → deploy. The cautions below are
for that act.

🔴 **NAME THE BOOK.** A bare `sync-content.js` publishes EVERY book, including the ones held back.
🔴 **Hand vefur the `from`/`to`/`moduleId` rows BEFORE the sync**, not after — its redirect entries
are inert until their target exists, so redirect-then-sync is the only ordering with no 404 window.
⚠️ **Verify by fetching `/content/<book>/chapters/<NN>/<file>.html` and judging by BYTE SIZE.**
Every page URL returns 200 with an identical SPA shell.
🔴 **A FIX ON AN mt-preview PAGE DOES NOT REACH READERS WHERE THE FAITHFUL OVERLAY COVERS THAT PAGE** (added 2026-09-17, §C148). vefur copies `faithful/` over `mt-preview/`, so for a module with a faithful copy (chemistry ch03's 3-0 and 3-1; a faithful ROLLUP only when vefur's rule admits it — the whole chapter faithful, or efni's `rollups-complete` marker present — read `overlayFaithful` in vefur's `scripts/sync-content.js`), readers get the faithful page. §C148's re-inject made all 5 example captions Icelandic on mt-preview, and 3-1's copper caption stayed English for readers. ⚠️ **And no re-inject can reach it today:** chemistry's faithful segments were moved aside on purpose (§C112), and the faithful track is regenerated by hand. ▶ **Before claiming what a sync ships, list which of the changed pages have a faithful twin** — the overlay model is the 2026-09-05 decision record linked above.
✏️ *2026-10-03: chemistry's instance is ruled for retirement.* [USER] ruled that day to retire the stale June–July faithful vintage (ch01, ch03 and the rollups, both `05-publication/faithful/` and `03-translated/faithful/`); plan [`docs/superpowers/plans/2026-10-03-chemistry-faithful-retirement.md`](../superpowers/plans/2026-10-03-chemistry-faithful-retirement.md). Whether it has landed and reached readers is the campaign register's to say. Once it has, and until the next *Vista + Birta* creates a fresh faithful module, chemistry has no faithful twin, and readers get mt-preview. **The rule stands:** the overlay model is unchanged, and the rule applies again from the first new faithful publication.

---

## What the loop retires as it goes

The deletion half of the purpose is not a separate project — most of it falls out of the loop:

- **Legacy `{{i}}`/`{{term}}` markers** survive in **74 of 149** chemistry `.is.md` files and **0**
  of 149 `.en.md`. Organic is clean on both sides. **A re-MT retires them mechanically**, and the
  back-compat branch in `cnxml-inject.js` becomes dead code once chemistry is through.
- ⚠️ **`++text++` IS NOT in that sweep.** It is the retired EN-side dialect *and* the segment
  editor's current underline button output. Retiring the dialect must not break the button.
- **`docx-import` is already gone from the data** — 237 of 237 provenance sidecars read
  `api-translate`. The tool is still live; retiring it is a contract decision, not a deletion.
- **`mtReady`** — a stage whose only producer is archived — is still in the sequential prerequisite
  chain, and `pipelineService` still spawns two tool paths that do not exist.
- **138 `-links.json` sidecars** from the protect-segments era remain tracked.

---

## Order of chapters

[LEAD] sets it. The default is **ascending, chemistry first**, because chemistry's re-extract is
already current and organic needs a per-chapter extract as well.

⚠️ **One chapter at a time, and stop after each.** The acceptance criterion for the whole campaign
is **never having to re-run the MT** — so a chapter that surfaces a defect is worth more than a
chapter that ships.

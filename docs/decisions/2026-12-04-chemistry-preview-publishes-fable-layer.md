# Decision: chemistry's preview track publishes the Fable layer, and the preview's source follows the book's served layer

- **Date:** 2026-12-04
- **Status:** Accepted
- **Context owners:** [USER] (ruled 2026-12-04 in chat, after a read-only planning session for the next chemistry
  sync, choosing option (i) of the two Claude laid out)
- **Supersedes:** no decision record. It reverses **answer ①** of the active register's 2026-11-29 image-track
  entry ("the release ships the pure-MT preview; Fable's text on the reader is a separate, later decision") and
  **amendment 2** of `docs/superpowers/specs/2026-11-24-fable-layer-serving-design.md` ("Chemistry's `mt-preview`
  track stays on pure MT"). Neither is a decision record, so each gets a dated note pointing here.
- **Related:**
  - `docs/decisions/2026-11-24-editors-start-from-fable-text.md` (the trial result and the layer this publishes);
  - `docs/superpowers/specs/2026-11-24-fable-layer-serving-design.md` (§6.3's `servedLayer` setting; amendment 2);
  - `docs/plans/2026-10-10-chemistry-finish-preparation-plan.md` 4.5 and 4.6 (the whole-book rebuild and the sync);
  - `docs/plans/2026-10-23-skerfur-development-plan.md` §5.1 (publishing);
  - `docs/decisions/2026-11-08-chemistry-sync-path-answers.md` (the 1.8 legs, the whole-book release, the credit);
  - `docs/decisions/2026-10-28-ai-provider-output-terms.md` (the terms Fable's output is published under);
  - the active register's §C291 (the code change) and its 2026-12-04 entry for this ruling.

> **FROZEN EVIDENCE — banner-dated 2026-12-04.** This record is *evidence*, never status.
> It describes what was decided on that date and why. **If it disagrees with the active
> register in `docs/plans/`, the register wins** — this file is dated, the register is live.
> Do not sync it, do not update it, do not edit it. Supersede it instead.

## Question

Which text does chemistry's reader preview publish at the next sync: the pure MT (`02-mt-output`), as answered on
2026-11-29, or Fable 5.2's edit of it (`02-mt-fable`), the text chemistry's editors have been served since
2026-11-25? And if it is Fable's, is that set by one setting the server and the command-line tools both follow, or
by passing `--source-dir 02-mt-fable` to the command-line inject?

At stake: the text every chemistry reader sees from that sync on; whether the published text matches what the
project's credits and notices say about its method; and whether two routes that publish the same track can drift
apart without anyone noticing.

## Decision

1. **Chemistry's `mt-preview` track publishes the Fable layer.** Pure MT stays frozen and untouched underneath, as
   the 2026-11-24 decision requires.
2. **Option (i): the preview's source follows the book's served layer.** One setting decides both what editors are
   served and what the preview renders and publishes, today `servedLayerFor` in `server/lib/servedLayer.js`
   (chemistry `fable`, every other book `mt-output`). The server's publish routes and the command-line inject follow
   it. The code change is register §C291.

## Reasoning

### A second machine pass, not a change of kind

- [USER]'s reasoning: the MT is Miðeind's Erlendur, itself an AI-based translation engine, and a later review run
  by the then leading model, Fable 5.2, does not depart from that method.
- CLAUDE.md already records that Miðeind's commercial tools carry an LLM layer and that the model behind them
  changes. **Not checked:** which model Erlendur used for chemistry's MT.

### The labels stay truthful

- CLAUDE.md's credit rule is that credit follows the method: the machine is the translator, and people get
  *ritstjórn* or *yfirlestur*. Fable's text is machine output that no editor has reviewed. So the reader's
  machine-only credit (`MACHINE_TRANSLATION_CREDIT`, "Íslensk vélþýðing (Erlendur, Miðeind)", in vefur's
  `src/lib/data/bookCredits.ts`) and its preview note ("Kaflar merktir „forskoðun" hafa ekki enn farið í gegnum
  yfirlestur.") remain true.
- Claude had raised the labels as an objection in the same session and withdrew it on this argument.
- **Measured:** efni's renderer writes no MT banner. Neither `tools/cnxml-render.js`, `tools/lib/` nor chemistry's
  rendered ch03 pages contain the banner text that `docs/workflow/simplified-workflow.md` quotes. The notices a
  reader sees are vefur's.

### Readers get the version the project already judged best

The 2026-11-24 decision's ch10 trial ranked Fable first for 52 of 60 segments: mean rank 1.13 against MT's 2.18, and
92% acceptable as is against 22%. That is one chapter and one rater. It is the reason editors start from Fable's
text, and the same reason applies to what readers are shown while editing goes on.

### The layer fits the pipeline

Measured read-only at `f65728899`:
- all 170 units of `books/efnafraedi-2e/02-mt-fable/` carry exactly the same `<!-- SEG: -->` id sequence as their
  `02-mt-output` counterparts, and none is missing. Inject joins segments to structure by id, so its input structure
  is unchanged;
- one of the 8 September segments whose corrected text sits only in layer 1s, `m68852`'s table alt
  `fs-idp74884384`, is Icelandic in the Fable layer and English in `02-mt-output`. Fable read the corrected text
  (the 2026-11-24 decision, "The 8 segments"). **Not checked:** the other seven.

### Why one setting (option i) and not a command-line flag (option ii)

Read at `f65728899`, not run:
- `server/services/pipelineService.js` (`TRACK_SOURCE_DIR`) and `server/services/publicationService.js`
  (`TRACK_SOURCE_DIRS`) both map `mt-preview` to `02-mt-output`;
- an admin can still publish chemistry's preview from the server, because `server/lib/heldBookWrites.js` refuses
  only non-admins;
- `tools/cnxml-inject.js` accepts `--source-dir 02-mt-fable` only through a fallback: `trackFromSourceDir` returns
  `mt-preview` for any directory not named faithful or localized. No document lists that value.
- So a command-line-only route would leave two routes publishing different text to one track. A later
  server-side publish would quietly put pure MT back into whatever chapter it touched.
- `servedLayer.js` already describes itself as "the ONE setting that says which text layer a book is served from".
  Option (i) makes publication follow that setting.

### A constraint the build has to meet

`tools/` is MIT and `server/` is AGPL. The comment above `SOURCE_DIR_FOR_TRACK` in `cnxml-inject.js` notes that
tools must not import server, and root `LICENSE` keeps the list of edges that cross the boundary. So the command-line
inject cannot simply import `server/lib/servedLayer.js`. §C291's design chooses between two ways:
- move the mapping into a `tools/lib/*.cjs` module, which both trees may load, as that folder exists to do;
- or restate the mapping in tools, with a test that pins the two copies equal.

## Consequences

- **Readers:** from the sync that carries it, chemistry's preview shows Fable's text. `02-mt-output` is not
  written: the three research layers and the study-freeze markers are unchanged.
- **Code (register §C291):**
  - the server's two maps and the command-line inject's default follow the one setting;
  - every other place that treats `02-mt-output` as the preview's source is re-derived, never taken from a list;
  - `docs/workflow/simplified-workflow.md` is corrected, both its MT-preview commands and its banner section, which
    no efni code produces.
- **Order:** the 10-10 plan's 4.5 whole-book rebuild reads the Fable layer, so it comes after §C291. A chemistry
  preview inject or publish run before then reads pure MT. The register owns the order and status.
- **The 8 September segments:** if all eight are Icelandic in the Fable layer, the 2026-11-29 answer ⑤'s English
  fallback no longer applies. The rebuild's checks decide that.
- **Not decided here:**
  - whether the 1.8 criterion's reading leg (ruled on 2026-11-08 for the September MT) and its term-consistency
    leg need judging again on Fable's text;
  - whether the reader credit names the AI pass. The editor already uses approved wording for this layer:
    "Upphafstexti = vélþýðing yfirfarin af gervigreind". The wording is [USER]'s and the edit is vefur's;
  - whether the reader's existing preview notice meets the notice duty in clause D.3 of Anthropic's Commercial
    Terms, which `docs/decisions/2026-10-28-ai-provider-output-terms.md` quotes now that readers receive the
    output. It is checked with that vefur edit.
- **Research record:** the method write-up states that chemistry's published preview is the Fable layer from that
  sync on. Each unit's `-fable.json` provenance carries the prompt, model and run that produced it.
- **The study:** unaffected. Editors are served the same layer either way.
- **Other books:** unaffected. The setting maps only chemistry to `fable`.
- **Reversal:** before the sync, change the setting back. After it, re-render from `02-mt-output` and sync again,
  and readers' text changes twice.

## Alternatives considered

1. **Keep answer ①: the pure-MT preview until reviewed chapters exist.** Rejected by [USER]: it withholds from
   readers the version the trial ranked best, and moving from Erlendur's output to Erlendur's output with a Fable
   pass is a second machine pass, not a change of kind.
2. **Option (ii): the command line only, through `--source-dir 02-mt-fable`.** Rejected: it relies on an
   undocumented fallback, and it leaves the server's publish routes on pure MT, so a later server-side publish
   would quietly undo it.

# §C292: re-request five Fable segments with the ruled title wording (design)

- **Date:** 2026-12-05
- **Register item:** §C292 (`docs/plans/2026-07-21-post-item17-followup-campaign.md`)
- **How it was approved:** [USER] chose approach A on 2026-12-05 ("re-request the five segments, outline lines
  included"), ruled that *atom → atóm* stands, and asked for this short design before a test-first build. The
  decisions in §5 not quoted from [USER] are Claude's picks, marked *(pick)*. On the same day [USER] ruled §5.1's term rule
  (option (i), below), after the build found §C294.
- **Amended 2026-12-05:** [USER] ruled that chemistry's wording rulings, these titles included, are provisional
  pending review and must stay reversible (`docs/decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md`).
  §5.5's replace step, as first built, allowed one change only; it is amended below.

## 1. Intent

Chemistry's served text is the Fable layer (`02-mt-fable`). Three of its titles depart from [USER]'s 2026-09-27 title
rulings (`docs/decisions/2026-09-27-chemistry-terms-and-titles-ruling-sheet.md`, lines 89, 95 and 96). Readers would see
them in the preview. The fix must keep the layer what the study compares: Fable's own output, given the rulings as
inputs. So Fable is asked again, for those segments only, with the ruled wording among its inputs.

## 2. What was measured (2026-12-05, all free)

| Segment | English | Fable now | Ruled (= the text Fable was given) |
|---|---|---|---|
| `chapter:title:ch11` | Solutions and Colloids | Lausnir og kvoður | Lausnir og svif |
| `m68773:title:auto-1` (10.6) | Lattice Structures in Crystalline Solids | Grindarbyggingar í kristalkenndum fastefnum | Grindargerðir í kristalkenndum fastefnum |
| `m68760:abstract-item:abstract-item-6` (ch10 outline) | same as 10.6 | Kristalgrindur í kristalkenndum fastefnum | same as 10.6; Fable was given *Kristalgrindur í kristölluðum föstum efnum* |
| `m68840:title:auto-1` (18.12) | Occurrence, Preparation, and Properties of the Noble Gases | … eðallofttegunda | Tilvist, framleiðsla og eiginleikar eðalgastegunda |
| `m68828:abstract-item:abstract-item-12` (ch18 outline) | same as 18.12 | … eðallofttegunda | same as 18.12 |

- **One cause.** No request carried the ruled wording. The ruling set has no title rows and no `noble gas` row. The
  recorded ch11 chapter-title request (`runs/20261124T150045Z-8c3d8453/requests.jsonl`) was sent with `terms: []`, so
  *colloid → svif* never reached it either.
- **No single-segment Fable path exists.** `fable-layer.js`'s `rerequested` lists MT re-requests (`02-mt-selected`),
  not Fable ones. The runner selects whole units (`--module`), and `promote-fable-layer.js` never overwrites a file.
- **All five units are study-freeze units.** Any changed `02-mt-fable` byte fails the freeze guard until a §6.6 re-cut
  (`docs/superpowers/specs/2026-11-19-g17-freeze-and-mt-lock-design.md`). The freeze manifest also hashes the chooser
  table `experiments/fable-editor-trial/layer-sources.json`.
- **Cost, estimated with the harness's own price table** (Fable 5.2, USD 8 / 40 per million tokens, interactive). Each
  request carries its unit's whole English as context, as the first run did:

  | Request | Input tokens (est.) | USD, one try |
  |---|---|---|
  | `chapter:title:ch11` | ~1,170 | ~0.05 |
  | `m68773:title:auto-1` | ~22,130 | ~0.22 |
  | `m68760:…abstract-item-6` | ~1,990 | ~0.06 |
  | `m68840:title:auto-1` | ~4,120 | ~0.07 |
  | `m68828:…abstract-item-12` | ~1,950 | ~0.06 |

  About USD 0.45 for one try of each, assuming up to 1,000 output tokens per answer (a measured one-segment answer
  used 782). At most about USD 1.35 with three tries each. The harness reserves each request's worst case first
  (about USD 2.6 at `max_tokens` 64,000, about USD 13 for all five) against the trial's USD 40 cap, then releases
  what is not spent.

## 3. Approaches

1. **A. Re-request the five segments (chosen by [USER]).** Only those segments change, the layer stays Fable's
   output, and it costs well under a dollar. It needs new code in the runner and in promote.
2. **B. Re-send the five whole units through `--module`.** About USD 5.81 interactive. Fable re-edits 317
   segments nobody asked to change, and compliance is still not guaranteed. Rejected.
3. **C. Refuse Fable's edit and keep its input, with no API call.** Free, but it fixes only four of five segments
   (the 10.6 outline line would get pure MT's *kristölluðum föstum efnum*, against the crystalline-solid ruling). It
   also puts a human ruling inside the AI layer. Rejected.

## 4. Goals and non-goals

- **Goal:** the five segments read the ruled wording in `02-mt-fable`, each as Fable's answer to a recorded request.
  Every other segment of every unit stays byte-identical.
- **Non-goals:**
  - `noble gas → eðalgas` and `coolant → kæliefni` in body text; both are missing from the ruling set (§C292);
  - *atom → atóm*, which [USER] ruled stands;
  - any render, sync or publish.
- **Anti-goal:** a mechanism that can change a unit's text beyond the declared segments, or land an answer that
  departs from the ruling.

## 5. Design

1. **The rulings reach Fable as title rows.** A new hand-written input,
   `experiments/terminology-consistency/results/2026-12-05/amendments-2026-12-05.json`, carries three `add` ops, one
   per title. Each op's `en` is the English title, its `is` is the ruled title, and the file's `record` is the
   2026-09-27 ruling sheet. `tools/ai-review/compile-ruling-set.js`, given every amendments file oldest first,
   compiles `ruling-set-2026-12-05.json` beside it. The outline lines share their title's English, so one row
   covers both. The fable trial's `RULING_SET_PATH` moves to the new set *(pick: one setting, not a flag)*.
   `noble gas` and `coolant` are not added *(pick: a separate question)*.
   - **A segment request carries every matching ruling, satisfied ones included** ([USER] 2026-12-05, option (i)):
     every eligible ruling (`isEligible`) that matches the English of a named occurrence (`matchesOccurrence`), in the
     trial's term shape. A whole-unit request keeps the work list's rule, which offers a ruling only where the input
     breaks it (§C294). Without this the title rows reach only the ch10 outline line's request, because the other four
     inputs already hold the ruled wording. The run's trial record names the rule it used.
2. **The runner sends named segments.**
   - `run-trial.mjs --segment <segmentId>` can be repeated. It refuses beside `--module`, and it refuses an id that
     no unit of the chapter holds.
   - It sends one request per unit that holds a named segment. Each request carries every occurrence of those
     segments and nothing else, with the unit's `englishContext` built as for a whole-unit request and `terms` per §5.1.
   - Request keys are `<ch>/<stem>/s001`, distinct from a whole-unit run's `/001`. Each tags line names its request,
     so a shared key would credit the wrong run.
   - The free dry run prints the plan, as it does now.
3. **The chooser table can name segments.** `layer-sources.json` gains an optional `segments` map, keyed
   `<ch>/<stem>`. Each value holds `{ run, segments: [segmentId…], expect: { segmentId: text }, reason }`, and
   `expect` is required for every named segment. The format stays `fable-layer-sources/1`. **This PR does not
   change the committed file**: the freeze manifest hashes it, so its entries land with the re-cut.
   - ✏️ **Amended 2026-12-05, after [USER] ruled the titles provisional
     (`docs/decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md`)** *(picks)*:
     - an entry may carry `history: [{ run, segments, reason }…]`, the earlier re-requests of the unit. Promote
       lists each in the unit's `runs` as `used: false`, with its reason, so a reversal keeps the record of what it
       reverses;
     - `run: null` declares a revert. The named occurrences go back to the whole-unit run's text, `expect` still
       gates them, and the entry must list in `history` the re-request it reverts.
4. **Promote composes a unit from two runs.**
   - The base build is unchanged, including its check against the base run's `fe-layer` file.
   - For a unit with a `segments` entry, each named occurrence takes the segment run's answer: Fable's text if it
     edited, the input text if it did not. Every other occurrence keeps the base run's text.
   - The unit's `runs` lists the base run (`used: true`), then the segment run, with its `reason`, `requestKeys`,
     `rulingSet` and `harnessCommit`.
   - It refuses:
     - when the segment run's `model`, `effort`, `prompt` or `anthropicVersion` differ from the base run's;
     - when a named occurrence's request has no usable answer, or its edit was refused for its markers (Fable leaves
       out a segment it does not change, so a key missing from a usable answer means "unchanged");
     - when a unit has both a module override and a `segments` entry;
     - **unless the composed text at every named occurrence equals `expect` as a whole value.** So a departing
       answer can never land. It stays on record, and a new run is the retry *(pick: at most three tries per
       segment, then stop and report)*.
5. **Promote may replace exactly these files, and only under one proof.** For a unit with a `segments` entry,
   promote replaces the unit's three files when the existing bytes equal the base-only build (provenance compared
   modulo `writtenBy`). That proves the only change is the declared one. The write goes to a temp file and is then
   renamed. Every other unit keeps "the layer is never overwritten".
   - ✏️ **Amended 2026-12-05:** as first built, this allowed **one change only**. Once a re-request had landed,
     a later one (a reversed title) and a return to the chapter run were both refused, which the ruling above
     forbids. The proof is now *(pick)*:
     - **the existing files are exactly what promote builds from the runs their own provenance names**
       (provenance modulo `writtenBy`), so a hand edit is still refused;
     - **the whole-unit run is the same**, so only re-requested occurrences can change;
     - **no re-request the existing provenance records is missing from the new `runs`**, so history is never
       dropped.
   - Only a unit whose old or new state holds a re-request is in play. Deleting the entry of a composed unit is
     refused: a revert is declared (`run: null`), with its reason.
   - The base-only case above is the first instance of this proof.
6. **The MT-lock model learns the replace step.** `server/verification/mt-lock/MtLock.tla`'s `PfWrite` assumes
   promote never overwrites. A replace step joins it, guarded by the human precondition (re-cut authorised, unit not
   opened), with a mutant, following the `verify-mt-lock` skill.
   - ✏️ **Amended 2026-12-05, as built** *(pick)*: the human precondition is not modelled as a guard, because promote
     does not read it. A guard the code lacks would make the model credit the code with a check it does not make.
     The model takes only what promote reads (constants `PfSegmentsEntry` and `PfExisting`), with a mutant for the
     replace proof. Run with a marker writer, it shows the replace changing a locked unit's served MT (freeze marker:
     a re-cut; editing marker: editors' baseline moved; also across two trees). That is reported to [USER], not
     pinned. Details in the skill, § *Reported to [USER], not pinned*.
   - ✏️ **Amended again 2026-12-05, after [USER]'s ruling on those paths:** "make promote-fable-layer.js refuse the
     §C292 replace when the unit's MT lock (an editing marker) is present … The freeze-marker case stays a re-cut I
     authorise." Built test-first (`fda9d0cc9`): promote's check phase reads the unit's lock once, before any write,
     and refuses the replace while `freezeLockState` is `'foreign'` (an editing marker, or an unreadable one); a
     freeze marker does not refuse it. The model splits the writer into `PfCheck` and `PfWrite`; the fix, its mutant,
     the freeze re-cut (pinned by design) and two residuals (a marker written between the check and the write; one on
     another tree) are pinned (`5fc946632`). The skill's section is now § *The §C292 replace and the MT lock*. The
     lock is what promote reads: a unit opened and never edited holds no editing marker, so its replace goes ahead.
     ✏️ *Measured the same day:* a frozen unit keeps its freeze marker when an editor first saves it (`writeMtLock`
     leaves any marker alone), so the refusal cannot see that edit either. The 2026-11-25 freeze manifest records a
     freeze marker for all 170 chemistry units, so for chemistry the refusal does not fire, and the re-cut
     authorisation is the only check. Pinned by design; the question, and [USER]'s ruling on it, are in register §C292.

## 6. Tests (each seen red first)

- The new set recompiles byte-identically. Its rulings equal 2026-11-02's plus exactly the three title rows, with
  sources. Each row is offered (`unitTerms`) to its units: `chapter-metadata` of ch11, m68773 and m68760, m68840 and
  m68828.
- `buildRequests` with `segments`:
  - only the named occurrences are sent, with `s`-prefixed keys;
  - `englishContext` equals the whole-unit request's, and `terms` holds every matching ruling, satisfied ones
    included, so each of the five requests carries its title row;
  - an unknown id refuses, and so does `--segment` beside `--module`.
- Promote, on fixture runs in a temporary book:
  - a composed unit differs from the base-only build at the named occurrence only;
  - `runs` attributes each tags line to the right run;
  - an answer that departs from `expect` refuses;
  - a mismatched model, effort or prompt refuses;
  - a replace refuses when the existing file is not the base-only build, and succeeds when it is;
  - a unit with no `segments` entry still refuses to be overwritten.
- `layer-sources.json`'s bytes are unchanged on the branch (the freeze guard stays green).

## 7. After merge (each step [USER]'s)

1. The paid run, interactive: `run-trial.mjs --chapter <ch> --segment … --yes --records <dir outside the repo>`
   for ch10, ch11 and ch18.
2. `promote.mjs` and `compare.mjs report` for each run.
3. A count from [USER] of openings on the five units (Claude does not read research data).
4. The `segments` entries, the re-cut (`study-freeze.js manifest --supersedes freeze-efnafraedi-2e-2026-11-25`),
   `promote-fable-layer.js`, and a deploy.

## 8. Left to the builder

Names of helpers, the exact refusal messages, and whether `compare.mjs report` writes `fe-layer` files only for units
a segment run touched.

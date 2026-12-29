# Official element names in Fable's text: the re-request, prepared 2026-12-29

[USER] chose this on 2026-12-29: ask Claude Fable 5.2 again for the segments of its own text that still have an element
name off the official list, and change the names only. **Nothing here has been sent.** `plan.mjs` has no code path that
sends, and `rehearsal.mjs` gives the real runner a stub in place of the API. What happens next is owned by the active register (§C245).

**Why.** Fable's chapter runs of 2026-11-24 used a ruling set frozen on 2026-11-02. The element names were ruled on
2026-11-20 ([record](../../../docs/decisions/2026-11-20-official-element-names-visindavefur.md)), so no request had
them. Fable's text is what editors start from and what the website shows.

| File | What it is |
| --- | --- |
| `names.mjs` | Finds a name off the official list (only where the English names the element), gives the text by the rule, and sorts an answer: `equals-target`, `names-only` (another inflection of the same name), `other-change`, `name-left`, `refused-markers`, `not-answered` |
| `segments.json` | The list: 248 segments in 49 units, 532 names, each with what it becomes; 8 of the segments go into a request only when `--include` names their reason (below). It pins the sha256 of every file it was made from |
| `prompt-names-v1.md` | The names-only instructions |
| `plan.mjs` | Builds the requests on Fable's text and prints the cost. It has no code path that sends |
| `dry-run-2026-12-29.txt` | That output: as planned, with the segments that waited, with each module's English, and as [USER] ruled it |
| `rehearsal.mjs`, `rehearsal-2026-12-29.txt` | Perfect answers from a stub, through the real runner and the real promote, in a temporary book |

## The list

| Kind | Names | Rests on |
| --- | --- | --- |
| Element names | 485 | the list ruled on 2026-11-20 |
| *volfram* to *wolfram* | 19 | the same ruling: the list has `wolfram / tungsten`, and the record takes it "in full" |
| Lanthanide words | 28 | [USER]'s ruling of the same day that *lanþan* carries into its derived words |

- 220 segments are also in the count of 2026-12-29 that this work started from (232 segments, by November's classifier).
  Compared name by name, the list has every element that count has in them.
- 28 are new. November's classifier did not look for *volfram*, the lanthanide words or names that differ by one accent
  (*pólóníum*, *sirkóníum*).
- 12 of the 232 are left out, because they have no name to change: a web address or a figure's id
  (`16cesium`, `BariumXray`), the Latin *natrium* and *kalium* quoted as Latin, and two ordinary words that looked
  like names (*alúmínatið*, *kalksteins*).
- Also left alone: the mineral *sirkon* (zircon) in two segments, *serín* the amino acid, and *aktiníð-* (14 uses),
  which has a house ruling of its own (`actinide-series`: *aktiníðaröð*).
- `names.mjs` does not look for the 42 elements whose official names are ordinary words (*vetni*, *járn*, *títan*,
  *úran* …). A separate scan of Fable's text on 2026-12-29 found no unofficial form of them.

## What waited for [USER], ruled 2026-12-29

Eight segments are on the list and stay out of the requests until `--include <reason>` names their reason:

- `lithium-ion-battery`, six segments of 17.5: the house ruling of 2026-10-11 says *Litíumjónarafhlaða*, against the
  list's *liþíum*. **Ruled: it becomes *Liþíumjónarafhlaða*,** so the paid run is made with
  `--include lithium-ion-battery`: 246 segments, 524 names. The ruling set needs an amendment.
- `oid-alternatives`, two segments of 19.1 (*lantanóíðaröð*): [USER] ruled on 2026-11-20 that these alternatives are
  dropped. Dropping them takes term markers out, which the marker check refuses, and a names-only request can only keep
  them with a new spelling. **Ruled: both segments go to the editors,** and stay out of the run.

One more house ruling has an unofficial name: `lanthanide-series`, *lantaníðaröð*. The later ruling of 2026-11-20 covers
it, so `plan.mjs` sends *lanþaníðaröð*, and the ruling set needs an amendment for this too.

## Cost

From the real token use of 221 recorded Fable answers, thinking included: **about USD 16 interactive, about USD 8 as a
batch**, with or without the segments that wait; with each module's English as context, USD 22 and USD 11. Each segment
has its own English, and a name needs no more than that, so the plan is without it. It is an estimate: those answers
edited whole texts, and this task is narrower. The trial's ledger stands at USD 136.96 and `CAP_USD` at USD 100, so a
run needs the cap raised for its own branch, to about USD 160. [USER] ruled on 2026-12-29 that the run is paid for with
that cap, after the B1 freeze PR.

## The rehearsal

All 248 segments, the ones that wait included, because the question is whether they could land.

- With the trial's own prompt, all 49 units land. In 46 nothing else changes.
- ⚠️ **In three units promote would undo a ruled text, and would not refuse:** `m68741` (*grindarorka* in the key
  terms), `m68773` and `m68840` (their titles). A unit can have one used re-request, so the new one pushes the
  earlier one into its history and that segment goes back to the chapter run's text.
- **Asking the earlier segment again in the same run fixes that:** answered with its text of today, all three units land
  with nothing else changed. So a paid run must ask those three segments again too. `plan.mjs` does not do that yet.
- With the names prompt, no unit lands: promote refuses a re-request made with another prompt than the chapter run.

## Two ways to run it

| | The names prompt (chosen) | The trial's own prompt |
| --- | --- | --- |
| What Fable is asked | change the names, nothing else | improve the whole text, with the names among the house terms |
| Promote (`tools/`) | must accept this prompt | as it is |
| Ruling set (`tools/` names the one in force) | amendments for *lanþaníðaröð* and *Liþíumjónarafhlaða* | that, and the element names as rulings |
| Runner (`run-trial.mjs`) | must send this request, on Fable's text, and record what it sent | must send Fable's text, and record what it sent |

`run-trial.mjs` sends the machine translation today. Whether the trial's report and promote accept a run made on Fable's
text is not tested. Either way the cap in `tools/ai-review/config.js` is raised on the run's branch, so either way it
comes after the B1 freeze PR.

## Controls

On the 248 real segments (2026-12-29): the text by the rule sorts as `equals-target` 248 of 248; the text unchanged,
`name-left` 248 of 248; the text by the rule with one comma more, `other-change` 248 of 248; with a marker dropped,
`refused-markers` for all 103 that have one.

**Known blind spot:** a name is looked for only where the segment's English names the element. A scan without that
condition found two more words in the whole book, and neither is a name (*serín* the amino acid, *sirkonarnir* the
mineral).

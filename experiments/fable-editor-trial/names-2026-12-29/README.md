# Official element names in Fable's text: the re-request, prepared 2026-12-29

[USER] chose this on 2026-12-29: ask Claude Fable 5.2 again for the segments of its own text that still have an element
name off the official list, and change the names only. **Nothing here has been sent, and nothing in this folder can
send.** What happens next is owned by the active register (§C245).

**Why.** Fable's chapter runs of 2026-11-24 used a ruling set frozen on 2026-11-02. The element names were ruled on
2026-11-20 ([record](../../../docs/decisions/2026-11-20-official-element-names-visindavefur.md)), so no request had
them. Fable's text is what editors start from and what the website shows.

| File | What it is |
| --- | --- |
| `names.mjs` | Finds a name off the official list (only where the English names the element), gives the text by the rule, and sorts an answer: `equals-target`, `names-only` (another inflection of the same name), `other-change`, `name-left`, `refused-markers`, `not-answered` |
| `segments.json` | The list: 248 segments in 49 units, 532 names, each with what it becomes. It pins the sha256 of every file it was made from |
| `prompt-names-v1.md` | The names-only instructions |
| `plan.mjs` | Builds the requests on Fable's text and prints the cost. It has no code path that sends |
| `dry-run-2026-12-29.txt` | That output, without and with each module's English |
| `rehearsal.mjs`, `rehearsal-2026-12-29.txt` | Perfect answers from a stub, through the real runner and the real promote, in a temporary book |

## The list

- 220 segments are also in the count of 2026-12-29 that this work started from (232 segments, by November's classifier).
- 28 are new. November's classifier did not look for *volfram* (the list has *wolfram*), the lanthanide words
  ([USER]'s ruling of 2026-11-20) or names that differ by one accent (*pólóníum*, *sirkóníum*).
- 12 of the 232 are left out, because they have no name to change: a web address or a figure's id
  (`16cesium`, `BariumXray`), the Latin *natrium* and *kalium* quoted as Latin, and two ordinary words that looked
  like names (*alúmínatið*, *kalksteins*).
- Also left alone: the mineral *sirkon* (zircon) in two segments, *serín* the amino acid, and *aktiníð-* (14 uses),
  which is the house word in the glossary.
- The two *-óíð* alternatives in 19.1 (`lantanóíðaröð`, `aktinóíðaröð`) were to be dropped by a ruling of 2026-11-20.
  Dropping them takes two term markers out, which the marker check refuses, so this request keeps them (the first with
  the official stem). They are left for the editors.

## What a house ruling must settle first

`plan.mjs` finds two older rulings that carry an unofficial name, and sends them with the official one:

- `lithium-ion-battery`: *Litíumjónarafhlaða* (2026-10-11). Six segments of 17.5 wait for [USER]'s word on this.
- `lanthanide-series`: *lantaníðaröð*. The later ruling of 2026-11-20 covers it (*lanþan-* carries into its derived
  words), so it needs an amendment, not a new ruling.

## Cost

From the real token use of 221 recorded Fable answers, thinking included: **about USD 16 interactive, about USD 8 as a
batch**; with each module's English as context, USD 22 and USD 11. Each segment has its own English, and a name needs
no more than that, so the plan is without it. It is an estimate: those answers edited whole texts, and this task is
narrower. The trial's ledger stands at USD 136.96 and `CAP_USD` at USD 100, so a run needs the cap raised for its own
branch, to about USD 160.

## The rehearsal

- With the trial's own prompt, all 49 units land. In 46 nothing else changes.
- ⚠️ **In three units promote would undo a ruled text, and would not refuse:** `m68741` (*grindarorka* in the key
  terms), `m68773` and `m68840` (their titles). A unit can have one used re-request, so the new one pushes the
  earlier one into its history and that segment goes back to the chapter run's text.
- With the names prompt, no unit lands: promote refuses a re-request made with another prompt than the chapter run.

So promote needs two changes before a paid run: accept this prompt, and keep more than one re-request in a unit. The
runner needs one: send Fable's text, and record the bytes it sent. `run-trial.mjs` sends the machine translation.

## Controls

On the 248 real segments (2026-12-29): the text by the rule sorts as `equals-target` 248 of 248; the text unchanged,
`name-left` 248 of 248; the text by the rule with one comma more, `other-change` 248 of 248; with a marker dropped,
`refused-markers` for all 103 that have one.

**Known blind spot:** a name is looked for only where the segment's English names the element. A scan without that
condition found two more words in the whole book, and neither is a name (*serín* the amino acid, *sirkonarnir* the
mineral).

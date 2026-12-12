# 2026-12-12: [USER]'s display-case rulings, and the checks behind the fixes

On 2026-12-12 [USER] ruled on 103 cases on a private page, "Display cases to rule on": chemistry pictures and pages
whose release version showed a fault that the live page does not have. The rule behind it is [USER]'s of 10
December: "a case the live page lacks is fixed or accepted in writing before the sync, and one live already shows
holds nothing back". 99 cases were ruled fix, 4 accept.

The fixes are on the branch `fix/chem-display-rulings-2026-12-12`, cut from `c89d2f6ee`. This folder holds the
rulings and the checks. Status and what is still open: the campaign register's 2026-12-12 ⏭ entry for the display
cases. The drawing tool's side: figure register ㉓ (`experiments/figure-text-translation/REGISTER.md`).

| Section | What it holds |
|---|---|
| §1 `rulings.json`, `words/` | each case as the page showed it, with the ruling, and every label value changed |
| §2 `identity/` | the changed drawing code draws the committed pictures unchanged |
| §3 `render-check/` | the pages changed as predicted |
| §4 `eye-check/` | all 153 redrawn pictures compared with live and with OpenStax, every reported fault re-checked |
| §5 `website-checks/` | five runs of the website's checks, their one failure, its cause, and the fixed pages |
| §6 `prod-check/` | two count-only checks [USER] can run on production before the merge |

Nothing was bought: 0 ISK. Claude Code agents did the two passes of §4; no other check called a model.

**Redactions.** In the copied scripts, `<repo>`, `<vefur>` and `<path>` stand for local checkouts and files. Of the
agents' work in §4 only the structured fields are kept, not their text. `rulings.json` leaves out the page's
address, its versions and the time stamps of the single answers.

## 1. `rulings.json` and `words/`: what was ruled

- **`rulings.json`** holds the 103 cases: the page's title, place, reason, proposed fix and proposed words, the
  ruling, and whether it was given on the case or on its group ("accept the recommendations in this group"). [USER]
  accepted the recommendation in every case and saved no note and no other wording.
- **`words/values.tsv`** lists the 334 label values changed, in 149 figures, with the value before and after (`\n` is
  a line break). 301 are the page's words, 7 are its words with a line break added, 18 change only a line break and 4
  restore a line layout. An eighth line break, the fuel cell's, was added after §4. The values are the API's or
  earlier rulings' before, and [USER]'s rulings after; `books/efnafraedi-2e/figure-label-status.json` records them as
  provisional.
  - **4 were not on the page.** They carry a case's reason, or a sister row's word, over to another label of the same
    picture: "Geisli:", "Radíumuppspretta α-einda" and "Flestar α-eindir fara beint í gegnum þynnuna" in
    `02_02_Rutherford`, and "Annað óblandað p-svigrúm" in `08_03_spC`. The PR names them for [USER].
- The page's rows name some words once for several pictures. Where a picture's own label differs from the row in
  grammar or layout, the value follows the picture.

## 2. `identity/`: the changed code draws the old pictures unchanged

`harness.py` prepares and composes a figure outside the repo. Run on all 447 figures that have a label file, with
the label values of `c89d2f6ee`, the changed code (its new tables empty) gives the committed picture byte for byte
for 446 (`identity.txt`). The 447th, `CNX_Chem_03_01_brain-ec0b`, differs because the bench leaves out the
soft-mask repair that `figure-run.js` makes after composing. The old code gives the same bytes as the new one there.

So the 153 changed pictures changed because their words or their table entries did. The changed pictures under
`media/` are exactly the 153 named figures and the two retired copies (`image-mapping.json` loses the two retired rows).

After the review of the branch two refusals were added to the drawing code and one to the placement table. The 33
figures with a placement, a drawing edit or one of the two new pins were then redrawn with `figure-run.js`: every copy and
every label file came out byte for byte as committed.

## 3. `render-check/`: the pages changed as predicted

`predict.py` reads only the pages of `c89d2f6ee` and the pictures on the branch, and works out which image tags
should change, and to what size. `compare.py` then compares the rendered pages with it, by value. The final run
(`prediction.json`, `compare.txt`):

- 50 pages and 153 published pictures change; nothing is added or removed.
- 177 declared heights change, all as predicted: 175 by 1 or 2 px, because a height is now worked out from the
  drawing's unrounded size; 2 because the figure (MassSpec, Hlevels) is now made from another drawing.
- 2 figures show OpenStax's own picture. One of them, Figure 6.21, loses its review mark with it.
- 3 double glosses are gone, 2 in section 14.1 and 1 in section 19.2.
- All 701 published translated pictures that have a `media/` source equal it, and no page holds a raw `[[`.

**What the first comparison found.** It was run twice. The first time, three tags did not match. For MassSpec and
Hlevels the predictor was wrong: it assumed the old declared width stays, but the renderer takes a new drawing's
own size. For section 20.4's amide1 the code was wrong: the height is exactly 212.5 px, and dividing before
multiplying made it 212 instead of 213. That was fixed test-first. The predictor was corrected after that first
comparison, so the final match is not blind on those three tags.

After the review of the branch, two small changes to the page code (a gloss for a term that holds a comma or a
parenthesis, and exact halves in point sizes) were checked the same way: the whole book was injected and rendered again,
and no file changed.

**Blind spot.** It answers *did only the predicted things change*, not *is this right*. A picture inside a figure still
rounds its two sides separately: 12 of the 701 are declared more than half a pixel off, as before.

## 4. `eye-check/`: the pictures, looked at

Five agents looked at the 153 redrawn pictures on sheets with the live copy, the new copy and OpenStax's picture side by
side, checked each against its ruling, and reported every fault they saw. Four other agents re-checked every report
on the enlarged pictures.

- **`cases.tsv`**: 157 checks of a ruling on a picture. 155 are met. The other two, `tables` on
  `CNX_Chem_01_03_PeriodicPU` and `CNX_Chem_19_01_PeriodicEConfig`, are marked "partly" because the ruled *tennessín* is
  not on those pictures: their drawings have the old temporary names for elements 113, 115, 117 and 118. Live's have
  them too.
- **`faults.tsv`**: 115 reports, 24 of them not confirmed. Of the 91 confirmed:
  - 26 are on the live copy as well, so by [USER]'s rule they hold nothing back;
  - 8 came from this branch's own words or placements, and are fixed on the branch (the fuel cell's label, "Fast
    efni" in three tables, Exposure1's line spacing, the edge of "Sýnilegt ljós", and the electron source label). The
    same legend fix was made in the fourth table;
  - 57 are open. None was a case on the ruling page, so [USER] has not ruled on them.
    - 50 were in the release before this branch. The re-check rates 5 of them as something a reader would notice:
      `04_03_moleratio2_img`, `10_07_XRyDiff2`, `11_04_LabDistill`, `18_02_DownsCell` and `21_01_BindEnergy`.
    - 7 come from this branch's own words or placements, in 6 figures: a label is set smaller than its neighbours
      (`01_04_Volume`, `01_05_SigDigits5_img`, `12_07_CatReCoDig`, `17_05_FuelCell`), stands off centre (`01_04_Volume`),
      touches a fibre's end (`03_01_exocytosis-88f6`) or takes a third line (`21_06_Exposure2`). 3 are minor and 4
      trivial.
    - Over all 57: 5 a reader would notice, 30 minor, 22 trivial.

The outcome column is Claude's; "live has it" and the severity are the re-checkers'. For "there before", Claude compared
the picture of `c89d2f6ee` with the new one where the fault touches a label this branch changed, and for the five; the
other open faults touch no label it changed. After the fixes, Claude looked
at the eight pictures redrawn again; the agents did not.

**Blind spot.** These are the figures this branch redraws. The other translated pictures were not looked at here.

## 5. `website-checks/`: five runs, one failure, its cause

On 2026-12-12 [USER] asked for the website's checks on vefur's `main` and on its four open release PRs, against
efni's `main` of that day. Each run copies efni's content in and runs the browser tests on it.

- **`five-runs.tsv`**: all five failed, on the same single test, in all three tries: "the page count does not
  change while a page is read". The security and the lint-and-test jobs passed in all five. `ci-extract.txt` holds
  the lines of the browser-test logs that show the failure and the totals; the other two jobs' results were read from
  the runs' pages.
- **What the test saw:** in section 20.1, page 8 of 13 became page 8 of 14 while it was read.
- **The cause** is content, not the reader. `CNX_Chem_20_01_LineStruct8_img` was declared 195 × 76 px, and its drawing
  is 195 × 76.67, so the page got longer when the picture loaded. Section 20.1 stands exactly at the edge where
  that costs a page. Tested by intervention in a private preview: with that one height set to 77, or to the exact
  76.67, the count stays; with the tag rewritten unchanged, it still moves.
- **`walkall.mjs`** reads every section that has pictures, page by page, as the test does. On the old pages, with vefur
  `main`'s reader, 20.1 is the only one of 132 sections whose count moves (`walk-old-pages.json`). On the
  fixed pages, with the release's reader, none does (`walk-new-pages.json`, 2,614 pages read).
- **`pagecount.mjs`** reads one section with longer waits. With the release's reader it shows 20.1's count moving on
  the old pages and not on the fixed ones.

A first walk of the fixed pages was thrown away: the preview server had stopped after 14 sections. The walk reports
sections it could not open, and the kept files hold none.

The pictures redrawn after §4 came after the walk. No page's HTML changed with them, and their sizes did not.

**Blind spot.** The walks ran at 1280 × 720 in Chromium, in a private preview. The website's own checks have not yet
run on these pages: they read efni's `main`.

## 6. `prod-check/`: before the merge

`figures-155.cmd` counts the rows production's figure review tables hold for the 155 figures this branch redraws or
retires. Run it from the repo's root on production. It prints counts, the database's file name and nothing else: no
row, text or name of a person. A `these_155` above 0 means that somebody has reviewed or edited one of these figures
in the editor, and that should be looked at before the merge.

A 0 counts only if `db_file` is production's `sessions.db` and `registered_books` is above 0.

It matches a figure by the start of its name, so it can count one too many but not miss one. Tested on a
throwaway copy of the database planted for the 2026-12-11 check: 0 and 0 before, and after planting two reviews
and two block edits, one of them for a figure not on the list, 2 and 1.

`figure-text-git.cmd` is the second check: it counts the uncommitted files and the unpushed commits under
`books/efnafraedi-2e/figure-text/` there. Both must be 0. It writes nothing and fetches nothing.

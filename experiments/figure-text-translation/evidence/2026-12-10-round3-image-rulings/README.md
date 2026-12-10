# 2026-12-10, round 3: the evidence behind the B1c, B8 and B11 rulings

[USER] ruled four more items of the chemistry release's decision list on 2026-12-10:

- B1c: extend;
- B8: retire, with a recompose logged as future work;
- B11a: the vefur cap;
- B11b: retire CHCl3 and hydronium.

The campaign register's entry of that day records the rulings. This folder holds the measurements that informed
them, and the ones taken while acting on them (§1, §4), on the branch `feat/chem-release-rulings-2026-12-10`. The
earlier rounds' evidence is in `../2026-12-10-release-actions/` and its siblings.

| Section | What it checks | Ruling it supports |
|---|---|---|
| §1 `b1c-openstax-width/` | openstax.org draws the 68 untranslated `scaled-down` drawings at 0.6 × min(natural, box) | B1c: the sizing rule extended to untranslated rasters |
| §2 `b8-bar-census/` | AmmonDeriv's bar, a census of all 709 translated copies for such bars, and two copies it surfaced that lose content | B8: retire AmmonDeriv's copy; a new item for the two |
| §3 `b11-content-scale/` | how far each translated drawing's content sits from OpenStax's under B1b, and why | B11a (cause 1) and B11b (cause 2) |
| §4 `render-check/` | the whole-book render after B1c and the three retirements changed exactly what two blind predictions named | B1c, B8 and B11b as built |

Nothing here was bought and nothing called a model: 0 ISK. The instruments are read-only. The scripts are kept
**as they were run**, so they carry the absolute path of the vefur checkout whose Playwright they loaded (the
`createRequire` line). Adjust that path to re-run. Tools: Chromium through Playwright, Node 22, and Python 3 with
Pillow where a script imports it.

## 1. `b1c-openstax-width/`: openstax.org draws an untranslated `scaled-down` drawing at 0.6 × min(natural, box)

B1b sizes a translated copy outside a figure the way openstax.org draws its original. B1c asked whether the same
rule holds for the 68 untranslated `scaled-down` media outside figures, so that the renderer may apply it to their
own pixels. This was measured **before** the rule was written.

- **Method.** `os-media.mjs` (committed at `../2026-12-10-release-actions/b1b-openstax-width/scripts/os-media.mjs`,
  run unchanged) found each drawing on openstax.org by the CNXML media id OpenStax keeps on
  `span[data-type=media]`. It measured at desktop (1280×900, device scale 1) and phone (390×844, device scale 2).
  - `targets-68.json` lists the 68 drawings, taken from `cnxml-inline-media.json` in the folder above.
  - `targets-68-ctl.json` adds B1b's control row.
  - `os-68.json` holds the raw rows.
  - `check_os68.py` reads each original's pixel size from the book's `01-source/media` (PNG, JPEG with its EXIF
    orientation, GIF) and compares the drawn width with *f* × min(*natural*, *box*). It writes
    `os-68-verdicts.json`.
- **Controls.**
  - B1b's control, `2-exercises` `fs-idm179141440`, reproduces: 390 of 650 px at desktop.
  - Every element found holds exactly one `<img>`.
  - Its `naturalWidth` equals our original's pixel width in every row.
- **Results.** All 67 drawings found draw at 0.6 × min(natural, box) within 1.5 px at both widths.

  | Placement | Rows | Capped by the box (desktop / phone) |
  |---|---|---|
  | in an example | 23 | 9 / 15 |
  | in a table cell (appendix H 15, appendix I 5) | 20 | 1 / 20 |
  | in a section | 11 | 4 / 11 |
  | in a list item | 7 | 0 / 1 |
  | in a problem | 4 | 1 / 4 |
  | in a paragraph, in a module's content | 2 | 2 / 2 |

  - The box is the element OpenStax caps the drawing against: `div.body`, `section`, `li`, a problem container,
    or, for a table cell, the `td` itself.
  - One drawing, `CNX_Chem_20_01_ex1_11_d_img.jpg` (`20-1-hydrocarbons`, `fs-newsolutiond`), has no element with
    that id on OpenStax's current page. B1c gives it the same rule.
- **Blind spots.**
  - OpenStax's boxes come from its own layout. The reader's boxes differ, table columns especially.
  - So the width attribute reproduces OpenStax's width wherever the drawing is narrower than its box. Where it is
    not, the reader's CSS decides, which is B11a's vefur rule.

## 2. `b8-bar-census/`: AmmonDeriv's bar, the census, and two copies that lose content

- **The census.** `bars.mjs` writes `bars.json`; the method is in its header.
  - It drew every translated copy and its original at 600 px on a white canvas. It counted "bar lines": columns
    (or rows) where at least 85% of the pixels are near-black.
  - It ran over all 709 copies, before this branch retired three of them, with 0 load errors.
  - Control: each original drawn against itself differs by 0 in all 709 rows.
- **The rule flags 10 copies**: their bar-line counts differ from the original's by 4 or more, in either
  direction. Each was drawn beside its original (`pairs.mjs`, `pairs/`) and looked at.
  - **AmmonDeriv (18.5):** 39 dark columns at its left edge (x 0–38) where its original has none. This is the bar
    (B8).
  - **CuCN2⁻ (15.2) and Oxistatra (19.1): the original has lines the copy lacks.**
    - CuCN2⁻'s copy has lost the square brackets and the 1− charge of [Cu(CN)₂]⁻.
    - Oxistatra's copy has lost the table's row rules and iron's 6+ (`superseded/stack-oxi-fe.png`).
    - Both copies are drawn from first-edition vectors: `text-coverage-efnafraedi-2e.json` gives `edition:
      first-edition`, and neither figure is in the updates tree. The published 2e pictures were updated after those
      vectors were drawn.
    - Live serves the June copies (34402e8a6). The files live serves match them by sha256 (`8f55e1577635…` and
      `484a11154c80…`), and they lose the same content. `superseded/triple-*.png` shows the original, live's copy
      and this branch's copy, left to right.
    - This is a new decision item: DECISIONS B12, figure register ㉒.
  - **The other 7 are complete.**
    - CellPhone: the photo's phone body draws darker.
    - HeatTrans2, Question7h, AgBr and Exercise2b: line weight only.
    - OrbDiaSh2d and OrbDiaSh2e: cropped tighter than their originals, so at the same width their lines draw
      heavier.
  - ✏️ DECISIONS.md B8 first said this census "finds only this one". That held only for a dark block the original
    lacks, judged by eye; the rule itself flags 10. It is corrected there.
- **AmmonDeriv's size.** `ammon-ink2.py`, run on `b8-ammonderiv.png` (AmmonDeriv's row of the B11 sheet, cut by
  `../b11-content-scale/crop.py`), gives the structures' extent with the bar left out.
  - The structures span 332 px on OpenStax, 164 px under B1b (0.49) and 210 px at print size (0.63).
  - The bar is each copy's first ink run: 19 px under B1b, 27 px at print size.
  - `ammon-ink.py` is the first attempt. Its bar test (dark in more than 80% of the box's rows) did not find the
    B1b bar. It is kept as run.
- **Blind spots.**
  - The census sees only dark lines running nearly the full height or width. Content lost anywhere else is
    invisible to it.
  - It found CuCN2⁻ and Oxistatra only because their losses include such lines.
  - 558 of the 706 copies mapped after this branch's retirements are drawn from first-edition vectors.
  - Rendering each copy beside its published original is the instrument that has found every known case of this
    class.

## 3. `b11-content-scale/`: how far each drawing's content sits from OpenStax's, and why

- **The framing check.** `framing.mjs` writes `framing.json`. It covers the 356 translated copies outside figures
  that B1b sizes.
  - It draws the original and the copy at 600 px each, and takes the bounding box of dark pixels (luminance < 140)
    and of non-white ones (< 245).
  - Control: the original drawn against itself gives a ratio of exactly 1.000.
- **The content scale.** `content-scale.json` computes r = (copy's dark width ÷ original's dark width) × (width B1b
  draws the copy at ÷ width OpenStax draws the original at). That is the content's drawn size relative to
  OpenStax's under B1b. `r_print` is the same at print size.
  - r reproduces from `framing.json` in all 356 rows.
  - `content-scale-corrected.json` recomputes each drawing's width with the wrapper it has on the rendered pages
    (`wrappers.json`) instead of its CNXML placement. One value moves: `CNX_Chem_20_01_ex1_18b`, which renders in a
    capped block, goes from 1.435 to 0.998.
- **The bands.** Each row's distance is m = max(r, 1/r) − 1, banded with upper-inclusive bounds: ≤ 10%, ≤ 25%,
  ≤ 50% and > 50%.
  - The corrected file as it stands gives [323, 17, 11, 5]. Its AmmonDeriv row reads 1.01 because the bar counts as
    ink.
  - With AmmonDeriv at 0.49 (§2), it gives [322, 17, 11, 6].
  - vitC sits at exactly 0.80, so on the 25% boundary it falls in the ≤ 25% band.
- **The outliers.** `flags.json` holds the 48 copies whose ink width or frame aspect differs from the original's:
  |ink − 1| > 0.10 or |aspect − 1| > 0.07. `material.json` holds the 21 of them that are 0.20 or more off on either,
  to two decimals.
  - Both sets reproduce from `framing.json`. The computation that wrote them, like the correction above, was not
    kept as a file.
- **The sheets.**
  - `sheet3.mjs` draws each material outlier at a 720 px column three ways: OpenStax's, B1b's and print size. It
    writes `sheets/b11-sheet-{1,2,3}.png`.
  - `rows.py` finds the sheets' row rules.
  - `crop.py` cuts the review page's pictures: `img/` here, and `../b8-bar-census/b8-ammonderiv.png`.
- **What the copies say.** `labels.py` writes `labels.json`: the Icelandic each B11 candidate carries, from its
  sidecar or, without one, from its SVG text. CHCl3's text is C, Cl and H, and hydronium's is +, H, N and O.
  Retiring those two loses no Icelandic.
- **The wrappers.** `wrappers.py` writes `wrappers.json`.
  - It covers every `<img>` outside figures on the release pages at 1e74200a0, before B1c: its wrapper, its width
    attribute and its CNXML class.
  - It also records what a 60% cap on `span.scaled-down` would shrink at container widths of 784, 720, 318 and
    254 px.
  - B11's cause 1 and B1c's split between blocks and paragraphs come from it.

## 4. `render-check/`: the render changed exactly what two blind predictions named

After B1c (e0be4a644), the three retirements (14a0ad3ce) and the re-inject (91dec3c0c), all 23 chapter keys of
`mt-preview` were rendered from the worktree root, then `generate-glossary` and `generate-index`. The glossary did
not change. `index.json` changed only its timestamp, which was restored.

**The prediction.** Two agents predicted, independently, which `<img>` the render would change. They worked while
it ran and never saw its output or the B1c code; each was given the rule only.
- The CNXML route (`cnxml-route/`) read the 149 modules of `03-translated/mt-preview` and the originals' pixel
  sizes. It wrote one prediction per media, keyed by its id.
- The page route (`page-route/`) read the pre-render pages through `git show 91dec3c0c:` only, matched each `<img>`
  to its CNXML media, and wrote one prediction per changed `<img>`.
- Their transcripts were checked afterwards for a working-tree read of `05-publication`, and there was none: every
  page read went through `git show` or `git ls-tree` at the pinned commit.

**The check.** `compare_render_b1c.py` takes every changed page under `05-publication/mt-preview/`. It splits both
the `HEAD` copy and the new one into `<img>` and `<figure>` open tags and the text between them. The tag scan
respects quoted values, so a raw `>` inside an attribute cannot cut a tag short. The text between tags must be
identical. Every changed tag must be an `<img>` whose change both predictions name, at the same values, and every
predicted change must happen. Anything else is a failure.

`compare.json` records:
- 20 pages changed;
- 71 `<img>` changes, both routes predicting the same 71:
  - 68 untranslated `scaled-down` rasters resized to 0.6 × their own width (§1's 68);
  - the three retired drawings, each now pointing at its OpenStax `.jpg`, at the same rule's size:
    - CHCl3 195 × 83;
    - hydronium 585 × 206;
    - AmmonDeriv 337 × 114;
- 0 failures, no other file changed and nothing added.

Both routes also predicted, correctly, what does **not** change:
- Question3a on chapter 2's exercises page, an untranslated JPEG that carries B7's `scaled-down-30`, keeps its
  325 × 24. The renderer puts
  it in the same `<span class="scaled-down">` as a `scaled-down` drawing, so a rule keyed on the page's wrapper
  would have resized it.
- The 8 JPEGs with 200 dpi EXIF fields are sized by their pixels, as browsers size them.

The render commit records the shell checks that go with it:
- 0 references to the three retired `_IS` names remain in `03-translated/` or in any page;
- 0 raw `[[` before and after;
- the slug maps did not change;
- the 705 translated copies the pages reference are byte-equal to their `media/` copies.

**Blind spots.**
- This answers *did exactly the predicted things change*, never *is this right*. Rightness rests on §1 for the
  sizes and on the rulings for the choice of picture.
- It reads HTML pages only.
- The published `_IS.svg` copies of the three retired drawings stay under `05-publication/` until the post-release
  prune.

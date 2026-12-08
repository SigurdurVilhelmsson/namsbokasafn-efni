# §C305 restructuring slices (books.html chapter status; the segment editor's inline handlers) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give `books.html` one derivation of a chapter's status, read from one input, and move every inline click handler off the segment editor page into one delegated dispatcher. Both slices preserve every id, class and dialog that E2E and the B1 calibration depend on.

**Architecture:** Each slice puts its value rule in a new DOM-free, dual-loadable client file that `npm test` executes (`chapter-status.js`, `editor-actions.js`). The display code becomes a caller of that rule. The segment editor's dispatcher copies the delegated-click idiom that `server/public/js/book-glossary.js` already uses (`data-action` plus one `document` click listener). Two branches and two PRs, in [USER]'s order: slice 1 first.

**Tech Stack:** Vanilla browser JS (classic scripts, no bundler), Express views, Vitest, Playwright.

**Spec:** [`docs/decisions/2026-12-08-editor-restructured-toward-framework-shape.md`](../../decisions/2026-12-08-editor-restructured-toward-framework-shape.md) and register §C305 in `docs/plans/2026-07-21-post-item17-followup-campaign.md`. The slice choice and order are [USER]'s ruling of 2026-12-08, recorded in the register's ⏭ entry of that date.

## What was measured on 2026-12-08, before writing this (on `main` at `13d14377a`)

- **`books.html` draws a chapter's status badge in three places, from three endpoints and two rules.**
  - The book-detail card reads `/api/admin/books/:slug`, and its rule uses DB section counts, faithful files and a pipeline-progress fallback.
  - The chapter-detail header and the Kafli tab read `/api/segment-editor/:book/:chapter` and count faithful files only, in two copied blocks. The Kafli tab reaches that endpoint after a chapter list from `/api/books/:book`.
  - The words differ too: "Ekki byrjað" on the card, "Ekki hafið" in the other two.
  - Chemistry has no faithful files on disk: `books/efnafraedi-2e/03-faithful-translation/` holds only a `README.md`. So today the header and the Kafli tab read "Ekki hafið" for every chapter.
  - `/api/admin/books/:slug` needs only the editor role (`server/routes/admin.js`), the same audience as both other views.
- **The segment editor page has no inline `<script>` block.** Its 20 `<script>` tags all have a `src`. It has **27 inline click handlers**:
  - 25 `onclick=` in template strings in `server/public/js/segment-editor.js` (a 26th match, near `termLookupItemsHtml`, is a comment);
  - 1 in `server/views/segment-editor.html` (`closeTermPopup()`);
  - 1 in `server/public/js/term-highlight.js` (`showTermPopup(${m.headwordId}, this)`).
- **The book glossary page has nothing inline to move.**
  - `server/views/book-glossary.html`: 10 `<script>` tags, all with `src`; no `on…=` attribute.
  - Its own scripts (`book-glossary.js`, `book-glossary-view.js`, `bin-credit.js`): no handler string. `book-glossary.js` already dispatches through `data-action` and one delegated listener.
  - So slice 2 changes nothing on that page. Task 4's guard test keeps it as clean as it is. [USER] confirmed at plan review, 2026-12-08, that the guard is all the page needs.
- **Moving a click handler cannot move an activity tick.** `activity-ticks.js` listens for `mousedown` in the capture phase on `document` (`listen()`, `ACTIVITY_EVENTS`), never for `click` (code read, not run).
- **One handler's argument type is load-bearing.** `showTermPopup` finds its term with `m.headwordId === headwordId`, a strict compare against a number. A `data-` attribute yields a string, so an unconverted id makes the popup silently refuse to open.

## Global Constraints

- **No bundler and no build step in `deploy.sh`.** Native ES modules and vendored files are allowed, and the five client modules the server `require`s stay CommonJS-loadable (§C305).
- **Each new client file is a classic, dual-loadable script, not an ES module.** It is an IIFE ending `if (typeof root !== 'undefined') root.<name> = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;`, as `server/public/js/segment-save-state.js` does. `segment-editor.js` and `books.html`'s inline block are classic scripts that read globals.
- **Behaviour is preserved** (§C305):
  - every id and class that E2E and `server/e2e/b1-calibration.spec.js` select on stays;
  - native `confirm`/`prompt` stay, going through `ActivityTicks.modal` (`viaModal`);
  - no function a handler calls changes its body. Only how the click reaches it changes.
- **`window.*` exports in `segment-editor.js` stay exactly as they are.**
- **The CSP in `server/index.js` does not change.** `scriptSrcAttr` keeps `'unsafe-inline'`: `books.html`, `terminology.html`, `my-work.html` and `admin.html` still carry inline handlers, and `server/e2e/csp.spec.js` exercises admin's.
- **Out of scope:**
  - `books.html`'s own 23 `on…=` handlers;
  - `layout.js`'s `onerror` (shared page chrome);
  - `terminology.html`;
  - splitting `segment-editor.js` by region;
  - the card's progress bar and legend numbers, which slice 1 moves into the module without changing.
- **The last editor change is 19 December 2026** ([USER], 2026-12-08). Slice 2 changes the instrumented segment editor, so its PR merges by then. Slice 1 changes no instrumented page.
- **Tests:**
  - every new test file uses the header of `server/__tests__/importConcepts.test.js` (`import` for vitest, `createRequire(import.meta.url)` for the client file);
  - run `npm test` from the repo root;
  - CI also runs `npm run lint`, `npm run format:check` and the E2E job (`npm --prefix server run test:e2e`).
- **Mutation controls follow CLAUDE.md:** `cp` the file to a golden copy before mutating, restore from it, and `cmp` after every round and once at the end. Never `git checkout --`.

## Review Focus

1. **A numeric id arriving as a string.** `showTermPopup` refuses silently, and `reviewEdit`, `revokeAcceptance` and the rest get a string where they had a number. Expected: each handler receives the type its inline call passed. → Task 3 (unit: numbers arrive as numbers) and Task 4 (E2E: the popup opens with the seeded Icelandic).
2. **A click on a second highlighted term while the popup is open, then on the close button.** The dispatcher and `closeTermPopupOnOutside` both listen on `document`, so their order decides the outcome. Expected: the popup shows the second term, then closes. → Task 4 E2E.
3. **A chapter the admin endpoint does not carry**, such as an appendix chosen in the Kafli tab, or a chapter missing from `book_chapters`. Expected: an empty badge, never a made-up status. → Task 1 unit (`null`), Task 2 (paint path).
4. **A `data-action` value with no handler**, such as a typo in a later edit. Today a click on it does nothing and nothing reports it. Expected: a test fails. → Task 4 guard.
5. **An id with a quote or `&` in a data attribute.** Today `onclick="loadModule('${m.moduleId}')"` interpolates unescaped, and the browser decodes entities before the inline script parser runs (the hazard `termLookupItemsHtml`'s comment describes). Expected: every string interpolated into a moved site's `data-` attribute goes through `escapeHtml(`; only the three numeric ids (`latestEdit.id`, `acceptance.id`, `m.headwordId`) go bare. → Task 4 guard.

---

## Slice 1 — one chapter-status derivation on `books.html` (branch `feat/c305-books-chapter-status`, PR A)

**Ruled by [USER] at plan review, 2026-12-08: the card's current rule and its words** ("Klárt" / "Í vinnslu" / "Ekki byrjað") are the one derivation. The plan had recommended them for two reasons:
- it reads the most inputs: DB section counts, faithful files and pipeline progress;
- it changes the fewest places: the card keeps what it shows, and the header and the Kafli tab change.

Its visible consequence today: a chemistry chapter with MT reads "Í vinnslu" in all three places, beside a header stat of "0/N" faithful. The alternative, "editing started" (faithful files only), would have turned every card to "Ekki hafið"; it was not chosen. A later reversal would change only `chapterProgress`'s body and its tests' expected values. Task 2's wiring and both tests' shapes would stay.

### Task 1: `chapter-status.js`, the rule

**Files:**
- Create: `server/public/js/chapter-status.js`
- Test: `server/__tests__/chapterStatus.test.js`

**Interfaces:**
- Produces:
  - `chapterStatus.chapterProgress(ch) → null | { completed, inProgress, notStarted, pctComplete, pctInProgress, state, text }`;
  - `chapterStatus.CHAPTER_STATUS_TEXT`.
  - `ch` is one element of `/api/admin/books/:slug`'s `chapters` (`{ progress: {total, published, reviewApproved, inReview, inMT, inLocalization}, hasFaithful, pipelineProgress: {pct} }`).
  - `state` ∈ `'complete' | 'in-progress' | 'not-started'`. These are the CSS modifier classes `books.html` already uses on `.chapter-card-badge`.
  - Returns `null` when `ch` or `ch.progress` is missing.

- [ ] **Step 1: Write the failing tests** in `server/__tests__/chapterStatus.test.js`, one assertion each where practical:

```js
const { chapterProgress, CHAPTER_STATUS_TEXT } = require('../public/js/chapter-status.js');
const ch = (progress, extra = {}) => ({ progress: { total: 4, ...progress }, hasFaithful: 0, pipelineProgress: { pct: 0 }, ...extra });

it('the 2026-12-08 record\'s case: pipeline progress, no faithful file, no DB counts → in progress', () => {
  expect(chapterProgress(ch({}, { pipelineProgress: { pct: 43 } }))).toMatchObject({ state: 'in-progress', text: 'Í vinnslu', pctComplete: 43 });
});
it('all sections approved or published → complete at 100', () => {
  expect(chapterProgress(ch({ total: 5, published: 2, reviewApproved: 3 }))).toMatchObject({ state: 'complete', text: 'Klárt', pctComplete: 100 });
});
it('faithful files count as completed when the DB counts fewer', () => {
  expect(chapterProgress(ch({ total: 5 }, { hasFaithful: 5 })).state).toBe('complete');
});
it('nothing anywhere → not started, every section waiting', () => {
  expect(chapterProgress(ch({}))).toMatchObject({ state: 'not-started', text: 'Ekki byrjað', notStarted: 4 });
});
it('a chapter with no sections reads 0 %, not NaN', () => {
  expect(chapterProgress(ch({ total: 0 })).pctComplete).toBe(0);
});
it('in progress sums review, MT and localization; waiting never goes negative', () => {
  expect(chapterProgress(ch({ total: 2, inReview: 1, inMT: 1, inLocalization: 1 }))).toMatchObject({ inProgress: 3, notStarted: 0 });
});
it.each([undefined, null, {}])('no chapter object (%o) → null, never a made-up status', (x) => {
  expect(chapterProgress(x)).toBeNull();
});
it('the three words are the card\'s', () => {
  expect(CHAPTER_STATUS_TEXT).toEqual({ complete: 'Klárt', 'in-progress': 'Í vinnslu', 'not-started': 'Ekki byrjað' });
});
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run server/__tests__/chapterStatus.test.js`. Expected: FAIL, cannot find `../public/js/chapter-status.js`.

- [ ] **Step 3: Implement `chapterProgress(ch)` in `server/public/js/chapter-status.js`.** Move the card's arithmetic out of `books.html` unchanged: the block from `var total = ch.progress.total;` through `badgeText`, inside `loadBookDetail`'s `book.chapters.map`. That covers the `Math.max` of DB-completed and `hasFaithful`, the `usePipeline` fallback, and the badge rule (`pctComplete === 100` → complete; `pctComplete > 0 || completed + inProgress > 0` → in progress). Treat a missing count as 0, as the card's `|| 0` does. Freeze `CHAPTER_STATUS_TEXT`.

- [ ] **Step 4: Run the tests and see them pass.** Run: `npx vitest run server/__tests__/chapterStatus.test.js`. Expected: PASS. Then run `npx vitest run server/__tests__/clientJsSyntax.test.js`, which parses every client file. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add server/public/js/chapter-status.js server/__tests__/chapterStatus.test.js
git commit -m "feat(books): chapter-status.js, the one rule for a chapter's badge (§C305 slice 1)"
```

### Task 2: `books.html` reads that rule in all three places, from one endpoint

**Files:**
- Modify: `server/views/books.html`:
  - the script tags;
  - `loadBookDetail`'s chapter-card map;
  - `loadChapterDetailFromBooks`;
  - `loadChapterSections`;
  - `cvLoadChapter`;
  - `cvLoadSections`.
- Test: `server/__tests__/booksChapterStatusSingle.test.js` (new)
- Modify: `server/e2e/seed-fixture.js` (one `book_chapters` row, and a catalogue link for the book: see the execution amendment in Step 5)
- Test: `server/e2e/books-chapter-status.spec.js` (new)

**Interfaces:**
- Consumes: `chapterStatus.chapterProgress`, `chapterStatus.CHAPTER_STATUS_TEXT` (Task 1).
- Produces, inside `books.html`'s inline script:
  - `async function adminChapter(slug, chapterNum) → chapter | null`. It always fetches `/api/admin/books/<slug>` and returns the chapter with `chapterNum === Number(chapterNum)`. It returns `null` on no match or a failed fetch, after a `console.error`. It does not cache, so a reopened chapter shows its current status.
  - `function paintChapterBadge(el, ch)`.
    - When `chapterProgress(ch)` is `null`: `el.textContent = ''` and `el.className = 'chapter-card-badge'`.
    - Otherwise: its `text`, and `className = 'chapter-card-badge ' + state`.
  - `async function paintChapterBadgeFor(elementId, slug, chapterNum)` (calls the two above).

- [ ] **Step 1: Write the failing guard test** `server/__tests__/booksChapterStatusSingle.test.js`. It reads `books.html` as text:
  - `expect(html).not.toContain("'Kl\\u00e1rt'")` and `expect(html).not.toContain("'Ekki hafi\\u00f0'")`. Those strings occur only at the three badge sites today. "Ekki byrjað" and "Í vinnslu" stay legitimately in `STATUS_LABELS` and `IMAGE_STATUS_LABELS`.
  - `expect(html).toContain('chapterStatus.chapterProgress(')`.
  - Both badge ids are painted through the one helper: `paintChapterBadgeFor('chapter-detail-badge'` and `paintChapterBadgeFor('cv-chapter-status'` each occur once.
  - `/js/chapter-status.js`'s `<script src>` comes before the inline `<script>` (compare `indexOf`).
  - ~~The card carries `data-chapter="' + ch.chapterNum + '"`.~~ **Amended at execution, 2026-12-08:** dropped. `main`'s card has no such attribute, so a spec that located the card by it would fail the red arm (Step 6) on a missing element instead of on the badge. The E2E finds the card by its fixture title instead, and nothing else would read the attribute.

- [ ] **Step 2: Run it and see it fail.** Run: `npx vitest run server/__tests__/booksChapterStatusSingle.test.js`. Expected: FAIL on the first assertion.

- [ ] **Step 3: Wire `books.html`.**
  - Add `<script src="/js/chapter-status.js"></script>` after `/js/chapter-label.js`.
  - In the card map, replace the moved block with `var p = chapterStatus.chapterProgress(ch);` and read every number and the badge from `p`. The card's HTML stays byte-identical (amended at execution: no `data-chapter` attribute; see Step 1).
  - Delete the badge blocks (the `if (faithful === total && total > 0)` chains) from `loadChapterSections` and `cvLoadSections`. Keep their `stat-sections`, `stat-progress`, `cv-stat-*` and module-list code.
  - Add `paintChapterBadgeFor('chapter-detail-badge', slug, chapterNum)` to `loadChapterDetailFromBooks`'s `Promise.all`, and `paintChapterBadgeFor('cv-chapter-status', book, chapter)` to `cvLoadChapter`'s.

- [ ] **Step 4: Run the guard and the books suites.** Run: `npx vitest run server/__tests__/booksChapterStatusSingle.test.js server/__tests__/chapterLabelClient.test.js server/__tests__/viewRouteContracts.test.js`. Expected: PASS.

- [ ] **Step 5: Give the E2E book a chapter, then write the E2E test.**
  - The E2E database registers `efnafraedi-2e` with no `book_chapters` row, so its book detail shows no card. The fixture book that has chapter 1 is in no catalogue, so no list shows it. Specs never write to the E2E database: `seed-fixture.js` plants rows, each with a comment naming the spec that owns them.
  - So add one row to `seed-fixture.js`, after the registration loop: `book_chapters (book_id = efnafraedi-2e's id, chapter_num = 1, title_en = 'E2E status chapter')` (**amended at execution, 2026-12-08 (final review I1):** chapter 21, with one `chapter_pipeline_status` row, stage `mtOutput`, status `complete`; see the amendments below), commented as owned by `books-chapter-status.spec.js`. First grep `server/e2e/*.spec.js` for other readers of `efnafraedi-2e`'s admin chapter list (`/api/admin/books/efnafraedi-2e`, `#chapters-grid`). If one asserts on that list, stop and report.
  - **Amended at execution, 2026-12-08:** one row is not enough. `/api/admin/books` and `/api/admin/books/:slug` JOIN `openstax_catalogue`, and the E2E `efnafraedi-2e` has no `catalogue_id`, so the book appears in neither and no card is drawn. The seed therefore also plants an `openstax_catalogue` row (`chemistry-2e`, `INSERT OR IGNORE`) and sets `efnafraedi-2e`'s `catalogue_id` to it, under the same owning-spec comment. The whole E2E suite stayed green.
  - Write `server/e2e/books-chapter-status.spec.js`, signed in with `loginAs(page, 'admin')` as `segment-editor.spec.js` does:
  - open `/library`, then that book's detail;
  - read `T` = the `.stage-pill` text (**amended at execution, 2026-12-08 (final review M1):** the card's status element is `.stage-pill`, not `.chapter-card-badge`) inside the `.chapter-card` whose text includes `E2E status chapter` (amended at execution: located by title, not by `data-chapter`);
  - click the card; `expect(page.locator('#chapter-detail-badge')).toHaveText(T)`;
  - then `.library-tab[data-view="chapter"]`, select the book in `#cv-book-select` and `1` in `#cv-chapter-select`; `expect(page.locator('#cv-chapter-status')).toHaveText(T)`.
  - Assert `T` is one of the three words, so an empty or still-loading badge cannot pass.
  - **Amended at execution, 2026-12-08 (final review I1)** — replaces the "same word `T`" test above, which proved the three places agree on words but not on the rule: three tests, each signed in as admin. Chapter 21 carries one `mtOutput` row and no faithful files, so the rule reads "Í vinnslu" through the pipeline fallback. (1) Header: the card's `.stage-pill` has class `in-progress` and text "Í vinnslu"; click the card; `#chapter-detail-badge` reads "Í vinnslu". (2) Kafli: the same card assertion, then the deep link `/library?view=chapter&book=efnafraedi-2e&chapter=21` (it reaches `cvLoadChapter`); `#cv-chapter-status` reads "Í vinnslu". (3) Null paint: the deep link for chapter 20, which has no `book_chapters` row; `#cv-chapter-status` reads "" (it starts as "Hleður...", so only the null paint passes).

- [ ] **Step 6: Run it red, then green, then the whole E2E suite** (the seed changed).
  - Golden-copy `books.html`, restore `main`'s with `git show origin/main:server/views/books.html > server/views/books.html`, then run `npm --prefix server run test:e2e -- books-chapter-status.spec.js`. Expected: FAIL. The fixture's chapter 1 has no progress, so the card reads "Ekki byrjað" and the header "Ekki hafið". (If this arm passes, the test sees nothing: stop and report.)
  - **Amended at execution, 2026-12-08 (final review I1)**, replacing the expectation above (chapter 1, no progress): with chapter 21 and its `mtOutput` row the red arm fails exactly three ways: header `#chapter-detail-badge` expected "Í vinnslu", received "Ekki hafið"; Kafli `#cv-chapter-status` expected "Í vinnslu", received "Ekki hafið"; null paint `#cv-chapter-status` expected "", received "Ekki hafið". Any other failure (a locator timeout, the card-pill assertion) or any test passing on `main` means stop and report.
  - Restore the golden copy, `cmp` it, and re-run. Expected: PASS.
  - Run: `npm --prefix server run test:e2e`. Expected: PASS. Then `npm test && npm run lint && npm run format:check`. Expected: exit 0.

- [ ] **Step 7: Commit.**

```bash
git add server/views/books.html server/__tests__/booksChapterStatusSingle.test.js server/e2e/books-chapter-status.spec.js server/e2e/seed-fixture.js
git commit -m "fix(books): the card, the chapter header and the Kafli tab read one chapter status (§C305 slice 1)"
```

---

## Slice 2 — the segment editor's 27 inline handlers into one dispatcher (branch `feat/c305-editor-inline-handlers`, PR B)

### Task 3: `editor-actions.js`, the action table and its argument rule

**Files:**
- Create: `server/public/js/editor-actions.js`
- Test: `server/__tests__/editorActions.test.js`

**Interfaces:**
- Produces:
  - `editorActions.EDITOR_ACTIONS`: a frozen object, action name → frozen array of `[field, type]`, with `type` ∈ `'string' | 'number' | 'element'`.
  - `editorActions.editorActionArgs(name, fields) → Array | null`. `fields` is the clicked element's `dataset` (camelCased `data-*`), plus `rowSegmentId` (the closest `tr`'s `data-segment-id`) and `element` (the clicked element), assembled by Task 4's dispatcher.
  - Returns `null` when:
    - `name` is not an own key (`Object.hasOwn`);
    - a `string` field is missing or empty;
    - a `number` field is not a safe integer after `Number()`;
      - **Amended at execution, 2026-12-08:** and it must be a string of decimal digits (`/^[0-9]+$/`). `Number('')` is 0, a safe integer, yet the test `{ editId: '' }` expects `null`; `'0x10'`, `'1e3'`, `' 7'` and `'-1'` refuse as well.
    - an `element` field is not a non-null object.
- **The table.** Each entry's arguments are, in order, the arguments its inline call passed:

| action | fields |
|---|---|
| `loadModule` | `moduleId:string` |
| `acceptSuggestionGroup`, `rejectSuggestionGroup` | `rowSegmentId:string`, `groupKey:string` |
| `toggleFableComparison` | `rowSegmentId:string` |
| `insertRepetition`, `openEditPanel`, `saveEdit`, `propagateSegment`, `revertEdit`, `closeEditPanel` | `segmentId:string` |
| `openDiscussion`, `reopenEdit`, `unapproveEdit` | `editId:number` |
| `reviewEdit` | `editId:number`, `verdict:string` |
| `revokeAcceptance` | `acceptanceId:number` |
| `acceptSegmentAndAdvance` | `segmentId:string`, `mode:string` |
| `wrapSelection` | `textareaId:string`, `format:string` |
| `showTermPopup` | `termId:number`, `element:element` |
| `closeTermPopup` | (none) |

- [ ] **Step 1: Write the failing tests** in `server/__tests__/editorActions.test.js`:

```js
const { EDITOR_ACTIONS, editorActionArgs } = require('../public/js/editor-actions.js');
it('a number field arrives as a number', () => {
  expect(editorActionArgs('reviewEdit', { editId: '42', verdict: 'approve' })).toEqual([42, 'approve']);
});
it("showTermPopup gets a number, which its strict === compare needs", () => {
  const el = {};
  const args = editorActionArgs('showTermPopup', { termId: '7', element: el });
  expect(typeof args[0]).toBe('number');
});
it('the element is passed through as the same object', () => {
  const el = {};
  expect(editorActionArgs('showTermPopup', { termId: '7', element: el })[1]).toBe(el);
});
it('the suggestion buttons read the row id, not their own', () => {
  expect(editorActionArgs('acceptSuggestionGroup', { rowSegmentId: 'm1:para:a', groupKey: 'k', segmentId: 'other' })).toEqual(['m1:para:a', 'k']);
});
it.each(['constructor', 'toString', '__proto__', 'noSuchAction'])('%s is not an action', (n) => {
  expect(editorActionArgs(n, {})).toBeNull();
});
it.each([{}, { editId: '' }, { editId: 'abc' }, { editId: '1.5' }])('a bad edit id %o refuses', (f) => {
  expect(editorActionArgs('reopenEdit', f)).toBeNull();
});
it('a missing string field refuses', () => {
  expect(editorActionArgs('saveEdit', {})).toBeNull();
});
it('closeTermPopup takes no arguments', () => {
  expect(editorActionArgs('closeTermPopup', {})).toEqual([]);
});
it('the table is frozen, entries too', () => {
  expect(Object.isFrozen(EDITOR_ACTIONS) && Object.values(EDITOR_ACTIONS).every(Object.isFrozen)).toBe(true);
});
it('the table has the 19 actions the 27 sites call', () => {
  expect(Object.keys(EDITOR_ACTIONS)).toHaveLength(19);
});
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run server/__tests__/editorActions.test.js`. Expected: FAIL, cannot find the module.

- [ ] **Step 3: Implement `server/public/js/editor-actions.js`** with the table above and `editorActionArgs(name, fields)`. Dual-loadable, as in Global Constraints; the global is `root.editorActions`. Its header says why the file exists: `segment-editor.js` touches the DOM at load and cannot be required, so the argument rule lives where `npm test` can run it.

- [ ] **Step 4: Run the tests and see them pass.** Run: `npx vitest run server/__tests__/editorActions.test.js server/__tests__/clientJsSyntax.test.js`. Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add server/public/js/editor-actions.js server/__tests__/editorActions.test.js
git commit -m "feat(editor): editor-actions.js, the click-action table and its argument types (§C305 slice 2)"
```

### Task 4: the 27 sites, the dispatcher, the pins and the E2E

**Files:**
- Modify: `server/public/js/segment-editor.js` (the 25 template sites; one new dispatcher; its registration)
- Modify: `server/public/js/term-highlight.js` (the `showTermPopup` span)
- Modify: `server/views/segment-editor.html` (the `.term-popup-close` button; one `<script src>`)
- Modify: `server/__tests__/servedBaseClientPins.test.js`, `server/__tests__/suggestionClientPins.test.js` (pins rewritten)
- Modify: `server/e2e/segment-editor.spec.js` (the `.module-card[onclick*="m68664"]` selector)
- Test: `server/__tests__/editorNoInlineHandlers.test.js` (new)
- Test: `server/e2e/term-popup.spec.js` (new)

**Interfaces:**
- Consumes: `editorActions.EDITOR_ACTIONS`, `editorActions.editorActionArgs` (Task 3).
- Produces: inside `segment-editor.js`'s IIFE, `const ACTION_HANDLERS = { <each EDITOR_ACTIONS name>: <the IIFE-local function of that name> }` and `function onEditorActionClick(event)`.

**Each site becomes `data-action="<name>"` plus the fields' `data-` attributes.**
- Field `segmentId` is `data-segment-id`, `editId` is `data-edit-id`, and so on (camelCase ↔ kebab-case, as `dataset` maps them).
- `rowSegmentId` is not an attribute: it comes from the row.
- Keep every existing class, `title`, `style`, `aria-*` and `data-*`. That includes the `data-group-key` and `data-edit-id` already on two of the buttons, and `.module-card`'s `title`, which `opening-unrecorded`, `apply-render-output` and `figure-review` select on.
- The span in `term-highlight.js` keeps `data-term-id` (it is the `termId` field) and gains only `data-action="showTermPopup"`.
- The view's close button becomes `data-action="closeTermPopup"`.
- Interpolate every string through `escapeHtml(`. `latestEdit.id`, `acceptance.id` and `m.headwordId` stay bare.

- [ ] **Step 1: Write the failing guard test** `server/__tests__/editorNoInlineHandlers.test.js`. It reads the files as text and strips `//` and `/* */` comments from the JS first.
  1. No `/\son[a-z]+\s*=/` in `segment-editor.js`, `term-highlight.js` or `segment-editor.html`.
  2. Every `data-action="(\w+)"` in those three files is an own key of `EDITOR_ACTIONS` and a key in `ACTION_HANDLERS`'s literal. Read the keys from the source between `const ACTION_HANDLERS = {` and its closing `};`.
  3. Every `EDITOR_ACTIONS` key occurs as a `data-action` at least once: no dead entries.
  4. Inside each element carrying `data-action`, every `${…}` in a `data-` attribute is either `${escapeHtml(…)}` or exactly one of `${latestEdit.id}`, `${acceptance.id}`, `${m.headwordId}`.
  5. `segment-editor.html` loads `/js/editor-actions.js` before `/js/segment-editor.js`.
  6. The 2026-12-08 measurement, kept true:
     - `book-glossary.html` has no `<script>` without `src` and no `on…=`;
     - `book-glossary.js`, `book-glossary-view.js` and `bin-credit.js` have no `on…=` inside a template string.
     - **Amended at execution, 2026-12-08:** the JS leg matches only the attribute shape `/\son[a-z]+\s*=\s*["'\\]/`. The literal `/\son[a-z]+\s*=/` matches `book-glossary-view.js`'s plain-JS `const one = singular(`. Check 1 keeps the literal regex: on the three editor files it matches only the 27 handlers.
  7. **Added at execution, 2026-12-08:** `onEditorActionClick` occurs exactly twice in comment-stripped `segment-editor.js`: its definition, and one `document.addEventListener('click', onEditorActionClick)` with no third argument. The capture-phase listener that swallows a `.sugg-btn` click during the suggestion pause must run ahead of the dispatcher, and a capture-phase dispatcher would not be behind it. (The exactly-twice count is from the final review, which found that a second, wrapped capture-phase registration passed the first form of this check.)
  8. **Added at execution, 2026-12-08 (Task 4's review):** `PAUSING_CONTROLS` contains `[data-action]` and not `[onclick]`. The suggestion pause selected the term span and the module card through `[onclick]`; on this page `[data-action]` selects the same 27 elements.
  9. **Added at execution, 2026-12-08 (final review):** each `data-action` site carries a `data-<kebab>` attribute for every field of its action except `rowSegmentId` and `element`, which the dispatcher supplies. A misspelt field name would otherwise make the click a silent no-op.

- [ ] **Step 2: Run it and see it fail.** Run: `npx vitest run server/__tests__/editorNoInlineHandlers.test.js`. Expected: FAIL on check 1, naming `segment-editor.js`. Check 6 passes already: that is its point.

- [ ] **Step 3: Implement the dispatcher in `segment-editor.js`.**
  - `onEditorActionClick(event)`:
    1. `const el = event.target.closest('[data-action]')`; return if `null`.
    2. Return unless `Object.hasOwn(ACTION_HANDLERS, el.dataset.action)`.
       - **Amended at execution, 2026-12-08 (final review):** `Object.prototype.hasOwnProperty.call(ACTION_HANDLERS, name)`, as `editor-actions.js` does. `Object.hasOwn` would be a new browser floor for this page, which no other script on it sets.
    3. Build `fields = { ...el.dataset, rowSegmentId: el.closest('tr')?.dataset.segmentId, element: el }`.
    4. `args = editorActions.editorActionArgs(name, fields)`; on `null`, `console.warn` the action name and return.
    5. `ACTION_HANDLERS[name](...args)`.
  - **Register it once, at script load, beside the file's other top-level `document.addEventListener` calls, in the bubble phase: `document.addEventListener('click', onEditorActionClick)`.** It must be on the listener list before any `showTermPopup` adds `closeTermPopupOnOutside`. Listeners run in registration order, and the popup's handler removes the outside listener before that listener is reached.
  - Add `<script src="/js/editor-actions.js"></script>` to `segment-editor.html` directly before `/js/segment-editor.js`.

- [ ] **Step 4: Convert the 27 sites** per the table and the attribute rules above. Leave every function body and every `window.*` export unchanged.

- [ ] **Step 5: Rewrite the pins by what they protect, not by their old text.**
  - `servedBaseClientPins.test.js`, "acceptSegment attests…": the accept button carries `data-action="acceptSegmentAndAdvance"`, `data-segment-id="${escapeHtml(seg.segmentId)}"` and `data-mode="single"`.
  - The `approvable` case:
    - the ✓ button (`class="btn btn-sm btn-approve" data-action="reviewEdit" data-edit-id="${latestEdit.id}" data-verdict="approve"`) is still drawn only under `latestEdit.approvable === true ?`;
    - `data-verdict="approve"` occurs exactly once in `renderSegmentRow`;
    - the reject and discuss buttons (`data-verdict="reject"`, `"discuss"`) stay ungated.
  - `suggestionClientPins.test.js`:
    - no `data-` attribute interpolates a group key except through `escapeHtml(`;
    - the Nota and Hafna buttons carry `data-action="acceptSuggestionGroup"` and `"rejectSuggestionGroup"`, with the `data-group-key` they already had.
  - `segment-editor.spec.js`: `.module-card[onclick*="m68664"]` becomes `.module-card[data-module-id="m68664"]`.

- [ ] **Step 6: Run the unit suite.** Run: `npm test`. Expected: PASS, with no other test reading the old `onclick` strings. If one does, rewrite it by what it protects, as in Step 5, and name it in the PR.

- [ ] **Step 7: Write the term-popup E2E** `server/e2e/term-popup.spec.js`. Sign in with `loginAs(page, 'admin')` as `segment-editor.spec.js` does, and open `efnafraedi-2e` chapter 1, module `m68664`, whose opening paragraph holds both concepts `seed-fixture.js` seeds.
  - Click `.term-highlight` with text `toys`. Expect `#term-popup` to have class `active`, `#term-popup-en` to have text `toys`, and `#term-popup-body` to contain `leikföng-e2e-seed`.
  - Click the `ancestors` highlight while the popup is open. Expect `#term-popup-en` to have text `ancestors` and the body to contain `forfeður-e2e-seed`.
  - Click `.term-popup-close`. Expect `#term-popup` not to have class `active`.

- [ ] **Step 8: Run the new and changed specs, then prove they can fail.**
  - Run: `npm --prefix server run test:e2e -- term-popup.spec.js segment-editor.spec.js`. Expected: PASS.
  - Mutant: golden-copy `editor-actions.js` and make the `number` branch return the raw string. Re-run `term-popup.spec.js`. Expected: FAIL (the popup never opens). Restore and `cmp`.
  - Mutant: golden-copy `segment-editor.js` and restore one site's `onclick=`. Re-run the guard test. Expected: FAIL on check 1. Restore and `cmp`.

- [ ] **Step 9: Run the full E2E suite once.** These specs click the moved buttons: `b1-calibration` (`.btn-edit`, `.btn-propagate`), `served-base-client` (the toolbar, accept), `suggestion-view`, `opening-unrecorded` and the rest. Run: `npm --prefix server run test:e2e`. Expected: PASS. Then `npm run lint && npm run format:check`. Expected: both exit 0. Then `git status --porcelain`. Expected: only this task's files.

- [ ] **Step 10: Commit.**

```bash
git add server/public/js/segment-editor.js server/public/js/term-highlight.js server/views/segment-editor.html \
  server/__tests__/editorNoInlineHandlers.test.js server/__tests__/servedBaseClientPins.test.js \
  server/__tests__/suggestionClientPins.test.js server/e2e/segment-editor.spec.js server/e2e/term-popup.spec.js
git commit -m "refactor(editor): the segment editor's 27 inline handlers go through one dispatcher (§C305 slice 2)"
```

---

## After the plan

What follows belongs to B1, and its status lives in the register, never here. The register's ⏭ entry of 2026-12-08 orders it:
1. PR B merges by 19 December.
2. The scripted calibration passes on `main` at that code (freeze step 1).
3. [USER]'s stopwatch re-run on that code passes (freeze step 2).
4. The freeze PR.

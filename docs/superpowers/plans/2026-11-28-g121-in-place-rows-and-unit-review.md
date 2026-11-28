# G1.21 + s25: rows in place and the unit review — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every editing and review action in the segment editor updates only the rows it touched, with one blocking
request. A head editor who did not write a unit's waiting edits approves them together, and approves only the text
they saw.

**Architecture:**
- **Server, rows:** a new `server/lib/unitView.js` builds rows, counters and suggestion groups. The unit GET (after its
  serve steps) uses it, and so does every action response, which carries the result under `unit`.
- **Server, approvals:** a checked approval path in `segmentEditorService` refuses self-approval (by author, in listed
  books) and approvals of changed text. The single approve route and a new unit-approval route share it.
- **Client:** a new dual-loadable `server/public/js/unit-rows.js` holds the pure rules (apply a payload, next row, bar
  items), and `segment-editor.js` does the DOM wiring.

**Tech Stack:** Node 22, Express (CommonJS `server/`), better-sqlite3, vanilla browser JS, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-g121-in-place-rows-and-unit-review-design.md` (read it; it is the
authority). The decision behind it:
`docs/decisions/2026-11-28-one-sign-off-per-unit-head-editors-own-terms.md`.

**Build rulings (frozen, 2026-11-28):** the controller's rulings P1–P19 and every deferred review finding are in
`docs/superpowers/specs/2026-11-28-g121-build-rulings.md`; code comments citing "ruling P<n>" or "final review, minor <n>" refer to it.

## Global Constraints

**Values the spec pins**
- `SELF_APPROVAL_REFUSED_BOOKS` is exactly `['efnafraedi-2e']` and must contain every `STUDY_BOOKS` entry
  (`server/lib/researchScope.js`).
- Refusal codes and statuses:
  - `SELF_APPROVAL`: 403;
  - `REVIEW_TEXT_CHANGED`: 409;
  - `SUPERSEDED_BY_NEWER`: 409, as today;
  - `NOT_PENDING`: the single route keeps today's 400 and its message `Edit is not pending`.
- The codes are checked in this order: `NOT_PENDING`, `SELF_APPROVAL`, `REVIEW_TEXT_CHANGED`, `SUPERSEDED_BY_NEWER`.
- **The unit approval route:**
  - `POST /:book/:chapter/:moduleId/approve-edits`, body `{ items: [{ editId, reviewedEditSha256 }] }`;
  - 1 to 2,000 items, integer ids, no duplicates;
  - an existing edit outside this book/chapter/module answers `400` and writes nothing.
- **Research:**
  - `edit-approve` carries `detail.via`: `'row'` (single) or `'unit'` (unit approval);
  - a left-out or refused approval emits `write-refused` with `action: 'approve'`, except `NOT_PENDING`;
  - no event type is added or removed, and `researchVocabulary.js` is unchanged.

**Rules for the code**
- **Only `approve` is refused for one's own edit.** Reject and discuss are unchanged and stay flag-only on the hash.
- **The seen-text check applies in all books.** It compares `reviewedEditSha256` with
  `sha256Text(edit.edited_content)` (`server/lib/servedText.js`) inside the write transaction. A missing hash is
  refused.
- **The builder runs no serve step:** no `recordServe`, no `openOnServe`, no `module-opened`, no Fable flags. It may
  call `segmentParser.loadModuleForEditing` and the pure `servedVersions.annotateServed`.
- **The unit GET's response is unchanged** except for the added `edits[seg][i].approvable`.
- **Reload paths that stay:** save and accept refusals and conflicts, a parked save, and a version restore. Every
  other successful action applies `unit` instead of reloading.
- **The reviewed hash comes from the row as drawn** (`reviewedEditSha256For`), never from `moduleData`. A row with a
  dirty pane is never counted or sent by the review bar.
- **Never call or reuse `POST /reviews/:reviewId/complete`.** It auto-applies.

**Environment rules (CLAUDE.md)**
- `server/` is CommonJS. Test files `import` vitest and node builtins and `createRequire` server modules, as in
  `server/__tests__/importConcepts.test.js`.
- Route tests run on a temporary migrated DB (`SESSIONS_DB_PATH` in a temp dir, set before any server require). They
  use `server/__tests__/helpers/servedFixture.js` (`writeModule`, `handlerFor`, `invoke`, `invokeChain`).
- Research emissions stay never-throw. Nothing reads a real research database.
- UI copy is Icelandic. No person's name anywhere; roles only.
- Run `npm test` from the repo root. Before calling a task done, also run `npm run lint` and `npm run format:check`.
  E2E is `cd server && npm run test:e2e`, a separate CI job.

## Plan rulings (decided here; the spec leaves them to the builder)

1. **`unit` mirrors `moduleData`'s own maps:**
   `{ book, chapter, moduleId, segmentIds, edits, acceptances, suggestions, stats, otherPendingSegments }`.
   - `segmentIds` lists the segments covered. A covered id absent from `edits`, `acceptances` or `suggestions` means
     that segment now has none.
   - This is the spec's `{rows, stats, otherPendingSegments}` in the shape the client already holds.
2. **`approveEdit(editId, reviewerId, reviewerUsername, reviewerNote)` stays unchanged** as the unchecked write about
   40 test setups call. Routes use the new checked path. Both share one write helper.
3. **An `editId` that no longer exists** (the owner withdrew it after the list opened) is left out as `NOT_PENDING`.
   Only an existing edit in another unit makes the request a `400`.
4. **One review-bar item per row: the row's displayed edit** (`edits[seg][0]`), when it is `approvable`. The per-row ✓
   acts on the same edit, as today.
5. **A row updated in place stays where it is,** even when it no longer matches the active filter. Filters apply on
   the next full render.
6. **E2E runs on `__e2e-fixture__`,** which is not on the refusal list. The self-approval refusal is pinned by server
   tests (Tasks 1, 3, 5) and by `unit-rows` tests (Task 7), not by E2E.
7. **`emitRefused` gains an optional `place`** (defaulting to `placeOf(req)`). The row-keyed single approve route
   carries no `:book` param.

## Review Focus

1. **An edit withdrawn between the list opening and the unit approval** is left out as `NOT_PENDING`, and the request
   still approves the rest. *(Task 5 test)*
2. **An answer that arrives after the user switched units applies nothing.** *(Task 7: `applyUnitPayload` refuses a
   payload for another unit.)*
3. **`chapter-metadata` is one module id shared by every chapter (§C209).** The unit approval accepts only edits of
   the URL's chapter. *(Task 5 test)*
4. **A unit with a duplicated segment id (G1.12):** the builder's output for that id equals the GET's. *(Task 2
   test)*
5. **A row approved in place under the pending filter** stays on screen and reads approved. *(Task 10 E2E)*

---

### Task 1: Review policy and the shared head-editor predicate

**Files:**
- Create: `server/lib/reviewPolicy.js`
- Modify: `server/middleware/requireRole.js` (`requireHeadEditorFor`, ~line 106; exports ~line 334)
- Test: `server/__tests__/reviewPolicy.test.js`

**Interfaces:**
- Produces:
  - `SELF_APPROVAL_REFUSED_BOOKS: readonly string[]`;
  - `refusesSelfApproval(book: string): boolean`;
  - `isSameAuthor(editorId: string|number|null, userId: string|number|null): boolean`;
  - `isHeadEditorForBook(user: {role, books?}|null, book: string): boolean`, exported from `requireRole.js`.

- [ ] **Step 1: Write the failing tests**

```js
it('lists every study book', () => {
  for (const b of STUDY_BOOKS) expect(SELF_APPROVAL_REFUSED_BOOKS).toContain(b);
});
it('is exactly the chemistry book today', () => expect([...SELF_APPROVAL_REFUSED_BOOKS]).toEqual(['efnafraedi-2e']));
it('treats a TEXT-stored "99999.0" as user 99999', () => expect(isSameAuthor('99999.0', 99999)).toBe(true));
it('matches a provider id string to itself', () => expect(isSameAuthor('p-abc', 'p-abc')).toBe(true));
it('tells two users apart', () => expect(isSameAuthor('99998', 99999)).toBe(false));
it('never matches an absent author', () => expect(isSameAuthor(null, 99999)).toBe(false));
it('admin is head editor of any book', () => expect(isHeadEditorForBook({ role: 'admin' }, 'x')).toBe(true));
it('head editor of the book', () =>
  expect(isHeadEditorForBook({ role: 'head-editor', books: ['efnafraedi-2e'] }, 'efnafraedi-2e')).toBe(true));
it('head editor of another book is not', () =>
  expect(isHeadEditorForBook({ role: 'head-editor', books: ['liffraedi-2e'] }, 'efnafraedi-2e')).toBe(false));
it('an editor is not', () => expect(isHeadEditorForBook({ role: 'editor', books: ['efnafraedi-2e'] }, 'efnafraedi-2e')).toBe(false));
```

- [ ] **Step 2: Run them, and confirm they fail on the missing modules**

Run: `npx vitest run server/__tests__/reviewPolicy.test.js`
Expected: FAIL (`Cannot find module '../lib/reviewPolicy'`).

- [ ] **Step 3: Implement**
  - **`isSameAuthor`:** true when both are present and either their strings are equal or both parse to the same
    finite number.
  - **`isHeadEditorForBook`:** the same three checks `requireHeadEditorFor` makes today: `hasRole(user.role,
    HEAD_EDITOR)`, admin bypass, then `user.books.includes(book)`.
  - **`requireHeadEditorFor`:** calls `isHeadEditorForBook` after resolving the book. Its 401/403/404 answers stay as
    they are.

- [ ] **Step 4: Run the new tests and every existing test of `requireRole`**

Run: `npx vitest run server/__tests__/reviewPolicy.test.js server/__tests__/requireRole.test.js server/__tests__/crossBookAuthz.test.js`
Expected: PASS.

- [ ] **Step 5: Commit** (`feat(review): self-approval policy and a shared head-editor predicate (G1.21/s25)`)

---

### Task 2: The unit view builder, and the GET built from it

**Files:**
- Create: `server/lib/unitView.js`
- Modify: `server/routes/segment-editor.js` (`GET /:book/:chapter/:moduleId`, ~lines 352–495)
- Test: `server/__tests__/unitView.test.js`

**Interfaces:**
- Consumes: `isHeadEditorForBook`, `refusesSelfApproval`, `isSameAuthor` (Task 1); `isEditorWritableBook`
  (`server/lib/editorScope.js`).
- Produces:
  - `buildUnitView(conn, { book, chapter, moduleId, segmentIds, viewer, segments? })` returns
    `{ book, chapter, moduleId, segmentIds, edits, acceptances, suggestions, stats, otherPendingSegments }`.
    - `segmentIds: null` means the whole unit.
    - `segments` is the GET's already-served segments. When omitted, the builder parses read-only and runs
      `annotateServed`.
  - `isApprovable(edit, viewer, book): boolean`.

- [ ] **Step 1: Write the golden test first, on the current code**
  - Plant a fixture unit on a non-study book with fixed `created_at` values:
    - a pending edit by user A;
    - an approved edit;
    - a discussed edit followed by a newer pending edit;
    - an acceptance;
    - a duplicated segment id.
  - Call the GET through `invoke`, strip `approvable` from every edit, and `expect(body).toMatchSnapshot()`.

- [ ] **Step 2: Run it, and confirm it writes the snapshot and passes on the unrefactored GET**

Run: `npx vitest run server/__tests__/unitView.test.js`
Expected: PASS, with `1 snapshot written`.

- [ ] **Step 3: Add the failing builder tests**

```js
it('a touched segment equals its slice of the GET', ...);
// for each covered id: unit.edits[id], unit.acceptances[id], unit.suggestions[id] deep-equal the GET's
it('a duplicated segment id matches the GET', ...);                          // Review Focus 4
it('mints nothing and records no opening', ...);
// served_versions row count and module_openings count unchanged across buildUnitView;
// control: the first GET of a study-book unit by an assigned editor adds them
it("approvable: pending, another author's, head editor of an open book", ...);
it('approvable is false for the viewer\'s own edit in efnafraedi-2e and true in a non-listed book', ...);
it('a covered segment with no edits is absent from unit.edits', ...);
```

Suggestions need a study-book suggestion log. Reuse the setup in `server/__tests__/suggestionWrites.test.js`.

- [ ] **Step 4: Run them, and confirm they fail** (`buildUnitView is not a function`).

- [ ] **Step 5: Implement `buildUnitView`, then rewrite the GET's row half to call it**
  - The builder moves the GET's existing code unchanged: edits grouped and sorted by `isNewer` with `contentSha256`,
    `getModuleStats(book, moduleId, chapter)`, `acceptanceService.getModuleAcceptances`, `otherPendingSegments`, and
    `suggestionView.offeredForModule`.
  - **`approvable`** is true when:
    - `edit.status === 'pending'`;
    - `isHeadEditorForBook(viewer, book)`;
    - `viewer.role === 'admin' || isEditorWritableBook(book)`;
    - `!(refusesSelfApproval(book) && isSameAuthor(edit.editor_id, viewer.id))`.
  - **The GET keeps every serve step in place,** then passes its served `segments` to the builder.

- [ ] **Step 6: Run `unitView.test.js` (snapshot unchanged) and the existing GET tests**

Run: `npx vitest run server/__tests__/unitView.test.js server/__tests__/servedVersionsRoute*.test.js server/__tests__/suggestionView*.test.js`
Expected: PASS, with the snapshot not rewritten.

- [ ] **Step 7: Measure and record the timings in the task report**
  - Time `buildUnitView` for one segment of the real `books/efnafraedi-2e` `m68865` (1,485 segments), on a temp DB.
  - Time the GET handler the same way.
  - If the GET refuses (for example `FABLE_LAYER_MISSING`), report that and the builder's time alone. Do not commit
    the timing script.

- [ ] **Step 8: Commit** (`refactor(editor): one unit-view builder for the GET and action responses (G1.21)`)

---

### Task 3: Checked single approval, and `unit` on every review action

**Files:**
- Modify: `server/services/segmentEditorService.js` (approve, ~lines 501–553)
- Modify: `server/services/researchEmission.js` (`emitReview` ~695, `emitRefused` ~436)
- Modify: `server/routes/segment-editor.js` (`/edit/:editId/approve`, `reject`, `discuss`, `unapprove`,
  `return-to-pending`)
- Test: `server/__tests__/approveChecked.test.js`

**Interfaces:**
- Consumes: Task 1's policy; Task 2's `buildUnitView`.
- Produces:
  - `approvalRefusal(conn, edit, { reviewerId, reviewedEditSha256 })` returns
    `null | 'NOT_PENDING' | 'SELF_APPROVAL' | 'REVIEW_TEXT_CHANGED' | 'SUPERSEDED_BY_NEWER'`.
    - It checks the codes in the Global Constraints order.
    - A missing edit is `NOT_PENDING`.
  - `writeApproval(conn, edit, { reviewerId, reviewerUsername, note })` writes one approval, with no transaction of
    its own.
  - `approveEditChecked(editId, { reviewerId, reviewerUsername, note, reviewedEditSha256 })` returns
    `{ ...after, before }`.
    - It runs in an IMMEDIATE transaction.
    - It throws an `Error` with `.code` set to the refusal code, `.edit` set to the current row, and
      `.currentSha256`.
  - `emitReview(req, eventType, { edit, before, reviewedEditSha256?, via? })`: when `reviewedEditSha256` is
    `undefined`, it reads `req.body` as today. `via` is set only on `edit-approve`.
  - `emitRefused(req, { action, segmentId, refusal, origin?, place? })`.

- [ ] **Step 1: Write the failing tests** (route tests via `invokeChain`, on an `efnafraedi-2e` fixture unit)
  - **Self-approval:**
    - refused 403 `SELF_APPROVAL` for a head editor, and for an admin, with `editor_id` stored as `"99999.0"` and the
      user id `99999`;
    - permitted on a non-listed book;
    - control: another head editor's approval of the same edit succeeds.
  - **Seen text:**
    - a stale hash answers 409 `REVIEW_TEXT_CHANGED`;
    - a missing hash answers 409 `REVIEW_TEXT_CHANGED`;
    - each writes exactly one `write-refused` event, with `action: 'approve'` and the edit's book/chapter/module;
    - control: the matching hash approves, and its `edit-approve` event carries `detail.via === 'row'`.
  - **Order:** an own, stale and already-decided edit answers 400 `Edit is not pending`. An own, stale pending edit
    answers 403.
  - **Responses carry `unit`:** approve, reject, discuss, unapprove and return-to-pending each answer with a `unit`
    covering the edit's segment, deep-equal to that segment's slice of a fresh GET.

- [ ] **Step 2: Run them, and confirm they fail**

Run: `npx vitest run server/__tests__/approveChecked.test.js`
Expected: FAIL (self-approval approves; no `unit` in responses).

- [ ] **Step 3: Implement**
  - Factor `writeApproval` out of `approveEdit`; `approveEdit` keeps its signature and calls it.
  - Add `approvalRefusal` and `approveEditChecked`.
  - **The approve route** calls `approveEditChecked` with `req.body.reviewedEditSha256 ?? null`.
    - On a refusal with code `SELF_APPROVAL` or `REVIEW_TEXT_CHANGED`, it emits `write-refused` (with `place` from
      the edit row) and answers the status from the Global Constraints, with `{ error, code, message, unit }`.
    - On `SUPERSEDED_BY_NEWER`, it emits nothing new and answers 409 as today, adding `unit`.
  - Each of the five routes appends
    `unit: buildUnitView(conn, { book, chapter, moduleId, segmentIds: [edit.segment_id], viewer: req.user })`, using
    the row's place.

- [ ] **Step 4: Run the new tests and the existing review and research tests**

Run: `npx vitest run server/__tests__/approveChecked.test.js server/__tests__/reviewBeforeImages.test.js server/__tests__/researchDeclinerReview.test.js server/__tests__/segmentEditorService.test.js`
Expected: PASS.

- [ ] **Step 5: Commit** (`feat(review): refuse self-approval and approvals of changed text; review actions return their rows (G1.21/s25)`)

---

### Task 4: `unit` on save, accept, revoke and propagate

**Files:**
- Modify: `server/routes/segment-editor.js`:
  - `POST /:book/:chapter/:moduleId/edit` (~603);
  - `/accept` (~1259);
  - `/acceptance/:id/revoke`;
  - `/:book/:chapter/:moduleId/propagate` (~2110).
- Test: `server/__tests__/unitOnWrites.test.js`

**Interfaces:**
- Consumes: Task 2's `buildUnitView`.
- Produces: each success response gains `unit`. Save covers the saved segment. Accept and revoke cover the
  acceptance's segment. Propagate covers its source plus every segment in its `created` list.

- [ ] **Step 1: Write the failing tests:** for each of the four writes, `body.unit` deep-equals the covered segments'
  slice of a fresh GET made right after. Also cover a withdrawing save (text back to the base): `unit.edits[seg]` is
  absent when no edit remains.
- [ ] **Step 2: Run them, and confirm they fail** (`body.unit` undefined).
- [ ] **Step 3: Implement.** Append `unit` after the commit and after the research emission, so the emission order
  does not change. Refusal answers are unchanged.
- [ ] **Step 4: Run the new tests and the existing write tests**

Run: `npx vitest run server/__tests__/unitOnWrites.test.js server/__tests__/segmentEditConflict.test.js server/__tests__/acceptanceService.test.js`
Expected: PASS.

- [ ] **Step 5: Commit** (`feat(editor): writes return the rows they touched (G1.21)`)

---

### Task 5: The unit approval

**Files:**
- Modify: `server/services/segmentEditorService.js` (add `approveEdits`)
- Modify: `server/services/notifications.js` (add `notifyEditsApproved`)
- Modify: `server/routes/segment-editor.js` (new route)
- Test: `server/__tests__/approveEdits.test.js`

**Interfaces:**
- Consumes: `approvalRefusal`, `writeApproval`, `emitReview(..., { reviewedEditSha256, via: 'unit' })`,
  `emitRefused(..., { place })` (Task 3); `buildUnitView` (Task 2).
- Produces:
  - `approveEdits({ book, chapter, moduleId, items, reviewerId, reviewerUsername })` returns
    `{ approved: [{ ...after, before, reviewedEditSha256 }], leftOut: [{ editId, code, echoedSha256, currentSha256 }] }`.
    - It runs in one IMMEDIATE transaction.
    - It throws an `Error` with `code: 'EDIT_OUTSIDE_UNIT'` when an existing edit is not in
      `(book, chapter, moduleId)`.
  - `notifyEditsApproved(edits, reviewerId, reviewerUsername)` sends one notification per distinct `editor_id`, and
    never throws.
  - The route `POST /:book/:chapter/:moduleId/approve-edits` answers `{ approved: [editId], leftOut: [{ editId, code }], unit }`.

- [ ] **Step 1: Write the failing tests**

```js
it('approves the approvable and leaves out the rest, each with its code', ...);
// items: approvable, own (efnafraedi-2e), stale hash, already approved, superseded, withdrawn (deleted)
// → approved: [approvable]; leftOut codes: SELF_APPROVAL, REVIEW_TEXT_CHANGED, NOT_PENDING, SUPERSEDED_BY_NEWER, NOT_PENDING
it('emits one edit-approve per approved edit, with its own hash and via "unit"', ...);
it('emits write-refused for SELF_APPROVAL, REVIEW_TEXT_CHANGED and SUPERSEDED_BY_NEWER, never for NOT_PENDING', ...);
it('writes one segment_edit_approved activity row per approved edit', ...);
it('sends one notification per author', ...);            // two authors, five edits → two notifications
it('400 and nothing written for 0 items, 2001 items, a non-integer id, a duplicate id', ...);
it('400 EDIT_OUTSIDE_UNIT and nothing written for an edit of another unit', ...);
it('accepts only edits of the URL chapter in chapter-metadata', ...);                        // Review Focus 3
it('approves the rest when one item was withdrawn after the list opened', ...);              // Review Focus 1
it('is atomic: a write that throws mid-way leaves every item pending', ...);
it('approves 1,485 items in one request', ...);   // log the duration in the report; no timing assertion
it('carries the closed-book guard', ...);         // the editorScopeCensus test must list the new route
```

- [ ] **Step 2: Run them, and confirm they fail** (404: no such route).
- [ ] **Step 3: Implement**
  - **Route middleware:** `requireAuth`, `validateBookChapter`, `refuseClosedParamBook`,
    `requireHeadEditorFor((req) => req.params.book)`, `validateModule`.
  - **Boundary validation** happens in the route, before the service is called.
  - **After the commit, for each approved edit:**
    - `suggestionView.closeLeftOpen` (exactly as the single route builds its arguments);
    - the activity row;
    - `emitReview(req, 'edit-approve', { edit, before, reviewedEditSha256, via: 'unit' })`;
    - `emitSuggestionLeftOpen`.
  - Then `write-refused` for each left-out item except `NOT_PENDING`, then `notifyEditsApproved`.
  - **`unit` covers every segment** of an existing edit named in `items`.
- [ ] **Step 4: Run the new tests and the census**

Run: `npx vitest run server/__tests__/approveEdits.test.js server/__tests__/editorScopeCensus.test.js`
Expected: PASS.

- [ ] **Step 5: Commit** (`feat(review): approve a unit's waiting edits in one action (s25)`)

---

### Task 6: Yfirlestrar counts only what the reader may approve

**Files:**
- Modify: `server/services/dashboardReadModel.js` (`getModulesWithPendingEdits`, ~255)
- Modify: `server/routes/segment-editor.js` (`GET /review-list`, ~1563)
- Test: `server/__tests__/reviewListApprovable.test.js`

**Interfaces:**
- Consumes: `SELF_APPROVAL_REFUSED_BOOKS`, `isSameAuthor` (Task 1).
- Produces: `getModulesWithPendingEdits({ books, excludeOwnFor })`.
  - `excludeOwnFor: { userId } | null`.
  - When given, a pending edit counts unless its book is listed and its author is the user.
  - The existing callers pass nothing and see no change.

- [ ] **Step 1: Write the failing tests:**
  - a unit holding only head editor A's pending edits in `efnafraedi-2e` is absent from A's list and present in B's;
  - in a non-listed book it is present in A's;
  - a mixed unit's `pendingCount` excludes A's own edits.
- [ ] **Step 2: Run them, and confirm they fail.**
- [ ] **Step 3: Implement.** The route passes `excludeOwnFor: { userId: req.user.id }`. Keep the comparison
  `isSameAuthor`-compatible: filter in JS after the query, or normalise in SQL with a test of `"99999.0"`.
- [ ] **Step 4: Run the new tests, `review-list`'s server tests and `dashboardReadModel` tests.** Expected: PASS.
- [ ] **Step 5: Commit** (`feat(review): Yfirlestrar lists only edits the reader may approve (s25)`)

---

### Task 7: The client's pure rules (`unit-rows.js`)

**Files:**
- Create: `server/public/js/unit-rows.js`. It is dual-loadable (browser global `unitRows` plus CommonJS), in the idiom
  of `segment-save-state.js`.
- Modify: `server/views/segment-editor.html` (a `<script>` before `segment-editor.js`)
- Test: `server/__tests__/unitRows.test.js`

**Interfaces:**
- Produces:
  - `applyUnitPayload(moduleData, unit)` returns `string[]`, the covered segment ids that exist in
    `moduleData.segments`. It mutates `edits`, `acceptances`, each covered segment's `suggestions`, `stats` and
    `otherPendingSegments`. It returns `[]` and changes nothing when `unit.book`, `unit.chapter` or `unit.moduleId`
    differs from `moduleData`'s.
  - `isHandled(moduleData, segmentId)` returns `boolean`: true when the segment has any edit, of any status, or an
    active acceptance (the progress bar's rule).
  - `nextUnhandledAfter(moduleData, segmentId)` returns `string|null`, in document order.
  - `nextApprovableAfter(moduleData, segmentId)` returns `string|null`: the next segment whose `edits[seg][0]` is
    `approvable`. `segmentId` null starts from the top.
  - `reviewBarItems(moduleData, { shownSegmentIds, dirtySegmentIds })` returns
    `{ items: [{ editId, segmentId }], hiddenCount }`.
    - It takes one item per shown, non-dirty segment whose `edits[seg][0].approvable` is true.
    - `hiddenCount` counts such segments that are not shown.

- [ ] **Step 1: Write the failing tests**

```js
it('applies edits, acceptances, suggestions, stats and otherPendingSegments for covered ids', ...);
it('removes edits and acceptance of a covered id the payload leaves out', ...);
it('ignores a payload for another unit', ...);                                         // Review Focus 2
it('handled = any edit (rejected included) or an acceptance', ...);
it('nextUnhandledAfter skips handled rows and returns null at the end', ...);
it('nextApprovableAfter from null finds the first approvable displayed edit', ...);
it('reviewBarItems takes only the displayed edit, skips own (approvable false), dirty and hidden rows', ...);
```

- [ ] **Step 2: Run them, and confirm they fail.**

Run: `npx vitest run server/__tests__/unitRows.test.js`

- [ ] **Step 3: Implement, and add the `<script src="/js/unit-rows.js"></script>` tag** before `segment-editor.js`,
  with a one-line comment as its neighbours have.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** (`feat(editor): pure rules for rows in place and the review bar (G1.21/s25)`)

---

### Task 8: The editor applies `unit` instead of reloading; Ctrl+Enter saves and opens the next row

**Files:**
- Modify: `server/public/js/segment-editor.js`
  - accept success ~2748, revoke ~2809, save success ~3202, propagate ~3346;
  - `reviewEdit` ~3373, `unapproveEdit` ~3505, `reopenEdit` ~3520;
  - the keyboard handler ~4976.
- Test: covered by Task 10's E2E. The values come from Task 7's tested functions.

**Interfaces:**
- Consumes: `unitRows.applyUnitPayload`, `unitRows.nextUnhandledAfter` (Task 7); `unit` on every response (Tasks 3
  and 4).
- Produces:
  - `applyUnit(unit)` (module-local): runs `applyUnitPayload`, then `rerenderRows(ids)`, `renderStats()`,
    `renderProgress()` and `schedulePanelRefresh()`.
  - `rerenderRows(ids)`: for each id whose row is in the DOM and is not a live (dirty or held) row, it replaces the
    `tr` with `renderSegmentRow(seg)`, keeping its place (plan ruling 5).
  - `schedulePanelRefresh()`: debounced, it runs `loadTermData`, `loadRepetitions`, and for a head editor
    `showReviewSummary` and `loadApplyStatus`, each with its existing stale-module guard.

- [ ] **Step 1: Replace each listed `reloadIfOpen`/`loadModule` success call** with
  `if (openUnit() === unit && body.unit) applyUnit(body.unit)`. Leave the refusal, conflict, parked-save and
  version-restore reloads as they are. A response without `unit` (an older server mid-deploy) still reloads.
- [ ] **Step 2: Ctrl+Enter in an edit box**
  - It awaits the save, then opens the next unhandled row: `openEditPanel(next, { focus: true })`.
  - On any failure, it does not advance.
  - Ctrl+Shift+Enter is unchanged.
- [ ] **Step 3: Check by hand on a local server**
  - Run `npm run server:dev` and open a unit with the browser's network tab.
  - A save, an accept and a review action make no `GET /api/segment-editor/<book>/<chapter>/<module>`.
  - The counters update.
- [ ] **Step 4: Run `npm test`, `npm run lint` and `npm run format:check`.** Expected: all pass.
- [ ] **Step 5: Commit** (`feat(editor): rows update in place; Ctrl+Enter saves and opens the next row (G1.21)`)

---

### Task 9: The review bar, ✓ by `approvable`, and the reviewer's Ctrl+Enter

**Files:**
- Modify: `server/public/js/segment-editor.js`:
  - the row's review actions in `renderSegmentRow` (~2446);
  - a new `renderReviewBar()`, called from `renderModule` and from `applyUnit`;
  - the keyboard handler.
- Modify: `server/views/segment-editor.html` (the bar's container above the table)
- Modify: `server/public/js/ui-strings.js` (the bar's strings)

**Interfaces:**
- Consumes: `unitRows.reviewBarItems`, `unitRows.nextApprovableAfter` (Task 7); `reviewedEditSha256For(editId)` (the
  existing function); the route `POST …/approve-edits` (Task 5).

- [ ] **Step 1: The ✓ button.** Draw ✓ only when `latestEdit.approvable`. A pending edit in a listed book whose ✓
  is absent because the viewer wrote it shows a short note: another head editor approves it. Reject, discuss, reopen
  and unapprove are unchanged.
- [ ] **Step 2: `renderReviewBar()`**
  - Hidden when `reviewBarItems(...).items` is empty.
  - Otherwise it shows the count, `hiddenCount` when it is above 0, and the button "Samþykkja allar N".
  - The shown ids are the rows in `#segments-body`; the dirty ids are `dirtyEdits` plus held drafts.
- [ ] **Step 3: The button**
  - It asks one `confirm`, then sends `{ items: items.map(i => ({ editId: i.editId, reviewedEditSha256: reviewedEditSha256For(i.editId) })) }`.
  - It runs `applyUnit(body.unit)` and shows a toast with the approved count and each left-out reason, with a string
    per code.
  - It disables the button while in flight.
- [ ] **Step 4: Ctrl+Enter outside an edit box,** when `nextApprovableAfter(moduleData, cursorSegmentId)` is not
  null: move `cursorSegmentId` there and `paintCursor()`. Nothing is approved.
- [ ] **Step 5: Check by hand on the local server**
  - Log in as two head editors (two browser profiles), with A's edits in a unit.
  - B sees the bar and ✓.
  - B sends one row back, then approves the rest; the rows read approved without a GET.
- [ ] **Step 6: Run `npm test`, `npm run lint` and `npm run format:check`.**
- [ ] **Step 7: Commit** (`feat(review): the unit review bar in the editor (s25)`)

---

### Task 10: E2E, and the 2026-11-03 spec amendment

**Files:**
- Create: `server/e2e/unit-review.spec.js`
- Modify: `docs/superpowers/specs/2026-11-03-served-version-and-event-log-design.md` (a `✏️ AMENDED 2026-11-28`
  block)

**Interfaces:**
- Consumes: `loginAs(page, 'head-editor', userId, { username })` (`server/e2e/helpers/auth.js`); the
  `__e2e-fixture__` book. Use a module no other spec writes, and per-run ids as `review-cycle.spec.js` does.

- [ ] **Step 1: Write the specs**

```js
test('save, accept and approve make no unit GET; opening the unit makes one', ...);
// page.on('request') records GETs matching /api/segment-editor/__e2e-fixture__/1/<module>$; control: exactly 1 after open
test('B sends one row back and approves the rest in one action', ...);
// A (99990) saves three edits; B (99991) opens ?view=reviews; 💬 on one; "Samþykkja allar 2";
// both rows read approved, stay on screen under the pending filter (Review Focus 5), the third reads in discussion
test("an edit A re-saves after B's list opened is left out and shows A's new text", ...);
test('Ctrl+Enter in a box saves and focuses the next unhandled row; outside a box it moves B to the next approvable edit', ...);
```

- [ ] **Step 2: Run them**

Run: `cd server && npx playwright test e2e/unit-review.spec.js`
Expected: PASS. Then run `cd server && npm run test:e2e` for the whole suite. Expected: PASS.

- [ ] **Step 3: Write the amendment block** in the 2026-11-03 spec, at the review-row line that reads *"a mismatch
  is flagged, never refused"*. It records:
  - approvals on changed text are refused (with the decision record's path);
  - `edit-approve`'s `detail.via`;
  - `write-refused` with `action: 'approve'`.

  Reject and discuss stay flagged. Do not edit the original line.
- [ ] **Step 4: Commit** (`test(e2e): rows in place and the unit review; docs: amend the event-log spec (G1.21/s25)`)

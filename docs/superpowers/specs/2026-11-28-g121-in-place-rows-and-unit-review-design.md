# G1.21 + s25: rows that update in place, and the unit review — design

- **Date:** 2026-11-28
- **Status of this design:** written 2026-11-28, awaiting [USER]'s approval
- **Status of the work:** the active register's newest ⏩ RESUME entry, never this file
- **Owner of the decision it implements:**
  [`docs/decisions/2026-11-28-one-sign-off-per-unit-head-editors-own-terms.md`](../../decisions/2026-11-28-one-sign-off-per-unit-head-editors-own-terms.md)
- **Plan rows:** Skerfur plan §3.1 G1.21 ("The measured task, stable"); the "Conditional on SD4 (b)" list (self-approval
  refusal); the bulk-approve line moved into the editing gate on 2026-11-28 (dashboard s25)
- **Amends:** [`2026-11-03-served-version-and-event-log-design.md`](2026-11-03-served-version-and-event-log-design.md)
  in two places (§9 below)

## 1. Intent

Two things must be true before the first chemistry unit opens, because B1 measures the editing task and a change
after that point is a confound in its data (plan §1; the G1.21 row):

1. **Editing is not slowed by the screen.** Today every save and every acceptance reloads the whole unit: 4 requests,
   6 for a head editor, on a median unit of 108 segments (largest 1,485). Every review action reloads it too.
2. **Review works the way [USER] decided on 2026-11-28.**
   - A head editor who did not write an edit approves it.
   - A unit's waiting edits are approved together, in one action, after the exceptions are sent back.
   - An approval is always of the text the reviewer saw.

Both change the same screen and the same rows, so they are designed and built together, as one change to the measured
task.

## 2. Goals, non-goals, anti-goals

**Goals**
- Save, accept, revoke, propagate, approve, reject, discuss, unapprove, reopen and the unit approval each update only
  the rows they touched, plus the unit's counters, with **one blocking request per action**.
- Ctrl+Enter in an edit box saves and opens the next unhandled row; outside an edit box, a reviewer's Ctrl+Enter moves
  to the next edit they can approve.
- A head editor can approve every waiting edit in a unit that someone else wrote, in one action, from the editor.
- Self-approval is refused, keyed on who wrote the edit, in the chemistry book, for admins too.
- An approval of text that changed after the reviewer saw it is refused and recorded, in single and unit approvals
  alike.
- Yfirlestrar lists only units holding edits the reader may approve.

**Non-goals**
- **Writing approved edits into the faithful files.** The apply step stays separate and stays on hold under §C203.
- **Live updates from other people.** A reviewer's decision does not appear on the owner's open screen until the owner
  reopens the unit; the owner is already notified of every decision. Today's reload-on-every-save showed other
  people's changes only as a side effect.
- **A unit status.** "Merkja sem lokið" stays a recorded moment (§C222). Nothing waits on it, and no list shows it
  ([USER] 2026-11-14, 2026-11-17, and again 2026-11-28).
- **Changes to how terminology is decided.** Head editors' term decisions go through the book glossary layer, which is
  untouched here.
- **The localization tier** (`localizationReviewService`, `/loc-edit/...`). It is a separate flow with its own routes.

**Anti-goals: it fails even if it works**
- **The browser keeping its own copy of the server's rules.** If the client works out an edit's status, a segment's
  latest edit, the counters or what a reviewer may approve, it will drift from the server. Rows come from the server,
  built by the same code as the unit view.
- **An approval of text nobody looked at.** The unit approval approves only the rows on screen, and only the text
  those rows showed.
- **A bulk approval that records less than single approvals.** Every edit it approves gets the same side effects and
  the same research event a single approval gives it.
- **The unit view's serve steps run from an action.** The unit GET mints served versions, can record a study unit's
  opening and emits `module-opened`. An action response must do none of these.

## 3. What exists today (measured 2026-11-28)

**Server**
- `GET /:book/:chapter/:moduleId` (`server/routes/segment-editor.js`) is a serve:
  - `servedVersions.recordServe` mints served versions;
  - `moduleOpenings.openOnServe` may record a study unit's opening and answer 503;
  - it emits `module-opened` and applies Fable flags.

  It then builds what the rows need:
  - `edits` grouped by segment, sorted newest first by `isNewer`, each with a computed `contentSha256`;
  - `stats` (`getModuleStats`);
  - `acceptances` keyed by segment;
  - `otherPendingSegments`;
  - each segment's `suggestions` (`suggestionView.offeredForModule`, which reads the edits);
  - `myLastDoneAt`.
- The save route returns the G1.1 echo fields: `baseSha256`, `displayedEditId`, `displayedEditSha256`. The accept
  route returns the acceptance result.
- `approveEdit` (`server/services/segmentEditorService.js`) permits self-approval. Its comment says so, and the route
  admits head editors and admins via `requireHeadEditorFor`.
- Per approval, the approve route:
  - closes the suggestion groups the edit did not take (`suggestionView.closeLeftOpen`);
  - writes a `segment_edit_approved` activity row;
  - notifies the edit's author (`notifyDecision`);
  - emits `edit-approve` and `suggestion-left-open`.
- `reviewedEditSha256` is sent by the client on approve, reject and discuss. It is **only recorded** (research event
  `detail.mismatch`), never checked. The 2026-11-03 spec chose "flagged, never refused" and left refusing to SD4.
- A pending edit's text can change under the same edit id: a re-save by its author updates the row (`outcome:
  'updated'`).
- `editor_id` is a TEXT column that may hold `"99999.0"` where the user id is `99999`. `deleteSegmentEdit` compares
  loosely (`!=`) for that reason.
- `dashboardReadModel.getModulesWithPendingEdits` counts every pending edit, the reader's own included.
- The research vocabularies are closed (`server/lib/researchVocabulary.js`). `write-refused` takes an `action` string.
  An event's `detail` is stored through `filterDetail`, which strips only text keys.

**Client** (`server/public/js/segment-editor.js`, about 5,200 lines)
- `reloadIfOpen` and `loadModule(..., {force: true})` are called after a successful accept, revoke, save, propagate,
  review action, unapprove and reopen. They are also called after save and accept refusals, a parked save, and a
  version restore.
- `applySaveEcho` already writes a save's echo fields onto the row; its comment names G1.21.
- `renderStats` and `renderProgress` read `moduleData`. `renderSegments` leaves a row with a dirty pane alone (ED-03).
- Ctrl+Shift+Enter is accept-and-advance over virgin MT rows (`isKeyboardAcceptTarget`). Ctrl+Enter only clicks Save.
- `?view=reviews` filters the unit to pending edits. Every edited row shows a word diff (`renderInlineDiff`).
- The client knows the user's global role and username, but not their user id or their book-scoped head-editor
  status.

## 4. Approaches considered

1. **Review inside the editor, any time (picked by [USER], 2026-11-28).** A review bar on the editor's
   pending-filtered view, the existing row buttons for exceptions, and one unit-approval button. Every action updates
   its rows in place.
   - For it: one screen the team knows (English, word diff, term highlights, rendered math, discussion threads). The
     in-place work serves editing and review alike.
   - Against it: more code in an already large file.
2. **A separate review page.** A slim per-unit diff list with one approve button. Rejected:
   - it needs a second renderer for segment text (markers, math, figures);
   - fixing a segment means switching to the editor;
   - the in-place work would help only editing.
3. **"Done" as a state the review waits for.** Rejected: it reverses the §C222 rulings and needs the closing rule
   [USER] turned down. No deliverable needs it: SD8 completeness and B1's final text come from segment data.

[USER] also declined showing the owner's last "Merkja sem lokið" on Yfirlestrar.

## 5. Rows from one place: the unit view builder

**Decision.** Extract the row-building half of the unit GET into a server module, used by the GET and by every action
response. The GET keeps its serve steps, then calls the builder for the whole unit. An action calls it for the
segments it touched.

**Interface** (in a new `server/lib/unitView.js`; the builder names the exact signature):
- **in:** `conn`, `{ book, chapter, moduleId, segmentIds | 'all', viewer }`
- **out:** `{ rows, stats, otherPendingSegments }`
  - `rows` is keyed by segment id; each row is `{ edits, acceptance, suggestions }`.
  - `edits` keeps today's sort and today's `contentSha256`, and adds `approvable` (§6).
  - `acceptance` is the segment's active acceptance or `null`; `suggestions` is as `offeredForModule` builds it, or
    absent.

**Rules**
- **The GET's response must not change shape**, except for the added `approvable` field on each edit. A golden test
  pins it: the unit GET response on a fixture, before and after the refactor, equal apart from `approvable`.
- **No serve steps in the builder:** no `recordServe`, no `openOnServe`, no `module-opened`, no Fable flags. Fable
  flags are fixed at the opening and are not changed by an edit, so a row update leaves them as the client holds them.
- **Suggestions need each segment's `occurrence` and `baseSha256`** (`staticGroupsFor` compares the base with the
  suggestion log). Get both from `servedVersions.annotateServed` on a read-only parse
  (`segmentParser.loadModuleForEditing`). It is pure: it returns the rows `recordServe` would mint, and the builder
  discards them.
- **What is recomputed.** `stats` and `otherPendingSegments` are recomputed for the whole unit on every action. Both
  are SQL aggregates over the unit's edits, as in the GET today. Suggestions are computed only for the touched
  segments.
- **Measure it.** Time one save on the largest unit (`m68865`, 1,485 segments) and report it beside the time of
  today's reload on that unit. *(Claude's call: no incremental form unless that measurement asks for one.)*
- **`approvable` appears only in the unit GET and in `unit`.** No other endpoint carries it.
- **Every action response that succeeds carries the builder's output** for the segments the action touched, under
  the key `unit`. A propagation touches its source plus every segment it created an edit in (`pr.created`).

**On the client**, one function applies `unit`:
- writes each row's `edits`, `acceptance` and `suggestions` into `moduleData`;
- replaces `stats` and `otherPendingSegments`;
- re-renders each touched row with the existing `renderSegmentRow`, leaving a row with a dirty pane alone (ED-03);
- calls `renderStats` and `renderProgress`.

**Side panels refresh in the background**, debounced to once after a burst of actions: term data, repetitions, and for
a head editor the review summary and apply status. Each keeps today's guard against a module switch mid-request.

**What keeps reloading:** refusals and conflicts on save and accept, a parked save, and a version restore. These paths
change what the editor must see in ways the row alone cannot carry, and they are rare.

## 6. Who may approve

**The rule ([USER] 2026-11-28).** An edit may be approved by a head editor of its book, or an admin, **who did not
write it**. It is keyed on the edit's author (`edit.editor_id`), never on who owns the chapter.
- Head editors may edit anywhere in their book, so a chapter-owner rule would either let a head editor approve their
  own edit in someone else's chapter, or leave an edit nobody can approve.
- **Consequence:** a reviewer who fixes a segment instead of sending it back creates their own pending edit, and that
  edit needs another head editor.

**Where it applies.** The rule applies in the books listed in `SELF_APPROVAL_REFUSED_BOOKS`, a frozen array in a new
`server/lib/reviewPolicy.js`, with a test. *(Claude's call)*
- **Why a constant, not a `book_settings` column.** The workflow is locked for the study, so a change to who may
  approve should be a reviewed code change, not a toggle that can flip mid-study.
- **The test asserts the list contains every `STUDY_BOOKS` entry.** The study's workflow requires the refusal, and
  today the list is exactly `['efnafraedi-2e']`.
- In a book not on the list (one head editor), self-approval stays permitted as today.

**Same-author comparison.** One helper, `isSameAuthor(editorId, userId)`, used everywhere the rule is checked. It must
treat `"99999.0"` and `99999` as the same person. A strict string compare would fail **open**, allowing
self-approval. Its test covers the numeric-string forms and a non-numeric provider id.

**Enforced on the server, drawn from the server.**
- The approve route and the unit approval both refuse a self-authored edit in a listed book: `403`, code
  `SELF_APPROVAL`.
- **One head-editor predicate.** Extract `isHeadEditorForBook(user, book)` from `requireHeadEditorFor`
  (`server/middleware/requireRole.js`): true when the role is at least head editor and the user is an admin or the
  book is in `user.books`. The middleware calls the predicate, so the route's refusal and the `approvable` flag cannot
  disagree.
- The builder sets `approvable: true` on an edit when every one of these holds:
  - it is `pending`;
  - `isHeadEditorForBook(viewer, book)` is true;
  - the book is open;
  - the self-approval rule allows it.
- The client shows ✓ and counts an edit in the review bar **only** when `approvable` is true. It never infers this
  from the role.

**Scope.** Only *approve* is refused. Reject and discuss of one's own edit stay as today. *(Claude's call: approval is
the act that makes text count as reviewed; reject and discuss of one's own edit amount to withdrawing or asking.)*

## 7. An approval is of the text the reviewer saw

**The rule ([USER] 2026-11-28, as SD4's decision that the 2026-11-03 spec deferred to).**
- **The check.** An approval carries a `reviewedEditSha256` for the specific edit being approved. The server compares
  it with the sha256 of that edit's current `edited_content`, inside the write transaction.
- **Where the hash comes from.** It is read from the row's rendered attributes, and only when that row displays that
  edit, as `reviewedEditSha256For` does today. It is never read from `moduleData`. If the row displays a different
  edit, the hash is null and the approval is refused, so "the text the reviewer saw" is the row as drawn.
- **On a mismatch or missing hash,** the edit is not approved:
  - a single approval answers `409`, code `REVIEW_TEXT_CHANGED`, with `unit` carrying the edit's current row, so the
    reviewer now sees the new text;
  - a unit approval leaves that edit out (§8).
- **Where it applies.** All books: only the segment editor calls this route, and it always sends the field.
  *(Claude's call)*
- **Recorded as a refusal**, as refused saves are (decision 49): a `write-refused` event with `action: 'approve'`, the
  echoed hash and the current hash.
- Reject and discuss keep today's flag-only behaviour (§6's scope).

## 8. The unit approval

**Route:** `POST /:book/:chapter/:moduleId/approve-edits`. Middleware as the single approve route, with the book taken
from the URL: `requireAuth`, `validateBookChapter`, the closed-book refusal, `requireHeadEditorFor` (from the params)
and `validateModule`.

**Body:** `{ items: [{ editId, reviewedEditSha256 }, ...] }`. Validated at the boundary:
- 1 to 2,000 items. The largest chemistry unit has 1,485 segments.
- Integer ids, no duplicates.
- Every edit must belong to this book, chapter and module. Otherwise `400` and nothing is written.

**One transaction** (`IMMEDIATE`) decides and writes every item. An item is approved when all of these hold:
- it is `pending`;
- it is not self-authored in a listed book;
- its hash matches;
- no newer approved edit outranks it (today's `SUPERSEDED_BY_NEWER` guard).

Otherwise it is left out with the first code that applies, checked in this order: `NOT_PENDING`, `SELF_APPROVAL`,
`REVIEW_TEXT_CHANGED`, `SUPERSEDED_BY_NEWER`. The single approve route checks in the same order. *(Claude's call)*
The approved rows are written exactly as `approveEdit` writes one row. Factor that write out rather than copying it.

**The transaction holds only the status writes.** Every after-commit step below runs outside it, so other editors'
saves are blocked only for those writes. Measure a 1,485-item request and report its time. *(Claude's call: one
transaction and no batching unless that measurement asks for it.)*

**No opening gate.** The unit approval has none, exactly like the single approve route today. This design does not
change when a study unit counts as opened.

**After the commit, for each approved edit,** everything a single approval does today, each step never-throw:
- `closeLeftOpen`;
- a `segment_edit_approved` activity row, one per edit. *(Claude's call: the feed and the status page's figures then
  read a unit approval exactly as the same approvals made one by one; no new activity type.)*
- `edit-approve`, with that item's own hash (§9);
- `suggestion-left-open`.

Also after the commit:
- each left-out item with a code other than `NOT_PENDING` gets a `write-refused` event (§7). `NOT_PENDING` means
  someone decided it already, which is not a refusal;
- **one notification per author**, saying how many of their edits in the unit were approved, instead of one per edit.
  *(Claude's call; the builder adds the batch variant beside `notifyEditDecision`.)*

**Response:** `{ approved: [editId...], leftOut: [{ editId, code }...], unit }`. `unit` carries every segment named in
the request, so left-out rows show their current state.

## 9. Research events: two amendments to the 2026-11-03 spec

The served-version and event-log spec gets a dated `✏️ AMENDED 2026-11-28` block recording both. The builder writes
it.

1. **Approvals on changed text are refused, not flagged** (§7). The spec's line *"a mismatch is flagged, never
   refused"* was Claude's call pending SD4. SD4 as adapted on 2026-11-28 now refuses approvals. Reject and discuss
   stay flagged.
2. **`edit-approve` gains `detail.via`:** `'row'` for the single approve, `'unit'` for the unit approval. Process
   facts belong in the data, not inferred later from timestamps (CLAUDE.md § Purpose). *(Claude's call)*
   - It is a value, not a vocabulary entry, so `researchVocabulary.js` does not change.
   - The emitter takes the hash and `via` as arguments instead of reading `req.body`. The single route passes them
     from its body, the unit route per item.

No event type is added and none is removed. `researchLog` is not changed. If the build has to touch `researchLog` or
the capture path, run `verify-research-withdrawal`.

## 10. The screen

**The review bar** appears above the table when the open unit has at least one `approvable` edit:

```
┌────────────────────────────────────────────────────────────────────────┐
│ Yfirlestur: 12 breytingar eftir aðra bíða (3 faldar af síu)            │
│                                                 [ Samþykkja allar 12 ] │
└────────────────────────────────────────────────────────────────────────┘
  EN …      | served → edited (word diff)                   |  ✓  ✗  💬
```

- **Rows it counts.** Only rows that are currently shown, hold an `approvable` edit and have no dirty pane. Rows the
  filter hides are not approved, and are counted separately in the bar's text. A row with a dirty pane is not counted
  or sent either: the reviewer is typing there, so the pending edit is not what is on screen. *(Claude's call)*
- **A row with a dirty pane** still has its data updated when `unit` arrives, but it is not re-rendered (ED-03). Its
  rendered hash therefore stays as drawn, and §7's check catches any difference.
- **Pressing the button** asks one confirmation. It then sends every counted edit with its row's `reviewedEditSha256`,
  applies `unit`, and shows a toast: how many were approved, and why any were left out (the text changed; already
  decided).
- **Exceptions first.** The reviewer sends rows back with the existing row buttons before pressing: 💬 asks for a note
  and starts the discussion thread, ✗ rejects. Each of these now updates its row in place, so the bar's count falls
  as they go.
- **The ✓ button** stays on each `approvable` row. A self-authored pending edit in a listed book shows no ✓, but a
  short note that another head editor approves it.
- **Ctrl+Enter.** In an edit box, it saves, then opens the next unhandled row and focuses its box. Unhandled means the
  progress bar's rule: no edit, no acceptance. Outside an edit box, for a viewer with `approvable` edits, it moves the
  cursor to the next approvable edit and scrolls to it, without approving anything. Ctrl+Shift+Enter is unchanged.

**Yfirlestrar** (`GET /review-list`) counts per unit only the pending edits the reader may approve: not their own
where the book is listed. A unit whose waiting edits are all the reader's own drops out. Book scoping stays as today.

## 11. Constraints

- **Module systems.** `server/` is CommonJS. Test files use `import` for vitest and `createRequire` for server
  modules, as in `server/__tests__/importConcepts.test.js`.
- **Never-throw.** Every research emission stays never-throw, and a failed emission never changes a response.
- **The measured task.** UI copy is Icelandic, roles only, no names. Nothing reads the research database; tests use
  their own temporary DB.
- **Verification is two jobs.** `npm test` does not run Playwright: the E2E specs run in their own CI job. CI also
  runs `npm run format:check`.
- **Existing E2E specs that approve their own edit in `efnafraedi-2e`** (for example `review-cycle.spec.js`,
  `review-list.spec.js`) need a second head-editor fixture. Changing what they test is not the fix.
  - First check whether the E2E seed already has a second book-scoped head editor.
  - A head editor's book access is not a chapter assignment, so the assign gate (G1.13) is not involved. If the
    seeding has to touch assignments, run `verify-assign-gate`.
- **Do not reuse `POST /reviews/:reviewId/complete`.** It auto-applies, and applies are held.
- **Server-side save and accept logic is unchanged.** Only their responses gain `unit`. If the build touches
  `tools/lib/mt-lock.cjs` or the first-save lock hook, run `verify-mt-lock`.

## 12. Tests that prove it

Each pairs a null with a control, per CLAUDE.md.

**Server (vitest)**
- **The GET is unchanged:** the golden response on a fixture, before and after the refactor, equal apart from
  `approvable`.
- **Rows from one place:** after a save, the save response's `unit.rows[seg]` deep-equals that segment's row in a
  fresh GET. The same holds after accept, revoke, propagate and each review action.
- **No serve from an action:** a save, an approve and a unit approval add no `served_versions` row, no opening and no
  `module-opened` event. Control: the first GET of a study unit adds them.
- **Self-approval:**
  - refused for a head editor and for an admin, with the id stored as `"99999.0"` and sent as `99999`;
  - permitted in a book not on the list.
  - `SELF_APPROVAL_REFUSED_BOOKS` contains every `STUDY_BOOKS` entry.
- **Seen text:**
  - an approval with a stale hash, and one with no hash, answers `409 REVIEW_TEXT_CHANGED` and writes one
    `write-refused` event;
  - control: the matching hash approves.
- **Unit approval:** a request mixing approvable, own, stale, already-decided and superseded edits. Assert:
  - the approved set, and each left-out code;
  - one `edit-approve` per approved edit, with that item's hash and `via: 'unit'`;
  - one notification per author;
  - one activity row per approved edit.
- **Unit approval boundary:**
  - 2,001 items, a duplicate id, or an edit from another unit, each answers `400` and writes nothing;
  - the approvals are atomic: a forced failure mid-transaction leaves every item `pending`.
- **Yfirlestrar:** a unit holding only the reader's own pending edits in a listed book is absent. Control: present for
  the other head editor.

**Client and E2E (Playwright)**
- **In place:** after a save, an accept and an approve, no request reaches `GET /api/segment-editor/:book/:chapter/:moduleId`.
  Control: opening the unit makes exactly that request. The counters and the row show the new state.
- **Two head editors:**
  - head editor A's edits show ✓ to head editor B, not to A;
  - B sends one row back with 💬, presses "Samþykkja allar", and every other shown row reads approved without a
    reload;
  - the sent-back row stays in discussion.
- **Changed text:** while B's list is open, A re-saves one edit. B's unit approval leaves that one out, its row shows
  A's new text, and the toast says why.
- **Ctrl+Enter:** in a box, it saves and focuses the next unhandled row's box. Outside a box, for B, it moves the
  cursor to the next approvable edit and approves nothing.

## 13. Left to the builder

- Exact signatures, the module split inside `unitView.js`, and how `occurrence` is shared (§5).
- The debounce interval for side-panel refreshes, and which panels each action needs refreshed.
- The Icelandic wording of the bar, the toasts, the ✓-less note and the batch notification. [USER] reads them in the
  PR.
- The amendment block's wording in the 2026-11-03 spec (§9).
- Splitting the work into tasks and pull requests. All of it must be deployed before the first unit opens.

## 14. Calls, and who made them

**[USER], 2026-11-28**
- approach 1;
- no "done" column on Yfirlestrar;
- refusal keyed on who wrote the edit;
- edits whose text changed since the list opened are left out;
- rows update in place.

**Claude's calls, marked in the text for checking**
- a code constant for the refusal books, tested against `STUDY_BOOKS` (§6);
- only approve is refused for one's own edit (§6);
- the seen-text check applies to single approvals and in all books (§7);
- one activity row per approved edit (§8);
- one notification per author per unit approval (§8);
- `detail.via` on `edit-approve` (§9).

**Added after the builder check (2026-11-28), also Claude's calls**
- `stats` and `otherPendingSegments` recomputed unit-wide on each action, timed on `m68865` (§5);
- the order in which left-out codes are checked (§8);
- one transaction for the unit approval, timed at 1,485 items (§8);
- rows with a dirty pane excluded from the review bar (§10).

**The builder check's other questions, answered from the code**
- `occurrence` comes from the pure `annotateServed` (§5);
- one shared `isHeadEditorForBook` predicate (§6);
- the hash is of the specific edit, read from the row as drawn (§7);
- no opening gate, matching the single approve (§8);
- `approvable` appears only in the unit payloads (§5);
- E2E fixtures (§11).

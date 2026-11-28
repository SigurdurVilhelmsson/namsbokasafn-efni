# G1.21 + s25 build — controller rulings and deferred review findings

> **FROZEN EVIDENCE — banner-dated 2026-11-28.** Extracted by script, verbatim, from the subagent-driven build's
> git-ignored ledger at the end of the build, so that committed code comments and test titles citing
> "ruling P<n>" or "final review, minor <n>" keep pointing at something. Local paths were shortened, and one quoted
> phrase that named the funding programme in prose was rephrased (public-repo rule). This file is evidence, never
> status: open work lives in the active register in `docs/plans/`.

- **Spec:** [2026-11-28-g121-in-place-rows-and-unit-review-design.md](2026-11-28-g121-in-place-rows-and-unit-review-design.md)
- **Plan:** [../plans/2026-11-28-g121-in-place-rows-and-unit-review.md](../plans/2026-11-28-g121-in-place-rows-and-unit-review.md) — "plan ruling <n>" in code refers to the plan's own "Plan rulings" section.
- **Decision:** [../../decisions/2026-11-28-one-sign-off-per-unit-head-editors-own-terms.md](../../decisions/2026-11-28-one-sign-off-per-unit-head-editors-own-terms.md)
- **Numbering:** P1–P19 are the build controller's rulings, in the order made. "Final review, minor <n>" refers to the
  numbered Minors of the final whole-branch review, listed (1–8, in order) in the fix-wave entry below. "Task <n>: minor
  (deferred)" lines are task-review findings the final review triaged as can-wait.

## Rulings P1–P19

- Ruling P1: `buildUnitView` returns `chapter` as a Number (as the GET's `data.chapter`), and `applyUnitPayload` compares
  book/chapter/moduleId by `String(a) === String(b)` — a silent mismatch would drop every in-place update and fall back to
  nothing (the response has `unit`, so no reload) — cost if wrong: rows never update in place, caught by T10 E2E.
- Ruling P2: T8/T9 call `unitRows.nextUnhandledAfter` / `unitRows.nextApprovableAfter` by their namespace; the existing local
  `nextUnhandledAfter` (Ctrl+Shift+Enter's keyboard-accept stream) stays unchanged — two rules, two names — cost if wrong:
  Ctrl+Enter skips rows the progress bar counts as unhandled.
- Ruling P3: T8 and T9 ship without unit tests (plan mandates it: DOM code, values tested in T7); their reviewers judge the wiring
  by reading, and T10's E2E is their executable test — cost if wrong: a wiring defect surfaces only at T10.
- Ruling P4: T2's implementer runs the real neighbours found by grep (tests that call the unit GET handler, `servedVersions*`,
  `suggestionView*`) instead of the plan's non-matching glob — cost if wrong: a GET regression is caught later by the full suite.
- Ruling P5: T5's atomicity test injects the fault with a temporary SQLite trigger that RAISE(ABORT)s on the Nth approval UPDATE
  (no production seam) — cost if wrong: none to production code.
- Ruling P6: implementers run focused tests + lint + format:check only; the controller runs the full `npm test` at checkpoints
  (baseline, after T2, after T5, after T9, final) — two concurrent full suites on one box skew results and fill /tmp — cost if
  wrong: a cross-file regression surfaces at the next checkpoint instead of in its own task.
  - Ruling P7: Important #1 (throwable reads moved after openOnServe's commit → an opening + module-opened recorded for a serve
    that answered 500) is FIXED, not accepted — the spec's binding line is "the GET's response is unchanged"; "keeps its serve
    steps, then calls the builder" forbids serve steps in the builder, it does not mandate moving throwable reads past the
    commit. The pre-refactor invariant (only never-throw steps between the opening's commit and the response) is restored by
    splitting the builder: rows (edits/stats/acceptances/otherPending) BEFORE openOnServe, reusing the GET's one raw edits
    read; suggestions (never-throw) AFTER. buildUnitView's signature for actions is unchanged — cost if wrong: one extra
    exported helper in unitView.js.
  - Ruling P8: concern 1 (server/e2e/review-cycle.spec.js and editor-workflow.spec.js approve without reviewedEditSha256 →
    now 409) is carried into Task 10: send sha256(editedContent) / ourEdit.contentSha256, and T10 runs the WHOLE E2E suite —
    cost if wrong: E2E red until T10.
  - Ruling P9: concern 5 — plan conflict (T3 step: single-route SUPERSEDED_BY_NEWER "emits nothing new" vs Global
    Constraints: "a left-out or refused approval emits write-refused … except NOT_PENDING"). Global constraint wins
    (decision 49: refusals are logged; the same refusal must be recorded alike on both routes for B1) → the single route
    also emits write-refused for SUPERSEDED_BY_NEWER. Sent to the implementer before review — cost if wrong: one extra
    refusal event per superseded single approval.
  - Ruling P10: ⚠️ unitForEdit leaves `unit` out when the builder fails (beyond the brief's literal `unit: buildUnitView(…)`):
    ACCEPTED — post-commit steps must never turn a committed act into an error (spec §8); Task 8 Step 1 already says a
    response without `unit` reloads — cost if wrong: an editor occasionally sees a reload instead of an in-place update.
  - Ruling P11: ⚠️ NO_CLIENT on an approve refusal: ACCEPTED (consistent with emitReview, decision 53).
  - Ruling P12: propagate's `unit` covers the source plus only the created segments in the SOURCE'S OWN module (brief said
    "every segment in its created list") — a unit view is one module's, and rows in other modules are not on the editor's
    screen; T8 applies it as-is — cost if wrong: none for the open unit; other units refresh when opened.
  - Ruling P13 (carried into T9): a left-out item whose segment is not covered by the response's unit.segmentIds (a withdrawn
    edit: the server no longer knows its segment) makes the client fall back to a full reload of the unit — rare, and always
    correct — cost if wrong: one reload after a rare race.
  - Ruling P14: the body is stricter than spec §7 (an item WITHOUT a reviewedEditSha256 key fails the whole request, where the
    spec says a missing hash leaves that edit out) — ACCEPTED: the client always sends the key (null when the row has no
    hash), and a null still leaves that edit out per item; T8/T9 must post exactly `{ items }` with the key always present —
    cost if wrong: a malformed client request fails loudly (400) instead of partially.
  - Ruling P15: T8's Step 3 hand check in a browser is done only if a local server + test login is feasible from the
    worktree; otherwise the report says so and T10's E2E is the executable check (P3) — cost if wrong: a wiring defect
    surfaces at T10.
  - Ruling P16: concern 1 — plan T9 Step 2 ("hidden when items is empty") conflicts with spec §10 ("appears when the unit has
    at least one approvable edit… rows the filter hides … are counted separately in the bar's text"). Spec wins: the bar shows
    whenever items.length + hiddenCount > 0; with 0 shown it states the hidden count and the button is disabled. Sent before
    review — cost if wrong: a bar with a disabled button under an unusual filter.
  - Ruling P17: plan ruling 6 premise was too narrow — existing E2E specs already save against the real efnafraedi-2e, so T10
    ADDS one E2E case there for the self-approval UI (head editor A's own pending chemistry edit: A sees no ✓ and the note;
    B sees ✓ and can approve) — cost if wrong: one more E2E case writing (and sweeping) an MT lock in the worktree.
  - Ruling P18: the new fixture unit m68670 under books/__e2e-fixture__/ (02-for-mt, 02-mt-output, 02-structure) is ACCEPTED —
    the fixture book is synthetic test data; its MT file is byte-identical to efnafraedi-2e's committed (public) MT and its
    provenance sidecar follows the existing fixture units' pattern; the READ-ONLY rule protects real books' MT — cost if
    wrong: a fixture copy to delete.
  - Ruling P19: the list counts, PER SEGMENT, only the displayed (newest, by the GET's isNewer comparator, across all
    statuses) edit, and only if it is pending and not the reader's own in a self-approval-refusing book — the bar's rule
    (plan ruling 4), so list and bar cannot disagree; settles both of the reviewer's sub-cases (a) and (b) — cost if wrong:
    a hidden older pending edit is never listed (it is superseded in practice by the apply step).

## The final whole-branch review: its Important finding and the fix wave (Minors 1–8)

  - Important: Yfirlestrar counts pending edits the bar can never act on (an owner's older pending edit beneath a reviewer's
    newer fix; after that fix is approved the server refuses it as SUPERSEDED_BY_NEWER) — conflicts with spec §2's goal.
  - Fix wave also takes Minors 1–8 (NOT_PENDING 400 carries unit; unitRows guard in applyUnit; route-level no-serve test for
    approve + unit approval; decision record: the phrase that named the programme in prose → "the follow-on grant's deliverables" (CLAUDE.md: no
    fund named in prose; record not yet published); focusOwnsKey treats BUTTON and A as owning Ctrl+Enter; unitView JSDoc
    overclaim; dead post-commit catch → log + 200 without unit; drop the author userId from notifications' journal line)
    plus T3's own-row reject witness for decision 65.

## Deferred minor findings (all triaged CAN-WAIT by the final review)

  - Parked for final review (Minor): SELF_APPROVAL_REFUSED_BOOKS is DERIVED from STUDY_BOOKS, so the "contains every study
    book" test is tautological (CLAUDE.md: a list-vs-list guard from one token is no guard). The exact-value test
    (=== ['efnafraedi-2e']) still pins it, so a STUDY_BOOKS change trips a test. Also Minor: Number() accepts '0x10'/'1e3'
    (fails closed); no parity test that requireHeadEditorFor delegates (covered by requireRole/crossBookAuthz suites).
  - Task 2: minor (deferred): GET reads edits three times (resolved by P7 if the fix reuses the raw read).
  - Task 2: minor (deferred): dup-id test asserts "no suggestions" with no in-test precondition (r-d op's beforeSha256 ===
    sha256Text(STUDY_TEXT.dup)) — unitView.test.js ~491–508.
  - Task 2: minor (deferred): fixture comment says the study unit gets the MT layer, but S1's opening serve runs on Fable
    (beforeAll precedes the beforeEach spy) — unitView.test.js ~244–247; no result depends on it.
  - Task 2: minor (deferred): unitView.js JSDoc says the approve route refuses on the same predicates — true only after Task 3.
- Task 2: minor (deferred): a serve that faults at the row reads still ran recordServe first, so it can leave a minted served
  version (pre-existing order, unchanged by this build).
  - Task 3: minor (deferred): suggestionWrites M6 (approve) relaxed to top-level keys; its comment "for a reason the closure has
    no part in" is wrong (closedOpKeys shapes unit.suggestions); route comment "never changes the response" now inaccurate.
    → carried into T4 dispatch (don't repeat for accept).
  - Task 3: minor (deferred): researchPropagatedCopies ~485 no longer witnesses decision 65 on a REVIEW event (approver swap
    forced; own approval unreachable in study book) — an own-row reject would restore a witness.
  - Task 3: minor (deferred): unpinned orders — no stale-hash + newer-approved case (swapping the last two checks survives);
    no stale-hash case in a non-listed book.
  - Task 3: minor (deferred): no direct test of approveEditChecked on a missing edit (NOT_PENDING, .edit null). T5 covers the
    bulk path (withdrawn id).
  - Task 3: minor (deferred): `unit` key pins prove presence not construction (fakeResponse keeps undefined) → carried into T4.
  - Task 3: minor (deferred): expectUnitIsGetSlice compares undefined===undefined for acceptance/suggestions on its fixtures
    (covered elsewhere by unitView.test.js).
  - Task 3: minor (deferred): the approve route's remaining catch is reachable only post-commit (would answer 400 to a
    committed approval) — effectively dead; branch review. unitForEdit's warn logs reason "Error" only — log err.message.
  - Task 3: minor (deferred): writeApproval docstring "single write shared by every approval path" overclaims
    (server/scripts/close-pending-edits.js writes approvals directly; pre-study operator tool).
  - Task 3: minor (deferred): admin self-approval case asserts neither the write-refused event nor unit.
  - Task 4: minor (deferred): no test forces unitAt's builder to fail on these four routes (P10 behaviour single-sourced).
  - Task 4: minor (deferred): unitAt's warn now logs err.message — final review: confirm builder errors can never carry editor
    text or names (journal is covered data under the 2026-11-26 ruling).
  - Task 4: minor (deferred): research*Events tests assert only that unit is defined (equality covered in unitOnWrites).
  - Task 4: minor (deferred): researchConsentStates tokenizer now rewrites any key containing the module id (test helper only).
  - Task 4: minor (deferred): unitOnWrites hedges `e.editedContent ?? e.edited_content`.
  - Task 5: minor (deferred): test-output noise — approveEdits.test.js console.logs the 1,485 timing; the atomicity 500 path
    and notifyEditsApproved never-rejects test print error stacks (logger at debug outside prod). Fix: drop console.log, spy
    log.error and assert it.
  - Task 5: minor (deferred): the whole unit-approval request is synchronous (~1 s event-loop stall at 1,485 items), not
    0.2 s as the report said — acceptable at this scale; quote ~1 s.
  - Task 5: minor (deferred): untested — one author's createNotification rejection still notifies the others; no unit-route
    test produces a suggestion-left-open event (shared code, covered on the single route).
  - Task 5: minor (deferred): Icelandic notification copy agreement — title switches on count===1, message on the
    ends-in-1-not-11 rule (21 → plural title, singular message). For [USER] in the PR.
  - Task 5: minor (deferred): self-skip parity — batch uses isSameAuthor, single path String(a)==String(b) (pre-existing).
  - Task 5: minor (deferred): EDIT_OUTSIDE_UNIT reveals a foreign id exists (inherent in the spec's 400 rule; low).
  - Task 5: minor (deferred, pre-existing): hasNewerApproved filters book/module/segment, not chapter — in chapter-metadata a
    newer approved edit in another chapter leaves this chapter's edit SUPERSEDED_BY_NEWER (single route alike).
  - Task 6: minor (deferred): no test of the re-sorted result's order across several units (a wrong comparator would pass).
  - Task 6: minor (deferred): the "99999.0" negative arm has no own positive control for another reader.
  - Task 6: minor (deferred): the JS path fetches all pending rows rather than aggregating in SQL (fine at this scale).
  - Task 7: minor (deferred): `moduleData.stats = unit.stats` writes undefined if a payload omits stats (same for
    otherPendingSegments) — defensible ("replace wholesale").
  - Task 7: minor (deferred): the "another unit" test varies only moduleId (book/chapter comparison mutants survive).
  - Task 7: minor (deferred): untested guards — edits/acceptances undefined; segmentIds null; navigators with an unknown id;
    nextApprovableAfter with edits[seg] = [].
  - Task 8: minor (deferred): out-of-order answers leave the stat chips / ✎ badge one action behind (progress bar unaffected;
    heals on next action or load).
  - Task 8: minor (deferred): an action landing while a kept reload's GET is in flight — the older GET can redraw the row in
    its pre-action state until the next load (server state correct).
  - Task 8: minor (deferred): held/refused rows covered by a success answer keep stale row values; their next save is refused
    then reloads and re-installs (no text lost).
  - Task 8: minor (deferred): rebuildSkippedRow drops a skipped row on pane close if the filters hide it (old behaviour).
  - Task 8: minor (deferred): saveAndOpenNext can walk backward from a hidden duplicated id's first occurrence (rare; no loop).
  - Task 8: minor (deferred): Ctrl+Enter on an unchanged pane closes it and does not advance (spec silent; defensible).
  - Task 8: minor (deferred): fallback path (no unit): the reload's later non-in-place term/repetition render can close a
    pane Ctrl+Enter opened if the user has not typed yet.
  - Task 8: minor (deferred): the key path no longer starts the suggestion pause that Save's capture listener did (covered in
    practice by the redraw's pauseSuggestionButtons).
  - Task 7: minor (deferred): unitRows.test.js declares an unused `require` (TS hint).
  - Task 9: minor (deferred): the bar hides when every approvable row is dirty (P16 counts items + hiddenCount, excluding shown
    dirty rows).
  - Task 9: minor (deferred): no toast/alert when an approval completes or fails after the user switched units (a toast
    would not break R1).
  - Task 9: minor (deferred): focusOwnsKey misses non-<dialog> overlays (.vh-overlay) and a focused <a href> loses Ctrl+Enter
    open-in-new-tab when a next approvable row exists (nothing is approved either way).
  - Task 9: minor (deferred): Ctrl+Enter does not wrap from the last approvable row.
  - Task 9: minor (deferred): a refused single ✓ with no unit (P10 build failure) only alerts; row stays stale (could mirror P13).
  - Task 9: minor (deferred): a 2xx with a null body throws at body.leftOut → generic error (server never answers so).
  - Task 9: minor (deferred): renderReviewBar runs on every keystroke via updateSaveStatusBar (walks ≤ ~1,500 rows).
  - Task 10: minor (deferred): unit-review.spec.js (and the edited specs) show TS implicit-any hints under their // @ts-check
    header (pre-existing pattern; lint passes; CI does not type-check e2e).
  - Task 10: minor (deferred): unit-review.spec.js test 1 uses waitForTimeout(2500) (justified by PANEL_REFRESH_MS, with a
    termsGets>=2 control) — could wait on a /terms response armed before the last action.
  - Task 10: minor (deferred): stats checks use toContainText('N samþykkt') (substring: "1" matches "11"); anchor the regex.
  - Task 10: minor (deferred): tests 2–4 do not assert the opening-GET control explicitly (their final toHaveLength(1)
    includes it).
  - Task 10: minor (deferred): the Ctrl+Enter test depends on earlier tests' leftovers (handled via `stops`).
  - Task 10: minor (deferred): P17 test has a conditional assertion branch on #review-bar visibility (propagation noise).

## Out-of-scope findings (for the register)

    separate, droppable test-only commit. OUT-OF-SCOPE finding for the register at merge: that page ignores `?book=`, and a
  agree, ACCEPTED; F6 checked in Chromium (Ctrl+Enter does not press a focused button; follows a focused link). OUT-OF-SCOPE

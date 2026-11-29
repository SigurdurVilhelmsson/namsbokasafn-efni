# B1 PR 0: head editors hold an owner row in the study book — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the study book, a head editor of that book stops getting `bypass-role` from G1.13's assign gate and is
gated like an editor (consent decision, licence clause, Fable layer), so head editors can hold an assignment row for
the chapters they own (B-8).

**Architecture:** One predicate changes in `server/services/assignmentGate.js` (`isBypassRole`). What anyone may edit
does not change: both chapter-access checks let a head editor of the book through from the token before any row is
read. The TLC model of the gate is restated so that its rules, known findings and mutants describe the new gate, and a
new witness proves the model lets a head editor be assigned.

**Tech Stack:** Node 22, Express 5, better-sqlite3, Vitest, TLA+/TLC v1.7.4.

**Spec:** `docs/superpowers/specs/2026-11-28-b1-measurement-protocol-ticks-calibration-design.md`, §5A (and §2 B-8).
This is the first of four plans; PR 1 (protocol), PR 2 (ticks) and PR 3 (calibration) get their own.

## Global Constraints

- Node 22 (`.nvmrc`). `server/` is CommonJS; test files use `import` for vitest and `createRequire` for server modules (header as in `server/__tests__/assignmentGate.test.js`).
- Run `npm test` from the repo root. The CI gate is `npm test` + `npm run lint` + `npm run format:check` + `cd server && CI=1 npm run test:e2e`.
- Admins keep `bypass-role` in every book; head editors keep it in every book that is not a study book (spec §5A).
- What anyone may edit does not change (spec §5A, "What does not change").
- New Icelandic UI text goes to [USER] for approval in the PR; committed text writes `[USER]`, never a name, and names no grant.
- The G1.1 + G1.2 design and the G1.13 design are frozen: the G1.13 design gets an appended, dated amendment block, nothing else.
- Never bare `git stash`. For a before-arm, `cp` a golden copy, `git show <rev>:<file> > <file>`, restore from the golden copy, then `cmp`.
- A git worktree needs both dependency trees: symlink `node_modules` and `server/node_modules` from the main checkout.
- TLC is `~/.cache/tla/v1.7.4/tla2tools.jar` (present; `check.sh` pins its hash). A session never downloads it.
- If [USER] forbids commits during the build, checkpoint each task with `git add -A && git write-tree` instead (memory note `sdd-no-commits-tree-checkpoints`).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A head editor who holds chapter 3 still writes chapter 5:** the row must not narrow access (test 1e).
2. **A head editor's serve of their own chapter opens the unit; an unassigned user's serve opens nothing:** the opening predicate must keep reading the row only (test 1f).
3. **The multi-chapter route refuses a head editor without a licence and writes none of the chapters** (test 1d).
4. **A head editor taking a chapter from its editor replaces the editor:** one holder per chapter (test 1c).
5. **The assignments page offers a study-book head editor as choosable and shows them as holder:** the page derives "choosable" only from the `refusal` field (`server/public/js/assignments.js`, read 2026-11-29: no role branch), and `server/e2e/assignments.spec.js` already drives that path for editors, so the API test is the right instrument (test 1h).

---

## Before Task 1: where the work happens

- [ ] **The spec and this plan reach `main` first.** They are on `docs/b1-measurement-design` (not pushed). With
  [USER]'s go: push it, open a docs-only PR, merge it. A docs push to `main` strands prod's content backup until the
  next deploy (CLAUDE.md § Content delivery); PR 0's deploy releases it.
- [ ] **Make the worktree from the updated `main`.** Absolute paths, because a session may be sitting in another
  worktree, where a relative path would nest the new one and the symlinks would dangle:

```bash
MAIN=/home/siggi/dev/repos/namsbokasafn-efni
git -C "$MAIN" fetch origin
git -C "$MAIN" worktree add "$MAIN/.worktrees/b1-pr0" -b feat/b1-pr0-head-editor-owners origin/main
ln -s "$MAIN/node_modules" "$MAIN/.worktrees/b1-pr0/node_modules"
ln -s "$MAIN/server/node_modules" "$MAIN/.worktrees/b1-pr0/server/node_modules"
```

Expected: both links resolve (`ls "$MAIN/.worktrees/b1-pr0/server/node_modules/better-sqlite3"` lists files), and
from `$MAIN/.worktrees/b1-pr0`, `npx vitest run server/__tests__/assignmentGate.test.js` passes on the untouched
tree. Every later command runs from that directory.

---

### Task 1: The gate lets a study-book head editor through to the editor checks

**Files:**
- Modify: `server/services/assignmentGate.js` (`isBypassRole`, the file header, `REFUSAL_MESSAGES['bypass-role']`, the `researchScope` import)
- Modify: `server/__tests__/assignmentGate.test.js`
- Modify: `docs/superpowers/specs/2026-11-22-g113-scope-guards-design.md` (append one amendment block)

**Interfaces:**
- Consumes: `plantAssignable(conn, {userId, book})` and `plantAssignment(conn, {userId, book, chapter})` from `server/__tests__/helpers/plantAssignment.cjs`; `userService.canWriteChapter({user, book, chapter})`; `moduleOpenings.openOnServe(conn, {book, chapter, moduleId, providerId, served, segments, edits})` → `{status: 'opened' | 'skipped' | 'unrecorded', …}`.
- Produces: `assignmentRefusal(conn, {userId, book, chapter})`, same signature: a head editor of a study book now gets the editor reasons (or `null`), never `bypass-role`. `REFUSAL_MESSAGES['bypass-role']` has new text. Task 2's replay relies on this behaviour.

- [ ] **Step 1: Write the failing tests** in `server/__tests__/assignmentGate.test.js`

First, factor the body of the existing refusal loop (`it.each([...])` in "T7: the assign gate refuses, and no path
writes a row") into `async function expectRefusedEverywhere({ userId, book, chapter }, reason)`, unchanged, so a second
table can reuse it. Add `module_openings` and `module_opening_inflight` to the `beforeEach` delete list (inflight
first). Then add a `describe('B-8: a head editor of the study book owns chapters', …)` with these tests. In each one,
`headOf(ids.headChem, CHEM)` and `plantAssignable(db, { userId: ids.headChem, book: CHEM })` come first unless stated:

```js
// 1a
it('is assignable once a consent decision and a licence are recorded, through both routes', async () => {
  expect(assignmentRefusal(db, { userId: ids.headChem, book: CHEM, chapter: 3 })).toBeNull();
  expect((await call('POST', `/api/admin/assignments/${CHEM}/3`, { userId: ids.headChem })).status).toBe(200);
  expect(holders(CHEM, 3)).toEqual([ids.headChem]);
  const many = await call('POST', `/api/admin/users/${ids.headChem}/chapters`, { bookSlug: CHEM, chapters: [4] });
  expect(many.status).toBe(200);
  expect(holders(CHEM, 4)).toEqual([ids.headChem]);
});

// 1b: a second table, HEAD_CASES, keyed by reason, each starting from the assignable state above minus one condition:
//   'no-consent-decision'    → DELETE FROM research_consent WHERE user_id = headChem
//   'no-licence-clause'      → DELETE FROM editor_licence_clauses WHERE user_id = headChem
//   'served-layer-not-fable' → vi.spyOn(servedLayer, 'servedLayerFor').mockReturnValue('mt-output')
it.each(Object.keys(HEAD_CASES))('is refused %s like an editor, and no path writes a row', async (reason) => {
  await expectRefusedEverywhere(HEAD_CASES[reason](), reason);
});

// 1c
it('takes a chapter from its editor holder, leaving one holder', async () => {
  plantAssignable(db, { userId: ids.editor, book: CHEM });
  await call('POST', `/api/admin/assignments/${CHEM}/5`, { userId: ids.editor });
  await call('POST', `/api/admin/assignments/${CHEM}/5`, { userId: ids.headChem });
  expect(holders(CHEM, 5)).toEqual([ids.headChem]);
});

// 1d
it('the multi-chapter route refuses a head editor without a licence and writes no chapter', async () => {
  db.prepare('DELETE FROM editor_licence_clauses WHERE user_id = ?').run(ids.headChem);
  const r = await call('POST', `/api/admin/users/${ids.headChem}/chapters`, { bookSlug: CHEM, chapters: [5, 6] });
  expect([r.status, r.body.reason]).toEqual([409, 'no-licence-clause']);
  expect(rowsOf(ids.headChem)).toEqual([]);
});

// 1e
it('keeps write access to chapters it does not hold', () => {
  plantAssignment(db, { userId: ids.headChem, book: CHEM, chapter: 3 });
  const user = { id: 'p-gate-headChem', role: 'head-editor', books: [CHEM] };
  expect(userService.canWriteChapter({ user, book: CHEM, chapter: 5 })).toBe(true);
  // control: without the token's book, the same account is held to its one row
  expect(userService.canWriteChapter({ user: { ...user, books: [] }, book: CHEM, chapter: 5 })).toBe(false);
});

// 1f: chapter 1, module 'm68664', as server/verification/assign-gate/replay-findings.js uses
it("its serve of its own chapter opens the unit; a serve by someone with no row opens nothing", () => {
  plantAssignment(db, { userId: ids.headChem, book: CHEM, chapter: 1 });
  const serve = (providerId) => moduleOpenings.openOnServe(db, {
    book: CHEM, chapter: 1, moduleId: 'm68664', providerId, served: { mintOk: true }, segments: [], edits: [],
  });
  expect(serve('p-gate-editor').status).toBe('skipped');   // control first: no row, no opening
  expect(serve('p-gate-headChem').status).toBe('opened');
});

// 1g
it('a head editor of a writable book that is not a study book keeps bypass-role', () => {
  vi.spyOn(researchScope, 'isStudyBook').mockReturnValue(false);
  expect(assignmentRefusal(db, { userId: ids.headChem, book: CHEM, chapter: 3 })).toBe('bypass-role');
  vi.restoreAllMocks();
  expect(assignmentRefusal(db, { userId: ids.headChem, book: CHEM, chapter: 3 })).toBeNull(); // control
});

// 1h
it('the assignments page lists the head editor as assignable, then as the holder', async () => {
  const before = await call('GET', `/api/admin/assignments/${CHEM}`);
  expect(before.body.editors.find((e) => e.id === ids.headChem).refusal).toBeNull();
  await call('POST', `/api/admin/assignments/${CHEM}/3`, { userId: ids.headChem });
  const after = await call('GET', `/api/admin/assignments/${CHEM}`);
  expect(after.body.assignments.filter((a) => a.chapter === 3).map((a) => [a.user_id, a.role]))
    .toEqual([[ids.headChem, 'head-editor']]);
});
```

`moduleOpenings` and `researchScope` are required at the top with `require('../services/moduleOpenings')` and
`require('../lib/researchScope')`. Change the two existing tests that assert the old rule:
- "a head editor of another book is not bypass-role in chemistry": its control (the same account made head editor of
  chemistry) now expects `toBeNull()`, with the comment `// B-8: in the study book a head editor is gated, not bypassed`.
- "a head editor of this book is bypass-role, but a book-access head-editor row on an editor's account is not": drop
  the first half (1a replaces it); keep the second half as `it("a head-editor book-access row on an editor's account changes nothing", …)`.

The admin `bypass-role` case in `CASES` and the page test's `byId[ids.admin].refusal === 'bypass-role'` stay as they are.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run server/__tests__/assignmentGate.test.js`
Expected: FAIL. 1a, 1b, 1c, 1h and the changed control get `'bypass-role'` where they expect `null` or another
reason; 1d's reason is `'bypass-role'`. 1g fails on its **control**: its first assertion passes on the old gate (a
chemistry head editor is `bypass-role` anyway, spy or no spy, since the gate's destructured `isStudyBook` ignores the
spy), and the control then expects `null` and gets `'bypass-role'`. 1e and 1f pass already (they pin behaviour B-8
must not change).

- [ ] **Step 3: Change the gate in `server/services/assignmentGate.js`**

- Require `researchScope` as a module object and call `researchScope.isStudyBook(book)` everywhere in the file, so a
  test can stub it as `servedLayer.servedLayerFor` already is.
- `isBypassRole(conn, userId, book)`: an admin → `true`; a head editor of the book → `!researchScope.isStudyBook(book)`;
  anyone else → `false`. Update its JSDoc: in a study book a head editor still bypasses chapter enforcement (access),
  but owns chapters, so holds a row for them and is gated (B-8; B1 design §5A).
- Add one paragraph to the file header saying the same, citing the B1 design §5A.
- `REFUSAL_MESSAGES['bypass-role']` becomes the proposed text below, for [USER]'s approval in the PR:
  `'Stjórnendur, og aðalritstjórar bóka utan rannsóknarinnar, þurfa enga úthlutun: þeir hafa aðgang að öllum köflum.'`
  (was: `'Stjórnendur og aðalritstjórar bókarinnar þurfa enga úthlutun: þeir hafa aðgang að öllum köflum.'`)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run server/__tests__/assignmentGate.test.js server/__tests__/userService.test.js server/__tests__/chapterOneAssignee.test.js server/__tests__/assignmentEnforcement.test.js`
Expected: PASS, all four files.

- [ ] **Step 5: Re-derive the other readers of ownership** (spec §5A, "Other readers of the table")

Run: `grep -rnla -e user_chapter_assignments -e chapterHolders -e getBookAssignments server --include=*.js | grep -v -e node_modules -e __tests__ -e migrations`
Expected, as measured on `5ebba60c3`: exactly ten files: `server/e2e/seed-fixture.js`,
`server/lib/editorialRetentionScope.js`, `server/routes/admin.js`, `server/routes/segment-editor.js`,
`server/routes/status.js`, `server/scripts/read-research-preconditions.js`, `server/services/assignmentGate.js`,
`licenceClauses.js`, `moduleOpenings.js` and `userService.js`. Open any file not on that list and confirm it does not
branch on the holder's role; note the result for the PR body. A reader that does branch on role is a stop: report it
before going on.

- [ ] **Step 6: Append the amendment block to `docs/superpowers/specs/2026-11-22-g113-scope-guards-design.md`**,
  directly after the existing `✏️ AMENDED 2026-11-22` block (item 8), as written:

```markdown
> ✏️ **AMENDED 2026-11-29, by the B1 measurement design's B-8** (`docs/superpowers/specs/2026-11-28-b1-measurement-protocol-ticks-calibration-design.md`
> §5A). [USER]'s decision.
> 9. **In a study book, a head editor of that book is gated like an editor, not refused `bypass-role`.** Head editors
>    own chapters (the 2026-11-28 sign-off decision), so they hold a row for the chapters they own and pass the
>    consent-decision, licence and served-layer checks first. Admins keep `bypass-role` in every book, and head editors
>    keep it in a book that is not a study book. §6.5 item 2 and §10 call 3 read accordingly. What a head editor may
>    edit is unchanged.
> 10. **Item 7(a) now covers promotion to admin only.** A row held by someone made head editor of the study book stays
>    legitimate: they are an owner.
```

- [ ] **Step 7: Commit**

```bash
git add server/services/assignmentGate.js server/__tests__/assignmentGate.test.js docs/superpowers/specs/2026-11-22-g113-scope-guards-design.md
git commit -m "feat(assign-gate): a study-book head editor is gated, not bypassed (B-8)"
```

---

### Task 2: The assign-gate model describes the new gate

**Files:**
- Modify: `server/verification/assign-gate/check.sh`
- Modify: `server/verification/assign-gate/AssignGate.tla`, `AssignGate.cfg`
- Modify: `server/verification/assign-gate/replay-findings.js`, `view.mjs`
- Modify: `.claude/skills/verify-assign-gate/SKILL.md`

**Interfaces:**
- Consumes: Task 1's gate (a study-book head editor is gated like an editor).
- Produces: rule `RowsCreatedOnlyForOwners`; known findings `OnlyOwnersHoldRows`, `OnlyOwnersOpen`; witness
  `NoHeadAssigned`; the operator `OwnerRoles == {"editor", "head"}`.

- [ ] **Step 1: Change `check.sh` first** (it is this task's test)

- Known-finding loop: `for rule in OnlyOwnersHoldRows OnlyOwnersOpen`.
- Mutant pair: `"gate: bypass-role|RowsCreatedOnlyForOwners"`.
- A new section **2b. The witness must fail**, after the known findings: write a cfg with the same constants as the
  known-finding cfgs and `PROPERTY NoHeadAssigned`, run it, and require `violated` to print `NoHeadAssigned`. On
  success print `WITNESS reached: NoHeadAssigned fails, so a head editor of the study book can be assigned through the
  gate (B-8)` and `path` the counterexample. Otherwise set `fail=1` and print `WITNESS NOT reached: the model no longer
  lets a head editor be assigned; look before trusting anything`.
- The final line becomes `OK: rules hold, known findings pinned, witness reached, every guard covered by a rule`.
- The header comment's list of checks gains the witness.

- [ ] **Step 2: Run it against the unchanged model to see it fail**

Run: `server/verification/assign-gate/check.sh; echo "exit=$?"`
Expected: `CHANGED: known finding OnlyOwnersHoldRows …` and `…OnlyOwnersOpen…` (TLC errors on an undefined operator),
`WITNESS NOT reached`, and `exit=1`.

- [ ] **Step 3: Restate the model in `AssignGate.tla`**

- After `Roles`, add `OwnerRoles == {"editor", "head"}` with the comment `\* who may hold a row in the study book (B-8: head editors own chapters)`.
  Update the role comment: `"head"` now reads "a head editor of the book: bypasses enforcement for access, and since
  B-8 holds a row for the chapters they own, gated like an editor".
- In `GateAllows`, the bypass line becomes `/\ role[u] \in OwnerRoles   \* gate: bypass-role` (the marker stays, so
  the mutant still removes exactly this line, letting an admin through).
- Rename and restate:

```tla
RowsCreatedOnlyForOwners == [][\A r \in rows' \ rows : role[r[1]] \in OwnerRoles]_vars
OnlyOwnersHoldRows == \A r \in rows : role[r[1]] \in OwnerRoles
OnlyOwnersOpen == \A o \in openings : o.roleAt \in OwnerRoles

\* Witness (check.sh expects it to FAIL): a row created for a head editor, through the gate (B-8).
NoHeadAssigned == [][\A r \in rows' \ rows : role[r[1]] # "head"]_vars
```

  Their comments say what changed: the rule cites the G1.1 + G1.2 design §8 as amended by the B1 design §5A; the two
  findings now break only on a role change to admin (runbook: G1.13 design, amendment items 7(a) and 10).
- In `AssignGate.cfg`, `PROPERTIES` lists `RowsCreatedOnlyForOwners` in place of `RowsCreatedOnlyForEditors`.

- [ ] **Step 4: Run the check to verify it passes**

Run: `server/verification/assign-gate/check.sh; echo "exit=$?"`
Expected: `PASS rules`, `PASS layer not fable`, `KNOWN FINDING still present` for both findings, `WITNESS reached`,
every `MUTANT … is caught by …` line, the new `OK:` line, and `exit=0`.

- [ ] **Step 5: Change `replay-findings.js`**

- `replayRoleChange`: the role change becomes `svc.userService.updateUser(userId, { role: 'admin' })` alone (no
  `assignBookAccess`); its step text and report name become `OnlyOwnersOpen (a role change to admin after the
  assignment)`. It must still print `REPRODUCED`.
- New `replayHeadEditorOwner()`, called after the other two and joined into `ok`. Provider id `'880003'`. It inserts a
  `users` row with role `'head-editor'`, calls `userService.assignBookAccess(userId, BOOK, 'head-editor', 'replay-admin')`
  and `licenceClauses.recordClause(...)`, then:
  1. `setChapterAssignee(userId, BOOK, 2, 'replay-admin')` must throw `{code: 'ASSIGNMENT_REFUSED', reason: 'no-consent-decision'}` (the consent check now reaches head editors);
  2. plant the declined `research_consent` row as `assignLicensedEditor` does; the same `setChapterAssignee` must succeed;
  3. `moduleOpenings.openOnServe` for **chapter 2, module `'m68684'`**, must return `status: 'opened'`.

  **Its own chapter and module, not chapter 1:** the three replays share one throwaway database, `replayRoleChange`
  has already opened chapter 1's `m68664`, and an opening is keyed on (book, chapter, module) and set once, so a
  second serve of it answers `skipped: already-opened`. Chapter 2 also keeps `setChapterAssignee` from replacing the
  role-change replay's row.

  It reports `B-8 (a head editor of the book owns a chapter): REFUSED without a consent decision, then ASSIGNED and
  OPENED` when all three hold, and `NOT as B-8 says: <which step>` otherwise. Update the file's header comment.

- [ ] **Step 6: See the B-8 replay fail on the old gate, then pass**

```bash
cp server/services/assignmentGate.js /tmp/b1-pr0-assignmentGate.golden.js
git show HEAD~1:server/services/assignmentGate.js > server/services/assignmentGate.js
node server/verification/assign-gate/replay-findings.js; echo "exit=$?"
cp /tmp/b1-pr0-assignmentGate.golden.js server/services/assignmentGate.js
cmp /tmp/b1-pr0-assignmentGate.golden.js server/services/assignmentGate.js && echo restored
node server/verification/assign-gate/replay-findings.js; echo "exit=$?"
```

Expected: the first run prints `NOT as B-8 says: …` (the gate answers `bypass-role`) and `exit=1`; `restored`; the
second run prints `REPRODUCED`, `REFUSED (closed)` and the B-8 line, and `exit=0`. `HEAD~1` is Task 1's parent while
Task 1 is the latest commit; under tree checkpoints (no commits), use `HEAD`. The `cmp` must print `restored` before
anything else happens: a before-arm left in place is a live mutant.

- [ ] **Step 7: Change `view.mjs`**

Add `const OWNER_ROLES = new Set(['editor', 'head']);`. `isBroken` tests `!OWNER_ROLES.has(role)`; `cleared` tests
`OWNER_ROLES.has(v.role[u])`; its two labels say "an editor or head editor" in place of "an editor".

- [ ] **Step 8: Update `.claude/skills/verify-assign-gate/SKILL.md`**

- Rule table: `RowsCreatedOnlyForOwners`: "When a row is created, its holder is an editor, or a head editor of the
  study book (B-8)". Harm: "Admins would open units on a first look."
- Findings table: `OnlyOwnersHoldRows`, `OnlyOwnersOpen`, with the path ending "→ **an admin makes them admin** → they
  open the module, and the unit opens", runbook G1.13 design amendment items 7(a) and 10.
- A short "Witness" paragraph: `NoHeadAssigned` must fail, which shows a head editor can be assigned through the gate;
  `WITNESS NOT reached` means the model no longer describes B-8.
- "Run the check": the clean-run line is the new `OK:` line, and the replay also prints the B-8 line.
- Coverage record: leave the sync commit as it is for now (Step 10 moves it).

- [ ] **Step 9: Commit**

```bash
git add server/verification/assign-gate .claude/skills/verify-assign-gate/SKILL.md
git commit -m "test(verify): assign-gate model restated for B-8, with a witness that a head editor can be assigned"
```

- [ ] **Step 10: Move the sync commit**

Confirm, function by function against the coverage table, that the model describes the code at this commit (only
`assignmentGate.js` changed among the covered files). Then replace `22c5f0c01` with this commit's short hash in both
places in `SKILL.md` (the `git diff --stat` command and the coverage record, whose note says what moved and why), and
commit: `docs(verify): move the assign-gate sync commit to <hash> (B-8)`.

---

### Task 3: The full gate, the PR, and the record

**Files:** none new.

- [ ] **Step 1: Run the CI gate in the worktree**

```bash
npm test 2>&1 | tail -5; echo "exit=${PIPESTATUS[0]}"
npm run lint && npm run format:check
(cd server && CI=1 npm run test:e2e) 2>&1 | tail -5; echo "e2e exit=${PIPESTATUS[0]}"
server/verification/assign-gate/check.sh && node server/verification/assign-gate/replay-findings.js
```

Expected: every command exits 0. If `npm test` has failing files, list them by name and compare with the same list
from `main` (memory note `worktree-floor-needs-both-dep-trees`: compare files, not test counts); only a file red here
and green on `main` is this PR's.

- [ ] **Step 2: Push and open the PR, with [USER]'s go**

PR title: `feat(assign-gate): head editors hold an owner row in the study book (B-8, PR 0)`. The body says:
- what changes and what does not (spec §5A), with the Review Focus tests named;
- **for [USER]'s approval:** the old and new `bypass-role` message, side by side;
- the runbook change: G1.13 amendment items 9 and 10;
- **deploy before any head editor is given a chapter of the study book**; `deploy.sh` is [USER]'s;
- `verify-assign-gate` passed (paste the `OK:` line and the replay's three verdicts);
- ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

- [ ] **Step 3: After merge, record it**

In the register's ⏩ RESUME block (`docs/plans/2026-07-21-post-item17-followup-campaign.md`): PR 0 merged, not
deployed, and that it must be deployed before any head editor is given a chapter. Bring the dashboard into line in the
same session (memory note `dashboard-artifact`). After [USER]'s deploy, check the live gate the read-only way and
record it.

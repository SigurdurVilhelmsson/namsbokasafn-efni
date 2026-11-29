----------------------------- MODULE AssignGate -----------------------------
(***************************************************************************)
(* G1.13's assign gate and the study-unit opening, for the one study book  *)
(* (efnafraedi-2e, server/lib/researchScope.js STUDY_BOOKS).               *)
(*                                                                         *)
(* Each action is one indivisible step of the server: one better-sqlite3   *)
(* transaction, or one synchronous handler. The coverage table (which      *)
(* function each action stands for) is in                                  *)
(* .claude/skills/verify-assign-gate/SKILL.md.                             *)
(*                                                                         *)
(* A "unit" is a chapter's module; one module per chapter is enough, since *)
(* the opening predicate and the gate never compare modules.               *)
(***************************************************************************)
EXTENDS FiniteSets

CONSTANTS Users, Chapters, Layer

\* servedLayer.servedLayerFor("efnafraedi-2e"): "fable" in production. A constant, because the code
\* reads a frozen map, not a state; check.sh also runs the model with "mt-output".
ASSUME Layer \in {"fable", "mt-output"}

\* users.role as the gate and the token see it, for efnafraedi-2e:
\*   "editor" - needs an assignment row (includes a users.role head-editor who has no
\*              head-editor book-access row for efnafraedi-2e);
\*   "head"   - users.role head-editor with a head-editor user_book_access row for the book: a head
\*              editor of the book. Bypasses enforcement for access, and since B-8 holds a row for
\*              the chapters they own, gated like an editor;
\*   "admin"  - users.role admin.
Roles == {"editor", "head", "admin"}

\* who may hold a row in the study book (B-8: head editors own chapters)
OwnerRoles == {"editor", "head"}

\* research_consent, per user: "none" is no row; a withdrawal keeps the row
\* (researchConsent.withdraw sets withdrawn_at_ms), so it stays a recorded decision.
Decisions == {"none", "consented", "declined", "withdrawn"}

VARIABLES
  role,      \* [Users -> Roles]
  consent,   \* [Users -> Decisions]
  licence,   \* [Users -> BOOLEAN]: at least one editor_licence_clauses row
  rows,      \* user_chapter_assignments rows for the study book, as <<user, chapter>>
  opened,    \* module_openings: the chapters whose unit has opened
  openings   \* what was true of the opener at each opening (the record the invariants read)

vars == <<role, consent, licence, rows, opened, openings>>

TypeOK ==
  /\ role \in [Users -> Roles]
  /\ consent \in [Users -> Decisions]
  /\ licence \in [Users -> BOOLEAN]
  /\ rows \subseteq Users \X Chapters
  /\ opened \subseteq Chapters
  /\ \A o \in openings : o.unit \in Chapters /\ o.user \in Users

\* Production on 2026-11-22: no chemistry assignment row, no opening, no consent row,
\* no licence row (the table is new). Roles start anywhere.
Init ==
  /\ role \in [Users -> Roles]
  /\ consent = [u \in Users |-> "none"]
  /\ licence = [u \in Users |-> FALSE]
  /\ rows = {}
  /\ opened = {}
  /\ openings = {}

\* assignmentGate.assignmentRefusal(conn, { userId, book, chapter }) returns null.
\* One conjunct per refusal reason, in the code's order; book-closed is not modelled
\* (the one modelled book is on EDITOR_WRITABLE_BOOKS).
GateAllows(u, c) ==
  /\ c # 0                    \* gate: chapter-not-editable
  /\ role[u] \in OwnerRoles   \* gate: bypass-role
  /\ consent[u] # "none"      \* gate: no-consent-decision
  /\ licence[u]               \* gate: no-licence-clause
  /\ Layer = "fable"          \* gate: served-layer-not-fable

\* userService.setChapterAssignee: the gate, then delete the chapter's other holders and
\* insert this one, in one transaction (POST /api/admin/assignments/:book/:chapter and
\* POST /api/admin/users/:id/chapters).
AssignReplacing(u, c) ==
  /\ GateAllows(u, c)
  /\ rows' = {r \in rows : r[2] # c} \cup {<<u, c>>}
  /\ UNCHANGED <<role, consent, licence, opened, openings>>

\* userService.assignChapter: the gate, then INSERT OR IGNORE one row (no route calls it;
\* it stays for fixtures and is gated all the same).
AssignAdding(u, c) ==
  /\ GateAllows(u, c)
  /\ rows' = rows \cup {<<u, c>>}
  /\ UNCHANGED <<role, consent, licence, opened, openings>>

\* userService.removeChapterAssignment (DELETE /api/admin/users/:id/chapters/:book/:chapter).
RemoveRow(u, c) ==
  /\ <<u, c>> \in rows
  /\ rows' = rows \ {<<u, c>>}
  /\ UNCHANGED <<role, consent, licence, opened, openings>>

\* userService.clearChapterAssignees (DELETE /api/admin/assignments/:book/:chapter).
ClearChapter(c) ==
  /\ \E r \in rows : r[2] = c
  /\ rows' = {r \in rows : r[2] # c}
  /\ UNCHANGED <<role, consent, licence, opened, openings>>

\* PUT /api/admin/users/:id (role) and POST/DELETE /api/admin/users/:id/books (head-editor
\* grant): neither reads or touches assignment rows.
SetRole(u, r) ==
  /\ role[u] # r
  /\ role' = [role EXCEPT ![u] = r]
  /\ UNCHANGED <<consent, licence, rows, opened, openings>>

\* researchConsent.recordDecision (POST /api/research/consent), by the editor. Only
\* the 2030 retention step deletes research_consent rows; it is outside this model.
RecordDecision(u, d) ==
  /\ consent' = [consent EXCEPT ![u] = d]
  /\ UNCHANGED <<role, licence, rows, opened, openings>>

\* researchConsent.withdraw (POST /api/research/consent/withdraw): the row stays.
Withdraw(u) ==
  /\ consent[u] = "consented"
  /\ consent' = [consent EXCEPT ![u] = "withdrawn"]
  /\ UNCHANGED <<role, licence, rows, opened, openings>>

\* licenceClauses.recordClause (POST /api/admin/users/:id/licence-clause).
RecordLicence(u) ==
  /\ licence' = [licence EXCEPT ![u] = TRUE]
  /\ UNCHANGED <<role, consent, rows, opened, openings>>

\* licenceClauses.removeClause (DELETE /api/admin/users/:id/licence-clause/:rowId), taking
\* the user's last row. It refuses (409 HOLDS_CHAPTERS) while the user holds a chapter in a
\* book open to editors (licenceClauses.holdsOpenBookChapter; the one modelled book is open).
RemoveLicence(u) ==
  /\ licence[u]
  /\ ~\E c \in Chapters : <<u, c>> \in rows    \* removal: holds-chapter
  /\ licence' = [licence EXCEPT ![u] = FALSE]
  /\ UNCHANGED <<role, consent, rows, opened, openings>>

\* A serve of the chapter's module (GET /api/segment-editor/:book/:chapter/:moduleId)
\* reaching moduleOpenings.openOnServe: openingPredicate (a row for this user and chapter,
\* not yet opened) then recordOpening. validateBookChapter refuses chapter 0 before it.
\* The predicate reads neither role, consent, licence nor the served layer: "the row decides".
Serve(u, c) ==
  /\ c # 0
  /\ <<u, c>> \in rows
  /\ c \notin opened
  /\ opened' = opened \cup {c}
  /\ openings' = openings \cup
       {[unit |-> c, user |-> u, consentAt |-> consent[u], licenceAt |-> licence[u],
         roleAt |-> role[u]]}
  /\ UNCHANGED <<role, consent, licence, rows>>

Next ==
  \/ \E u \in Users, c \in Chapters : AssignReplacing(u, c)
  \/ \E u \in Users, c \in Chapters : AssignAdding(u, c)
  \/ \E u \in Users, c \in Chapters : RemoveRow(u, c)
  \/ \E c \in Chapters : ClearChapter(c)
  \/ \E u \in Users, r \in Roles : SetRole(u, r)
  \/ \E u \in Users, d \in {"consented", "declined"} : RecordDecision(u, d)
  \/ \E u \in Users : Withdraw(u)
  \/ \E u \in Users : RecordLicence(u)
  \/ \E u \in Users : RemoveLicence(u)
  \/ \E u \in Users, c \in Chapters : Serve(u, c)

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
\* The rules the code must keep (AssignGate.cfg). Spec §4's first anti-goal and the served-layer decision.

\* No study unit opens for an editor who has no consent decision recorded.
ConsentBeforeOpening == \A o \in openings : o.consentAt # "none"

\* No study unit opens unless the book is served from the Fable layer (the decision
\* 2026-11-24-assign-gate-waits-on-fable-layer.md; supersedes R6). Held by the gate, which
\* refuses every assignment while the layer is not fable, and a unit opens only for a row.
OpensOnlyWhenFableServed == opened # {} => Layer = "fable"

\* No assignment row for chapter 0, and its unit never opens (spec §6.6).
NoChapterZero == /\ \A r \in rows : r[2] # 0
                 /\ 0 \notin opened

\* At the moment a row is created, its holder is an owner: an editor, or a head editor of the
\* study book (the gate's bypass-role reason; G1.1 + G1.2 design §8, as amended for the study
\* book by the B1 measurement design §5A, B-8). So an admin never gets a row. Checked as an
\* action property: it speaks of the step that adds the row, not of every later state (see
\* OnlyOwnersHoldRows).
RowsCreatedOnlyForOwners == [][\A r \in rows' \ rows : role[r[1]] \in OwnerRoles]_vars

\* At the moment a row is created, its holder has a recorded licence clause (the gate's
\* no-licence-clause reason; spec §6.5).
RowsCreatedWithLicence == [][\A r \in rows' \ rows : licence[r[1]]]_vars

\* Every row holder has a recorded licence clause, at every moment, and so has every opener.
\* Kept since the licence removal refuses while the user holds a chapter (spec AMENDED item 8);
\* before that it was a known finding.
EveryRowHolderHasLicence == \A r \in rows : licence[r[1]]
OpenerHadLicence == \A o \in openings : o.licenceAt

-----------------------------------------------------------------------------
\* Known findings: the code does NOT keep these, by the spec's choice to gate only the
\* creation of a row. check.sh pins each as expected to fail.

\* G1.1 + G1.2 design §8, as amended by B-8: rows only for a unit's owners (editors, and head
\* editors of the study book). Broken only by a role change to admin after the assignment
\* (the G1.13 design's amendment items 7(a) and 10 are the runbook line for it).
OnlyOwnersHoldRows == \A r \in rows : role[r[1]] \in OwnerRoles
OnlyOwnersOpen == \A o \in openings : o.roleAt \in OwnerRoles

-----------------------------------------------------------------------------
\* Witness (check.sh expects it to FAIL): a row created for a head editor, through the gate (B-8).
\* Its failure shows the model lets a head editor be assigned, so the rules above are not passing
\* merely because no head editor can ever hold a row.
NoHeadAssigned == [][\A r \in rows' \ rows : role[r[1]] # "head"]_vars
=============================================================================

---------------------------- MODULE MtLock ----------------------------
(* The MT edit lock and the study-freeze marker (G1.7) against every writer of one study unit's
   MT, over every order of their file operations. One unit (module); each actor runs once.

   Promise (tools/lib/mt-lock.cjs, api-translate's mtRunDecision, CLAUDE.md "NEVER CLEAR, EDIT OR
   DELETE A STUDY FREEZE MARKER"): once a `<module>-segments.locked` marker exists, the unit's
   served MT (02-mt-output, plus the 02-mt-selected overlay) never changes; a freeze marker is
   never replaced or removed; a module someone has edited is never left without a marker.

   What is ONE step. Each actor below is a separate OS process (api-translate, the server,
   study-freeze, the Playwright run), so every filesystem call is its own step: another process
   can act between any two of them. Inside the server a request is synchronous (better-sqlite3,
   no await), but that orders requests against each other, not against other processes.

   The code each action stands for (open it to check):
     AtPlan     tools/api-translate.js main(): work-list build, `locked = isMtLocked(outputPath)`
                then mtRunDecision (locked -> 'locked-skip'); runRerequestMode's isMtLocked refusal
     AtFetch    since §C253 F4: originMarkersMissingHere, before the client exists: `git fetch origin
                main`, then ls-tree of origin/main's marker names for the units to write; one held
                there and absent here refuses the whole run, nothing sent ("refused"). One step: the
                ls-tree reads the ref the fetch just set, so origin is read at the fetch
     AtReread   since §C253 F1: translateModule / topUpModule / rerequestModule re-read the lock
                (`isMtLocked(outputPath)`) just before the write; locked -> MT_LOCKED_DURING_RUN,
                nothing written ("skipped")
     AtWrite    translateModule `fs.writeFileSync(outputPath, …)` / topUpModule's write /
                rerequestModule -> writeSelectedOverlay: after the paid call and the re-read. The
                re-read and the write are two system calls, so a marker can still land between them
     SrvSave    segmentEditorService.saveSegmentEdit (or acceptanceService's first acceptance):
                the edit row commits, then writeMtLock's `if (fs.existsSync(lock)) return;`
     SrvWrite   writeMtLock's `fs.writeFileSync(lock, body, {flag: 'wx'})`: since §C253 F2 an
                exclusive create; on EEXIST it keeps the marker that got there first and returns
     FzCheck    study-freeze `markers --write` -> writeFreezeLock -> freezeLockState
                (planMarkers refuses a 'foreign' marker before any write)
     FzCreate   writeFreezeLock's `writeFileSync(lock, FREEZE_LOCK_BODY, {flag: 'wx'})`: an
                exclusive create; on EEXIST it re-reads and returns 'already' or throws FOREIGN
     E2eSnap    server/e2e global-setup: listLockFiles -> the pre-run snapshot
     E2eSave    the suite's own first save against efnafraedi-2e (writeMtLock; taken as one step,
                which can only hide an interleaving, never invent one)
     E2eSweep   mt-lock-sweep.js sweepStrayLocks: unlinks every marker absent from the snapshot,
                except (since §C253 F3) one whose bytes are FREEZE_LOCK_BODY or that it cannot
                read. Read and unlink are two calls, but no writer replaces an existing marker
                (both create with 'wx'), so the bytes it read are the bytes it unlinks
     PfCheck    tools/promote-fable-layer.js promoteFableLayer's check phase: every target is checked
                before any is written; an existing file with other bytes is refused ("the layer is
                never overwritten"). The ONE replace (§C292, amended 2026-12-05 so a ruling stays
                reversible): with a segments entry for the unit in the chooser table, files that are
                exactly the build their own provenance records (same whole-unit run, no recorded
                re-request dropped) are replaced. Since [USER]'s ruling of 2026-12-05 the replace is
                refused while the unit's MT lock holds anything but the freeze marker
                (freezeLockState 'foreign': an editing marker, or an unreadable one); a freeze
                marker alone does not refuse it, because replacing a frozen unit is a re-cut [USER]
                authorises. That marker read is this step. The action sees only what promote reads:
                the constants PfSegmentsEntry and PfExisting, and the marker. It reads no freeze
                manifest
     PfWrite    the write phase: a temp file and a rename per replaced file (one step for the unit; a
                second filesystem call after PfCheck's read, so a marker can land between them).
                Creating the layer on a unit that has none yet is outside the model: no served unit
                lacks it, and the manifest's re-cut covers it
     Backup     scripts/git-backup.sh on prod (cron, every 2 hours): commits prod's marker and
                pushes it to origin/main; TwoTrees only. Until it runs, origin lacks the marker
     Pull       a dev tree's `git pull` brings origin/main's marker (what Backup pushed, not prod's
                tree); TwoTrees only
     Push       the dev tree's MT commit reaches prod (merge, then deploy's pull); TwoTrees only
*)
EXTENDS Integers

CONSTANTS
  Actors,       \* subset of {"at", "srv", "fz", "e2e", "pf"}: which processes run
  TwoTrees,     \* FALSE: every actor on one tree. TRUE: srv and fz on "prod", the rest on "dev"
  Sequential,   \* TRUE: actors run one after another, never overlapping
  PriorMarker,  \* "none", or the marker prod already holds before anything runs (TwoTrees only)
  PriorBackedUp,   \* TRUE: Backup already pushed PriorMarker to origin/main before anything runs
  PfSegmentsEntry, \* TRUE: the chooser table has a §C292 segments entry for the unit (a person's act)
  PfExisting       \* the unit's Fable files before promote runs: "built" (the bytes it now builds),
                   \* "recorded" (other bytes, exactly the build their own provenance records, same
                   \* whole-unit run, no recorded re-request dropped), or "other" (a hand edit, another
                   \* whole-unit run, a dropped record)

ASSUME
  /\ PriorMarker \in {"none", "editing", "freeze"} /\ PriorBackedUp \in BOOLEAN
  /\ PriorMarker # "none" => TwoTrees
  /\ PfSegmentsEntry \in BOOLEAN /\ PfExisting \in {"built", "recorded", "other"}

Trees == IF TwoTrees THEN {"dev", "prod"} ELSE {"dev"}
TreeOf(a) == IF TwoTrees /\ a \in {"srv", "fz"} THEN "prod" ELSE "dev"

VARIABLES
  marker,    \* [Trees -> {"none", "editing", "freeze"}]: the .locked file and what its bytes are
  origin,    \* the marker origin/main holds: what prod's content backup last pushed
  base,      \* [Trees -> Nat]: version of the unit's served MT (02-mt-output + 02-mt-selected)
  lockBase,  \* ghost [Trees -> Int]: base when the current marker appeared; -1 when none
  frozen,    \* ghost [Trees -> BOOLEAN]: a freeze marker was written to (or pulled into) this tree
  edited,    \* ghost [Trees -> BOOLEAN]: a person's first edit or acceptance committed here
  pc,        \* [Actors -> state]
  snap,      \* the e2e snapshot: was a marker present at setup?
  running    \* Sequential only: the actor mid-run, or "none"

vars == <<marker, origin, base, lockBase, frozen, edited, pc, snap, running>>

\* The tree holding PriorMarker at the start: prod, or none.
PriorTrees == IF PriorMarker = "none" THEN {} ELSE {"prod"}

Init ==
  /\ marker = [t \in Trees |-> IF t \in PriorTrees THEN PriorMarker ELSE "none"]
  /\ origin = IF PriorBackedUp THEN PriorMarker ELSE "none"
  /\ base = [t \in Trees |-> 0]
  /\ lockBase = [t \in Trees |-> IF t \in PriorTrees THEN 0 ELSE -1]
  /\ frozen = [t \in Trees |-> t \in PriorTrees /\ PriorMarker = "freeze"]
  /\ edited = [t \in Trees |-> t \in PriorTrees /\ PriorMarker = "editing"]
  /\ pc = [a \in Actors |-> "idle"]
  /\ snap = FALSE
  /\ running = "none"

\* May actor a take a step? Under Sequential only the actor mid-run, or any actor when none is.
May(a) == ~Sequential \/ running \in {"none", a}
Begin(a) == running' = IF Sequential THEN a ELSE running
End == running' = "none"

\* Change tree t's marker to m, keeping the lockBase ghost in step.
SetMarker(t, m) ==
  /\ marker' = [marker EXCEPT ![t] = m]
  /\ lockBase' = [lockBase EXCEPT ![t] =
       IF m = "none" THEN -1 ELSE IF marker[t] = "none" THEN base[t] ELSE lockBase[t]]

\* ── api-translate ──
IsMtLocked(t) == marker[t] # "none"   \* isMtLocked: any marker, readable or not

\* Both of api-translate's lock reads (at the plan, and since §C253 F1 just before the write) are this
\* one read of the local tree. check.sh's at-ignores-lock mutant makes it FALSE, removing both.
AtSeesLock == IsMtLocked("dev")
\* §C253 F4: the fetch's read of origin/main. On one tree there is no origin to differ from. check.sh's
\* at-ignores-origin mutant makes it FALSE.
AtSeesOriginLock == TwoTrees /\ origin # "none"

AtPlan ==
  /\ "at" \in Actors /\ pc["at"] = "idle" /\ May("at")
  /\ IF AtSeesLock
       THEN pc' = [pc EXCEPT !["at"] = "done"] /\ End          \* 'locked-skip'
       ELSE pc' = [pc EXCEPT !["at"] = "fetch"] /\ Begin("at")
  /\ UNCHANGED <<marker, origin, base, lockBase, frozen, edited, snap>>

\* §C253 F4: before the client exists, fetch origin/main and refuse on a marker it holds that this
\* tree lacks (a unit locked here never reaches this step: AtPlan skipped it).
AtFetch ==
  /\ "at" \in Actors /\ pc["at"] = "fetch" /\ May("at")
  /\ IF AtSeesOriginLock
       THEN pc' = [pc EXCEPT !["at"] = "refused"] /\ End     \* nothing sent
       ELSE pc' = [pc EXCEPT !["at"] = "paid"] /\ UNCHANGED running  \* the paid call starts
  /\ UNCHANGED <<marker, origin, base, lockBase, frozen, edited, snap>>

\* §C253 F1: after the paid call, the lock is read again just before the write.
AtReread ==
  /\ "at" \in Actors /\ pc["at"] = "paid" /\ May("at")
  /\ IF AtSeesLock
       THEN pc' = [pc EXCEPT !["at"] = "skipped"] /\ End       \* MT_LOCKED_DURING_RUN: nothing written
       ELSE pc' = [pc EXCEPT !["at"] = "write"] /\ UNCHANGED running
  /\ UNCHANGED <<marker, origin, base, lockBase, frozen, edited, snap>>

AtWrite ==
  /\ "at" \in Actors /\ pc["at"] = "write" /\ May("at")
  /\ base' = [base EXCEPT !["dev"] = @ + 1]
  /\ pc' = [pc EXCEPT !["at"] = "done"] /\ End
  /\ UNCHANGED <<marker, origin, lockBase, frozen, edited, snap>>

\* ── the server's first save (writeMtLock) ──
\* writeMtLock's view of an existing marker: its existsSync, and (since §C253 F2) its exclusive create's
\* EEXIST. check.sh's srv-sees-no-marker mutant makes it FALSE, removing both.
SrvSeesMarker(t) == marker[t] # "none"
\* TRUE: SrvWrite is an exclusive create ('wx', §C253 F2). check.sh's mutant makes it FALSE (flag 'w').
SrvCreatesExclusively == TRUE

SrvSave ==
  LET t == TreeOf("srv") IN
  /\ "srv" \in Actors /\ pc["srv"] = "idle" /\ May("srv")
  /\ edited' = [edited EXCEPT ![t] = TRUE]
  /\ IF SrvSeesMarker(t)
       THEN pc' = [pc EXCEPT !["srv"] = "done"] /\ End          \* existsSync: no-op
       ELSE pc' = [pc EXCEPT !["srv"] = "write"] /\ Begin("srv")
  /\ UNCHANGED <<marker, origin, base, lockBase, frozen, snap>>

SrvWrite ==
  LET t == TreeOf("srv") IN
  /\ "srv" \in Actors /\ pc["srv"] = "write" /\ May("srv")
  /\ IF SrvCreatesExclusively /\ SrvSeesMarker(t)
       THEN UNCHANGED <<marker, lockBase>>                      \* EEXIST: keep it, return quietly
       ELSE SetMarker(t, "editing")
  /\ pc' = [pc EXCEPT !["srv"] = "done"] /\ End
  /\ UNCHANGED <<origin, base, frozen, edited, snap>>

\* ── study-freeze markers --write (writeFreezeLock) ──
FzCheck ==
  LET t == TreeOf("fz") IN
  /\ "fz" \in Actors /\ pc["fz"] = "idle" /\ May("fz")
  /\ IF marker[t] = "none"
       THEN pc' = [pc EXCEPT !["fz"] = "create"] /\ Begin("fz")
       ELSE pc' = [pc EXCEPT !["fz"] = "done"] /\ End           \* 'already', or FOREIGN refusal
  /\ UNCHANGED <<marker, origin, base, lockBase, frozen, edited, snap>>

FzCreate ==
  LET t == TreeOf("fz") IN
  /\ "fz" \in Actors /\ pc["fz"] = "create" /\ May("fz")
  /\ IF marker[t] = "none"
       THEN SetMarker(t, "freeze") /\ frozen' = [frozen EXCEPT ![t] = TRUE]
       ELSE UNCHANGED <<marker, lockBase, frozen>>              \* EEXIST: re-read, never write
  /\ pc' = [pc EXCEPT !["fz"] = "done"] /\ End
  /\ UNCHANGED <<origin, base, edited, snap>>

\* ── the Playwright run on the dev tree ──
E2eSnap ==
  /\ "e2e" \in Actors /\ pc["e2e"] = "idle" /\ May("e2e")
  /\ snap' = (marker["dev"] # "none")
  /\ pc' = [pc EXCEPT !["e2e"] = "saved?"] /\ Begin("e2e")
  /\ UNCHANGED <<marker, origin, base, lockBase, frozen, edited>>

E2eSave ==
  /\ "e2e" \in Actors /\ pc["e2e"] = "saved?" /\ May("e2e")
  /\ IF marker["dev"] = "none" THEN SetMarker("dev", "editing") ELSE UNCHANGED <<marker, lockBase>>
  /\ pc' = [pc EXCEPT !["e2e"] = "sweep"]
  /\ UNCHANGED <<origin, base, frozen, edited, snap, running>>

\* TRUE: the sweep keeps a freeze marker whatever its snapshot says (§C253 F3). check.sh's mutant: FALSE.
SweepKeepsFreeze == TRUE

E2eSweep ==
  /\ "e2e" \in Actors /\ pc["e2e"] = "sweep" /\ May("e2e")
  /\ IF marker["dev"] # "none" /\ ~snap /\ ~(SweepKeepsFreeze /\ marker["dev"] = "freeze")
       THEN SetMarker("dev", "none") ELSE UNCHANGED <<marker, lockBase>>
  /\ pc' = [pc EXCEPT !["e2e"] = "done"] /\ End
  /\ UNCHANGED <<origin, base, frozen, edited, snap>>

\* ── the Fable layer writer (tools/promote-fable-layer.js) ──
\* TRUE: a target that exists with different bytes is refused. The mutant in check.sh makes it FALSE.
PfRefusesDifferent == TRUE
\* The replace proof (§C292, amended 2026-12-05): only the build the files' own provenance records may
\* be replaced. check.sh's pf-replaces-without-proof mutant makes it TRUE. (The segments entry is not a
\* separate guard in the code: without one, the recorded build is what promote builds, identical bytes,
\* or it records a re-request and promote refuses to drop it.)
PfReplaceProof == PfExisting = "recorded"
\* [USER], 2026-12-05: the replace is refused while the unit's MT lock is an editing marker (any marker
\* but the freeze bytes); a freeze marker is a re-cut [USER] authorises. check.sh's pf-ignores-editing-lock
\* mutant makes it FALSE.
PfRefusesEditingLock == TRUE

\* What the check phase decides, from what it reads: "done" (identical bytes, or refused for different
\* bytes), "locked" (the replace refused: the unit is locked for editing), or "write".
PfOutcome ==
  IF PfExisting = "built" THEN "done"
  ELSE IF PfSegmentsEntry /\ PfReplaceProof
    THEN IF PfRefusesEditingLock /\ marker[TreeOf("pf")] = "editing" THEN "locked" ELSE "write"
  ELSE IF PfRefusesDifferent THEN "done"
  ELSE "write"                                                     \* overwritten (the mutant)

PfCheck ==
  /\ "pf" \in Actors /\ pc["pf"] = "idle" /\ May("pf")
  /\ pc' = [pc EXCEPT !["pf"] = PfOutcome]
  /\ IF PfOutcome = "write" THEN Begin("pf") ELSE UNCHANGED running
  /\ UNCHANGED <<marker, origin, base, lockBase, frozen, edited, snap>>

PfWrite ==
  /\ "pf" \in Actors /\ pc["pf"] = "write" /\ May("pf")
  /\ base' = [base EXCEPT ![TreeOf("pf")] = @ + 1]
  /\ pc' = [pc EXCEPT !["pf"] = "done"] /\ End
  /\ UNCHANGED <<marker, origin, lockBase, frozen, edited, snap>>

\* ── git between the trees ──
\* The content backup: prod's marker reaches origin/main only when this runs.
Backup ==
  /\ TwoTrees /\ (~Sequential \/ running = "none")
  /\ marker["prod"] # "none" /\ origin # marker["prod"]
  /\ origin' = marker["prod"]
  /\ UNCHANGED <<marker, base, lockBase, frozen, edited, pc, snap, running>>

Pull ==
  /\ TwoTrees /\ (~Sequential \/ running = "none")
  /\ marker["dev"] = "none" /\ origin # "none"
  /\ SetMarker("dev", origin)
  /\ frozen' = [frozen EXCEPT !["dev"] = @ \/ origin = "freeze"]
  /\ UNCHANGED <<origin, base, edited, pc, snap, running>>

Push ==
  /\ TwoTrees /\ (~Sequential \/ running = "none")
  /\ base["dev"] > base["prod"]
  /\ base' = [base EXCEPT !["prod"] = base["dev"]]
  /\ UNCHANGED <<marker, origin, lockBase, frozen, edited, pc, snap, running>>

Next ==
  \/ AtPlan \/ AtFetch \/ AtReread \/ AtWrite \/ SrvSave \/ SrvWrite \/ FzCheck \/ FzCreate
  \/ E2eSnap \/ E2eSave \/ E2eSweep \/ PfCheck \/ PfWrite \/ Backup \/ Pull \/ Push

Spec == Init /\ [][Next]_vars

\* ── RULES ──
\* While a marker exists, the unit's served MT is what it was when the marker appeared.
BaseFixedWhileLocked == \A t \in Trees : marker[t] # "none" => base[t] = lockBase[t]
\* A freeze marker, once written, stays, with the freeze bytes.
FreezeKept == \A t \in Trees : frozen[t] => marker[t] = "freeze"
\* A module a person has edited has a marker, once writeMtLock has had its turn. (Between the edit
\* row's commit and the marker write the code is unlocked by design; what another process does in
\* that gap is BaseFixedWhileLocked's business. Holding this rule there too was a modelling error.)
SrvWriting == "srv" \in Actors /\ pc["srv"] = "write"
LockedOnceEdited == \A t \in Trees : edited[t] /\ ~SrvWriting => marker[t] # "none"

\* Reachability witness (check.sh expects it violated): the promoter's step can be taken.
PfNotDone == "pf" \in Actors => pc["pf"] # "done"
\* Reachability witness (check.sh expects it violated, with a segments entry and the recorded build):
\* the §C292 replace is taken, so a configuration where it is refused does not pass because it cannot fire.
PfNeverReplaces == base["dev"] = 0
\* Reachability witness (check.sh expects it violated, with a segments entry, the recorded build and an
\* editor's save): the replace's refusal for an editing lock is taken, so the configuration where it
\* holds does not pass because the refusal cannot fire.
PfNotLockRefused == "pf" \in Actors => pc["pf"] # "locked"
\* By design, and a limit (check.sh expects it violated with "pf", "fz", "srv"): on a frozen unit an editor's
\* first save writes no editing marker (SrvSave's existsSync no-op), so the marker stays the freeze marker and
\* promote decides to replace a unit someone has edited. The replace is then a re-cut, which [USER]
\* authorises; promote cannot tell that decision whether the unit was edited.
PfNeverWritesAfterEditUnderFreeze ==
  ~(pc["pf"] = "write" /\ edited[TreeOf("pf")] /\ marker[TreeOf("pf")] = "freeze")
\* Reachability witness (check.sh expects it violated): the F1 re-read's skip is taken, so a passing
\* run is not passing because the skip branch can never fire.
AtNotSkipped == "at" \in Actors => pc["at"] # "skipped"
\* Reachability witness (check.sh expects it violated): the F4 fetch's refusal is taken.
AtNotRefused == "at" \in Actors => pc["at"] # "refused"

\* For check.sh's F4-residual-lock-after-fetch configuration only (an ACTION_CONSTRAINT, not a rule):
\* prod's marker writers start only once api-translate has fetched, so every path that configuration
\* finds is a marker made after the fetch, never one already on prod and not yet backed up (that one
\* has its own configuration, through PriorMarker).
AtFetched == pc["at"] \notin {"idle", "fetch"}
MarkersOnlyAfterFetch ==
  \A a \in Actors \cap {"srv", "fz"} : (pc[a] = "idle" /\ pc'[a] # "idle") => AtFetched

TypeOK ==
  /\ marker \in [Trees -> {"none", "editing", "freeze"}]
  /\ origin \in {"none", "editing", "freeze"}
  /\ running \in Actors \cup {"none"}
=============================================================================

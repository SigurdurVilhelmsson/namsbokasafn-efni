--------------------------- MODULE ResearchWithdrawal ---------------------------
(***************************************************************************)
(* The research-withdrawal lifecycle (G1.1 + G1.2, spec 2026-11-03 §5.15,  *)
(* §5.16, §5.17) across its processes and its two database files, with the *)
(* withdrawal ledger of §C252 (design docs/superpowers/specs/              *)
(* 2026-12-03-c252-withdrawal-ledger-design.md).                           *)
(*                                                                         *)
(* PROMISE (consent text, spec §5.15): once an editor withdraws an          *)
(* interval, nothing more is captured for it, and its rows are gone from   *)
(* the live files once the deletion is recorded done.                      *)
(*                                                                         *)
(* One editor, interval ids {1, 2}, at most one copy of each file at a     *)
(* time. AN INTERVAL IS AN (id, generation) PAIR: research_consent's       *)
(* AUTOINCREMENT sequence lives in sessions.db, so a restore rolls it back *)
(* and issues an id again; the generation is that issue (in the code, the  *)
(* starting row's given_at_ms). gen[i] is the generation whose starting row *)
(* sessions.db holds at id i (0: none). Every action is one indivisible    *)
(* step in the code, and names it:                                         *)
(*  - the SERVER is one synchronous Node process (better-sqlite3, no await *)
(*    in the record chain, no cluster), so a request is one atomic step.   *)
(*    The withdraw route is TWO commits (withdraw, then                    *)
(*    deleteIntervalRowsNow, which also writes the ledger row) with a      *)
(*    crash possible between them. A request whose research write is the   *)
(*    first since the restart OPENS the file in that same step, and the    *)
(*    open reconciles the ledger (researchDb.attemptOpen).                 *)
(*  - research-withdrawal.js is a SEPARATE process run by research-        *)
(*    backup.sh; it reconciles the ledger first, then each commit is a     *)
(*    step, so server steps interleave with it.                            *)
(*  - restores need the service stopped; each is one step, and the server  *)
(*    restarts after it (opened = FALSE until its next open).              *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

\* Which restore runbook steps are in the model, and the stated assumptions (see each config in check.sh):
\*   GapAssumption  — a sessions.db restore lands only once every withdrawal has had its ledger write attempted
\*                    (the route's second commit, or a reconcile since): the design's residual §8.2 is the gap.
\*   ReuseWindowOn  — a consent may be recorded before the research file has opened since a restart: the floor
\*                    has not run yet, so an id can be issued again (the design's residual §8.3).
CONSTANTS SessionsRestoreOn, ResearchRestoreOn, GapAssumption, ReuseWindowOn

Intervals == {1, 2}
Gens == {1, 2}

VARIABLES
  \* sessions.db (research_consent rows, research_capture_losses rows, the AUTOINCREMENT sequence)
  consent,      \* [Intervals -> {"none","live","withdrawn"}]  the row at id i (withdrawn_at_ms)
  done,         \* [Intervals -> BOOLEAN]                       its deletion_done_at_ms set
  gen,          \* [Intervals -> 0..2]                          which generation's row it is (0: none)
  seq,          \* 0..2: sqlite_sequence for research_consent; the next interval takes seq + 1
  losses,       \* SUBSET (Intervals \X Gens): loss rows (the code keys them on the id; deleted by id)
  \* research.db
  keys,         \* [Intervals -> 0..2]: the editor_keys row at id i, and the generation that minted it (0: none).
                \* editor_keys is keyed on the BARE id, so a later generation at id i finds the earlier one's row.
  events,       \* SUBSET Intervals: per-key data rows under the key at id i: research_events (and items),
                \* research_sessions, research_session_ends, research_ticks (B1 spec §7.10). One variable is
                \* sound because every path that deletes one deletes them all in ONE transaction
                \* (deleteIntervalRowsNow; runWithdrawal's research transaction, which research-restore.js
                \* runs too; runRetention's), and every writer (researchLog.record; researchTicks.openSession,
                \* ingestTicks) writes in one synchronous step: Capture. A path that deletes them separately
                \* needs its own variable here, not this comment.
  ledger,       \* SUBSET (Intervals \X Gens): withdrawal_ledger rows (interval id, its start = the generation)
  \* research-withdrawal.js, a separate process
  spc,          \* "idle" | "lossdel" | "resdel" | "record"
  sdue,         \* the due set it computed after its reconcile (dueIntervals)
  \* copies: the newest local copy of each file
  scriptOk,     \* research-backup.sh: the withdrawal script exited 0 this cycle (may copy)
  partial,      \* research-backup.js takeCopy: the copy taken, before its re-check
  rcopy,        \* [has, keys, events, ledger]: the kept research copy; has = FALSE means none yet
  scopy,        \* [has, consent, done, gen, seq, losses]
  \* the server
  opened,       \* the research file has opened since the last (re)start: its open reconciled the ledger
  reconciled,   \* a reconcile (the server's open, the script's, a restore's purge) has run since the last restart
  \* GHOSTS: the truth, which no restore can undo
  issued,       \* [Intervals -> 0..2]: generations ever issued at id i
  withdrew,     \* SUBSET (Intervals \X Gens): the editor withdrew these, at some point
  pending,      \* SUBSET (Intervals \X Gens): withdrawn, and no ledger write attempted since (GapAssumption)
  capturedAfter,\* an event or an attributed loss row was written for an interval already withdrawn
  falseDone,    \* a deletion was recorded done while rows of that interval remained
  dirtyCopy,    \* a research copy was kept holding rows of an interval already withdrawn
  mixed,        \* a write went under a key another generation minted
  wrongWithdraw \* a reapply withdrew a generation that never withdrew

vars == <<consent, done, gen, seq, losses, keys, events, ledger, spc, sdue, scriptOk, partial, rcopy, scopy,
          opened, reconciled, issued, withdrew, pending, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

Live == {i \in Intervals : consent[i] = "live"}
NoKeys == [i \in Intervals |-> 0]
EmptyPartial == [has |-> FALSE, keys |-> NoKeys, events |-> {}, ledger |-> {}, wd |-> {}]

MaxOf(S) == CHOOSE x \in S : \A y \in S : y <= x

\* research-withdrawal.js dueIntervals, over a state c/d (sessions.db) and k/l (the research file): withdrawn, and not
\* done or its key row back; and (§C252) an id the ledger holds that no consent row carries, while its key row stays.
\* research-restore.js purges the staged copy with the same function.
LedgerOnly(c, k, l) == {i \in Intervals : c[i] = "none" /\ k[i] # 0 /\ \E x \in Gens : <<i, x>> \in l}
DueFor(c, d, k, l) == {i \in Intervals : c[i] = "withdrawn" /\ (~d[i] \/ k[i] # 0)} \cup LedgerOnly(c, k, l)
Due == DueFor(consent, done, keys, ledger)

\* THE RECONCILE (server/lib/withdrawalLedger.js), over the current sessions.db:
\* gap fill: every withdrawn row's (id, generation) into the ledger;
GapFill(l) == l \cup {<<i, gen[i]>> : i \in {j \in Intervals : consent[j] = "withdrawn"}}
\* reapply: a live row whose (id, generation) the ledger holds is withdrawn again (the same id AND start);
Reapply(c, g, l) == [i \in Intervals |-> IF c[i] = "live" /\ <<i, g[i]>> \in l THEN "withdrawn" ELSE c[i]]
ReapplyAtOpen(c, g, l) == Reapply(c, g, l)
ReapplyInCycle(c, g, l) == Reapply(c, g, l)
\* id floor: the sequence rises to the highest id the research file knows.
Floor(s, k, l) == MaxOf({s} \cup {i \in Intervals : k[i] # 0} \cup {p[1] : p \in l})
\* the ghost: a reapply that withdrew a generation which never withdrew
WrongWithdrawals(c, c2) == \E i \in Intervals : c[i] = "live" /\ c2[i] = "withdrawn" /\ <<i, gen[i]>> \notin withdrew

\* the write guard (researchLog.writeEvent, researchTicks.writeSession / writeBatch)
Guard(i, l) == <<i, gen[i]>> \notin l
\* the loss re-check (researchLog.lose): no loss for an interval this request's open just withdrew
ReCheck(c, i) == c[i] = "live"
\* [USER]'s ruling B (researchLog.lose against researchDb.openedSinceStart): a loss names its interval only once the
\* file has opened since the restart
Attributed == opened

Init ==
  /\ consent = [i \in Intervals |-> "none"]
  /\ done = [i \in Intervals |-> FALSE]
  /\ gen = [i \in Intervals |-> 0]
  /\ seq = 0
  /\ losses = {} /\ keys = NoKeys /\ events = {} /\ ledger = {}
  /\ spc = "idle" /\ sdue = {}
  /\ scriptOk = FALSE
  /\ partial = EmptyPartial
  /\ rcopy = [has |-> FALSE, keys |-> NoKeys, events |-> {}, ledger |-> {}]
  /\ scopy = [has |-> FALSE, consent |-> [i \in Intervals |-> "none"], done |-> [i \in Intervals |-> FALSE],
              gen |-> [i \in Intervals |-> 0], seq |-> 0, losses |-> {}]
  /\ opened = TRUE /\ reconciled = TRUE
  /\ issued = [i \in Intervals |-> 0]
  /\ withdrew = {} /\ pending = {}
  /\ capturedAfter = FALSE /\ falseDone = FALSE /\ dirtyCopy = FALSE /\ mixed = FALSE /\ wrongWithdraw = FALSE

---------------------------------------------------------------------------
\* SERVER (one process, each action atomic)

\* researchConsent.recordDecision 'consented': a new interval at id seq + 1 (AUTOINCREMENT). One editor: no live
\* interval. researchLog.ensureKey mints its key in the same request when the file is open ('exists' when a key row
\* is already at that id). ASSUMPTION unless ReuseWindowOn: no consent before the research file has opened since a
\* restart (openAtBoot runs before the server listens; only a file unreadable at that start leaves the window).
Consent ==
  /\ Live = {} /\ seq < 2
  /\ ReuseWindowOn \/ opened
  /\ LET i == seq + 1
         g == issued[seq + 1] + 1
     IN /\ issued[i] < 2
        /\ consent' = [consent EXCEPT ![i] = "live"]
        /\ done' = [done EXCEPT ![i] = FALSE]
        /\ gen' = [gen EXCEPT ![i] = g]
        /\ issued' = [issued EXCEPT ![i] = g]
        /\ seq' = i
        /\ keys' = IF opened /\ keys[i] = 0 THEN [keys EXCEPT ![i] = g] ELSE keys
  /\ UNCHANGED <<losses, events, ledger, spc, sdue, scriptOk, partial, rcopy, scopy, opened, reconciled,
                 withdrew, pending, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* researchConsent.withdraw (its own commit), then the route calls deleteIntervalRowsNow.
\* RouteDelete may never come: a crash between the two commits.
WithdrawCommit(i) ==
  /\ consent[i] = "live"
  /\ consent' = [consent EXCEPT ![i] = "withdrawn"]
  /\ withdrew' = withdrew \cup {<<i, gen[i]>>}
  /\ pending' = pending \cup {<<i, gen[i]>>}
  /\ UNCHANGED <<done, gen, seq, losses, keys, events, ledger, spc, sdue, scriptOk, partial, rcopy, scopy,
                 opened, reconciled, issued, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* researchDeletion.deleteIntervalRowsNow: the ledger row first (§C252), then events+items by key (the key row stays),
\* then loss rows.
RouteDelete(i) ==
  /\ consent[i] = "withdrawn"
  /\ ledger' = ledger \cup {<<i, gen[i]>>}
  /\ events' = events \ {i}
  /\ losses' = {p \in losses : p[1] # i}
  /\ pending' = pending \ {<<i, gen[i]>>}
  /\ UNCHANGED <<consent, done, gen, seq, keys, spc, sdue, scriptOk, partial, rcopy, scopy, opened, reconciled,
                 issued, withdrew, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* A capture write for live interval i: the key minted at the first event if missing (writeEvent, writeSession).
Write(i) ==
  /\ events' = events \cup {i}
  /\ keys' = IF keys[i] = 0 THEN [keys EXCEPT ![i] = gen[i]] ELSE keys
  /\ mixed' = (mixed \/ (keys[i] # 0 /\ keys[i] # gen[i]))
  /\ capturedAfter' = (capturedAfter \/ <<i, gen[i]>> \in withdrew)

\* researchLog.record -> writeEvent (or the tick writers), the file already open: only while captureStateFor says
\* capturing (a live interval) and the write guard passes.
Capture ==
  /\ opened
  /\ \E i \in Live : Guard(i, ledger) /\ Write(i)
  /\ UNCHANGED <<consent, done, gen, seq, losses, ledger, spc, sdue, scriptOk, partial, rcopy, scopy, opened,
                 reconciled, issued, withdrew, pending, falseDone, dirtyCopy, wrongWithdraw>>

\* The same, in the request whose getHandle opens the file: capture was decided BEFORE the open (captureStateFor), the
\* open reconciles, and the write guard sees the result.
CaptureWithOpen ==
  /\ ~opened
  /\ \E i \in Live :
       LET l2 == GapFill(ledger)
           c2 == ReapplyAtOpen(consent, gen, l2)
       IN /\ ledger' = l2 /\ consent' = c2 /\ seq' = Floor(seq, keys, l2)
          /\ wrongWithdraw' = (wrongWithdraw \/ WrongWithdrawals(consent, c2))
          /\ IF Guard(i, l2) THEN Write(i) ELSE UNCHANGED <<events, keys, mixed, capturedAfter>>
  /\ opened' = TRUE /\ reconciled' = TRUE /\ pending' = {}
  /\ UNCHANGED <<done, gen, losses, spc, sdue, scriptOk, partial, rcopy, scopy, issued, withdrew, falseDone, dirtyCopy>>

\* researchLog.record -> lose -> researchConsent.recordLoss: a loss for a live interval. [USER]'s ruling B (design §6):
\* until the file has opened since the restart the loss carries no interval (consent-unknown), so no row of the
\* interval is written, and that branch changes nothing modelled.
Lose ==
  /\ \E i \in Live :
       IF Attributed
         THEN /\ losses' = losses \cup {<<i, gen[i]>>}
              /\ capturedAfter' = (capturedAfter \/ <<i, gen[i]>> \in withdrew)
         ELSE UNCHANGED <<losses, capturedAfter>>
  /\ UNCHANGED <<consent, done, gen, seq, keys, events, ledger, spc, sdue, scriptOk, partial, rcopy, scopy, opened,
                 reconciled, issued, withdrew, pending, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* A loss in the request whose open reconciles (the write then fails busy): the re-check reads the row again.
LoseWithOpen ==
  /\ ~opened
  /\ \E i \in Live :
       LET l2 == GapFill(ledger)
           c2 == ReapplyAtOpen(consent, gen, l2)
       IN /\ ledger' = l2 /\ consent' = c2 /\ seq' = Floor(seq, keys, l2)
          /\ wrongWithdraw' = (wrongWithdraw \/ WrongWithdrawals(consent, c2))
          /\ IF ReCheck(c2, i)
               THEN /\ losses' = losses \cup {<<i, gen[i]>>}
                    /\ capturedAfter' = (capturedAfter \/ <<i, gen[i]>> \in withdrew)
               ELSE UNCHANGED <<losses, capturedAfter>>
  /\ opened' = TRUE /\ reconciled' = TRUE /\ pending' = {}
  /\ UNCHANGED <<done, gen, keys, events, spc, sdue, scriptOk, partial, rcopy, scopy, issued, withdrew, falseDone,
                 dirtyCopy, mixed>>

\* researchDb.openAtBoot (or a lazy reopen) succeeding: the reconcile, with no write. It may come late: a research
\* file unreadable at the restart opens only when it is back.
OpenResearch ==
  /\ ~opened
  /\ LET l2 == GapFill(ledger)
         c2 == ReapplyAtOpen(consent, gen, l2)
     IN /\ ledger' = l2 /\ consent' = c2 /\ seq' = Floor(seq, keys, l2)
        /\ wrongWithdraw' = (wrongWithdraw \/ WrongWithdrawals(consent, c2))
  /\ opened' = TRUE /\ reconciled' = TRUE /\ pending' = {}
  /\ UNCHANGED <<done, gen, losses, keys, events, spc, sdue, scriptOk, partial, rcopy, scopy, issued, withdrew,
                 capturedAfter, falseDone, dirtyCopy, mixed>>

---------------------------------------------------------------------------
\* research-withdrawal.js (run --write by research-backup.sh before every copy). Each commit is a step; a crash
\* returns it to idle with nothing more done (ScriptCrash).

\* The run's start: the ledger steps (gap fill, reapply, floor), then dueIntervals. Nothing due: it exits 0 having
\* deleted nothing. ~partial.has: research-backup.sh runs the script, then the copy and its re-check, in sequence,
\* every 6 h, so no withdrawal run starts between a copy and its re-check. ASSUMPTION, not enforced (no lock): an
\* admin's hand run of research-withdrawal.js --write in those seconds, or an overlapping cycle, would let the
\* re-check pass on a copy that holds an interval withdrawn just before it.
ScriptStart ==
  /\ spc = "idle" /\ ~partial.has
  /\ LET l2 == GapFill(ledger)
         c2 == ReapplyInCycle(consent, gen, l2)
         d2 == DueFor(c2, done, keys, l2)
     IN /\ ledger' = l2 /\ consent' = c2 /\ seq' = Floor(seq, keys, l2)
        /\ wrongWithdraw' = (wrongWithdraw \/ WrongWithdrawals(consent, c2))
        /\ IF d2 = {}
             THEN scriptOk' = TRUE /\ UNCHANGED <<spc, sdue>>
             ELSE spc' = "lossdel" /\ sdue' = d2 /\ UNCHANGED scriptOk
  /\ reconciled' = TRUE /\ pending' = {}
  /\ UNCHANGED <<done, gen, losses, keys, events, partial, rcopy, scopy, opened, issued, withdrew, capturedAfter,
                 falseDone, dirtyCopy, mixed>>

\* the loss rows, one sessions.db transaction (first: decision 6), by interval id
ScriptLossDelete ==
  /\ spc = "lossdel"
  /\ losses' = {p \in losses : p[1] \notin sdue}
  /\ spc' = "resdel"
  /\ UNCHANGED <<consent, done, gen, seq, keys, events, ledger, sdue, scriptOk, partial, rcopy, scopy, opened,
                 reconciled, issued, withdrew, pending, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* items, events, then the key row, one immediate research.db transaction
ScriptResearchDelete ==
  /\ spc = "resdel"
  /\ events' = events \ sdue
  /\ keys' = [i \in Intervals |-> IF i \in sdue THEN 0 ELSE keys[i]]
  /\ spc' = "record"
  /\ UNCHANGED <<consent, done, gen, seq, losses, ledger, sdue, scriptOk, partial, rcopy, scopy, opened, reconciled,
                 issued, withdrew, pending, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* compact + byte scan + exports, then the record: deletion_done_at_ms set (first time only; no row, no update).
\* falseDone: recorded while the interval still has rows in a live file.
ScriptRecord ==
  /\ spc = "record"
  /\ done' = [i \in Intervals |-> done[i] \/ (i \in sdue /\ consent[i] # "none")]
  /\ falseDone' = (falseDone \/ \E i \in sdue : keys[i] # 0 \/ i \in events \/ \E p \in losses : p[1] = i)
  /\ spc' = "idle" /\ sdue' = {} /\ scriptOk' = TRUE
  /\ UNCHANGED <<consent, gen, seq, losses, keys, events, ledger, partial, rcopy, scopy, opened, reconciled, issued,
                 withdrew, pending, capturedAfter, dirtyCopy, mixed, wrongWithdraw>>

ScriptCrash ==
  /\ spc # "idle"
  /\ spc' = "idle" /\ sdue' = {} /\ scriptOk' = FALSE
  /\ UNCHANGED <<consent, done, gen, seq, losses, keys, events, ledger, partial, rcopy, scopy, opened, reconciled,
                 issued, withdrew, pending, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

---------------------------------------------------------------------------
\* COPIES AND RESTORES

\* research-backup.js takeCopy, part 1: the online backup, only after the script exited 0 this cycle.
ResearchCopyTake ==
  /\ scriptOk /\ ~partial.has /\ spc = "idle"
  /\ partial' = [has |-> TRUE, keys |-> keys, events |-> events, ledger |-> ledger, wd |-> withdrew]
  /\ scriptOk' = FALSE
  /\ UNCHANGED <<consent, done, gen, seq, losses, keys, events, ledger, spc, sdue, rcopy, scopy, opened, reconciled,
                 issued, withdrew, pending, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* takeCopy, part 2: re-read dueIntervals AFTER the copy; keep it only when nothing is due (spec §5.15,
\* decision 25). dirtyCopy: the kept copy holds the key (so the rows) of an interval withdrawn before it was taken.
ResearchCopyKeep ==
  /\ partial.has /\ Due = {}
  /\ rcopy' = [has |-> TRUE, keys |-> partial.keys, events |-> partial.events, ledger |-> partial.ledger]
  /\ dirtyCopy' = (dirtyCopy \/ \E p \in partial.wd : partial.keys[p[1]] = p[2])
  /\ partial' = EmptyPartial
  /\ UNCHANGED <<consent, done, gen, seq, losses, keys, events, ledger, spc, sdue, scriptOk, scopy, opened,
                 reconciled, issued, withdrew, pending, capturedAfter, falseDone, mixed, wrongWithdraw>>

ResearchCopyDiscard ==
  /\ partial.has /\ Due # {}
  /\ partial' = EmptyPartial
  /\ UNCHANGED <<consent, done, gen, seq, losses, keys, events, ledger, spc, sdue, scriptOk, rcopy, scopy, opened,
                 reconciled, issued, withdrew, pending, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* backup-db.sh: sessions.db's own copy, on its own schedule, any time.
SessionsCopy ==
  /\ scopy' = [has |-> TRUE, consent |-> consent, done |-> done, gen |-> gen, seq |-> seq, losses |-> losses]
  /\ UNCHANGED <<consent, done, gen, seq, losses, keys, events, ledger, spc, sdue, scriptOk, partial, rcopy, opened,
                 reconciled, issued, withdrew, pending, capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

\* research-restore.js (service stopped, script idle): stage the copy, run the withdrawal script's ledger steps and
\* purge on it against the CURRENT sessions.db (the gap fill brings in every withdrawal since the copy; the reapply
\* writes into sessions.db), then put it live; the purge records those intervals done. The server restarts.
\* ~partial.has: the same ASSUMPTION as ScriptStart's.
ResearchRestore ==
  /\ ResearchRestoreOn
  /\ rcopy.has /\ spc = "idle" /\ ~partial.has
  /\ LET l2 == GapFill(rcopy.ledger)
         c2 == ReapplyInCycle(consent, gen, l2)
         staleDue == DueFor(c2, done, rcopy.keys, l2)
     IN /\ keys' = [i \in Intervals |-> IF i \in staleDue THEN 0 ELSE rcopy.keys[i]]
        /\ events' = rcopy.events \ staleDue
        /\ losses' = {p \in losses : p[1] \notin staleDue}
        /\ done' = [i \in Intervals |-> done[i] \/ (i \in staleDue /\ c2[i] # "none")]
        /\ ledger' = l2 /\ consent' = c2 /\ seq' = Floor(seq, rcopy.keys, l2)
        /\ wrongWithdraw' = (wrongWithdraw \/ WrongWithdrawals(consent, c2))
  /\ opened' = FALSE /\ reconciled' = TRUE /\ pending' = {}
  /\ UNCHANGED <<gen, spc, sdue, scriptOk, partial, rcopy, scopy, issued, withdrew, capturedAfter, falseDone,
                 dirtyCopy, mixed>>

\* docs/technical/backup-and-restore.md "Restore runbook": copy the newest sessions.db copy into place and restart.
\* The restart's open reconciles the ledger (OpenResearch, or the first request's CaptureWithOpen / LoseWithOpen).
\* ASSUMPTION: the restore does not land between a cycle's withdrawal run and its copy (seconds apart in research-
\* backup.sh): the copy's re-check would read the restored sessions.db before any reconcile, and could keep a copy
\* holding a withdrawn interval's rows (a research restore still purges them before they go live).
SessionsRestore ==
  /\ SessionsRestoreOn
  /\ scopy.has /\ spc = "idle" /\ ~scriptOk /\ ~partial.has
  /\ GapAssumption => pending = {}
  /\ consent' = scopy.consent /\ done' = scopy.done /\ gen' = scopy.gen /\ seq' = scopy.seq
  /\ losses' = scopy.losses
  /\ opened' = FALSE /\ reconciled' = FALSE
  /\ UNCHANGED <<keys, events, ledger, spc, sdue, scriptOk, partial, rcopy, scopy, issued, withdrew, pending,
                 capturedAfter, falseDone, dirtyCopy, mixed, wrongWithdraw>>

Next ==
  \/ Consent
  \/ \E i \in Intervals : WithdrawCommit(i) \/ RouteDelete(i)
  \/ Capture \/ CaptureWithOpen \/ Lose \/ LoseWithOpen \/ OpenResearch
  \/ ScriptStart \/ ScriptLossDelete \/ ScriptResearchDelete \/ ScriptRecord \/ ScriptCrash
  \/ ResearchCopyTake \/ ResearchCopyKeep \/ ResearchCopyDiscard \/ SessionsCopy \/ ResearchRestore \/ SessionsRestore

Spec == Init /\ [][Next]_vars

---------------------------------------------------------------------------
\* RULES

\* Nothing is captured for an interval the editor has withdrawn.
NoCaptureAfterWithdrawal == ~capturedAfter

\* deletion_done_at_ms is recorded only when that interval has no rows left in a live file.
DoneOnlyWhenTrue == ~falseDone

\* No research copy taken after a withdrawal holds that interval's rows (spec §5.15).
CopyAfterWithdrawalClean == ~dirtyCopy

\* When nothing is due, no deletion is running AND the ledger has been reconciled since the last restart, no
\* withdrawn interval has rows in a live file. (§C252 restated it: before that reconcile the server cannot know of a
\* withdrawal a sessions.db restore removed; the reconcile then makes it due.)
QuiescentClean ==
  (spc = "idle" /\ Due = {} /\ reconciled) =>
    \A p \in withdrew : keys[p[1]] # p[2] /\ p \notin losses

\* No write goes under a key another interval minted (§C252: editor_keys is keyed on the bare id).
NoKeyShared == ~mixed

\* A reapply never withdraws an interval whose editor did not withdraw it (§C252: the start-time match).
NoWithdrawalOfOthers == ~wrongWithdraw

=============================================================================

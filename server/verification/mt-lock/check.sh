#!/bin/sh
# Check the MT lock / study-freeze model (MtLock.tla) with TLC, then replay its findings on the real code.
# Exits 0 only when all four hold:
#   1. the rules hold when the writers never overlap (Sequential, one tree, every actor);
#   2. each known finding still fails, on its own rule, in its own configuration (narrow pins: a finding
#      configuration failing on a DIFFERENT rule is an error too), and each fixed finding's configuration
#      (§C253 F2, F3, and F4's guard; the §C292 replace under an editing lock) now passes; the Fable
#      writer's step, its replace and that replace's lock refusal, the F1 re-read's skip and the F4
#      fetch's refusal are reachable; the replace under a freeze marker (a re-cut [USER] authorises)
#      still happens;
#   3. each model mutant (one guard the model credits to the code removed) fails on the rule it protects;
#   4. replay.mjs: every finding still reproduces on the real functions and every real guard holds.
# Usage: sh server/verification/mt-lock/check.sh   (TLC jar from TLA2TOOLS_JAR or the cache; well under a minute)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
jar=${TLA2TOOLS_JAR:-$HOME/.cache/tla/v1.7.4/tla2tools.jar}
want_sha=936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88   # tla2tools.jar v1.7.4

if [ ! -f "$jar" ]; then
  echo "TLC not found at $jar. Install it (see .claude/skills/verify-mt-lock/SKILL.md)." >&2
  exit 2
fi
got_sha=$(sha256sum "$jar" | cut -d' ' -f1)
if [ "$got_sha" != "$want_sha" ]; then
  echo "TLC jar hash $got_sha is not v1.7.4's ($want_sha); refusing to trust its verdicts." >&2
  exit 2
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
fail=0
ALL='{"at", "srv", "fz", "e2e", "pf"}'
# The Fable writer's inputs (what promote reads): no segments entry, and existing bytes that differ and
# are not a recorded build, unless a block below sets them for its own configuration and resets them.
pf_entry=FALSE
pf_existing=other

# consts ACTORS TWOTREES SEQUENTIAL [PRIOR_MARKER PRIOR_BACKED_UP]: the CONSTANT lines of a config
consts() {
  echo 'SPECIFICATION Spec'; echo "CONSTANT Actors = $1"; echo "CONSTANT TwoTrees = $2"
  echo "CONSTANT Sequential = $3"
  echo "CONSTANT PriorMarker = \"${4:-none}\""; echo "CONSTANT PriorBackedUp = ${5:-FALSE}"
  echo "CONSTANT PfSegmentsEntry = $pf_entry"; echo "CONSTANT PfExisting = \"$pf_existing\""
}
# cfg FILE ACTORS TWOTREES SEQUENTIAL [PRIOR_MARKER PRIOR_BACKED_UP ACTION_CONSTRAINT]: a config checking
# every rule
cfg() {
  { consts "$2" "$3" "$4" "${5:-none}" "${6:-FALSE}"
    if [ -n "${7:-}" ]; then echo "ACTION_CONSTRAINT $7"; fi
    for inv in TypeOK BaseFixedWhileLocked FreezeKept LockedOnceEdited; do echo "INVARIANT $inv"; done
  } > "$1"
}
# run NAME DIR: TLC on DIR/MtLock.tla with DIR/NAME.cfg, run FROM DIR (TLC resolves the module from its
# working directory, so a mutant run from elsewhere would load the unmutated copy and "pass").
# -deadlock: every actor finishing is a normal end, not an error.
run() {
  (cd "$work/$2" && java -XX:+UseParallelGC -cp "$jar" tlc2.TLC -deadlock -workers 1 \
     -metadir "$work/states-$1" -config "$1.cfg" MtLock.tla > "$work/$1.out" 2>&1) || true
}
violated() { grep -aoE 'Invariant [A-Za-z]+ is violated' "$work/$1.out" | awk '{print $2}' | head -1; }
passed() { grep -aq 'Model checking completed. No error has been found.' "$work/$1.out"; }
path() { grep -aE '^State [0-9]+: <' "$work/$1.out" | sed -E 's/^State ([0-9]+): <([A-Za-z0-9]+).*/  \1. \2/' || true; }

mkdir -p "$work/base"
cp "$here/MtLock.tla" "$work/base/"

# 1. the rules hold when no two writers overlap
cfg "$work/base/rules.cfg" "$ALL" FALSE TRUE
run rules base
if passed rules; then
  echo "rules hold when the writers never overlap: $(grep -aoE '[0-9]+ distinct states' "$work/rules.out")"
else
  echo "BROKEN: a rule fails even with no overlap: $(violated rules)"; path rules; fail=1
fi

# 2. known findings: NAME RULE ACTORS TWOTREES SEQUENTIAL [PRIOR_MARKER PRIOR_BACKED_UP ACTION_CONSTRAINT]
finding() {
  cfg "$work/base/$1.cfg" "$3" "$4" "$5" "${6:-none}" "${7:-FALSE}" "${8:-}"
  run "$1" base
  got=$(violated "$1")
  if [ "$got" = "$2" ]; then
    echo "known finding still present: $1 -> $2, shortest path:"; path "$1"
  else
    echo "PINNED FINDING CHANGED: $1 (expected $2, got '${got:-pass}') — if fixed on purpose, update the model and the skill, then this pin"
    fail=1
  fi
}
# F1 is narrowed, not closed (§C253, 2026-12-02): api-translate re-reads the lock just before its
# write, so a marker written during the paid call stops it; one written between that re-read and the
# write (two system calls) still does not. The shortest path must show the marker landing there.
finding F1-residual-editing-lock-in-reread-gap BaseFixedWhileLocked '{"at", "srv"}' FALSE FALSE
finding F1-residual-freeze-in-reread-gap       BaseFixedWhileLocked '{"at", "fz"}'  FALSE FALSE
# F4 is narrowed, not closed (§C253, 2026-12-02): before a live paid run api-translate fetches origin/main
# and refuses on a marker it holds that this tree lacks. Two markers it cannot see stay pinned, each in a
# configuration that can produce only that one: a marker already on prod that the content backup has not
# pushed yet (PriorMarker, not backed up); and one made after the fetch, during the run or before the
# run's MT is merged (the MarkersOnlyAfterFetch action constraint).
finding F4-residual-marker-not-yet-backed-up   BaseFixedWhileLocked '{"at"}'        TRUE  FALSE editing FALSE
finding F4-residual-lock-after-fetch           BaseFixedWhileLocked '{"at", "srv"}' TRUE  TRUE  none    FALSE MarkersOnlyAfterFetch
# The §C292 replace ([USER], 2026-12-05) is refused while the unit is locked for editing, read in
# promote's check phase. Two markers it cannot see stay pinned, each in a configuration that can produce
# only that one: one written between that check and the write (two filesystem calls: the writers overlap,
# one tree); and one on another tree, which promote never reads (prod's, before the dev tree has it: the
# writers never overlap). Both run with a segments entry and the recorded build, as the replace needs.
pf_entry=TRUE; pf_existing=recorded
# the two promote residuals: accepted as they are by [USER], 2026-12-05 (register §C292); pinned so a change is seen
finding pf-residual-lock-between-check-and-write BaseFixedWhileLocked '{"pf", "srv"}' FALSE FALSE
finding pf-residual-lock-on-another-tree         BaseFixedWhileLocked '{"pf", "srv"}' TRUE  TRUE
# By design, not a finding ([USER], 2026-12-05): a freeze marker does not refuse the replace, because
# replacing a frozen unit is a re-cut that [USER] authorises. Pinned like a finding so that a change in
# either direction is seen: the replace must still change a frozen unit's Fable text.
bydesign() {
  cfg "$work/base/$1.cfg" "$3" "$4" "$5"
  run "$1" base
  got=$(violated "$1")
  if [ "$got" = "$2" ]; then
    echo "by design ([USER] 2026-12-05), still so: $1 -> $2, shortest path:"; path "$1"
  else
    echo "BY-DESIGN BEHAVIOUR CHANGED: $1 (expected $2, got '${got:-pass}') — a frozen unit's replace is a re-cut [USER] authorises; ask before changing it"
    fail=1
  fi
}
bydesign pf-recut-under-freeze BaseFixedWhileLocked '{"pf", "fz"}' FALSE TRUE
pf_entry=FALSE; pf_existing=other

# 2a. fixed findings (§C253, 2026-12-02): each former finding's configuration now passes every rule.
# fixed NAME ACTORS TWOTREES SEQUENTIAL [PRIOR_MARKER PRIOR_BACKED_UP]
fixed() {
  cfg "$work/base/$1.cfg" "$2" "$3" "$4" "${5:-none}" "${6:-FALSE}"
  run "$1" base
  if passed "$1"; then echo "fixed, now passes: $1: $(grep -aoE '[0-9]+ distinct states' "$work/$1.out")"
  else echo "FIXED FINDING BACK: $1 ($(violated "$1"))"; path "$1"; fail=1; fi
}
fixed F2-freeze-replaced      '{"srv", "fz"}' FALSE FALSE
fixed F3-sweep-deletes-freeze '{"fz", "e2e"}' FALSE FALSE
fixed F3-via-git-pull         '{"fz", "e2e"}' TRUE  FALSE
# [USER], 2026-12-05: with the writers never overlapping, an editor's save before promote refuses the
# §C292 replace (before the fix: SrvSave, SrvWrite, PfWrite, and the Fable text moved under the lock)
pf_entry=TRUE; pf_existing=recorded
fixed pf-replace-under-editing-lock '{"pf", "srv"}' FALSE TRUE
pf_entry=FALSE; pf_existing=other
# F4's guard: a marker origin/main already holds when the run fetches, and the dev tree has not pulled
fixed F4-lock-on-origin-before-run   '{"at"}' TRUE FALSE editing TRUE
fixed F4-freeze-on-origin-before-run '{"at"}' TRUE FALSE freeze  TRUE

# 2b. reachability: the Fable layer writer's step is taken (a witness, not a finding)
{ consts '{"pf", "srv"}' FALSE FALSE; echo 'INVARIANT PfNotDone'; } > "$work/base/reach-pf.cfg"
run reach-pf base
if [ "$(violated reach-pf)" = "PfNotDone" ]; then
  echo "reachable: the Fable layer writer's step (PfCheck), shortest path:"; path reach-pf
else
  echo "UNREACHABLE: PfCheck is never taken, so the model says nothing about the Fable layer writer"; fail=1
fi
# the §C292 replace is taken (a segments entry, the recorded build), so the refusal below is not a pass
# because the replace cannot fire
pf_entry=TRUE; pf_existing=recorded
{ consts '{"pf"}' FALSE FALSE; echo 'INVARIANT PfNeverReplaces'; } > "$work/base/reach-replace.cfg"
pf_entry=FALSE; pf_existing=other
run reach-replace base
if [ "$(violated reach-replace)" = "PfNeverReplaces" ]; then
  echo "reachable: the §C292 replace (PfWrite, recorded build), shortest path:"; path reach-replace
else
  echo "UNREACHABLE: the §C292 replace is never taken, so the model says nothing about it"; fail=1
fi
# with a segments entry, bytes that are not the recorded build are still refused: every rule holds
pf_entry=TRUE; pf_existing=other
cfg "$work/base/pf-entry-unrecorded.cfg" '{"pf", "fz", "srv"}' FALSE FALSE
pf_entry=FALSE; pf_existing=other
run pf-entry-unrecorded base
if passed pf-entry-unrecorded; then
  echo "holds: with a segments entry, bytes that are not the recorded build are refused: $(grep -aoE '[0-9]+ distinct states' "$work/pf-entry-unrecorded.out")"
else
  echo "BROKEN: with a segments entry, unrecorded bytes are not refused: $(violated pf-entry-unrecorded)"; path pf-entry-unrecorded; fail=1
fi
# the replace's refusal for an editing lock is taken, so pf-replace-under-editing-lock does not pass
# because the refusal cannot fire
pf_entry=TRUE; pf_existing=recorded
{ consts '{"pf", "srv"}' FALSE TRUE; echo 'INVARIANT PfNotLockRefused'; } > "$work/base/reach-lock-refused.cfg"
pf_entry=FALSE; pf_existing=other
run reach-lock-refused base
if [ "$(violated reach-lock-refused)" = "PfNotLockRefused" ]; then
  echo "reachable: the replace's refusal for an editing lock (PfCheck -> locked), shortest path:"; path reach-lock-refused
else
  echo "UNREACHABLE: the replace is never refused for an editing lock, so that guard is untested by the model"; fail=1
fi
# by design, and a limit ([USER] 2026-12-05): on a frozen unit an editor's first save leaves the freeze marker,
# so promote cannot see the edit and replaces (a re-cut [USER] authorises). Every chemistry unit is frozen.
pf_entry=TRUE; pf_existing=recorded
{ consts '{"pf", "fz", "srv"}' FALSE TRUE; echo 'INVARIANT PfNeverWritesAfterEditUnderFreeze'; } > "$work/base/pf-edit-unseen-under-freeze.cfg"
pf_entry=FALSE; pf_existing=other
run pf-edit-unseen-under-freeze base
if [ "$(violated pf-edit-unseen-under-freeze)" = "PfNeverWritesAfterEditUnderFreeze" ]; then
  echo "by design ([USER] 2026-12-05), still so: on a frozen unit an editor's save leaves the freeze marker, and promote replaces, shortest path:"; path pf-edit-unseen-under-freeze
else
  echo "BY-DESIGN BEHAVIOUR CHANGED: pf-edit-unseen-under-freeze (got '$(violated pf-edit-unseen-under-freeze)') — promote now sees an edit on a frozen unit; update the skill and ask [USER]"; fail=1
fi
# the F1 re-read's skip (MT_LOCKED_DURING_RUN) is taken: a pass is not a skip branch that cannot fire
{ consts '{"at", "srv"}' FALSE FALSE; echo 'INVARIANT AtNotSkipped'; } > "$work/base/reach-skip.cfg"
run reach-skip base
if [ "$(violated reach-skip)" = "AtNotSkipped" ]; then
  echo "reachable: the F1 re-read's skip (AtReread -> skipped), shortest path:"; path reach-skip
else
  echo "UNREACHABLE: the F1 re-read never skips, so its guard is untested by the model"; fail=1
fi
# the F4 fetch's refusal is taken: F4's passing configurations do not pass because it cannot fire
{ consts '{"at"}' TRUE FALSE editing TRUE; echo 'INVARIANT AtNotRefused'; } > "$work/base/reach-refused.cfg"
run reach-refused base
if [ "$(violated reach-refused)" = "AtNotRefused" ]; then
  echo "reachable: the F4 fetch's refusal (AtFetch -> refused), shortest path:"; path reach-refused
else
  echo "UNREACHABLE: the F4 fetch never refuses, so its guard is untested by the model"; fail=1
fi

# 3. model mutants: NAME RULE FROM TO [ACTORS TWOTREES SEQUENTIAL PRIOR_MARKER PRIOR_BACKED_UP] (FROM must
# occur on exactly one line).
# The configuration defaults to the passing one (every actor, one tree, Sequential); a mutant given
# another configuration counts only where the unmutated model passes in it (section 2a checks those).
mutant() {
  name=$1; rule=$2; from=$3; to=$4
  m_actors=${5:-$ALL}; m_two=${6:-FALSE}; m_seq=${7:-TRUE}; m_prior=${8:-none}; m_bk=${9:-FALSE}
  n=$(grep -cF -- "$from" "$here/MtLock.tla" || true)
  if [ "$n" != 1 ]; then echo "mutant $name: anchor found on $n lines — update check.sh"; fail=1; return; fi
  mkdir -p "$work/m-$name"
  # ENVIRON, not awk -v: -v would interpret the backslashes in TLA+'s /\ and \/
  F="$from" T="$to" awk 'BEGIN { f = ENVIRON["F"]; t = ENVIRON["T"] }
    { i = index($0, f); if (i) $0 = substr($0, 1, i-1) t substr($0, i+length(f)); print }' \
    "$here/MtLock.tla" > "$work/m-$name/MtLock.tla"
  cfg "$work/m-$name/m-$name.cfg" "$m_actors" "$m_two" "$m_seq" "$m_prior" "$m_bk"
  run "m-$name" "m-$name"
  got=$(violated "m-$name")
  if [ "$got" = "$rule" ]; then echo "mutant caught: $name -> $rule"
  else
    if passed "m-$name"; then got_txt=pass; else got_txt="no verdict: TLC did not finish"; fi
    echo "MUTANT MISSED: $name (expected $rule, got '${got:-$got_txt}')"
    tail -n 4 "$work/m-$name.out" 2>/dev/null | sed 's/^/    tlc: /'
    fail=1
  fi
}
# api-translate never reads the lock: both reads (the plan's and, since §C253 F1, the re-read) go
mutant at-ignores-lock          BaseFixedWhileLocked 'AtSeesLock == IsMtLocked("dev")' 'AtSeesLock == FALSE'
# api-translate's fetch never sees origin/main's marker (§C253 F4 undone), in F4's passing configuration.
# Its local reads back it up only once the dev tree has pulled; TLC also takes the path where it has not.
mutant at-ignores-origin        BaseFixedWhileLocked 'AtSeesOriginLock == TwoTrees /\ origin # "none"' 'AtSeesOriginLock == FALSE' '{"at"}' TRUE FALSE editing TRUE
# writeMtLock never sees a marker: its existsSync and (since §C253 F2) its exclusive create's EEXIST go.
# Either alone is backed by the other, so a mutant removing one is caught only in the overlap below.
mutant srv-sees-no-marker       FreezeKept           'SrvSeesMarker(t) == marker[t] # "none"' 'SrvSeesMarker(t) == FALSE'
mutant srv-write-not-exclusive  FreezeKept           'SrvCreatesExclusively == TRUE' 'SrvCreatesExclusively == FALSE' '{"srv", "fz"}' FALSE FALSE
mutant pf-overwrites-different  BaseFixedWhileLocked 'PfRefusesDifferent == TRUE' 'PfRefusesDifferent == FALSE'
# the §C292 replace without its proof (any bytes replaced under a segments entry), in the configuration
# above where the unmutated model refuses them
pf_entry=TRUE; pf_existing=other
mutant pf-replaces-without-proof BaseFixedWhileLocked 'PfReplaceProof == PfExisting = "recorded"' 'PfReplaceProof == TRUE' '{"pf", "fz", "srv"}' FALSE FALSE
pf_entry=FALSE; pf_existing=other
# the replace ignoring the editing lock ([USER] 2026-12-05), in pf-replace-under-editing-lock's
# configuration, where the unmutated model refuses it
pf_entry=TRUE; pf_existing=recorded
mutant pf-ignores-editing-lock BaseFixedWhileLocked 'PfRefusesEditingLock == TRUE' 'PfRefusesEditingLock == FALSE' '{"pf", "srv"}' FALSE TRUE
pf_entry=FALSE; pf_existing=other
# (it breaks FreezeKept too; TLC's breadth-first search reports the shorter path, a person's lock deleted)
mutant sweep-ignores-snapshot   LockedOnceEdited     'marker["dev"] # "none" /\ ~snap' 'marker["dev"] # "none"'
mutant sweep-deletes-freeze     FreezeKept           'SweepKeepsFreeze == TRUE' 'SweepKeepsFreeze == FALSE' '{"fz", "e2e"}' FALSE FALSE
# The F1 re-read itself has no model mutant: its overlap configuration still fails (the residual), so a
# mutant there cannot be told from the unmutated model. replay.mjs and mutate.mjs prove it on the code.

# 4. the real code
echo
if node "$here/replay.mjs"; then :; else fail=1; fi

if [ "$fail" -eq 0 ]; then echo; echo "OK: rules hold without overlap, known findings pinned, every mutant caught, replay agrees"
else echo; echo FAIL; fi
exit "$fail"

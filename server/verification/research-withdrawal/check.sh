#!/bin/sh
# Check the research-withdrawal model (ResearchWithdrawal.tla) with TLC. Exits 0 only when all four hold:
#   1. the rules hold in both passing configs: no sessions.db restore (NoSessionsRestore.cfg), and the sessions.db
#      restore on with the research restore off (SessionsRestoreOnly.cfg; §C252's withdrawal ledger is what makes it
#      pass, under its two stated assumptions: the gap and the reuse window, below);
#   2. each residual still fails, on its own rule, with a trace of its own shape (§C252: NARROWED, not fixed):
#        both files   — a sessions.db restore, then a research restore, each from a copy older than the withdrawal;
#        the gap      — a sessions.db restore before the withdrawal's ledger write was attempted;
#   3. the reuse window (a consent before the research file has opened since a restart) keeps NoWithdrawalOfOthers;
#   4. each mutant (one guard removed from the model, or a backed pair together) fails on the rule that guard
#      protects, in a config where nothing else covers it, so every guard the model credits to the code matters.
# The model is written by hand from the code. A change to the code does NOT flip this by itself: whoever changes the
# restore path or the ledger updates the model to match, and then this says so.
# Usage: sh server/verification/research-withdrawal/check.sh   (TLC jar from TLA2TOOLS_JAR or the cache)
#        VERBOSE=1 also prints each caught mutant's shortest path, to read that it fails for the stated reason.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
jar=${TLA2TOOLS_JAR:-$HOME/.cache/tla/v1.7.4/tla2tools.jar}
want_sha=936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88   # tla2tools.jar v1.7.4

if [ ! -f "$jar" ]; then
  echo "TLC not found at $jar. Install it (see .claude/skills/verify-research-withdrawal/SKILL.md)." >&2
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
RULES='NoCaptureAfterWithdrawal DoneOnlyWhenTrue CopyAfterWithdrawalClean QuiescentClean NoKeyShared NoWithdrawalOfOthers'
# The constants of each config: SessionsRestoreOn ResearchRestoreOn GapAssumption ReuseWindowOn
NOSR='FALSE TRUE TRUE FALSE'      # no sessions.db restore
SRONLY='TRUE FALSE TRUE FALSE'    # the sessions.db restore, both assumptions
BOTH='TRUE TRUE TRUE FALSE'       # both restores
GAP='TRUE FALSE FALSE FALSE'      # the sessions.db restore, the gap assumption off
REUSE='TRUE FALSE TRUE TRUE'      # the sessions.db restore, the reuse window open

# run NAME DIR CFG: TLC on DIR/ResearchWithdrawal.tla, run FROM DIR; output in $work/NAME.out.
# From DIR, because TLC resolves the module by name from its working directory: a mutant run from
# $work loads $work's unmutated copy instead, and every mutant "passes" (seen while building this).
run() {
  (cd "$work/$2" && java -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 2 -metadir "$work/states-$1" \
     -config "$3" ResearchWithdrawal.tla > "$work/$1.out" 2>&1) || true
}
violated() { grep -aoE 'Invariant [A-Za-z]+ is violated' "$work/$1.out" | awk '{print $2}' | head -1; }
passed() { grep -aq 'Model checking completed. No error has been found.' "$work/$1.out"; }
actions() { grep -aE '^State [0-9]+: <' "$work/$1.out" | sed -E 's/^State [0-9]+: <([A-Za-z]+).*/\1/' || true; }
path() { actions "$1" | awk '{ printf "  %d. %s\n", NR, $0 }'; }
states() { grep -aE 'distinct states found, 0 states left on queue' "$work/$1.out" | grep -aoE '[0-9]+ distinct states found' | tail -1; }

# cfg FILE "SR RR GAP REUSE" INVARIANTS...: write a config
# (POSIX sh has no locals: cfg's variables must not reuse mutant's names.)
cfg() {
  cfgfile=$1; consts=$2; shift 2
  set -- $consts "$@"
  { echo 'SPECIFICATION Spec'
    echo "CONSTANT SessionsRestoreOn = $1"; echo "CONSTANT ResearchRestoreOn = $2"
    echo "CONSTANT GapAssumption = $3"; echo "CONSTANT ReuseWindowOn = $4"
    shift 4
    for inv in "$@"; do echo "INVARIANT $inv"; done; } > "$cfgfile"
}

cp "$here/ResearchWithdrawal.tla" "$work/"

# 1. the rules hold in both passing configs
for pc in "nosr:$NOSR" "sronly:$SRONLY"; do
  name=${pc%%:*}; consts=${pc#*:}
  cfg "$work/$name.cfg" "$consts" $RULES
  run "$name" . "$name.cfg"
  if passed "$name"; then
    echo "rules hold ($name): $(states "$name")"
  else
    echo "BROKEN: a rule fails ($name): $(violated "$name")"; path "$name"; fail=1
  fi
done

# 2. residuals: each must still fail on NoCaptureAfterWithdrawal, with a trace of its own shape
cfg "$work/res-both.cfg" "$BOTH" NoCaptureAfterWithdrawal
run res-both . res-both.cfg
if [ "$(violated res-both)" = NoCaptureAfterWithdrawal ] \
   && actions res-both | grep -qx SessionsRestore && actions res-both | grep -qx ResearchRestore; then
  echo "residual pinned (NARROWED): both files restored from older copies, shortest path:"; path res-both
else
  echo "residual 'both files' no longer fails as pinned (got '$(violated res-both || true)'):"; path res-both; fail=1
fi

cfg "$work/res-gap.cfg" "$GAP" NoCaptureAfterWithdrawal
run res-gap . res-gap.cfg
# the shape: a WithdrawCommit, later a SessionsRestore, and between them no step that writes or attempts the ledger
gap_shape=$(actions res-gap | awk '
  $0 == "WithdrawCommit" && !w { w = 1; next }
  w && !r && ($0 == "RouteDelete" || $0 == "ScriptStart" || $0 == "OpenResearch" || $0 == "CaptureWithOpen" \
              || $0 == "LoseWithOpen" || $0 == "ResearchRestore") { bad = 1 }
  w && $0 == "SessionsRestore" { r = 1 }
  END { print (w && r && !bad) ? "ok" : "no" }')
if [ "$(violated res-gap)" = NoCaptureAfterWithdrawal ] && [ "$gap_shape" = ok ]; then
  echo "residual pinned (NARROWED): a sessions.db restore inside the gap before the ledger write, shortest path:"
  path res-gap
else
  echo "residual 'the gap' no longer fails as pinned (got '$(violated res-gap || true)', shape $gap_shape):"
  path res-gap; fail=1
fi

# 3. the reuse window keeps NoWithdrawalOfOthers (the start-time match holds it)
cfg "$work/reuse.cfg" "$REUSE" NoWithdrawalOfOthers
run reuse . reuse.cfg
if passed reuse; then
  echo "reuse window: NoWithdrawalOfOthers holds: $(states reuse)"
else
  echo "BROKEN: reuse window: $(violated reuse)"; path reuse; fail=1
fi

# 4. mutants
# mutant NAME "SR RR GAP REUSE" RULE FROM TO [FROM TO]...: replace each exact text FROM (must occur once) with TO,
# then check RULE alone in that config
mutant() {
  name=$1; consts=$2; rule=$3; shift 3
  mkdir -p "$work/m-$name"
  cp "$here/ResearchWithdrawal.tla" "$work/m-$name/ResearchWithdrawal.tla"
  while [ $# -ge 2 ]; do
    n=$(grep -cF -- "$1" "$work/m-$name/ResearchWithdrawal.tla" || true)
    if [ "$n" != 1 ]; then echo "mutant $name: anchor found $n times — update check.sh"; fail=1; return; fi
    # ENVIRON, not awk -v: -v would interpret the backslashes in TLA+'s \/ and \in
    F="$1" T="$2" awk 'BEGIN { f = ENVIRON["F"]; t = ENVIRON["T"] }
      { i = index($0, f); if (i) $0 = substr($0, 1, i-1) t substr($0, i+length(f)); print }' \
      "$work/m-$name/ResearchWithdrawal.tla" > "$work/m-$name/next.tla"
    mv "$work/m-$name/next.tla" "$work/m-$name/ResearchWithdrawal.tla"
    shift 2
  done
  cfg "$work/m-$name/m.cfg" "$consts" "$rule"
  run "m-$name" "m-$name" m.cfg
  got=$(violated "m-$name")
  if [ "$got" = "$rule" ]; then
    echo "mutant caught: $name -> $rule"
    if [ "${VERBOSE:-}" = 1 ]; then path "m-$name"; fi
  else
    if passed "m-$name"; then got_txt=pass; else got_txt="no verdict: TLC did not finish"; fi
    echo "MUTANT MISSED: $name (expected $rule, got '${got:-$got_txt}')"
    tail -n 4 "$work/m-$name.out" 2>/dev/null | sed 's/^/    tlc: /'
    fail=1
  fi
}
ROUTE_LEDGER='/\ ledger'"'"' = ledger \cup {<<i, gen[i]>>}'
GAP_FILL='GapFill(l) == l \cup {<<i, gen[i]>> : i \in {j \in Intervals : consent[j] = "withdrawn"}}'
# the design before §C252, kept
mutant due-without-key-clause "$NOSR" QuiescentClean '(~d[i] \/ k[i] # 0)' '(~d[i])'
mutant record-skips-research-delete "$NOSR" DoneOnlyWhenTrue '/\ spc'"'"' = "resdel"' '/\ spc'"'"' = "record"'
mutant copy-without-recheck "$NOSR" CopyAfterWithdrawalClean '/\ partial.has /\ Due = {}' '/\ partial.has'
mutant capture-ignores-withdrawal "$NOSR" NoCaptureAfterWithdrawal \
  'Live == {i \in Intervals : consent[i] = "live"}' 'Live == {i \in Intervals : consent[i] # "none"}'
# §C252's guards
mutant route-ledger-and-gap-fill-off "$SRONLY" NoCaptureAfterWithdrawal \
  "$ROUTE_LEDGER" '/\ ledger'"'"' = ledger' "$GAP_FILL" 'GapFill(l) == l'
mutant route-ledger-off "$SRONLY" NoCaptureAfterWithdrawal "$ROUTE_LEDGER" '/\ ledger'"'"' = ledger'
mutant gap-fill-off "$SRONLY" NoCaptureAfterWithdrawal "$GAP_FILL" 'GapFill(l) == l'
mutant reapply-at-open-off "$SRONLY" NoCaptureAfterWithdrawal \
  'ReapplyAtOpen(c, g, l) == Reapply(c, g, l)' 'ReapplyAtOpen(c, g, l) == c'
mutant reapply-in-cycle-off "$SRONLY" QuiescentClean \
  'ReapplyInCycle(c, g, l) == Reapply(c, g, l)' 'ReapplyInCycle(c, g, l) == c'
mutant write-guard-off "$SRONLY" NoCaptureAfterWithdrawal 'Guard(i, l) == <<i, gen[i]>> \notin l' 'Guard(i, l) == TRUE'
mutant loss-recheck-off "$SRONLY" NoCaptureAfterWithdrawal 'ReCheck(c, i) == c[i] = "live"' 'ReCheck(c, i) == TRUE'
mutant id-floor-off "$SRONLY" NoKeyShared \
  'Floor(s, k, l) == MaxOf({s} \cup {i \in Intervals : k[i] # 0} \cup {p[1] : p \in l})' 'Floor(s, k, l) == s'
mutant ledger-only-off "$SRONLY" QuiescentClean ' \cup LedgerOnly(c, k, l)' ''
mutant ruling-b-off "$SRONLY" NoCaptureAfterWithdrawal 'Attributed == opened' 'Attributed == TRUE'
# A stated ASSUMPTION, not a guard in the code (the runbook makes it true: the research job is paused for a sessions.db
# restore): without it, the copy's re-check reads the restored file before any reconcile.
mutant copy-window-assumption-off "$SRONLY" CopyAfterWithdrawalClean \
  '/\ scopy.has /\ spc = "idle" /\ ~scriptOk /\ ~partial.has' '/\ scopy.has /\ spc = "idle"'
mutant start-time-match-off "$REUSE" NoWithdrawalOfOthers \
  'IF c[i] = "live" /\ <<i, g[i]>> \in l THEN' 'IF c[i] = "live" /\ \E x \in Gens : <<i, x>> \in l THEN'

if [ "$fail" -eq 0 ]; then echo; echo "OK: rules hold, residuals pinned (NARROWED), every mutant caught"; else echo; echo FAIL; fi
exit "$fail"

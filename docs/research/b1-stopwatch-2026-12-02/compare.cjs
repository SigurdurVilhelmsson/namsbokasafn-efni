// B1 stopwatch check, step 8: compare the instrument's stretches with the stopwatch, by the runbook's Pass rule.
// Usage: node compare.cjs <report.json> <T seconds>
// Marks are [USER]'s stopwatch notes (seconds after m0 = the consent line), entered before this script read any report.
const fs = require('fs');
const [file, tArg] = process.argv.slice(2);
const T = Number(tArg);
const TOL = 5 + 2 * 2; // one tick + 2 s per boundary, two boundaries (P15 item 11) = 9 s

const marks = { idle1: 3 * 60 + 35, active2: 7 * 60 + 2, idle2: 10 * 60 + 22, active3: 13 * 60 + 47, close: 16 * 60 + 36 };

// Expected values (runbook § Pass): first = idle mark + T; middle = (idle - active) + T; last = close - active.
const rows = [
  { n: 1, stopwatch: marks.idle1 - 0, expected: marks.idle1 - 0 + T, rule: `(${marks.idle1} - 0) + ${T}` },
  { n: 2, stopwatch: marks.idle2 - marks.active2, expected: marks.idle2 - marks.active2 + T, rule: `(${marks.idle2} - ${marks.active2}) + ${T}` },
  { n: 3, stopwatch: marks.close - marks.active3, expected: marks.close - marks.active3, rule: `${marks.close} - ${marks.active3}` },
];

const report = JSON.parse(fs.readFileSync(file, 'utf8'));
if (report.params.idleThresholdMs !== T * 1000) throw new Error(`report T ${report.params.idleThresholdMs} ms != ${T} s`);
if (report.sessions.length !== 1) throw new Error(`expected 1 session, got ${report.sessions.length}`);
const stretches = report.sessions[0].stretches;
if (stretches.length !== rows.length) {
  console.log(`STRETCH COUNT MISMATCH: instrument ${stretches.length}, stopwatch ${rows.length} — not comparable stretch by stretch`);
  process.exitCode = 1;
}
let fails = 0;
const out = rows.map((r, i) => {
  const computed = stretches[i] ? stretches[i].activeMs / 1000 : NaN;
  const diff = computed - r.expected;
  const pass = Math.abs(diff) <= TOL;
  if (!pass) fails++;
  return { ...r, computed, diff, pass };
});
console.log(`T = ${T} s, tolerance ${TOL} s, session ${report.sessions[0].sessionId}`);
console.log('stretch | stopwatch active | expected (rule)            | computed  | diff    | verdict');
for (const r of out.sort((a, b) => Number(a.pass) - Number(b.pass))) {
  console.log(
    `${String(r.n).padStart(7)} | ${r.stopwatch.toFixed(0).padStart(14)} s | ${(r.expected.toFixed(0) + ' s = ' + r.rule).padEnd(26)} | ${r.computed.toFixed(3).padStart(7)} s | ${(r.diff >= 0 ? '+' : '') + r.diff.toFixed(3)} s | ${r.pass ? 'PASS' : 'FAIL'}`,
  );
}
console.log(fails ? `VERDICT: FAIL (${fails} of ${out.length})` : `VERDICT: PASS (${out.length} of ${out.length} within ${TOL} s)`);
if (fails) process.exitCode = 1;

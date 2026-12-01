'use strict';
// Test-only entry: lists the calibration consent text, then starts the real server (B1 design §8.4).
// It starts only on databases inside the temporary directory, so capture cannot be switched on
// against production's files. Every check runs before anything else from the server is required,
// and the server is then handed the path that was checked, not the one that was given.
const fs = require('fs');
const { resolveThrowawayPath } = require('../lib/throwawayPath');
const { deriveResearchPath } = require('../lib/researchDbPath');
const { bootFileFor } = require('./calibration-paths');

/** @returns {string|null} why a sidecar or database file may not be used, or null */
function symlinkProblem(file) {
  let st;
  try {
    st = fs.lstatSync(file);
  } catch (err) {
    return err.code === 'ENOENT' ? null : `${file} cannot be examined: ${err.code || err.message}`;
  }
  return st.isSymbolicLink() ? `${file} is a symbolic link` : null;
}

function firstProblem() {
  const sessions = resolveThrowawayPath(process.env.SESSIONS_DB_PATH);
  if (sessions.problem) return { problem: sessions.problem };
  const researchPath = deriveResearchPath(sessions.real);
  const research = resolveThrowawayPath(researchPath);
  if (research.problem) return { problem: `research database: ${research.problem}` };
  for (const base of [sessions.real, research.real]) {
    for (const file of [base, `${base}-wal`, `${base}-shm`]) {
      const problem = symlinkProblem(file);
      if (problem) return { problem };
    }
  }
  // The boot stamps are written beside the sessions database, so that write must not follow a link either.
  const bootProblem = symlinkProblem(bootFileFor(sessions.real));
  if (bootProblem) return { problem: bootProblem };
  return { real: sessions.real };
}

const { problem, real } = firstProblem();

if (problem) {
  process.stderr.write(`calibration-server: refusing to start: ${problem}\n`);
  process.exitCode = 2;
} else {
  process.env.SESSIONS_DB_PATH = real;
  const crypto = require('crypto');
  const { _setTestApprovedTexts } = require('../lib/researchConsentText');
  const { CALIBRATION_TEXT } = require('./calibration-text');
  _setTestApprovedTexts([
    {
      version: CALIBRATION_TEXT.version,
      sha256: crypto.createHash('sha256').update(CALIBRATION_TEXT.body).digest('hex'),
    },
  ]);
  // index.js listens as it loads, so the override above must already be in place.
  // It also starts the research-file outage monitor's timer as it loads, so the two stamps bracket that timer's
  // start; the outage case keeps its window clear of the timer's ticks with them (helpers/monitor-window.js, call 11).
  // The file is written in the turn that loads index.js, before the server can answer a request, so before any
  // case runs.
  const bootStartMs = Date.now();
  require('../index.js');
  const bootEndMs = Date.now();
  fs.writeFileSync(bootFileFor(real), JSON.stringify({ bootStartMs, bootEndMs }));
}

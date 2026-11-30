'use strict';
// Test-only entry: lists the calibration consent text, then starts the real server (B1 design §8.4).
// It starts only on a database inside the temporary directory, so capture cannot be switched on
// against production's files. The check runs before anything else from the server is required.
const { throwawayPathProblem } = require('../lib/throwawayPath');

const dbPath = process.env.SESSIONS_DB_PATH;
const problem = throwawayPathProblem(dbPath);

if (problem) {
  process.stderr.write(`calibration-server: refusing to start: ${problem}\n`);
  process.exitCode = 2;
} else {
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
  require('../index.js');
}

'use strict';
// Where the B1 calibration's throwaway files live (design §8.4). Read by playwright.config.js, which removes and
// recreates `dir` before each run, and by the calibration spec, which reads the files the server writes there. Every
// path lies inside os.tmpdir(), the only place calibration-server.js will start on.
const os = require('os');
const path = require('path');
const { deriveResearchPath } = require('../lib/researchDbPath');

const dir = path.join(os.tmpdir(), 'namsbokasafn-b1-calibration');
const sessionsDb = path.join(dir, 'sessions.db');

module.exports = Object.freeze({
  dir,
  sessionsDb,
  researchDb: deriveResearchPath(sessionsDb),
  // The server's whole output (call 14): Playwright's piped webServer output cannot be read from a spec.
  logFile: path.join(dir, 'server.log'),
  port: 3457,
});

'use strict';
// Where the B1 calibration's throwaway files live (design §8.4). Read by playwright.config.js, which removes and
// recreates `dir` before each run, and by the calibration spec, which reads the files the server writes there. Every
// path lies inside os.tmpdir(), the only place calibration-server.js will start on.
const os = require('os');
const path = require('path');
const { deriveResearchPath } = require('../lib/researchDbPath');

const dir = path.join(os.tmpdir(), 'namsbokasafn-b1-calibration');
const sessionsDb = path.join(dir, 'sessions.db');

/**
 * Where calibration-server.js writes the clock either side of loading server/index.js (plan call 11): beside the
 * sessions database it was handed, so a guard test's own throwaway directory gets its own file.
 * @param {string} sessionsDbPath the checked sessions database path
 */
const bootFileFor = (sessionsDbPath) => path.join(path.dirname(sessionsDbPath), 'boot.json');

module.exports = Object.freeze({
  dir,
  sessionsDb,
  researchDb: deriveResearchPath(sessionsDb),
  // The server's whole output (call 14): Playwright's piped webServer output cannot be read from a spec.
  logFile: path.join(dir, 'server.log'),
  // {bootStartMs, bootEndMs}: the outage monitor's timer starts between the two (helpers/monitor-window.js).
  bootFile: bootFileFor(sessionsDb),
  bootFileFor,
  port: 3457,
});

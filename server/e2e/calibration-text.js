'use strict';
// The calibration's consent text. A file of its own because requiring calibration-server.js would
// start the server; the entry and the calibration spec both read this one (B1 design §8.4).
const CALIBRATION_TEXT = Object.freeze({
  version: 'b1-calibration',
  body: 'This text exists only for the scripted B1 calibration and is never shown to an editor.',
});

module.exports = { CALIBRATION_TEXT };

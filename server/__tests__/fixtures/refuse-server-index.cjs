'use strict';
// Preloaded with NODE_OPTIONS=--require by the calibration guard test: loading server/index.js
// throws at once, before it runs, so a guard regression cannot migrate a database or listen.
const Module = require('module');
const path = require('path');

const FORBIDDEN = path.resolve(__dirname, '..', '..', 'index.js');
const originalLoad = Module._load;
Module._load = function refusingLoad(request, parent, isMain) {
  let resolved = null;
  try {
    resolved = Module._resolveFilename(request, parent, isMain);
  } catch {
    // an unresolvable request is the original loader's business
  }
  if (resolved === FORBIDDEN) {
    throw new Error('refuse-server-index: loading server/index.js is forbidden in this test');
  }
  return originalLoad.apply(this, arguments);
};

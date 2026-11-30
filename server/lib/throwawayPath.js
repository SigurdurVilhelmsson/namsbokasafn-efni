'use strict';
// Accepts a database path only when it lies strictly inside the temporary directory (B1 design §8.4).
// The nearest existing ancestor is resolved with realpathSync, so a symlink inside the temporary
// directory cannot lead out of it, and a not-yet-created file is judged by where it would land.
const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * @param {unknown} p a candidate database path
 * @returns {string|null} null only when p is a non-empty string strictly inside realpath(os.tmpdir())
 */
function throwawayPathProblem(p) {
  if (typeof p !== 'string' || p === '') return 'no database path is set';
  let root;
  try {
    root = fs.realpathSync(os.tmpdir());
  } catch (err) {
    return `the temporary directory cannot be resolved: ${err.code || err.message}`;
  }
  const abs = path.resolve(p);
  // Walk up to the nearest existing ancestor, resolve it, then re-append the missing tail.
  let existing = abs;
  const tail = [];
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) break;
    tail.unshift(path.basename(existing));
    existing = parent;
  }
  let real;
  try {
    real = path.join(fs.realpathSync(existing), ...tail);
  } catch (err) {
    return `the path cannot be resolved: ${err.code || err.message}`;
  }
  const rel = path.relative(root, real);
  if (rel === '' || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return `${abs} is not inside the temporary directory ${root}`;
  }
  return null;
}

module.exports = { throwawayPathProblem };

'use strict';
// Accepts a database path only when it lies strictly inside the temporary directory (B1 design §8.4).
// The path must be absolute and free of `..` segments. Ancestors are examined with lstat, so a
// dangling symlink counts as existing (realpath then fails and the path is refused). The nearest
// existing ancestor is resolved with realpathSync, a not-yet-created tail is judged by where it
// would land, and a final component that is itself a symlink is refused.
const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * @param {unknown} p a candidate database path
 * @returns {{ real: string|null, problem: string|null }} the checked real path, or why not
 */
function resolveThrowawayPath(p) {
  if (typeof p !== 'string' || p === '') return { real: null, problem: 'no database path is set' };
  if (!path.isAbsolute(p)) return { real: null, problem: `${p} is not an absolute path` };
  if (p.split(/[\\/]/).includes('..')) {
    return { real: null, problem: `${p} contains a ".." segment` };
  }
  let root;
  try {
    root = fs.realpathSync(os.tmpdir());
  } catch (err) {
    return {
      real: null,
      problem: `the temporary directory cannot be resolved: ${err.code || err.message}`,
    };
  }
  const abs = path.resolve(p);
  // Walk up to the nearest ancestor that lstat can see, then re-append the missing tail.
  let existing = abs;
  const tail = [];
  for (;;) {
    try {
      fs.lstatSync(existing);
      break;
    } catch (err) {
      if (err.code !== 'ENOENT') {
        return { real: null, problem: `the path cannot be examined: ${err.code || err.message}` };
      }
      const parent = path.dirname(existing);
      if (parent === existing) break;
      tail.unshift(path.basename(existing));
      existing = parent;
    }
  }
  if (tail.length === 0 && fs.lstatSync(abs).isSymbolicLink()) {
    return { real: null, problem: `${abs} is a symbolic link` };
  }
  let real;
  try {
    real = path.join(fs.realpathSync(existing), ...tail);
  } catch (err) {
    return { real: null, problem: `the path cannot be resolved: ${err.code || err.message}` };
  }
  const rel = path.relative(root, real);
  if (rel === '' || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return { real: null, problem: `${abs} is not inside the temporary directory ${root}` };
  }
  return { real, problem: null };
}

/**
 * @param {unknown} p a candidate database path
 * @returns {string|null} null only when p is acceptable
 */
function throwawayPathProblem(p) {
  return resolveThrowawayPath(p).problem;
}

module.exports = { throwawayPathProblem, resolveThrowawayPath };

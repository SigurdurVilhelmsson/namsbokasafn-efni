'use strict';
// Accepts a database path only when it lies strictly inside the temporary directory (B1 design §8.4).
// The path must be absolute and free of `..` segments. Ancestors are examined with lstat, so a
// dangling symlink counts as existing (realpath then fails and the path is refused). The nearest
// existing ancestor is resolved with realpathSync, a not-yet-created tail is judged by where it
// would land, and a final component that is itself a symlink is refused.
//
// os.tmpdir() reads TMPDIR, so the root is checked too: a temporary root that is the filesystem root, an ancestor of
// this checkout or inside it is refused, and so is a checked path inside the checkout. With TMPDIR=/ the guard would
// otherwise accept production's research file in the checkout's pipeline-output/. The last rule is implied by the
// first two (a path inside both the root and the checkout means one contains the other); it stays as a second line.
const fs = require('fs');
const os = require('os');
const path = require('path');

// The checkout this file belongs to, from its own location (server/lib/ -> the repository root), never the cwd.
const CHECKOUT = path.resolve(__dirname, '..', '..');

/** Whether `child` is `parent` or lies inside it (both already real paths). */
function within(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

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
  let checkout;
  try {
    root = fs.realpathSync(os.tmpdir());
    checkout = fs.realpathSync(CHECKOUT);
  } catch (err) {
    return {
      real: null,
      problem: `the temporary directory or the checkout cannot be resolved: ${err.code || err.message}`,
    };
  }
  if (root === path.parse(root).root) {
    return { real: null, problem: `the temporary directory ${root} is the filesystem root` };
  }
  if (within(root, checkout)) {
    return {
      real: null,
      problem: `the temporary directory ${root} holds the checkout ${checkout}`,
    };
  }
  if (within(checkout, root)) {
    return {
      real: null,
      problem: `the temporary directory ${root} is inside the checkout ${checkout}`,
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
  if (within(checkout, real)) {
    return { real: null, problem: `${abs} is inside the checkout ${checkout}` };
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

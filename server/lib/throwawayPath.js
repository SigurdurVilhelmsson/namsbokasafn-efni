'use strict';
// Accepts a database path only when it lies strictly inside the temporary directory (B1 design §8.4).
// The path must be absolute and free of `..` segments. Ancestors are examined with lstat, so a
// dangling symlink counts as existing (realpath then fails and the path is refused). The nearest
// existing ancestor is resolved with realpathSync, a not-yet-created tail is judged by where it
// would land, and a final component that is itself a symlink is refused.
//
// os.tmpdir() reads TMPDIR, so the root is checked too: a temporary root that is the filesystem root, an ancestor of
// a protected checkout or inside it is refused, and so is a checked path inside one. With TMPDIR=/ the guard would
// otherwise accept production's research file in the checkout's pipeline-output/. The last rule is implied by the
// first two (a path inside both the root and the checkout means one contains the other); it stays as a second line.
//
// The protected checkouts are this file's own and, when that is a linked git worktree, the main checkout of its
// repository (§C272): from a worktree, a TMPDIR inside the main checkout would otherwise pass the main checkout's own
// research file. A checkout that lies inside the temporary directory is refused, not trusted: a path cannot tell it
// from a TMPDIR set to an ancestor such as $HOME, so the refusal names the remedy instead.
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
 * The checkouts a throwaway path must stay out of: `checkout` itself, and the main checkout of its repository when
 * `checkout` is a linked worktree. A worktree's `.git` is a file naming its git directory, whose `commondir` names the
 * repository's git directory; that directory's parent is the main checkout. A `.git` file that cannot be followed
 * gives a problem, so the guard fails closed when it cannot tell where it stands. No `.git` (a copy outside git), a
 * `.git` directory (the main checkout itself), a git directory without `commondir` (a separate git directory, so this
 * is the main checkout) and a bare repository (no main checkout) all protect `checkout` alone.
 * @param {string} checkout a real path
 * @returns {{ checkouts: string[]|null, problem: string|null }}
 */
function protectedCheckouts(checkout) {
  const dotGit = path.join(checkout, '.git');
  let st;
  try {
    st = fs.lstatSync(dotGit);
  } catch (err) {
    if (err.code === 'ENOENT') return { checkouts: [checkout], problem: null };
    return { checkouts: null, problem: `${dotGit} cannot be examined: ${err.code || err.message}` };
  }
  if (!st.isFile()) return { checkouts: [checkout], problem: null };
  try {
    const line = /^gitdir: (.+)$/m.exec(fs.readFileSync(dotGit, 'utf8'));
    if (!line) throw new Error('it names no gitdir');
    const gitDir = fs.realpathSync(path.resolve(checkout, line[1].trim()));
    const commonFile = path.join(gitDir, 'commondir');
    if (!fs.existsSync(commonFile)) return { checkouts: [checkout], problem: null };
    const common = fs.realpathSync(
      path.resolve(gitDir, fs.readFileSync(commonFile, 'utf8').trim())
    );
    if (path.basename(common) !== '.git') return { checkouts: [checkout], problem: null };
    const main = fs.realpathSync(path.dirname(common));
    return { checkouts: main === checkout ? [checkout] : [checkout, main], problem: null };
  } catch (err) {
    return {
      checkouts: null,
      problem: `cannot tell which repository ${dotGit} belongs to: ${err.code || err.message}`,
    };
  }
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
  const guarded = protectedCheckouts(checkout);
  if (guarded.problem) return { real: null, problem: guarded.problem };
  for (const co of guarded.checkouts) {
    if (within(root, co)) {
      return {
        real: null,
        problem:
          `the temporary directory ${root} holds the checkout ${co}; ` +
          'point TMPDIR at a directory outside it (for example TMPDIR="$(mktemp -d)")',
      };
    }
    if (within(co, root)) {
      return {
        real: null,
        problem: `the temporary directory ${root} is inside the checkout ${co}`,
      };
    }
  }
  const abs = path.resolve(p);
  // Walk up to the nearest ancestor that lstat can see, then re-append the missing tail. The stat of the path
  // itself is kept, so a file that vanishes after this look is judged by it rather than looked at again.
  let existing = abs;
  let existingStat = null;
  const tail = [];
  for (;;) {
    try {
      existingStat = fs.lstatSync(existing);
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
  if (tail.length === 0 && existingStat && existingStat.isSymbolicLink()) {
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
  for (const co of guarded.checkouts) {
    if (within(co, real)) return { real: null, problem: `${abs} is inside the checkout ${co}` };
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

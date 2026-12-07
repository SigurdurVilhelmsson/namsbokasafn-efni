#!/usr/bin/env node
/**
 * figure-sidecar-rulings.js
 * Records or checks the figure labels [USER] worded straight into sidecars.
 *
 * They are `sidecarLabels` in a book's figure-label-status.json (§C295 blocker 9; [USER]'s answer to
 * the sidecar-labels design, 2026-12-06).
 *
 *   node tools/figure-sidecar-rulings.js --book <slug> --check
 *   node tools/figure-sidecar-rulings.js --book <slug> --write
 *
 * Both re-derive the rulings from committed git history (`tools/lib/figure-sidecar-rulings.js`), so
 * both refuse a shallow clone. `--check` also compares each entry with its sidecar on disk: it exits 1
 * when the file differs from the derivation, when a block cannot be classified, or when a ruled block
 * changed in a sidecar with no `state`, and it prints, without failing, a ruling an editor's change has
 * superseded and a reversal recorded by hand whose commit is not yet classified. `--write` refuses
 * uncommitted sidecars, which history cannot see, and writes nothing when any block is refused; it
 * replaces `sidecarLabels` only, and leaves every other key of the file byte for byte.
 *
 * A reversal: change the sidecar block and the entry's value together, back to provisional, and
 * commit; then classify that commit in RULING_COMMITS and run `--write`, so the entry names it.
 *
 * Arguments are parsed strictly: an unknown or repeated one exits 2, never a silent no-op.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  RULING_COMMITS,
  ORIGIN_OVERRIDES,
  deriveSidecarRulings,
  readSidecarHistories,
  isShallowRepository,
} from './lib/figure-sidecar-rulings.js';
import {
  FIGURE_LABEL_STATUS_FILE,
  readSidecarLabelStatus,
  loadBookSidecars,
  sidecarLabelStatusDrift,
} from './lib/figure-label-status.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'usage: node tools/figure-sidecar-rulings.js --book <slug> (--check | --write)';

/** Where the file and the derivation disagree, one line each. */
function labelDiff(before, after) {
  const lines = [];
  const figures = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  for (const figure of figures) {
    const b = before[figure] || {};
    const a = after[figure] || {};
    for (const key of [...new Set([...Object.keys(b), ...Object.keys(a)])]) {
      const was = Object.hasOwn(b, key) ? b[key] : undefined;
      const now = Object.hasOwn(a, key) ? a[key] : undefined;
      if (JSON.stringify(was) === JSON.stringify(now)) continue;
      if (!was)
        lines.push(
          `${figure} "${key}": no entry in the file; history gives ${JSON.stringify(now)}`
        );
      else if (!now)
        lines.push(`${figure} "${key}": the file has ${JSON.stringify(was)}; history gives none`);
      else
        lines.push(
          `${figure} "${key}": the file has ${JSON.stringify(was)}; history gives ${JSON.stringify(now)}`
        );
    }
  }
  return lines;
}

/** `origin count, …` over the entries. */
function originCounts(labels) {
  const counts = {};
  for (const entries of Object.values(labels)) {
    for (const e of Object.values(entries)) counts[e.origin] = (counts[e.origin] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((x, y) => y[1] - x[1])
    .map(([o, n]) => `${o} ${n}`)
    .join(', ');
}

/**
 * @param {string[]} argv
 * @param {{repoRoot?: string, rulingCommits?: object, overrides?: object,
 *   out?: (line: string) => void, err?: (line: string) => void}} [opts]
 * @returns {number}  the exit code
 */
export function main(argv, opts = {}) {
  const {
    repoRoot = REPO_ROOT,
    rulingCommits = RULING_COMMITS,
    overrides = ORIGIN_OVERRIDES,
    out = (l) => console.log(l),
    err = (l) => console.error(l),
  } = opts;

  let book = null;
  let mode = null;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--book' && book === null && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      book = argv[(i += 1)];
    } else if ((a === '--check' || a === '--write') && mode === null) {
      mode = a.slice(2);
    } else {
      err(`unknown or repeated argument: ${a}`);
      err(USAGE);
      return 2;
    }
  }
  if (!book || !mode) {
    err(USAGE);
    return 2;
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(book)) {
    err(`--book takes a book slug, such as efnafraedi-2e; got "${book}"`);
    return 2;
  }

  const bookRel = path.join('books', book);
  const bookDir = path.join(repoRoot, bookRel);
  const statusFile = path.join(bookDir, FIGURE_LABEL_STATUS_FILE);
  if (!fs.existsSync(statusFile)) {
    err(`${bookRel} has no ${FIGURE_LABEL_STATUS_FILE}`);
    return 1;
  }
  if (isShallowRepository(repoRoot)) {
    err(
      "this clone is shallow, so each sidecar's first add reads as its current value and no ruling " +
        'can be found: run on a full clone (git fetch --unshallow)'
    );
    return 1;
  }
  const dirty =
    mode === 'write' &&
    execFileSync('git', ['status', '--porcelain', '--', path.join(bookRel, 'figure-text')], {
      cwd: repoRoot,
    })
      .toString()
      .trim();
  if (dirty) {
    err(
      `${bookRel}/figure-text has uncommitted changes, which history cannot see: commit them first`
    );
    return 1;
  }

  const raw = fs.readFileSync(statusFile, 'utf8');
  const doc = JSON.parse(raw);
  let existing;
  let histories;
  try {
    existing = readSidecarLabelStatus(doc) || {};
    histories = readSidecarHistories(repoRoot, bookRel);
  } catch (e) {
    err(e.message);
    return 1;
  }
  const { labels, refusals, editorial, pending } = deriveSidecarRulings(histories, {
    rulingCommits,
    overrides,
    existing,
  });
  for (const line of editorial) out(`editors' layer, not a ruling: ${line}`);
  for (const line of pending) out(`pending: ${line}`);
  if (refusals.length > 0) {
    for (const line of refusals) err(`refused: ${line}`);
    err(`${refusals.length} block(s) refused${mode === 'write' ? '; nothing written' : ''}`);
    return 1;
  }

  const figures = Object.keys(labels).length;
  const entries = Object.values(labels).reduce((n, e) => n + Object.keys(e).length, 0);
  let diff = [];
  if (mode === 'write') {
    doc.sidecarLabels = labels;
    const tmp = `${statusFile}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(doc, null, 2)}\n`);
    fs.renameSync(tmp, statusFile);
    out(
      `wrote ${entries} entries in ${figures} figures to ${bookRel}/${FIGURE_LABEL_STATUS_FILE} (${originCounts(labels)})`
    );
  } else {
    diff = labelDiff(existing, labels);
    for (const line of diff) err(`differs: ${line}`);
  }

  const { failures, superseded } = sidecarLabelStatusDrift(loadBookSidecars(bookDir), labels);
  for (const line of superseded) out(`superseded: ${line}`);
  for (const line of failures) err(`fails: ${line}`);
  if (mode === 'check' && diff.length === 0 && failures.length === 0) {
    out(
      `${entries} entries in ${figures} figures agree with history and with the sidecars (${originCounts(labels)})`
    );
  }
  return diff.length > 0 || failures.length > 0 ? 1 : 0;
}

/* c8 ignore start -- CLI wiring; main() above is what the tests drive. */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // A failure default first: a run that reaches no verdict must not exit 0.
  process.exitCode = 1;
  // `process.exitCode`, never `process.exit()`: stdout to a pipe is asynchronous.
  process.exitCode = main(process.argv.slice(2));
}
/* c8 ignore stop */

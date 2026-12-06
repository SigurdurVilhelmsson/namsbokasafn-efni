/**
 * §C297 — a module inject REFUSES must not leave a green manifest behind.
 *
 * Inject refuses a module two ways, `SKIPPED — incomplete injection` and `FAILED` (a thrown
 * error), sets exit code 1, and leaves the module's committed `03-translated` file in place. It
 * then rebuilds `translation-errors.json` from `03-translated` on disk, so the manifest judged the
 * refused module from its OLD file and could read `green: true` for a run that refused modules
 * (observed 2026-09-01: 94 of 149 refused under a green manifest).
 *
 * These tests run the real CLI. Inject resolves `books/<slug>` against its working directory, so
 * each test runs it from a fresh temp dir holding a fixture book: copies of one chemistry module's
 * inputs, read from the real tree (read-only). The unit's MT lock file is never copied or read.
 * Nothing is written under the real `books/`.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BOOK = 'efnafraedi-2e';
const MODULE = 'm68663'; // ch01's introduction: small, and its MT injects completely
const INPUTS = [
  ['01-source', `${MODULE}.cnxml`],
  ['02-structure', `${MODULE}-structure.json`],
  ['02-structure', `${MODULE}-equations.json`],
  ['02-structure', `${MODULE}-inline-attrs.json`],
  ['02-for-mt', `${MODULE}-segments.en.md`],
  ['02-mt-output', `${MODULE}-segments.is.md`],
  ['02-mt-output', `${MODULE}-provenance.json`], // inject refuses to guess the MT's producer
  // Chemistry is served from the Fable layer where it has one (§C291), so copy that layer too.
  ['02-mt-fable', `${MODULE}-segments.is.md`],
  ['02-mt-fable', `${MODULE}-fable.json`],
  ['02-mt-fable', `${MODULE}-tags.jsonl`],
];

const roots = [];
afterEach(() => {
  while (roots.length) fs.rmSync(roots.pop(), { recursive: true, force: true });
});

/** A fresh fixture book in a temp dir; returns the dir and its book path. */
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'c297-inject-'));
  roots.push(root);
  const book = path.join(root, 'books', BOOK);
  for (const [stage, name] of INPUTS) {
    const from = path.join(REPO, 'books', BOOK, stage, 'ch01', name);
    if (!fs.existsSync(from)) continue; // optional inputs this module does not have
    fs.mkdirSync(path.join(book, stage, 'ch01'), { recursive: true });
    fs.copyFileSync(from, path.join(book, stage, 'ch01', name));
  }
  return { root, book };
}

function inject(root) {
  const r = spawnSync(
    process.execPath,
    [path.join(REPO, 'tools', 'cnxml-inject.js'), '--book', BOOK, '--chapter', '1'],
    { cwd: root, encoding: 'utf8', timeout: 120000 }
  );
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}

const manifest = (book) =>
  JSON.parse(fs.readFileSync(path.join(book, 'translation-errors.json'), 'utf8')).tracks[
    'mt-preview'
  ];
const translated = (book) =>
  path.join(book, '03-translated', 'mt-preview', 'ch01', `${MODULE}.cnxml`);

describe('§C297 — inject reports the modules it refused, and a refusal is never green', () => {
  it('PRECONDITION: the fixture holds the module’s inputs', () => {
    const { book } = fixture();
    expect(fs.existsSync(path.join(book, '01-source', 'ch01', `${MODULE}.cnxml`))).toBe(true);
    expect(fs.existsSync(path.join(book, '02-mt-output', 'ch01', `${MODULE}-segments.is.md`))).toBe(
      true
    );
  });

  it('CONTROL — a clean run writes the module, refuses nothing, and reads green', () => {
    const { root, book } = fixture();
    const r = inject(root);
    expect(r.status, r.out).toBe(0);
    expect(fs.existsSync(translated(book))).toBe(true);
    const m = manifest(book);
    expect(m.refused).toEqual([]);
    expect(m.summary.refused).toBe(0);
    expect(m.summary.green).toBe(true);
  });

  it('a SKIPPED module is listed as refused, and the run is not green, though its old file is perfect', () => {
    const { root, book } = fixture();
    expect(inject(root).status).toBe(0); // puts a good file on disk, as a committed tree has
    const before = fs.readFileSync(translated(book), 'utf8');

    // Drop the first segment from both MT layers, so this run's injection is incomplete.
    for (const layer of ['02-mt-output', '02-mt-fable']) {
      const mtPath = path.join(book, layer, 'ch01', `${MODULE}-segments.is.md`);
      const mt = fs.readFileSync(mtPath, 'utf8');
      const marks = [...mt.matchAll(/<!--\s*SEG:/g)].map((x) => x.index);
      expect(marks.length).toBeGreaterThan(1);
      fs.writeFileSync(mtPath, mt.slice(0, marks[0]) + mt.slice(marks[1]));
    }

    const r = inject(root);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain(`${MODULE}: SKIPPED — incomplete injection`);
    expect(fs.readFileSync(translated(book), 'utf8')).toBe(before); // the old file is what was judged
    const m = manifest(book);
    expect(m.summary.perfect).toBe(1);
    expect(m.refused).toEqual([{ moduleId: MODULE, chapter: 'ch01', reason: 'incomplete' }]);
    expect(m.summary.green).toBe(false);
    expect(r.out).toMatch(/Fidelity summary: .*1 refused this run/);
  });

  it('a FAILED module is listed as refused, and the run is not green', () => {
    const { root, book } = fixture();
    expect(inject(root).status).toBe(0);
    fs.writeFileSync(
      path.join(book, '02-structure', 'ch01', `${MODULE}-structure.json`),
      '{ not json'
    );

    const r = inject(root);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain(`${MODULE}: FAILED`);
    const m = manifest(book);
    expect(m.refused).toEqual([{ moduleId: MODULE, chapter: 'ch01', reason: 'failed' }]);
    expect(m.summary.green).toBe(false);
  });
});

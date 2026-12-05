/**
 * §C291: a bare command-line inject reads the layer the book is served from, and the
 * value reaches the page.
 *
 * The 2026-12-04 decision makes chemistry's preview publish `02-mt-fable` (the text its editors
 * are served), with pure MT (`02-mt-output`) frozen underneath. This drives the REAL CLI,
 * spawned, against a throwaway copy of chemistry ch01 (the harness of
 * cnxml-inject-faithful-track-guard.test.js), where m68663's title carries a different token in
 * each layer. Each assertion reads WHICH text reached the output, as the whole value of the
 * element keyed by the source id (CLAUDE.md: compare values at the id, never count tokens), in
 * the injected CNXML and in the page rendered from it.
 *
 * Never point it at the real tree: a refused shape would otherwise be a write.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import {
  cpSync,
  rmSync,
  mkdtempSync,
  mkdirSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { DOMParser } from '@xmldom/xmldom';
import { renderCnxmlToHtml } from '../cnxml-render.js';

const REAL_ROOT = join(import.meta.dirname, '..', '..');
const INJECT = join(REAL_ROOT, 'tools', 'cnxml-inject.js');

const CHEM = 'efnafraedi-2e';
const CHEM_MOD = 'm68663';
const MT_TOKEN = 'MTSERVEDq4m';
const FABLE_TOKEN = 'FABLESERVEDz9k';

// The control book: biology, served from pure MT.
const BIO = 'liffraedi-2e';
const BIO_CH = 'ch03';
const BIO_MT_TOKEN = 'BIOMTSERVEDp2w';

/** Replace the text of `<mod>:title:auto-1` in a segments file with `token`. */
function withTitle(segmentsMd, mod, token) {
  const marker = `<!-- SEG:${mod}:title:auto-1 -->`;
  const at = segmentsMd.indexOf(marker);
  if (at < 0) throw new Error(`fixture: ${marker} not found`);
  const start = at + marker.length + 1; // past the marker's newline
  const end = segmentsMd.indexOf('\n', start);
  return segmentsMd.slice(0, start) + token + (end < 0 ? '' : segmentsMd.slice(end));
}

/** Book-level files plus one chapter of each stage inject reads (no 03-translated, no residue reports). */
function copyBookChapter(base, book, ch, stages) {
  const realBook = join(REAL_ROOT, 'books', book);
  const dest = join(base, book);
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(realBook, { withFileTypes: true })) {
    if (entry.isFile() && !entry.name.startsWith('residue-report.')) {
      cpSync(join(realBook, entry.name), join(dest, entry.name));
    }
  }
  if (existsSync(join(realBook, 'glossary'))) {
    cpSync(join(realBook, 'glossary'), join(dest, 'glossary'), { recursive: true });
  }
  for (const stage of stages) {
    cpSync(join(realBook, stage, ch), join(dest, stage, ch), { recursive: true });
  }
  return dest;
}

/** The first biology ch03 module that has an MT title segment. */
function pickBioModule() {
  const dir = join(REAL_ROOT, 'books', BIO, '02-mt-output', BIO_CH);
  for (const f of readdirSync(dir)
    .filter((n) => /^m\d+-segments\.is\.md$/.test(n))
    .sort()) {
    const mod = f.split('-')[0];
    if (readFileSync(join(dir, f), 'utf8').includes(`<!-- SEG:${mod}:title:auto-1 -->`)) return mod;
  }
  throw new Error('fixture: no biology ch03 module with a title segment');
}

let BASE;
let BIO_MOD;
beforeAll(() => {
  BASE = mkdtempSync(join(tmpdir(), 'efni-c291-base-'));
  const stages = ['01-source', '02-for-mt', '02-structure', '02-mt-output'];

  const chem = copyBookChapter(BASE, CHEM, 'ch01', stages);
  const mtPath = join(chem, '02-mt-output', 'ch01', `${CHEM_MOD}-segments.is.md`);
  writeFileSync(mtPath, withTitle(readFileSync(mtPath, 'utf8'), CHEM_MOD, MT_TOKEN));
  const realFable = join(
    REAL_ROOT,
    'books',
    CHEM,
    '02-mt-fable',
    'ch01',
    `${CHEM_MOD}-segments.is.md`
  );
  mkdirSync(join(chem, '02-mt-fable', 'ch01'), { recursive: true });
  writeFileSync(
    join(chem, '02-mt-fable', 'ch01', `${CHEM_MOD}-segments.is.md`),
    withTitle(readFileSync(realFable, 'utf8'), CHEM_MOD, FABLE_TOKEN)
  );

  BIO_MOD = pickBioModule();
  const bio = copyBookChapter(BASE, BIO, BIO_CH, stages);
  const bioMt = join(bio, '02-mt-output', BIO_CH, `${BIO_MOD}-segments.is.md`);
  writeFileSync(bioMt, withTitle(readFileSync(bioMt, 'utf8'), BIO_MOD, BIO_MT_TOKEN));
}, 120_000);
afterAll(() => {
  if (BASE) rmSync(BASE, { recursive: true, force: true });
});

let WORK;
beforeEach(() => {
  WORK = mkdtempSync(join(tmpdir(), 'efni-c291-work-'));
  cpSync(BASE, join(WORK, 'books'), { recursive: true });
});
afterEach(() => {
  if (WORK) rmSync(WORK, { recursive: true, force: true });
});

function runInject(book, chapter, mod, extraArgs = []) {
  return spawnSync(
    'node',
    [INJECT, '--book', book, '--chapter', chapter, '--module', mod, ...extraArgs],
    { cwd: WORK, encoding: 'utf8', timeout: 90_000 }
  );
}

const OUT = (book, ch, mod) =>
  join(WORK, 'books', book, '03-translated', 'mt-preview', ch, `${mod}.cnxml`);

/** The whole text of the document's own <title> (the direct child of <document>). */
function documentTitle(cnxml) {
  const doc = new DOMParser().parseFromString(cnxml, 'text/xml');
  const root = doc.documentElement;
  for (let n = root.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && n.localName === 'title') return n.textContent.trim();
  }
  return null;
}

/** The whole text of the rendered page's heading, `<h1 id="title">`. */
function pageHeading(cnxml, book) {
  const rendered = renderCnxmlToHtml(cnxml, { bookSlug: book });
  const html = typeof rendered === 'string' ? rendered : rendered.html || '';
  const m = html.match(/<h1 id="title">([\s\S]*?)<\/h1>/);
  return m ? m[1].trim() : null;
}

describe("§C291: chemistry's command-line inject reads the Fable layer by default", () => {
  it('a bare inject writes the Fable title, as the whole value of the document title', () => {
    const r = runInject(CHEM, '1', CHEM_MOD);
    expect(r.status, r.stderr).toBe(0);
    const cnxml = readFileSync(OUT(CHEM, 'ch01', CHEM_MOD), 'utf8');
    expect(documentTitle(cnxml)).toBe(FABLE_TOKEN);
    expect(cnxml).not.toContain(MT_TOKEN);
  });

  it('the Fable title reaches the rendered page as its heading', () => {
    expect(runInject(CHEM, '1', CHEM_MOD).status).toBe(0);
    const cnxml = readFileSync(OUT(CHEM, 'ch01', CHEM_MOD), 'utf8');
    expect(pageHeading(cnxml, CHEM)).toBe(FABLE_TOKEN);
  });

  it('naming the served layer explicitly writes the same text', () => {
    const r = runInject(CHEM, '1', CHEM_MOD, ['--source-dir', '02-mt-fable']);
    expect(r.status, r.stderr).toBe(0);
    expect(documentTitle(readFileSync(OUT(CHEM, 'ch01', CHEM_MOD), 'utf8'))).toBe(FABLE_TOKEN);
  });
});

describe('§C291 D3: an explicit preview source that is not the served layer is refused', () => {
  for (const dir of ['02-mt-output', '02-mt-output/', '02-mt-revised']) {
    it(`refuses --source-dir ${dir} for chemistry, before any write`, () => {
      const errorsPath = join(WORK, 'books', CHEM, 'translation-errors.json');
      const errorsBefore = readFileSync(errorsPath, 'utf8');
      const r = runInject(CHEM, '1', CHEM_MOD, ['--source-dir', dir]);
      expect(r.status).toBe(1);
      expect(existsSync(OUT(CHEM, 'ch01', CHEM_MOD))).toBe(false);
      expect(existsSync(join(WORK, 'books', CHEM, 'residue-report.mt-preview.json'))).toBe(false);
      expect(readFileSync(errorsPath, 'utf8')).toBe(errorsBefore);
      expect(r.stderr).toContain(`--source-dir '${dir}'`);
      expect(r.stderr).toContain('02-mt-fable');
      expect(r.stderr).toContain('--allow-unserved-source');
      expect(r.stderr).not.toContain('FAILED');
    });
  }

  // The control: the harness CAN see pure-MT text, so the Fable results above are the
  // resolution's doing, not a fixture that only ever holds one value.
  it('with --allow-unserved-source it writes pure MT, and warns', () => {
    const r = runInject(CHEM, '1', CHEM_MOD, [
      '--source-dir',
      '02-mt-output',
      '--allow-unserved-source',
    ]);
    expect(r.status, r.stderr).toBe(0);
    const cnxml = readFileSync(OUT(CHEM, 'ch01', CHEM_MOD), 'utf8');
    expect(documentTitle(cnxml)).toBe(MT_TOKEN);
    expect(cnxml).not.toContain(FABLE_TOKEN);
    expect(r.stderr).toContain('--allow-unserved-source');
    expect(r.stderr).toContain('02-mt-fable');
  });
});

describe('§C291: a book served from pure MT is unchanged', () => {
  it("biology's bare inject still writes its 02-mt-output text", () => {
    const r = runInject(BIO, '3', BIO_MOD);
    expect(r.status, r.stderr).toBe(0);
    expect(documentTitle(readFileSync(OUT(BIO, BIO_CH, BIO_MOD), 'utf8'))).toBe(BIO_MT_TOKEN);
  });

  it("biology's explicit --source-dir 02-mt-output is its served layer, so it is not refused", () => {
    const r = runInject(BIO, '3', BIO_MOD, ['--source-dir', '02-mt-output']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toContain('--allow-unserved-source');
  });
});

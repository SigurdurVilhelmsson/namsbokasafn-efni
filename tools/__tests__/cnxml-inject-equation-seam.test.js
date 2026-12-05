// Regression test for the WS4 item 5 "second seam" bug: standalone <equation> blocks
// (and example/exercise/note math) are sliced VERBATIM out of `originalCnxml` by
// regex-based builders in cnxml-inject.js and never touch the `equations` object,
// so substituting only the equations object (Task 2) leaves their math labels in
// English. The fix substitutes `originalCnxml` itself at the read seam in
// loadModuleInputs() so every builder that slices from it inherits the substitution.
//
// Uses the real book fixture (mirrors tools/__tests__/pipeline-integration.test.js):
// module m68786 (ch12) is the confirmed real-world repro — its source has two
// <m:mtext>rate</m:mtext> labels, one reachable only via the inline [[MATH:N]] →
// equations-object path, and one inside a standalone
// <equation id="fs-idm243742160"> sliced straight from originalCnxml.
//
// §C295 ([USER] 2026-12-05): chemistry's math-label rulings are provisional, so this test owns
// its label instead of riding on a ruled one. It asserted `rate` → `hraði`, which rests on two
// live rulings: the map's value (the lead's 2026-07-05 choice) and `rate`'s place on
// LOCALIZABLE_SHORT_LABELS ([USER] 2026-09-04). Reversing either turned it red. Planting the
// dated value in the copy's map survives the first reversal and not the second, because a
// 4-character label keeps its English unless allow-listed. So the copy carries a test-owned
// label at both of m68786's `rate` sites: in 01-source (the standalone path) and in the generated
// 02-structure equations file (the inline path). It is 9 characters, so no short-label rule
// applies, and it maps to a sentinel that occurs nowhere in the book.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execSync } from 'child_process';
import { readFileSync, writeFileSync, existsSync, cpSync, rmSync, mkdtempSync } from 'fs';
import { join, sep } from 'path';
import { tmpdir } from 'os';

const REAL_ROOT = join(import.meta.dirname, '..', '..');
const TOOLS = join(REAL_ROOT, 'tools');

let ROOT;
let BOOKS;

beforeAll(() => {
  ROOT = mkdtempSync(join(tmpdir(), 'efni-equation-seam-'));
  BOOKS = join(ROOT, 'books', 'efnafraedi-2e');
  // Same exclusion policy as pipeline-integration.test.js: drop media/ (heavy images +
  // image-mapping.json) and .backup artifacts so the copy stays small and fast.
  cpSync(join(REAL_ROOT, 'books', 'efnafraedi-2e'), BOOKS, {
    recursive: true,
    filter: (src) => !src.includes(`${sep}media`) && !src.includes('.backup'),
  });
}, 60_000);

afterAll(() => {
  if (ROOT) rmSync(ROOT, { recursive: true, force: true });
});

function run(cmd) {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf8', timeout: 60_000 });
}

const PROBE = 'seamprobe';
const SENTINEL = 'saumprufa';
const leaf = (text) => `<m:mtext>${text}</m:mtext>`;
const countOf = (s, needle) => s.split(needle).length - 1;

/** Replace every `rate` label leaf in one copied file with the probe; returns how many. */
function plantProbe(relPath) {
  const p = join(BOOKS, relPath);
  const before = readFileSync(p, 'utf8');
  const n = countOf(before, leaf('rate'));
  writeFileSync(p, before.split(leaf('rate')).join(leaf(PROBE)), 'utf8');
  return n;
}

describe('originalCnxml math-label substitution seam (standalone <equation>)', () => {
  it('substitutes the English math label inside a standalone <equation> block (m68786, ch12)', () => {
    // Control: the probe must be absent before planting and actually planted, or every
    // assertion below could pass on a module that no longer has these sites.
    const mapPath = join(BOOKS, 'math-label-map.json');
    const map = JSON.parse(readFileSync(mapPath, 'utf8'));
    expect(map[PROBE], `${PROBE} must not be in the real map`).toBeUndefined();
    map[PROBE] = SENTINEL;
    writeFileSync(mapPath, JSON.stringify(map, null, 2) + '\n', 'utf8');
    expect(plantProbe(join('01-source', 'ch12', 'm68786.cnxml'))).toBe(2);
    expect(plantProbe(join('02-structure', 'ch12', 'm68786-equations.json'))).toBe(2);

    run(`node ${join(TOOLS, 'cnxml-inject.js')} --book efnafraedi-2e --chapter 12 --module m68786`);

    const outputPath = join(BOOKS, '03-translated', 'mt-preview', 'ch12', 'm68786.cnxml');
    expect(existsSync(outputPath)).toBe(true);

    const cnxml = readFileSync(outputPath, 'utf8');

    // The standalone equation (never touches the `equations` object at emit time —
    // it's sliced verbatim from originalCnxml by buildEquation) must have its
    // English math label substituted. Keyed on the element's id, never on prose.
    const equationMatch = cnxml.match(/<equation id="fs-idm243742160"[\s\S]*?<\/equation>/);
    expect(
      equationMatch,
      'standalone <equation id="fs-idm243742160"> not found in output'
    ).not.toBeNull();
    expect(equationMatch[0]).toContain(leaf(SENTINEL));
    expect(equationMatch[0]).not.toContain(leaf(PROBE));

    // The inline [[MATH:N]] occurrence (routed through the equations object) should
    // also be substituted — confirming both paths agree, not just the fixed one.
    expect(countOf(cnxml, leaf(PROBE))).toBe(0);
    expect(countOf(cnxml, leaf(SENTINEL))).toBe(2);
  });
});

// Regression test for WS4 #3: the unmapped-math-label WARNING must also cover the
// second seam. Before the fix, reportMathLabels() only read Object.values(equations)
// — a label whose ONLY occurrence is inside a standalone <equation> (sliced verbatim
// from originalCnxml, never entering the equations object) shipped English with no
// warning. The fix runs reportMathLabels() on the raw originalCnxml instead.
describe('unmapped math label report covers standalone <equation> math (WS4 #3)', () => {
  it('warns about a label that appears only in a standalone <equation>, not in the equations object', () => {
    const sourcePath = join(BOOKS, '01-source', 'ch12', 'm68786.cnxml');
    const original = readFileSync(sourcePath, 'utf8');

    // "enzyme" is all-lowercase ASCII >=3 chars (buckets as a label), is absent from
    // efnafraedi-2e's math-label-map.json overlay, and never occurs as m:mtext/m:mi
    // content anywhere else in the book — so this is its one and only unmapped
    // occurrence, planted inside a standalone <equation> that buildEquation slices
    // verbatim from originalCnxml (never touching the `equations` object).
    const marker = '<equation id="fs-idm243742160"';
    expect(original.includes(marker), 'anchor equation not found in fixture').toBe(true);
    const injected = original.replace(
      marker,
      '<equation id="fs-test-ws4-3-enzyme" class="unnumbered"><m:math><m:mrow><m:mtext>enzyme</m:mtext></m:mrow></m:math></equation>' +
        marker
    );
    expect(injected).not.toBe(original);
    writeFileSync(sourcePath, injected, 'utf8');

    // Capture stderr (merged via shell redirection) — console.error warnings land there.
    const output = execSync(
      `node ${join(TOOLS, 'cnxml-inject.js')} --book efnafraedi-2e --chapter 12 --module m68786 2>&1`,
      { cwd: ROOT, encoding: 'utf8', timeout: 60_000 }
    );

    expect(output).toMatch(/unmapped math label\(s\): .*\benzyme\b/);
  });
});

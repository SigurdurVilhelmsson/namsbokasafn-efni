/**
 * §C296 — the two free, source-anchored QC tools' OWN verdicts and exit codes.
 *
 * CLAUDE.md names `source-roundtrip-check.js` (T2) and `render-oracle-check.js` (T0+T3) as the
 * checks to run before spending, and the per-chapter loop runs both. Until this file, no test ran
 * either CLI or asserted its exit code: the tests that import from them use a helper as a harness
 * for another fix. So a change that made either tool print ✅ and exit 0 over a real difference
 * left every test green.
 *
 * WHY FIXTURES, NOT A REAL CHAPTER. No chemistry chapter round-trips identically today (the
 * `<meaning>` id rewrite reaches most modules), so a test on a real chapter could pin only
 * "differs", and fixing that defect would turn it red. Each tool's `run()` takes a fixture `root`
 * and returns the exit code; one spawn per tool proves the CLI exits with what `run()` returns.
 * The fixture modules are copies of a real chemistry module read from `01-source` (read-only);
 * nothing is written under `books/`.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import * as T2 from '../source-roundtrip-check.js';
import * as T3 from '../render-oracle-check.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BOOK = 'efnafraedi-2e';
const MODULE = 'm68663'; // ch01's introduction: small, and it round-trips identically
const SOURCE = fs.readFileSync(
  path.join(REPO, 'books', BOOK, '01-source', 'ch01', `${MODULE}.cnxml`),
  'utf8'
);
// Two of its ids, read from the source so the fixture cannot drift from it.
const PARA_IDS = [...SOURCE.matchAll(/<para id="([^"]+)"/g)].map((m) => m[1]);
const NON_PARA_IDS = [...SOURCE.matchAll(/<(?:figure|media) id="([^"]+)"/g)].map((m) => m[1]);

let root;
/** Put `files` ({name: text}) into the fixture book's `01-source/<chapter>/`. */
function chapter(name, files) {
  const dir = path.join(root, 'books', BOOK, '01-source', name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
}
/** Run a tool's `run()` and keep what it printed. */
function call(tool, argv, opts = {}) {
  const out = [];
  const err = [];
  const code = tool.run(argv, {
    root,
    log: (s) => out.push(String(s)),
    error: (s) => err.push(String(s)),
    ...opts,
  });
  return { code, out, err, last: out.at(-1) ?? '' };
}

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'qc-verdicts-'));
  chapter('ch01', { [`${MODULE}.cnxml`]: SOURCE });
  chapter('ch02', { [`a-${MODULE}.cnxml`]: SOURCE, [`z-${MODULE}.cnxml`]: SOURCE });
  chapter('ch03', { [`${MODULE}.cnxml`]: SOURCE });
  const manifest = {
    chapters: {
      // T0 passes: every listed id is in the source.
      ch01: { [MODULE]: { ids: [...PARA_IDS, ...NON_PARA_IDS] } },
      // T0 fails: one listed id is in no source.
      ch02: { [`a-${MODULE}`]: { ids: [...PARA_IDS, 'qzx-not-in-any-source'] } },
      // The control has no paragraph it can delete.
      ch03: { [MODULE]: { ids: NON_PARA_IDS } },
    },
  };
  fs.writeFileSync(
    path.join(root, 'books', BOOK, 'openstax-id-manifest.json'),
    JSON.stringify(manifest)
  );
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('PRECONDITIONS', () => {
  it('the fixture module has paragraphs and non-paragraph ids to list', () => {
    expect(PARA_IDS.length).toBeGreaterThan(0);
    expect(NON_PARA_IDS.length).toBeGreaterThan(0);
  });
});

describe('source-roundtrip-check (T2): its verdict and exit code', () => {
  it('exits 0 and says so when every module round-trips identically', () => {
    const r = call(T2, [BOOK, 'ch01']);
    expect(r.code).toBe(0);
    expect(r.last).toBe('\n✅ every module round-trips identically');
    expect(r.out.some((l) => l.startsWith('🔴'))).toBe(false);
  });

  it('exits 1 and names the module when a round trip loses an element', () => {
    const victim = PARA_IDS[0];
    const lose = (src) =>
      T2.roundTrip(src).replace(new RegExp(`<para id="${victim}"[\\s\\S]*?</para>`), '');
    const r = call(T2, [BOOK, 'ch01'], { roundTrip: lose });
    expect(r.code).toBe(1);
    expect(r.out.some((l) => l.startsWith(`🔴 ${MODULE}`))).toBe(true);
    expect(r.out.some((l) => l.includes(`MISSING  para#${victim}`))).toBe(true);
    expect(r.last).toBe('\n🔴 1 module(s) differ from 01-source');
  });

  it('exits 1 when only an EARLIER module differs, so the last clean one cannot clear it', () => {
    let calls = 0;
    const firstLoses = (src) => {
      calls += 1;
      const out = T2.roundTrip(src);
      return calls === 1 ? out.replace(/<para [\s\S]*?<\/para>/, '') : out;
    };
    const r = call(T2, [BOOK, 'ch02'], { roundTrip: firstLoses });
    expect(calls).toBe(2); // control: both modules ran
    expect(r.code).toBe(1);
    expect(r.last).toBe('\n🔴 1 module(s) differ from 01-source');
  });

  it('exits 1 and says BUILD FAILED when a round trip throws', () => {
    const r = call(T2, [BOOK, 'ch01'], {
      roundTrip: () => {
        throw new Error('qzx build failure');
      },
    });
    expect(r.code).toBe(1);
    expect(r.out.some((l) => l.includes('BUILD FAILED: qzx build failure'))).toBe(true);
  });

  it('exits 2 on a usage error and on a chapter that does not exist', () => {
    expect(call(T2, []).code).toBe(2);
    const r = call(T2, [BOOK, 'ch99']);
    expect(r.code).toBe(2);
    expect(r.err.join('\n')).toMatch(/No such chapter/);
  });

  it('the CLI exits with what run() returns', () => {
    const r = spawnSync(process.execPath, ['tools/source-roundtrip-check.js'], {
      cwd: REPO,
      encoding: 'utf8',
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/^Usage: /);
  });
});

describe('render-oracle-check (T0+T3): its verdict and exit code', () => {
  it('exits 0 when every OpenStax id is in our source (T0)', () => {
    const r = call(T3, [BOOK, 'ch01']);
    expect(r.code).toBe(0);
    expect(r.out.some((l) => l === '   T0: OpenStax ids absent from our 01-source: 0 ✅')).toBe(
      true
    );
  });

  it('exits 1 when an OpenStax id is in no source module (T0)', () => {
    const r = call(T3, [BOOK, 'ch02']);
    expect(r.code).toBe(1);
    expect(r.out.some((l) => l === '   T0: OpenStax ids absent from our 01-source: 1 🔴')).toBe(
      true
    );
  });

  it('--control exits 0 when it can see a deleted paragraph', () => {
    const r = call(T3, [BOOK, 'ch01', '--control']);
    expect(r.code).toBe(0);
    expect(r.last).toBe('\n✅ CONTROL PASSES — the check detects a dropped block');
  });

  it('--control exits 1 when the render cannot see the deleted paragraph (CONTROL FAILS)', () => {
    // A render that ignores its input renders the unmutated module both times, so the deleted
    // paragraph never goes missing: the shape of a check that would read clean over a real loss.
    const blind = (_src, book) => T3.renderEnglishRoundTrip(SOURCE, book);
    const r = call(T3, [BOOK, 'ch01', '--control'], { render: blind });
    expect(r.code).toBe(1);
    expect(r.last).toBe('\n🔴 CONTROL FAILS — a clean T3 result would mean nothing');
  });

  it('--control exits 1 when no paragraph can be deleted (CONTROL VOID)', () => {
    const r = call(T3, [BOOK, 'ch03', '--control']);
    expect(r.code).toBe(1);
    expect(r.err.join('\n')).toMatch(/^CONTROL VOID/);
  });

  it('exits 2 on a usage error and on a chapter the manifest does not hold', () => {
    expect(call(T3, []).code).toBe(2);
    const r = call(T3, [BOOK, 'ch99']);
    expect(r.code).toBe(2);
    expect(r.err.join('\n')).toMatch(/not in the manifest/);
  });

  it('the CLI exits with what run() returns', () => {
    const r = spawnSync(process.execPath, ['tools/render-oracle-check.js'], {
      cwd: REPO,
      encoding: 'utf8',
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/^Usage: /);
  });
});

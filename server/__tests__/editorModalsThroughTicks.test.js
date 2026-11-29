/**
 * Every native dialog in the segment editor goes through ActivityTicks.modal (§7.3, §12).
 * The pin counts code lines only (comments excluded) and allows the three native calls
 * inside the helpers' own bodies. The behaviour tests run the helpers in a vm.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const file = join(dirname(fileURLToPath(import.meta.url)), '../public/js/segment-editor.js');
const src = readFileSync(file, 'utf8');
const HELPERS = ['askConfirm', 'askPrompt', 'showAlert'];
const NATIVE = /(?<![\w.])(?:window\.)?(?:confirm|prompt|alert)\(/;

/** Code lines (1-based numbers) with comments blanked. */
function codeLines(text) {
  let inBlock = false;
  return text.split('\n').map((line) => {
    let l = line;
    if (inBlock) {
      const end = l.indexOf('*/');
      if (end < 0) return '';
      inBlock = false;
      l = l.slice(end + 2);
    }
    l = l.replace(/\/\*.*?\*\//g, '');
    const start = l.indexOf('/*');
    if (start >= 0) {
      inBlock = true;
      l = l.slice(0, start);
    }
    return l.replace(/(^|\s)\/\/.*$/, '$1');
  });
}

/** Line index ranges [from, to] of each helper's body, by brace matching. */
function helperRanges(lines) {
  return HELPERS.map((name) => {
    const from = lines.findIndex((l) => l.includes('function ' + name + '('));
    if (from < 0) return [-1, -1];
    let depth = 0;
    for (let i = from; i < lines.length; i++) {
      for (const ch of lines[i]) depth += ch === '{' ? 1 : ch === '}' ? -1 : 0;
      if (i >= from && depth === 0 && lines[i].includes('}')) return [from, i];
    }
    return [from, from];
  });
}

function strayNativeSites(text) {
  const lines = codeLines(text);
  const ranges = helperRanges(lines);
  const stray = [];
  lines.forEach((l, i) => {
    if (!NATIVE.test(l)) return;
    if (ranges.some(([a, b]) => i >= a && i <= b)) return;
    stray.push(i + 1);
  });
  return stray;
}

describe('segment-editor.js native dialogs', () => {
  it('has no confirm/prompt/alert outside the three helpers', () => {
    expect(strayNativeSites(src)).toEqual([]);
  });

  it('defines the three helpers', () => {
    for (const name of HELPERS) expect(src).toContain('function ' + name + '(');
  });

  it('pin control: the three helpers each hold exactly one native call', () => {
    const lines = codeLines(src);
    const counts = helperRanges(lines).map(
      ([a, b]) => lines.slice(a, b + 1).filter((l) => NATIVE.test(l)).length
    );
    expect(counts).toEqual([1, 1, 1]);
  });

  it('pin control: the pin sees a raw call', () => {
    expect(strayNativeSites('function f() {\n  if (confirm("x")) alert("y");\n}')).toEqual([2]);
  });
});

/** The helpers' source, run in a vm against a fake window. */
function load(win) {
  const a = src.indexOf('function viaModal(');
  const z = src.indexOf('// ====', src.indexOf('function showAlert('));
  const ctx = vm.createContext({ window: win });
  vm.runInContext(src.slice(a, z) + '\nthis.api = { askConfirm, askPrompt, showAlert };', ctx);
  return ctx.api;
}

describe('segment-editor.js dialog helpers', () => {
  const calls = [];
  const natives = {
    confirm: (m) => (calls.push(['confirm', m]), true),
    prompt: (m) => (calls.push(['prompt', m]), 'typed'),
    alert: (m) => (calls.push(['alert', m]), undefined),
  };

  it('askConfirm returns what modal returns and passes its purpose', () => {
    const seen = [];
    const api = load({
      ...natives,
      ActivityTicks: { modal: (p, fn) => (seen.push([p, fn()]), 'from-modal') },
    });
    expect(api.askConfirm('propagation', 'm?')).toBe('from-modal');
    expect(seen).toEqual([['propagation', true]]);
  });

  it('askPrompt returns what modal returns and passes its purpose', () => {
    let purpose;
    const api = load({
      ...natives,
      ActivityTicks: { modal: (p) => ((purpose = p), null) },
    });
    expect(api.askPrompt('review-note', 'm?')).toBeNull();
    expect(purpose).toBe('review-note');
  });

  it('showAlert uses purpose other and returns nothing', () => {
    let purpose;
    const api = load({
      ...natives,
      ActivityTicks: { modal: (p, fn) => ((purpose = p), fn(), 'ignored') },
    });
    expect(api.showAlert('hi')).toBeUndefined();
    expect(purpose).toBe('other');
  });

  it('without ActivityTicks each helper calls the native function directly', () => {
    calls.length = 0;
    const api = load({ ...natives });
    expect(api.askConfirm('other', 'a')).toBe(true);
    expect(api.askPrompt('other', 'b')).toBe('typed');
    expect(api.showAlert('c')).toBeUndefined();
    expect(calls).toEqual([
      ['confirm', 'a'],
      ['prompt', 'b'],
      ['alert', 'c'],
    ]);
  });

  it('a cancelled native prompt stays null', () => {
    const api = load({ prompt: () => null });
    expect(api.askPrompt('other', 'x')).toBeNull();
  });
});

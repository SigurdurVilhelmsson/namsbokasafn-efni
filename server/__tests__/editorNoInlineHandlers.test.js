// server/__tests__/editorNoInlineHandlers.test.js
//
// §C305 slice 2: the segment editor's clicks go through ONE delegated dispatcher, driven by `data-action`.
// This guard keeps that true: no inline `on…=` handler is reintroduced, every `data-action` names a handler that
// exists (a typo would otherwise be a click that silently does nothing), and every string a moved site puts in a
// `data-` attribute is escaped (a quote or `&` in an id would otherwise break out of the attribute).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { EDITOR_ACTIONS } = require('../public/js/editor-actions.js');

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(resolve(here, '..', rel), 'utf8');
/** Drop `/* *​/` and `//` comments (a `//` after a colon is a URL, not a comment). */
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');

const EDITOR_JS = stripComments(read('public/js/segment-editor.js'));
const TERM_JS = stripComments(read('public/js/term-highlight.js'));
const EDITOR_HTML = read('views/segment-editor.html');
const EDITOR_FILES = {
  'segment-editor.js': EDITOR_JS,
  'term-highlight.js': TERM_JS,
  'segment-editor.html': EDITOR_HTML,
};

const actionsUsed = (text) => [...text.matchAll(/data-action="(\w+)"/g)].map((m) => m[1]);

/** The keys of `const ACTION_HANDLERS = { … };` */
function handlerKeys() {
  const start = EDITOR_JS.indexOf('const ACTION_HANDLERS = {');
  if (start === -1) return [];
  const end = EDITOR_JS.indexOf('\n  };', start);
  const body = EDITOR_JS.slice(start + 'const ACTION_HANDLERS = {'.length, end);
  return [...body.matchAll(/^\s*(\w+)\s*[:,]/gm)].map((m) => m[1]);
}

describe('the segment editor has no inline event handlers (§C305 slice 2)', () => {
  for (const [name, text] of Object.entries(EDITOR_FILES)) {
    it(`${name} carries no on…= attribute`, () => {
      expect(text).not.toMatch(/\son[a-z]+\s*=/);
    });
  }

  it('every data-action is a known action and has a handler', () => {
    const used = new Set(Object.values(EDITOR_FILES).flatMap(actionsUsed));
    const keys = new Set(handlerKeys());
    expect(used.size).toBeGreaterThan(0);
    for (const a of used) {
      expect(
        Object.prototype.hasOwnProperty.call(EDITOR_ACTIONS, a),
        `${a} in EDITOR_ACTIONS`
      ).toBe(true);
      expect(keys.has(a), `${a} in ACTION_HANDLERS`).toBe(true);
    }
  });

  it('every EDITOR_ACTIONS key is used by some data-action (no dead entries)', () => {
    const used = new Set(Object.values(EDITOR_FILES).flatMap(actionsUsed));
    for (const k of Object.keys(EDITOR_ACTIONS)) expect(used.has(k), k).toBe(true);
  });

  it('ACTION_HANDLERS has exactly the EDITOR_ACTIONS keys', () => {
    expect([...handlerKeys()].sort()).toEqual(Object.keys(EDITOR_ACTIONS).sort());
  });

  it('every ${…} inside a data- attribute of a data-action element is escaped or one of the three numeric ids', () => {
    const allowedBare = ['${latestEdit.id}', '${acceptance.id}', '${m.headwordId}'];
    let checked = 0;
    for (const text of [EDITOR_JS, TERM_JS]) {
      for (const tag of text.matchAll(/<[a-z]+\b[^<]*?\bdata-action="\w+"[^<]*?>/g)) {
        for (const attr of tag[0].matchAll(/\bdata-[\w-]+="([^"]*)"/g)) {
          for (const interp of attr[1].matchAll(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g)) {
            checked++;
            const ok = interp[0].startsWith('${escapeHtml(') || allowedBare.includes(interp[0]);
            expect(ok, `${interp[0]} in ${tag[0].slice(0, 80)}`).toBe(true);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('every data-action site carries a data- attribute for each field its action reads, except the two the dispatcher supplies', () => {
    // the dispatcher supplies rowSegmentId (from the row) and element (the clicked element) itself
    const supplied = new Set(['rowSegmentId', 'element']);
    const kebab = (f) => 'data-' + f.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
    let sites = 0;
    for (const [file, text] of Object.entries(EDITOR_FILES)) {
      for (const tag of text.matchAll(/<[a-z]+\b[^<]*?\bdata-action="(\w+)"[^<]*?>/g)) {
        sites++;
        for (const [field] of EDITOR_ACTIONS[tag[1]]) {
          if (supplied.has(field)) continue;
          const attr = kebab(field);
          expect(
            new RegExp(`\\b${attr}=`).test(tag[0]),
            `${file}: ${tag[1]} needs ${attr} in ${tag[0].slice(0, 90)}`
          ).toBe(true);
        }
      }
    }
    expect(sites).toBeGreaterThan(0);
  });

  it('segment-editor.html loads editor-actions.js before segment-editor.js', () => {
    const a = EDITOR_HTML.indexOf('<script src="/js/editor-actions.js"></script>');
    const b = EDITOR_HTML.indexOf('<script src="/js/segment-editor.js"></script>');
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
  });

  it('the dispatcher is registered once, in the bubble phase, so the suggestion-pause capture swallow runs first', () => {
    const raw = read('public/js/segment-editor.js');
    expect(raw.match(/document\.addEventListener\('click', onEditorActionClick\)/g)).toHaveLength(
      1
    );
    // over comment-stripped source, the name occurs exactly twice: its definition and its one registration, so a
    // second registration (an arrow wrapper, a capture-phase one) fails here too
    expect(EDITOR_JS.match(/onEditorActionClick/g)).toHaveLength(2);
    expect(EDITOR_JS).toMatch(/function onEditorActionClick\(/);
    // nothing else registers it (another listener call, or a third argument)
    expect(raw).not.toMatch(/addEventListener\(\s*'click',\s*onEditorActionClick\s*,/);
    expect(raw.match(/addEventListener\([^)]*onEditorActionClick/g)).toHaveLength(1);
  });

  it('a data-action control starts the suggestion pause, as an onclick control did', () => {
    const m = read('public/js/segment-editor.js').match(/const PAUSING_CONTROLS = '([^']*)';/);
    expect(m).not.toBeNull();
    expect(m[1]).toContain('[data-action]');
    expect(m[1]).not.toContain('[onclick]');
  });
});

describe("the book glossary page's inline-handler-free state stays true (2026-12-08 measurement)", () => {
  it('book-glossary.html has no inline <script> and no on…= attribute', () => {
    const html = read('views/book-glossary.html');
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(html).not.toMatch(/\son[a-z]+\s*=/);
  });
  for (const f of ['book-glossary.js', 'book-glossary-view.js', 'bin-credit.js']) {
    it(`${f} writes no on…= attribute into a template`, () => {
      expect(stripComments(read(`public/js/${f}`))).not.toMatch(/\son[a-z]+\s*=\s*["'\\]/);
    });
  }
});

/**
 * The editor's term-lookup box renders what the lookup route returns (register §C237): each headword's
 * book answer, its source badge, its alternatives, and for a tie the book's tied answers with no pick.
 *
 * This runs the page's own `termLookupItemsHtml` (taken from public/js/segment-editor.js as written)
 * with the page's real `escapeHtml` and `SUBJECT_NAMES`, as the admin-page tests run admin.html's own
 * functions, and reads the HTML it returns. No new Icelandic: the badge names and "einnig" are the
 * renderer's existing words.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import vm from 'vm';

const here = path.dirname(fileURLToPath(import.meta.url));
const editorJs = readFileSync(path.join(here, '..', 'public', 'js', 'segment-editor.js'), 'utf8');
const htmlUtils = readFileSync(path.join(here, '..', 'public', 'js', 'htmlUtils.js'), 'utf8');

/** The source from `head` to the brace that closes the first `{` after it. */
function sourceFrom(source, head) {
  const start = source.indexOf(head);
  if (start === -1) throw new Error(`${head} not found`);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`${head} is not closed`);
}

const context = vm.createContext({});
vm.runInContext(
  [
    sourceFrom(htmlUtils, 'function escapeHtml('),
    `${sourceFrom(editorJs, 'const SUBJECT_NAMES = {')};`,
    sourceFrom(editorJs, 'function termLookupItemsHtml('),
    'this.render = termLookupItemsHtml;',
  ].join('\n'),
  context
);
const render = (terms) => context.render(terms);
const rows = (html) => html.split('class="term-lookup-item"').length - 1;

const winner = (over = {}) => ({
  english: 'base',
  icelandic: 'basi',
  alternatives: [],
  domain: 'chemistry',
  bookEntry: false,
  tied: [],
  ...over,
});

describe("§C237: the editor's lookup box", () => {
  it('a winner: one row, the book’s answer, inserted on click', () => {
    const html = render([winner()]);
    expect(rows(html)).toBe(1);
    expect(html).toContain('<span class="term-lookup-en">base</span>');
    expect(html).toContain('<span class="term-lookup-is">basi</span>');
    expect(html).toContain("insertTermFromLookup('basi')");
  });

  it('a winner carries its source badge, named as the panel names it', () => {
    expect(render([winner({ domain: 'physics' })])).toContain(
      '<span class="term-subject-badge">Eðlisfræði</span>'
    );
  });

  it('alternatives are listed after the answer, and are not inserted', () => {
    const html = render([winner({ alternatives: ['lútur'] })]);
    expect(html).toContain('(einnig: lútur)');
    expect(html).not.toContain("insertTermFromLookup('lútur')");
    expect(render([winner()])).not.toContain('einnig'); // control: no alternatives, no list
  });

  it('a tie: one row per tied answer, each inserting itself, none marked as the answer', () => {
    const html = render([
      winner({
        icelandic: null,
        domain: null,
        tied: [
          { icelandic: 'zeólón', domain: 'chemistry' },
          { icelandic: 'zeólín', domain: 'chemistry' },
        ],
      }),
    ]);
    expect(rows(html)).toBe(2);
    expect(html).toContain("insertTermFromLookup('zeólón')");
    expect(html).toContain("insertTermFromLookup('zeólín')");
    expect(html).not.toContain('&#10003;');
    expect(render([winner()])).toContain('&#10003;'); // control: a winner is marked
  });

  it('what the database holds is escaped', () => {
    const html = render([winner({ english: '<b>x</b>', icelandic: 'y"z' })]);
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});

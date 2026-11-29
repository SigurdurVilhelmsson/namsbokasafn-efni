/**
 * Register §C266: the admin page's two "fetch source again" buttons (the books grid's "Sækja" and the
 * progress banner's "Reyna aftur") built `onclick="retryFetchSource('…')"` from `escapeHtml(slug)`.
 * Inside an inline handler the browser decodes `&#x27;` back to `'` before the script runs, so HTML
 * escaping does not protect a JS string there. Slugs are validated at registration, so this was never
 * live; the fix gives the slug the shape #848 gave the lookup rows: a `data-retry-fetch` attribute,
 * read by one delegated listener.
 *
 * This runs the page's own functions (taken from views/admin.html as written) in a vm, as
 * adminChapterAssignmentsPanel.test.js does, with a slug carrying both quote characters, which a real
 * slug cannot, to show the shape is safe whatever the value.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import vm from 'vm';

const here = path.dirname(fileURLToPath(import.meta.url));
const adminHtml = readFileSync(path.join(here, '..', 'views', 'admin.html'), 'utf8');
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

/** Run the named page functions in a fresh context with `globals`; returns the context. */
function run(heads, globals) {
  const context = vm.createContext({ ...globals });
  vm.runInContext(
    [
      sourceFrom(htmlUtils, 'function escapeHtml('),
      ...heads.map((h) => sourceFrom(adminHtml, h)),
    ].join('\n'),
    context
  );
  return context;
}

const SLUG = `a'b"c`;
/** Every data-retry-fetch value in the HTML, decoded as the browser decodes an attribute. */
const retrySlugs = (html) =>
  [...html.matchAll(/data-retry-fetch="([^"]*)"/g)].map((m) =>
    m[1]
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
  );

describe('§C266: the admin page carries a book slug in data-retry-fetch, never in an inline handler', () => {
  it('the books grid: an unfetched registered book offers "Sækja" with its slug in data-retry-fetch', () => {
    const grid = { innerHTML: '' };
    const ctx = run(['function booksRender('], {
      document: { getElementById: () => grid },
      booksCurrentFilter: 'all',
      catalogueData: [
        {
          slug: 'cat',
          registeredSlug: SLUG,
          registered: true,
          sourceFetchedAt: null,
          repoUrl: 'https://x',
          title: 'T',
        },
      ],
    });
    ctx.booksRender();
    expect(grid.innerHTML).toContain('⬇ Sækja'); // control: the button is there
    expect(retrySlugs(grid.innerHTML)).toEqual([SLUG]);
    expect(grid.innerHTML).not.toContain('retryFetchSource(');
  });

  it('the progress banner: a failed fetch offers "Reyna aftur" with its slug in data-retry-fetch', async () => {
    const el = {
      innerHTML: '',
      className: '',
      querySelector: () => ({ innerHTML: '', textContent: '' }),
      remove() {},
    };
    let tick = null;
    const ctx = run(['function showFetchProgress('], {
      document: { getElementById: () => null, createElement: () => el, body: { appendChild() {} } },
      setInterval: (fn) => ((tick = fn), 1),
      clearInterval() {},
      fetchJson: async () => ({ job: { status: 'failed', error: 'boom' } }),
      fetchProgressTimer: null,
    });
    ctx.showFetchProgress('job-1', SLUG);
    await tick();
    expect(el.innerHTML).toContain('Reyna aftur'); // control: the failed branch ran
    expect(retrySlugs(el.innerHTML)).toEqual([SLUG]);
    expect(el.innerHTML).not.toContain('retryFetchSource(');
  });

  it('one delegated click fetches the clicked button’s slug, and nothing for a click elsewhere', () => {
    const fetched = [];
    const ctx = run(['function booksRetryFetchClick('], {
      retryFetchSource: (s) => fetched.push(s),
    });
    const button = { dataset: { retryFetch: SLUG } };
    ctx.booksRetryFetchClick({
      target: { closest: (sel) => (sel === '[data-retry-fetch]' ? button : null) },
    });
    ctx.booksRetryFetchClick({ target: { closest: () => null } });
    expect(fetched).toEqual([SLUG]);
  });

  it('the page wires the listener, and no inline retryFetchSource handler is left', () => {
    expect(adminHtml).toContain("document.addEventListener('click', booksRetryFetchClick)");
    expect(adminHtml).not.toMatch(/onclick="retryFetchSource\(/);
  });
});

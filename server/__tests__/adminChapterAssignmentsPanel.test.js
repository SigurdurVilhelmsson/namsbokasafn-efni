/**
 * The users dialog on /admin lists a user's chapter assignments (register §C263). A head editor of the
 * book may write every chapter of it whatever rows they hold (the chapter checks pass them from the
 * token first), and since B-8 a study-book head editor holds rows for the chapters they own. So the
 * dialog must not let their chapter tags read as "limited to these": it says, beside that book's tags,
 * that they have access to all chapters, in the page's existing words.
 *
 * This runs the page's own `usersLoadChapterAssignments` (taken from views/admin.html as written) with
 * a stubbed `fetchJson`, as adminAssignRefusalToast.test.js does, and reads the HTML it writes.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import vm from 'vm';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const adminHtml = readFileSync(path.join(here, '..', 'views', 'admin.html'), 'utf8');
const htmlUtils = readFileSync(path.join(here, '..', 'public', 'js', 'htmlUtils.js'), 'utf8');
const chapterLabel = require('../public/js/chapter-label.js');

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

const LOAD = sourceFrom(adminHtml, 'async function usersLoadChapterAssignments(');
const ESCAPE = sourceFrom(htmlUtils, 'function escapeHtml(');
// Every helper the loader calls that the page defines with a `function` declaration of its own.
const HELPERS = ['function usersHasAllChapters(']
  .filter((h) => adminHtml.includes(h))
  .map((h) => sourceFrom(adminHtml, h))
  .join('\n');

const ALL = 'aðgangur að öllum köflum';
const CHEM = 'efnafraedi-2e';

/** Render the dialog's assignment list for one user and their rows; returns the HTML per book line. */
async function panelFor(user, assignments) {
  const container = { innerHTML: '' };
  const context = vm.createContext({
    currentEditUser: user,
    chapterLabel,
    document: { getElementById: (id) => (id === 'chapter-assignments' ? container : null) },
    fetchJson: async () => ({ assignments }),
  });
  vm.runInContext(
    `${ESCAPE}\n${HELPERS}\n${LOAD}\nthis.load = usersLoadChapterAssignments;`,
    context
  );
  await context.load();
  return container.innerHTML;
}

const rows = (book, ...chapters) => chapters.map((chapter) => ({ book_slug: book, chapter }));

describe('users dialog: a head editor’s chapter tags do not read as their limit (§C263)', () => {
  it('a head editor of the book with rows: the tags, and access to all chapters', async () => {
    const html = await panelFor(
      { id: 7, role: 'head-editor', bookAccess: [{ book: CHEM, role: 'head-editor' }] },
      rows(CHEM, 3, 5)
    );
    expect(html).toContain('chapter-tag');
    expect(html).toContain(ALL);
  });

  it('control: an editor with the same rows is shown only the tags', async () => {
    const html = await panelFor(
      { id: 8, role: 'editor', bookAccess: [{ book: CHEM, role: 'editor' }] },
      rows(CHEM, 3, 5)
    );
    expect(html).toContain('chapter-tag');
    expect(html).not.toContain(ALL);
  });

  it('a head editor of another book is shown only the tags for this one', async () => {
    const html = await panelFor(
      { id: 9, role: 'head-editor', bookAccess: [{ book: 'liffraedi-2e', role: 'head-editor' }] },
      rows(CHEM, 3)
    );
    expect(html).not.toContain(ALL);
  });

  it('control: no rows still shows the page’s existing empty line', async () => {
    const html = await panelFor({ id: 10, role: 'editor', bookAccess: [] }, []);
    expect(html).toContain('Engir kaflar úthlutaðir');
  });
});

// Register §C265: a study book is always enforced (G1.13 spec §6.2), so there a user with no rows may write no
// chapter. The dialog's two lines said otherwise. Wording approved by [USER] 2026-11-29 (option A).
const APPROVED_HINT =
  'Í bók þar sem kaflaúthlutun er þvinguð (alltaf í rannsóknarbókinni) fá yfirlesarar aðeins aðgang að ' +
  'köflum sem þeim hafa verið úthlutaðir. Í öðrum bókum hefur notandi án úthlutunar aðgang að öllum köflum. ' +
  'Stjórnendur og aðalritstjórar bókar hafa aðgang að öllum köflum hennar.';
const OLD_HINT = 'Ef engir kaflar eru úthlutaðir hefur notandi aðgang að öllum köflum.';
/** The page writes non-ASCII as \u escapes inside its scripts; compare in that form. */
const asJs = (s) =>
  s.replace(/[^\x20-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

describe('users dialog: the no-rows lines tell the truth in an enforced book (§C265)', () => {
  it('the hint states the approved rule, and the old claim is gone', () => {
    expect(adminHtml).toContain(asJs(APPROVED_HINT));
    expect(adminHtml).not.toContain(asJs(OLD_HINT));
  });

  it('no rows: the empty line claims no access to all chapters', async () => {
    const html = await panelFor(
      { id: 11, role: 'editor', bookAccess: [{ book: CHEM, role: 'editor' }] },
      []
    );
    expect(html).toContain('Engir kaflar úthlutaðir.');
    expect(html).not.toContain(ALL);
  });

  it('control: the helper writes the page’s escapes', () =>
    expect(asJs('aðgangur')).toBe('a\\u00f0gangur'));
});

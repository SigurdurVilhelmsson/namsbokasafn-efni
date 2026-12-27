/**
 * The editor guide as a page of Ritstjóri ([USER] 2026-12-27, §C307 IR-23): lib/editorGuide.js turns
 * docs/editor-guide/README.is.md into the page's text and its table of contents, and routes/views.js serves it.
 *
 * The file is read on GitHub too, so its headings get the ids GitHub gives them: the guide's own links ("sjá …") are
 * written for those. The browser's half is server/e2e/guide-page.spec.js.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

// Env BEFORE any server require: the DB path and JWT config are read at module load.
const work = mkdtempSync(path.join(tmpdir(), 'guide-page-'));
process.env.SESSIONS_DB_PATH = path.join(work, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'prufa-leyndarmal';

const { renderGuide, guidePage, GUIDE_DIR } = require('../lib/editorGuide');

const ids = (html) => [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
/** The fragments the page's links name, decoded as a browser decodes them. */
const fragments = (html) =>
  [...html.matchAll(/href="#([^"]*)"/g)].map((m) => decodeURIComponent(m[1]));
/** The fragments that do not name exactly one element of the page. */
const lost = (html) =>
  fragments(html).filter((f) => ids(html).filter((id) => id === f).length !== 1);

describe('renderGuide', () => {
  it('moves every heading one level down: the menu holds the page’s one h1 (§C307 A8)', () => {
    const { html } = renderGuide('# Titill\n\n## Kafli\n\n### Grein\n');
    expect([...html.matchAll(/<(h\d)/g)].map((m) => m[1])).toEqual(['h2', 'h3', 'h4']);
  });

  it('gives a heading the id GitHub gives it', () => {
    const { html } = renderGuide(
      '## 1. Til að byrja\n\n### „Ég get ekki vistað“\n\n### Línur (Efnafræði 2e)\n\n### Orðasafn í _ritlinum_\n'
    );
    expect(ids(html)).toEqual([
      '1-til-að-byrja',
      'ég-get-ekki-vistað',
      'línur-efnafræði-2e',
      'orðasafn-í-ritlinum',
    ]);
  });

  it('numbers a heading that comes again, as GitHub does', () => {
    expect(ids(renderGuide('## Orðasafn\n\n## Orðasafn\n\n## Orðasafn\n').html)).toEqual([
      'orðasafn',
      'orðasafn-1',
      'orðasafn-2',
    ]);
  });

  it('lists the chapters and their sections in the table of contents, not the title', () => {
    const { contents } = renderGuide(
      '# Titill\n\n## A & B\n\n### Grein\n\n#### Undirgrein\n\n## C\n'
    );
    expect(contents).toEqual([
      { id: 'a--b', text: 'A &amp; B', sections: [{ id: 'grein', text: 'Grein' }] },
      { id: 'c', text: 'C', sections: [] },
    ]);
  });

  it('opens a link to another document of the repository on GitHub, in a new tab', () => {
    expect(renderGuide('[Yfirlestur 1](../editorial/pass1-linguistic.md)').html).toContain(
      '<a href="https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/blob/main/docs/editorial/pass1-linguistic.md" target="_blank" rel="noopener">Yfirlestur 1</a>'
    );
  });

  it('keeps a link within the guide in the page', () => {
    expect(renderGuide('[Sniðmerki](#sniðmerki)').html).toMatch(/<a href="#[^"]+">Sniðmerki<\/a>/);
  });

  it('serves a picture from the page’s own folder, with its size, so the text does not move as it loads', () => {
    expect(renderGuide('![Heim](screenshots/02-home.png)').html).toContain(
      '<img src="/guide/screenshots/02-home.png" alt="Heim" width="1280" height="800" loading="lazy">'
    );
  });

  it('refuses a picture the guide does not have', () => {
    expect(() => renderGuide('![x](screenshots/engin.png)')).toThrow(/engin\.png/);
  });

  it('goes on counting after a picture that splits a numbered list', () => {
    expect(renderGuide('1. a\n2. b\n\n![Heim](screenshots/02-home.png)\n\n3. c\n').html).toContain(
      '<ol start="3">'
    );
  });

  it('lets a wide table scroll by itself', () => {
    expect(renderGuide('| a | b |\n| - | - |\n| 1 | 2 |\n').html).toMatch(
      /<div class="guide-table"><table>[\s\S]*<\/table>\s*<\/div>/
    );
  });
});

describe('the guide itself', () => {
  const markdown = readFileSync(path.join(here, '../../docs/editor-guide/README.is.md'), 'utf-8');
  const page = guidePage();

  it('every link within the page leads to one heading', () => {
    expect(fragments(page).length).toBeGreaterThan(30); // control: the table of contents is there
    expect(lost(page)).toEqual([]);
    expect(lost(`${page}<a href="#enginn-kafli">x</a>`)).toEqual(['enginn-kafli']); // control: a lost one is seen
  });

  it('the table of contents has every chapter and section, in order', () => {
    const written = [...markdown.matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1]);
    const { contents } = renderGuide(markdown);
    expect(contents.flatMap((c) => [c.text, ...c.sections.map((s) => s.text)])).toEqual(written);
  });

  it('shows every picture the guide has', () => {
    const written = [...markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
    const shown = [...page.matchAll(/<img src="\/guide\/([^"]+)"/g)].map((m) => m[1]);
    expect(shown).toEqual(written);
    expect(shown.length).toBeGreaterThan(0);
    for (const file of shown) expect(existsSync(path.join(GUIDE_DIR, file)), file).toBe(true);
  });

  it('is Markdown alone: no HTML is typed into it', () => {
    const { Marked } = require('marked');
    const found = [];
    const md = new Marked({
      walkTokens: (t) => {
        if (t.type === 'html') found.push(t.raw);
      },
    });
    md.parse(markdown);
    expect(found).toEqual([]);
    md.parse('a <b>b</b>');
    expect(found).toEqual(['<b>', '</b>']); // control
  });

  it('leaves no Markdown on the page', () => {
    const text = page
      .replace(/<(script|style|code|pre)\b[\s\S]*?<\/\1>/g, '')
      .replace(/<[^>]+>/g, '');
    expect(text).not.toMatch(/\*\*|\]\(|^#{1,6} |^\s*\|/m);
  });
});

describe('GET /guide', () => {
  let server;
  let base;
  let cookie;

  beforeAll(async () => {
    require('../services/migrationRunner').runAllMigrations();
    const express = require('express');
    const cookieParser = require('cookie-parser');
    const { createToken } = require('../services/auth');
    const token = createToken({
      id: 'enginn-reikningur',
      username: 'gestur@skoli.example',
      name: 'Gestur',
      role: 'viewer',
      books: [],
    });
    cookie = `auth_token=${token}`;
    const app = express();
    app.use(cookieParser());
    app.use('/', require('../routes/views'));
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(work, { recursive: true, force: true });
  });

  const get = (url, headers = {}) => fetch(base + url, { headers, redirect: 'manual' });

  it('shows the guide to everyone who is signed in, a visitor too', async () => {
    const res = await get('/guide', { cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/html/);
    expect(await res.text()).toBe(guidePage());
  });

  it('sends someone signed out to sign in, and back', async () => {
    const res = await get('/guide');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/login?redirect=%2Fguide');
  });

  it('serves a picture', async () => {
    const res = await get('/guide/screenshots/02-home.png', { cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.equals(readFileSync(path.join(GUIDE_DIR, 'screenshots/02-home.png')))).toBe(true);
  });

  it('serves the pictures alone, not the folder above them', async () => {
    for (const url of ['/guide/README.md', '/guide/screenshots/..%2FREADME.md', '/guide/engin']) {
      expect((await get(url, { cookie })).status, url).not.toBe(200);
    }
  });
});

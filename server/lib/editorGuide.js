/**
 * The editor guide as a page of Ritstjóri (§C307 IR-23): docs/editor-guide/README.is.md, the one file that holds the
 * guide, turned into HTML with a table of contents and put into views/guide.html.
 *
 * The file is read on GitHub too. So a heading gets the id GitHub gives it (the guide's own links are written for
 * those), and a link to another document of the repository opens there. A change to the guide reaches this page with a
 * deploy.
 *
 * Its text is trusted as the views are: it is committed beside them, and nothing a user writes reaches it.
 */
const fs = require('fs');
const path = require('path');
const { Marked, Renderer } = require('marked');
const { escapeHtml } = require('../services/htmlUtils');

const GUIDE_DIR = path.join(__dirname, '..', '..', 'docs', 'editor-guide');
const GUIDE_FILE = 'README.is.md';
const TEMPLATE = path.join(__dirname, '..', 'views', 'guide.html');
const ON_GITHUB = 'https://github.com/SigurdurVilhelmsson/namsbokasafn-efni/blob/main/';

/** The words of a heading, without its marks. */
const wordsOf = (tokens) => tokens.map((t) => (t.tokens ? wordsOf(t.tokens) : t.text)).join('');

/**
 * GitHub's id for a heading: lower case, letters, digits, "-" and "_" kept, each space a "-". A second heading with the
 * same words gets "-1", the third "-2".
 * @returns {(words: string) => string} counts the words it has seen, so one per page
 */
function headingIds() {
  const seen = new Map();
  return (words) => {
    const id = words
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
      .replace(/ /g, '-');
    const before = seen.get(id) ?? 0;
    seen.set(id, before + 1);
    return before ? `${id}-${before}` : id;
  };
}

/** A PNG's width and height, from its first 24 bytes. Throws when the file is missing or is no PNG. */
function pngSize(file) {
  const head = Buffer.alloc(24);
  const fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, head, 0, 24, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (head.toString('latin1', 1, 4) !== 'PNG') throw new Error(`not a PNG: ${file}`);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

/**
 * @param {string} markdown the guide's text
 * @returns {{html: string, contents: {id: string, text: string, sections: {id: string, text: string}[]}[]}} the text as
 *   HTML, and its chapters (##) with their sections (###); each `text` is escaped
 */
function renderGuide(markdown) {
  const contents = [];
  const idFor = headingIds();
  const renderer = {
    // One level down: the menu holds the page's one h1 (§C307 A8).
    heading({ tokens, depth }) {
      const words = wordsOf(tokens);
      const id = idFor(words);
      const entry = { id, text: escapeHtml(words) };
      if (depth === 2) contents.push({ ...entry, sections: [] });
      if (depth === 3) contents.at(-1)?.sections.push(entry);
      const level = Math.min(depth + 1, 6);
      return `<h${level} id="${id}">${this.parser.parseInline(tokens)}</h${level}>\n`;
    },
    link({ href, tokens }) {
      const words = this.parser.parseInline(tokens);
      if (href.startsWith('#')) return `<a href="${escapeHtml(href)}">${words}</a>`;
      const url = new URL(href, `${ON_GITHUB}docs/editor-guide/`).href;
      return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${words}</a>`;
    },
    image({ href, text }) {
      const { width, height } = pngSize(path.join(GUIDE_DIR, href));
      return `<img src="/guide/${escapeHtml(href)}" alt="${escapeHtml(text)}" width="${width}" height="${height}" loading="lazy">`;
    },
    table(token) {
      return `<div class="guide-table">${Renderer.prototype.table.call(this, token)}</div>\n`;
    },
  };
  return { html: new Marked({ renderer }).parse(markdown), contents };
}

const contentsLink = ({ id, text }) => `<a href="#${id}">${text}</a>`;
const contentsList = (contents) =>
  contents
    .map((chapter) => {
      const sections = chapter.sections.map((s) => `<li>${contentsLink(s)}</li>`).join('');
      return `<li>${contentsLink(chapter)}${sections && `<ul>${sections}</ul>`}</li>`;
    })
    .join('\n');

/** The whole page, read anew each time: it is opened seldom, and takes a few milliseconds. */
function guidePage() {
  const { html, contents } = renderGuide(
    fs.readFileSync(path.join(GUIDE_DIR, GUIDE_FILE), 'utf-8')
  );
  return fs
    .readFileSync(TEMPLATE, 'utf-8')
    .replace('<!-- guide:contents -->', () => contentsList(contents))
    .replace('<!-- guide:text -->', () => html);
}

module.exports = { renderGuide, guidePage, GUIDE_DIR };

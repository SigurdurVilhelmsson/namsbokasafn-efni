import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const html = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'views', 'books.html'),
  'utf8'
);

describe('books.html reads one chapter-status rule', () => {
  it('has no hand-written "Klárt" badge text', () => {
    expect(html).not.toContain("'Kl\\u00e1rt'");
  });
  it('has no hand-written "Ekki hafið" badge text', () => {
    expect(html).not.toContain("'Ekki hafi\\u00f0'");
  });
  it('derives the card from chapterStatus.chapterProgress', () => {
    expect(html).toContain('chapterStatus.chapterProgress(');
  });
  it('paints the chapter header through the one helper', () => {
    expect(html.split("paintChapterBadgeFor('chapter-detail-badge'").length - 1).toBe(1);
  });
  it('paints the Kafli tab through the one helper', () => {
    expect(html.split("paintChapterBadgeFor('cv-chapter-status'").length - 1).toBe(1);
  });
  it('loads chapter-status.js before the inline script', () => {
    const src = html.indexOf('<script src="/js/chapter-status.js"></script>');
    expect(src).toBeGreaterThan(-1);
    expect(src).toBeLessThan(html.indexOf('<script>', src));
  });
});

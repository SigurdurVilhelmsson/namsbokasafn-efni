/**
 * §C291 D2: page labels follow the layer a book is served from; URLs do not move.
 *
 * buildModuleSections gives every rendered page its title (the chapter's contents label, the
 * text of links to the page, and the end-of-chapter section titles) and its URL slug. The page's
 * own heading comes from the injected CNXML, so once chemistry's preview injects the Fable layer
 * (§C291), a label read from pure MT would disagree with the heading above it on every page whose
 * title Fable changed. So labels read: reviewed text, then the served layer, then pure MT.
 *
 * The SLUG keeps reading reviewed text, then pure MT (D2 in the design). Fable changed 19 of
 * chemistry's 128 non-introduction titles, three of them against [USER]'s 2026-09-27 title rulings,
 * and a slug is a published URL: changing it needs a redirect, and changing it to wording that a
 * later ruling reverses needs a second one.
 *
 * Measured on the real corpus. The probe page and chapter are found at test time (titled
 * differently by the two layers, with no reviewed title), never pinned, so an editor's approved
 * title moves the probe instead of failing the test; each search asserts it found one, so the test
 * cannot pass vacuously once Fable and pure MT agree everywhere.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildModuleSections, slugify } from '../lib/module-sections.js';
import segMarkers from '../lib/seg-markers.cjs';
import { stripMarkupToText } from '../lib/alt-segments.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const CHEM = path.join(REPO_ROOT, 'books', 'efnafraedi-2e');

function titleIn(layerDir, chDir, mod) {
  const f = path.join(CHEM, layerDir, chDir, `${mod}-segments.is.md`);
  if (!fs.existsSync(f)) return undefined;
  return segMarkers.parseSegmentsMap(fs.readFileSync(f, 'utf8')).get(`${mod}:title:auto-1`)?.trim();
}

function chapterTitleIn(layerDir, chDir) {
  const f = path.join(CHEM, layerDir, chDir, 'chapter-metadata-segments.is.md');
  if (!fs.existsSync(f)) return undefined;
  return segMarkers
    .parseSegmentsMap(fs.readFileSync(f, 'utf8'))
    .get(`chapter:title:${chDir}`)
    ?.trim();
}

const CHAPTER_DIRS = fs.readdirSync(path.join(CHEM, '02-structure')).sort();
const chapterOf = (chDir) => (chDir === 'appendices' ? 'appendices' : Number(chDir.slice(2)));
const modulesIn = (chDir) =>
  fs
    .readdirSync(path.join(CHEM, '02-structure', chDir))
    .filter((f) => f.endsWith('-structure.json'))
    .map((f) => f.replace('-structure.json', ''));

// Probes are chosen at test time, not pinned, so an approved edit (which lands in
// 03-faithful-translation and rightly outranks both layers) moves the probe instead of failing it.
// A page whose title differs between the layers and has no reviewed title:
function findRetitledPage() {
  for (const chDir of CHAPTER_DIRS) {
    for (const mod of modulesIn(chDir)) {
      const mt = titleIn('02-mt-output', chDir, mod);
      const fable = titleIn('02-mt-fable', chDir, mod);
      if (
        mt &&
        fable &&
        stripMarkupToText(mt) !== stripMarkupToText(fable) &&
        titleIn('03-faithful-translation', chDir, mod) === undefined
      ) {
        return { chDir, mod, mt, fable };
      }
    }
  }
  return null;
}

// A chapter whose title differs between the layers and has no reviewed title:
function findRetitledChapter() {
  for (const chDir of CHAPTER_DIRS) {
    const mt = chapterTitleIn('02-mt-output', chDir);
    const fable = chapterTitleIn('02-mt-fable', chDir);
    if (
      mt &&
      fable &&
      mt !== fable &&
      chapterTitleIn('03-faithful-translation', chDir) === undefined
    ) {
      return { chDir, mt, fable };
    }
  }
  return null;
}

describe('§C291 D2: chemistry page labels follow the Fable layer, slugs stay put', () => {
  const page = findRetitledPage();

  it('precondition: some page is titled differently by the two layers and has no reviewed title', () => {
    expect(page, 'no retitled, unreviewed page left in chemistry').toBeTruthy();
  });

  it("the page's label is the Fable title", () => {
    expect(page, 'no retitled, unreviewed page left in chemistry').toBeTruthy();
    const sections = buildModuleSections('efnafraedi-2e', chapterOf(page.chDir));
    expect(sections[page.mod].titleIs).toBe(stripMarkupToText(page.fable));
  });

  it("the page's slug is still made from the pure-MT title", () => {
    expect(page, 'no retitled, unreviewed page left in chemistry').toBeTruthy();
    const sections = buildModuleSections('efnafraedi-2e', chapterOf(page.chDir));
    expect(sections[page.mod].slug).toBe(slugify(stripMarkupToText(page.mt)));
  });

  it('control: a page both layers title the same keeps that title and slug', () => {
    let found = null;
    for (const chDir of CHAPTER_DIRS) {
      const sections = buildModuleSections('efnafraedi-2e', chapterOf(chDir));
      const hit = Object.entries(sections).find(([mod, s]) => {
        if (mod.startsWith('_') || s.slug === 'introduction') return false;
        const a = titleIn('02-mt-output', chDir, mod);
        return (
          a &&
          a === titleIn('02-mt-fable', chDir, mod) &&
          titleIn('03-faithful-translation', chDir, mod) === undefined
        );
      });
      if (hit) {
        found = { chDir, mod: hit[0], s: hit[1] };
        break;
      }
    }
    expect(found, 'no unchanged, unreviewed page in chemistry').toBeTruthy();
    const title = stripMarkupToText(titleIn('02-mt-output', found.chDir, found.mod));
    expect(found.s.titleIs).toBe(title);
    expect(found.s.slug).toBe(slugify(title));
  });

  it("a chapter's title follows the Fable layer too", () => {
    const ch = findRetitledChapter();
    expect(ch, 'no retitled, unreviewed chapter title left in chemistry').toBeTruthy();
    expect(buildModuleSections('efnafraedi-2e', chapterOf(ch.chDir))._chapterTitle).toBe(ch.fable);
  });
});

describe('§C291 D2: no chemistry URL moves', () => {
  it('every page slug equals the slug its reviewed-or-pure-MT title gives', () => {
    const moved = [];
    for (const chDir of CHAPTER_DIRS) {
      const sections = buildModuleSections('efnafraedi-2e', chapterOf(chDir));
      for (const [mod, s] of Object.entries(sections)) {
        if (mod.startsWith('_') || s.slug === 'introduction') continue;
        const base =
          titleIn('03-faithful-translation', chDir, mod) ?? titleIn('02-mt-output', chDir, mod);
        if (base === undefined) continue; // English fallback: not this test's concern
        const expected = slugify(stripMarkupToText(base));
        if (s.slug !== expected) moved.push(`${chDir} ${mod}: ${expected} -> ${s.slug}`);
      }
    }
    expect(moved).toEqual([]);
  });
});

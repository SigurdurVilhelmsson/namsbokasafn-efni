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
 * Measured on the real corpus, with preconditions read from the layer files at test time, never
 * hard-coded, so a corpus change fails loudly instead of passing vacuously.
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

describe('§C291 D2: chemistry page labels follow the Fable layer, slugs stay put', () => {
  // ch16 m68819: MT "Frjáls orka", Fable "Fríorka".
  const CH = 16;
  const MOD = 'm68819';
  const mt = titleIn('02-mt-output', 'ch16', MOD);
  const fable = titleIn('02-mt-fable', 'ch16', MOD);

  it('precondition: the two layers title this page differently, and no reviewed text outranks them', () => {
    expect(mt).toBeTruthy();
    expect(fable).toBeTruthy();
    expect(fable).not.toBe(mt);
    expect(titleIn('03-faithful-translation', 'ch16', MOD)).toBeUndefined();
  });

  it("the page's label is the Fable title", () => {
    expect(buildModuleSections('efnafraedi-2e', CH)[MOD].titleIs).toBe(stripMarkupToText(fable));
  });

  it("the page's slug is still made from the pure-MT title", () => {
    expect(buildModuleSections('efnafraedi-2e', CH)[MOD].slug).toBe(slugify(stripMarkupToText(mt)));
  });

  it('control: a page both layers title the same keeps that title and slug', () => {
    const sections = buildModuleSections('efnafraedi-2e', CH);
    const same = Object.entries(sections).find(([mod, s]) => {
      if (mod.startsWith('_') || s.slug === 'introduction') return false;
      const a = titleIn('02-mt-output', 'ch16', mod);
      return a && a === titleIn('02-mt-fable', 'ch16', mod);
    });
    expect(same, 'no ch16 page with an unchanged title').toBeTruthy();
    const [mod, s] = same;
    const title = stripMarkupToText(titleIn('02-mt-output', 'ch16', mod));
    expect(s.titleIs).toBe(title);
    expect(s.slug).toBe(slugify(title));
  });

  it("the chapter's title follows the Fable layer too (ch11)", () => {
    const mtCh = chapterTitleIn('02-mt-output', 'ch11');
    const fableCh = chapterTitleIn('02-mt-fable', 'ch11');
    expect(fableCh).toBeTruthy();
    expect(fableCh).not.toBe(mtCh);
    expect(buildModuleSections('efnafraedi-2e', 11)._chapterTitle).toBe(fableCh);
  });
});

describe('§C291 D2: no chemistry URL moves', () => {
  it('every page slug equals the slug its reviewed-or-pure-MT title gives', () => {
    const moved = [];
    for (const chDir of fs.readdirSync(path.join(CHEM, '02-structure')).sort()) {
      const chapter = chDir === 'appendices' ? 'appendices' : Number(chDir.slice(2));
      const sections = buildModuleSections('efnafraedi-2e', chapter);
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

/**
 * module-sections.js
 *
 * Shared helper that derives module metadata (section numbers, titles, slugs)
 * from structure files and segment files, replacing hardcoded MODULE_SECTIONS
 * constants in pipeline tools.
 */

import fs from 'fs';
import path from 'path';
import { parseSegmentsMap } from './seg-markers.cjs';
import { stripMarkupToText } from './alt-segments.js';
import { servedLayerDirFor } from './served-layer.cjs';

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

/**
 * Legacy structure-entry comparator: sectionOrder ascending (nulls last),
 * then filename. Retained for the fallback path (chapters/books not covered
 * by collection-order.json) and for ordering unlisted stragglers.
 * @param {{filename:string,data:{sectionOrder:?number}}} a
 * @param {{filename:string,data:{sectionOrder:?number}}} b
 * @returns {number}
 */
export function legacyStructComparator(a, b) {
  const aOrder = a.data.sectionOrder;
  const bOrder = b.data.sectionOrder;
  if (aOrder != null && bOrder != null) return aOrder - bOrder;
  if (aOrder != null) return -1;
  if (bOrder != null) return 1;
  return a.filename.localeCompare(b.filename);
}

/**
 * Resolve a chapter to its authoritative ordered module-id list from a parsed
 * collection-order.json object. Numeric chapters use chapters[].modules;
 * 'appendices' uses appendixModules; everything else (chapter 0 / preface,
 * unknown chapter, or a null object) returns null → caller uses the fallback.
 * Returns a shallow copy of the id array (never the live reference into the
 * memoized collection-order object) so a caller can sort/mutate it freely
 * without corrupting the process-wide cache.
 * @param {object|null} co - parsed collection-order.json (or null)
 * @param {number|string} chapter
 * @returns {string[]|null}
 */
export function authoritativeOrder(co, chapter) {
  if (!co) return null;
  if (chapter === 'appendices') return co.appendixModules ? [...co.appendixModules] : null;
  const chapterNum = Number(chapter);
  if (!Number.isInteger(chapterNum)) return null;
  const entry = co.chapters?.find((c) => Number(c.chapter) === chapterNum);
  return entry?.modules ? [...entry.modules] : null;
}

/**
 * Order structure entries by their moduleId's position in an authoritative
 * id list. Entries whose id is absent ("stragglers") are appended after all
 * listed ones (ordered by legacyStructComparator) and a warning is emitted —
 * this is a data-drift signal, not a fatal error.
 * @param {Array<{filename:string,data:{moduleId:string,sectionOrder:?number}}>} structEntries
 * @param {string[]} authIds - authoritative ordered module ids
 * @param {{book:string,chapter:(number|string)}} ctx
 * @returns {Array} entries in authoritative order (new array)
 */
export function sortByAuthoritativeOrder(structEntries, authIds, { book, chapter }) {
  const indexOf = new Map(authIds.map((id, i) => [id, i]));
  const listed = [];
  const stragglers = [];
  for (const entry of structEntries) {
    if (indexOf.has(entry.data.moduleId)) listed.push(entry);
    else stragglers.push(entry);
  }
  listed.sort((a, b) => indexOf.get(a.data.moduleId) - indexOf.get(b.data.moduleId));
  if (stragglers.length > 0) {
    stragglers.sort(legacyStructComparator);
    console.warn(
      `[module-sections] ${book} chapter ${chapter}: ${stragglers.length} module(s) not in collection-order.json — ` +
        `placing after listed modules: ${stragglers.map((e) => e.data.moduleId).join(', ')}`
    );
  }
  return [...listed, ...stragglers];
}

// Cached per book for the process lifetime and never invalidated: the source
// file lives under 01-source/, which is READ-ONLY and provenance-locked, so it
// cannot change under a running process. authoritativeOrder() returns copies,
// so the cached object is never mutated by callers.
const _collectionOrderCache = new Map();

/**
 * Load and memoize a book's collection-order.json (the authoritative module
 * order, generated at intake by download-source.js). Returns null if the file
 * is absent — a book without one uses the legacy comparator.
 * @param {string} book
 * @returns {object|null}
 */
export function loadCollectionOrder(book) {
  if (_collectionOrderCache.has(book)) return _collectionOrderCache.get(book);
  const p = path.join(REPO_ROOT, 'books', book, '01-source', 'collection-order.json');
  const co = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf-8')) : null;
  _collectionOrderCache.set(book, co);
  return co;
}

/**
 * Format chapter for use in directory paths.
 * @param {number|string} chapter - Chapter number or "appendices"
 * @returns {string} Formatted chapter string (e.g., "ch01", "appendices")
 */
function formatChapterDir(chapter) {
  if (chapter === 'appendices') {
    return 'appendices';
  }
  return `ch${String(chapter).padStart(2, '0')}`;
}

const ICELANDIC_MAP = {
  ð: 'd',
  Ð: 'D',
  þ: 'th',
  Þ: 'Th',
  æ: 'ae',
  Æ: 'Ae',
  ö: 'o',
  Ö: 'O',
  á: 'a',
  Á: 'A',
  é: 'e',
  É: 'E',
  í: 'i',
  Í: 'I',
  ó: 'o',
  Ó: 'O',
  ú: 'u',
  Ú: 'U',
  ý: 'y',
  Ý: 'Y',
};

/**
 * Transliterate Icelandic characters to ASCII for URL-friendly slugs.
 * @param {string} text
 * @returns {string}
 */
export function transliterateIcelandic(text) {
  return text.replace(/[ðÐþÞæÆöÖáÁéÉíÍóÓúÚýÝ]/g, (c) => ICELANDIC_MAP[c] || c);
}

/**
 * Generate URL-friendly slug from title.
 * @param {string} title
 * @returns {string}
 */
export function slugify(title) {
  const base = transliterateIcelandic(title)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (base.length <= 50) return base;
  const cut = base.substring(0, 50);
  // If the next char is the word separator, the 50-char cut already lands on a
  // word boundary — keep it (avoids needlessly shortening slugs whose last word
  // happens to end exactly at 50). Otherwise the last word is split mid-way, so
  // drop back to the previous boundary so slugs never end mid-word like
  // "...samhverfa-i-kr" (handoff #4). Keep ≥20 chars before a hard fallback.
  if (base[50] === '-') return cut;
  const lastDash = cut.lastIndexOf('-');
  return (lastDash >= 20 ? cut.substring(0, lastDash) : cut).replace(/-$/, '');
}

/**
 * Parse segments from a markdown segments file.
 * @param {string} content - Segments markdown content
 * @returns {Map<string, string>} Map of segment ID to text
 */
function parseSegments(content) {
  return parseSegmentsMap(content, { duplicates: 'last' });
}

/**
 * Read `*-segments.is.md` from each directory in order into one map; the first directory holding a
 * segment id wins. A missing directory is skipped.
 * @param {string[]} dirs - absolute chapter directories, highest precedence first
 * @returns {Map<string, string>}
 */
function readSegmentLayers(dirs) {
  const segments = new Map();
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    const segFiles = fs.readdirSync(dir).filter((f) => f.endsWith('-segments.is.md'));
    for (const sf of segFiles) {
      for (const [k, v] of parseSegments(fs.readFileSync(path.join(dir, sf), 'utf-8'))) {
        if (!segments.has(k)) segments.set(k, v);
      }
    }
  }
  return segments;
}

/**
 * Build module sections map from structure + segment files.
 *
 * @param {string} book - Book slug (e.g. 'efnafraedi')
 * @param {number|string} chapter - Chapter number
 * @returns {Object} moduleId → { section, titleEn, titleIs, slug }
 */
export function buildModuleSections(book, chapter) {
  const chapterDir = formatChapterDir(chapter);
  const structDir = path.join(REPO_ROOT, 'books', book, '02-structure', chapterDir);

  // 1. Read all structure files, sorted by sectionOrder when present, falling back to alphabetical
  const structFileNames = fs.readdirSync(structDir).filter((f) => f.endsWith('-structure.json'));

  // Parse all structure files so we can sort by sectionOrder
  const structEntries = structFileNames.map((f) => ({
    filename: f,
    data: JSON.parse(fs.readFileSync(path.join(structDir, f), 'utf-8')),
  }));

  // Order by the authoritative collection-order.json when it covers this
  // chapter/appendix; otherwise fall back to the legacy sectionOrder sort.
  const authIds = authoritativeOrder(loadCollectionOrder(book), chapter);
  const orderedEntries = authIds
    ? sortByAuthoritativeOrder(structEntries, authIds, { book, chapter })
    : [...structEntries].sort(legacyStructComparator);

  // 2. Read all segment files for Icelandic titles.
  // Reviewed translations outrank raw machine translation; the resulting title
  // becomes the reader slug, so this order is reader-visible.
  //
  // §C113 (2026-08-22): `02-for-mt` USED TO LEAD THIS LIST and no longer appears
  // in it. That directory is GENERATED and its contract is the English extraction
  // (`*-segments.en.md`); 30 committed `*-segments.is.md` had survived there since
  // the 2026-03 book rename, and while they did they outranked every source below
  // for chemistry ch01-ch05 — freezing those sections' titles, and therefore their
  // URLs, against a stale copy that re-extraction could never clear. Do not
  // re-add it: a translation belongs in one of the directories below.
  //
  // §C291 D2 (2026-12-04): LABELS and SLUGS read different lists. A page's heading comes from the
  // injected CNXML, which since §C291 is the book's served layer (02-mt-fable for chemistry), so
  // the labels (contents entry, link text, chapter title) read that layer too, or they would
  // disagree with the heading on every page whose title the layer changed. The SLUG keeps the
  // reviewed-then-pure-MT order: a slug is a published URL, and the served layer's titles are not
  // ruled (three of chemistry's overrule the 2026-09-27 title rulings), so moving URLs onto them
  // would need redirects now and again after the next ruling. For a book served from 02-mt-output
  // the two lists are the same. Pinned by tools/__tests__/module-sections-served-layer.test.js.
  // The label precedence, first hit wins. tools/__tests__/module-sections-no-legacy-for-mt.test.js
  // reads this literal (§C113), so the slug list below is derived from it, not written again.
  const bookDir = path.join(REPO_ROOT, 'books', book);
  const segDirs = [
    path.join(bookDir, '03-faithful-translation', chapterDir),
    path.join(bookDir, servedLayerDirFor(book), chapterDir),
    path.join(bookDir, '02-mt-output', chapterDir),
  ];
  const [reviewedDir, servedDir, pureMtDir] = segDirs;
  const segments = readSegmentLayers([...new Set(segDirs)]);
  const slugSegments =
    servedDir === pureMtDir ? segments : readSegmentLayers([reviewedDir, pureMtDir]);

  // 3. Build map: intro gets section '0', non-intro modules get sequential '1', '2', ...
  const result = {};
  let sectionCounter = 1;

  for (const entry of orderedEntries) {
    const structure = entry.data;
    const moduleId = structure.moduleId;
    const isIntro = structure.documentClass === 'introduction';
    // 🔴 EVERY CONSUMER OF THESE THREE WANTS PLAIN TEXT — THE PAGE FILENAME, THE
    // CHAPTER TOC LABEL, AND A CROSS-REFERENCE'S CLICKABLE TEXT. A module title
    // segment is MARKER-FORM (`[[i:sp]][[sup:3]] Hybrid Orbitals…`) since §C177
    // taught extraction to see a marked-up title, and `slugify` keeps only
    // `[a-z0-9-]`, so the marker's TYPE NAME survives into the URL: measured,
    // `ispsup3-hybrid-orbitals-and-the-structure-of`. ▶ Reader-visible, in the
    // one place that is expensive to change later, because a URL that has been
    // published has to be redirected rather than corrected.
    //
    // ⚠️ IT HAS NOT FIRED YET AND THAT IS TIMING, NOT SAFETY. Chemistry's 818
    // committed IS title segments include 8 marker-bearing ones and ALL EIGHT are
    // SECTION titles (`…-title`); this reads the DOCUMENT title (`auto-1`), of
    // which 0 carry markers — so chemistry's published slugs are clean by
    // accident of which slot the markers landed in, not by a guard.
    const titleEn = stripMarkupToText(structure.title.text || '');
    const titleSegId = structure.title.segmentId;
    const titleIs = stripMarkupToText(segments.get(titleSegId) || '') || titleEn;
    const slugTitle = stripMarkupToText(slugSegments.get(titleSegId) || '') || titleEn;

    const sectionNum = isIntro ? '0' : String(sectionCounter++);

    result[moduleId] = {
      section: sectionNum,
      titleEn,
      titleIs,
      slug: isIntro ? 'introduction' : slugify(slugTitle),
    };
  }

  // 4. Look up translated chapter title from chapter-metadata segments
  const chapterTitleSegId = `chapter:title:${chapterDir}`;
  const chapterTitleIs = segments.get(chapterTitleSegId) || null;
  result._chapterTitle = chapterTitleIs;

  return result;
}

/**
 * Resolve a CNXML module id to its rendered HTML filename within a chapter.
 *
 * @param {string} modId - CNXML module id (e.g. "m68724")
 * @param {number|string} chapter - Chapter number
 * @param {Object} moduleSections - Result of buildModuleSections()
 * @returns {string|null} Filename (e.g. "5-1-heat-and-temperature.html") or null
 *   if the module is not registered for this chapter.
 */
export function resolveModuleHref(modId, chapter, moduleSections) {
  const info = moduleSections?.[modId];
  if (!info) return null;
  return `${chapter}-${info.section}-${info.slug}.html`;
}

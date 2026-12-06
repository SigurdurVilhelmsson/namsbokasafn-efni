#!/usr/bin/env node
/**
 * chapter-term-check.js
 * Per-chapter review of glossary-subset candidates and short math labels (free, read-only).
 * The two checks [USER] ruled on 2026-09-19: docs/decisions/2026-09-19-glossary-subset-standard-per-chapter.md
 *
 * Run it AFTER a chapter's text is bought (loop Step 2), before inject. It prints:
 *   (a) glossary SUBSET CANDIDATES — approved terms the chapter's MT renders
 *       inconsistently, with the other terms it used instead; and
 *   (b) SHORT MATH LABELS the book's map translates but the short-label default keeps
 *       English, with the ones the 2026-09-04 ruling already decided marked as ruled; and
 *   (c) the MATH LABELS the book's map renders in the chapter, each with its review status
 *       from math-label-status.json (§C295 P3 (a)), provisional unless a review confirmed it.
 * Both are questions for [USER], not verdicts. See tools/lib/chapter-term-check.js.
 * "also present" lists other glossary targets over-represented in a term's uncovered
 * segments: a hint at what replaced the term, not proof (a short stem such as `hver`
 * also matches ordinary words).
 *
 * Exit: 0 = the report was produced; 2 = usage or input error (a malformed
 * math-label-status.json is one).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, BOOK_OPTION, CHAPTER_OPTION, requireBook } from './lib/parseArgs.js';
import { parseSegmentsMap } from './lib/seg-markers.cjs';
import { loadGlossary } from './api-translate.js';
import { bookToDomain } from './lib/book-rendering-config.js';
import { loadMathLabelResolver } from './lib/math-label-substitute.js';
import { chapterTermCandidates } from './lib/chapter-term-plan.js';
import {
  glossaryCoverage,
  findSuppressedShortLabels,
  formatShortLabelReport,
  findMapLabels,
  formatMapLabelReport,
  chapterMathTokens,
} from './lib/chapter-term-check.js';
import { loadMathLabelStatus } from './lib/math-label-status.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Module segment files only: not chapter-metadata, not the *.backup.* copies beside them.
const EN_FILE = /^m\d+-segments\.en\.md$/;
const IS_FILE = /^m\d+-segments\.is\.md$/;

function chapterDirName(chapter) {
  return chapter === 'appendices' ? 'appendices' : `ch${String(chapter).padStart(2, '0')}`;
}

function help() {
  console.log(`chapter-term-check.js — per-chapter glossary-subset and short-label review (free)

Usage:
  node tools/chapter-term-check.js --book <slug> --chapter <N> [options]

Modes:
  (default)           AFTER the buy: compares this chapter's English with its Icelandic.
  --pre-buy           BEFORE the buy: reads the English only, so it needs no MT output.
                      Ranks the terms the MT will have to render and says which already
                      have an approved Icelandic — including FREQUENT TERMS WITH NO ROW,
                      which the default mode structurally cannot see (§C164).

Options:
  --min-segments <n>  Segments a term needs before it can be a candidate (default 5)
  --threshold <x>     Coverage below which a term is a candidate (default 0.5)
  --top <n>           Candidates to print (default 20; 0 = all)
  --book-wide         (a) over EVERY chapter's aligned segments at once, in place of
                      --chapter. The short-label check (b) is per chapter and is skipped.
  --all-fragments     Pre-buy: also show one-word pieces of longer candidates
  --json              Print the full result as JSON
  -h, --help          Show this help`);
}

/** Merge every module's segment map in one chapter directory, for files matching `re`. */
function readChapterSegments(dir, re) {
  const merged = new Map();
  if (!fs.existsSync(dir)) return merged;
  for (const f of fs
    .readdirSync(dir)
    .filter((f) => re.test(f))
    .sort()) {
    for (const [k, v] of parseSegmentsMap(fs.readFileSync(path.join(dir, f), 'utf8')))
      merged.set(k, v);
  }
  return merged;
}

/** Every chapter directory of a book's 02-for-mt, in order (chNN, then appendices). */
function chapterDirs(bookDir) {
  const root = path.join(bookDir, '02-for-mt');
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((d) => /^ch\d+$/.test(d) || d === 'appendices')
    .sort();
}

/** Merge several segment maps. Ids carry their module, so they cannot collide. */
function mergeMaps(maps) {
  const merged = new Map();
  for (const m of maps) for (const [k, v] of m) merged.set(k, v);
  return merged;
}

/** The glossary arm(s) the chapter's committed MT was bought under, from provenance. */
function mtArms(mtDir) {
  const arms = {};
  if (!fs.existsSync(mtDir)) return arms;
  for (const f of fs.readdirSync(mtDir).filter((f) => f.endsWith('-provenance.json'))) {
    try {
      const arm =
        JSON.parse(fs.readFileSync(path.join(mtDir, f), 'utf8'))?.run?.glossary?.arm ??
        'unrecorded';
      arms[arm] = (arms[arm] || 0) + 1;
    } catch {
      arms.unreadable = (arms.unreadable || 0) + 1;
    }
  }
  return arms;
}

function main() {
  process.exitCode = 2; // overwritten only when a report is produced
  const args = parseArgs(process.argv.slice(2), [
    BOOK_OPTION,
    CHAPTER_OPTION,
    { name: 'minSegments', flags: ['--min-segments'], type: 'number', default: 5 },
    // parseArgs' `number` type is parseInt, which turned 0.8 into 0 and made every term pass.
    { name: 'threshold', flags: ['--threshold'], type: 'number', default: 0.5, parse: Number },
    { name: 'top', flags: ['--top'], type: 'number', default: 20 },
    { name: 'json', flags: ['--json'], type: 'boolean', default: false },
    { name: 'preBuy', flags: ['--pre-buy'], type: 'boolean', default: false },
    { name: 'allFragments', flags: ['--all-fragments'], type: 'boolean', default: false },
    { name: 'bookWide', flags: ['--book-wide'], type: 'boolean', default: false },
  ]);
  if (args.help) {
    help();
    process.exitCode = 0;
    return;
  }
  requireBook(args);
  if (args.bookWide && (args.preBuy || args.chapter !== null)) {
    console.error('Error: --book-wide replaces --chapter and cannot be used with --pre-buy');
    return;
  }
  if (!(args.threshold > 0 && args.threshold <= 1)) {
    console.error(`Error: --threshold must be a share in (0, 1], got ${args.threshold}`);
    return;
  }
  if (!args.bookWide && (args.chapter === null || Number.isNaN(args.chapter))) {
    console.error('Error: --chapter is required');
    return;
  }

  const bookDir = path.join(REPO_ROOT, 'books', args.book);
  const chs = args.bookWide ? chapterDirs(bookDir) : [chapterDirName(args.chapter)];
  const ch = args.bookWide ? 'book-wide' : chs[0];
  const mtDirs = chs.map((c) => path.join(bookDir, '02-mt-output', c));
  const en = mergeMaps(
    chs.map((c) => readChapterSegments(path.join(bookDir, '02-for-mt', c), EN_FILE))
  );
  // ⚠️ Pre-buy runs BEFORE any purchase, so there is no Icelandic to read and demanding
  // it would make the mode useless exactly when it is needed. English alone is required.
  const is = args.preBuy
    ? new Map()
    : mergeMaps(mtDirs.map((d) => readChapterSegments(d, IS_FILE)));
  if (en.size === 0 || (!args.preBuy && is.size === 0)) {
    console.error(`Error: no segments for ${args.book} ${ch} (EN ${en.size}, IS ${is.size})`);
    return;
  }

  const glossary = loadGlossary(path.join(bookDir, 'glossary'), bookToDomain(args.book));
  const plan = args.preBuy
    ? chapterTermCandidates({
        en,
        terms: glossary?.terms ?? [],
        minSegments: args.minSegments,
      })
    : [];
  const coverage = args.preBuy
    ? []
    : glossaryCoverage({
        en,
        is,
        terms: glossary?.terms ?? [],
        minSegments: args.minSegments,
        threshold: args.threshold,
      });
  const candidates = coverage.filter((r) => r.candidate);

  const sourceDir = path.join(bookDir, '01-source', ch);
  const { overlay, glossaryMap } = loadMathLabelResolver(bookDir);
  let mathLabels;
  try {
    mathLabels = loadMathLabelStatus(bookDir);
  } catch (e) {
    console.error(`Error: ${e.message}`);
    return;
  }
  const tokens = !args.bookWide && fs.existsSync(sourceDir) ? chapterMathTokens(sourceDir) : [];
  const labels = findSuppressedShortLabels(tokens, { overlay, glossaryMap });
  const mapLabels = findMapLabels(tokens, { overlay, mathLabels });

  const arms = {};
  if (!args.preBuy)
    for (const d of mtDirs)
      for (const [a, n] of Object.entries(mtArms(d))) arms[a] = (arms[a] || 0) + n;
  if (args.json) {
    console.log(
      JSON.stringify(
        { book: args.book, chapter: ch, arms, coverage, plan, labels, mapLabels },
        null,
        2
      )
    );
    process.exitCode = 0;
    return;
  }

  if (args.preBuy) {
    // Fragments of longer candidates are hidden by default (`structure` inside `Lewis
    // structure`); --all-fragments shows them, because hiding is a judgement too.
    const visible = plan.filter((r) => args.allFragments || !r.subsumed);
    // 🔴 THE BOOK'S OWN KEY TERMS FIRST. A `[[term:…]]` marker is the book declaring "this
    // is a term", so it is the shortest, highest-value list to rule on — ch07's `resonance`
    // was one. Frequency ranks within each group.
    const keyTermFirst = (rows) =>
      [...rows].sort(
        (a, b) => Number(b.fromKeyTerm) - Number(a.fromKeyTerm) || b.segments - a.segments
      );
    const noRow = keyTermFirst(visible.filter((r) => !r.hasRow));
    const withRow = visible.filter((r) => r.hasRow);
    const hidden = plan.length - visible.length;
    const top = (rows) => (args.top > 0 ? rows.slice(0, args.top) : rows);
    console.log(`chapter-term-plan (PRE-BUY) — ${args.book} ${ch}  ·  ${en.size} EN segments`);
    console.log(
      `\n(a) frequent terms with NO glossary row — ${noRow.length} of ${visible.length} ` +
        `(≥ ${args.minSegments} segments` +
        `${hidden ? `; ${hidden} fragment(s) of longer terms hidden, --all-fragments shows them` : ''})`
    );
    console.log(
      '    the MT has nothing to anchor these; a ruling before the buy costs 0 ISK, after it costs a re-buy'
    );
    for (const r of top(noRow)) {
      console.log(
        `  ${r.term}  ${r.segments} segs${r.fromKeyTerm ? "  [the book's own key term]" : ''}`
      );
    }
    if (args.top > 0 && noRow.length > args.top)
      console.log(`  … ${noRow.length - args.top} more (--top 0)`);

    console.log(
      `\n(b) frequent terms that HAVE a row — ${withRow.length}; subset candidates for --glossary-only`
    );
    for (const r of top(withRow)) {
      console.log(
        `  ${r.term} → ${r.icelandic}  ${r.segments} segs${r.fromKeyTerm ? "  [the book's own key term]" : ''}`
      );
    }
    if (args.top > 0 && withRow.length > args.top)
      console.log(`  … ${withRow.length - args.top} more (--top 0)`);
    console.log(
      '\n  ⚠️ Every row is a QUESTION, not a finding: the model renders most chemistry correctly ' +
        'unprompted.\n  → take (a) to [USER] for a house-style ruling, and pick (b) into the ' +
        "chapter's --glossary-only subset."
    );
  }

  const pct = (x) => `${Math.round(x * 100)}%`;
  if (!args.preBuy) {
    console.log(`chapter-term-check — ${args.book} ${ch}`);
    console.log(
      `MT arm(s): ${
        Object.entries(arms)
          .map(([a, n]) => `${a} ×${n}`)
          .join(', ') || 'none recorded'
      }  ·  segments EN ${en.size} / IS ${is.size}`
    );
    console.log(
      `\n(a) glossary subset candidates — ${candidates.length} of ${coverage.length} terms seen ` +
        `(≥ ${args.minSegments} segments, coverage < ${pct(args.threshold)})`
    );
    console.log(
      '    low coverage = a mirror case (subset candidate) OR a glossary entry the MT rightly overrides'
    );
    const shown = args.top > 0 ? candidates.slice(0, args.top) : candidates;
    for (const r of shown) {
      const used = r.collisions
        .map((c) => `${c.targetWord} (${c.sourceWord}) ×${c.count}`)
        .join(', ');
      console.log(
        `  ${r.sourceWord} → ${r.targetWord}  [stem ${r.stem}]  ${r.covered + r.kept}/${r.total}` +
          (r.kept ? ` (${r.kept} kept verbatim)` : '') +
          `\n      MT wrote: ${r.rivals.map((x) => `${x.form} ×${x.count}`).join(', ') || '—'}` +
          `\n      also present: ${used || '—'}\n      e.g. ${r.uncovered.join('  ')}`
      );
    }
    if (shown.length < candidates.length)
      console.log(`  … ${candidates.length - shown.length} more (--top 0)`);
  }

  if (args.bookWide) {
    process.exitCode = 0;
    return;
  }
  // The short-label check reads `01-source`, so it is equally valid before a buy: it is
  // printed in BOTH modes, lettered (b) after the buy and (c) before it.
  console.log(
    '\n' + formatShortLabelReport(labels, { letter: args.preBuy ? 'c' : 'b' }).join('\n')
  );
  // (c) reads the map and 01-source too, so it is printed in both modes, after (b).
  console.log(
    '\n' +
      formatMapLabelReport(mapLabels, {
        letter: args.preBuy ? 'd' : 'c',
        hasStatusFile: mathLabels !== null,
      }).join('\n')
  );
  process.exitCode = 0;
}

main();

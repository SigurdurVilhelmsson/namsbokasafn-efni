#!/usr/bin/env node

/**
 * cnxml-extract.js
 *
 * Extract translatable segments from CNXML files while preserving document structure.
 * Part of the Extract-Translate-Inject pipeline.
 *
 * Output:
 *   - segments.en.md - Clean text segments for machine translation
 *   - structure.json - Document skeleton with segment references
 *   - equations.json - MathML equations preserved separately
 *
 * Usage:
 *   node tools/cnxml-extract.js --input <cnxml-file> [options]
 *   node tools/cnxml-extract.js --chapter <num> [--module <id>] [options]
 *
 * Options:
 *   --input <file>     Input CNXML file path
 *   --chapter <num>    Process chapter number (finds files in 01-source/chNN/)
 *   --module <id>      Specific module ID to process (default: all in chapter)
 *   --book <slug>      Book slug (default: efnafraedi)
 *   --output-dir <dir> Output directory (default: auto-determined)
 *   --verbose          Show detailed progress
 *   -h, --help         Show this help
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  parseCnxmlDocument,
  extractNestedElements,
  extractElements,
  parseAttributes,
  stripTags,
  extractGlossary,
  TAG_ATTR_SPAN,
  firstDirectChildTitle,
} from './lib/cnxml-parser.js';
import { convertMathMLToLatex } from './lib/mathml-to-latex.js';
import { getChapterModules } from './lib/chapter-modules.js';
import { safeWrite, logBackup } from './lib/safeWrite.js';
import {
  altElementId,
  altElementIdFromSrc,
  TABLE_SUMMARY_TYPE,
  tableSummaryElementId,
} from './lib/alt-segments.js';
import { decodeEntities } from './lib/math-label-inventory.js';
import { flattenMarkersToText, scanTermMarkers } from './lib/term-text.js';
import { isMtLocked, freezeLockState } from './lib/mt-lock.cjs';
import {
  parseArgs,
  BOOK_OPTION,
  CHAPTER_OPTION,
  MODULE_OPTION,
  requireBook,
} from './lib/parseArgs.js';

// =====================================================================
// CONFIGURATION
// =====================================================================

let BOOKS_DIR = 'books/efnafraedi-2e';

// =====================================================================
// ARGUMENT PARSING
// =====================================================================

function parseCliArgs(args) {
  return parseArgs(
    args,
    [
      BOOK_OPTION,
      CHAPTER_OPTION,
      MODULE_OPTION,
      { name: 'input', flags: ['--input'], type: 'string', default: null },
      { name: 'outputDir', flags: ['--output-dir'], type: 'string', default: null },
    ],
    { positional: { name: 'input' } }
  );
}

function printHelp() {
  console.log(`
cnxml-extract.js - Extract translatable segments from CNXML

Part of the Extract-Translate-Inject pipeline for OpenStax content translation.
Extracts text segments while preserving document structure for faithful reconstruction.

Usage:
  node tools/cnxml-extract.js --input <cnxml-file>
  node tools/cnxml-extract.js --chapter <num> [--module <id>]

Options:
  --input <file>     Input CNXML file path
  --chapter <num>    Process chapter (finds files in 01-source/chNN/)
  --module <id>      Specific module ID (default: all in chapter)
  --output-dir <dir> Output directory (default: auto)
  --verbose          Show detailed progress
  -h, --help         Show this help

Output Files:
  02-for-mt/chNN/<module>-segments.en.md   Segments for MT
  02-structure/chNN/<module>-structure.json Document structure
  02-structure/chNN/<module>-equations.json MathML equations

Examples:
  node tools/cnxml-extract.js --chapter 5
  node tools/cnxml-extract.js --input books/efnafraedi-2e/01-source/ch05/m68724.cnxml
`);
}

// =====================================================================
// SEGMENT EXTRACTION
// =====================================================================

/**
 * Generate a unique segment ID.
 * @param {string} moduleId - Module ID (e.g., 'm68724')
 * @param {string} type - Segment type (e.g., 'para', 'title')
 * @param {string|null} elementId - Original element ID if available
 * @param {number} counter - Running counter for disambiguation
 * @returns {string} Segment ID
 */
function generateSegmentId(moduleId, type, elementId, counter) {
  if (elementId) {
    return `${moduleId}:${type}:${elementId}`;
  }
  return `${moduleId}:${type}:auto-${counter}`;
}

/** Escape a string for safe literal use inside a RegExp. */
function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Document offset of the element DEFINING id="<id>" — never a target-id="<id>"
 * reference. The (?<![\w-]) lookbehind ensures `id="` is a real attribute, not
 * the tail of `target-id="` (`-` is a non-word char, so a bare \b would match
 * inside target-id). Returns the index of the opening `<tag … id="<id>">`, or -1.
 * @param {string} content
 * @param {string} id
 * @returns {number}
 */
function elementIdPosition(content, id) {
  if (!id) return -1;
  const m = content.match(new RegExp(`<[\\w:-]+\\b[^>]*(?<![\\w-])id="${escapeRegExp(id)}"`));
  return m ? m.index : -1;
}

/**
 * Side-channel for inline attribute collection.
 * Populated by extractInlineText() on each call with { terms: [...], footnotes: [...] }.
 * Read by callers after extractInlineText() returns to associate attrs with segment IDs.
 * Only contains entries when the segment has non-default attributes.
 */
let lastInlineAttrs = null;

/**
 * §C81 FIX (review finding, was Critical): side-channel reporting exactly which
 * `inlineMediaMap` placeholders the MOST RECENT `extractInlineText()` call added.
 * `inlineMediaMap` is one Map shared for the whole module — populated by every
 * `extractInlineText()` call that threads it, across many different containers
 * (paragraphs, list items, exercise problem/solution paras). A drain that walked
 * the whole map (the original implementation) could pick up an entry left over
 * from an EARLIER, unrelated call and attach its alt segment to the WRONG
 * paragraph/item — reproduced: a `<list><item>` media's alt landing after a later,
 * unrelated top-level `<para>`. Scoping the drain to only this array closes that:
 * a caller can only ever drain the placeholders its OWN immediately-preceding
 * `extractInlineText()` call just added, never anyone else's.
 * Reset (to `[]`, not left stale) on every call, matching `lastInlineAttrs`'s
 * finalization below — including calls that never populate it, so a title/caption
 * extraction (no `inlineMediaMap` passed) between an item's own extract+drain
 * pair can never carry a *previous* item's placeholders forward.
 */
let lastInlineMediaPlaceholders = [];

/**
 * Remove XML comments from a CNXML fragment.
 *
 * §C90 — commented-out markup is still visible to a raw regex, so any regex that
 * answers a STRUCTURAL question ("which image does this figure use?") must run
 * over masked text. OpenStax leaves dead `<image>` elements commented in place
 * beside their replacements, and reading one produced a published page carrying
 * the wrong photograph while every count stayed equal.
 *
 * ⚠️ Use this ONLY on `01-source` fragments. Pipeline output carries
 * `<!-- SEG:… -->` markers, which this would strip.
 *
 * @param {string} xml - raw CNXML fragment
 * @returns {string} the fragment with comment spans removed
 */
function stripXmlComments(xml) {
  return String(xml || '').replace(/<!--[\s\S]*?-->/g, '');
}

/**
 * Extract inline text from element content, handling nested elements.
 * Replaces MathML with [[MATH:n]] placeholders.
 * Replaces inline media with [[MEDIA:n]] placeholders.
 * Replaces embedded tables with [[TABLE:id]] placeholders.
 * Also populates lastInlineAttrs with term/footnote attribute data.
 * @param {string} content - Element content
 * @param {Map} mathMap - Map to store extracted math
 * @param {Object} counters - Counter object with 'math', 'media' properties
 * @param {Map|null} inlineMediaMap - Optional map to store inline media metadata
 * @param {Map|null} inlineTablesMap - Optional map to store embedded table structures
 * @returns {string} Plain text with math placeholders
 */
function extractInlineText(
  content,
  mathMap,
  counters,
  inlineMediaMap = null,
  inlineTablesMap = null
) {
  let text = content;

  // Initialize inline attribute collectors for this call
  const collectedTermAttrs = [];
  const collectedFootnoteAttrs = [];
  const collectedEmphasisAttrs = [];
  // §C81: placeholders THIS call adds to inlineMediaMap — see lastInlineMediaPlaceholders.
  const collectedMediaPlaceholders = [];

  // §C149 ② — DROP A NESTED FIGURE'S CAPTION BEFORE ANYTHING ELSE READS IT.
  //
  // A <figure> nested inside this text is owned by processFigure, which emits its
  // <caption> as the figure's OWN segment. Nothing here removed it, and stripTags()
  // below deletes a tag while KEEPING its text — so the <figure> and <caption>
  // wrappers vanished and the caption's WORDS stayed behind, flattened into this
  // paragraph's segment:
  //
  //     Although steel is denser than water … possible.[[BR]] [[MEDIA:1]] (credit: Cory Zanker)
  //
  // Once translated, the same credit reached readers twice and IN TWO LANGUAGES
  // (chemistry ch10 m68764, published 10-exercises.html). No tally could see it:
  // both copies are legitimately present, so the caption count and the segment
  // count are correct either way (§C89 — a count cannot see a duplication any more
  // than it can see a substitution). The detector is a controlled pair on the
  // rendered rollup: 01-source direct → 1 credit, extract→inject → 2.
  //
  // 🔴 REMOVE EXACTLY WHAT processFigure OWNS AND NOT ONE CHARACTER MORE — its
  // FIRST <caption> and its DIRECT-CHILD <title>, each matched with the pattern
  // processFigure itself uses. A second <caption> and every other child are
  // deliberately left in place: processFigure extracts none of them, so dropping
  // one would turn a DUPLICATE into a silent LOSS. A duplicate is recoverable
  // from the other copy; a loss is not recoverable at all.
  //
  // ⚠️ THE <title> ARM ARRIVED WITH §C155 AND HAD TO ARRIVE IN THE SAME CHANGE.
  // Until then nothing extracted a figure title, so removing it here would have
  // LOST it; the moment processFigure began emitting `figure-title`, leaving it
  // here would have recreated §C149 ②'s duplicate for titles instead. **The cut
  // and the owner move together, in one commit, in both directions.**
  //
  // ⚠️ BOTH ARMS ARE DEFENSIVE RATHER THAN LOAD-BEARING TODAY, AND SAYING SO IS
  // THE POINT: measured, NOT ONE of the 75 titled figures is inside a <para>, and
  // only one captioned one is. They are written to be correct wherever such a
  // figure MIGHT appear — exposure is set by the CORPUS, not by the code, so a
  // source refresh or a new book can make either arm load-bearing overnight.
  //
  // The BARE `<caption>` match is deliberate and must track processFigure's: an
  // attributed `<caption id="…">` matches NEITHER, so it is extracted by nobody
  // and stripped by nobody — wrong, but consistently wrong, which is the property
  // that matters here. 2 exist corpus-wide, both in withheld physics and neither
  // inside a para, so the ownership census behind this cut is unaffected. If
  // processFigure is ever widened to attributed captions, WIDEN THIS IN THE SAME
  // COMMIT or the leak returns for exactly those figures.
  //
  // The cut runs BEFORE the math/media passes on purpose. `counters` is ONE object
  // shared with processFigure, so a caption holding <m:math> was consuming a
  // [[MATH:N]] slot HERE and a second one in processFigure — a double count.
  // Removing the caption first ends it. Measured by comparing each segment's
  // placeholder list across the change: 2 modules renumber, BOTH in withheld
  // physics, 0 in chemistry, organic, biology or microbiology — so no kept-book
  // placeholder moves. (A DOM count of "captions containing math" says 25 paras;
  // that is an upper bound on the OPPORTUNITY, not a count of what moved.)
  //
  // Inert on the top-level path by construction: processTopLevelContent strips
  // every <figure> out of contentForSimpleElements before extracting a section
  // <para>, so a section para never reaches here holding one. The leak fired only
  // where no such strip runs — <exercise>, <note>, <example>.
  //
  // §C115 — quote-aware open tag, never `<figure[^>]*>`: a raw `>` is legal inside
  // an attribute value and would truncate the span mid-attribute. The non-greedy
  // `</figure>` terminator is safe because the corpus has 0 figures nested inside
  // a figure; re-derive that before trusting it on a new book or a source refresh.
  text = text.replace(
    new RegExp(`(<figure(?:${TAG_ATTR_SPAN})>)([\\s\\S]*?)(<\\/figure>)`, 'g'),
    (match, open, inner, close) => {
      let kept = inner.replace(/<caption>[\s\S]*?<\/caption>/, '');
      // The title is removed by its EXACT span, located depth-aware, so a nested
      // <subfigure>'s title is left alone — the same primitive processFigure uses
      // to decide ownership, so the two can never disagree about which title this is.
      const t = firstDirectChildTitle(kept);
      if (t) kept = kept.replace(t.fullMatch, '');
      return open + kept + close;
    }
  );

  // Replace MathML with placeholders
  // First handle <equation> wrappers around <m:math> — preserve wrapper metadata in mathMap
  text = text.replace(/<equation\s+([^>]*)>([\s\S]*?)<\/equation>/g, (match, attrs, inner) => {
    const mathMatch = inner.match(/<m:math[^>]*>[\s\S]*?<\/m:math>/);
    if (mathMatch) {
      counters.math++;
      const placeholder = `[[MATH:${counters.math}]]`;
      const parsedAttrs = parseAttributes(attrs);
      mathMap.set(placeholder, mathMatch[0]);
      // Store equation wrapper metadata for later restoration
      mathMap.set(`${placeholder}:equation`, {
        id: parsedAttrs.id || null,
        class: parsedAttrs.class || null,
      });
      return placeholder;
    }
    return match;
  });
  // Then handle remaining standalone <m:math> (not wrapped in <equation>)
  const mathPattern = /<m:math[^>]*>[\s\S]*?<\/m:math>/g;
  text = text.replace(mathPattern, (match) => {
    counters.math++;
    const placeholder = `[[MATH:${counters.math}]]`;
    mathMap.set(placeholder, match);
    return placeholder;
  });

  // Handle inline media elements (images within paragraphs)
  if (inlineMediaMap) {
    // §C81 Task 10 (reworked after review): a <media> nested inside a <figure>
    // or <list> WITHIN THIS SAME text is ALSO reached by a dedicated structural
    // walk elsewhere (processFigure / processList), which can produce a
    // duplicate alt segment for the identical element. An EARLIER version of
    // this fix suppressed the DATA (altText) here, guessing which of the two
    // copies the injector would render based on structural "ownership". That
    // guess is wrong for some shapes: cnxml-inject.js's exercise/note builders
    // FLATTEN a list nested in a para and render the PARA-LEVEL inline entry —
    // exactly the one that was being suppressed — while the separately-built
    // processList segment sits on a path buildCnxml never reaches for that
    // shape. Suppressing the wrong copy's data turned "duplicate, English
    // fallback" into "no alt at all" for physics/biology modules outside the
    // 14 this branch's own tests covered — a regression worse than the defect
    // this task exists to fix. See dedupeAltSegments() below, which merges
    // duplicates AFTER both copies exist (so it never has to guess which one
    // renders) instead of suppressing before either is created. This capture
    // path is intentionally back to computing the real altText unconditionally.
    // §C115 — quote-aware open tags on all three reads below. This is the INLINE
    // media path (media embedded in <para> text); m68727's media is a figure child
    // so this site has never fired on the raw-`>` instance, but the exposure is set
    // by the corpus, not by the code — a source refresh or a new book lights it up.
    const mediaPattern = new RegExp(`<media(${TAG_ATTR_SPAN})>([\\s\\S]*?)<\\/media>`, 'g');
    text = text.replace(mediaPattern, (match, attrs, mediaContent) => {
      counters.media = (counters.media || 0) + 1;
      const placeholder = `[[MEDIA:${counters.media}]]`;

      // Extract media attributes
      const parsedAttrs = parseAttributes(attrs);
      const imageMatch = mediaContent.match(new RegExp(`<image(${TAG_ATTR_SPAN})>`));
      const imageAttrs = imageMatch ? parseAttributes(imageMatch[1]) : {};
      const iframeMatch = mediaContent.match(new RegExp(`<iframe(${TAG_ATTR_SPAN})\\/?>`));
      const iframeAttrs = iframeMatch ? parseAttributes(iframeMatch[1]) : {};

      inlineMediaMap.set(placeholder, {
        id: parsedAttrs.id || null,
        class: parsedAttrs.class || null,
        altText: parsedAttrs.alt || imageAttrs.alt || '', // §C81: raw; the caller segments it
        mediaIndex: counters.media, // §C81: N in [[MEDIA:N]]
        src: imageAttrs.src || '',
        mimeType: imageAttrs['mime-type'] || null,
        embedSrc: iframeAttrs.src || '',
        width: iframeAttrs.width || '',
        height: iframeAttrs.height || '',
      });
      collectedMediaPlaceholders.push(placeholder);

      return placeholder;
    });
  }

  // Handle embedded table elements (tables within paragraphs)
  // Note: Full table processing happens later; this just creates placeholders
  if (inlineTablesMap) {
    const tablePattern = /<table\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/table>/g;
    text = text.replace(tablePattern, (match, tableId) => {
      const placeholder = `[[TABLE:${tableId}]]`;
      // Store the full table match for later processing
      inlineTablesMap.set(tableId, { fullMatch: match, processed: false });
      return placeholder;
    });
  }

  // Convert <newline/> and <space/> to placeholders before stripTags()
  text = text.replace(/<newline\s*\/>/g, '[[BR]]');
  text = text.replace(/<space([^>]*)\/>/g, (match, attrs) => {
    const parsedAttrs = parseAttributes(attrs);
    const count = parsedAttrs.count ? parseInt(parsedAttrs.count, 10) : 1;
    return count > 1 ? `[[SPACE:${count}]]` : '[[SPACE]]';
  });

  // Collapse redundantly nested identical emphasis tags from source CNXML.
  // OpenStax has bugs like <emphasis effect="italics"><emphasis effect="italics">l</emphasis></emphasis>
  // which would produce doubled markers {{i}}{{i}}l{{/i}}{{/i}} that fail to round-trip.
  let changed = true;
  while (changed) {
    const before = text;
    text = text.replace(
      /<emphasis(\s+effect="[^"]*")([^>]*)>\s*<emphasis\1[^>]*>([\s\S]*?)<\/emphasis>\s*<\/emphasis>/g,
      '<emphasis$1$2>$3</emphasis>'
    );
    changed = text !== before;
  }

  // Convert leaf-level inline markup to API-safe placeholders FIRST,
  // before processing outer tags like <term>, <link>, <footnote>.
  //
  // Sub/sup use [[sub:content]] / [[sup:content]] bracket placeholders.
  // These follow the proven [[MATH:N]] pattern that survives the Málstaður API.
  // Content is non-translatable (chemical formulas, numbers, charges).
  //
  // Emphasis uses {{i}}text{{/i}} / {{b}}text{{/b}} paired markers.
  // The double-curly-brace pattern doesn't look like standard markdown,
  // so the API should pass it through instead of "helpfully" stripping it.
  text = text.replace(/<sub>([\s\S]*?)<\/sub>/g, (match, inner) => {
    if (inner.includes('<')) {
      let c = inner
        .replace(/<emphasis\s+effect="italics"[^>]*(?<!\/)>([\s\S]*?)<\/emphasis>/g, '[[i:$1]]')
        .replace(/<emphasis\s+effect="bold"[^>]*(?<!\/)>([\s\S]*?)<\/emphasis>/g, '[[b:$1]]');
      c = stripTags(c).trim();
      return `[[sub:${c}]]`;
    }
    return `[[sub:${inner}]]`;
  });
  text = text.replace(/<sup>([\s\S]*?)<\/sup>/g, (match, inner) => {
    if (inner.includes('<')) {
      let c = inner
        .replace(/<emphasis\s+effect="italics"[^>]*(?<!\/)>([\s\S]*?)<\/emphasis>/g, '[[i:$1]]')
        .replace(/<emphasis\s+effect="bold"[^>]*(?<!\/)>([\s\S]*?)<\/emphasis>/g, '[[b:$1]]');
      c = stripTags(c).trim();
      return `[[sup:${c}]]`;
    }
    return `[[sup:${inner}]]`;
  });
  // Handle emphasis with effect= attribute (italics, bold, underline)
  // Uses [[i:text]] and [[b:text]] bracket markers matching the proven
  // [[sup:]]/[[sub:]] pattern that has ~0% API loss rate.
  // Backward compat: injection also handles legacy {{i}}...{{/i}} format.
  text = text.replace(
    /<emphasis\s+effect="([^"]*)"[^>]*(?<!\/)>([\s\S]*?)<\/emphasis>/g,
    (match, effect, inner) => {
      if (effect === 'italics') return `[[i:${inner}]]`;
      if (effect === 'bold') return `[[b:${inner}]]`;
      if (effect === 'underline') return `[[u:${inner}]]`;
      // §C178 — smallcaps is the D/L carbohydrate notation and it is NOT italics.
      // It fell through to `return inner` below, so the element was silently
      // FLATTENED at extraction: 116 occurrences in 12 organic modules, 0 in
      // chemistry. ⚠️ AND THE RENDERER'S DEFAULT IS WHAT MADE THIS WORTH A NEW
      // TYPE RATHER THAN A PASSTHROUGH: `processInlineContent` maps an unmapped
      // effect to `<em>`, so merely letting smallcaps survive would publish an
      // ITALIC D — and in chemical nomenclature α/β ARE italic while D/L are not.
      // A wrong statement, not a missing one.
      if (effect === 'smallcaps') return `[[sc:${inner}]]`;
      // ⚠️ `effect="italic"` (SINGULAR) still falls through and is flattened — 2
      // occurrences, organic ch00/m00001 only. Deliberately NOT mapped here: it
      // would rewrite the source's own attribute value to `italics` on the way
      // back, trading a content loss for a fidelity diff. → active register.
      return inner;
    }
  );
  // Handle emphasis with class= but no effect= (e.g., <emphasis class="emphasis-one">)
  // B4/RC3: [[em:text|class]] carries the class in the marker (API-survivable);
  // sidecar collection is kept unchanged as the legacy-content fallback.
  text = text.replace(/<emphasis([^>]*)(?<!\/)>([\s\S]*?)<\/emphasis>/g, (match, attrs, inner) => {
    const parsedAttrs = parseAttributes(attrs);
    if (parsedAttrs.class) {
      collectedEmphasisAttrs.push({ class: parsedAttrs.class });
      return `[[em:${inner}|${parsedAttrs.class}]]`;
    }
    // §C178 — AN EFFECT-BEARING <emphasis> DOES REACH HERE, AND UNTIL THIS LINE IT
    // BECAME ITALICS. The handler above is a LAZY regex with no innermost-first
    // loop, so on `<emphasis effect="bold"><emphasis effect="smallcaps">D</emphasis>
    // Sugars</emphasis>` it stops at the FIRST `</emphasis>`: the outer marker's
    // body is truncated to `<emphasis effect="smallcaps">D` and an orphaned
    // `</emphasis>` is left behind. This handler then matches that wreckage and,
    // having no class, returned `[[i:…]]`.
    //
    // ▶ THE TWO BUGS CANCELLED INTO WELL-FORMED NESTING WITH THE WRONG TYPE:
    // `[[b:[[i:D]] Sugars]]` — structurally perfect, and an ITALIC D where the
    // source says small-caps. Measured on all 6 corpus instances (parents:
    // emphasis ×6), and it was ALREADY the behaviour before smallcaps had a marker
    // at all, so no count and no round-trip tag census could see it: an
    // `<emphasis>` went in and an `<emphasis>` came out.
    //
    // Only `smallcaps` is mapped here, deliberately. Widening this to bold and
    // underline would change what every other orphan produces corpus-wide, which
    // is a separate change with its own measurement. → active register.
    if (parsedAttrs.effect === 'smallcaps') return `[[sc:${inner}]]`;
    // No class, no effect — default to italic (common in CNXML for bare emphasis)
    return `[[i:${inner}]]`;
  });

  // §C118: <span class="..."> is organic's reaction colouring — red/cyan/magenta
  // notation OpenStax ships, which CLAUDE.md's clean-CNXML ruling says stays. It had
  // no case here at all, so the wrapper was discarded and only its text survived:
  // `(<span class="magenta-text">X</span>=F)` extracted as `(X=F)` and inject had
  // nothing to rebuild. Measured 1,071 spans across 184 of 342 organic modules;
  // chemistry has zero.
  //
  // ORDER: this pass runs after the emphasis conversions above, and is kept there as a
  // precaution, not because it was shown to matter. 101 of the 1,071 spans wrap other markup
  // (`<span class="magenta-text">1<emphasis effect="italics">s</emphasis></span>`). Measured
  // 2026-09-02 (register §C118) on span-inside-emphasis, emphasis-inside-span and a plain span:
  // running the two replaces in EITHER order gives byte-identical output, because neither pass
  // creates or destroys the other's anchors. A shape nobody constructed may still depend on the
  // order, so measure before you move this pass. Nested markers are an established shape here, not a new one — the corpus
  // already carries 1,083 of them (`[[term:S[[sub:…]]]]`, `[[b:IE[[sub:…]]]]`).
  text = text.replace(/<span([^>]*)(?<!\/)>([\s\S]*?)<\/span>/g, (match, attrs, inner) => {
    const parsedAttrs = parseAttributes(attrs);
    // A class-less span carries nothing to preserve; unwrap it rather than minting a
    // marker with an empty field that inject would have to special-case.
    if (!parsedAttrs.class) return inner;
    return `[[span:${inner}|${parsedAttrs.class}]]`;
  });

  // Handle terms - inner markup is already markdown at this point
  // Collect attributes (class, id) for sidecar metadata
  text = text.replace(/<term([^>]*)>([\s\S]*?)<\/term>/g, (match, attrs, inner) => {
    const parsedAttrs = parseAttributes(attrs);
    const termAttrs = {};
    if (parsedAttrs.class) termAttrs.class = parsedAttrs.class;
    if (parsedAttrs.id) termAttrs.id = parsedAttrs.id;
    if (Object.keys(termAttrs).length > 0) {
      collectedTermAttrs.push(termAttrs);
    } else {
      collectedTermAttrs.push(null);
    }
    const termText = stripTags(inner).trim();
    // B4: id rides IN the marker (text-first pipe, like [[xref:text|id]]) so
    // injection restores ids content-anchored, not positionally. class (always
    // co-occurring with id in the corpus) stays in the sidecar, recovered by id.
    return parsedAttrs.id ? `[[term:${termText}|${parsedAttrs.id}]]` : `[[term:${termText}]]`;
  });

  // Handle links using API-safe bracket format [[type:content]].
  // All link types use a consistent pattern that survives MT APIs.
  // The | separator divides link text from the reference target.
  // Backward compat: injection also handles legacy [text](url) format.

  // External URL links
  text = text.replace(/<link[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/link>/g, (match, url, inner) => {
    return `[[link:${stripTags(inner)}|${url}]]`;
  });

  // Document links (must come before generic target-id to avoid being consumed)
  // Self-closing document links first
  text = text.replace(/<link\s([^>]*)\/>/g, (match, attrs) => {
    const parsedAttrs = parseAttributes(attrs);
    if (parsedAttrs.document && parsedAttrs['target-id']) {
      return `[[docref:${parsedAttrs.document}#${parsedAttrs['target-id']}]]`;
    }
    // §C118: a whole-module reference with no target-id. This branch was MISSING
    // while the with-content handler below had its exact counterpart ("Document
    // link without target-id"), and the asymmetry silently deleted the link:
    // falling through here sent `<link document="m00029"/>` to the self-closing
    // cross-reference handler, which requires a target-id, so it matched nothing
    // and was stripped — no marker, no warning, no residue to catch.
    // Measured: 1,198 such links across 189 of 342 organic modules; chemistry has
    // zero. Inject already understood `[[docref:doc]]`, so this is the only site.
    if (parsedAttrs.document) {
      return `[[docref:${parsedAttrs.document}]]`;
    }
    return match; // Not a document link — leave for later regexes
  });
  // Document links with content.
  // The negative lookbehind (?<!\/) prevents matching self-closing tags like
  // <link target-id="..."/> — without it, the regex treats /> as [attrs]/ + >,
  // consuming the self-closing tag AND all text up to the next </link>.
  text = text.replace(/<link\s([^>]*)(?<!\/)>([\s\S]*?)<\/link>/g, (match, attrs, inner) => {
    const parsedAttrs = parseAttributes(attrs);
    if (parsedAttrs.document && parsedAttrs['target-id']) {
      const linkText = stripTags(inner).trim();
      return linkText
        ? `[[docref:${linkText}|${parsedAttrs.document}#${parsedAttrs['target-id']}]]`
        : `[[docref:${parsedAttrs.document}#${parsedAttrs['target-id']}]]`;
    }
    // Document link without target-id (links to entire module)
    if (parsedAttrs.document && !parsedAttrs['target-id']) {
      const linkText = stripTags(inner).trim();
      return linkText
        ? `[[docref:${linkText}|${parsedAttrs.document}]]`
        : `[[docref:${parsedAttrs.document}]]`;
    }
    return match; // Not a document link — leave for later regexes
  });

  // Self-closing cross-references (e.g., <link target-id="CNX_Chem_05_02_Fig"/>)
  text = text.replace(/<link[^>]*target-id="([^"]*)"[^>]*\/>/g, (match, targetId) => {
    return `[[xref:${targetId}]]`;
  });

  // Cross-references with content (lookbehind prevents matching self-closing tags)
  text = text.replace(
    /<link[^>]*target-id="([^"]*)"[^>]*(?<!\/)>([\s\S]*?)<\/link>/g,
    (match, targetId, inner) => {
      const linkText = stripTags(inner).trim();
      return linkText ? `[[xref:${linkText}|${targetId}]]` : `[[xref:${targetId}]]`;
    }
  );

  // Handle footnotes - extract as inline
  // Collect attributes (id) for sidecar metadata
  text = text.replace(/<footnote([^>]*)>([\s\S]*?)<\/footnote>/g, (match, attrs, inner) => {
    const parsedAttrs = parseAttributes(attrs);
    if (parsedAttrs.id) {
      collectedFootnoteAttrs.push({ id: parsedAttrs.id });
    } else {
      collectedFootnoteAttrs.push(null);
    }
    const fnText = stripTags(inner).trim();
    return parsedAttrs.id ? ` [[fn:${fnText}|${parsedAttrs.id}]]` : ` [[fn:${fnText}]]`;
  });

  // Strip remaining tags
  text = stripTags(text);

  // Normalize whitespace
  text = text.replace(/\s+/g, ' ').trim();

  // Populate side-channel with collected inline attributes (sparse — only non-null entries)
  const hasTermAttrs = collectedTermAttrs.some((a) => a !== null);
  const hasFootnoteAttrs = collectedFootnoteAttrs.some((a) => a !== null);
  const hasEmphasisAttrs = collectedEmphasisAttrs.length > 0;
  if (hasTermAttrs || hasFootnoteAttrs || hasEmphasisAttrs) {
    lastInlineAttrs = {};
    if (hasTermAttrs) lastInlineAttrs.terms = collectedTermAttrs;
    if (hasFootnoteAttrs) lastInlineAttrs.footnotes = collectedFootnoteAttrs;
    if (hasEmphasisAttrs) lastInlineAttrs.emphases = collectedEmphasisAttrs;
  } else {
    lastInlineAttrs = null;
  }

  // §C81 FIX: always reset — including to [] — so a call that adds no inline media
  // (or is never passed inlineMediaMap at all) can't leave a PRIOR call's placeholders
  // reachable for some later, unrelated drainInlineMediaAlts() to pick up.
  lastInlineMediaPlaceholders = collectedMediaPlaceholders;

  return text;
}

/**
 * §C81: emit alt segments for the inline media the MOST RECENT `extractInlineText()`
 * call added — never anything older. Callers invoke this immediately after the
 * `addSegment()` that owns that same text (whatever its type — `'para'`, `'item'`,
 * or an exercise's `segType`), so the alt follows the segment that gives it context.
 *
 * 🔴 FIX (review finding, was Critical): the original implementation iterated the
 * WHOLE shared `inlineMediaMap` here, draining every undrained entry regardless of
 * which `extractInlineText()` call produced it. Since that Map is populated by many
 * different containers across a module (paragraphs, list items, exercise paras —
 * see the call-site enumeration in the task report), an entry from a call site that
 * had no drain wired (e.g. a `<list><item>`) sat undrained until whatever LATER
 * literal-`'para'` site happened to fire anywhere else in the module — attaching
 * that item's alt to an unrelated paragraph. Reproduced against the real extractor:
 * segment order came out `title, item, para, alt`, the alt landing after `p1`, not
 * after its own `item`. Scoping the drain to `lastInlineMediaPlaceholders` (set by
 * `extractInlineText()` on every call, reset even when empty) makes that
 * misattribution structurally impossible: a caller can only ever drain the
 * placeholders its OWN immediately-preceding `extractInlineText()` call just added.
 *
 * `inlineMediaMap` and `addSegment` are threaded as explicit parameters (not closed
 * over) because the call sites are standalone functions, not nested inside
 * `extractSegments`; each already receives both as its own parameters, the same
 * threading every other inline-media-aware helper in this file uses.
 * `lastInlineMediaPlaceholders` itself is module-scoped (mirrors `lastInlineAttrs`),
 * so it needs no parameter.
 *
 * MUST be called before any OTHER `extractInlineText()` call runs (including a
 * recursive one, e.g. `processList`'s nested-list recursion) — that next call
 * resets the side channel to ITS OWN placeholders. Every call site in this file
 * drains immediately after its own `addSegment()`, before recursing or looping to
 * a sibling element, which satisfies this.
 *
 * Idempotent per media entry (drains only what has not already been drained) and
 * clears the side channel once read, so an extra call is harmless. A call site
 * with no drain wired now, at worst, silently DROPS that alt (never misattributes
 * it) — the side channel is overwritten by the very next `extractInlineText()`
 * call regardless of whether anyone drained it first.
 * `inlineMediaMap` is `null` at call sites reached without it (mirrors every other
 * `if (inlineMediaMap)` guard in this file for the same parameter) — a no-op then.
 * @param {Map|null} inlineMediaMap
 * @param {Function} addSegment
 */
function drainInlineMediaAlts(inlineMediaMap, addSegment) {
  if (!inlineMediaMap || lastInlineMediaPlaceholders.length === 0) return;
  for (const placeholder of lastInlineMediaPlaceholders) {
    const media = inlineMediaMap.get(placeholder);
    if (!media || media.alt !== undefined || !media.altText) continue; // already drained, or nothing to emit
    const segId = addSegment('alt', media.altText, altElementId(media.id, media.mediaIndex));
    media.alt = segId ? { segmentId: segId, text: media.altText } : undefined;
  }
  lastInlineMediaPlaceholders = [];
}

/**
 * §C81 Task 10 (reworked after review). Some `<media>` are reached by TWO
 * independent structural walks — a `<list>` nested in a `<para>` inside
 * `<example>`; a `<figure>` nested in a `<para>` anywhere — and each walk
 * creates its OWN `alt` segment for the identical physical element. Which
 * copy `cnxml-inject.js` actually RENDERS is not predictable from extraction
 * alone: its exercise/note builders flatten a nested list into the enclosing
 * para and render THAT copy, while the separately-built `processList` segment
 * sits on a path the injector never reaches for that shape — the opposite of
 * what a naive "the structural walk owns it" rule would assume. So this does
 * NOT try to guess which copy survives at capture time; it runs once, after
 * every walk has already created its own segment normally, and MERGES true
 * duplicates: keep exactly one alt SEGMENT, repoint every structural
 * reference (a figure's `media.alt`, a standalone `media` node's `alt`, an
 * `inlineMedia[]` entry's `alt`) that pointed at a removed duplicate to the
 * survivor's id instead. Whichever entry the injector resolves, it now
 * resolves to the SAME translated segment — so this can never turn "English
 * fallback" into "no alt attribute at all", the failure an earlier,
 * suppress-at-capture version of this fix produced (measured: 14 alt
 * attributes lost across 5 physics/biology modules outside the two books
 * this branch's own corpus tests cover).
 *
 * Two duplicate signatures, both PROVABLY safe (never merges unrelated
 * content):
 *  - Literal id collision: `altElementId()` is deterministic from the
 *    media's own `id`, so two `alt` segments sharing one id can only mean the
 *    SAME id-bearing `<media>` was captured twice — there is no other way for
 *    two segments to compute the identical id (CNXML ids are unique per
 *    document). No text comparison needed; always safe to collapse to one.
 *  - Identical alt TEXT where AT LEAST ONE side has a POSITIONALLY-numbered
 *    id (`media-N-alt` / `standalone-N-alt`, from `altElementId()`'s id-less
 *    fallback — text is the only signal once neither side's id collides
 *    literally). NOT "both sides positional": `processFigure` anchors an
 *    id-less `<media>` on `mediaAttrs.id || figure.id`, so the SAME physical
 *    duplicate can surface as a positional id from the inline capture and a
 *    figure-anchored, non-positional id (e.g. `fig-00006-alt`) from
 *    `processFigure` — see the inline comment at the implementation below for
 *    the corpus evidence. Requiring only one side positional still refuses to
 *    merge two independently, non-positionally id-anchored segments that
 *    happen to share text.
 *
 * A `<figure>` whose OWN extraction regex only reaches its first `<media>`
 * (multi-`<subfigure>` figures — processFigure's match is non-global) is
 * handled correctly for free: the uncaptured subfigure's inline alt has no
 * duplicate anywhere in the module, so it is never touched by either rule
 * and survives as its own segment — no processFigure change needed.
 *
 * @param {Array} segments - mutated in place (duplicate entries spliced out)
 * @param {Object} structure - walked and mutated in place; call AFTER
 *   `structure.inlineMedia` has been built, so its entries are reachable too
 */
function dedupeAltSegments(segments, structure) {
  const removeIdx = new Set();
  const remap = new Map(); // removed segmentId -> survivor segmentId

  // Rule 1: literal id collisions.
  const byId = new Map();
  segments.forEach((seg, idx) => {
    if (seg.type !== 'alt') return;
    if (!byId.has(seg.id)) byId.set(seg.id, []);
    byId.get(seg.id).push(idx);
  });
  for (const idxs of byId.values()) {
    if (idxs.length < 2) continue;
    for (let i = 1; i < idxs.length; i++) removeIdx.add(idxs[i]);
    // Same id already on every entry in the group — nothing to remap.
  }

  // Rule 2: identical text where AT LEAST ONE side is a positionally-numbered
  // alt id. A positional id USUALLY arises only from an id-less <media> —
  // never a literal collision (Rule 1 already covers same-id) — so its OTHER
  // copy necessarily has a DIFFERENT id. That other id is not always ALSO
  // positional: processFigure anchors on `mediaAttrs.id || figure.id`, so an
  // id-less <media> inside an id-BEARING <figure> gets a figure-anchored id
  // (e.g. `fig-00006-alt`) from processFigure while its inline-capture
  // duplicate still falls back to `media-N-alt` — two DIFFERENT id "kinds"
  // for the same physical duplicate (measured: organic's
  // m00033/m00035/m00038). Requiring only ONE side positional still guards
  // against merging two DIFFERENT id-bearing, non-positional segments that
  // coincidentally share text — genuinely different, properly-anchored
  // content is left alone.
  //
  // ⚠️ LATENT FALSE-POSITIVE SURFACE (review round 3, 2026-08-15): the regex
  // below matches on SHAPE, not on provenance, so a real, id-BEARING <media>
  // whose author-assigned id happens to look like the synthetic fallback
  // pattern also reads as "positional". Live counter-example:
  // books/edlisfraedi-2e/01-source/ch04/m42137.cnxml has
  // `<media id="media-98271" …>` — its alt id `…:alt:media-98271-alt` matches
  // this regex even though `98271` is that module's real, author-assigned id,
  // not a counter value. It does not misfire today (0 over-merges measured
  // corpus-wide: of 167 total merges, 22 are Rule 2, and for all 22 the
  // source holds exactly one physical <media> with that alt text) because a
  // false match still requires a SECOND alt segment with byte-identical text
  // — m42137 has no such duplicate. Do NOT add a gate asserting no source id
  // matches `^(media|standalone)-\d+$`: real corpus ids like `media-98271`
  // would make it fail on commit.
  const positional = /:alt:(?:media|standalone)-\d+-alt$/;
  const byText = new Map();
  segments.forEach((seg, idx) => {
    if (seg.type !== 'alt' || removeIdx.has(idx)) return;
    if (!byText.has(seg.text)) byText.set(seg.text, []);
    byText.get(seg.text).push(idx);
  });
  for (const idxs of byText.values()) {
    if (idxs.length < 2) continue;
    if (!idxs.some((i) => positional.test(segments[i].id))) continue;
    const survivorIdx = idxs[0];
    for (let i = 1; i < idxs.length; i++) {
      removeIdx.add(idxs[i]);
      remap.set(segments[idxs[i]].id, segments[survivorIdx].id);
    }
  }

  if (removeIdx.size === 0) return;

  // Remove the duplicate segments (descending order keeps earlier indices valid).
  for (const idx of [...removeIdx].sort((a, b) => b - a)) segments.splice(idx, 1);

  // Repoint every structural alt reference from a removed id to its survivor.
  // Type-agnostic on purpose: `{segmentId, text}` under an `alt` key is the
  // ONE shape used for this everywhere it appears — a figure's `media.alt`,
  // a standalone `media` node's `alt`, and an `inlineMedia[]` entry's `alt`
  // (only the last is reached via `inlineMediaMap`, not `structure.content`,
  // which is why this walks the whole structure object, not just `.content`).
  const walk = (node) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node && typeof node === 'object') {
      if (node.alt && typeof node.alt === 'object' && node.alt.segmentId) {
        if (remap.has(node.alt.segmentId)) node.alt.segmentId = remap.get(node.alt.segmentId);
      }
      for (const key of Object.keys(node)) walk(node[key]);
    }
  };
  walk(structure);
}

/**
 * Extract all segments from a CNXML document.
 * @param {string} cnxml - Raw CNXML content
 * @param {Object} options - Extraction options
 * @returns {Object} { segments, structure, equations }
 */
function extractSegments(cnxml, options = {}) {
  const verbose = options.verbose || false;
  const doc = parseCnxmlDocument(cnxml);
  const moduleId = doc.moduleId || 'unknown';

  const segments = [];
  const structure = {
    moduleId,
    title: null,
    documentClass: doc.documentClass,
    metadata: doc.metadata,
    content: [],
  };
  const equations = {};

  const counters = { segment: 0, math: 0, equation: 0, media: 0 };
  const mathMap = new Map();
  const inlineMediaMap = new Map();
  const inlineTablesMap = new Map();
  const inlineAttrsMap = {}; // segmentId → { terms: [...], footnotes: [...] }

  // Helper to add a segment
  function addSegment(type, text, elementId = null, extra = {}) {
    if (!text || !text.trim()) return null;

    counters.segment++;
    const segmentId = generateSegmentId(moduleId, type, elementId, counters.segment);

    segments.push({
      id: segmentId,
      type,
      text: text.trim(),
      ...extra,
    });

    // Capture inline attributes from the most recent extractInlineText() call
    if (lastInlineAttrs) {
      inlineAttrsMap[segmentId] = lastInlineAttrs;
      lastInlineAttrs = null;
    }

    return segmentId;
  }

  // 🔴 §C126 #4 — A SEGMENT THAT TAKES NO COUNTER SLOT. `addSegment` bumps
  // `counters.segment` for EVERY segment, keyed or not, and every id-less segment
  // after it is numbered from that counter (`auto-N`). So emitting even an
  // id-KEYED segment through `addSegment` renumbers every later positional id in
  // the module. Measured 2026-09-23 for table summaries: 5,315 chemistry
  // `entry:auto-N` ids — every one with bought MT — would have carried different
  // English under the same id, with every count still reconciling.
  //
  // This helper exists for segments ADDED to modules whose MT is already bought.
  // It REQUIRES an elementId (a positional id without a counter would collide),
  // takes no counter slot, and does NOT consume `lastInlineAttrs` — that capture
  // belongs to the most recent extractInlineText() call, i.e. to some other
  // segment. Exposed as a property of `addSegment` so it rides the existing
  // plumbing (processTopLevelContent/processSection) instead of an eighth
  // positional parameter.
  function addKeyedSegment(type, text, elementId) {
    if (!elementId) throw new Error(`addKeyedSegment(${type}): elementId is required`);
    if (!text || !text.trim()) return null;
    const segmentId = generateSegmentId(moduleId, type, elementId, null);
    segments.push({ id: segmentId, type, text: text.trim() });
    return segmentId;
  }
  addSegment.keyed = addKeyedSegment;

  // G1.12 (spec §5.1) — A SEGMENT SLOT THAT EMITS NO TEXT. Does exactly what
  // `addSegment` does except `segments.push`: the counter bump, the minted id and
  // the `lastInlineAttrs` hand-off all happen, so every later positional `auto-N`
  // id and the inline-attrs map stay byte-identical to a run that emitted the
  // segment. Used for a paragraph the walk has already emitted under the same id.
  function addSlotOnlySegment(type, text, elementId = null) {
    if (!text || !text.trim()) return null;

    counters.segment++;
    const segmentId = generateSegmentId(moduleId, type, elementId, counters.segment);

    if (lastInlineAttrs) {
      inlineAttrsMap[segmentId] = lastInlineAttrs;
      lastInlineAttrs = null;
    }

    return segmentId;
  }
  addSegment.slotOnly = addSlotOnlySegment;

  // Extract document title
  // 🔴 §C126 — RUN IT THROUGH `extractInlineText`, like every other piece of text.
  // 32 of 342 organic module titles carry `<emphasis>`/`<sub>`/`<sup>`; sending
  // the markup-stripped form would put `sp3` on the paid wire where the source
  // means `sp³`. Marker-bearing titles are the established house shape — 62
  // committed title segments already look like `Steric Effects in the
  // S[[sub:N]]2 Reaction`.
  // ⚠️ THIS REPLACES THE TEXT UNDER `auto-1` AND ADDS NO SEGMENT, so nothing
  // renumbers (§C126's ordering meta-rule: the title is the first segment
  // emitted). A fix that ADDED one would shift every later positional id.
  const titleText = doc.titleRaw
    ? extractInlineText(doc.titleRaw, mathMap, counters, inlineMediaMap, inlineTablesMap)
    : doc.title;
  const titleSegmentId = addSegment('title', titleText);
  structure.title = { segmentId: titleSegmentId, text: titleText };

  // Extract abstract/learning objectives
  if (doc.metadata.abstract) {
    const abstract = doc.metadata.abstract;
    const abstractStructure = { intro: null, items: [] };

    if (abstract.intro) {
      const introId = addSegment('abstract', abstract.intro);
      abstractStructure.intro = { segmentId: introId };
    }

    for (let i = 0; i < abstract.items.length; i++) {
      const itemId = addSegment('abstract-item', abstract.items[i], `abstract-item-${i + 1}`);
      abstractStructure.items.push({ segmentId: itemId });
    }

    structure.abstract = abstractStructure;
  }

  // Extract content — normalize self-closing paras to prevent extraction errors.
  // Self-closing <para id="..."/> causes the extraction regex to consume content
  // up to the next </para>, absorbing the following real paragraph.
  const content = doc.rawContent.replace(/<para\s+id="([^"]+)"\s*\/>/g, '<para id="$1"></para>');

  // Process sections and top-level elements in document order
  const sections = extractNestedElements(content, 'section');
  const topLevelContent = removeNestedElements(content, 'section');
  const topLevelElements = processTopLevelContent(
    topLevelContent,
    moduleId,
    addSegment,
    mathMap,
    counters,
    verbose,
    inlineMediaMap,
    inlineTablesMap
  );

  // Collect all items with positions for document order
  const itemsWithPositions = [];

  // Add sections with positions
  for (const section of sections) {
    const sectionStructure = processSection(
      section,
      moduleId,
      addSegment,
      mathMap,
      counters,
      verbose,
      inlineMediaMap,
      inlineTablesMap
    );
    const position = section.fullMatch ? content.indexOf(section.fullMatch) : 0;
    itemsWithPositions.push({ item: sectionStructure, position });
  }

  // Add top-level elements with positions
  for (const element of topLevelElements) {
    // Find position using element id
    const position = element.id ? elementIdPosition(content, element.id) : 0;
    itemsWithPositions.push({ item: element, position: position !== -1 ? position : 0 });
  }

  // Sort by position to preserve document order
  itemsWithPositions.sort((a, b) => a.position - b.position);

  // Add to structure in document order
  for (const { item } of itemsWithPositions) {
    structure.content.push(item);
  }

  // Extract glossary
  const glossaryTerms = extractGlossary(cnxml);
  if (glossaryTerms.length > 0) {
    const glossaryStructure = { type: 'glossary', items: [] };
    for (const term of glossaryTerms) {
      // Process term through extractInlineText to preserve emphasis, sub, sup.
      // Without this, terms like "heat (<emphasis>q</emphasis>)" extract as "heat (q)"
      // and the emphasis is permanently lost through the pipeline.
      const termText = term.rawTerm
        ? extractInlineText(term.rawTerm, mathMap, counters)
        : term.term;
      const termSegId = addSegment('glossary-term', termText, `${term.id}-term`);
      // Process meaning through extractInlineText to preserve emphasis, links, etc.
      const meaningText = term.rawMeaning
        ? extractInlineText(term.rawMeaning, mathMap, counters)
        : term.meaning;
      const defSegId = addSegment('glossary-def', meaningText, `${term.id}-def`);
      glossaryStructure.items.push({
        id: term.id,
        termSegmentId: termSegId,
        definitionSegmentId: defSegId,
      });
    }
    structure.glossary = glossaryStructure;
  }

  // Convert math placeholders to equations
  for (const [placeholder, value] of mathMap) {
    const match = placeholder.match(/\[\[MATH:(\d+)\]\]$/);
    if (match && typeof value === 'string') {
      const mathId = `math-${match[1]}`;
      const eqMeta = mathMap.get(`${placeholder}:equation`);
      equations[mathId] = {
        mathml: value,
        latex: convertMathMLToLatex(value),
        ...(eqMeta && { equationId: eqMeta.id, equationClass: eqMeta.class }),
      };
    }
  }

  // Extract standalone equations
  const equationElements = extractElements(content, 'equation');
  for (const eq of equationElements) {
    if (eq.id && eq.content) {
      const mathMatch = eq.content.match(/<m:math[^>]*>[\s\S]*?<\/m:math>/);
      if (mathMatch) {
        equations[eq.id] = {
          mathml: mathMatch[0],
          latex: convertMathMLToLatex(mathMatch[0]),
          isBlock: true,
        };
      }
    }
  }

  // Process embedded tables that were marked during extraction
  // These need full table processing to extract their structure
  for (const [tableId, tableData] of inlineTablesMap) {
    if (!tableData.processed) {
      // Parse the table element to extract its structure
      // §C115 — quote-aware. The corpus instance for <table> is microbiology's
      // m58798 (a withdrawn book, so no live effect today); the site is fixed
      // because the exposure is set by the CORPUS, not by the code.
      const tableAttrsMatch = tableData.fullMatch.match(new RegExp(`<table(${TAG_ATTR_SPAN})>`));
      const tableAttrs = tableAttrsMatch ? parseAttributes(tableAttrsMatch[1]) : {};

      const tableElement = {
        id: tableId,
        content: tableData.fullMatch,
        attributes: tableAttrs,
        fullMatch: tableData.fullMatch,
      };

      // Process the table using the existing processTable function
      const tableStructure = processTable(tableElement, moduleId, addSegment, mathMap, counters);

      // Store the processed structure
      inlineTablesMap.set(tableId, {
        structure: tableStructure,
        processed: true,
      });
    }
  }

  // Add inline media and tables to structure
  if (inlineMediaMap.size > 0) {
    structure.inlineMedia = Array.from(inlineMediaMap.entries()).map(([placeholder, data]) => {
      // §C81: altText/mediaIndex are working fields for drainInlineMediaAlts(),
      // not for the committed structure JSON.
      const entry = { placeholder, ...data };
      delete entry.altText;
      delete entry.mediaIndex;
      return entry;
    });
  }

  if (inlineTablesMap.size > 0) {
    structure.inlineTables = Array.from(inlineTablesMap.entries())
      .filter(([_, data]) => data.processed)
      .map(([tableId, data]) => ({
        tableId,
        structure: data.structure,
      }));
  }

  // §C81 Task 10 (reordered, §C88 Task 7 fix round 1 — review Finding 1 §5):
  // merge duplicate alt segments now that every structural walk (figure/
  // standalone media above, inline media and inline tables just above) has
  // had its own chance to create one. Must run AFTER structure.inlineMedia
  // AND structure.inlineTables are built, so their entries are reachable by
  // the walk — a Rule 2 merge that ran before structure.inlineTables was
  // attached would remap segment ids everywhere EXCEPT inside it, leaving an
  // inline table's `cell.alt.segmentId` pointing at a spliced-out segment.
  // See dedupeAltSegments()'s own comment for why this runs after rather
  // than suppressing during capture.
  dedupeAltSegments(segments, structure);

  if (verbose) {
    console.error(
      `Extracted ${segments.length} segments, ${Object.keys(equations).length} equations, ` +
        `${inlineMediaMap.size} inline media, ${inlineTablesMap.size} embedded tables`
    );
  }

  assertNoDroppedListBlocks(content, structure, segments, equations);

  return { segments, structure, equations, inlineAttrs: inlineAttrsMap };
}

/**
 * Process a section element and extract its content.
 */
function processSection(
  section,
  moduleId,
  addSegment,
  mathMap,
  counters,
  verbose,
  inlineMediaMap = null,
  inlineTablesMap = null
) {
  const sectionStructure = {
    type: 'section',
    id: section.id,
    class: section.attributes.class || null,
    title: null,
    content: [],
  };

  // Extract section title (allow inline markup like <emphasis>, <sup> inside titles)
  const titleMatch = section.content.match(/<title>([\s\S]*?)<\/title>/);
  if (titleMatch) {
    const titleText = extractInlineText(titleMatch[1], mathMap, counters);
    const titleId = addSegment('title', titleText, section.id ? `${section.id}-title` : null);
    sectionStructure.title = { segmentId: titleId, text: titleText };
  }

  // Remove title from content for further processing
  const contentWithoutTitle = section.content.replace(/<title>[\s\S]*?<\/title>/, '');

  // Collect subsections and loose content with document positions, then interleave.
  // Processing order is unchanged (sections first) so segment ids stay stable; only
  // the assembled content[] is sorted — mirrors the module level (cnxml-extract.js:497-525).
  const itemsWithPositions = [];

  // Process nested sections first (UNCHANGED processing order)
  const nestedSections = extractNestedElements(contentWithoutTitle, 'section');
  for (const nested of nestedSections) {
    const nestedStructure = processSection(
      nested,
      moduleId,
      addSegment,
      mathMap,
      counters,
      verbose,
      inlineMediaMap,
      inlineTablesMap
    );
    const position = nested.fullMatch ? contentWithoutTitle.indexOf(nested.fullMatch) : 0;
    itemsWithPositions.push({ item: nestedStructure, position: position !== -1 ? position : 0 });
  }

  // Process other content (excluding nested sections) — UNCHANGED processing order
  const contentWithoutSections = removeNestedElements(contentWithoutTitle, 'section');
  const elements = processTopLevelContent(
    contentWithoutSections,
    moduleId,
    addSegment,
    mathMap,
    counters,
    verbose,
    inlineMediaMap,
    inlineTablesMap
  );
  for (const element of elements) {
    const position = element.id ? elementIdPosition(contentWithoutTitle, element.id) : 0;
    itemsWithPositions.push({ item: element, position: position !== -1 ? position : 0 });
  }

  // Interleave by document position (the fix)
  itemsWithPositions.sort((a, b) => a.position - b.position);
  for (const { item } of itemsWithPositions) {
    sectionStructure.content.push(item);
  }

  return sectionStructure;
}

/**
 * Process top-level content elements (paragraphs, figures, examples, etc.)
 * IMPORTANT: Preserves document order by finding all elements with their positions first.
 */
function processTopLevelContent(
  content,
  moduleId,
  addSegment,
  mathMap,
  counters,
  _verbose,
  inlineMediaMap = null,
  inlineTablesMap = null
) {
  // Collect all elements with their positions in the content string
  const elementsWithPositions = [];

  // Extract container elements first (these contain other elements like paragraphs)
  const figures = extractNestedElements(content, 'figure');
  const tables = extractNestedElements(content, 'table');
  const examples = extractNestedElements(content, 'example');
  const exercises = extractNestedElements(content, 'exercise');
  const notes = extractNestedElements(content, 'note');
  // §C179 — <quote> is a block container OpenStax ships and this pipeline had no
  // case for anywhere. Its children were extracted as TOP-LEVEL paras and the
  // wrapper was dropped at inject, so the reader lost the callout and kept the
  // words. Organic is the only book in the repo that has any.
  const quotes = extractNestedElements(content, 'quote');

  // For simple elements (paras, lists, equations) - only extract those NOT inside containers
  // Remove container content to avoid extracting nested elements as top-level
  // IMPORTANT: Strip examples and exercises BEFORE notes, because examples/exercises
  // can contain nested notes. If we strip notes first, the example.fullMatch won't
  // match anymore (the note inside it was already removed from contentForSimpleElements).
  let contentForSimpleElements = content;
  for (const example of examples) {
    if (example.fullMatch) {
      contentForSimpleElements = contentForSimpleElements.replace(example.fullMatch, '');
    }
  }
  for (const exercise of exercises) {
    if (exercise.fullMatch) {
      contentForSimpleElements = contentForSimpleElements.replace(exercise.fullMatch, '');
    }
  }
  for (const note of notes) {
    if (note.fullMatch) {
      contentForSimpleElements = contentForSimpleElements.replace(note.fullMatch, '');
    }
  }
  // Same reason as notes above: processQuote owns these paras, so leaving them in
  // scope would emit each one TWICE — once inside the quote and once top-level.
  for (const quote of quotes) {
    if (quote.fullMatch) {
      contentForSimpleElements = contentForSimpleElements.replace(quote.fullMatch, '');
    }
  }
  for (const figure of figures) {
    if (figure.fullMatch) {
      contentForSimpleElements = contentForSimpleElements.replace(figure.fullMatch, '');
    }
  }
  for (const table of tables) {
    if (table.fullMatch) {
      contentForSimpleElements = contentForSimpleElements.replace(table.fullMatch, '');
    }
  }

  const lists = extractNestedElements(contentForSimpleElements, 'list');

  // Strip list content before extracting standalone media, paras, AND equations.
  // Block <media>/<para>/<equation> nested inside <list><item> are captured in-item
  // by processList() and render via their [[MEDIA:N]]/[[MATH:N]] placeholders. Without
  // stripping lists here, they are ALSO hoisted to top-level content and re-emitted
  // AFTER the list (OC-E order bug). Paras were already stripped; equations/media were
  // not — this unifies all three.
  let contentWithoutLists = contentForSimpleElements;
  for (const list of lists) {
    if (list.fullMatch) {
      contentWithoutLists = contentWithoutLists.replace(list.fullMatch, '');
    }
  }

  // Strip paras before the standalone-media scan: a <media> that is a DIRECT
  // child of a top-level <para> (no figure/list wrapper) is already reached via
  // extractInlineText's [[MEDIA:N]] path, and scanning both from the same string
  // emits it twice — a literal duplicate seg-id when the media carries an id.
  // Same idiom as the container strips above (example/exercise/note/figure/
  // table/list); <para> was the one left unstripped. The para scan itself keeps
  // reading contentWithoutLists (unstripped of paras) — only the standalone-media
  // scan is scoped narrower. (§C81 Task 10 — measured 0/166 modules across the
  // in-scope set (chemistry + the organic preview subset), so it is inert THERE
  // — but it is LIVE outside that set: it fires on all four organic-full
  // modules m00018, m00078, m00230, m00330 (organic's full book was measured
  // for the corpus-wide removal count but is not itself in §C80's scope). Kept
  // as a regression guard either way, see cnxml-extract-alt.test.js.)
  let contentWithoutParas = contentWithoutLists;
  for (const para of extractElements(contentWithoutLists, 'para')) {
    if (para.fullMatch) {
      contentWithoutParas = contentWithoutParas.replace(para.fullMatch, '');
    }
  }
  const standaloneMedia = extractNestedElements(contentWithoutParas, 'media');
  const paras = extractElements(contentWithoutLists, 'para');
  const equations = extractElements(contentWithoutLists, 'equation');

  // Add all elements with their positions
  // For elements without fullMatch, find by id attribute
  for (const para of paras) {
    const position = para.id ? elementIdPosition(content, para.id) : content.indexOf('<para');
    elementsWithPositions.push({ ...para, type: 'para', position: position !== -1 ? position : 0 });
  }

  for (const figure of figures) {
    const position = figure.fullMatch
      ? content.indexOf(figure.fullMatch)
      : elementIdPosition(content, figure.id);
    elementsWithPositions.push({
      ...figure,
      type: 'figure',
      position: position !== -1 ? position : 0,
    });
  }

  for (const table of tables) {
    const position = table.fullMatch
      ? content.indexOf(table.fullMatch)
      : elementIdPosition(content, table.id);
    elementsWithPositions.push({
      ...table,
      type: 'table',
      position: position !== -1 ? position : 0,
    });
  }

  for (const example of examples) {
    const position = example.fullMatch
      ? content.indexOf(example.fullMatch)
      : elementIdPosition(content, example.id);
    elementsWithPositions.push({
      ...example,
      type: 'example',
      position: position !== -1 ? position : 0,
    });
  }

  for (const exercise of exercises) {
    const position = exercise.fullMatch
      ? content.indexOf(exercise.fullMatch)
      : elementIdPosition(content, exercise.id);
    elementsWithPositions.push({
      ...exercise,
      type: 'exercise',
      position: position !== -1 ? position : 0,
    });
  }

  // Only add notes that are NOT inside examples or exercises
  // (notes inside examples/exercises will be processed by processExample/processExercise)
  for (const note of notes) {
    const notePosition = note.fullMatch
      ? content.indexOf(note.fullMatch)
      : elementIdPosition(content, note.id);

    // Check if this note is inside any example
    const isInsideExample = examples.some((ex) => {
      if (!ex.fullMatch || !note.fullMatch) return false;
      const exPosition = content.indexOf(ex.fullMatch);
      return notePosition >= exPosition && notePosition < exPosition + ex.fullMatch.length;
    });

    // Check if this note is inside any exercise
    const isInsideExercise = exercises.some((ex) => {
      if (!ex.fullMatch || !note.fullMatch) return false;
      const exPosition = content.indexOf(ex.fullMatch);
      return notePosition >= exPosition && notePosition < exPosition + ex.fullMatch.length;
    });

    if (!isInsideExample && !isInsideExercise) {
      elementsWithPositions.push({
        ...note,
        type: 'note',
        position: notePosition !== -1 ? notePosition : 0,
      });
    }
  }

  // 🔴 A QUOTE NESTED IN A CONTAINER IS ALREADY OWNED BY THAT CONTAINER — EMITTING
  // IT HERE TOO SHIPS THE PROSE TWICE. Measured on ch13/m00155, whose single
  // `<quote>` lives inside an `<example>`: without this guard the injected CNXML
  // carried TWO, one from the preserved example subtree and one standalone, and
  // the reader would have read Markovnikov-style callout prose twice over.
  //
  // ⚠️ IT IS ALSO WHY m00155 WAS NEVER IN THE LOST SET. The example preserves its
  // subtree verbatim, so that quote round-tripped clean the whole time while
  // ch07's two top-level ones were dropped — the population is 4 elements of
  // which 3 were lost, not 4 of 4, and a count of `<quote>` alone cannot tell
  // those apart. Same guard, same reason, as the notes loop above.
  for (const quote of quotes) {
    const position = quote.fullMatch
      ? content.indexOf(quote.fullMatch)
      : elementIdPosition(content, quote.id);
    const insideContainer = [...examples, ...exercises, ...notes].some((c) => {
      if (!c.fullMatch || !quote.fullMatch) return false;
      const start = content.indexOf(c.fullMatch);
      return position >= start && position < start + c.fullMatch.length;
    });
    if (insideContainer) continue;
    elementsWithPositions.push({
      ...quote,
      type: 'quote',
      position: position !== -1 ? position : 0,
    });
  }

  for (const eq of equations) {
    const position = eq.id ? elementIdPosition(content, eq.id) : content.indexOf('<equation');
    elementsWithPositions.push({
      ...eq,
      type: 'equation',
      position: position !== -1 ? position : 0,
    });
  }

  for (const list of lists) {
    const position = list.fullMatch
      ? content.indexOf(list.fullMatch)
      : elementIdPosition(content, list.id);
    elementsWithPositions.push({ ...list, type: 'list', position: position !== -1 ? position : 0 });
  }

  for (const media of standaloneMedia) {
    const position = media.fullMatch
      ? content.indexOf(media.fullMatch)
      : elementIdPosition(content, media.id);
    elementsWithPositions.push({
      ...media,
      type: 'media',
      position: position !== -1 ? position : 0,
    });
  }

  // Sort by position to preserve document order
  elementsWithPositions.sort((a, b) => a.position - b.position);

  // Process elements in document order
  const elements = [];
  for (const item of elementsWithPositions) {
    switch (item.type) {
      case 'para': {
        // Check if para has a title (e.g., "Check Your Learning", "Solution")
        const titleMatch = item.content.match(/^\s*<title>([\s\S]*?)<\/title>/);
        let paraTitle = null;
        let contentWithoutTitle = item.content;

        if (titleMatch) {
          // Extract and store the para title separately
          const titleText = extractInlineText(titleMatch[1], mathMap, counters).trim();
          const titleSegId = addSegment(
            'para-title',
            titleText,
            item.id ? `${item.id}-title` : null
          );
          paraTitle = { segmentId: titleSegId, text: titleText };
          // Remove title from content before extracting text
          contentWithoutTitle = item.content.replace(/^\s*<title>[\s\S]*?<\/title>\s*/, '');
        }

        const text = extractInlineText(
          contentWithoutTitle,
          mathMap,
          counters,
          inlineMediaMap,
          inlineTablesMap
        );
        if (text || paraTitle) {
          const paraElement = {
            type: 'para',
            id: item.id,
          };
          if (paraTitle) {
            paraElement.title = paraTitle;
          }
          if (text) {
            paraElement.segmentId = addSegment('para', text, item.id);
            drainInlineMediaAlts(inlineMediaMap, addSegment);
          }
          elements.push(paraElement);
        }
        break;
      }
      case 'figure': {
        const figStructure = processFigure(item, moduleId, addSegment, mathMap, counters);
        elements.push(figStructure);
        break;
      }
      case 'table': {
        // Model each table once. If this table was already captured as an inline
        // [[TABLE:]] ref inside a container (exercise/example/note process their
        // paras with inlineTablesMap on untouched content), skip the standalone
        // emission — the container owns it, in place. Containers sort before the
        // tables nested within them, so inlineTablesMap is populated by now. A
        // table NOT inline-referenced (a direct <problem>/<section> child, or a
        // list-item table — stripped before list extraction) is absent from
        // inlineTablesMap and still emits standalone, so nothing is lost. (F4)
        if (inlineTablesMap && inlineTablesMap.has(item.id)) break;
        const tableStructure = processTable(item, moduleId, addSegment, mathMap, counters);
        elements.push(tableStructure);
        break;
      }
      case 'example': {
        const exampleStructure = processExample(
          item,
          moduleId,
          addSegment,
          mathMap,
          counters,
          inlineMediaMap,
          inlineTablesMap
        );
        elements.push(exampleStructure);
        break;
      }
      case 'exercise': {
        const exerciseStructure = processExercise(
          item,
          moduleId,
          addSegment,
          mathMap,
          counters,
          inlineMediaMap,
          inlineTablesMap
        );
        elements.push(exerciseStructure);
        break;
      }
      case 'note': {
        const noteStructure = processNote(
          item,
          moduleId,
          addSegment,
          mathMap,
          counters,
          inlineMediaMap,
          inlineTablesMap
        );
        elements.push(noteStructure);
        break;
      }
      case 'quote': {
        elements.push(
          processQuote(
            item,
            moduleId,
            addSegment,
            mathMap,
            counters,
            inlineMediaMap,
            inlineTablesMap
          )
        );
        break;
      }
      case 'equation': {
        elements.push({
          type: 'equation',
          id: item.id,
          class: item.attributes.class,
        });
        break;
      }
      case 'list': {
        const listStructure = processList(
          item,
          moduleId,
          addSegment,
          mathMap,
          counters,
          inlineMediaMap,
          inlineTablesMap
        );
        elements.push(listStructure);
        break;
      }
      case 'media': {
        const mediaAttrs = item.attributes;
        const imageMatch = item.content.match(/<image[^>]*>/);
        const imageAttrs = imageMatch
          ? parseAttributes(imageMatch[0].match(/<image([^>]*)>/)[1])
          : {};
        const iframeMatch = item.content.match(/<iframe([^>]*)\/?>/);
        const iframeAttrs = iframeMatch ? parseAttributes(iframeMatch[1]) : {};
        // §C81: standalone media has neither caption nor containing paragraph,
        // so its alt segment is emitted at the media's own position — which is
        // where processTopLevelContent already is, in document order.
        //
        // 🔴 Uses its OWN counter. counters.media belongs to extractInlineText,
        // which builds the [[MEDIA:N]] placeholder embedded in paragraph text;
        // incrementing it here would renumber every later inline placeholder and
        // break the placeholder↔structure join at inject. The 'standalone' kind
        // keeps the two id namespaces from colliding at the same index.
        const altText = mediaAttrs.alt || imageAttrs.alt || '';
        counters.standaloneMedia = (counters.standaloneMedia || 0) + 1;
        const altSegId = altText
          ? addSegment(
              'alt',
              altText,
              altElementId(item.id, counters.standaloneMedia, 'standalone')
            )
          : null;
        elements.push({
          type: 'media',
          id: item.id,
          class: mediaAttrs.class || null,
          alt: altSegId ? { segmentId: altSegId, text: altText } : undefined,
          src: imageAttrs.src || '',
          embedSrc: iframeAttrs.src || '',
          width: iframeAttrs.width || '',
          height: iframeAttrs.height || '',
        });
        break;
      }
    }
  }

  return elements;
}

/**
 * The `<image>` element's attributes inside a `<media>` block.
 *
 * §C115 — QUOTE-AWARE ON PURPOSE. A bare `>` is legal inside an XML attribute value, so
 * `<image[^>]*>` can stop mid-attribute, leaving `parseAttributes` with an unterminated
 * `attr="` and yielding NO key at all — reported as success, and indistinguishable from
 * "the source had nothing there". `TAG_ATTR_SPAN` is the drop-in that respects quoting.
 *
 * ⚠️ Reads alt and src in ONE parse so the two can never disagree about which `<image>`
 * they came from.
 *
 * @param {string} mediaContent - inner text of a `<media>` element
 * @returns {Object} the image's attributes, or `{}` when it has no `<image>`
 */
const IMAGE_OPEN_TAG = new RegExp(`<image\\b(${TAG_ATTR_SPAN})\\/?>`);
function imageAttrsOf(mediaContent) {
  const m = String(mediaContent || '').match(IMAGE_OPEN_TAG);
  return m ? parseAttributes(m[1]) : {};
}

/**
 * Process a figure element.
 */
function processFigure(figure, moduleId, addSegment, mathMap, counters) {
  const figStructure = {
    type: 'figure',
    id: figure.id,
    class: figure.attributes.class,
    title: null,
    caption: null,
    media: null,
  };

  // §C155 — EXTRACT THE FIGURE'S OWN <title>. Nothing did, and renderFigure emitted
  // none either, so the text reached readers IN NO LANGUAGE — a loss, not an English
  // leak (verified on organic ch06/m00081: `MECHANISM` absent from the rendered HTML).
  // Census: 75 figures carry one — organic 69 across 56 modules, biology 6, and none
  // in chemistry, physics or microbiology. 61 of organic's are the single word
  // `MECHANISM`, OpenStax's mechanism-box heading.
  //
  // 🔴 firstDirectChildTitle, NEVER a bare /<title>…<\/title>/ on figure.content: that
  // is depth-BLIND and would claim a nested <subfigure>'s title as the figure's own.
  // §C82 L144 is the precedent — `getElementsByTagName('title')[0]` donated a
  // paragraph's sub-heading to 301 of 301 chemistry examples, and a populated slot
  // holding the WRONG text is worse than an empty one because no coverage count can
  // see it. It also handles a self-closing `<title/>` (organic carries 20), which is
  // an empty direct-child title, not the absence of one — addSegment's own emptiness
  // guard then correctly declines to emit a segment for it.
  //
  // Emitted BEFORE the caption so the segment order matches document order, which is
  // the order an editor reads them in.
  const figTitle = firstDirectChildTitle(figure.content);
  if (figTitle) {
    const titleText = extractInlineText(figTitle.inner, mathMap, counters);
    const titleId = addSegment('figure-title', titleText, figure.id ? `${figure.id}-title` : null);
    if (titleId) figStructure.title = { segmentId: titleId, text: titleText };
  }

  // Extract caption
  const captionMatch = figure.content.match(/<caption>([\s\S]*?)<\/caption>/);
  if (captionMatch) {
    const captionText = extractInlineText(captionMatch[1], mathMap, counters);
    const captionId = addSegment('caption', captionText, figure.id ? `${figure.id}-caption` : null);
    figStructure.caption = { segmentId: captionId };
  }

  // Extract media info
  //
  // §C90 — MASK XML COMMENTS FIRST. `figure.content` is raw source text, so a
  // commented-out element is still visible to a regex. `lifraen-efnafraedi`
  // ch28/m00309 opens its <media> with a dead <image>:
  //     <media alt="…">
  //     <!--<image … src="…/OChem_28_00_Retrievers.jpg"/>-->
  //     <image … src="…/OSX_OrgChem_28_00_Afghans.jpg"/>
  // so `/<image[^>]*>/` matched the DEAD one and the published page carried a
  // different photograph than the book specifies.
  //
  // 🔴 It was invisible to every count-based check: 1 media in / 1 media out,
  // 1 image in / 1 image out. A count cannot see a SUBSTITUTION, only a change
  // in quantity (§C89). Pinned by a VALUE assertion in
  // tools/__tests__/figure-image-comment-masking.test.js, whose control is the
  // mirror module ch16/m00198 — same ingredients, comment AFTER the live image,
  // i.e. correct only by luck of ordering and required to stay unchanged.
  //
  // Masking rather than offset-preserving blanking is safe here because the
  // masked text is used only to FIND the live elements and parse their
  // attributes; no source offsets are derived from it. `01-source` CNXML carries
  // no `<!-- SEG: -->` markers (those are an output artefact), so nothing
  // load-bearing is stripped.
  const figureContentLive = stripXmlComments(figure.content);
  // §C115 — QUOTE-AWARE, not `[^>]*`. A raw `>` is legal inside an attribute
  // value, and chemistry ch05/m68727's 485-character alt contains one (“Δ U > 0”)
  // while the `<` in the same sentence IS escaped. `<media[^>]*>` stopped 483
  // characters in, leaving an unterminated `alt="` — so parseAttributes found no
  // alt pair, altText fell to '', addSegment returned null, and the module emitted
  // 5 of its 6 reachable alts while the page published `alt=""`. Two symptoms, one
  // cause. ⚠️ The match COUNT is identical either way, so no tally could see it.
  const mediaMatch = figureContentLive.match(
    new RegExp(`<media${TAG_ATTR_SPAN}>([\\s\\S]*?)<\\/media>`)
  );
  if (mediaMatch) {
    const mediaAttrs = parseAttributes(
      mediaMatch[0].match(new RegExp(`<media(${TAG_ATTR_SPAN})>`))[1]
    );
    const imageMatch = mediaMatch[1].match(new RegExp(`<image${TAG_ATTR_SPAN}>`));
    if (imageMatch) {
      const imageAttrs = parseAttributes(imageMatch[0]);
      const altText = mediaAttrs.alt || imageAttrs.alt || '';
      // §C81: alt is a translatable segment, emitted AFTER the caption so a
      // reviewer has the figure's context before judging the description.
      // Anchor on the media id, else the FIGURE's id — a figure always has one,
      // so the positional fallback never fires here. (Passing a media counter
      // would be meaningless: processFigure does not increment counters.media.)
      const altSegId = altText
        ? addSegment('alt', altText, altElementId(mediaAttrs.id || figure.id, 0))
        : null;
      figStructure.media = {
        id: mediaAttrs.id,
        alt: altSegId ? { segmentId: altSegId, text: altText } : undefined,
        src: imageAttrs.src,
        mimeType: imageAttrs['mime-type'],
      };
    }
  }

  return figStructure;
}

/**
 * Process a table element.
 */
function processTable(table, moduleId, addSegment, mathMap, counters) {
  const tableStructure = {
    type: 'table',
    id: table.id,
    class: table.attributes.class,
    summary: table.attributes.summary,
    title: null,
    rows: [],
  };

  // 🔴 §C82 L143/L144 — THE TABLE'S OWN <title>, keyed on the table's own id.
  // Same shape rule as the example branch in processExample: a <title> that is
  // a direct child of the container belongs to the container.
  //
  // Measured 2026-08-31 over all 491 source modules: organic has 70 of these
  // and chemistry has ZERO, so the branch is unreachable in chemistry and that
  // book cannot regress through it. They are real prose — 70 DISTINCT values
  // ("Acidity Constants for Some Organic Compounds"), not a structural label,
  // and title != caption wherever both exist (only 2 of the 70 have a caption,
  // and those two duplicate the title byte-for-byte).
  //
  // Emitted BEFORE the rows so a reviewer reads the table's heading before
  // judging its cells, mirroring processFigure's caption-then-alt order.
  //
  // ⚠️ <title> is legal on <table> in CNXML 0.7 with the order fixed as
  // title-then-body-then-caption, so this is OpenStax's own shape and stays
  // per the clean-break rule — never "tidied away" because it looks redundant.
  const tableTitle = firstDirectChildTitle(table.content);
  if (tableTitle) {
    const titleText = extractInlineText(tableTitle.inner, mathMap, counters);
    const titleId = addSegment('table-title', titleText, table.id ? `${table.id}-title` : null);
    if (titleId) tableStructure.title = { segmentId: titleId, text: titleText };
  }

  // 🔴 §C126 #4 — THE TABLE'S `summary` IS A SEGMENT ([USER] 2026-09-22:
  // "translate it, both books"). Until now it was copied raw into the structure
  // above and never sent to the MT, so every page shipped it in English.
  //
  // ⚠️ `addSegment.keyed`, NEVER `addSegment`: chemistry's MT is already bought,
  // and a counter slot here would renumber every later `auto-N` id in the module
  // (see addKeyedSegment). Keyed on the table's own id; all 210 summary-bearing
  // tables in both kept books have one. A table with no id emits nothing rather
  // than a positional id.
  //
  // ⚠️ DECODED here, unlike the alt path. `parseAttributes` returns the value RAW,
  // and the injector treats a translation as DECODED text and escapes it on the
  // way out — so a raw `&amp;` in segment text comes back as `&amp;amp;` (the
  // alt path carries that trap; its bought EN is left alone rather than changed
  // under a stable id). This class has no bought MT, and 0 of 210 values carry
  // an entity today, so decoding costs nothing and closes the trap for it.
  //
  // Blank and whitespace-only values emit nothing (organic: 61 of 80).
  // ⚠️ The raw `summary` string stays on the structure beside the new
  // `summarySegmentId`: replacing it would mix types with the blank ones.
  const summaryText = decodeEntities(table.attributes.summary || '');
  if (summaryText.trim() && table.id && addSegment.keyed) {
    tableStructure.summarySegmentId = addSegment.keyed(
      TABLE_SUMMARY_TYPE,
      summaryText,
      tableSummaryElementId(table.id)
    );
  }

  // Process rows
  const rows = extractNestedElements(table.content, 'row');
  for (const row of rows) {
    const rowStructure = { cells: [] };
    // Expand self-closing <entry.../> so extractElements matches all entries.
    // Without this, [^>]* in the regex consumes the / from />, merging
    // two entries into one match and misaligning cell indices.
    const expandedRow = row.content.replace(/<entry([^>]*?)\/>/g, '<entry$1></entry>');
    const entries = extractElements(expandedRow, 'entry');
    for (const entry of entries) {
      // Check for para-bearing cells (entries containing one or more <para> elements)
      const cellParas = extractElements(entry.content, 'para');
      // §C85 — `>= 1`, NOT `> 1`. The two inject-side branches are not equivalent
      // in what they PRESERVE, so this predicate decides whether a cell's
      // non-para content survives:
      //
      //   cell.paras     -> buildTable starts from the ORIGINAL entry content and
      //                     replaces each <para id=…> body in place, so a sibling
      //                     <media> survives verbatim.
      //   cell.segmentId -> buildTable returns `<entry attrs>${cellText}</entry>`,
      //                     replacing the WHOLE body with one flat string. A
      //                     sibling <media> is destroyed, <para> wrapper included.
      //
      // ch03/m00032 has an entry holding one <media> and ONE <para>. One para is
      // not `> 1`, so it took the destroying branch and the image vanished
      // (36 media -> 35). §C88's rescue below could not catch it: that fires only
      // when extractInlineText returns EMPTY, and this cell's para text is
      // non-empty — so the entry looked handled while its image was discarded.
      //
      // Blast radius, measured rather than assumed: entries holding exactly one
      // <para> are 2 in lifraen-efnafraedi and 1 in efnafraedi-2e (against 2,724
      // and 5,852 holding none), and exactly ONE of those also holds a <media>.
      // Pinned by tools/__tests__/table-entry-media-preserved.test.js.
      if (cellParas.length >= 1) {
        // Para-bearing cell: extract each para as a separate segment
        const parasArray = [];
        for (const para of cellParas) {
          const text = extractInlineText(para.content, mathMap, counters);
          if (text) {
            const segId = addSegment('entry', text, para.id);
            parasArray.push({ segmentId: segId, paraId: para.id });
          }
        }
        const cell = { paras: parasArray, attributes: entry.attributes };
        // 🔴 §C85-alt — THE SIBLING `<media>`'s ALT. §C85 made this branch PRESERVE the
        // media (that is the `>= 1` predicate above); it never made it TRANSLATE it, so
        // the alt was emitted nowhere and the page published ENGLISH. The else branch
        // below has done exactly this since §C88 — the two branches simply diverged, and
        // this is the gap between them, not new behaviour.
        //
        // ⚠️ SCAN THE RESIDUE, NOT `entry.content` — `extractElements` is depth-BLIND and
        // both exclusions are load-bearing, for DIFFERENT reasons:
        //   figures — the figure path already emitted that alt under the figure's id, so
        //     including them re-emits it: translated and PAID FOR twice (§C88 measured
        //     exactly this on m00046, caught only because the delta was predicted).
        //   paras  — `buildTable` replaces each `<para>` BODY, so a media INSIDE a para is
        //     destroyed at inject. Emitting its alt would be extract-without-reach, the
        //     §C89 class this whole area exists to prevent. Measured 0 corpus-wide today;
        //     excluded so it stays 0 by construction rather than by luck.
        const cellFigures = extractElements(entry.content, 'figure');
        const mediaScope = stripContainersByLength(entry.content, [cellFigures, cellParas]);
        for (const media of extractElements(mediaScope, 'media')) {
          // Quote-aware span (§C115) and ONE parse, so the `src` key and the `alt`
          // fallback cannot disagree about where the open tag ends.
          const imageOpen = media.content.match(new RegExp(`<image${TAG_ATTR_SPAN}\\/?>`));
          const imageAttrs = imageOpen ? parseAttributes(imageOpen[0]) : {};
          const altKey = media.id ? altElementId(media.id, 0) : altElementIdFromSrc(imageAttrs.src);
          if (!altKey) continue;
          const altText = media.attributes.alt || imageAttrs.alt || '';
          const altSegId = altText ? addSegment('alt', altText, altKey) : null;
          if (altSegId) {
            cell.alt = { segmentId: altSegId, text: altText, mediaId: media.id || null };
            // `src` is the write-back key for an id-less media, and is carried ONLY
            // then — adding it unconditionally churns tracked `02-structure/` output
            // for id-bearing media that do not need it (§C88 measured that regression).
            if (!media.id) cell.alt.src = imageAttrs.src || null;
          }
        }
        rowStructure.cells.push(cell);
      } else {
        // Single-content cell: original behavior
        const text = extractInlineText(entry.content, mathMap, counters);
        if (text) {
          const cellId = addSegment('entry', text, entry.id);
          rowStructure.cells.push({
            segmentId: cellId,
            attributes: entry.attributes,
          });
        } else {
          // §C88 — text is '' because extractInlineText (above) is called
          // without an inlineMediaMap, so a bare <media> in the cell is
          // stripped rather than placeholdered. Without this branch the
          // entry — and the media's alt with it — is discarded here: 29
          // chemistry instances.
          //
          // ⚠️ NOT wired to the addSegment('entry', …) in the multi-para
          // branch above: that branch is 0/29 for this population. Emit
          // here, where the empty single-content text is what gets thrown
          // away.
          const cell = { segmentId: null, attributes: entry.attributes };
          // 🔴 §C88 UNIT A — A FIGURE INSIDE THIS CELL ALREADY OWNS ITS MEDIA, so
          // scan only the residue. `extractElements` is depth-BLIND: it matches a
          // `<media>` anywhere in the entry, INCLUDING one wrapped in a `<figure>`,
          // and the figure path has already emitted that alt under the figure's id.
          // Before this strip, relaxing the id guard made m00046 emit the SAME alt
          // text twice — once as `fig-00004-alt` (correct) and once as
          // `OChem_04_07_004_jpg-alt` (spurious) — which would have been translated
          // and PAID FOR twice, and would have raced the figure's own write-back.
          // ⚠️ THE TOTAL IS WHAT EXPOSED IT, AND ONLY BECAUSE IT WAS PREDICTED: the
          // population is 245 by DIRECT-PARENT and 246 by ANY-DEPTH, so a corpus
          // delta of +245 instead of +244 was one too many. A per-module diff named
          // the module; a book-level count alone would have looked close enough.
          // Same class the length-descending strip below was written for.
          const cellFigures = extractElements(entry.content, 'figure');
          const cellMediaScope = cellFigures.length
            ? stripContainersByLength(entry.content, [cellFigures])
            : entry.content;
          for (const media of extractElements(cellMediaScope, 'media')) {
            // §C88 UNIT A — the id guard that used to sit here is GONE, replaced
            // by a real key. What it said: collectMediaAlts (tools/cnxml-inject.js)
            // needs a media id to write a translation back, so an id-less media
            // would be extracted, translated, PAID FOR and silently discarded
            // (§C89 recreated) — therefore leave it unextracted.
            //
            // 🔴 IT WAS SUPPRESSING TWO FAILURES WHILE DOCUMENTING ONE, which is why
            // simply deleting it was never the fix: the emit below called
            // `altElementId(media.id, 0)` with a HARDCODED index 0, so every id-less
            // media in a module would also have collided on one `media-0-alt`.
            //
            // Both are closed by keying on the image `src` (altElementIdFromSrc):
            // content-anchored, so it cannot drift the way a positional key would,
            // and an alt written to the wrong cell is SILENT — no count moves.
            // The write-back reaches these through `cell.alt`, which buildTable
            // hands to applyMediaAltString directly, so no id lookup is involved.
            //
            // Scope, measured: organic has 245 such media (0 id-bearing `<media>`
            // in the whole book — its ids sit on the FIGURE, never the MEDIA), of
            // which 244 arrive here; the 245th is in the sibling `cellParas` branch
            // and is [LEAD]-deferred to a hand fix (ledger M1). Chemistry's 29 and
            // physics's 8 are id-BEARING and are unaffected by this change.
            //
            // ⚠️ A media with no usable src still cannot be keyed, so it keeps the
            // old behaviour — unextracted rather than extracted-and-discarded.
            // Measured at 0 of 245 today; the branch is the guard's surviving half,
            // not dead code.
            // Parse the child <image>'s attributes ONCE, quote-aware (§C115), and
            // read both `src` (the key) and `alt` (the fallback text) off it. Doing
            // it in one place avoids a second `[^>]*` and keeps the two reads from
            // disagreeing about where the open tag ends.
            const imageOpen = media.content.match(new RegExp(`<image${TAG_ATTR_SPAN}\\/?>`));
            const imageAttrs = imageOpen ? parseAttributes(imageOpen[0]) : {};
            const altKey = media.id
              ? altElementId(media.id, 0)
              : altElementIdFromSrc(imageAttrs.src);
            if (!altKey) continue;
            // ⚠️ Review Finding 5 (fix round 1) — this fallback has no
            // counterpart in the string-path writer. `applyMediaAltString`
            // (tools/cnxml-inject.js) matches only `<media …>` open tags and
            // never inspects a child `<image>` tag, unlike its DOM-path twin
            // `applyMediaAltDom`, which does fall back to a child `<image>`
            // alt. So an alt living ONLY on a child `<image>` (never on the
            // `<media>` itself) is emitted here but never written back on
            // the string path this emit site feeds — same emit-without-reach
            // class as Finding 1, measured at zero instances corpus-wide.
            // Deliberately not fixed here: `applyMediaAltString` is Task 3's
            // code, outside this task's scope, and teaching it the `<image>`
            // fallback has a blast radius across every string-path
            // write-back. Logged for the register, not closed.
            const altText = media.attributes.alt || imageAttrs.alt || '';
            const altSegId = altText ? addSegment('alt', altText, altKey) : null;
            // 🔴 `mediaId` is REQUIRED here, not decorative — unlike the
            // {type:'media'} structure nodes at the other three emit sites,
            // a table cell is not itself keyed by media id, so
            // collectMediaAlts (Step 4, tools/cnxml-inject.js) needs it
            // carried explicitly: don't reconstruct a value the producer
            // already handed you, and don't couple the reader to the seg-id
            // format.
            // ⚠️ Only ONE alt survives on `cell.alt` if a cell ever holds more
            // than one alt-bearing media — and, since this loop does not
            // break, it is whichever media comes LAST in document order, not
            // the first. Measured (parsed, not grepped) across all six books:
            // 0 entries anywhere hold more than one alt-bearing media — 37
            // id-BEARING corpus-wide (29 chemistry + 8 physics) plus organic's
            // 245 id-LESS ones (§C88 Unit A), every one alone in its cell — so
            // this never fires in the current corpus. If that ever changes,
            // promote `cell.alt` to `cell.alts[]` and teach collectMediaAlts
            // (tools/cnxml-inject.js) to walk it.
            //
            // §C88 Unit A — `mediaId` is now NULLABLE. It stays the key for the
            // id-bearing population (collectMediaAlts' table branch resolves those
            // by id, unchanged). For an id-less media there is nothing to look up,
            // so buildTable passes this record to applyMediaAltString DIRECTLY;
            // `src` is carried so the writer can find the right `<media>` in a cell
            // without relying on position.
            if (altSegId) {
              cell.alt = { segmentId: altSegId, text: altText, mediaId: media.id || null };
              // ⚠️ `src` IS CARRIED ONLY FOR THE ID-LESS CASE, deliberately — it is
              // the write-back key, and an id-bearing media does not need one
              // (collectMediaAlts resolves those by id). Adding it unconditionally
              // was the first cut and it changed the structure output of two
              // chemistry appendix modules (m68866, m68867) that this change has no
              // business touching. `books/*/02-structure/` is TRACKED — 717 files —
              // so a gratuitous field is committed churn, and it widens the
              // acceptance diff from "exactly the population Unit A targets" to
              // "that plus some". The corpus byte-identity check caught it, which
              // is the argument for running one.
              if (!media.id) cell.alt.src = imageAttrs.src || null;
            }
          }
          rowStructure.cells.push(cell);
        }
      }
    }
    tableStructure.rows.push(rowStructure);
  }

  return tableStructure;
}

/**
 * §C88 — strip a set of already-extracted container elements out of `content`,
 * leaving only what belongs to none of them (used to find a container's own
 * DIRECT bare `<media>` children without double-counting media a nested walk
 * already owns).
 *
 * 🔴 ORDER IS LENGTH-DESCENDING, NOT INSERTION ORDER, AND THAT IS LOAD-BEARING.
 * A fixed sequential order (paras, then lists, then notes, ...) breaks as soon
 * as a nesting relationship runs the OTHER way: `paras = extractElements(...)`
 * is SHALLOW and matches a `<para>` anywhere in the string, including one that
 * is a note's own inner para. Stripping that para FIRST removes a byte range
 * from inside the note's span, so the note's `fullMatch` (captured against the
 * ORIGINAL string) no longer matches the mutated string — its `.replace()`
 * becomes a silent no-op, and the note's own bare media (or anything else
 * after that inner para) leaks into the residue. Confirmed on real corpus data
 * (books/efnafraedi-2e/01-source/ch07/m68740.cnxml, example fs-idp59620704):
 * a `<note>` whose FIRST child is a `<para>` and whose SECOND child is a bare
 * `<media>` — stripping paras before notes left the media reachable both via
 * processNote's own scan (correct) and via processExample's bare-media scan
 * (spurious duplicate `type:'media'` entry for the same id).
 *
 * Stripping the LARGEST fullMatch first is safe whenever the candidate spans
 * NEST or are DISJOINT, regardless of which way the nesting relationship
 * runs: removing an outer container removes everything nested inside it in
 * one shot, so a later `.replace()` for any of its descendants is a harmless
 * no-op (their fullMatch is already gone from the string). This is the same
 * "list nested inside a para" hazard the fixed PARAS-then-LISTS order was
 * written to guard — generalized so it self-corrects for a nesting shape it
 * wasn't written to expect, instead of only the one case it happened to be
 * tested against.
 *
 * ⚠️ That precondition is not guaranteed — `paras` comes from `extractElements`,
 * whose non-greedy `([\s\S]*?)</para>` truncates an outer `<para>` at the
 * FIRST inner `</para>`, so a para span and a list span can PARTIALLY OVERLAP
 * (neither nests the other, neither is disjoint from the other). Length
 * ordering guarantees nothing for a partially-overlapping pair — whichever is
 * stripped first can corrupt the other's `fullMatch` and leave it in the
 * residue as a silent no-op, the exact failure this helper exists to prevent.
 * 0 instances of this shape measured in the chemistry corpus; not fixed here,
 * since it is the same pre-existing non-greedy-para defect self-review
 * finding 3 already logged as out of scope for §C88 Tasks 5/6.
 *
 * @param {string} content - the container's raw inner CNXML
 * @param {Array<Array<{fullMatch?: string}>>} elementLists - extracted element
 *   arrays (e.g. paras, lists, notes, figures, tables) whose fullMatch spans
 *   should be removed
 * @returns {string} content with every listed element's fullMatch removed
 */
function stripContainersByLength(content, elementLists) {
  const all = elementLists
    .flat()
    .filter((el) => el && el.fullMatch)
    .sort((a, b) => b.fullMatch.length - a.fullMatch.length);
  let residue = content;
  for (const el of all) residue = residue.replace(el.fullMatch, '');
  return residue;
}

/**
 * Process an example element.
 *
 * OpenStax CNXML examples have a specific structure where:
 * - The example title is in the FIRST paragraph's <title> child
 * - Subsequent paragraphs may have section titles (Solution, Check Your Learning)
 * - All paragraphs should be included, with titles stripped from content
 */
function processExample(
  example,
  moduleId,
  addSegment,
  mathMap,
  counters,
  inlineMediaMap = null,
  inlineTablesMap = null
) {
  const exampleStructure = {
    type: 'example',
    id: example.id,
    title: null,
    content: [],
  };

  // Extract all paragraphs first to find the example title
  const paras = extractElements(example.content, 'para');
  // Ids of the paras the walk below emitted as `para` segments (G1.12, see the notes loop).
  const emittedParaIds = new Set();

  let exampleTitleFound = false;
  let donorPara = null;

  // 🔴 §C82 L143/L144 — A DIRECT-CHILD <title> IS THE EXAMPLE'S OWN TITLE, AND
  // IT OUTRANKS THE PARA-DONATION HEURISTIC BELOW. This must be tested FIRST:
  // the donor loop wins on 102 of 102 organic examples and 300 of 301 chemistry
  // ones (measured 2026-08-31 over all 491 source modules), so anything placed
  // after it is unreachable on the real corpus.
  //
  // Organic writes the real title as a direct child AND uses a para sub-heading
  // in the same example:
  //     <example id="exam-00001">
  //       <title>Predicting the Number of Bonds Formed by Atoms in Molecules</title>
  //       <para id="para-00010">How many hydrogen atoms…</para>
  //       <para id="para-00011"><title>Strategy</title> Identify the group…</para>
  // The donor loop reached para-00011 first, donated "Strategy" as the example
  // title and discarded the real one. Measured: all 102 organic `example-title`
  // segments carried just two distinct values — "Strategy" (101) and "Solution"
  // (1) — i.e. ZERO carried a real example title. ONE defect, THREE symptoms:
  // the real title dropped, the slot FABRICATED with a sub-heading, and the
  // donor para stripped of its own title (102 of organic's 203 para titles).
  //
  // ⚠️ THE FABRICATION IS THE WORSE HALF. An absent title is visible; a slot
  // holding "Strategy" reads as a correct translation in the segment editor,
  // which shows segments rather than injected CNXML (§C82 L146's third
  // category). No coverage count can see it — the slot is populated either way.
  //
  // ⚠️ Chemistry CANNOT regress through this branch, and that is structural
  // rather than lucky: chemistry has ZERO <title> elements whose parent is
  // <example> (0 of 301), so `firstDirectChildTitle` returns null on every one.
  // Pinned by tools/__tests__/container-title-corpus.test.js.
  //
  // ⚠️ Stated as a SHAPE, never as a book (L144): physics uses organic's title
  // shape with chemistry's id style, so a legacy/new book split would have
  // needed a third branch within a week.
  const directTitle = firstDirectChildTitle(example.content);
  if (directTitle) {
    const titleText = extractInlineText(directTitle.inner, mathMap, counters);
    const titleId = addSegment(
      'example-title',
      titleText,
      example.id ? `${example.id}-title` : null
    );
    // addSegment returns null for empty text; an empty <title/> must leave the
    // structure's `title` at its null sentinel rather than a broken reference.
    if (titleId) {
      exampleStructure.title = { segmentId: titleId, text: titleText };
      exampleTitleFound = true;
    }
  }

  // The example title comes from the FIRST paragraph that has a <title> child
  // Use regex that allows whitespace between para tag and title
  for (const para of paras) {
    const titleMatch = para.content.match(/^\s*<title>([\s\S]*?)<\/title>/);
    if (titleMatch && !exampleTitleFound) {
      // RC4-m68860 / M2: the donation decision is made at the FIRST
      // para-with-leading-title ONLY. A title-ONLY first para is content (a
      // heading), never a donor — donating it both fabricated an example title
      // and dropped the para. BREAK (not continue) so a LATER title+body para
      // cannot become the donor and fabricate a wrong example title; fall through
      // to the standalone-title fallback / no-title instead.
      const rest = para.content.replace(/^\s*<title>[\s\S]*?<\/title>\s*/, '');
      if (!rest.trim()) break;
      // This is the example's main title (e.g., "Measuring Heat")
      const titleText = extractInlineText(titleMatch[1], mathMap, counters);
      const titleId = addSegment(
        'example-title',
        titleText,
        example.id ? `${example.id}-title` : null
      );
      exampleStructure.title = { segmentId: titleId, text: titleText };
      exampleTitleFound = true;
      donorPara = para;
    }
  }

  // Fallback: look for standalone title element
  if (!exampleTitleFound) {
    // RC4-m68860: strip paras first so a para-nested title can't be stolen
    // as the example title (it stays with its para as a para-title).
    const contentWithoutParas = example.content.replace(/<para[^>]*>[\s\S]*?<\/para>/g, '');
    const standaloneTitle = contentWithoutParas.match(/<title>([\s\S]*?)<\/title>/);
    if (standaloneTitle) {
      const titleText = extractInlineText(standaloneTitle[1], mathMap, counters);
      const titleId = addSegment(
        'example-title',
        titleText,
        example.id ? `${example.id}-title` : null
      );
      exampleStructure.title = { segmentId: titleId, text: titleText };
    }
  }

  // Process all paragraphs
  // The donor para's title was already used as the example title, so strip it
  // Other para titles (like "Check Your Learning") should be preserved
  for (const para of paras) {
    const titleMatch = para.content.match(/^\s*<title>([\s\S]*?)<\/title>/);
    let paraTitle = null;
    let contentWithoutTitle = para.content;

    if (titleMatch) {
      if (para === donorPara) {
        // This para's title was donated as the example title — strip it
        contentWithoutTitle = para.content.replace(/^\s*<title>[\s\S]*?<\/title>\s*/, '');
      } else {
        // This is a different para with its own title (e.g., "Check Your Learning")
        // Preserve this title in the structure
        const titleText = extractInlineText(titleMatch[1], mathMap, counters).trim();
        const titleSegId = addSegment('para-title', titleText, para.id ? `${para.id}-title` : null);
        paraTitle = { segmentId: titleSegId, text: titleText };
        contentWithoutTitle = para.content.replace(/^\s*<title>[\s\S]*?<\/title>\s*/, '');
      }
    }

    const text = extractInlineText(
      contentWithoutTitle,
      mathMap,
      counters,
      inlineMediaMap,
      inlineTablesMap
    );
    if (text && text.trim()) {
      const paraSegmentId = addSegment('para', text, para.id);
      // Only paragraphs WITH an id are recorded. An id-less paragraph in a nested note would still be
      // emitted twice, under two different auto-N ids (G1.12); measured 0 such paragraphs in any book, 2026-11-12.
      if (paraSegmentId && para.id) emittedParaIds.add(para.id);
      drainInlineMediaAlts(inlineMediaMap, addSegment);
      const paraElement = {
        type: 'para',
        id: para.id,
        segmentId: paraSegmentId,
      };
      if (paraTitle) {
        paraElement.title = paraTitle;
      }
      exampleStructure.content.push(paraElement);
    } else if (paraTitle) {
      // Para has only a title, no other content
      exampleStructure.content.push({
        type: 'para',
        id: para.id,
        title: paraTitle,
      });
    }
  }

  // Process lists in example
  const lists = extractNestedElements(example.content, 'list');
  for (const list of lists) {
    const listStructure = processList(
      list,
      moduleId,
      addSegment,
      mathMap,
      counters,
      inlineMediaMap,
      inlineTablesMap
    );
    exampleStructure.content.push(listStructure);
  }

  // §C88 — bare <media> that is a DIRECT child of this example. Reached by no
  // other walk: processTopLevelContent strips example.fullMatch before its
  // standalone-media scan, and the para loop above only sees media INSIDE a
  // <para> (via extractInlineText's [[MEDIA:N]] placeholder — paired form only).
  //
  // Uses the STRIP IDIOM against a LOCAL copy so a media nested in a
  // <list>/<note>/<para>/<figure>/<table>/<exercise> is not taken twice —
  // those walks own their own copies. `example.content` itself is left
  // untouched for the loops above/below. See stripContainersByLength for why
  // the strip order is length-descending rather than a fixed sequence.
  //
  // Fix round 1 (Minor #3): EXERCISE STRIP — same reasoning as figure/table.
  // processTopLevelContent's exercise scan (`extractNestedElements(content,
  // 'exercise')`) runs on the WHOLE document with no isInsideExample/
  // isInsideNote exclusion, so an <exercise> nested here is already
  // represented at the top level via processExercise, and Task 4 emits bare-
  // media alts from its <problem>/<solution>. Without this strip a bare
  // media inside a nested exercise would double-emit here too. Latent only —
  // 0 duplicates measured in chemistry, biology, organic and microbiology.
  const exampleBareContent = stripContainersByLength(example.content, [
    paras,
    lists,
    extractNestedElements(example.content, 'note'),
    extractNestedElements(example.content, 'figure'),
    extractNestedElements(example.content, 'table'),
    extractNestedElements(example.content, 'exercise'),
  ]);
  for (const media of extractElements(exampleBareContent, 'media')) {
    // Guard on id (Controller Ruling 9): collectMediaAlts (tools/cnxml-inject.js)
    // requires el.id to write a translation back. Without this guard an id-less
    // media would take altElementId's positional fallback branch, get a segment
    // id that no inject-side lookup can ever resolve, and that segment would be
    // extracted, translated, paid for, and silently discarded — §C89 recreated.
    // Leave an id-less bare media unextracted instead.
    if (!media.id) continue;
    const altText =
      media.attributes.alt || (media.content.match(/<image[^>]*\balt="([^"]*)"/) || [])[1] || '';
    const altSegId = altText ? addSegment('alt', altText, altElementId(media.id, 0)) : null;
    exampleStructure.content.push({
      type: 'media',
      id: media.id,
      // §C88/P2 — the review panel keys on `src` AND NOTHING ELSE, so a node without it is
      // invisible to the editor however complete its alt is: translated, injected, published,
      // and unreviewable. ⚠️ GUARDED ON altSegId, never blanket-added: `take()`'s viaRank is
      // STRICTLY GREATER, so an src-bearing ALT-LESS node would win the basename and null out
      // the altSegmentId of the node that actually carries the translation.
      ...(altSegId ? { src: imageAttrsOf(media.content).src || '' } : {}),
      alt: altSegId ? { segmentId: altSegId, text: altText } : undefined,
    });
  }

  // Process equations in example
  const equations = extractElements(example.content, 'equation');
  for (const eq of equations) {
    exampleStructure.content.push({
      type: 'equation',
      id: eq.id,
    });
  }

  // Process notes within example (like Answer notes)
  const notes = extractNestedElements(example.content, 'note');
  // G1.12 (spec §5.1) — `extractNestedElements` finds a note's paras again, so a para
  // inside a nested note was already emitted by the paragraph walk above under the same
  // id. THE OWNER IS THE WALK'S EMISSION: it is the one `buildExampleDom` injects. The
  // note's repeat therefore takes its counter slot (so `auto-N`, `[[MATH:n]]` numbering
  // and inline-attrs stay byte-identical) but emits no text. Keyed on the id SET, never
  // on the type alone: a title-only para is emitted by the walk as `para-title`, not
  // `para`, so the note's `para` for that id is the only copy and must stay.
  const noteEmitter = (type, text, elementId, extra) =>
    type === 'para' && elementId && emittedParaIds.has(elementId)
      ? addSegment.slotOnly(type, text, elementId)
      : addSegment(type, text, elementId, extra);
  noteEmitter.keyed = addSegment.keyed;
  noteEmitter.slotOnly = addSegment.slotOnly;
  for (const note of notes) {
    const noteStructure = processNote(note, moduleId, noteEmitter, mathMap, counters);
    exampleStructure.content.push(noteStructure);
  }

  return exampleStructure;
}

/**
 * Return an exercise section's (`<problem>` or `<solution>`) top-level block children —
 * `<para>` and `<list>` — in document order. A `<list>` nested inside a `<para>` is NOT
 * promoted to its own block: it stays part of its parent para (the caller's para branch
 * splits it — unchanged legacy behavior). Only a `<list>` that is a SIBLING of the paras
 * (multiple-choice options in `<problem>`, answer/rationale lists in `<solution>` —
 * BIO-EX3) is returned as its own block so its items are segmented instead of dropped.
 *
 * A section with no sibling `<list>` returns exactly the paras in the same order as the
 * old `extractElements(inner, 'para')` loop, so the fix adds nothing when no sibling
 * `<list>` is present and cannot renumber a frozen module's seg-ids (chemistry: 0
 * exercise lists at all).
 *
 * @param {string} inner - raw content between the section's open/close tags
 * @returns {Array<{kind:'para'|'list'|'media', el:object}>} blocks in document order
 */
function orderedExerciseBlocks(inner) {
  const paras = extractElements(inner, 'para');
  const lists = extractNestedElements(inner, 'list');

  // Position each block by its source offset, advancing a per-array cursor so
  // identical repeated blocks resolve left-to-right. fullMatch is a verbatim slice
  // of `inner` for both extractors, so indexOf is exact.
  let pcur = 0;
  const paraSpans = paras.map((el) => {
    const start = inner.indexOf(el.fullMatch, pcur);
    pcur = start + el.fullMatch.length;
    return { el, start, end: start + el.fullMatch.length };
  });
  let lcur = 0;
  const blocks = paraSpans.map(({ el, start }) => ({ kind: 'para', el, start }));
  for (const el of lists) {
    const start = inner.indexOf(el.fullMatch, lcur);
    lcur = start + el.fullMatch.length;
    // Skip a list nested inside a para — it belongs to that para (legacy behavior).
    const nested = paraSpans.some((p) => start > p.start && start < p.end);
    if (!nested) blocks.push({ kind: 'list', el, start });
  }
  // §C88 — a bare <media> that is a SIBLING of the paras. Same nesting rule as
  // lists: a media inside a para belongs to that para (extractInlineText already
  // captures it via the [[MEDIA:N]] placeholder), so only top-level ones become
  // their own block.
  let mcur = 0;
  for (const el of extractElements(inner, 'media')) {
    const start = inner.indexOf(el.fullMatch, mcur);
    mcur = start + el.fullMatch.length;
    const nested = paraSpans.some((p) => start > p.start && start < p.end);
    if (!nested) blocks.push({ kind: 'media', el, start });
  }
  blocks.sort((a, b) => a.start - b.start);
  return blocks;
}

/**
 * Build the ordered content array for an exercise `<problem>` or `<solution>` body.
 * Shared by both so the sibling-`<list>` drop (BIO-EX3) is fixed for each identically:
 *   - `<para>` → a `segType` text segment; a `<list>` NESTED inside the para is split
 *     out (text-before/between + each nested list via processList) — the pre-existing
 *     solution-path behavior, now applied to both sections.
 *   - a SIBLING `<list>` → processList (id-less items get `${list.id}-item-N` seg-ids).
 *
 * @param {string} inner   - raw content between the section's open/close tags
 * @param {'problem'|'solution'} segType - segment type for the section's paras
 * @returns {Array<object>} structure content entries (para + list + media) in document order
 */
function emitExerciseSection(
  inner,
  segType,
  moduleId,
  addSegment,
  mathMap,
  counters,
  inlineMediaMap,
  inlineTablesMap
) {
  const content = [];
  const toList = (list) =>
    processList(list, moduleId, addSegment, mathMap, counters, inlineMediaMap, inlineTablesMap);
  const toText = (raw) =>
    extractInlineText(raw, mathMap, counters, inlineMediaMap, inlineTablesMap);

  for (const block of orderedExerciseBlocks(inner)) {
    if (block.kind === 'list') {
      content.push(toList(block.el));
      continue;
    }
    if (block.kind === 'media') {
      // §C88 — a bare <media> here is reached by NO other walk: the para branch
      // below passes `.content`, so a media block would fall through it, toText
      // would return '' and it would be dropped silently. Emit directly.
      //
      // 🔴 The structure entry is NOT optional. Emitting the alt segment without
      // one recreates §C89: extracted, translated, paid for, nowhere to land.
      const mediaEl = block.el;
      // Guard on id: collectMediaAlts (tools/cnxml-inject.js) requires el.id to
      // write a translation back. Without this guard an id-less media would take
      // altElementId's positional fallback branch, get a segment id that no
      // inject-side lookup can ever resolve, and that segment would be
      // extracted, translated, paid for, and silently discarded — §C89
      // recreated. Leave an id-less bare media unextracted instead.
      if (!mediaEl.id) continue;
      const altText =
        mediaEl.attributes.alt ||
        (mediaEl.content.match(/<image[^>]*\balt="([^"]*)"/) || [])[1] ||
        '';
      const altSegId = altText ? addSegment('alt', altText, altElementId(mediaEl.id, 0)) : null;
      content.push({
        type: 'media',
        id: mediaEl.id,
        // §C88/P2 — the review panel keys on `src` AND NOTHING ELSE, so a node without it is
        // invisible to the editor however complete its alt is: translated, injected, published,
        // and unreviewable. ⚠️ GUARDED ON altSegId, never blanket-added: `take()`'s viaRank is
        // STRICTLY GREATER, so an src-bearing ALT-LESS node would win the basename and null out
        // the altSegmentId of the node that actually carries the translation.
        ...(altSegId ? { src: imageAttrsOf(mediaEl.content).src || '' } : {}),
        alt: altSegId ? { segmentId: altSegId, text: altText } : undefined,
      });
      continue;
    }
    const para = block.el;
    // A <list> nested inside this para is split out (legacy solution behavior); use
    // extractElements (not extractNestedElements) to preserve the exact prior calls.
    const nestedLists = extractElements(para.content, 'list');
    if (nestedLists.length > 0) {
      let textContent = para.content;
      for (const nl of nestedLists) textContent = textContent.replace(nl.fullMatch, '');
      textContent = textContent.trim();
      if (textContent) {
        const text = toText(textContent);
        if (text) {
          // §C81: drain BEFORE the toList(nl) loop below — that recursion calls
          // extractInlineText again and would reset the scoped side channel first.
          const segId = addSegment(segType, text, para.id);
          drainInlineMediaAlts(inlineMediaMap, addSegment);
          content.push({
            type: 'para',
            id: para.id,
            segmentId: segId,
          });
        }
      }
      for (const nl of nestedLists) content.push(toList(nl));
    } else {
      const text = toText(para.content);
      if (text) {
        const segId = addSegment(segType, text, para.id);
        drainInlineMediaAlts(inlineMediaMap, addSegment);
        content.push({ type: 'para', id: para.id, segmentId: segId });
      }
    }
  }
  return content;
}

/**
 * Process an exercise element.
 */
function processExercise(
  exercise,
  moduleId,
  addSegment,
  mathMap,
  counters,
  inlineMediaMap = null,
  inlineTablesMap = null
) {
  const exerciseStructure = {
    type: 'exercise',
    id: exercise.id,
    problem: null,
    solution: null,
  };

  // Extract problem and solution via the shared section emitter. Both bodies now walk
  // their top-level <para> and <list> children in document order; the old code extracted
  // only <para> and silently dropped every SIBLING <list> — multiple-choice options in
  // <problem> (BIO-EX3: 208/259 biology modules) and answer/rationale lists in <solution>
  // (20 lists across 12 biology modules). See emitExerciseSection / orderedExerciseBlocks.
  const problemMatch = exercise.content.match(/<problem[^>]*>([\s\S]*?)<\/problem>/);
  if (problemMatch) {
    exerciseStructure.problem = {
      content: emitExerciseSection(
        problemMatch[1],
        'problem',
        moduleId,
        addSegment,
        mathMap,
        counters,
        inlineMediaMap,
        inlineTablesMap
      ),
    };
  }

  const solutionMatch = exercise.content.match(/<solution[^>]*>([\s\S]*?)<\/solution>/);
  if (solutionMatch) {
    exerciseStructure.solution = {
      content: emitExerciseSection(
        solutionMatch[1],
        'solution',
        moduleId,
        addSegment,
        mathMap,
        counters,
        inlineMediaMap,
        inlineTablesMap
      ),
    };
  }

  return exerciseStructure;
}

/**
 * Process a <quote> element (§C179).
 *
 * The simplest container in the corpus: every instance is block-level, wraps
 * exactly one `<para>`, and carries no title, figure, table or list — so this is
 * `processNote` with everything it does not need removed, rather than a new
 * pattern. Measured over all five books: organic 4 elements in 3 modules,
 * everyone else 0.
 *
 * ⚠️ THE PARAS MUST BE OWNED HERE OR NOWHERE — the caller strips this quote's
 * `fullMatch` from the simple-element scope for exactly that reason. CLAUDE.md's
 * container/cut rule: owner-without-cut duplicates the prose, cut-without-owner
 * deletes it, and neither is visible to a tag count.
 */
function processQuote(
  quote,
  moduleId,
  addSegment,
  mathMap,
  counters,
  inlineMediaMap = null,
  inlineTablesMap = null
) {
  const quoteStructure = {
    type: 'quote',
    id: quote.id,
    class: quote.attributes.class,
    content: [],
  };

  for (const para of extractElements(quote.content, 'para')) {
    const text = extractInlineText(
      para.content,
      mathMap,
      counters,
      inlineMediaMap,
      inlineTablesMap
    );
    if (text) {
      const segId = addSegment('para', text, para.id);
      drainInlineMediaAlts(inlineMediaMap, addSegment);
      quoteStructure.content.push({ type: 'para', id: para.id, segmentId: segId });
    }
  }

  return quoteStructure;
}

/**
 * Process a note element.
 */
function processNote(
  note,
  moduleId,
  addSegment,
  mathMap,
  counters,
  inlineMediaMap = null,
  inlineTablesMap = null
) {
  const noteStructure = {
    type: 'note',
    id: note.id,
    class: note.attributes.class,
    title: null,
    content: [],
  };

  // Extract title (allow inline markup like <emphasis>, <sup> inside titles)
  const titleMatch = note.content.match(/<title>([\s\S]*?)<\/title>/);
  if (titleMatch) {
    const titleText = extractInlineText(titleMatch[1], mathMap, counters);
    const titleId = addSegment('note-title', titleText, note.id ? `${note.id}-title` : null);
    noteStructure.title = { segmentId: titleId, text: titleText };
  }

  // Process paragraphs in note
  const paras = extractElements(note.content, 'para');
  for (const para of paras) {
    const text = extractInlineText(
      para.content,
      mathMap,
      counters,
      inlineMediaMap,
      inlineTablesMap
    );
    if (text) {
      const segId = addSegment('para', text, para.id);
      drainInlineMediaAlts(inlineMediaMap, addSegment);
      noteStructure.content.push({
        type: 'para',
        id: para.id,
        segmentId: segId,
      });
    }
  }

  // Process lists in note (e.g., check-your-understanding questions)
  const lists = extractNestedElements(note.content, 'list');
  for (const list of lists) {
    const listStructure = processList(
      list,
      moduleId,
      addSegment,
      mathMap,
      counters,
      inlineMediaMap,
      inlineTablesMap
    );
    noteStructure.content.push(listStructure);
  }

  // §C88 — bare <media> that is a direct child of this note.
  //
  // 🔴 A DIRECT addSegment, deliberately NOT routed through inlineMediaMap:
  // 9 of the 10 corpus instances are notes nested inside <example>, reached
  // through the 5-ARG processExample call at the example's notes loop, which
  // passes no inlineMediaMap at all. Routing through it would silently cover
  // 1 of 10.
  // Uses stripContainersByLength (see processExample) rather than a fixed
  // paras-then-lists order — `paras` is shallow (extractElements) and can
  // include a para nested inside a list item's wrapsPara shape, so a fixed
  // order risks the same silent-no-op corruption processExample hit for a
  // note-nested para (§C88).
  // 🔴 FIGURE/TABLE STRIP IS NOT OPTIONAL — see processExample's identical
  // comment: processTopLevelContent hoists every <figure>/<table> to a
  // top-level structure node with no isInsideExample/isInsideNote exclusion, so
  // a figure nested in this note is already represented elsewhere.
  // Fix round 1 (Minor #3): EXERCISE STRIP — same reasoning, applied to
  // <exercise>. See processExample's identical comment; latent only, 0
  // duplicates measured in chemistry, biology, organic and microbiology.
  const noteBareContent = stripContainersByLength(note.content, [
    paras,
    lists,
    extractNestedElements(note.content, 'figure'),
    extractNestedElements(note.content, 'table'),
    extractNestedElements(note.content, 'exercise'),
  ]);
  for (const media of extractElements(noteBareContent, 'media')) {
    // Guard on id (Controller Ruling 9) — see processExample's identical guard
    // for the full §C89 rationale.
    if (!media.id) continue;
    const altText =
      media.attributes.alt || (media.content.match(/<image[^>]*\balt="([^"]*)"/) || [])[1] || '';
    const altSegId = altText ? addSegment('alt', altText, altElementId(media.id, 0)) : null;
    noteStructure.content.push({
      type: 'media',
      id: media.id,
      // §C88/P2 — the review panel keys on `src` AND NOTHING ELSE, so a node without it is
      // invisible to the editor however complete its alt is: translated, injected, published,
      // and unreviewable. ⚠️ GUARDED ON altSegId, never blanket-added: `take()`'s viaRank is
      // STRICTLY GREATER, so an src-bearing ALT-LESS node would win the basename and null out
      // the altSegmentId of the node that actually carries the translation.
      ...(altSegId ? { src: imageAttrsOf(media.content).src || '' } : {}),
      alt: altSegId ? { segmentId: altSegId, text: altText } : undefined,
    });
  }

  return noteStructure;
}

/**
 * OC-E safety net: after Task 2 stops hoisting list-nested blocks to top-level
 * content, verify no such block is silently dropped. compareElementOrder ignores
 * DROPPED ids, so a drop would look green — this guard fails loud instead.
 * Throws listing any <equation>/<media> id that is inside a <list> in source but
 * will render nowhere (not a content node, no placeholder, not a blockChild).
 */
function assertNoDroppedListBlocks(cnxml, structure, segments, equations) {
  // 1. Source block ids inside any <list>…</list>. Use extractNestedElements
  // (depth-correct) rather than a hand-rolled non-greedy regex: a non-greedy
  // `<list[\s>][\s\S]*?<\/list>` match terminates at the FIRST closing </list>,
  // so a nested <list> followed by a sibling block in the SAME <item> would end
  // the match at the nested list's close and never see the sibling id — hiding
  // a genuine drop from this scan. extractNestedElements's fullMatch spans the
  // entire top-level list including all nested content, so every id is caught.
  //
  // Exclude <example>/<exercise> subtrees FIRST: their lists render via the
  // PRESERVED original CNXML (buildExampleDom/buildExerciseDom), never via a
  // top-level content node or a [[MATH:N]]/[[MEDIA:N]] placeholder, so the
  // "rendered" set built in step 2 never counts them. This mirrors
  // collectBlockEquationIds/collectBlockMediaIds in cnxml-inject.js, which
  // skip example/exercise subtrees for the identical reason. Without this
  // exclusion the guard false-positives on every exercise/example-nested list
  // block (regression found reviewing OC-E: books/edlisfraedi-2e/01-source/
  // ch04/m42076.cnxml has block <media> inside <exercise><solution><list>).
  const cnxmlForListScan = removeNestedElements(removeNestedElements(cnxml, 'example'), 'exercise');
  const listBlocks = extractNestedElements(cnxmlForListScan, 'list');
  const inListEqIds = new Set();
  const inListMediaIds = new Set();
  for (const block of listBlocks) {
    if (!block.fullMatch) continue;
    for (const mm of block.fullMatch.matchAll(/<equation\b[^>]*\bid="([^"]+)"/g))
      inListEqIds.add(mm[1]);
    for (const mm of block.fullMatch.matchAll(/<media\b[^>]*\bid="([^"]+)"/g))
      inListMediaIds.add(mm[1]);
  }
  if (inListEqIds.size === 0 && inListMediaIds.size === 0) return;

  // 2. Ids that WILL render.
  const rendered = new Set();
  // 2a. content nodes (recursively) + item blockChildren + nested-list children
  // (blockChildren: populated by Task 4 (Layer 2); harmless no-op until then)
  const walk = (nodes) => {
    for (const n of nodes || []) {
      if (n.id && (n.type === 'equation' || n.type === 'media')) rendered.add(n.id);
      // Figures are hoisted to top-level content regardless of list nesting
      // (processTopLevelContent scans the full document for <figure> before any
      // list-stripping); their media id lives at n.media.id, not n.id.
      if (n.type === 'figure' && n.media && n.media.id) rendered.add(n.media.id);
      if (n.content) walk(n.content);
      for (const it of n.items || []) {
        for (const c of it.children || []) walk([c]);
        for (const bc of it.blockChildren || []) if (bc.id) rendered.add(bc.id);
      }
    }
  };
  walk(structure.content || []);
  // 2b. equation ids referenced by [[MATH:N]] placeholders in any segment
  const segText = segments.map((s) => s.text).join('\n');
  for (const mm of segText.matchAll(/\[\[MATH:(\d+)\]\]/g)) {
    const eq = equations[`math-${mm[1]}`];
    if (eq && eq.equationId) rendered.add(eq.equationId);
  }
  // 2c. media ids referenced by [[MEDIA:N]] placeholders
  const mediaByPlaceholder = new Map(
    (structure.inlineMedia || []).map((m) => [m.placeholder, m.id])
  );
  for (const mm of segText.matchAll(/\[\[MEDIA:\d+\]\]/g)) {
    const id = mediaByPlaceholder.get(mm[0]);
    if (id) rendered.add(id);
  }

  // 3. Assert coverage.
  const missing = [
    ...[...inListEqIds].filter((id) => !rendered.has(id)),
    ...[...inListMediaIds].filter((id) => !rendered.has(id)),
  ];
  if (missing.length > 0) {
    throw new Error(
      `OC-E guard: list-nested block(s) would render nowhere (silent drop): ${missing.join(', ')}`
    );
  }
}

/**
 * Process a list element.
 */
function processList(
  list,
  moduleId,
  addSegment,
  mathMap,
  counters,
  inlineMediaMap = null,
  inlineTablesMap = null
) {
  const listStructure = {
    type: 'list',
    id: list.id,
    listType: list.attributes['list-type'] || 'bulleted',
    numberStyle: list.attributes['number-style'] || null,
    bulletStyle: list.attributes['bullet-style'] || null,
    items: [],
  };

  // Use extractNestedElements for items because items can contain nested
  // items via sublists (e.g., <item>text<list><item>...</item></list></item>).
  // The non-greedy regex in extractElements would match the inner </item> first.
  const items = extractNestedElements(list.content, 'item');
  for (let i = 0; i < items.length; i++) {
    const item = items[i];

    // Check for nested lists inside this item
    const nestedLists = extractNestedElements(item.content, 'list');

    if (nestedLists.length > 0) {
      // Split: extract text part (before/between nested lists)
      let textContent = item.content;
      for (const nl of nestedLists) {
        textContent = textContent.replace(nl.fullMatch, '');
      }
      textContent = textContent.trim();

      const text = extractInlineText(
        textContent,
        mathMap,
        counters,
        inlineMediaMap,
        inlineTablesMap
      );
      const itemSegId = text
        ? addSegment('item', text, item.id || `${list.id}-item-${i + 1}`)
        : null;
      // §C81: drain BEFORE recursing into nested lists — that recursion calls
      // extractInlineText again for each nested item and would reset the scoped
      // side channel before this item's own media got a chance to drain.
      drainInlineMediaAlts(inlineMediaMap, addSegment);

      // Recursively process nested lists
      const children = nestedLists.map((nl) =>
        processList(nl, moduleId, addSegment, mathMap, counters, inlineMediaMap, inlineTablesMap)
      );

      listStructure.items.push({
        id: item.id,
        segmentId: itemSegId,
        children,
      });
    } else {
      // Single <para> wrapping the whole item, OR a leading <para> followed by block
      // <equation>/<media> siblings (e.g. m68793 item-1) — record wrapsPara so the
      // injector reproduces the <para> element, and blockChildren so it re-emits the
      // block siblings in place (their in-item [[MATH:N]]/[[MEDIA:N]] placeholder is
      // suppressed at inject).
      //
      // BYTE-IDENTICAL SEGMENT CONSTRAINT: the segment text must match 02-mt-output
      // exactly, so extractInlineText runs on:
      //   - single-para item → the para INNER content (what the old paraWrapMatch used)
      //   - everything else (multi-child para item, multi-<para>, non-para) → the FULL
      //     item content (the old regex's `\s*$` anchor failed on all of these → full).
      // Only the new wrapsPara/blockChildren metadata is added; segment text is unchanged.
      const leadParaMatch = item.content
        .trim()
        .match(/^(<para\b[^>]*>)([\s\S]*?)<\/para>\s*([\s\S]*)$/);
      const trailing = leadParaMatch ? leadParaMatch[3].trim() : '';
      const isSingleParaItem = leadParaMatch && trailing === '';
      // Multi-child only when the trailing content is EXCLUSIVELY block equation/media
      // siblings: strip them + whitespace and require the remainder empty. This bounds
      // the metadata to precisely the "leading para + block siblings" pattern and never
      // fires for multi-<para> items or para-then-prose.
      const trailingResidue = trailing
        .replace(/<(equation|media)\b[^>]*>[\s\S]*?<\/\1>/g, '')
        .replace(/<(equation|media)\b[^>]*?\/>/g, '')
        .trim();
      const isMultiChildParaItem = leadParaMatch && trailing !== '' && trailingResidue === '';

      const innerContent = isSingleParaItem ? leadParaMatch[2] : item.content;

      const text = extractInlineText(
        innerContent,
        mathMap,
        counters,
        inlineMediaMap,
        inlineTablesMap
      );
      if (text) {
        const itemId = addSegment('item', text, item.id || `${list.id}-item-${i + 1}`);
        drainInlineMediaAlts(inlineMediaMap, addSegment);
        const itemEntry = {
          id: item.id,
          segmentId: itemId,
        };
        if (leadParaMatch && (isSingleParaItem || isMultiChildParaItem)) {
          // Extract the para's id attribute so the injector can reproduce the element
          const paraOpenTag = leadParaMatch[1];
          const paraIdMatch = paraOpenTag.match(/id="([^"]+)"/);
          itemEntry.wrapsPara = { openTag: paraOpenTag, id: paraIdMatch ? paraIdMatch[1] : null };
        }
        if (isMultiChildParaItem) {
          const blockChildren = [];
          for (const mm of trailing.matchAll(/<(equation|media)\b[^>]*\bid="([^"]+)"/g)) {
            blockChildren.push({ type: mm[1], id: mm[2] });
          }
          if (blockChildren.length > 0) itemEntry.blockChildren = blockChildren;
        }
        listStructure.items.push(itemEntry);
      }
    }
  }

  return listStructure;
}

/**
 * Remove nested elements of a given type from content.
 */
function removeNestedElements(content, tagName) {
  const openTag = new RegExp(`<${tagName}(\\s[^>]*)?>`, 'g');
  const closeTag = `</${tagName}>`;

  let result = content;
  let match;

  // Find and remove each top-level element of this type
  while ((match = openTag.exec(result)) !== null) {
    const startIdx = match.index;
    let depth = 1;
    let idx = startIdx + match[0].length;

    while (depth > 0 && idx < result.length) {
      const nextOpen = result.indexOf(`<${tagName}`, idx);
      const nextClose = result.indexOf(closeTag, idx);

      if (nextClose === -1) break;

      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        idx = nextOpen + tagName.length + 1;
      } else {
        depth--;
        if (depth === 0) {
          const endIdx = nextClose + closeTag.length;
          result = result.substring(0, startIdx) + result.substring(endIdx);
          openTag.lastIndex = startIdx;
        }
        idx = nextClose + closeTag.length;
      }
    }
  }

  return result;
}

// =====================================================================
// OUTPUT FORMATTING
// =====================================================================

/**
 * Format segments as markdown for MT.
 * @param {Array} segments - Array of segment objects
 * @returns {string} Markdown content
 */
function formatSegmentsMarkdown(segments) {
  const lines = [];

  for (const seg of segments) {
    lines.push(`<!-- SEG:${seg.id} -->`);
    lines.push(seg.text);
    lines.push('');
  }

  return lines.join('\n');
}

// =====================================================================
// FILE I/O
// =====================================================================

/**
 * Find CNXML files for a chapter.
 * @param {number} chapter - Chapter number
 * @param {string|null} moduleId - Optional specific module ID
 * @returns {Array<string>} Array of file paths
 */
function findChapterFiles(chapter, moduleId = null) {
  const chapterDirName =
    chapter === 'appendices' ? 'appendices' : `ch${String(chapter).padStart(2, '0')}`;
  const chapterDir = path.join(BOOKS_DIR, '01-source', chapterDirName);

  if (!fs.existsSync(chapterDir)) {
    throw new Error(`Chapter directory not found: ${chapterDir}`);
  }

  if (moduleId) {
    const filePath = path.join(chapterDir, `${moduleId}.cnxml`);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Module file not found: ${filePath}`);
    }
    return [filePath];
  }

  const files = fs.readdirSync(chapterDir).filter((f) => f.endsWith('.cnxml'));
  return files.map((f) => path.join(chapterDir, f)).sort();
}

/**
 * Ensure output directories exist.
 * @param {number} chapter - Chapter number
 */
function ensureOutputDirs(chapter) {
  const chapterDir =
    chapter === 'appendices' ? 'appendices' : `ch${String(chapter).padStart(2, '0')}`;
  const dirs = [
    path.join(BOOKS_DIR, '02-for-mt', chapterDir),
    path.join(BOOKS_DIR, '02-structure', chapterDir),
  ];

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Build an extraction manifest with element counts, segment IDs, and source hash.
 * This manifest serves as a reference for downstream pipeline stages to verify
 * completeness and detect source changes.
 * @param {Object} result - Extraction result { segments, structure, equations }
 * @param {string} sourceContent - Original CNXML content for hashing
 * @returns {Object} Manifest object
 */
/**
 * Build the id → English map render uses to emit `data-en` on each `<dfn>`.
 *
 * TWO POPULATIONS, TWO KEY SHAPES, ONE FLAT MAP. The key spaces are disjoint
 * (0 collisions over the whole corpus), so a single object is unambiguous:
 *   - glossary definition terms → the parent `<definition>` id, because the
 *     `<term>` child carries no id of its own (765 of 1,656 injected terms);
 *   - inline prose terms → the `<term>` id.
 *
 * ⚠️ Uses the DEPTH-AWARE scanner, never a character class: the corpus nests
 * markers two levels (`[[term:Avogadro’s number ([[i:N[[sub:A]]]])|term-00003]]`)
 * and a `[^\]]*` match truncates there — register ⑰, which put a literal
 * `[[term:` into published CNXML.
 *
 * @param {Array<{id: string, type: string, text: string}>} segments
 * @param {Object} equations - `math-N` -> { mathml }
 * @returns {Record<string, string>}
 */
function buildTermEnglish(segments, equations) {
  const out = {};
  for (const seg of segments || []) {
    if (seg.type === 'glossary-term') {
      const m = /:glossary-term:(.+)-term$/.exec(seg.id || '');
      if (m) out[m[1]] = flattenMarkersToText(seg.text, equations);
      continue;
    }
    for (const marker of scanTermMarkers(seg.text || '')) {
      if (marker.id) out[marker.id] = flattenMarkersToText(marker.body, equations);
    }
  }
  return out;
}

function buildManifest(result, sourceContent) {
  const { segments, structure, equations } = result;

  // Count element types from structure
  const elementCounts = {
    para: 0,
    section: 0,
    figure: 0,
    table: 0,
    example: 0,
    exercise: 0,
    note: 0,
    equation: 0,
    list: 0,
    media: 0,
    glossary: 0,
  };
  const elementIds = {
    figure: [],
    table: [],
    example: [],
    exercise: [],
    note: [],
    equation: [],
    section: [],
  };

  function countElements(elements) {
    for (const el of elements || []) {
      if (el.type && elementCounts[el.type] !== undefined) {
        elementCounts[el.type]++;
      }
      if (el.id && elementIds[el.type]) {
        elementIds[el.type].push(el.id);
      }
      // Recurse into nested content
      if (el.content && Array.isArray(el.content)) {
        countElements(el.content);
      }
      // Count problem/solution contents for exercises
      if (el.problem?.content) countElements(el.problem.content);
      if (el.solution?.content) countElements(el.solution.content);
    }
  }

  countElements(structure.content);

  if (structure.glossary?.items) {
    elementCounts.glossary = structure.glossary.items.length;
  }

  return {
    version: 1,
    moduleId: structure.moduleId,
    extractedAt: new Date().toISOString(),
    sourceHash: crypto.createHash('sha256').update(sourceContent).digest('hex').substring(0, 16),
    segmentCount: segments.length,
    segmentIds: segments.map((s) => s.id),
    equationCount: Object.keys(equations).length,
    equationIds: Object.keys(equations),
    elementCounts,
    elementIds,
    termEnglish: buildTermEnglish(segments, equations || {}),
  };
}

/**
 * Write extraction output files.
 * @param {Object} result - Extraction result { segments, structure, equations }
 * @param {number} chapter - Chapter number
 * @param {string} moduleId - Module ID
 * @param {string} sourceContent - Original CNXML content for manifest hashing
 */
function writeOutput(result, chapter, moduleId, sourceContent) {
  const chapterDir =
    chapter === 'appendices' ? 'appendices' : `ch${String(chapter).padStart(2, '0')}`;
  const mtDir = path.join(BOOKS_DIR, '02-for-mt', chapterDir);
  const structDir = path.join(BOOKS_DIR, '02-structure', chapterDir);
  const bookSlug = path.basename(BOOKS_DIR);

  // Write segments markdown
  const segmentsPath = path.join(mtDir, `${moduleId}-segments.en.md`);
  const segBackup = safeWrite(segmentsPath, formatSegmentsMarkdown(result.segments));
  if (segBackup) logBackup(bookSlug, chapter, 'extract', segmentsPath, segBackup);

  // Write structure JSON
  const structurePath = path.join(structDir, `${moduleId}-structure.json`);
  const structBackup = safeWrite(structurePath, JSON.stringify(result.structure, null, 2));
  if (structBackup) logBackup(bookSlug, chapter, 'extract', structurePath, structBackup);

  // Write equations JSON
  if (Object.keys(result.equations).length > 0) {
    const equationsPath = path.join(structDir, `${moduleId}-equations.json`);
    const eqBackup = safeWrite(equationsPath, JSON.stringify(result.equations, null, 2));
    if (eqBackup) logBackup(bookSlug, chapter, 'extract', equationsPath, eqBackup);
  }

  // Write inline attributes JSON (term class, footnote id, etc.)
  if (result.inlineAttrs && Object.keys(result.inlineAttrs).length > 0) {
    const inlineAttrsPath = path.join(structDir, `${moduleId}-inline-attrs.json`);
    const attrBackup = safeWrite(inlineAttrsPath, JSON.stringify(result.inlineAttrs, null, 2));
    if (attrBackup) logBackup(bookSlug, chapter, 'extract', inlineAttrsPath, attrBackup);
  }

  // Write extraction manifest
  const manifest = buildManifest(result, sourceContent);
  const manifestPath = path.join(structDir, `${moduleId}-manifest.json`);
  const manBackup = safeWrite(manifestPath, JSON.stringify(manifest, null, 2));
  if (manBackup) logBackup(bookSlug, chapter, 'extract', manifestPath, manBackup);

  return { segmentsPath, structurePath, manifestPath };
}

// =====================================================================
// MAIN
// =====================================================================

/**
 * True iff an extraction target was supplied. `--input` or `--chapter` is
 * required. NB: `== null` (not `!args.chapter`) so chapter 0 (the ch00 preface)
 * is a valid target — mirrors cnxml-inject.js:3841 / cnxml-render.js:3187.
 * @param {{input?: string, chapter?: number|string}} args
 * @returns {boolean}
 */
function hasExtractTarget(args) {
  return args.input != null || args.chapter != null;
}

/**
 * §C110 — modules whose MT output is edit-locked, reported at EXTRACTION time.
 *
 * A re-extract advances `02-for-mt`/`02-structure`, while `mtRunDecision`
 * refuses to re-translate a locked module (`locked-skip`, which `--force` does
 * NOT override), so the two halves of one module end up at different vintages.
 * `cnxml-inject` catches that two stages later and refuses the module as an
 * "incomplete injection" — a message that names the wrong cause. This is the
 * diagnostic at the point of divergence, which is the only place that can name
 * the real one.
 *
 * WARNS; NEVER REFUSES. Clearing a lock and re-extracting is a legitimate,
 * intended operation — it is exactly what the §C82 clean break does — so this
 * must not become a gate. That does not apply to a study-freeze marker (G1.7):
 * it is never cleared, and its warning says so. The hazard it exists for is a lock created *during* a
 * long run (`saveSegmentEdit` locks a module on its first edit), which no
 * amount of up-front lock-clearing can prevent.
 *
 * @param {string} bookDir - the book's directory, e.g. `books/efnafraedi-2e`
 * @param {number|'appendices'} chapter - both `-1` and `'appendices'` mean appendices
 * @param {string[]} moduleIds - modules this run extracted
 * @returns {{locked: string[], frozen: string[], editLocked: string[], warnings: string[], summary: string|null}}
 */
function mtLockWarnings(bookDir, chapter, moduleIds) {
  // Appendices are the -1 sentinel and are NOT `ch-1` (CLAUDE.md § Directory
  // Structure). Getting this wrong makes the check silently never fire there.
  const chDir =
    chapter === 'appendices' || chapter === -1
      ? 'appendices'
      : `ch${String(chapter).padStart(2, '0')}`;
  const mtPath = (moduleId) =>
    path.join(bookDir, '02-mt-output', chDir, `${moduleId}-segments.is.md`);
  const locked = moduleIds.filter((moduleId) => isMtLocked(mtPath(moduleId)));
  // G1.7: a study-freeze marker is not an editing lock. It is never cleared (that breaks the
  // study), so its wording differs and its advice is the opposite. The verdict never exposes
  // the marker's body. This function compares no bytes, so for a frozen unit it says only that
  // the unit was re-extracted and MAY have changed, and names the test that tells: a fresh
  // extraction of every frozen unit is step 2's landing condition, where nothing should change.
  const frozen = locked.filter((m) => freezeLockState(mtPath(m)) === 'freeze');
  const editLocked = locked.filter((m) => !frozen.includes(m));
  const warnings = locked.map((moduleId) =>
    frozen.includes(moduleId)
      ? `  ⚠ ${moduleId}: MT output is held by the study freeze (G1.7). This unit was ` +
        `re-extracted, which may have changed its 02-for-mt; the frozen English must not change ` +
        `during the study, and api-translate will refuse this module (--force does NOT override).`
      : `  ⚠ ${moduleId}: MT output is EDIT-LOCKED. This extraction advanced 02-for-mt, but ` +
        `api-translate will return locked-skip (--force does NOT override), leaving 02-mt-output ` +
        `at the older vintage. Inject will then refuse this module as "incomplete injection".`
  );
  // Said of edit-locked modules only (a frozen unit's 02-for-mt may not have changed at all);
  // in the head when they are all edit-locked, so that wording stays as it was.
  const newer = 'Their 02-for-mt is now newer than their 02-mt-output.';
  const groups = [];
  if (frozen.length > 0) {
    const forMt = `books/${path.basename(bookDir)}/02-for-mt`;
    groups.push(
      `${frozen.length} held by the study freeze (G1.7) — ${frozen.join(', ')}. Their ` +
        `02-for-mt may have changed. Do NOT clear the freeze marker. To tell, run ` +
        `\`git status --porcelain ${forMt}\` from the repository root: empty means nothing ` +
        `changed and there is nothing to do; otherwise restore the previous extraction (the ` +
        `frozen English must not change during the study; a deliberate change is a re-cut, the ` +
        `project lead's decision). Once a freeze manifest exists, \`node ` +
        `server/scripts/study-freeze.js check\` is the authoritative test (git status compares ` +
        `against HEAD, not the frozen state).`
    );
  }
  if (editLocked.length > 0) {
    groups.push(
      `${editLocked.length} with editing started — ${editLocked.join(', ')}.` +
        (frozen.length > 0 ? ` ${newer}` : '') +
        ` Clear the lock and re-run api-translate, or restore the previous extraction.`
    );
  }
  const head = `⚠ §C110: ${locked.length} module(s) extracted with a LOCKED MT output.`;
  const summary =
    locked.length === 0
      ? null
      : [head, frozen.length === 0 ? newer : null, ...groups].filter(Boolean).join(' ');
  return { locked, frozen, editLocked, warnings, summary };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  BOOKS_DIR = `books/${args.book}`;

  if (args.help) {
    printHelp();
    process.exit(0);
  }
  requireBook(args);

  if (!hasExtractTarget(args)) {
    console.error('Error: Either --input or --chapter is required');
    printHelp();
    process.exit(1);
  }

  try {
    let files;
    let chapter;

    if (args.input) {
      // Validate input path is within the project directory
      const resolvedInput = path.resolve(args.input);
      const projectRoot = path.resolve(path.join(BOOKS_DIR, '..', '..'));
      if (!resolvedInput.startsWith(projectRoot + path.sep) && resolvedInput !== projectRoot) {
        console.error(`Error: --input path must be within the project directory`);
        process.exit(1);
      }
      files = [args.input];
      // Try to extract chapter from path
      const chapterMatch = args.input.match(/ch(\d+)/);
      chapter = chapterMatch ? parseInt(chapterMatch[1], 10) : 0;
    } else {
      chapter = args.chapter;
      files = findChapterFiles(chapter, args.module);
    }

    ensureOutputDirs(chapter);

    // Build canonical module ordering map for sectionOrder
    // When processing a chapter, getChapterModules gives the correct order
    let moduleOrderMap = null;
    if (args.chapter) {
      const orderedModules = getChapterModules(args.chapter, args.book);
      moduleOrderMap = new Map();
      orderedModules.forEach((mod, index) => {
        moduleOrderMap.set(mod.moduleId, index);
      });
    }

    const extractedModuleIds = [];

    for (const file of files) {
      if (args.verbose) {
        console.error(`Processing: ${file}`);
      }

      const cnxml = fs.readFileSync(file, 'utf-8');
      const result = extractSegments(cnxml, { verbose: args.verbose });

      const moduleId = result.structure.moduleId;

      // Add sectionOrder from canonical module ordering
      if (moduleOrderMap && moduleOrderMap.has(moduleId)) {
        result.structure.sectionOrder = moduleOrderMap.get(moduleId);
      } else {
        result.structure.sectionOrder = null;
      }

      const output = writeOutput(result, chapter, moduleId, cnxml);

      console.log(
        `${moduleId}: ${result.segments.length} segments, ${Object.keys(result.equations).length} equations extracted`
      );
      console.log(`  → ${output.segmentsPath}`);
      console.log(`  → ${output.structurePath}`);
      console.log(`  → ${output.manifestPath}`);
      extractedModuleIds.push(moduleId);
    }

    // Extract chapter title from collection-order.json as a translatable segment
    if (args.chapter && args.chapter !== 'appendices') {
      const collectionPath = path.join(BOOKS_DIR, '01-source', 'collection-order.json');
      if (fs.existsSync(collectionPath)) {
        const collection = JSON.parse(fs.readFileSync(collectionPath, 'utf-8'));
        const chapterData = collection.chapters.find((ch) => ch.chapter === args.chapter);
        if (chapterData) {
          const chapterDir = `ch${String(args.chapter).padStart(2, '0')}`;
          const segPath = path.join(
            BOOKS_DIR,
            '02-for-mt',
            chapterDir,
            'chapter-metadata-segments.en.md'
          );
          const content = `<!-- SEG:chapter:title:${chapterDir} -->\n${chapterData.title}\n`;
          fs.writeFileSync(segPath, content, 'utf-8');
          console.log(`Chapter title: Extracted "${chapterData.title}"`);
          console.log(`  → ${segPath}`);
          // The chapter-title leg writes chapter-metadata-segments.en.md on
          // every run, and a lock can sit on its MT sibling exactly as on a
          // module's (efnafraedi-2e ch05 has one today), so it diverges the
          // same way and must be checked the same way.
          extractedModuleIds.push('chapter-metadata');
        }
      }
    }

    // §C110 — name the divergence HERE, at the point where its cause is still
    // knowable; inject reports it two stages later under the wrong name. Runs
    // after the chapter-title leg so it covers that id too. WARN ONLY:
    // re-extracting a cleared-lock module is the intended §C82 operation.
    const mtLocks = mtLockWarnings(BOOKS_DIR, chapter, extractedModuleIds);
    for (const w of mtLocks.warnings) console.warn(w);
    if (mtLocks.summary) console.warn(`\n${mtLocks.summary}`);
  } catch (error) {
    console.error('Error:', error.message);
    if (args.verbose) {
      console.error(error.stack);
    }
    process.exit(1);
  }
}

// Only run main when executed directly (not imported for testing)
import { fileURLToPath } from 'url';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}

export {
  generateSegmentId,
  extractInlineText,
  extractSegments,
  formatSegmentsMarkdown,
  elementIdPosition,
  assertNoDroppedListBlocks,
  hasExtractTarget,
  mtLockWarnings,
  // Test seam: buildManifest is internal, but its `termEnglish` map is a
  // contract with cnxml-render.js and must be testable without writing to books/.
  buildManifest as buildManifestForTest,
  buildTermEnglish,
};

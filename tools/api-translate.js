#!/usr/bin/env node

/**
 * api-translate.js — Automated MT via Málstaður API
 *
 * Translates English segment files to Icelandic using the Miðeind Málstaður
 * API. Sends whole module files directly — no protection or splitting needed.
 * Part of the Extract-Inject-Render pipeline.
 *
 * Usage:
 *   node tools/api-translate.js --book <slug> --chapter <num> [--module <id>]
 *   node tools/api-translate.js --book <slug>
 *   node tools/api-translate.js --book <slug> --dry-run
 *
 * Options:
 *   --book <slug>       Book slug (default: efnafraedi-2e)
 *   --chapter <num>     Chapter number (omit for whole book)
 *   --module <id>       Single module ID (requires --chapter)
 *   --force             Overwrite existing output files
 *   --top-up            Buy only the segments an existing IS lacks; splice them in (§C183)
 *   --rerequest <ids>   Re-request named segments that came back untranslated; write the
 *                       accepted answers to layer 1s (02-mt-selected/) only (plan 10-10 §2.3).
 *                       Not with --force, --top-up or --june-wire.
 *   --dry-run, -n       Show what would be translated + cost estimate
 *   --no-glossary       Don't send glossary terms with requests
 *   --glossary-only <a,b>  Send ONLY these approved headwords; refuses if any is
 *                       missing. Not with --no-glossary.
 *   --full-glossary     Send the whole approved glossary (the old silent default).
 *                       A live run refuses unless exactly one of these three arms
 *                       is given — see resolveGlossaryArm.
 *   --june-wire         With --full-glossary only: send it by June's rules (D11). See
 *                       formatGlossaryJune / filterGlossaryForTextJune.
 *   --rate-delay <ms>   Delay between API calls (default: 500)
 *   -v, --verbose       Detailed progress output
 *   -h, --help          Show this help
 *
 * Environment:
 *   MALSTADUR_API_KEY   API key from Miðeind (or set in .env file)
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import {
  parseArgs,
  BOOK_OPTION,
  CHAPTER_OPTION,
  MODULE_OPTION,
  requireBook,
} from './lib/parseArgs.js';
import { createClient, formatGlossary, estimateIsk } from './lib/malstadur-api.js';
import { bookToDomain } from './lib/book-rendering-config.js';
import { writeProvenance, writeProvenancePayload, readProvenance } from './lib/provenance.js';
import { buildRunRecord, glossaryContentHash, usageUnits } from './lib/run-record.js';
import {
  greekConservationBySegment,
  segmentIdSetDelta,
  truncationSuspectsBySegment,
} from './lib/mt-output-guards.js';
import { planTopUp, spliceTopUp } from './lib/mt-top-up.js';
import {
  MAX_ATTEMPTS,
  REREQUEST_RULE,
  parseRerequestIds,
  planRerequest,
  classifyAttempt,
} from './lib/mt-rerequest.js';
import { makeGit, resolveCommit, filesAtCommitProblems } from './ai-review/provenance.js';
import {
  LAYER_DIRS,
  REREQUEST_SCHEMA,
  readBase,
  readSelectedKeys,
  readRerequestOutcomes,
  writeSelectedOverlay,
  appendRerequestLog,
} from './lib/mt-layers.js';
import { isMtLocked, freezeLockState, mtLockPathFor } from './lib/mt-lock.cjs';
import segMarkers from './lib/seg-markers.cjs';
const { parseSegmentRecords } = segMarkers;

// ─── Configuration ──────────────────────────────────────────────────

let BOOKS_DIR = 'books/efnafraedi-2e';

// ─── Unicode Normalization ──────────────────────────────────────────

const SUBSCRIPT_MAP = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  '₊': '+',
  '₋': '-',
  '₌': '=',
  '₍': '(',
  '₎': ')',
};

const SUPERSCRIPT_MAP = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
  '⁼': '=',
  '⁽': '(',
  '⁾': ')',
};

const SUB_CHARS = Object.keys(SUBSCRIPT_MAP).join('');
const SUP_CHARS = Object.keys(SUPERSCRIPT_MAP).join('');

const SUB_REGEX = new RegExp(`[${SUB_CHARS}]+`, 'g');
const SUP_REGEX = new RegExp(`[${SUP_CHARS}]+`, 'g');

/**
 * Convert Unicode subscript/superscript characters to ~N~ / ^N^ markdown format.
 * Groups consecutive characters: ₁₂₃ → ~123~
 */
export function normalizeUnicode(text) {
  let result = text.replace(SUB_REGEX, (match) => {
    const converted = [...match].map((ch) => SUBSCRIPT_MAP[ch]).join('');
    return `~${converted}~`;
  });
  result = result.replace(SUP_REGEX, (match) => {
    const converted = [...match].map((ch) => SUPERSCRIPT_MAP[ch]).join('');
    return `^${converted}^`;
  });
  return result;
}

// Match C0 control characters except the three valid in text: tab, LF, CR.
const CONTROL_CHAR_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;

/**
 * Fail loud if the MT API response contains C0 control characters.
 *
 * The Málstaður API has been observed corrupting the degree sign (U+00B0) into
 * a NUL byte (sometimes NUL + literal "b0"). NUL and other C0 control chars are
 * invalid in XML 1.0 / HTML and silently corrupt content three pipeline stages
 * downstream (inject → render → publication). Catching it here, at the producer
 * boundary, surfaces the problem at the MT stage instead of in published HTML.
 *
 * @param {string} text - The text to check (an API response chunk).
 * @param {string} label - A module/chunk label for the error message.
 * @returns {string} The same text, unchanged, when it is clean.
 * @throws {Error} When `text` contains any C0 control char other than tab/LF/CR.
 */
export function assertNoControlChars(text, label) {
  const matches = text.match(CONTROL_CHAR_REGEX);
  if (matches) {
    const codes = [...new Set(matches)]
      .map((ch) => `0x${ch.charCodeAt(0).toString(16).padStart(2, '0')}`)
      .join(', ');
    throw new Error(
      `${label}: MT API returned ${matches.length} C0 control char(s) [${codes}]. ` +
        `These are invalid in XML/HTML and corrupt content downstream ` +
        `(e.g. the degree sign U+00B0 has been seen mangled to NUL). ` +
        `Refusing to write corrupted output.`
    );
  }
  return text;
}

// ─── SEG Tag Repair ─────────────────────────────────────────────────

/**
 * The non-digit skeleton of a SEG id: every digit run removed.
 * `m68863:alt:fs-idm364999968-alt` → `m:alt:fs-idm-alt`.
 *
 * §C174's damage class rewrites DIGITS inside an id and nothing else, so an
 * equal skeleton is what separates "the same id, damaged" from "a different id".
 * Without it, ordinal alignment alone would license overwriting any unmatched
 * tag with whatever sat at that position — a guess, not a repair.
 */
function segIdSkeleton(id) {
  return id.replace(/\d+/g, '');
}

/**
 * Strategy 3's precompute (§C174): map output tag INDEX → correct input id.
 * Returns `null` — repair nothing — unless every precondition holds.
 *
 * 🔑 THE CORPUS MEASUREMENT THAT LICENSES REPAIRING BY POSITION (2026-09-22,
 * `test-results/c174-segid-digit-rewrite-2026-09-22/`): over all 207 EN/IS
 * pairs, **0** reorder their matched ids — 192 id sequences are byte-identical
 * and 198 count-equal — and all 6 known corruptions sit at the SAME ordinal
 * position on both sides. Order preservation is measured, not assumed.
 *
 * ⚠️ FAIL-CLOSED. Attaching a translation to the WRONG element is worse than
 * the defect it repairs and is invisible to every count-based gate, so any
 * doubt refuses the whole file rather than repairing part of it.
 */
function buildOrdinalRepairMap(input, output, inputTags) {
  const inIds = [...input.matchAll(/<!-- SEG:(\S+?) -->/g)].map((m) => m[1]);
  const outIds = [...output.matchAll(/<!-- SEG:(\S+?) -->/g)].map((m) => m[1]);
  // Unequal counts mean position carries no information at all.
  if (inIds.length === 0 || inIds.length !== outIds.length) return null;

  const outSet = new Set(outIds);
  const fix = new Map();
  for (let i = 0; i < inIds.length; i++) {
    if (inIds[i] === outIds[i]) continue;
    // A REORDER, not a corruption: the id is intact, it simply moved. Position
    // is then a lie and repairing by it would mis-attach every moved segment.
    if (inputTags.has(outIds[i]) || outSet.has(inIds[i])) return null;
    // 🔴 THE MODULE ID MUST BE IDENTICAL. Strategy 3 owns ELEMENT-id damage;
    // module-id damage belongs to strategies 1 and 2, and F23 deliberately caps
    // how far those may reach. Without this the skeleton test alone would
    // "repair" `m68664:para:1` → `m99999:para:1` and `m68667:…` → `m6:…`,
    // re-opening exactly the mis-repair F23 exists to prevent — both are pinned
    // in this file's tests and both caught it.
    const inMod = inIds[i].indexOf(':');
    const outMod = outIds[i].indexOf(':');
    if (inMod < 1 || outMod < 1) return null;
    if (inIds[i].slice(0, inMod) !== outIds[i].slice(0, outMod)) return null;
    // Not §C174's class — refuse rather than guess.
    if (segIdSkeleton(inIds[i]) !== segIdSkeleton(outIds[i])) return null;
    fix.set(i, inIds[i]);
  }
  return fix.size > 0 ? fix : null;
}

/**
 * Repair SEG tags corrupted by the MT API.
 * The API occasionally inserts hyphens in numeric module IDs
 * (e.g., m68683 → m6-8683), and occasionally rewrites digits INSIDE the element
 * id (§C174), which strategies 1 and 2 structurally cannot reach because both
 * key on an intact suffix.
 */
export function repairSegTags(input, output) {
  // Build set of valid SEG tag IDs from input
  const inputTags = new Set();
  for (const match of input.matchAll(/<!-- SEG:(\S+?) -->/g)) {
    inputTags.add(match[1]);
  }

  // Build a map of suffix → full tag ID for fuzzy matching.
  // The suffix is everything after the module ID (e.g., ":para:fs-idp123")
  const suffixMap = new Map();
  for (const tag of inputTags) {
    const colonIdx = tag.indexOf(':');
    if (colonIdx > 0) {
      const suffix = tag.substring(colonIdx); // e.g., ":para:fs-idp123"
      suffixMap.set(suffix, tag);
    }
  }

  // §C174, strategy 3 — computed once over the whole pair, because unlike
  // strategies 1 and 2 it needs to know where every OTHER tag sits.
  const ordinalFix = buildOrdinalRepairMap(input, output, inputTags);
  let outIndex = -1;

  return output.replace(/<!-- SEG:(\S+?) -->/g, (fullMatch, tagId) => {
    outIndex++;
    if (inputTags.has(tagId)) return fullMatch;

    // Strategy 1: Remove hyphens from module ID (e.g., m6-8683 → m68683)
    const cleaned = tagId.replace(/^(m)([0-9-]+?)(:.*)$/, (_, prefix, digits, rest) => {
      return `${prefix}${digits.replace(/-/g, '')}${rest}`;
    });
    if (inputTags.has(cleaned)) {
      return `<!-- SEG:${cleaned} -->`;
    }

    // Strategy 2: Match by suffix — handles character insertion/mutation in module ID
    // (e.g., m6e68667:para:X → m68667:para:X when :para:X is unique in input)
    // Only applies when the corrupted module ID shares most digits with the original
    const colonIdx = tagId.indexOf(':');
    if (colonIdx > 0) {
      const suffix = tagId.substring(colonIdx);
      const match = suffixMap.get(suffix);
      if (match) {
        const corruptedMod = tagId.substring(0, colonIdx);
        const originalMod = match.substring(0, match.indexOf(':'));
        // Extract digits from both and require ≥80% overlap
        const corruptedDigits = corruptedMod.replace(/\D/g, '');
        const originalDigits = originalMod.replace(/\D/g, '');
        // Require a substring relationship AND ≥80% digit-length overlap, so a
        // coincidental single-digit match (e.g. "6" inside "68667") doesn't
        // mis-repair a tag to an unrelated module (F23).
        const shorter = Math.min(corruptedDigits.length, originalDigits.length);
        const longer = Math.max(corruptedDigits.length, originalDigits.length);
        if (
          originalDigits.length > 0 &&
          (corruptedDigits.includes(originalDigits) || originalDigits.includes(corruptedDigits)) &&
          longer > 0 &&
          shorter / longer >= 0.8
        ) {
          return `<!-- SEG:${match} -->`;
        }
      }
    }

    // Strategy 3 (§C174): the id's DIGITS were rewritten, so neither the
    // de-hyphenate nor the suffix lookup above can see it. Repair by ordinal
    // position — but only under the preconditions checked in
    // `buildOrdinalRepairMap`, which refuses the whole file on any doubt.
    const byOrdinal = ordinalFix && ordinalFix.get(outIndex);
    if (byOrdinal) return `<!-- SEG:${byOrdinal} -->`;

    return fullMatch;
  });
}

// ─── .env Loading ───────────────────────────────────────────────────

/**
 * Parse a .env file into a key-value object.
 * Skips comments (#) and empty lines. Strips surrounding quotes.
 */
export function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const content = fs.readFileSync(envPath, 'utf8');
  const vars = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    // Strip surrounding quotes
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

// ─── Module Discovery ───────────────────────────────────────────────

/**
 * Find translatable .en.md module files in a directory.
 * Excludes split files like (b).en.md — those are artifacts of the web UI workflow.
 */
export function discoverModules(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.match(/^m\d+-segments\.en\.md$/))
    .sort();
  return files.map((f) => {
    const moduleId = f.match(/^(m\d+)-/)[1];
    return { moduleId, filename: f, path: path.join(dir, f) };
  });
}

/**
 * Exercise segments (item 9/D3): one optional exercises-segments.en.md per
 * chapter dir, produced by exercise-extract.js. Discovered explicitly —
 * discoverModules' m\d+ regex is load-bearing for module identity and must
 * not loosen.
 */
export function discoverExercisesFile(dir) {
  const filename = 'exercises-segments.en.md';
  const p = path.join(dir, filename);
  if (!fs.existsSync(p)) return null;
  return { moduleId: 'exercises', filename, path: p };
}

// ─── Validation ─────────────────────────────────────────────────────

/**
 * Validate that input and output have the same number of SEG markers.
 * Returns false if the API truncated or corrupted the output.
 */
export function validateMarkers(input, output) {
  const inputCount = (input.match(/<!-- SEG:/g) || []).length;
  const outputCount = (output.match(/<!-- SEG:/g) || []).length;
  return inputCount === outputCount;
}

/**
 * Count SEG markers that are not at the start of a line ("inline" markers).
 *
 * The Málstaður API occasionally eats the newline before a marker, gluing a
 * segment's translated text to the following marker, e.g.
 *   Some title<!-- SEG:…:para:… -->
 * The marker count is unchanged, so validateMarkers() passes — but downstream
 * line-based consumers then drop the preceding segment. This counts how many
 * markers are mis-positioned so the condition can be detected, not just fixed.
 *
 * @param {string} text
 * @returns {number} number of markers preceded by non-newline content
 */
export function countInlineMarkers(text) {
  const matches = text.match(/[^\n][ \t]*<!--\s*SEG:/g) || [];
  return matches.length;
}

/** The inline bracket marker types that ride through the MT API as `[[<type>:…]]`. */
export const BRACKET_MARKER_TYPES = [
  'i',
  'b',
  'sub',
  'sup',
  'u',
  'em',
  'link',
  'xref',
  'docref',
  'term',
  'fn',
  // `<span class="…">` — organic's red/cyan/magenta reaction colouring, emitted
  // by cnxml-extract.js as `[[span:text|class]]` (§C118 ①). ⚠️ ITS ABSENCE HERE
  // WAS THE FOURTH SITE OF THAT FIX, AND THE ONLY ONE ON THE LEG THAT COSTS
  // MONEY: unwrapInventedMarkers read every real span marker as one the MT had
  // invented around a glossary word and stripped it, writing the CLASS NAME into
  // the Icelandic as prose — `([[span:X|magenta-text]]=F…)` became
  // `(X|magenta-text=F…)`. Nothing was narrowed; the pipeline WIDENED underneath
  // this list, which is the same failure and has no diff to notice. Membership
  // here ALSO gives bracketMarkerDelta a column for span, without which the
  // marker-conservation check was blind to the loss it was meant to catch.
  // The corpus anchor in api-translate-span-marker.test.js is what now holds
  // this closed: it checks the types the extractor ACTUALLY emits, rather than
  // checking this list against another list beside it.
  'span',
  // §C178 — `<emphasis effect="smallcaps">` (the D/L carbohydrate notation),
  // emitted by cnxml-extract.js as `[[sc:text]]`. ⚠️ MEMBERSHIP HERE IS NOT
  // BOOKKEEPING: `KNOWN_BRACKET_TYPES` is built from this list, and
  // `unwrapInventedMarkers` treats a marker whose type is NOT in that set as one
  // the MT invented around a glossary word — so it would STRIP it and write the
  // payload into the Icelandic as prose, on the leg that costs money. That is
  // exactly what happened to `span` (§C118, the comment above). Membership also
  // gives bracketMarkerDelta a column for `sc`, without which the conservation
  // check is blind to the very loss it exists to catch.
  'sc',
  // Opaque/escape markers from the os-embed exercise-field converter (item
  // 9/D3, tools/lib/exercise-html.js) — same bracket dialect, same delta
  // exposure (final review m6, widened).
  'MEDIA',
  'lb',
  'rb',
];

/**
 * Every bracket type our own pipeline can legitimately emit — the set that
 * `unwrapInventedMarkers` must never touch.
 *
 * ⚠️ Deliberately WIDER than `BRACKET_MARKER_TYPES`, which covers only the types
 * `bracketMarkerDelta` tallies. The extras are real markers owned by other
 * files, and a set missing one of them EATS A REAL MARKER:
 *   - `MATH` / `TABLE` / `SPACE` / `BR` — atomic placeholders; authority is the
 *     editor client `server/public/js/marker-highlight.js`, and `TABLE` is
 *     emitted by `cnxml-extract.js` and hard-gated by `cnxml-inject.js`.
 *   - `math` (lowercase) — the glossary-term MathML placeholder, `tools/lib/glossary-term.js`.
 *   - `EQ` — the legacy markdown-pipeline placeholder `validate-chapter.js` gates on.
 * Widening this set is safe (an invented marker goes unrepaired); narrowing it
 * destroys content. `api-translate-invented-markers.test.js` guards the drift.
 */
export const KNOWN_BRACKET_TYPES = new Set([
  ...BRACKET_MARKER_TYPES,
  'MATH',
  'TABLE',
  'SPACE',
  'BR',
  'math',
  'EQ',
]);

/**
 * Remove bracket markers the MT INVENTED around glossary target words.
 *
 * The Málstaður model fuses the structured `glossaries` API field with the
 * bracket syntax it sees in the text and emits `[[<glossary-target>|<inflected
 * form>]]` — lemma as the "type", the correct Icelandic as the payload — or the
 * bare `[[<glossary-target>]]`. The English carries no marker at that position,
 * so **nothing real is lost by unwrapping**: the payload is the translation.
 * Register §C67 class 3.
 *
 * A run is only unwrapped when its type is absent from `KNOWN_BRACKET_TYPES`,
 * which is the entire safety argument — see that constant. The type token must
 * also be whitespace-free (prose in brackets is not a marker) and must not look
 * like a closing token (`[[/x]]`).
 *
 * @param {string} text
 * @returns {{ text: string, unwrapped: Array<{type: string, inner: string}> }}
 *          `unwrapped` makes the count reportable rather than silent.
 */
export function unwrapInventedMarkers(text) {
  const s = String(text ?? '');
  const unwrapped = [];
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (!s.startsWith('[[', i)) {
      out += s[i];
      i++;
      continue;
    }
    // Read the type token: everything up to the first `:`, `|` or closing `]]`.
    let j = i + 2;
    let type = '';
    let sep = null;
    while (j < s.length) {
      if (s[j] === ':' || s[j] === '|') {
        sep = s[j];
        break;
      }
      if (s.startsWith(']]', j)) {
        sep = ']]';
        break;
      }
      // A `[` or `]` inside the token means this `[[` is not the opener — the
      // corpus carries literal square brackets abutting real markers
      // (`[[[i:v]], m/s]`, chemistry unit notation). Whitespace rules out prose.
      if (s[j] === '[' || s[j] === ']' || s[j] === '\n' || /\s/.test(s[j])) break;
      type += s[j];
      j++;
    }
    const bare = type.replace(/^\//, '');
    if (sep === null || type === '' || KNOWN_BRACKET_TYPES.has(bare) || type.startsWith('/')) {
      // Real marker, or not an opener at all. Advance ONE character so the scan
      // re-anchors on an inner `[[` — skipping two would step over the real
      // opener in `[[[i:v]]` and leave it unexamined.
      out += s[i];
      i += 1;
      continue;
    }

    if (sep === ']]') {
      // Bare invented token: the type name IS the intended word.
      unwrapped.push({ type, inner: type });
      out += type;
      i = j + 2;
      continue;
    }

    // Typed invented marker: depth-scan to the matching `]]` so a payload that
    // itself contains markers (`[[sameind|C[[sub:4]]H[[sub:10]]]]`) is not truncated.
    let k = j + 1;
    let depth = 1;
    while (k < s.length && depth > 0) {
      if (s.startsWith('[[', k)) {
        depth++;
        k += 2;
      } else if (s.startsWith(']]', k)) {
        depth--;
        if (depth === 0) break;
        k += 2;
      } else k++;
    }
    if (depth !== 0) {
      out += s[i];
      i += 1;
      continue; // unterminated — leave the text alone
    }
    const inner = s.slice(j + 1, k); // split at the FIRST separator; the tail is opaque
    unwrapped.push({ type, inner });
    out += inner;
    i = k + 2;
  }
  return { text: out, unwrapped };
}

/**
 * Tally each inline bracket marker by its opening token `[[<type>:`. Counting the
 * type-prefixed opener is robust to nesting (`[[i:[[sub:x]]]]`) and to the
 * `|id`/`|class`/`|url` payloads, and never double-counts a closing delimiter.
 * @param {string} text
 * @returns {Record<string, number>}
 */
export function countBracketMarkers(text) {
  const counts = {};
  const s = String(text || '');
  for (const type of BRACKET_MARKER_TYPES) {
    counts[type] = (s.match(new RegExp(`\\[\\[${type}:`, 'g')) || []).length;
  }
  return counts;
}

/**
 * Per-type delta of inline bracket markers, output minus input. Only types whose
 * count changed are present. A negative value is a dropped marker (the ~2.3%-loss
 * class the paired term/fn round-trip does not cover for i/b/sub/sup/u/em/link/xref/
 * docref); a positive value is a spurious API duplication.
 * @param {string} input - the pre-translation text (EN segment chunk/module).
 * @param {string} output - the post-translation text to compare against.
 * @returns {Record<string, number>}
 */
export function bracketMarkerDelta(input, output) {
  const a = countBracketMarkers(input);
  const b = countBracketMarkers(output);
  const delta = {};
  for (const type of BRACKET_MARKER_TYPES) {
    if (a[type] !== b[type]) delta[type] = b[type] - a[type];
  }
  return delta;
}

/** One-line human note for a non-empty bracket delta, or null when clean. */
export function formatBracketDelta(label, delta) {
  const parts = Object.entries(delta).map(([t, n]) => `${t} ${n > 0 ? '+' : ''}${n}`);
  if (parts.length === 0) return null;
  return `${label}: bracket-marker delta (output vs input) — ${parts.join(', ')}`;
}

// One compiled RegExp per KNOWN_BRACKET_TYPES entry, built once at module load
// rather than on every `countBracketMarkersAll` call. `countBracketMarkersAll`
// runs twice per segment OCCURRENCE inside `bracketMarkerDeltaBySegment`'s loop
// (~860k RegExp constructions for a full book at pre-fix rates) — a global regex
// is safe to share across `String.prototype.match()` calls because `match`
// always starts at index 0 and resets `lastIndex` to 0 afterward, regardless of
// its value beforehand (verified: `re.lastIndex = 5; 'aaa'.match(re)` still
// returns all three matches).
const KNOWN_BRACKET_TYPE_REGEXPS = new Map(
  [...KNOWN_BRACKET_TYPES].map((type) => [type, new RegExp(`\\[\\[${type}:`, 'g')])
);

/**
 * Tally inline bracket markers over EVERY type our pipeline can emit —
 * KNOWN_BRACKET_TYPES, not the 14-type BRACKET_MARKER_TYPES.
 *
 * The six extra (MATH, TABLE, SPACE, BR, math, EQ) are exactly the ones
 * `bracketMarkerDelta` is blind to: measured, m68823 returns `{}` while its MATH
 * markers went 56 → 54, and m68819/m68832/m68852 do the same.
 *
 * @param {string} text
 * @returns {Record<string, number>}
 */
export function countBracketMarkersAll(text) {
  const counts = {};
  const s = String(text || '');
  for (const type of KNOWN_BRACKET_TYPES) {
    counts[type] = (s.match(KNOWN_BRACKET_TYPE_REGEXPS.get(type)) || []).length;
  }
  return counts;
}

/**
 * Build an occurrence-indexed `Map<key, content>` from raw SEG-marked text,
 * via `parseSegmentRecords` (keeps ALL occurrences, in order — unlike
 * `parseSegmentsMap`, whose default `duplicates: 'first'` is a deliberate
 * RUNTIME tolerance for inject, not something a comparison instrument should
 * inherit: a real content difference confined to a duplicate seg-id's SECOND
 * or later occurrence would otherwise never be looked at on either side).
 *
 * A seg-id's FIRST occurrence keeps its bare seg-id as the key, so the
 * overwhelmingly common non-duplicated case is unaffected; each later
 * occurrence of the same seg-id is keyed `${segId}#${N}` (N = 1, 2, … — the
 * 1-based index of that EXTRA occurrence), so a delta or a missing pair
 * confined to a non-first occurrence is still visible and still attributable.
 *
 * @param {string} text
 * @returns {Map<string, string>}
 */
function buildOccurrenceMap(text) {
  const map = new Map();
  const seen = new Map(); // segId -> occurrences of it seen so far on this side
  for (const rec of parseSegmentRecords(text)) {
    const idx = seen.get(rec.segmentId) || 0;
    const key = idx === 0 ? rec.segmentId : `${rec.segmentId}#${idx}`;
    map.set(key, rec.content);
    seen.set(rec.segmentId, idx + 1);
  }
  return map;
}

/**
 * A3 — per-OCCURRENCE, all-types bracket-marker delta, output minus input.
 *
 * Two things this fixes about `bracketMarkerDelta`, which stays as-is for the
 * producer's own note:
 *   1. CANCELLATION. A module-level sum hides a drop in one segment against an
 *      invention of the same type in another.
 *   2. MISSING TYPES. The 14-type set omits MATH/TABLE/SPACE/BR/math/EQ.
 *
 * ⚠️ §C69 comparability call, ruled by the [LEAD] 2026-08-13: this is
 * DELIBERATELY stricter than the pilot's instrument. The full run's marker
 * results are NOT directly comparable to the pilot's headline. Say so wherever
 * the two appear side by side.
 *
 * Pairing is by OCCURRENCE, not by deduped seg-id (`buildOccurrenceMap`,
 * above) — a duplicated raw `<!-- SEG: -->` marker's second (or later)
 * occurrence is a real, independent piece of translated text, and comparing
 * only the first occurrence of each id (as a `parseSegmentsMap`-keyed
 * comparison would) silently drops any delta confined to the rest.
 *
 * An occurrence present on one side only is never silently skipped — it lands
 * in `unpairedSegIds` (keyed the same way: bare seg-id for a first occurrence,
 * `segId#N` for a later one), because a missing occurrence is a worse defect
 * than a marker delta and a comparison that quietly drops it reads as clean.
 *
 * @param {string} input pre-translation text (whole module, SEG-marked)
 * @param {string} output post-translation text
 * @returns {{bySegment: Record<string, Record<string, number>>, total: Record<string, number>, segmentsExamined: number, segmentsWithDelta: number, unpairedSegIds: string[]}}
 */
export function bracketMarkerDeltaBySegment(input, output) {
  const a = buildOccurrenceMap(String(input || ''));
  const b = buildOccurrenceMap(String(output || ''));

  const bySegment = {};
  const total = {};
  const unpairedSegIds = [];
  let segmentsWithDelta = 0;

  for (const [segId, enText] of a) {
    if (!b.has(segId)) {
      unpairedSegIds.push(segId);
      continue;
    }
    const ca = countBracketMarkersAll(enText);
    const cb = countBracketMarkersAll(b.get(segId));
    const delta = {};
    for (const type of KNOWN_BRACKET_TYPES) {
      if (ca[type] !== cb[type]) {
        const d = cb[type] - ca[type];
        delta[type] = d;
        total[type] = (total[type] || 0) + d;
      }
    }
    if (Object.keys(delta).length > 0) {
      bySegment[segId] = delta;
      segmentsWithDelta++;
    }
  }
  for (const segId of b.keys()) {
    if (!a.has(segId)) unpairedSegIds.push(segId);
  }

  // Drop types whose per-segment deltas summed back to zero — they are noise in
  // `total` but their segments are already counted in segmentsWithDelta.
  for (const [t, n] of Object.entries(total)) if (n === 0) delete total[t];

  return {
    bySegment,
    total,
    segmentsExamined: a.size,
    segmentsWithDelta,
    unpairedSegIds,
  };
}

/**
 * Put every SEG marker back on its own line.
 *
 * Inserts a blank line before any marker that the API glued onto the end of the
 * preceding segment's text. Well-formed markers (already at line start, or at
 * the very start of the file) are left untouched, so this is a no-op for clean
 * output and a precise repair for mangled output.
 *
 * @param {string} text
 * @returns {{ text: string, fixed: number }}
 */
export function normalizeSegMarkers(text) {
  const fixed = countInlineMarkers(text);
  if (fixed === 0) return { text, fixed: 0 };
  const normalized = text.replace(
    /([^\n])[ \t]*(<!--\s*SEG:[^\n]*?-->)/g,
    (_, before, marker) => `${before}\n\n${marker}`
  );
  return { text: normalized, fixed };
}

// ─── B4-D11: paired-bracket MT round-trip for term/footnote translation ───

/** Split a marker's inner content at the last top-level `|` (id separator),
 *  ignoring `|` nested inside `[[ ]]`. Returns { text, id } (id null if none). */
function splitTopLevelId(inner) {
  let depth = 0;
  let idx = -1;
  for (let i = 0; i < inner.length; i++) {
    if (inner.startsWith('[[', i)) {
      depth++;
      i++;
    } else if (inner.startsWith(']]', i)) {
      if (depth > 0) depth--;
      i++;
    } else if (inner[i] === '|' && depth === 0) {
      idx = i;
    }
  }
  if (idx === -1) return { text: inner, id: null };
  return { text: inner.slice(0, idx), id: inner.slice(idx + 1) };
}

/**
 * The marker types rewritten to paired `[[type]]…[[/type]]` wire form for the MT
 * leg, in the order they are applied and re-attached.
 *
 * ⚠️ ORDER IS PINNED BY TESTS: mismatch records are pushed in this order, and
 * two existing cases assert the whole mismatch array with an exact `toEqual`.
 *
 * `docref` joined in §C118 ⑯. A segment whose entire content was one
 * `[[docref:text|doc#target]]` came back from the paid API VERBATIM — 36 of 36
 * on the 2026-09-01 run, a saturated rate and therefore a category rather than a
 * sample — putting reader-visible English key-term labels into an Icelandic
 * chapter. `term` is the control that makes the cause causal rather than
 * suspected: identical shape (prose `|` opaque-id), differing only in riding the
 * wire paired, and it translates.
 */
const PAIRED_WIRE_TYPES = ['term', 'fn', 'docref', 'link'];

/**
 * Types rewritten ONLY when the marker carries a top-level `|`.
 *
 * This inverts term/fn's convention deliberately. For a term, a missing id still
 * leaves translatable prose in the sole field. For a docref the sole field IS the
 * document reference — `[[docref:m00164]]` — and sending it as prose would ask
 * the model to translate a module id. 103 such bare docrefs are live in the two
 * kept books, and their untranslated return is CORRECT behaviour.
 *
 * §C170 adds `link` on the same reasoning. A bare `[[link:https://…]]` would put
 * a URL on the wire as prose; the piped form's first field is the LABEL, which is
 * the word a reader clicks. Measured 2026-09-21 over both kept books: **147 link
 * markers, 147 with a top-level `|`, 0 bare** — so this gate skips nothing today
 * and exists to keep a future bare form safe.
 */
const PAIRED_REQUIRES_ID = new Set(['docref', 'link']);

/**
 * Per-type field name on a segment record — `term` -> `termIds`, and so on.
 *
 * ⚠️ DERIVED, not hand-maintained, and the reason is a measured near-miss: with a
 * literal table, a type added to `PAIRED_WIRE_TYPES` and forgotten here does not
 * fail. `record[undefined]` coerces to the string key `'undefined'` and `idsFor`
 * reads the same key back, so the omission is invisible to every test — until a
 * SECOND type is added the same way, at which point both write `'undefined'`, the
 * later overwrites the earlier, and every segment carrying either marker degrades
 * to English across the corpus. A silent, self-consistent omission that only
 * detonates on the next change is exactly the shape to design out.
 */
const PAIRED_ID_FIELD = Object.fromEntries(PAIRED_WIRE_TYPES.map((t) => [t, `${t}Ids`]));

/** Rewrite every `[[type:...]]` in `text` to paired `[[type]]...[[/type]]`,
 *  nesting-aware; returns { text, ids } with captured ids (null when absent).
 *  A type in PAIRED_REQUIRES_ID skips markers that carry no top-level id. */
function rewriteToPaired(text, type) {
  const openTok = `[[${type}:`;
  const requireId = PAIRED_REQUIRES_ID.has(type);
  const ids = [];
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text.startsWith(openTok, i)) {
      let j = i + openTok.length;
      let depth = 1;
      while (j < text.length && depth > 0) {
        if (text.startsWith('[[', j)) {
          depth++;
          j += 2;
        } else if (text.startsWith(']]', j)) {
          depth--;
          if (depth === 0) break;
          j += 2;
        } else j++;
      }
      const inner = text.slice(i + openTok.length, j);
      const { text: termText, id } = splitTopLevelId(inner);
      if (requireId && id === null) {
        // Not a prose marker — emit the original bytes verbatim and capture no
        // id, so this marker stays opaque on the wire and reattachIds never
        // expects a paired span for it. splitTopLevelId is depth-aware, which is
        // what keeps the 116 corpus docrefs whose link text contains a nested
        // `[[sub:]]`/`[[i:]]` on the rewritten side of this branch; a `[^\]]*`
        // predicate would misfile every one of them as bare while the marker
        // COUNT matched perfectly.
        out += text.slice(i, j + 2);
        i = j + 2;
        continue;
      }
      ids.push(id);
      out += `[[${type}]]${termText}[[/${type}]]`;
      i = j + 2; // past closing ]]
    } else {
      out += text[i];
      i++;
    }
  }
  return { text: out, ids };
}

const SEG_SPLIT_RE = /(?=<!-- SEG:)/;
const SEG_ID_RE = /<!-- SEG:(\S+?) -->/;

/**
 * If a segment's ENTIRE body is one marker of a PAIRED_WIRE_TYPE that carries an
 * id, describe it. Otherwise null.
 *
 * ⚠️ STRUCTURAL, NOT KEYED ON A TYPE NAME. Today the corpus holds 532 such
 * docrefs and 0 term/fn; the rule must not need editing when that changes.
 * ⚠️ AND IT MUST NOT REACH AN OPAQUE PLACEHOLDER — there are 2,304 whole-segment
 * `[[MEDIA:]]`, 679 `[[MATH:]]` and 2 `[[TABLE:]]`, and sending one of those bare
 * would put a bare integer on the wire as prose. They are safe here only because
 * they are not paired types, which is why the gate is membership in
 * PAIRED_WIRE_TYPES rather than "is a whole-segment marker".
 * ⚠️ `PAIRED_REQUIRES_ID` types with no id stay opaque, exactly as inline: a bare
 * `[[docref:m00164]]` is a document reference, not prose.
 *
 * @param {string} part - one whole SEG segment, marker line included
 * @returns {{type:string, id:string|null, payload:string, start:number, end:number}|null}
 */
function wholeSegmentMarker(part) {
  const headerEnd = part.indexOf('-->');
  if (headerEnd === -1) return null;
  const bodyStart = headerEnd + 3;
  const body = part.slice(bodyStart);
  const trimmed = body.trim();
  if (!trimmed.startsWith('[[')) return null;
  for (const type of PAIRED_WIRE_TYPES) {
    const spans = collectColonMarkers(trimmed, type);
    if (spans.length !== 1) continue;
    if (spans[0].start !== 0 || spans[0].end !== trimmed.length) continue;
    const { text: payload, id } = splitTopLevelId(spans[0].inner);
    if (PAIRED_REQUIRES_ID.has(type) && id === null) return null;
    const offset = bodyStart + body.indexOf(trimmed);
    return { type, id, payload, start: offset, end: offset + trimmed.length };
  }
  return null;
}

/** Depth-aware `[[type:…]]` spans in `text`. Never a character class: real
 *  payloads nest (`C[[i:[[sub:n]]]]H`), and `[^\]]*` truncates at the inner `]]`. */
function collectColonMarkers(text, type) {
  const open = `[[${type}:`;
  const out = [];
  let i = 0;
  while (i < text.length) {
    if (!text.startsWith(open, i)) {
      i++;
      continue;
    }
    let j = i + open.length;
    let depth = 1;
    while (j < text.length && depth > 0) {
      if (text.startsWith('[[', j)) {
        depth++;
        j += 2;
      } else if (text.startsWith(']]', j)) {
        depth--;
        if (depth === 0) break;
        j += 2;
      } else j++;
    }
    if (depth !== 0) break;
    out.push({ start: i, end: j + 2, inner: text.slice(i + open.length, j) });
    i = j + 2;
  }
  return out;
}

/**
 * Matches a wire-only (colon-less) paired token, e.g. `[[term]]`, `[[/term]]`,
 * `[[fn]]`, `[[/fn]]`, `[[docref]]`, `[[/docref]]`. On-disk form is always
 * id-anchored with a colon (`[[term:text|id]]`), so this can never false-match
 * that form, nor nested inline markers like `[[i:]]`/`[[sub:]]` (Finding A.2
 * leak guard).
 *
 * ⚠️ DERIVED FROM `PAIRED_WIRE_TYPES` ON PURPOSE, and that is NOT the
 * one-token-anchor anti-pattern this repo warns about. The guard's job is to
 * catch a token that only the paired rewrite can create, so its scope must be
 * exactly the set of types that rewrite produces — a type absent from the list
 * is never rewritten and therefore can never leak. Hand-maintaining a second
 * list here is what WOULD go stale: §C118 ⑯ widened the rewrite to `docref`,
 * and a hardcoded `term|fn` would have let a colon-less `[[docref]]` reach disk
 * silently, where `cnxml-inject.js` recognises only the colon form.
 */
const WIRE_ONLY_PAIRED_TOKEN_RE = new RegExp(`\\[\\[/?(?:${PAIRED_WIRE_TYPES.join('|')})\\]\\]`);

/**
 * Rewrite id-anchored inline markers to PAIRED bracket form for the API leg
 * (B4-D11: the API treats [[term:text|id]] as an opaque token and does not
 * translate inside it; text BETWEEN [[term]]…[[/term]] translates and both delimiters
 * survive). The id never rides the wire; it is re-attached after MT by reattachIds().
 *
 * Covers `PAIRED_WIRE_TYPES` — term, fn, docref (§C118 ⑯) and, since §C170, link.
 * The name is kept for its committed importers.
 *
 * §C170: a `[[link:label|url]]` label is the word a reader clicks, and the model
 * left 42 of them in English across 15 chapters (`video` x12, `site` x7, `link`
 * x6, …). The worst shape was a DUPLICATED word, not a missing one — ch14 m68808
 * translated *information* -> *upplýsingar* OUTSIDE the marker and left the label
 * English, so the reader saw both.
 * ⚠️ `xref` looks identical and is NOT: 1,578 of its 1,579 markers are BARE
 * target ids (`CNX_Chem_01_01_Alchemist`). Adding it here would send those to be
 * translated as prose. Pinned by `api-translate-link-roundtrip.test.js`.
 * @param {string} chunkText - a segment-file chunk (one or more whole SEG segments)
 * @returns {{ wireText: string, segments: Array<{segId:string, originalText:string,
 *   termIds:(string|null)[], fnIds:(string|null)[], docrefIds:(string|null)[]}> }}
 */
export function stripTermFnToPaired(chunkText) {
  const parts = chunkText.split(SEG_SPLIT_RE).filter((p) => p.length > 0);
  const segments = [];
  let wireText = '';
  for (const part of parts) {
    const m = part.match(SEG_ID_RE);
    if (!m) {
      wireText += part;
      continue;
    } // leading non-SEG text (rare); pass through
    const record = { segId: m[1], originalText: part, wholeSegment: null };

    // §C118 ⑲: a segment whose ENTIRE body is one paired-type marker rides the
    // wire as BARE TEXT. Placement on return is unambiguous by construction —
    // the segment IS the marker — and it keeps marker syntax off the wire for
    // 532 of the 704, which is what stops the model copying the pattern into
    // neighbouring prose. Checked BEFORE the paired rewrite so those segments
    // never acquire delimiters at all.
    const whole = wholeSegmentMarker(part);
    if (whole) {
      record.wholeSegment = { type: whole.type, id: whole.id };
      for (const type of PAIRED_WIRE_TYPES) record[PAIRED_ID_FIELD[type]] = [];
      segments.push(record);
      wireText += part.slice(0, whole.start) + whole.payload + part.slice(whole.end);
      continue;
    }

    let rewritten = part;
    for (const type of PAIRED_WIRE_TYPES) {
      const pass = rewriteToPaired(rewritten, type);
      rewritten = pass.text;
      record[PAIRED_ID_FIELD[type]] = pass.ids;
    }
    segments.push(record);
    wireText += rewritten;
  }
  return { wireText, segments };
}

/** Collect paired [[type]]…[[/type]] spans in a segment (term/fn do not self-nest,
 *  so match each open to the next close). Returns [{ start, end, inner }]. */
function collectPaired(segText, type) {
  const openTok = `[[${type}]]`;
  const closeTok = `[[/${type}]]`;
  const spans = [];
  let i = 0;
  while (true) {
    const o = segText.indexOf(openTok, i);
    if (o === -1) break;
    const c = segText.indexOf(closeTok, o + openTok.length);
    if (c === -1) break; // unbalanced → fewer matches → count-guard trips
    spans.push({ start: o, end: c + closeTok.length, inner: segText.slice(o + openTok.length, c) });
    i = c + closeTok.length;
  }
  return spans;
}

/**
 * Count `[[term]]…[[/term]]` / `[[fn]]…[[/fn]]` span pairs that are cross-type
 * nested — one type's span containing the other type's start offset.
 *
 * `stripTermFnToPaired`'s bracket-balancing (`rewriteToPaired`) is generic
 * across marker types, so a `[[term:…]]` whose text sits inside a `[[fn:…]]`
 * (or vice versa) round-trips into nested paired form, e.g.
 * `[[fn]]…[[term]]…[[/term]]…[[/fn]]`. `collectPaired` matches each open to
 * the *next* close per type, so it happily returns spans for both types even
 * when nested — and each type's surviving count can still equal its captured
 * id count, so the plain count-guard below would see no problem and attempt
 * the splice, corrupting output (stale offsets once the inner splice shifts
 * the outer span's length). This check exists to catch that case upstream so
 * it can degrade + record instead (B4-D11 fix).
 *
 * ⚠️ PAIRWISE over every type pair since §C118 ⑯ added a third (`docref`).
 * Live corpus exposure is 0 — measured over 40,405 segments in the two kept
 * books, with a detector proven to fire on synthetic `[[term:]]`-inside-
 * `[[docref:]]` and the reverse — so this guards a future corpus, not a present
 * defect. It has to exist anyway: the splice corrupts SILENTLY when spans
 * overlap, and each type's own count still matches, so no count-guard can see it.
 *
 * @param {Map<string, Array<{start:number, end:number}>>} spansByType
 * @returns {number} count of cross-type span pairs that nest
 */
function countCrossTypeNesting(spansByType) {
  const types = [...spansByType.keys()];
  let count = 0;
  for (let a = 0; a < types.length; a++) {
    for (let b = a + 1; b < types.length; b++) {
      for (const outer of spansByType.get(types[a])) {
        for (const inner of spansByType.get(types[b])) {
          const nested =
            (inner.start >= outer.start && inner.start < outer.end) ||
            (outer.start >= inner.start && outer.start < inner.end);
          if (nested) count++;
        }
      }
    }
  }
  return count;
}

/**
 * Re-attach ids to the paired-form MT output, restoring on-disk [[type:text|id]] form.
 * Per-segment/per-type count-guard: if surviving paired markers != captured ids, that
 * segment degrades to its original text and a mismatch is recorded (B4-D11).
 * A segment whose term/fn spans are cross-type nested (see countCrossTypeNesting)
 * degrades the same way, with a `type: 'nested'` mismatch — the splice logic below
 * assumes mutually disjoint spans and would otherwise corrupt output silently.
 * @param {string} wireOutput - MT output (paired form, SEG markers intact)
 * @param {Array} segments - records from stripTermFnToPaired
 * @returns {{ text:string, mismatches:Array<{segId,type,expected,got}> }}
 */
export function reattachIds(wireOutput, segments) {
  const byId = new Map(segments.map((s) => [s.segId, s]));
  const parts = wireOutput.split(SEG_SPLIT_RE).filter((p) => p.length > 0);
  const mismatches = [];
  let out = '';
  for (const part of parts) {
    const m = part.match(SEG_ID_RE);
    const rec = m ? byId.get(m[1]) : null;
    if (!rec) {
      out += part;
      continue;
    } // unknown/leading segment → pass through

    // §C118 ⑲: the bare-wire counterpart. The whole returned body IS the payload,
    // so there is nothing to locate and no span to count — but the payload is
    // still model-authored, so it gets the same guard the inline path uses: an
    // empty body, or one carrying a top-level `|` that `cnxml-inject` would split
    // the document id on, degrades to the original instead of writing a bogus
    // cross-reference.
    if (rec.wholeSegment) {
      const { type, id } = rec.wholeSegment;
      const headerEnd = part.indexOf('-->');
      const body = headerEnd === -1 ? '' : part.slice(headerEnd + 3);
      const payload = body.trim();
      const bad =
        payload === '' || (PAIRED_REQUIRES_ID.has(type) && splitTopLevelId(payload).id !== null);
      if (bad) {
        mismatches.push({ segId: rec.segId, type: `${type}-payload`, expected: 0, got: 1 });
        out += rec.originalText;
        continue;
      }
      const marker = id === null ? `[[${type}:${payload}]]` : `[[${type}:${payload}|${id}]]`;
      const at = body.indexOf(payload);
      out +=
        part.slice(0, headerEnd + 3) + body.slice(0, at) + marker + body.slice(at + payload.length);
      continue;
    }

    const spansByType = new Map(PAIRED_WIRE_TYPES.map((t) => [t, collectPaired(part, t)]));
    // `|| []` so a record built before a type joined PAIRED_WIRE_TYPES degrades
    // (0 captured vs N surviving -> mismatch) rather than throwing.
    const idsFor = (type) => rec[PAIRED_ID_FIELD[type]] || [];

    const nestedCount = countCrossTypeNesting(spansByType);
    if (nestedCount > 0) {
      mismatches.push({ segId: rec.segId, type: 'nested', expected: 0, got: nestedCount });
      out += rec.originalText;
      continue;
    } // safe degrade — never splice overlapping spans

    // Push in PAIRED_WIRE_TYPES order — two committed tests assert the whole
    // mismatch array with an exact toEqual, so this order is a contract.
    let allOk = true;
    for (const type of PAIRED_WIRE_TYPES) {
      const spans = spansByType.get(type);
      const ids = idsFor(type);
      if (spans.length !== ids.length) {
        mismatches.push({
          segId: rec.segId,
          type,
          expected: ids.length,
          got: spans.length,
        });
        allOk = false;
        continue;
      }
      // 🔴 THE COUNT GUARD IS NOT ENOUGH FOR A TYPE WHOSE `|` IS STRUCTURAL.
      // For PAIRED_REQUIRES_ID types the pipe separates prose from an id that
      // `cnxml-inject.js` splits on, so a model-authored payload can corrupt the
      // id itself while every existing guard stays green — 1 span == 1 captured
      // id, so the count matches; the on-disk marker is still one `[[docref:`,
      // so bracketMarkerDelta cancels to {}; and the marker IS consumed at
      // inject, so assertNoMarkerResidue sees nothing. Measured end to end:
      //   `[[docref]][[/docref]]`      -> `<link document="|m00032" …/>`
      //   `[[docref]]al|kóhól[[/docref]]` -> `<link document="kóhól|m00032" …>al</link>`
      // — a bogus cross-reference and a truncated label, silently. `term`/`fn`
      // are immune because inject's id class excludes `|`, so docref borrowed the
      // wire mechanism without inheriting that backstop. Before this change no
      // docref payload was ever model-authored; now 704 are.
      if (PAIRED_REQUIRES_ID.has(type)) {
        const bad = spans.filter(
          (s) => s.inner === '' || splitTopLevelId(s.inner).id !== null
        ).length;
        if (bad > 0) {
          mismatches.push({
            segId: rec.segId,
            type: `${type}-payload`,
            expected: 0,
            got: bad,
          });
          allOk = false;
        }
      }
    }

    if (!allOk) {
      out += rec.originalText;
      continue;
    } // safe degrade

    // Build the replacement list across every paired type, splicing
    // right-to-left to keep offsets valid.
    const repls = [];
    for (const type of PAIRED_WIRE_TYPES) {
      const ids = idsFor(type);
      spansByType.get(type).forEach((s, k) => {
        const id = ids[k];
        repls.push({
          start: s.start,
          end: s.end,
          text: id === null ? `[[${type}:${s.inner}]]` : `[[${type}:${s.inner}|${id}]]`,
        });
      });
    }
    repls.sort((a, b) => b.start - a.start);
    let segOut = part;
    for (const r of repls) segOut = segOut.slice(0, r.start) + r.text + segOut.slice(r.end);
    out += segOut;
  }
  return { text: out, mismatches };
}

// ─── Book → Domain Mapping ──────────────────────────────────────────
// bookToDomain now lives in book-rendering-config.js (reads book-config.json
// `domain`). Imported above for internal use; re-exported here for backward
// compatibility with existing callers/tests.
export { bookToDomain };

// ─── Glossary Loading ───────────────────────────────────────────────

/**
 * Load glossary from a book's glossary directory.
 * Returns API-formatted glossary object or null if unavailable.
 *
 * `options.onSkipped` receives any entries dropped for having a blank English
 * or Icelandic side (register C14), so the caller can report the loss instead
 * of it being silent. onSkipped fires even if this function returns null (the
 * worst case: all approved terms were malformed).
 *
 * `options.wire === 'june'` (D11, `--june-wire`) formats with June's `formatGlossaryJune`:
 * every approved row, so neither callback fires. Anything else is today's `formatGlossary`.
 *
 * @param {string} glossaryDir
 * @param {string} domain
 * @param {{wire?: 'today'|'june',
 *          onSkipped?: (dropped: Array<object>) => void,
 *          onOmitted?: (report: {omitted: Array<object>, competitions: Array<object>, commaLists: Array<object>}) => void}} [options]
 */
export function loadGlossary(glossaryDir, domain, { onSkipped, onOmitted, wire } = {}) {
  const glossaryPath = path.join(glossaryDir, 'glossary-unified.json');
  if (!fs.existsSync(glossaryPath)) return null;

  let dropped = null;
  let omittedReport = null;
  let glossary;
  try {
    const data = JSON.parse(fs.readFileSync(glossaryPath, 'utf8'));
    if (wire === 'june') {
      glossary = formatGlossaryJune(data.terms || [], { domain, approvedOnly: true });
      return glossary.terms.length === 0 ? null : glossary;
    }
    // An inner callback that CANNOT throw, so the caller's callback never
    // runs inside this catch-all. Handing `onSkipped` straight to
    // formatGlossary would mean a throwing caller callback is swallowed and
    // returned as `null` — indistinguishable from corrupt JSON, and a
    // fail-loud violation.
    glossary = formatGlossary(data.terms || [], {
      domain,
      approvedOnly: true,
      onSkipped: (d) => {
        dropped = d;
      },
      // Same non-throwing inner-callback discipline as onSkipped above: a
      // throwing caller callback handed straight to formatGlossary would be
      // swallowed by this try/catch and returned as null, indistinguishable
      // from corrupt JSON.
      onOmitted: (r) => {
        omittedReport = r;
      },
    });
  } catch {
    return null;
  }

  // BEFORE the empty-check, deliberately. When every approved term is
  // malformed or omitted, terms.length is 0 and this function returns null —
  // and the caller then prints "none available", the same message as having
  // no glossary file at all. Reporting first is what keeps the worst case
  // (a wholly corrupt or wholly contested glossary) from reading as the
  // benign one.
  if (dropped && typeof onSkipped === 'function') onSkipped(dropped);
  if (omittedReport && typeof onOmitted === 'function') onOmitted(omittedReport);

  if (glossary.terms.length === 0) return null;
  return glossary;
}

/** `" enthalpy , enthalpy change,"` → `['enthalpy', 'enthalpy change']`. */
export function parseHeadwordList(value) {
  return String(value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Narrow a loaded glossary to NAMED headwords (`--glossary-only`), matched
 * case-insensitively on the English side.
 *
 * The glossary is off the MT wire by [USER] ruling (2026-09-06). This is the
 * exception CLAUDE.md allows: a term that resolves an ambiguity the model cannot
 * see. Measured on chemistry m68727 (2026-09-19): unprompted, `enthalpy` came
 * back as `varmaorka` / `varmi` / `entalpía` — 40 of 86 segments `varm-` only.
 *
 * `missing` names every requested headword the glossary does not carry, so the
 * caller can refuse BEFORE spending. A misspelt headword otherwise buys a
 * glossary-off run while provenance claims a glossary arm.
 *
 * @param {{terms: Array<{sourceWord: string, targetWord: string}>}|null} glossary
 * @param {string[]} headwords
 * @returns {{glossary: object|null, missing: string[]}}
 */
export function restrictGlossary(glossary, headwords) {
  const wanted = new Set(headwords.map((h) => h.toLowerCase()));
  const terms = (glossary?.terms ?? []).filter((t) => wanted.has(t.sourceWord.toLowerCase()));
  const found = new Set(terms.map((t) => t.sourceWord.toLowerCase()));
  const missing = headwords.filter((h) => !found.has(h.toLowerCase()));
  return { glossary: terms.length > 0 ? { ...glossary, terms } : null, missing };
}

/**
 * The operator-facing glossary line. Extracted from main() so the total-drop
 * case is testable: a glossary whose every approved term was malformed loads
 * as null, and without the count this line is identical to the one printed
 * when there is no glossary file at all — the worst case rendered
 * indistinguishable from the benign one.
 *
 * Surfacing the count at the MT stage is deliberate: the same reasoning as
 * countInlineMarkers — a data defect must be visible where it happens, not
 * inferred three stages downstream from bad output.
 */
export function glossaryStatusLine(glossary, skippedCount, omittedCount = 0) {
  const notes = [];
  if (skippedCount > 0) notes.push(`${skippedCount} malformed skipped`);
  // C18: an omitted term is a term whose Icelandic side is contested. Naming
  // it here rather than in a separate line keeps the MT stage's one status
  // line the single place a glossary defect surfaces.
  if (omittedCount > 0) notes.push(`${omittedCount} omitted — contested or comma-list`);
  const note = notes.length > 0 ? ` (${notes.join(', ')})` : '';
  return glossary
    ? `Glossary: ${glossary.terms.length} approved ${glossary.domain} terms${note}`
    : `Glossary: none available${note} (continuing without)`;
}

// ─── MT Edit-Lock ───────────────────────────────────────────────────

/**
 * Wording for a locked MT output (G1.7). A study-freeze marker is not an editing lock and must
 * never be cleared, so the messages tell the two apart. Wording only: `mtRunDecision` and every
 * refusal stay as they are. Never prints a marker's body (`freezeLockState` returns a verdict).
 * @param {string} outputPath the module's `*-segments.is.md` path
 * @returns {'freeze'|'editing'}
 */
export function lockKindOf(outputPath) {
  return freezeLockState(outputPath) === 'freeze' ? 'freeze' : 'editing';
}

/**
 * §C253 F1 ([USER] ruling 2026-12-02): the lock is checked when the run plans, and a paid call can
 * take minutes. Each write site re-reads it just before it writes and, for a unit locked since the
 * plan (an editor's first save, a study-freeze run), writes nothing and throws this error, which
 * main() and the re-request mode report as "locked during the run", not as a failure. The paid call
 * is spent either way. What remains is the gap between the re-read and the write itself (two system
 * calls), pinned in server/verification/mt-lock/.
 * @param {string} outputPath the unit's `*-segments.is.md` path
 * @param {string} where the unit, for the message
 * @returns {Error & {code: 'MT_LOCKED_DURING_RUN'}}
 */
function lockedDuringRunError(outputPath, where) {
  const kind =
    lockKindOf(outputPath) === 'freeze' ? 'study freeze (G1.7), never clear' : 'editing started';
  const err = new Error(
    `${where}: LOCKED during the run (${kind}) — paid for, nothing written for this unit`
  );
  err.code = 'MT_LOCKED_DURING_RUN';
  return err;
}

/**
 * The summary line naming the units locked during the run (§C253 F1), or null when there were none.
 * @param {string[]} units `chapterDir/moduleId` of each
 * @returns {string|null}
 */
export function lockedDuringRunLine(units) {
  if (units.length === 0) return null;
  return `  Locked during the run: ${units.length} (${units.join(', ')}) — paid for, nothing written`;
}

// ─── §C253 F4: markers production has pushed that this tree lacks ───

/** The remote-tracking ref the origin check fetches into and reads. */
const ORIGIN_MAIN = 'refs/remotes/origin/main';
/** How long the fetch may take before the run refuses (ssh can sit on a passphrase prompt). */
const ORIGIN_FETCH_TIMEOUT_MS = 60_000;

/**
 * git in `cwd` for the origin check: a timeout, and no credential prompt (stdin is closed).
 * @param {string} cwd
 * @returns {(args: string[]) => string}
 */
function gitForOriginCheck(cwd) {
  return makeGit({
    cwd,
    exec: (cmd, args, opts) =>
      execFileSync(cmd, args, {
        ...opts,
        timeout: ORIGIN_FETCH_TIMEOUT_MS,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      }),
  });
}

/**
 * §C253 F4 ([USER] ruling 2026-12-02). `isMtLocked` reads only this tree, so a dev tree that has
 * not pulled production's content backup (`scripts/git-backup.sh` commits the markers) would buy MT
 * for a unit an editor has locked, or a study unit frozen, on production, and the merge would bring
 * both. Before a live paid run: fetch `origin/main`, then list the lock markers it holds for the
 * units this run would write and that this tree lacks. The caller refuses the whole run on any.
 *
 * Reads names only (`ls-tree`), never a marker's bytes. **What it cannot see:** a marker made on
 * production after the last content backup pushed, and one made after this fetch (during the run,
 * or before the run's MT is merged). Both are pinned in server/verification/mt-lock/.
 *
 * @param {{booksDir: string, outputPaths: string[], git?: (args: string[]) => string}} args
 *   `booksDir` the book directory as the run resolves it; `outputPaths` each unit's
 *   `*-segments.is.md`; `git` runs git in `booksDir` (a test may wrap it)
 * @returns {string[]} repo-relative marker paths on origin/main that this tree lacks, sorted
 * @throws when git cannot fetch or read origin/main; the caller must then refuse, not proceed
 */
export function originMarkersMissingHere({
  booksDir,
  outputPaths,
  git = gitForOriginCheck(booksDir),
}) {
  git(['fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/main:${ORIGIN_MAIN}`]);
  // booksDir relative to the repository's top, with a trailing '/' ('' at the top itself)
  const prefix = git(['rev-parse', '--show-prefix']).trim();
  const booksAbs = path.resolve(booksDir);
  const wanted = new Map(); // repo-relative marker path -> absolute path here
  for (const outputPath of outputPaths) {
    const abs = path.resolve(mtLockPathFor(outputPath));
    const within = path.relative(booksAbs, abs);
    if (within.startsWith('..') || path.isAbsolute(within)) {
      throw new Error(`${outputPath} is outside ${booksDir}`);
    }
    wanted.set(prefix + within.split(path.sep).join('/'), abs);
  }
  if (wanted.size === 0) return [];
  const dirs = [...new Set([...wanted.keys()].map((rel) => path.posix.dirname(rel)))];
  const listed = git([
    '--literal-pathspecs',
    'ls-tree',
    '--full-tree', // pathspecs and names from the top, not relative to booksDir
    '-r',
    '-z',
    '--name-only',
    ORIGIN_MAIN,
    '--',
    ...dirs,
  ]);
  const onOrigin = new Set(listed.split('\0').filter(Boolean));
  return [...wanted]
    .filter(([rel, abs]) => onOrigin.has(rel) && !fs.existsSync(abs))
    .map(([rel]) => rel)
    .sort();
}

/**
 * The refusal for `originMarkersMissingHere`'s non-empty result.
 * @param {string[]} missing repo-relative marker paths
 * @returns {string}
 */
export function originMarkerRefusal(missing) {
  return [
    `origin/main holds ${missing.length} lock marker(s) this tree lacks, for unit(s) this run would write:`,
    ...missing.map((rel) => `  🔒 ${rel}`),
    'Production locked them (an editor started, or the study freeze) and its content backup pushed',
    'the markers (§C253 F4). Bring them into this tree, then re-run (the lock then skips them): on',
    'main, `git pull`; on a branch, `git merge origin/main` (this run has just fetched it).',
    'Nothing was sent.',
  ].join('\n');
}

/**
 * The refusal when the origin check could not run.
 * @param {Error & {stderr?: string|Buffer}} err
 * @returns {string}
 */
function originCheckFailedMessage(err) {
  const detail =
    String(err.stderr || '')
      .trim()
      .split('\n')[0] || err.message.split('\n')[0];
  return (
    `could not compare with origin/main before a paid run (§C253 F4): ${detail}. ` +
    'A live run must see the lock markers production has pushed. Nothing was sent.'
  );
}

/**
 * The §C253 F4 gate both live paths (`main()` and `--rerequest`) run before the client exists, and
 * only when something will be sent: null to proceed, or the refusal to print (nothing sent).
 * @param {{booksDir: string, outputPaths: string[]}} args as for `originMarkersMissingHere`
 * @returns {string|null}
 */
export function originGateRefusal({ booksDir, outputPaths }) {
  let missing;
  try {
    missing = originMarkersMissingHere({ booksDir, outputPaths });
  } catch (err) {
    return originCheckFailedMessage(err);
  }
  return missing.length > 0 ? originMarkerRefusal(missing) : null;
}

/** The dry run's line: the live run's check, which a dry run does not make (no network). */
function originCheckDryRunLine(units) {
  return (
    `  Origin check: the live run first fetches origin/main and refuses if it holds a lock marker ` +
    `for any of these ${units} unit(s) that this tree lacks (§C253 F4); a dry run does not fetch.`
  );
}

/**
 * The parenthesised reason in a locked-module summary, naming and counting each kind present.
 * @param {string[]} outputPaths
 * @returns {string}
 */
export function lockedBreakdown(outputPaths) {
  const freeze = outputPaths.filter((p) => lockKindOf(p) === 'freeze').length;
  const editing = outputPaths.length - freeze;
  const parts = [];
  if (freeze > 0) parts.push(`${freeze} study freeze (G1.7), never clear`);
  if (editing > 0) parts.push(`${editing} editing started`);
  return `MT re-run refused: ${parts.join(', ')}`;
}

/**
 * Decide what api-translate does with one module's MT output.
 *
 * `locked` (an existing `.locked` marker next to the mtOutput file — see
 * tools/lib/mt-lock.cjs) always wins: once a module has been opened for
 * editing, MT must never overwrite its baseline again, not even with
 * --force. Absent a lock, `exists && !force` is the pre-existing accident
 * guard, unchanged.
 *
 * §C183: `topUp` (opt-in, `--top-up`) turns an existing IS into a `'top-up'` — buy only
 * the segments it lacks and splice them in. The lock stays absolute, and a missing IS is
 * still an ordinary full `'write'`. ⚠️ OPT-IN IS LOAD-BEARING: the glossary-arm CLI tests
 * run a LIVE command on m68865 and are safe only because an existing IS is `'skip'` —
 * including once chemistry is re-extracted and that IS lacks the new summary id.
 *
 * @param {{ exists: boolean, force: boolean, locked: boolean, topUp?: boolean }} state
 * @returns {'locked-skip'|'skip'|'write'|'top-up'}
 */
export function mtRunDecision({ exists, force, locked, topUp = false }) {
  if (locked) return 'locked-skip'; // absolute: editing has begun, never clobber
  if (exists && topUp) return 'top-up'; // §C183: additive only, never rewrites a segment
  if (exists && !force) return 'skip'; // accident guard (unchanged)
  return 'write';
}

/**
 * What a top-up plan (`planTopUp`) makes of a module that exists.
 *
 * `'refuse'` wins over missing ids: an IS carrying an id the EN no longer has means the
 * two sides are different vintages, so splicing new segments in would dress a stale file
 * up as current. That is a deliberate re-buy or re-extract decision, never a top-up's.
 *
 * @param {{missing: string[], extra: string[]}} plan
 * @returns {'top-up'|'skip'|'refuse'}
 */
export function topUpAction(plan) {
  if (plan.extra.length > 0) return 'refuse';
  return plan.missing.length > 0 ? 'top-up' : 'skip';
}

/**
 * Decide whether one module's result must be held back, and say why.
 *
 * 🔴 §C118 ⑲ — A DETECTOR THAT FIRES INTO A LOG IS NOT A GATE. `bracketMarkerDelta`
 * has always computed the per-module delta and `formatBracketDelta` has always
 * printed it, but nothing acted on it: the 2026-09-02 re-buy of organic ch03
 * m00038 came back with 29 INVENTED `[[b:]]` markers, printed `b +29`, exited 0,
 * and would have marked the chapter complete under `--update-status`. Inject
 * renders those as `<emphasis effect="bold">` — a paragraph with half its nouns
 * bold, worse than the untranslated English the run was bought to fix.
 *
 * Both conditions route through here so they cannot drift apart, and so the
 * decision is unit-testable while `main()` is not.
 *
 * ⚠️ PER-MODULE, DELIBERATELY. `results.bracketLoss` accumulates across modules
 * and prints only non-zero entries, so a module that invents 5 italics and one
 * that drops 5 cancel to a clean summary — two real defects, invisible. A gate
 * built on that tally would be blind to exactly the pair it most needs to see.
 *
 * ✅ Base rate measured before this was allowed to block: over SAME-VINTAGE
 * committed pairs (EN committed at or before the MT's `generatedAt`) it is 7 of
 * 61 = 11.5%, and every one of the 7 is a real defect — an invention of 33
 * italics, and three modules with dropped bolds. The raw all-pairs figure of
 * 49.4% is vintage contamination, not a rate: 68.2% of pairs whose EN was
 * re-extracted after the MT ran are "dirty" only because the two sides are
 * different source text, and the tell is huge NEGATIVE deltas.
 *
 * @param {{mismatches?: Array, bracketDelta?: Record<string, number>}} result
 * @returns {{heldBack: boolean, reasons: string[]}}
 */
export function classifyModuleOutcome(result = {}) {
  const reasons = [];
  const mismatches = result.mismatches;
  if (mismatches && mismatches.length > 0) {
    reasons.push(`${mismatches.length} id-reattach mismatch(es)`);
  }
  const delta = result.bracketDelta;
  if (delta && Object.keys(delta).length > 0) {
    reasons.push(`bracket-marker delta ${formatDeltaParts(delta)}`);
  }
  // §C183 guard ①: a Greek letter the MT substituted (σ → Δ, α → Α) with every marker
  // intact — invisible to both checks above. Additions are not passed in: they are a
  // spelled-out name turned into a symbol, not damage (greekConservationBySegment).
  const greekLost = result.greekLost;
  if (greekLost && greekLost.length > 0) {
    const shown = greekLost
      .map((g) => `${g.segId} ${g.lost.join('')}→${g.added.join('') || '∅'}`)
      .join('; ');
    reasons.push(`Greek letter(s) lost in ${greekLost.length} segment(s): ${shown}`);
  }
  return { heldBack: reasons.length > 0, reasons };
}

/** `{b: 29, i: -1}` → `b +29, i -1`. Shared by the note and the hold-back reason. */
function formatDeltaParts(delta) {
  return Object.entries(delta)
    .map(([t, n]) => `${t} ${n > 0 ? '+' : ''}${n}`)
    .join(', ');
}

// ─── CLI ────────────────────────────────────────────────────────────

function parseCliArgs(argv) {
  return parseArgs(argv, [
    BOOK_OPTION,
    CHAPTER_OPTION,
    MODULE_OPTION,
    { name: 'force', flags: ['--force'], type: 'boolean', default: false },
    { name: 'topUp', flags: ['--top-up'], type: 'boolean', default: false },
    // Plan 10-10 §2.3. ⚠️ parseArgs drops an UNDECLARED flag silently, so this line is what
    // makes `--rerequest` a mode rather than a no-op (api-translate-rerequest.test.js).
    { name: 'rerequest', flags: ['--rerequest'], type: 'string', default: null },
    { name: 'dryRun', flags: ['--dry-run', '-n'], type: 'boolean', default: false },
    { name: 'noGlossary', flags: ['--no-glossary'], type: 'boolean', default: false },
    { name: 'glossaryOnly', flags: ['--glossary-only'], type: 'string', default: null },
    { name: 'fullGlossary', flags: ['--full-glossary'], type: 'boolean', default: false },
    // D11. ⚠️ parseArgs drops an UNDECLARED flag silently, so this line is what stops
    // `--june-wire` from buying today's wire under the June label (api-translate-june-wire.test.js).
    { name: 'juneWire', flags: ['--june-wire'], type: 'boolean', default: false },
    { name: 'rateDelay', flags: ['--rate-delay'], type: 'number', default: 500 },
    { name: 'maxChunk', flags: ['--max-chunk'], type: 'number', default: DEFAULT_MAX_CHUNK_CHARS },
    // Retired (CLAUDE.md § E-2). ⚠️ parseArgs drops an UNDECLARED flag silently, so this line is
    // what lets main() refuse it (api-translate-update-status-retired.test.js).
    { name: 'updateStatus', flags: ['--update-status'], type: 'boolean', default: false },
  ]);
}

/**
 * Which glossary arm did the caller STATE? (2026-09-26 ruling, §C183 paid-run guards.)
 *
 * 🔴 A LIVE RUN WITH NO STATED ARM IS REFUSED. Before 2026-09-28, giving no glossary flag
 * silently sent the whole approved glossary — an arm nobody chose, on the one decision
 * §C73 measured as able to make output worse (a wrong row is obeyed on some occurrences
 * and propagates into every compound). `--full-glossary` spells that old default out.
 *
 * @param {{noGlossary?: boolean, glossaryOnly?: string|null, fullGlossary?: boolean}} args
 * @returns {{arm: 'no-glossary'|'glossary-only'|'glossary'|null, flags: string[]}}
 *   `arm` is null unless EXACTLY one arm flag was given; `flags` lists every one given,
 *   so the caller can tell "none" (length 0) from "a contradiction" (length > 1).
 *   `'glossary'` is the arm value the run record has always used for the full glossary.
 */
export function resolveGlossaryArm(args) {
  const given = [
    ['--no-glossary', 'no-glossary', Boolean(args.noGlossary)],
    ['--glossary-only', 'glossary-only', args.glossaryOnly != null],
    ['--full-glossary', 'glossary', Boolean(args.fullGlossary)],
  ].filter(([, , on]) => on);
  return {
    arm: given.length === 1 ? given[0][1] : null,
    flags: given.map(([flag]) => flag),
  };
}

const NO_ARM_HELP =
  'Pick one: --no-glossary · --glossary-only <a,b> (compute it with ' +
  'tools/compute-glossary-subset.js, then audit it) · --full-glossary (the whole ' +
  'approved glossary, which a run with no flag used to send silently).';

// CLAUDE.md § E-2: the flag loaded AGPL server/ code from this MIT tool. It stays declared in
// parseCliArgs so it is refused here instead of being dropped silently by parseArgs.
const UPDATE_STATUS_RETIRED =
  'Error: --update-status is retired (2026-11-08): api-translate no longer writes the ' +
  'pipeline status database, because doing so loaded AGPL server/ code from this MIT tool ' +
  '(CLAUDE.md § E-2). Nothing was sent.';

function formatChapter(chapter) {
  if (chapter === 'appendices') return 'appendices';
  return `ch${String(chapter).padStart(2, '0')}`;
}

function printHelp() {
  console.log(`
api-translate.js — Automated MT via Málstaður API

Translates English segment files to Icelandic using the Miðeind Málstaður API.
Sends whole module files directly — no protection or splitting needed.

Usage:
  node tools/api-translate.js --book <slug> --chapter <num> [--module <id>]
  node tools/api-translate.js --book <slug>

Options:
  --book <slug>       Book slug (default: efnafraedi-2e)
  --chapter <num>     Chapter number (omit for whole book)
  --module <id>       Single module ID (requires --chapter)
  --force             Overwrite existing output files
  --top-up            Buy ONLY the segments an existing IS lacks and splice them in;
                      every existing segment stays byte-identical (§C183). Refuses a
                      module whose IS carries ids the EN no longer has. Not with --force.
  --rerequest <ids>   Re-request named segments (comma-separated module:type:element ids)
                      that came back untranslated, at most twice each per run, and write
                      the accepted answers to layer 1s (02-mt-selected/) only; 02-mt-output/
                      is never written. Refuses an id that is translated, already selected
                      or already flagged (two untranslated answers). Not with --force,
                      --top-up or --june-wire.
  --dry-run, -n       Show what would be translated + cost estimate
  Glossary arm — a live run REFUSES unless exactly one is given:
  --no-glossary       Don't send glossary terms with requests
  --glossary-only <a,b>  Send ONLY these approved headwords (comma-separated);
                      refuses if any is not in the glossary. Compute the list with
                      tools/compute-glossary-subset.js, then audit it.
  --full-glossary     Send the whole approved glossary, filtered per chunk
                      (what a run with no glossary flag used to do silently)
  --june-wire         With --full-glossary only, for the D11 test: send the glossary
                      by the rules the March–June MT was sent with (every approved
                      row, both values of a contested headword, short headwords as
                      substrings). Recorded as run.glossary.wire. Not with --top-up.
  --rate-delay <ms>   Delay between API calls (default: 500)
  --update-status     Retired 2026-11-08: refuses (no longer writes the status database)
  -v, --verbose       Detailed progress output
  -h, --help          Show this help

Environment:
  MALSTADUR_API_KEY   API key (or set in .env file)

Examples:
  node tools/api-translate.js --book efnafraedi-2e --chapter 1 --no-glossary
  node tools/api-translate.js --book efnafraedi-2e --dry-run
  node tools/api-translate.js --book liffraedi-2e --chapter 3 --module m71234 --no-glossary
`);
}

// ─── Chapter Discovery ──────────────────────────────────────────────

/**
 * Discover chapter directories for a book.
 * Returns sorted list: ['ch01', 'ch02', ..., 'appendices']
 */
function discoverChapters(bookDir) {
  const mtDir = path.join(bookDir, '02-for-mt');
  if (!fs.existsSync(mtDir)) return [];
  return fs
    .readdirSync(mtDir)
    .filter((d) => d.match(/^ch\d+$/) || d === 'appendices')
    .sort((a, b) => {
      if (a === 'appendices') return 1;
      if (b === 'appendices') return -1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
}

// ─── Glossary Filtering ─────────────────────────────────────────────

/**
 * Headwords at or below this length are matched CASE-SENSITIVELY and at WORD
 * BOUNDARIES. Longer ones keep the historical case-insensitive substring test.
 *
 * 🔴 WHY A LENGTH THRESHOLD RATHER THAN A BLANKET RULE — MEASURED, NOT CHOSEN BY TASTE.
 * Over the 2,021-term efnafraedi-2e payload the headwords partition sharply by length:
 *   len 2 → 67 headwords, **51 of them UPPERCASE** element symbols (As, At, Cl, Fe, Hg …)
 *   len 3 → 51 headwords, only 4 uppercase; the rest are ordinary words (arc, bar, bit, atm)
 *   len 4+ → 118+ headwords, **zero** uppercase
 * The damage is concentrated in the short bucket because that is where a symbol collides
 * with ordinary English: `As → arsen` fired wherever the letters *as* appeared AT ALL, so
 * even a word-boundary count understated it several-fold. Widening the strict rule to long
 * headwords would be a behaviour change with no measured defect behind it, and it would
 * silently DROP useful terms (`\bbond\b` does not match "bonds"), which is the opposite
 * failure. → CLAUDE.md's own prescription: "a word-boundary + case-sensitive rule for short
 * headwords".
 */
export const SHORT_HEADWORD_MAX_LEN = 3;

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Built once per headword, not once per chunk: `filterGlossaryForText` runs per API chunk
// over the whole corpus, so constructing ~600 regexes per chunk would be the dominant cost.
const shortHeadwordRe = new Map();

/**
 * Does `sourceWord` occur in `text`?
 *
 * ⚠️ THIS IS A FILTER OVER WHAT REACHES THE PAID MT, AND THE TWO ERROR DIRECTIONS ARE NOT
 * SYMMETRIC. Sending a WRONG term is actively harmful — §C73 measured Málstaður OBEYING a
 * bad entry on 2 of 5 occurrences within one segment set, and the wrong stem then propagated
 * into every compound. Omitting a term the model already handles costs little, because the
 * committed `02-mt-output` shows it rendering `sýrustig`, `efnatengi`, `koltvíoxíð` and
 * `köfnunarefni` correctly with no glossary at all. So the strict side is the safe side —
 * but only where a defect was measured, hence the length threshold above.
 *
 * ⚠️ WORD BOUNDARIES ARE SPELLED AS LOOKAROUNDS, NOT `\b`. `\b` is ASCII-only, so it treats
 * a letter like `í` as a non-word character and would fire in the middle of a word carrying
 * one. The source text here is English, but it is not guaranteed to be ASCII.
 *
 * @param {string} sourceWord  the headword, in its stored case (formatGlossary trims but
 *                             never lowercases, so `As` arrives as `As`)
 * @param {string} text        the source text
 * @param {string} lowerText   `text.toLowerCase()`, hoisted by the caller
 * @returns {boolean}
 */
export function headwordAppearsIn(sourceWord, text, lowerText) {
  const hw = typeof sourceWord === 'string' ? sourceWord : '';
  if (!hw) return false;
  if (hw.length > SHORT_HEADWORD_MAX_LEN) return lowerText.includes(hw.toLowerCase());
  let re = shortHeadwordRe.get(hw);
  if (!re) {
    // No `i` flag: case-sensitivity is the half that rescues the 51 uppercase symbols.
    re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(hw)}(?![\\p{L}\\p{N}])`, 'u');
    shortHeadwordRe.set(hw, re);
  }
  return re.test(text);
}

/**
 * Filter glossary to only include terms that appear in the source text.
 * Reduces payload from ~35KB (617 terms) to typically 2-5KB.
 *
 * 🔴 THE MATCH IS NOT A PLAIN SUBSTRING ANY MORE (§C82 L142). It was
 * `lowerText.includes(t.sourceWord.toLowerCase())`, which selected `As → arsen` wherever the
 * letters *as* appeared at all — putting element symbols and two-letter words on the paid
 * wire against ordinary English prose. See `headwordAppearsIn`.
 *
 * ⚠️ THIS FIXES MATCHING ONLY, AND MATCHING IS NOT THE WHOLE DEFECT. A headword that IS an
 * ordinary English word in its own right — `is → lófalægur`, `in → tomma`, `no → blóð-`,
 * `at → marsnákaætt` — still matches correctly here, because "is" really is the word "is".
 * Those are WRONG-SENSE HOMOGRAPHS, not a matching bug, and no rule in this file can fix
 * them: they are removed from the concept model. → active register §C116.
 */
export function filterGlossaryForText(glossary, text) {
  if (!glossary) return null;
  const lowerText = text.toLowerCase();
  const filtered = glossary.terms.filter((t) => headwordAppearsIn(t.sourceWord, text, lowerText));
  if (filtered.length === 0) return null;
  return { ...glossary, terms: filtered };
}

// ─── D11: June's wire (`--june-wire`) ───────────────────────────────
//
// 🔴 A RESEARCH INSTRUMENT, NOT A SECOND WAY TO BUY. D11 (experiments/d11-glossary-test/DESIGN.md
// §3; decision 2026-10-25) tests whether the old chemistry MT's better term consistency was a
// glossary effect, so it must send what the old MT was actually sent. The glossary VALUES are the
// March file; the SENDING RULES changed after June: C18 (`a9e334ed3`) omits both values of a
// contested headword, and §C116 (`462a00a4a`) matches a headword of ≤ 3 characters
// case-sensitively as a whole word. These two functions are June's rules, copied VERBATIM from
// `7658de896` (`formatGlossary` in tools/lib/malstadur-api.js and `filterGlossaryForText` here)
// and renamed. Do not "fix" them: their defects (a wrong-sense substring match, a contradiction
// on the wire) are what D11 measures. Pinned by tools/__tests__/api-translate-june-wire.test.js.

// ── verbatim from 7658de896:tools/lib/malstadur-api.js (formatGlossary) ──
export function formatGlossaryJune(terms, { domain = 'chemistry', approvedOnly = true } = {}) {
  const filtered = approvedOnly ? terms.filter((t) => t.status === 'approved') : terms;

  return {
    domain,
    sourceLanguage: 'en',
    targetLanguage: 'is',
    terms: filtered.map((t) => ({
      sourceWord: t.english,
      targetWord: t.icelandic,
    })),
  };
}

// ── verbatim from 7658de896:tools/api-translate.js (filterGlossaryForText) ──
export function filterGlossaryForTextJune(glossary, text) {
  if (!glossary) return null;
  const lowerText = text.toLowerCase();
  const filtered = glossary.terms.filter((t) => lowerText.includes(t.sourceWord.toLowerCase()));
  if (filtered.length === 0) return null;
  return { ...glossary, terms: filtered };
}

// ─── Chunk Splitting ────────────────────────────────────────────────

/**
 * Default max chars per chunk. Modules under this size are sent as-is.
 * Modules over this are split at SEG boundaries.
 * The API appears to truncate around 33-35KB; we use 25KB to leave room for glossary overhead.
 */
const DEFAULT_MAX_CHUNK_CHARS = 25000;

/**
 * Split segment file at <!-- SEG: --> boundaries into chunks ≤ maxChars.
 * Each chunk contains one or more complete segments (never splits mid-segment).
 * @param {string} text - Full segment file content
 * @param {number} maxChars - Maximum characters per chunk
 * @returns {string[]} Array of chunks, each a valid segment file fragment
 */
export function splitAtSegBoundaries(text, maxChars) {
  // Split into individual segments (each starting with <!-- SEG: -->)
  const segPattern = /(?=<!-- SEG:)/g;
  const parts = text.split(segPattern).filter((p) => p.trim().length > 0);

  if (parts.length === 0) return [text];

  const chunks = [];
  let current = '';

  for (const part of parts) {
    if (current.length + part.length > maxChars && current.length > 0) {
      chunks.push(current);
      current = part;
    } else {
      current += part;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

// ─── Translation ────────────────────────────────────────────────────

/**
 * Translate a single chunk via the API with glossary and retry logic.
 *
 * B4-D11: id-anchored [[term:text|id]]/[[fn:text|id]] markers are opaque to the
 * API (it doesn't translate inside them). The chunk is rewritten to paired
 * [[term]]text[[/term]] form for the wire (stripTermFnToPaired), and ids are
 * restored immediately after each translateAuto call (reattachIds) — before
 * the existing post-processing chain, which continues to operate on the
 * original id-anchored on-disk form.
 *
 * §C82 fix round 1, Finding 2: `glossarySent` on the return value reports
 * whether the API CALL WHOSE RESULT WAS USED actually carried a glossary —
 * it is outcome, not the caller's intent (the `glossary` parameter). It is
 * false whenever filterGlossaryForText finds no term in this chunk's text,
 * and false again on the truncation-retry path below, which unconditionally
 * drops the glossary and REPLACES the first response.
 * ⚠️ `usage` is passed through from the client VERBATIM and is an OBJECT
 * (`{units, cost}`) — see tools/lib/malstadur-api.js, whose three JSDoc sites
 * and `createUsageTracker().record()` both say so. This line claimed `number`
 * until 2026-08-16, and the caller's `+= || 0` believed it, persisting the
 * string `"0[object Object]"` into every sidecar. Normalize with `usageUnits()`
 * before doing arithmetic on it.
 * D11: `opts.wire === 'june'` selects June's per-chunk filter (`filterGlossaryForTextJune`);
 * anything else is today's. The wire rides in this options argument, never on the glossary
 * object, which IS the outbound request body (see `formatGlossary`).
 * @returns {{ text: string, usage: object, mismatches: Array, unwrapped: Array, glossarySent: boolean }}
 */
export async function translateChunk(
  client,
  chunkText,
  glossary,
  verbose,
  chunkLabel,
  { wire } = {}
) {
  const { wireText, segments } = stripTermFnToPaired(chunkText);
  const filterForWire = wire === 'june' ? filterGlossaryForTextJune : filterGlossaryForText;
  const filteredGlossary = filterForWire(glossary, chunkText);
  const translateOpts = { targetLanguage: 'is' };
  let glossarySent = false;
  if (filteredGlossary) {
    translateOpts.glossaries = [filteredGlossary];
    glossarySent = true;
  }

  // Order matters (Finding A): repairSegTags must run on the paired-form
  // output BEFORE reattachIds. reattachIds looks up captured term/fn ids by
  // the SEG id that rode the wire — if the API mangled that id (e.g. an
  // inserted hyphen), the lookup misses and the segment passes through
  // UNCHANGED, leaking colon-less [[term]]/[[fn]] wire form with no mismatch
  // recorded. repairSegTags fixes exactly that class of mangle, so running it
  // first means reattachIds always sees a clean id.
  let result = await client.translateAuto(wireText, translateOpts);
  let output = result.text;
  assertNoControlChars(output, chunkLabel);
  output = normalizeUnicode(output);
  output = repairSegTags(chunkText, output);
  let unwrap = unwrapInventedMarkers(output);
  output = unwrap.text;
  let unwrapped = unwrap.unwrapped;
  let reattach = reattachIds(output, segments);
  output = reattach.text;
  let mismatches = reattach.mismatches;

  // Validate — retry without glossary if truncated
  if (chunkDefect(chunkText, output)) {
    if (filteredGlossary) {
      if (verbose) {
        console.error(
          `\n    ${chunkLabel}: truncated with glossary (${filteredGlossary.terms.length} terms), retrying without...`
        );
      }
      result = await client.translateAuto(wireText, { targetLanguage: 'is' });
      output = result.text;
      assertNoControlChars(output, chunkLabel);
      output = normalizeUnicode(output);
      output = repairSegTags(chunkText, output);
      // The retry sends no glossary, so the §C67 hallucination is unlikely here
      // — but "unlikely" is not "impossible", and a second path that silently
      // skips a repair is exactly how a fix half-ships.
      unwrap = unwrapInventedMarkers(output);
      output = unwrap.text;
      // REPLACES rather than appends, deliberately: the retry discards the
      // first response entirely, so the main path's unwraps describe text that
      // no longer exists. Concatenating would over-report.
      unwrapped = unwrap.unwrapped;
      reattach = reattachIds(output, segments);
      output = reattach.text;
      mismatches = reattach.mismatches;
      // The USED result (this retry's) carried no glossary, regardless of
      // whether the discarded first attempt did.
      glossarySent = false;
    }

    const defect = chunkDefect(chunkText, output);
    if (defect) throw new Error(`${chunkLabel}: ${defect}`);
  }

  return { text: output, usage: result.usage, mismatches, unwrapped, glossarySent };
}

/**
 * Why a chunk's response cannot be used, or null when it can.
 *
 * Two truncation detectors, in order: the SEG-marker COUNT, then the per-segment VALUE
 * check (§C183). 🔴 The count alone cannot see a one-segment chunk that came back short —
 * it still carries exactly one marker, and chemistry's longest table summary (m68865,
 * 24,833 characters) rides alone in its chunk. Both lead to the same refusal: a
 * truncated segment would replace a good translation under `--force`.
 *
 * @param {string} chunkText the EN chunk as sent (on-disk form)
 * @param {string} output the post-processed IS response (on-disk form)
 * @returns {string|null}
 */
function chunkDefect(chunkText, output) {
  if (!validateMarkers(chunkText, output)) {
    const inputCount = (chunkText.match(/<!-- SEG:/g) || []).length;
    const outputCount = (output.match(/<!-- SEG:/g) || []).length;
    return (
      `segment marker mismatch: input has ${inputCount}, output has ${outputCount}. ` +
      `API may have truncated the response. ${responseEvidence(output)}`
    );
  }
  // The count above matches even when a marker was cut or mangled; compare the ids.
  const idDefect = idSetDefect(chunkText, output);
  if (idDefect) return idDefect;
  const suspects = truncationSuspectsBySegment(chunkText, output);
  if (suspects.length === 0) return null;
  const detail = suspects
    .map(
      (s) =>
        `${s.segId} (${s.reason}: EN ${s.enLen} → IS ${s.isLen} chars, ratio ${s.ratio}; ` +
        `IS ends "…${s.isTail}")`
    )
    .join('; ');
  return (
    `possible truncation in ${suspects.length} segment(s): ${detail}. ` +
    `Refusing to write — the SEG count matched, so only the segment VALUES show it.`
  );
}

/** How much of each end of a refused response the refusal message keeps. */
const EVIDENCE_CHARS = 160;

/**
 * What a refused response actually said, bounded and on one line (§C196 ⑥).
 *
 * A refusal is paid for, and it is the only record of what came back. §C183's buy got
 * m68867's one-segment request back with NO SEG marker, twice, and "output has 0" was all
 * that survived, so the cause could not be diagnosed without paying again. JSON-quoting
 * keeps the message on one line and makes stray whitespace and control characters visible.
 *
 * @param {string} output the post-processed response the check refused
 * @returns {string}
 */
function responseEvidence(output) {
  const q = (s) => JSON.stringify(s);
  if (output.length <= 2 * EVIDENCE_CHARS) {
    return `Response (${output.length} chars): ${q(output)}`;
  }
  return (
    `Response (${output.length} chars) begins ${q(output.slice(0, EVIDENCE_CHARS))} … ` +
    `ends ${q(output.slice(-EVIDENCE_CHARS))}`
  );
}

/**
 * The id-set half of the truncation check, shared by the chunk and the module level.
 * A missing EN id is a segment whose marker was cut or mangled, so neither value leg
 * ever judged it (segmentIdSetDelta).
 * @param {string} enText
 * @param {string} isText
 * @returns {string|null}
 */
function idSetDefect(enText, isText) {
  const { missing, extra } = segmentIdSetDelta(enText, isText);
  if (missing.length === 0 && extra.length === 0) return null;
  const parts = [];
  if (missing.length) parts.push(`missing from the response: ${missing.join(', ')}`);
  if (extra.length) parts.push(`not in the source: ${extra.join(', ')}`);
  return (
    `segment id set differs — ${parts.join('; ')}. The SEG count may still match: a marker ` +
    `cut before its "-->", or an id the repairs could not restore. Refusing to write.`
  );
}

/** Derive a module id (mNNNNN) from an mt-output output path. */
export function moduleIdFromOutputPath(outputPath) {
  return path.basename(outputPath).replace('-segments.is.md', '');
}

/**
 * The GUARDED CORE of every paid translation: chunk → `translateChunk` (per-chunk id-set
 * and truncation checks, retry without glossary) → reassemble → the module-level checks.
 * It WRITES NOTHING.
 *
 * 🔴 §C183: this is the only route to the API. A full run (`translateModule`) and a
 * top-up (`topUpModule`) both call it, so every guard wired in here covers both. A top-up
 * that built its own send/splice would have bought the summaries with no guard at all.
 * Throws on any defect that makes the output unusable; a Greek loss and a bracket delta
 * are returned, not thrown — the caller writes the paid-for text and holds it back.
 *
 * @param {object} client the Málstaður client (`translateAuto`)
 * @param {string} input an EN segment file's text (a whole module, or a top-up's wire text)
 * @param {object|null} glossary
 * @param {boolean} verbose
 * @param {number} maxChunk
 * @param {{moduleId: string, where: string, wire?: 'today'|'june'}} ctx names used in messages,
 *   and the glossary sending rules (D11; omitted = today's)
 */
export async function translateSegmentText(client, input, glossary, verbose, maxChunk, ctx) {
  const { moduleId, where, wire } = ctx;

  // Split if too large for a single API call
  const chunks = splitAtSegBoundaries(input, maxChunk);
  const needsSplitting = chunks.length > 1;

  if (needsSplitting && verbose) {
    console.error(`\n    Splitting into ${chunks.length} chunks (${input.length} chars total)`);
  }

  let totalUsage = 0;
  const translatedChunks = [];
  const mismatches = [];
  const unwrapped = [];
  // §C82 fix round 1, Finding 2: `glossary` (the parameter) records what the
  // CALLER asked for, not what actually reached the API — filterGlossaryForText
  // can drop it per-chunk (no term matches that chunk's text) and the truncation
  // retry in translateChunk always drops it. Count the chunks whose actual API
  // call carried one, so the run record can report outcome alongside intent.
  let chunksWithGlossary = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunkLabel = needsSplitting ? `chunk ${i + 1}/${chunks.length}` : moduleId;
    if (needsSplitting && verbose) {
      const segCount = (chunks[i].match(/<!-- SEG:/g) || []).length;
      console.error(`    ${chunkLabel}: ${chunks[i].length} chars, ${segCount} segments`);
    }

    const result = await translateChunk(client, chunks[i], glossary, verbose, chunkLabel, {
      wire,
    });
    translatedChunks.push(result.text);
    // usageUnits(), not `|| 0`: the client returns an OBJECT and `0 + {}` is
    // string concatenation, not addition. See run-record.js's usageUnits docs.
    totalUsage += usageUnits(result.usage);
    if (result.glossarySent) chunksWithGlossary++;
    if (result.mismatches && result.mismatches.length) mismatches.push(...result.mismatches);
    if (result.unwrapped && result.unwrapped.length) unwrapped.push(...result.unwrapped);
  }

  // Reassemble chunks
  let output = translatedChunks.join('');

  // Repair markers the API glued onto the end of the preceding segment's text.
  // Their count is correct so validateMarkers() wouldn't catch them, but a
  // line-based consumer would silently drop the preceding segment. Surface the
  // condition (it indicates MT mangling) and fix it at the source.
  const { text: normalizedOutput, fixed: markersNormalized } = normalizeSegMarkers(output);
  output = normalizedOutput;
  if (markersNormalized > 0) {
    console.error(
      `  Note: normalized ${markersNormalized} inline SEG marker(s) the MT API ran onto the previous line`
    );
  }

  // Final validation: total segment count must match
  if (!validateMarkers(input, output)) {
    const inputCount = (input.match(/<!-- SEG:/g) || []).length;
    const outputCount = (output.match(/<!-- SEG:/g) || []).length;
    throw new Error(
      `Reassembled output has ${outputCount} segments but input has ${inputCount}. ` +
        `Split/reassemble lost segments.`
    );
  }

  // Finding A.2 — leak-guard backstop. The A.1 reorder (repairSegTags before
  // reattachIds) closes the common case, but if a SEG-id mangle survives
  // repairSegTags (outside its known repair strategies), reattachIds's
  // per-id lookup still misses and a wire-only (colon-less) [[term]]/[[fn]]
  // token can reach this point. cnxml-inject.js only recognizes the
  // id-anchored colon form ([[term:text|id]]) — writing the wire form would
  // silently lose the term/fn wrapper, class, and id downstream. Fail loud
  // instead of writing it.
  if (WIRE_ONLY_PAIRED_TOKEN_RE.test(output)) {
    const leaked = output.match(WIRE_ONLY_PAIRED_TOKEN_RE)[0];
    throw new Error(
      `${moduleId}: a wire-only paired marker (${leaked}; one of ` +
        `${PAIRED_WIRE_TYPES.join('/')}) survived to write in ` +
        `${where} — a SEG-id mangle that repairSegTags did not fix, or an ` +
        `otherwise-unresolved marker. Refusing to write corrupted output.`
    );
  }

  // §C183: the id sets again, on the REASSEMBLED text — normalizeSegMarkers and the join
  // run after the per-chunk check, so this is the last look before any write.
  const moduleIdDefect = idSetDefect(input, output);
  if (moduleIdDefect) throw new Error(`${moduleId}: ${moduleIdDefect}`);

  // §C183 guard ①: Greek letters the MT substituted, per segment. A LOSS holds the
  // module back (classifyModuleOutcome) but the text is still written — it was paid for,
  // and one wrong symbol leaves the rest usable. An ADDITION alone is reported, not held:
  // the MT turns spelled-out names ("lambda") into symbols. See greekConservationBySegment.
  const greekFindings = greekConservationBySegment(input, output);
  const greekLost = greekFindings.filter((g) => g.lost.length > 0);
  const greekAdded = greekFindings.filter((g) => g.lost.length === 0);

  // §C82 fix round 1, Finding 1: every value the run record needs is computed HERE,
  // before the caller's write, so nothing that can throw sits between the segment write
  // and the provenance write. (This used to be computed in that window.)
  const bracketDelta = bracketMarkerDelta(input, output);

  return {
    output,
    usage: totalUsage,
    chunksWithGlossary,
    chunksTotal: chunks.length,
    markersNormalized,
    mismatches,
    unwrapped,
    greekLost,
    greekAdded,
    bracketDelta,
  };
}

/**
 * The run record for one paid call of `translateSegmentText` over `input`.
 * `glossaryWire` defaults to `'today'` when a glossary was sent and is `null` when none was:
 * with no glossary, no sending rule applied.
 */
function runRecordFor(input, r, glossary, glossaryArm, glossaryWire) {
  return buildRunRecord({
    chars: input.length,
    usage: r.usage,
    estimatedIsk: estimateIsk(input.length),
    markersNormalized: r.markersNormalized,
    mismatches: r.mismatches,
    bracketDelta: r.bracketDelta,
    unwrapped: r.unwrapped,
    glossaryArm: glossaryArm ?? (glossary ? 'glossary' : 'no-glossary'),
    glossaryWire: glossary ? (glossaryWire ?? 'today') : null,
    glossaryHash: glossaryContentHash(glossary),
    glossaryTermCount: glossary?.terms?.length ?? null,
    chunksWithGlossary: r.chunksWithGlossary,
    chunksTotal: r.chunksTotal,
    greekLost: r.greekLost,
    greekAddedCount: r.greekAdded.length,
  });
}

/**
 * The per-module diagnostics, printed AFTER the provenance write: none is needed to build
 * the record, and an EPIPE on a broken stderr must not cost us the sidecar.
 */
function printModuleNotes(moduleId, r) {
  // B3: surface any inline bracket-marker loss/add at the producer, per module. This
  // is a module-level aggregate: a drop in one segment and a spurious add of the same
  // type in another cancel to zero and won't be reported — acceptable for a non-gating
  // diagnostic (any non-cancelling loss still surfaces here and in the run summary).
  // §C82: the per-segment, all-types instrument that DOES catch the cancelling case
  // is bracketMarkerDeltaBySegment; the loop's A3 gate uses that one, not this.
  const bracketNote = formatBracketDelta(moduleId, r.bracketDelta);
  if (bracketNote) console.error(`  Note: ${bracketNote}`);

  // §C67 class 3: markers the MT invented around glossary target words and we
  // removed. Reported, never silent — the rate is the input to deciding whether
  // a glossary is safe to send at its current size.
  if (r.unwrapped.length) {
    const types = [...new Set(r.unwrapped.map((u) => u.type))].join(', ');
    console.error(
      `  Note: ${moduleId}: removed ${r.unwrapped.length} invented glossary marker(s) — ${types}`
    );
  }

  if (r.greekLost.length) {
    const shown = r.greekLost
      .map((g) => `${g.segId} ${g.lost.join('')}→${g.added.join('') || '∅'}`)
      .join('; ');
    console.error(
      `  Note: ${moduleId}: Greek letter(s) LOST in ${r.greekLost.length} segment(s) — ${shown}`
    );
  }
  if (r.greekAdded.length) {
    console.error(
      `  Note: ${moduleId}: Greek letter(s) ADDED in ${r.greekAdded.length} segment(s) ` +
        `(usually a spelled-out name the MT turned into a symbol) — not held back`
    );
  }
}

/**
 * Translate a single module file via the API.
 * Automatically splits large modules at SEG boundaries to avoid API truncation.
 * Filters glossary to terms in source text. Retries without glossary on truncation.
 * `glossaryWire: 'june'` (D11, `--june-wire`) filters by June's rules and records it.
 */
export async function translateModule(
  client,
  inputPath,
  outputPath,
  glossary,
  verbose,
  maxChunk = DEFAULT_MAX_CHUNK_CHARS,
  { glossaryArm, glossaryWire } = {}
) {
  const input = fs.readFileSync(inputPath, 'utf8');
  const moduleId = path.basename(inputPath, '-segments.en.md');
  const r = await translateSegmentText(client, input, glossary, verbose, maxChunk, {
    moduleId,
    where: outputPath,
    wire: glossaryWire,
  });
  // Built before the write, for the same reason as the values it reads (Finding 1).
  const run = runRecordFor(input, r, glossary, glossaryArm, glossaryWire);

  // Write output
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  if (isMtLocked(outputPath)) throw lockedDuringRunError(outputPath, moduleId); // §C253 F1
  fs.writeFileSync(outputPath, r.output, 'utf8');

  // B2: stamp producer provenance next to the segment file.
  // §C82 prerequisite 2: it now also carries the run record. Without this the
  // in-pipeline repairs erase their own evidence — the counters exist nowhere
  // else once this function returns.
  writeProvenance(outputDir, moduleIdFromOutputPath(outputPath), { tool: 'api-translate', run });

  // Copy -links.json if it exists
  const linksFilename = path.basename(inputPath).replace('-segments.en.md', '-segments-links.json');
  const linksSource = path.join(path.dirname(inputPath), linksFilename);
  if (fs.existsSync(linksSource)) {
    const linksDest = path.join(outputDir, linksFilename);
    fs.copyFileSync(linksSource, linksDest);
  }

  printModuleNotes(moduleId, r);

  return {
    chars: input.length,
    usage: r.usage,
    markersNormalized: r.markersNormalized,
    mismatches: r.mismatches,
    bracketDelta: r.bracketDelta,
    unwrapped: r.unwrapped,
    greekLost: r.greekLost,
    greekAdded: r.greekAdded,
  };
}

/**
 * §C183 — TOP UP a module whose IS already exists: buy only the EN segments it lacks and
 * splice them in. Every existing segment stays byte-identical (`spliceTopUp` proves it),
 * which is what makes this safe over `02-mt-output`'s hand repairs, unlike `--force`.
 *
 * Everything that can refuse happens BEFORE the spend or before the first write: drift
 * (an IS id the EN lacks), a missing or foreign provenance sidecar, any guard in
 * `translateSegmentText`, and the splice's own invariants.
 *
 * Provenance: the sidecar is carried over whole — `run` untouched (it describes the buy
 * that produced the rest of the file, and `chapter-term-check` / `compute-glossary-subset`
 * read its arm), `schemaVersion` untouched (the latter filters on `=== 2`), any other key
 * kept — with `generatedAt` RE-STAMPED (the battery reads it as the MT's vintage) and this
 * run appended to `topUps`. ⚠️ The `-links.json` is deliberately left alone: a top-up
 * adds segments, and the links file is not one.
 *
 * @returns {Promise<{toppedUp: number, chars: number, usage: number, markersNormalized: number,
 *   mismatches: Array, bracketDelta: object, unwrapped: Array, greekLost: Array,
 *   greekAdded: Array}>} the guard values describe the NEW segments only
 */
export async function topUpModule(
  client,
  inputPath,
  outputPath,
  glossary,
  verbose,
  maxChunk = DEFAULT_MAX_CHUNK_CHARS,
  { glossaryArm } = {}
) {
  const enText = fs.readFileSync(inputPath, 'utf8');
  const isText = fs.readFileSync(outputPath, 'utf8');
  const moduleId = path.basename(inputPath, '-segments.en.md');
  const outputDir = path.dirname(outputPath);
  const sidecarId = moduleIdFromOutputPath(outputPath);

  const plan = planTopUp(enText, isText);
  const action = topUpAction(plan);
  if (action === 'refuse') {
    throw new Error(
      `${moduleId}: the IS carries id(s) the EN no longer has (${plan.extra.join(', ')}) — ` +
        `different vintages, not an additive change. Refusing to top up.`
    );
  }
  if (action === 'skip') {
    return {
      toppedUp: 0,
      chars: 0,
      usage: 0,
      markersNormalized: 0,
      mismatches: [],
      bracketDelta: {},
      unwrapped: [],
      greekLost: [],
      greekAdded: [],
    };
  }

  // Before the spend: a module whose sidecar cannot be carried over must not be bought.
  const prior = readProvenance(outputDir, sidecarId); // throws on malformed JSON / unknown tool
  if (!prior) {
    throw new Error(
      `${moduleId}: no provenance sidecar next to ${outputPath} — refusing to top up an IS ` +
        `whose producer is unknown. Run: node tools/backfill-provenance.js --book <book>`
    );
  }
  if (prior.tool !== 'api-translate') {
    throw new Error(
      `${moduleId}: its IS was produced by ${prior.tool}, not api-translate — refusing to ` +
        `splice api-translate segments into it.`
    );
  }

  const r = await translateSegmentText(client, plan.wireText, glossary, verbose, maxChunk, {
    moduleId,
    where: outputPath,
  });
  const { text } = spliceTopUp(enText, isText, r.output); // throws before any write
  const at = new Date().toISOString();
  const payload = {
    ...prior,
    generatedAt: at,
    topUps: [
      ...(prior.topUps ?? []),
      {
        at,
        priorGeneratedAt: prior.generatedAt,
        ids: plan.missing,
        run: runRecordFor(plan.wireText, r, glossary, glossaryArm),
      },
    ],
  };

  if (isMtLocked(outputPath)) throw lockedDuringRunError(outputPath, `${moduleId} (top-up)`); // §C253 F1
  fs.writeFileSync(outputPath, text, 'utf8');
  writeProvenancePayload(outputDir, sidecarId, payload);

  printModuleNotes(moduleId, r);

  return {
    toppedUp: plan.missing.length,
    chars: plan.wireText.length,
    usage: r.usage,
    markersNormalized: r.markersNormalized,
    mismatches: r.mismatches,
    bracketDelta: r.bracketDelta,
    unwrapped: r.unwrapped,
    greekLost: r.greekLost,
    greekAdded: r.greekAdded,
  };
}

/**
 * Why the guarded core's results make each segment unfit to select, by id: a bracket-marker
 * delta, a lost Greek letter, or an id-reattach mismatch (where `reattachIds` has already put
 * the English back). Such a segment is `held`: a transport defect, never an untranslated answer.
 * @returns {Map<string, string>}
 */
function heldReasons(wireText, r) {
  const held = new Map();
  const add = (id, why) => held.set(id, held.has(id) ? `${held.get(id)}; ${why}` : why);
  const { bySegment } = bracketMarkerDeltaBySegment(wireText, r.output);
  for (const [id, delta] of Object.entries(bySegment)) {
    add(id, `bracket-marker delta ${formatDeltaParts(delta)}`);
  }
  for (const g of r.greekLost) {
    add(g.segId, `Greek letter(s) lost ${g.lost.join('')}→${g.added.join('') || '∅'}`);
  }
  for (const mm of r.mismatches) {
    add(mm.segId, `id-reattach mismatch (${mm.type}: expected ${mm.expected}, got ${mm.got})`);
  }
  return held;
}

/**
 * §2.3 (plan 2026-10-10) — RE-REQUEST chosen segments that came back untranslated, and write
 * each accepted answer to layer 1s (`02-mt-selected/`). Layer 1 (`02-mt-output/`) is only read:
 * this is the route for segments `--top-up` cannot reach (they are present, in English) and
 * that `--force` would reach only by reverting a module's hand repairs.
 *
 * Up to `MAX_ATTEMPTS` sends, each through `translateSegmentText`, so every paid-run guard
 * covers it. Per attempt: plan the pending ids (a refusal on attempt 1 throws before any send),
 * send, classify each answer — `translated`, `untranslated`, `held` (marker/Greek/reattach
 * defect, or a body the writer would refuse) or `refused` (the whole response refused) — LOG
 * the attempt (before any overlay write, so a paid attempt is recorded even if the write
 * refuses), then write the translated ids. "Untranslated twice" counts ANSWERS across runs
 * (`readRerequestOutcomes`): a flagged id is never sent again; a refused one may be.
 *
 * @param {object} client the Málstaður client (`translateAuto`)
 * @param {{bookDir: string, chapterDir: string, stem: string, ids: string[]}} unit `bookDir`
 *   is an absolute `…/books/<slug>`
 * @param {object|null} glossary
 * @param {boolean} verbose
 * @param {number} [maxChunk]
 * @param {{glossaryArm: string, commit: string, runId: string, now?: () => Date}} ctx
 * @returns {Promise<{accepted: string[], flagged: string[], failed: string[], attempts: number,
 *   chars: number}>} `flagged`: two untranslated answers; `failed`: pending for another reason
 */
export async function rerequestModule(
  client,
  unit,
  glossary,
  verbose,
  maxChunk = DEFAULT_MAX_CHUNK_CHARS,
  ctx
) {
  const { bookDir, chapterDir, stem, ids } = unit;
  const { glossaryArm, commit, runId, now = () => new Date() } = ctx;
  const where = { bookDir, chapterDir, stem };
  const enText = fs.readFileSync(
    path.join(bookDir, '02-for-mt', chapterDir, `${stem}-segments.en.md`),
    'utf8'
  );
  const overlayPath = path.join(bookDir, LAYER_DIRS.selected, chapterDir, `${stem}-selected.json`);
  // The unit's lock lives beside its layer-1 file; runRerequestMode refused it if locked at the plan.
  const mtOutputPath = path.join(bookDir, LAYER_DIRS.pure, chapterDir, `${stem}-segments.is.md`);
  const accepted = [];
  const flagged = [];
  let pending = [...ids];
  let attempts = 0;
  let chars = 0;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS && pending.length > 0; attempt++) {
    const base = readBase(where);
    const plan = planRerequest({
      enText,
      baseText: base.parsed.text,
      ids: pending,
      selectedKeys: readSelectedKeys(where),
      untranslatedCounts: readRerequestOutcomes(where),
    });
    const describe = (list) => list.map((x) => `${x.id}: ${x.why}`).join('; ');
    if (attempt === 1 && plan.refused.length > 0) {
      throw new Error(
        `${stem}: refusing to re-request — ${describe(plan.refused)}. Nothing was sent.`
      );
    }
    const unexpected = plan.refused.filter((x) => x.why !== 'already-flagged');
    if (unexpected.length > 0) {
      throw new Error(`${stem}: attempt ${attempt} refused ${describe(unexpected)} (a bug)`);
    }
    flagged.push(...plan.refused.map((x) => x.id));
    pending = plan.requested;
    if (pending.length === 0) break;

    attempts = attempt;
    chars += plan.wireText.length;
    let results;
    let error = null;
    let run = null;
    try {
      const r = await translateSegmentText(client, plan.wireText, glossary, verbose, maxChunk, {
        moduleId: stem,
        where: overlayPath,
      });
      run = runRecordFor(plan.wireText, r, glossary, glossaryArm);
      const held = heldReasons(plan.wireText, r);
      results = classifyAttempt({ enText, responseText: r.output, ids: pending }).map((x) =>
        held.has(x.segmentId) ? { ...x, outcome: 'held', reason: held.get(x.segmentId) } : x
      );
    } catch (err) {
      error = err.message;
      results = pending.map((segmentId) => ({
        segmentId,
        outcome: 'refused',
        body: null,
        reason: null,
      }));
    }
    appendRerequestLog({
      ...where,
      record: {
        schema: REREQUEST_SCHEMA,
        module: stem,
        runId,
        at: now().toISOString(),
        attempt,
        commit,
        glossaryArm,
        ids: pending,
        chars: plan.wireText.length,
        estimatedIsk: estimateIsk(plan.wireText.length),
        error,
        run,
        results,
      },
    });

    const ok = results.filter((x) => x.outcome === 'translated');
    if (ok.length > 0) {
      // A requested id is never in the overlay (`already-selected`), so its base body IS its
      // layer-1 body — the one the entry's `beforeSha256` pins.
      const bodies = new Map(base.parsed.records.map((rec) => [rec.key, rec.body]));
      if (isMtLocked(mtOutputPath)) throw lockedDuringRunError(mtOutputPath, stem); // §C253 F1
      writeSelectedOverlay({
        ...where,
        entries: ok.map((x) => ({
          segmentId: x.segmentId,
          occurrence: 0,
          text: x.body,
          beforeSha256: crypto.createHash('sha256').update(bodies.get(x.segmentId)).digest('hex'),
          run: runId,
          commit,
          rule: REREQUEST_RULE,
          gate: { check: 'detectResidue', untranslated: false, attempt },
        })),
      });
      accepted.push(...ok.map((x) => x.segmentId));
      const done = new Set(ok.map((x) => x.segmentId));
      pending = pending.filter((id) => !done.has(id));
    }
  }

  const counts = readRerequestOutcomes(where);
  const failed = [];
  for (const id of pending) ((counts.get(id) ?? 0) >= 2 ? flagged : failed).push(id);
  return { accepted, flagged, failed, attempts, chars };
}

/**
 * The re-request dry run, as printed. Pure, so its content is pinned by tests that do not
 * depend on the real tree's vintage (the real 8 ids stop planning once they are bought).
 *
 * @param {{modules: Array<{chapterDir: string, stem: string, ids: Array<{id: string,
 *   chars: number}>, wireChars: number, recordedArm: string|null,
 *   recordedTermCount: number|null}>, statedArm: string|null, commit: string|null,
 *   commitProblems: string[]}} args
 * @returns {string}
 */
export function formatRerequestDryRun({ modules, statedArm, commit, commitProblems }) {
  const segments = modules.reduce((n, m) => n + m.ids.length, 0);
  const wire = modules.reduce((n, m) => n + m.wireChars, 0);
  const isk = estimateIsk(wire);
  const lines = [
    '',
    'Re-request dry run — nothing is sent.',
    `Re-request: ${modules.length} module(s), ${segments} segment(s)`,
  ];
  for (const m of modules) {
    const arm =
      m.recordedArm === null
        ? 'no recorded arm'
        : `${m.recordedArm}${m.recordedTermCount === null ? '' : `, ${m.recordedTermCount} term(s)`}`;
    lines.push(`  ${m.chapterDir}/${m.stem} (bought with: ${arm})`);
    for (const { id, chars } of m.ids) lines.push(`    ${id}  ${chars.toLocaleString()} chars`);
    lines.push(`    wire: ${m.wireChars.toLocaleString()} chars`);
  }
  lines.push(`  Wire characters: ${wire.toLocaleString()}`);
  lines.push(
    `  Estimated cost: ~${isk.toFixed(0)} ISK per attempt ` +
      `(at most ${MAX_ATTEMPTS} per run: ~${(isk * MAX_ATTEMPTS).toFixed(0)} ISK)`
  );
  lines.push(
    statedArm
      ? `  Glossary arm: ${statedArm}`
      : `  ⚠️  No glossary arm given — the live run with these flags would be REFUSED. ${NO_ARM_HELP}`
  );
  lines.push(
    commitProblems.length === 0
      ? `  Commit: ${commit}`
      : `  ⚠️  the live run would refuse: ${commitProblems.join('; ')}`
  );
  lines.push('  Writes: 02-mt-selected/ only (layer 1s); 02-mt-output/ is not written.');
  return lines.join('\n');
}

/**
 * The commit a re-request's entries record: HEAD, provided every input file (each module's
 * layer-1 IS and its EN) is byte-identical to its blob there. The overlay and the log are the
 * run's OUTPUTS and are deliberately not checked, so an uncommitted earlier attempt does not
 * block a re-run.
 *
 * @param {{git: (args: string[]) => string, repoRoot: string, files: string[]}} args `files`
 *   repo-relative
 * @returns {string} the full sha
 * @throws listing every input that differs from HEAD
 */
export function resolveRerequestCommit({ git, repoRoot, files }) {
  const commit = resolveCommit(git, 'HEAD');
  const problems = filesAtCommitProblems({ git, repoRoot, commit, files });
  if (problems.length > 0) {
    throw new Error(`the re-request's inputs are not as committed: ${problems.join('; ')}`);
  }
  return commit;
}

/**
 * A sortable run id: UTC time to the second plus 8 random hex digits — the format
 * `tools/ai-review/records.js` `mintRunId` uses. Not imported from there: that module's
 * `config.js` imports this file, which would put it in an import cycle.
 */
function mintRerequestRunId(now = new Date()) {
  const stamp = now
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '');
  return `${stamp}-${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * `main()`'s `--rerequest` branch. Resolves the book from this file's own location (never from
 * cwd), plans every module, and refuses before a client exists on any planner refusal, a
 * locked module or (live only) an input that differs from HEAD. Sets `process.exitCode`
 * rather than exiting, so nothing printed is cut off.
 */
async function runRerequestMode(args, { glossary, statedArm }) {
  const fail = (message) => {
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  };
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const bookDir = path.join(repoRoot, 'books', args.book);
  const rel = (abs) => path.relative(repoRoot, abs).split(path.sep).join('/');

  let ids;
  try {
    ids = parseRerequestIds(args.rerequest);
  } catch (err) {
    return fail(`${err.message}. Nothing was sent.`);
  }
  const byModule = new Map();
  for (const id of ids) {
    const stem = id.split(':')[0];
    if (!byModule.has(stem)) byModule.set(stem, []);
    byModule.get(stem).push(id);
  }

  const forMt = path.join(bookDir, '02-for-mt');
  const chapterDirs = fs.existsSync(forMt)
    ? fs.readdirSync(forMt).filter((d) => /^(ch\d\d|appendices)$/.test(d))
    : [];
  const scope = args.chapter != null ? [formatChapter(args.chapter)] : chapterDirs;
  const units = [];
  const refusals = [];
  for (const [stem, stemIds] of byModule) {
    if (args.module && args.module !== stem) {
      return fail(`${stem} is outside --module ${args.module}. Nothing was sent.`);
    }
    const found = scope.filter((d) => fs.existsSync(path.join(forMt, d, `${stem}-segments.en.md`)));
    if (found.length !== 1) {
      return fail(
        `${stem}: ${found.length === 0 ? 'no' : 'more than one'} 02-for-mt file in scope. ` +
          'Nothing was sent.'
      );
    }
    const chapterDir = found[0];
    const enPath = path.join(forMt, chapterDir, `${stem}-segments.en.md`);
    const isPath = path.join(bookDir, '02-mt-output', chapterDir, `${stem}-segments.is.md`);
    if (isMtLocked(isPath)) {
      const why =
        lockKindOf(isPath) === 'freeze'
          ? 'LOCKED by the study freeze (G1.7); the marker must not be cleared'
          : 'LOCKED (editing started)';
      return fail(`${chapterDir}/${stem} is ${why}. Nothing was sent.`);
    }
    const where = { bookDir, chapterDir, stem };
    let plan;
    try {
      const enText = fs.readFileSync(enPath, 'utf8');
      plan = planRerequest({
        enText,
        baseText: readBase(where).parsed.text,
        ids: stemIds,
        selectedKeys: readSelectedKeys(where),
        untranslatedCounts: readRerequestOutcomes(where),
      });
      const enBodies = new Map(parseSegmentRecords(enText).map((r) => [r.segmentId, r.content]));
      refusals.push(...plan.refused.map((x) => `${x.id}: ${x.why}`));
      let recorded = null;
      try {
        recorded = JSON.parse(
          fs.readFileSync(
            path.join(bookDir, '02-mt-output', chapterDir, `${stem}-provenance.json`),
            'utf8'
          )
        ).run?.glossary;
      } catch {
        recorded = null;
      }
      units.push({
        chapterDir,
        stem,
        ids: plan.requested,
        files: [rel(isPath), rel(enPath)],
        dry: {
          chapterDir,
          stem,
          ids: plan.requested.map((id) => ({ id, chars: enBodies.get(id).length })),
          wireChars: plan.wireText.length,
          recordedArm: recorded?.arm ?? null,
          recordedTermCount: recorded?.termCount ?? null,
        },
      });
    } catch (err) {
      return fail(`${chapterDir}/${stem}: ${err.message}. Nothing was sent.`);
    }
  }
  if (refusals.length > 0) {
    for (const r of refusals) console.error(`  ⛔ ${r}`);
    return fail(`--rerequest refused ${refusals.length} id(s). Nothing was sent.`);
  }

  const git = makeGit({ cwd: repoRoot });
  const files = units.flatMap((u) => u.files);
  let commit = null;
  let commitProblems = [];
  try {
    commit = resolveRerequestCommit({ git, repoRoot, files });
  } catch (err) {
    commitProblems = [err.message];
  }

  if (args.dryRun) {
    console.log(
      formatRerequestDryRun({ modules: units.map((u) => u.dry), statedArm, commit, commitProblems })
    );
    if (units.length > 0) console.log(originCheckDryRunLine(units.length));
    return;
  }
  if (commitProblems.length > 0) return fail(`${commitProblems[0]}. Nothing was sent.`);

  // §C253 F4: the overlay write is a write to the unit's served MT, so the same origin check.
  if (units.length > 0) {
    const refusal = originGateRefusal({
      booksDir: bookDir,
      outputPaths: units.map((u) =>
        path.join(bookDir, '02-mt-output', u.chapterDir, `${u.stem}-segments.is.md`)
      ),
    });
    if (refusal) return fail(refusal);
  }

  let client;
  try {
    client = createClient({ rateDelayMs: args.rateDelay });
  } catch (err) {
    return fail(err.message);
  }
  const runId = mintRerequestRunId();
  console.log(`\nRe-request run ${runId} — glossary arm: ${statedArm}; commit ${commit}`);
  let bad = 0;
  for (const u of units) {
    try {
      const r = await rerequestModule(
        client,
        { bookDir, chapterDir: u.chapterDir, stem: u.stem, ids: u.ids },
        glossary,
        args.verbose,
        args.maxChunk,
        { glossaryArm: statedArm, commit, runId }
      );
      console.log(
        `  ${u.chapterDir}/${u.stem}: ${r.attempts} attempt(s), ${r.chars.toLocaleString()} chars — ` +
          `accepted ${r.accepted.length}, flagged ${r.flagged.length}, failed ${r.failed.length}`
      );
      for (const id of r.accepted) console.log(`    ✅ ${id}`);
      for (const id of r.flagged)
        console.log(`    🚩 ${id} (two untranslated answers: for editors)`);
      for (const id of r.failed) console.log(`    ❌ ${id} (see the log; may be re-sent)`);
      bad += r.flagged.length + r.failed.length;
    } catch (err) {
      // §C253 F1: locked between the plan and the overlay write; nothing was written for it.
      if (err.code === 'MT_LOCKED_DURING_RUN') {
        console.log(`  🔒 ${u.chapterDir}/${err.message}`);
        continue;
      }
      console.log(`  ❌ ${u.chapterDir}/${u.stem}: ${err.message}`);
      bad += u.ids.length;
    }
  }
  const usage = client.getUsage();
  console.log(
    `\n  API usage: ${usage.totalChars.toLocaleString()} chars, ~${usage.estimatedISK.toFixed(0)} ISK`
  );
  console.log('  Written: 02-mt-selected/ only (overlay + attempt log).');
  if (bad > 0) process.exitCode = 1;
}

// ─── Main ───────────────────────────────────────────────────────────

async function main() {
  const args = parseCliArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    process.exit(0);
  }
  requireBook(args);

  // Validate: --module requires --chapter (`== null` so chapter 0 / preface is valid)
  if (args.module && args.chapter == null) {
    console.error('Error: --module requires --chapter');
    process.exit(1);
  }

  // Refused on a dry run too: a flag that cannot be honoured is a contradiction.
  if (args.updateStatus) {
    console.error(UPDATE_STATUS_RETIRED);
    process.exit(1);
  }

  BOOKS_DIR = `books/${args.book}`;
  const mtInputDir = path.join(BOOKS_DIR, '02-for-mt');
  const mtOutputDir = path.join(BOOKS_DIR, '02-mt-output');

  // Load .env if API key not in environment
  if (!process.env.MALSTADUR_API_KEY) {
    const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const envVars = loadEnvFile(path.join(projectRoot, '.env'));
    if (envVars.MALSTADUR_API_KEY) {
      process.env.MALSTADUR_API_KEY = envVars.MALSTADUR_API_KEY;
    }
  }

  // §C183: a top-up never rewrites an existing segment; --force rewrites them all.
  if (args.topUp && args.force) {
    console.error(
      'Error: --top-up and --force contradict each other — a top-up keeps every existing ' +
        'segment byte-identical, --force re-buys them all. Pick one.'
    );
    process.exit(1);
  }

  // Plan 10-10 §2.3: the re-request writes layer 1s only, so every flag that rewrites layer 1
  // contradicts it. (--update-status is refused above for every mode.)
  if (args.rerequest != null) {
    const clash = [
      ['--force', args.force],
      ['--top-up', args.topUp],
      ['--june-wire', args.juneWire],
    ].filter(([, on]) => on);
    if (clash.length > 0) {
      console.error(
        `Error: --rerequest cannot be used with ${clash.map(([f]) => f).join(', ')}: it writes ` +
          'layer 1s (02-mt-selected/) only. Nothing was sent.'
      );
      process.exit(1);
    }
  }

  // Glossary arm — stated, never defaulted, on a live run (resolveGlossaryArm).
  const { arm: statedArm, flags: armFlags } = resolveGlossaryArm(args);
  if (armFlags.length > 1) {
    console.error(`Error: ${armFlags.join(' and ')} contradict each other; pick one glossary arm.`);
    process.exit(1);
  }
  if (!statedArm && !args.dryRun) {
    console.error(`Error: no glossary arm given — refusing a paid run. ${NO_ARM_HELP}`);
    process.exit(2);
  }

  // D11: June's wire changes how the WHOLE glossary is sent, so it means something only with
  // --full-glossary. Refused on a dry run too: it is a contradiction, not a missing arm.
  if (args.juneWire && statedArm !== 'glossary') {
    console.error(
      'Error: --june-wire needs --full-glossary: it sends the whole approved glossary by the ' +
        'rules the March–June MT was sent with. Nothing was sent.'
    );
    process.exit(1);
  }
  // A top-up's run record is carried over from the buy it extends, and topUpModule does not
  // take the wire, so a June top-up would send June's rows through today's filter.
  if (args.juneWire && args.topUp) {
    console.error('Error: --june-wire cannot be used with --top-up. Nothing was sent.');
    process.exit(1);
  }
  const glossaryWire = args.juneWire ? 'june' : 'today';

  // Load glossary
  let glossary = null;
  const glossaryOnly = args.glossaryOnly != null ? parseHeadwordList(args.glossaryOnly) : null;
  if (glossaryOnly && glossaryOnly.length === 0) {
    console.error('Error: --glossary-only needs at least one headword.');
    process.exit(1);
  }
  if (!args.noGlossary) {
    const domain = bookToDomain(args.book);
    let skippedCount = 0;
    let omittedCount = 0;
    glossary = loadGlossary(path.join(BOOKS_DIR, 'glossary'), domain, {
      wire: glossaryWire,
      onSkipped: (dropped) => {
        skippedCount = dropped.length;
      },
      onOmitted: (report) => {
        omittedCount = report.omitted.length;
      },
    });
    console.log(glossaryStatusLine(glossary, skippedCount, omittedCount));
    console.log(
      `Glossary wire: ${glossaryWire}` +
        (glossaryWire === 'june'
          ? " (D11: June's rules — every approved row, both values of a contested headword, " +
            'short headwords as case-insensitive substrings)'
          : '')
    );
    // A STATED full arm with nothing to send must fail closed, like --glossary-only's
    // missing-headword refusal below — never print "glossary" while sending none.
    if (args.fullGlossary && !glossary) {
      console.error(
        `Error: --full-glossary was given, but ${args.book} has no approved glossary to send. ` +
          `Nothing was sent. Use --no-glossary if that is what you mean.`
      );
      process.exit(1);
    }
    if (glossaryOnly) {
      const { glossary: narrowed, missing } = restrictGlossary(glossary, glossaryOnly);
      if (missing.length > 0) {
        console.error(
          `Error: --glossary-only names headword(s) the approved glossary does not carry: ` +
            `${missing.join(', ')}. Nothing was sent.`
        );
        process.exit(1);
      }
      glossary = narrowed;
      console.log(
        `Glossary restricted to ${glossary.terms.length} term(s): ` +
          glossary.terms.map((t) => `${t.sourceWord} → ${t.targetWord}`).join(', ')
      );
    }
  }

  if (args.rerequest != null) {
    await runRerequestMode(args, { glossary, statedArm });
    return;
  }

  // Discover modules to translate
  const chapters =
    args.chapter != null ? [formatChapter(args.chapter)] : discoverChapters(BOOKS_DIR);

  if (chapters.length === 0) {
    console.error(`No chapters found in ${mtInputDir}`);
    process.exit(1);
  }

  // Build work list
  const workList = [];
  for (const chapterDir of chapters) {
    const inputDir = path.join(mtInputDir, chapterDir);
    const outputDir = path.join(mtOutputDir, chapterDir);
    let modules = discoverModules(inputDir);

    // Include chapter-metadata segments (chapter title) if present
    const chapterMetaFile = 'chapter-metadata-segments.en.md';
    const chapterMetaPath = path.join(inputDir, chapterMetaFile);
    if (fs.existsSync(chapterMetaPath)) {
      modules.push({
        moduleId: 'chapter-metadata',
        filename: chapterMetaFile,
        path: chapterMetaPath,
      });
    }

    // Exercise segments (item 9/D3) ride the same per-chapter MT path.
    const exercisesEntry = discoverExercisesFile(inputDir);
    if (exercisesEntry) {
      modules.push(exercisesEntry);
    }

    // Filter to specific module if requested
    if (args.module) {
      modules = modules.filter((m) => m.moduleId === args.module);
    }

    for (const mod of modules) {
      const outputPath = path.join(outputDir, mod.filename.replace('.en.md', '.is.md'));
      const exists = fs.existsSync(outputPath);
      const locked = isMtLocked(outputPath);
      let action = mtRunDecision({ exists, force: args.force, locked, topUp: args.topUp });
      let plan = null;
      if (action === 'top-up') {
        // Planned now, so a dry run sizes the WIRE text, not the whole module.
        plan = planTopUp(fs.readFileSync(mod.path, 'utf8'), fs.readFileSync(outputPath, 'utf8'));
        action = topUpAction(plan); // 'top-up' | 'skip' | 'refuse'
      }

      workList.push({
        ...mod,
        chapterDir,
        outputPath,
        action,
        plan,
        skip: action !== 'write' && action !== 'top-up',
      });
    }
  }

  const toTranslate = workList.filter((m) => !m.skip);
  const toSkip = workList.filter((m) => m.skip && m.action !== 'refuse');
  const toTopUp = workList.filter((m) => m.action === 'top-up');
  const refused = workList.filter((m) => m.action === 'refuse');
  // What goes on the wire: the whole module for a write, the missing segments for a top-up.
  const wireTextOf = (m) =>
    m.action === 'top-up' ? m.plan.wireText : fs.readFileSync(m.path, 'utf8');

  if (workList.length === 0) {
    console.error('No modules found for the specified scope.');
    process.exit(1);
  }

  // Dry run
  if (args.dryRun) {
    const lockedList = workList.filter((m) => m.action === 'locked-skip');
    console.log(`\nDry run — ${workList.length} modules found:`);
    console.log(`  To translate: ${toTranslate.length - toTopUp.length}`);
    if (args.topUp) {
      const segs = toTopUp.reduce((n, m) => n + m.plan.missing.length, 0);
      console.log(`  To top up:    ${toTopUp.length} (${segs} missing segment(s))`);
    }
    // Drift is never quiet: the operator must see which modules a top-up will not touch.
    if (refused.length > 0) {
      console.log(
        `  Refused:      ${refused.length} (the IS carries ids the EN lacks — not additive)`
      );
      for (const mod of refused) {
        console.log(`    ⛔ ${mod.chapterDir}/${mod.moduleId}: ${mod.plan.extra.join(', ')}`);
      }
    }
    // The Already-done count includes locked modules, but --force does NOT
    // apply to those — qualify the hint so the operator isn't misled.
    const lockedHint =
      lockedList.length > 0 ? `; ${lockedList.length} of these locked — --force refused` : '';
    console.log(`  Already done:  ${toSkip.length} (use --force to re-translate${lockedHint})`);

    // The 🔒 warn further down lives in the live translate loop, which a dry
    // run never reaches (this block exits the process first) — so locked
    // modules must be surfaced here too, or a dry run can't show lock state.
    if (lockedList.length > 0) {
      console.log(
        `  Locked:        ${lockedList.length} (${lockedBreakdown(lockedList.map((m) => m.outputPath))})`
      );
      if (args.verbose) {
        for (const mod of lockedList) {
          console.log(`    🔒 ${mod.chapterDir}/${mod.moduleId}`);
        }
      }
    }

    let totalChars = 0;
    for (const mod of toTranslate) {
      const content = wireTextOf(mod);
      totalChars += content.length;
      if (args.verbose) {
        const what = mod.action === 'top-up' ? ` (top-up: ${mod.plan.missing.length} seg)` : '';
        console.log(
          `  ${mod.chapterDir}/${mod.moduleId}: ${content.length.toLocaleString()} chars${what}`
        );
      }
    }
    console.log(`\n  Estimated characters: ${totalChars.toLocaleString()}`);
    console.log(`  Estimated cost: ~${estimateIsk(totalChars).toFixed(0)} ISK`);
    // The rehearsal must show the arm decision, or it passes and the paid command fails.
    if (statedArm) {
      console.log(`  Glossary arm: ${statedArm}`);
    } else {
      console.log(
        `  ⚠️  No glossary arm given — the live run with these flags would be REFUSED. ${NO_ARM_HELP}`
      );
    }
    if (toTranslate.length > 0) console.log(originCheckDryRunLine(toTranslate.length));
    process.exit(0);
  }

  // §C253 F4: before anything is bought, refuse if origin/main holds a lock marker this tree lacks
  // for a unit the run would write. Only when something will be sent: a run that only skips buys
  // nothing and must not need the network.
  if (toTranslate.length > 0) {
    const refusal = originGateRefusal({
      booksDir: BOOKS_DIR,
      outputPaths: toTranslate.map((m) => m.outputPath),
    });
    if (refusal) {
      console.error(`❌ ${refusal}`);
      process.exitCode = 1;
      return;
    }
  }

  // Create API client
  let client;
  try {
    client = createClient({ rateDelayMs: args.rateDelay });
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  }

  console.log(`\nGlossary arm: ${statedArm}`);
  console.log(`Translating ${toTranslate.length} module(s), skipping ${toSkip.length}...`);
  console.log('');

  // Translate
  const results = {
    translated: 0,
    skipped: toSkip.length,
    lockedSkipped: 0,
    lockedPaths: [], // output paths of the locked-skipped modules, for the summary's kinds
    lockedDuringRun: [], // §C253 F1: chapterDir/moduleId of units locked between the plan and the write
    failed: 0,
    markersNormalized: 0,
    mismatches: 0,
    bracketLoss: {}, // B3: per-type accumulated output−input delta across modules
    deltaModules: 0, // §C118 ⑲: modules whose PER-MODULE delta was non-empty
    greekModules: 0, // §C183 ①: modules where the MT lost a Greek letter
    toppedUpModules: 0, // §C183: modules a --top-up spliced new segments into
    toppedUpSegments: 0,
    errors: [],
  };

  for (const mod of workList) {
    if (mod.action === 'locked-skip') {
      console.warn(
        `  🔒 ${mod.chapterDir}/${mod.moduleId} LOCKED (${
          lockKindOf(mod.outputPath) === 'freeze'
            ? 'study freeze (G1.7), never clear'
            : 'editing started'
        }) — MT re-run refused` + `${args.force ? ' (--force ignored)' : ''}`
      );
      results.lockedSkipped++;
      results.lockedPaths.push(mod.outputPath);
      continue;
    }
    // §C183: drift found while planning a top-up. Nothing is sent for it, and it is a
    // failure, not a skip — the exit code must say that a module was left untouched.
    if (mod.action === 'refuse') {
      const error =
        `top-up refused — the IS carries id(s) the EN no longer has ` +
        `(${mod.plan.extra.join(', ')}); different vintages, not an additive change`;
      console.log(`  ⛔ ${mod.chapterDir}/${mod.moduleId}: ${error}`);
      results.failed++;
      results.errors.push({ module: mod.moduleId, chapter: mod.chapterDir, error });
      continue;
    }
    if (mod.skip) {
      if (args.verbose) console.log(`  ⏭  ${mod.chapterDir}/${mod.moduleId} (exists)`);
      continue;
    }

    process.stdout.write(`  ${mod.chapterDir}/${mod.moduleId}... `);

    try {
      // Both routes go through translateSegmentText, so every paid-run guard covers both.
      const run = mod.action === 'top-up' ? topUpModule : translateModule;
      const { chars, markersNormalized, mismatches, bracketDelta, greekLost, toppedUp } = await run(
        client,
        mod.path,
        mod.outputPath,
        glossary,
        args.verbose,
        args.maxChunk,
        {
          glossaryArm: glossaryOnly ? 'glossary-only' : undefined,
          glossaryWire,
        }
      );
      const fixedNote = markersNormalized > 0 ? `, ${markersNormalized} marker(s) un-glued` : '';
      const what = mod.action === 'top-up' ? `topped up ${toppedUp} segment(s), ` : '';
      console.log(`✅ (${what}${chars.toLocaleString()} chars${fixedNote})`);
      results.translated++;
      if (mod.action === 'top-up') {
        results.toppedUpModules++;
        results.toppedUpSegments += toppedUp;
      }
      results.markersNormalized += markersNormalized;
      for (const [t, n] of Object.entries(bracketDelta || {})) {
        results.bracketLoss[t] = (results.bracketLoss[t] || 0) + n;
      }
      if (mismatches && mismatches.length) {
        results.mismatches += mismatches.length;
        for (const mm of mismatches) {
          console.error(
            `  WARNING: id-reattach mismatch in ${mm.segId} (${mm.type}: expected ${mm.expected}, got ${mm.got}) — segment left untranslated (B4-D11 count-guard)`
          );
        }
      }
      // §C118 ⑲: a per-module bracket-marker delta now COUNTS toward the non-zero exit
      // instead of only printing a note. Per-module, never off the accumulated
      // `bracketLoss` tally, which cancels an invention in one module against a
      // drop in another and reports both as clean.
      if (bracketDelta && Object.keys(bracketDelta).length > 0) {
        results.deltaModules++;
      }
      if (greekLost && greekLost.length > 0) {
        results.greekModules++;
      }
      const outcome = classifyModuleOutcome({ mismatches, bracketDelta, greekLost });
      if (outcome.heldBack) {
        console.error(
          `  ⛔ ${mod.chapterDir}/${mod.moduleId} HELD BACK — ${outcome.reasons.join('; ')}. ` +
            `Output IS written (the API call is paid for either way); review it before publishing.`
        );
      }
    } catch (err) {
      // §C253 F1: locked between the plan and the write. Nothing was written; like a locked-skip,
      // it is reported, not counted as a failure (the paid call is spent either way).
      if (err.code === 'MT_LOCKED_DURING_RUN') {
        console.log(`🔒 ${err.message}`);
        results.lockedDuringRun.push(`${mod.chapterDir}/${mod.moduleId}`);
        continue;
      }
      console.log(`❌ ${err.message}`);
      results.failed++;
      results.errors.push({ module: mod.moduleId, chapter: mod.chapterDir, error: err.message });
    }
  }

  // Summary
  const usage = client.getUsage();
  console.log('\n' + '═'.repeat(50));
  console.log('Summary:');
  console.log(`  Translated: ${results.translated}`);
  if (args.topUp) {
    console.log(
      `  Topped up:  ${results.toppedUpModules} module(s), ${results.toppedUpSegments} segment(s) (of the translated)`
    );
  }
  console.log(`  Skipped:    ${results.skipped}`);
  if (results.lockedSkipped > 0) {
    console.log(`  Locked:     ${results.lockedSkipped} (${lockedBreakdown(results.lockedPaths)})`);
  }
  const lockedDuringRun = lockedDuringRunLine(results.lockedDuringRun);
  if (lockedDuringRun) console.log(lockedDuringRun);
  console.log(`  Failed:     ${results.failed}`);
  if (results.markersNormalized > 0) {
    console.log(
      `  Markers un-glued: ${results.markersNormalized} (MT API ran them onto prev line)`
    );
  }
  const bracketLossParts = Object.entries(results.bracketLoss).filter(([, n]) => n !== 0);
  if (bracketLossParts.length > 0) {
    console.log(
      `  Bracket-marker deltas: ${bracketLossParts.map(([t, n]) => `${t} ${n > 0 ? '+' : ''}${n}`).join(', ')} ` +
        `(inline markers dropped/added by the API — see per-module notes)`
    );
  }
  if (results.mismatches > 0) {
    console.log(
      `  Marker id-reattach mismatches: ${results.mismatches} (segments degraded to source — see warnings)`
    );
  }
  if (results.greekModules > 0) {
    console.log(
      `  Greek-letter losses: ${results.greekModules} module(s) (symbols the MT substituted — see per-module notes)`
    );
  }
  console.log(`  API usage:  ${usage.totalChars.toLocaleString()} chars`);
  console.log(`  Est. cost:  ~${usage.estimatedISK.toFixed(0)} ISK`);
  console.log(`  Time:       ${(usage.elapsedMs / 1000).toFixed(1)}s`);

  if (results.errors.length > 0) {
    console.log('\nFailed modules:');
    for (const err of results.errors) {
      console.log(`  ${err.chapter}/${err.module}: ${err.error}`);
    }
  }

  // §C118 ⑲: a bracket delta is a verdict, not a note — it must reach the exit
  // code, or the run reports success to whoever is watching. §C183 ①: so is a
  // Greek-letter loss.
  // prettier-ignore
  if (results.failed > 0 || results.mismatches > 0 || results.deltaModules > 0 || results.greekModules > 0) process.exit(1);
}

// Only run when executed directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Fatal error:', err.message);
    process.exit(1);
  });
}

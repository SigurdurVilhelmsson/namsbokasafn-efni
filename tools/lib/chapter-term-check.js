/**
 * chapter-term-check — the two per-chapter checks [USER] ruled on 2026-09-19
 * (docs/decisions/2026-09-19-glossary-subset-standard-per-chapter.md). Both are
 * CANDIDATE generators for a human, never gates: they name what to look at.
 *
 * (a) glossaryCoverage — for each approved glossary term, the share of the chapter's
 *     English segments containing its headword whose aligned Icelandic contains the
 *     target's stem. Low coverage means ONE of two things the tool cannot tell apart:
 *     a mirror case the MT collapses (ch05's enthalpy → varmi, a subset candidate), or a
 *     glossary entry the MT rightly overrides (`addition → álagning`). `collisions` names
 *     the other glossary targets the uncovered segments used, which is usually what
 *     separates the two.
 *     ⚠️ The stem test is a heuristic (see stemOf); a report row prints its stem so a
 *     reader can see what was matched.
 *     ⚠️ Terms come from the MT leg's own loader, so contested headwords the MT never
 *     sees (e.g. `atom`) are not checked.
 *
 * (b) findSuppressedShortLabels — short math labels the book's `math-label-map.json`
 *     (via 'overlay') or glossary (via 'glossary') would translate, but which the
 *     2026-09-04 short-label default keeps in English. `ruled: true` marks one the ruling
 *     named (RULED_ENGLISH_SHORT_LABELS), so only unruled labels are new questions;
 *     `reviewStatus` carries that ruling's status, provisional until a review confirms it
 *     (§C295). formatShortLabelReport prints both, so a ruling reads as reversible.
 *
 * (c) findMapLabels — the math labels the book's map renders in the chapter, each with its
 *     review status from `math-label-status.json` (§C295 P3 (a), [USER] 2026-12-06): provisional
 *     unless an entry confirms the map's current value. formatMapLabelReport prints them, so each
 *     chapter's review shows which of the map's rulings a review has confirmed.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  collectMathTokens,
  SHORT_LABEL_MAX,
  LOCALIZABLE_SHORT_LABELS,
  RULED_ENGLISH_SHORT_LABELS,
  DEFAULT_STOPLIST,
} from './math-label-inventory.js';
import { REVIEW_STATUSES } from './review-status.cjs';
import { resolveLabel } from './math-label-substitute.js';
import { overlayKeyFor, mathLabelStatusOf } from './math-label-status.js';

/**
 * Fold Icelandic u-umlaut ö → a so a prefix stem survives inflection:
 * `jafna` → *jöfnu*, `hlutfall` → *hlutföll*. Applied to stem and text alike, so it can
 * only turn a miss into a hit, never the reverse.
 * @param {string} s lowercase text
 */
export function foldUmlaut(s) {
  return s.replace(/ö/g, 'a');
}

/**
 * Does the English segment use `headword` as a WORD? Unlike the MT leg's
 * `headwordAppearsIn` (a substring test for long headwords, by design: it decides what
 * goes on the wire), this asks what the prose says — so `pound` must not fire in
 * *compound*, nor `meter` in *calorimeter*. Headwords of ≤ 3 characters stay
 * case-sensitive, as on the MT leg (`As` is arsenic, *as* is not); longer ones are
 * case-insensitive and admit a plural `-s`/`-es`.
 */
/** The one pattern behind usesHeadword and headwordSpans: `{ source, flags }`. */
function headwordPattern(headword) {
  const esc = headword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...headword].length <= 3
    ? { source: `(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, flags: 'u' }
    : { source: `(?<![\\p{L}\\p{N}])${esc}(?:e?s)?(?![\\p{L}\\p{N}])`, flags: 'iu' };
}

const wordRe = new Map();
export function usesHeadword(headword, text) {
  let re = wordRe.get(headword);
  if (!re) {
    const { source, flags } = headwordPattern(headword);
    re = new RegExp(source, flags);
    wordRe.set(headword, re);
  }
  return re.test(text);
}

/**
 * Where usesHeadword fires: every word-bounded use of `headword` in `text`, as
 * `[start, end)` ranges in order (same pattern, so the two always agree).
 * @param {string} headword
 * @param {string} text
 * @returns {Array<[number, number]>}
 */
const spanRe = new Map();
export function headwordSpans(headword, text) {
  let re = spanRe.get(headword);
  if (!re) {
    const { source, flags } = headwordPattern(headword);
    re = new RegExp(source, `${flags}g`);
    spanRe.set(headword, re);
  }
  return [...text.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
}

/**
 * The prefix an inflected Icelandic form of `target` is expected to keep. Uses the
 * longest word of a multi-word target; drops one letter from a word of ≤ 5 letters
 * (`vermi` → `verm`) and two from a longer one (`vermibreyting` → `vermibreyti`), never
 * going below 4 letters (`pund` stays `pund`) — except a 4-letter word ending in a vowel,
 * which keeps 3 (`orka` → `ork`, matched only before a vowel; see containsStem). Returns
 * null when the word is under 4 letters.
 * The stem is umlaut-folded (see foldUmlaut), so compare it with folded text.
 * @param {string} target
 * @returns {string|null}
 */
export function stemOf(target) {
  const word = String(target)
    .toLowerCase()
    .split(/\s+/)
    .reduce((a, b) => ([...b].length > [...a].length ? b : a), '');
  const n = [...word].length;
  if (n < 4) return null;
  // A 4-letter word ending in a vowel inflects on that vowel (orka → orku, sýra → sýru),
  // so it keeps 3 letters; containsStem then matches it only before a vowel.
  const keep = n === 4 && /[aeiouyáéíóúýæö]$/.test(word) ? 3 : Math.max(4, n <= 5 ? n - 1 : n - 2);
  return foldUmlaut([...word].slice(0, keep).join(''));
}

/**
 * Does folded Icelandic text contain `stem`? A stem of 4+ letters may sit anywhere, so
 * it also finds compounds (`vermi` in *myndunarvermi*). A 3-letter stem — the vowel-final
 * 4-letter case — must be followed by a vowel, which is where that word inflects:
 * `sýr` finds *sýru* and *ediksýra*, `ork` finds *orku* and *varmaorka*, and neither
 * fires on an arbitrary run of letters.
 * @param {string} foldedText lowercase, umlaut-folded
 * @param {string} stem from stemOf
 */
const shortStemRe = new Map();
export function containsStem(foldedText, stem) {
  if ([...stem].length >= 4) return foldedText.includes(stem);
  let re = shortStemRe.get(stem);
  if (!re) {
    re = new RegExp(`${stem}[aeiouyáéíóúý]`, 'u');
    shortStemRe.set(stem, re);
  }
  return re.test(foldedText);
}

/**
 * Icelandic words of 4+ letters in a segment, lowercased, with bracket-marker syntax
 * removed so a marker's type (`term`, `link`) is not read as a word the MT chose.
 * @param {string} text
 * @returns {Set<string>}
 */
function icelandicWords(text) {
  const plain = text.replace(/\[\[[a-z]+:/g, ' ').replace(/\|[^\]]*\]\]/g, ' ');
  return new Set(plain.toLowerCase().match(/\p{L}{4,}/gu) || []);
}

/**
 * Inflected forms of one word share a long prefix (`gufuþrýstingur`, `gufuþrýsting`,
 * `gufuþrýstings`), so rivals are grouped on the first RIVAL_KEY_LEN letters. `stemOf`
 * is NOT used here: its cut depends on each form's own length, so it splits one word's
 * forms across keys.
 */
const RIVAL_KEY_LEN = 8;
const rivalKey = (w) => [...w].slice(0, RIVAL_KEY_LEN).join('');

/**
 * What the MT wrote instead, read from its own output: word groups present in at least
 * `minShare` of the uncovered segments and at least `minLift` times their rate across the
 * whole corpus, ranked by count × ln(lift) so a frequent, specific word leads. Unlike
 * `collisions`, a rival need not be a glossary target — the MT's word usually has no row.
 * @returns {Array<{form:string,count:number}>} `form` is the commonest surface form.
 */
function rivalsFor(uncovered, keyFreq, total, { minShare = 0.15, minLift = 8, top = 3 } = {}) {
  if (uncovered.length === 0) return [];
  const count = new Map();
  const forms = new Map();
  for (const p of uncovered) {
    for (const w of p.words) {
      const k = rivalKey(w);
      const f = forms.get(k) || new Map();
      f.set(w, (f.get(w) || 0) + 1);
      forms.set(k, f);
    }
    for (const k of p.keys) count.set(k, (count.get(k) || 0) + 1);
  }
  return [...count]
    .filter(([, n]) => n >= Math.max(2, uncovered.length * minShare))
    .map(([k, n]) => ({ k, n, lift: n / uncovered.length / (keyFreq.get(k) / total) }))
    .filter((r) => r.lift >= minLift)
    .sort((a, b) => b.n * Math.log(b.lift) - a.n * Math.log(a.lift) || (a.k < b.k ? -1 : 1))
    .slice(0, top)
    .map(({ k, n }) => ({
      form: [...forms.get(k)].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0],
      count: n,
    }));
}

/**
 * (a) Per approved term: `total` English segments using the headword, of which `covered`
 * carry the target's stem and `kept` keep the headword itself (a symbol the MT rightly
 * leaves alone); `coverage = (covered + kept) / total`. A term is a `candidate` when it
 * has at least `minSegments` segments and coverage below `threshold`. `collisions` are
 * the other targets the UNCOVERED segments used, kept only at ≥ 2× their chapter-wide
 * rate — so a word common everywhere (*efni*) is not reported as what replaced a term.
 * `rivals` are the words the MT itself wrote there (see rivalsFor), glossary row or not.
 * @param {{en: Map<string,string>, is: Map<string,string>,
 *          terms: Array<{sourceWord:string,targetWord:string}>,
 *          minSegments?: number, threshold?: number, sample?: number}} p
 * @returns {Array<{sourceWord:string,targetWord:string,stem:string,total:number,covered:number,
 *   kept:number,coverage:number,candidate:boolean,uncovered:string[],
 *   collisions:Array<{sourceWord:string,targetWord:string,count:number}>,
 *   rivals:Array<{form:string,count:number}>}>}
 *   sorted: candidates first, then by total descending. Terms with no stem or no
 *   matching segment are omitted.
 */
export function glossaryCoverage({ en, is, terms, minSegments = 5, threshold = 0.5, sample = 3 }) {
  const stems = terms.map((t) => ({ ...t, stem: stemOf(t.targetWord) })).filter((t) => t.stem);
  const pairs = [];
  for (const [id, text] of en) {
    if (!is.has(id)) continue;
    const words = icelandicWords(is.get(id));
    pairs.push({
      id,
      text,
      textLower: text.toLowerCase(),
      is: is.get(id),
      isFold: foldUmlaut(is.get(id).toLowerCase()),
      words,
      keys: new Set([...words].map(rivalKey)),
    });
  }
  const keyFreq = new Map();
  for (const p of pairs) for (const k of p.keys) keyFreq.set(k, (keyFreq.get(k) || 0) + 1);
  // Base rate of a stem across the chapter's Icelandic, for collision lift. Computed on
  // demand: only a stem already present in ≥ 2 uncovered segments needs one.
  const distinct = [...new Map(stems.map((t) => [t.stem, t])).values()];
  const baseMemo = new Map();
  const base = (stem) => {
    if (!baseMemo.has(stem))
      baseMemo.set(stem, pairs.filter((p) => containsStem(p.isFold, stem)).length);
    return baseMemo.get(stem);
  };
  const rows = [];
  for (const t of stems) {
    // A word match implies a case-folded substring match, so the cheap test only
    // discards segments the regex would reject anyway; book-wide it saves most of the run.
    const lcHead = t.sourceWord.toLowerCase();
    const hits = pairs.filter(
      (p) => p.textLower.includes(lcHead) && usesHeadword(t.sourceWord, p.text)
    );
    if (hits.length === 0) continue;
    // A SYMBOL the MT kept verbatim (kg, Cl, ppm, pH) is not a miss. Only symbol-shaped
    // headwords qualify: an English WORD left in the Icelandic is untranslated residue,
    // exactly what this check must expose, so it falls through to `uncovered`.
    const symbolLike = [...t.sourceWord].length <= 3 || /[A-Z0-9]/.test(t.sourceWord);
    const kept = symbolLike
      ? hits.filter((p) => !containsStem(p.isFold, t.stem) && usesHeadword(t.sourceWord, p.is))
      : [];
    const uncovered = hits.filter((p) => !containsStem(p.isFold, t.stem) && !kept.includes(p));
    const collisions = [];
    if (uncovered.length > 0) {
      for (const o of distinct) {
        if (o.stem === t.stem || o.stem.includes(t.stem) || t.stem.includes(o.stem)) continue;
        const count = uncovered.filter((p) => containsStem(p.isFold, o.stem)).length;
        if (count < 2) continue;
        const lift = count / uncovered.length / (base(o.stem) / pairs.length);
        if (lift >= 2)
          collisions.push({ sourceWord: o.sourceWord, targetWord: o.targetWord, count, lift });
      }
      collisions.sort((a, b) => b.count - a.count || b.lift - a.lift);
    }
    const covered = hits.length - uncovered.length - kept.length;
    const coverage = (covered + kept.length) / hits.length;
    rows.push({
      sourceWord: t.sourceWord,
      targetWord: t.targetWord,
      stem: t.stem,
      total: hits.length,
      covered,
      kept: kept.length,
      coverage,
      candidate: hits.length >= minSegments && coverage < threshold,
      uncovered: uncovered.slice(0, sample).map((p) => p.id),
      collisions: collisions.slice(0, 3).map(({ sourceWord, targetWord, count }) => ({
        sourceWord,
        targetWord,
        count,
      })),
      rivals: rivalsFor(uncovered, keyFreq, pairs.length),
    });
  }
  return rows.sort((a, b) => b.candidate - a.candidate || b.total - a.total);
}

/**
 * Every math token in a chapter's source CNXML — what `cnxml-inject` substitutes on.
 * @param {string} chapterSourceDir e.g. books/efnafraedi-2e/01-source/ch05
 * @returns {Array<{text:string,context:string,position:string}>}
 */
export function chapterMathTokens(chapterSourceDir) {
  return fs
    .readdirSync(chapterSourceDir)
    .filter((f) => f.endsWith('.cnxml'))
    .sort()
    .flatMap((f) => collectMathTokens(fs.readFileSync(path.join(chapterSourceDir, f), 'utf8')));
}

/**
 * Short labels a map would translate but the short-label default keeps English.
 *
 * The overlay tier spells out `resolveLabel`'s predicate so the allowlist can be
 * injected (for the pre-2026-09-19 `rxn` control); a corpus-agreement test pins it to
 * `resolveLabel`'s own `'english-short-default'`. The glossary tier mirrors
 * resolveLabel's glossary key (lowercase only for a pure word) and its symbol guard
 * (≤ 2 chars or stoplisted never reaches the glossary), so it reports only what the
 * glossary route would really have translated.
 *
 * `ruledEnglish` is RULED_ENGLISH_SHORT_LABELS by default, a Map from label to its ruling.
 * A caller may pass a plain Set of labels: a ruled label with no recorded status reads as
 * provisional, never confirmed (review-status.cjs).
 *
 * @param {Array<{text:string,context:string}>} tokens
 * @param {{overlay?:Record<string,string>, glossaryMap?:Map<string,string>,
 *          allowlist?:Set<string>,
 *          ruledEnglish?:Map<string,{ruled?:string,reviewStatus?:string}>|Set<string>}} ctx
 * @returns {Array<{label:string,via:'overlay'|'glossary',value:string,count:number,context:string,
 *          ruled:boolean,reviewStatus:string|null}>}
 */
export function findSuppressedShortLabels(
  tokens,
  {
    overlay = {},
    glossaryMap = new Map(),
    allowlist = LOCALIZABLE_SHORT_LABELS,
    ruledEnglish = RULED_ENGLISH_SHORT_LABELS,
  } = {}
) {
  const byLabel = new Map();
  for (const t of tokens) {
    const label = t.text;
    const lower = label.toLowerCase();
    if ([...label].length > SHORT_LABEL_MAX || allowlist.has(lower)) continue;
    const isWord = /^[A-Za-z][a-z]{2,}$/.test(label);
    let ov = overlay[label];
    if (!(typeof ov === 'string' && ov.trim()) && isWord && lower !== label) ov = overlay[lower];
    let hit = null;
    if (typeof ov === 'string' && ov.trim()) {
      const v = ov.trim();
      if (v !== label && v !== lower) hit = { via: 'overlay', value: v };
    } else {
      const isSymbol = [...label].length <= 2 || DEFAULT_STOPLIST.has(lower);
      const g = isSymbol ? undefined : glossaryMap.get(isWord ? lower : label);
      if (typeof g === 'string' && g.trim()) hit = { via: 'glossary', value: g };
    }
    if (!hit) continue;
    const row = byLabel.get(label);
    if (row) row.count++;
    else {
      const ruled = ruledEnglish.has(lower);
      byLabel.set(label, {
        label,
        ...hit,
        count: 1,
        context: t.context,
        ruled,
        reviewStatus: ruled ? (ruledEnglish.get?.(lower)?.reviewStatus ?? 'provisional') : null,
      });
    }
  }
  return [...byLabel.values()].sort((a, b) => a.ruled - b.ruled || b.count - a.count);
}

/**
 * The (b) section of a chapter's review, as printed lines: a heading that counts the
 * open questions and the ruled labels (by review status), one line per label, then
 * the instructions that apply. A ruled label stays off the ask list but shows its
 * status, so a provisional ruling reads as one that can still change (§C295).
 *
 * @param {ReturnType<typeof findSuppressedShortLabels>} labels
 * @param {{letter:string}} opts  'b' after the buy, 'c' before it
 * @returns {string[]}
 */
export function formatShortLabelReport(labels, { letter }) {
  const open = labels.filter((l) => !l.ruled);
  const ruled = labels.filter((l) => l.ruled);
  // In REVIEW_STATUSES' order, so the heading does not move with the rows' order; a status
  // outside the two values is still counted, after them.
  const statuses = [...new Set([...REVIEW_STATUSES, ...ruled.map((l) => l.reviewStatus)])];
  const byStatus = statuses
    .map((s) => [s, ruled.filter((l) => l.reviewStatus === s).length])
    .filter(([, n]) => n)
    .map(([s, n]) => `${n} ${s}`)
    .join(', ');
  const lines = [
    `(${letter}) short math labels kept English though a map translates them — ` +
      `${open.length} unruled, ${ruled.length} already ruled${ruled.length ? ` (${byStatus})` : ''}`,
  ];
  for (const l of labels) {
    const tag = l.ruled ? `ruled, ${l.reviewStatus}` : '❓ ASK';
    lines.push(
      `  ${tag.padEnd(19)} ${l.label} → ${l.value}  (via ${l.via}, ×${l.count})  in: ${l.context}`
    );
  }
  if (open.length)
    lines.push(
      '  → [USER] rules each ❓; localizing means adding it to LOCALIZABLE_SHORT_LABELS, then re-INJECT.'
    );
  if (ruled.some((l) => l.reviewStatus === 'provisional'))
    lines.push(
      '  → a provisional ruling is reversible: removing its label from RULED_ENGLISH_SHORT_LABELS re-opens it as ❓.'
    );
  return lines;
}

/**
 * The math labels a book's map renders in a chapter: every token `resolveLabel` resolves through
 * the map, grouped by the map key it reads (a capitalized word falls under its lowercase key), with
 * that key's review status. A label the short-label default keeps English is (b)'s, not here.
 *
 * @param {Array<{text:string,context:string}>} tokens  from chapterMathTokens
 * @param {{overlay?:Record<string,string>,
 *          mathLabels?:Record<string,{value:string,reviewStatus:string}>|null}} ctx
 *   mathLabels: the book's status entries (loadMathLabelStatus); null when it has no file
 * @returns {Array<{label:string,value:string,self:boolean,count:number,context:string,
 *   reviewStatus:string,note:string|null}>}  rows with a note first, then by count
 */
export function findMapLabels(tokens, { overlay = {}, mathLabels = null } = {}) {
  const byKey = new Map();
  for (const t of tokens) {
    const { source } = resolveLabel(t.text, { overlay });
    if (!source.startsWith('overlay')) continue;
    const key = overlayKeyFor(t.text, overlay);
    const row = byKey.get(key);
    if (row) {
      row.count++;
      continue;
    }
    const self = source === 'overlay-self';
    byKey.set(key, {
      label: key,
      value: self ? key : overlay[key].trim(),
      self,
      count: 1,
      context: t.context,
      ...mathLabelStatusOf(key, overlay, mathLabels),
    });
  }
  return [...byKey.values()].sort(
    (a, b) =>
      (b.note !== null) - (a.note !== null) ||
      b.count - a.count ||
      (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)
  );
}

/**
 * The (c) section of a chapter's review, as printed lines: a heading that counts the labels by
 * review status, one line per label, then how a provisional ruling is reversed.
 *
 * @param {ReturnType<typeof findMapLabels>} rows
 * @param {{letter:string, hasStatusFile:boolean}} opts  'c' after the buy, 'd' before it
 * @returns {string[]}
 */
export function formatMapLabelReport(rows, { letter, hasStatusFile }) {
  const statuses = [...new Set([...REVIEW_STATUSES, ...rows.map((r) => r.reviewStatus)])];
  const byStatus = statuses
    .map((s) => [s, rows.filter((r) => r.reviewStatus === s).length])
    .filter(([, n]) => n)
    .map(([s, n]) => `${n} ${s}`)
    .join(', ');
  const lines = [
    `(${letter}) math labels the book's map renders in this chapter — ${rows.length}` +
      (byStatus ? ` (${byStatus})` : '') +
      (hasStatusFile ? '' : '; no math-label-status.json, so each reads provisional'),
  ];
  for (const r of rows) {
    const shown = r.self ? `${r.label} (kept English)` : r.value;
    lines.push(
      `  ${r.reviewStatus.padEnd(12)} ${r.label} → ${shown}  (×${r.count})  in: ${r.context}` +
        (r.note ? `  ⚠️ ${r.note}` : '')
    );
  }
  if (rows.some((r) => r.reviewStatus === 'provisional'))
    lines.push(
      '  → a provisional ruling is reversible: change the value in math-label-map.json and its entry in math-label-status.json together, back to provisional.'
    );
  return lines;
}

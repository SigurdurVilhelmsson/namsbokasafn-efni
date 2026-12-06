/**
 * math-store-trace.js — which store writes the equation text a reader sees (§C295 blocker 6's (6b)).
 *
 * [USER] answered (6b) with (i) on 2026-12-06: trace first, then decide. Two stores hold English →
 * Icelandic for the text inside equations, and some English keys are in both:
 *   - `math-label-map.json`, applied at INJECT by `substituteMathLabels`: a whole `<m:mtext>` or
 *     `<m:mi>` leaf whose trimmed text is a label `resolveLabel` resolves;
 *   - `glossary/equation-text.json`, applied at RENDER by `localizeMathMLText` (`cnxml-render.js`,
 *     `cnxml-elements.js`): each word-bounded, case-insensitive match inside an `<m:mtext>`, longest
 *     key first, over whatever inject left.
 * So the map wins a whole-leaf key, and the dictionary sees only the English inject kept: a key inside
 * a longer leaf, an all-caps form the map does not fold, a self-map, or a short label the short-label
 * default keeps English. JS `\b` is ASCII-only, so a dictionary key can also fire inside an Icelandic
 * value at an accented letter.
 *
 * The trace runs the real functions on one leaf at a time and attributes each write by what they did,
 * never by comparing strings: a spy on the resolver that `substituteMathLabels` calls records the label
 * it asked and the answer, and `traceDictionary` repeats `localizeMathMLText`'s loop entry by entry to
 * name the entries that matched. `traceLeaf` throws if that loop and the real function disagree, and
 * `tools/__tests__/math-store-trace.test.js` checks the whole trace against the whole-equation
 * functions on chemistry's `01-source`.
 *
 * It reads `01-source`'s math, as the round-trip checks do. Inject applies the map to the equations
 * extraction stored, which carry the same MathML.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { substituteMathLabels } from './math-label-substitute.js';
import { localizeMathMLText } from './mathml-to-latex.js';
import { overlayKeyFor } from './math-label-status.js';

/** A leaf token, as `substituteMathLabels` matches one: no child elements. */
const LEAF = /<m:m(?:text|i)\b[^>]*>[^<]*<\/m:m(?:text|i)>/g;
/** One equation. */
const MATH = /<m:math[^>]*>[\s\S]*?<\/m:math>/g;
const innerOf = (leafXml) => leafXml.replace(/^<[^>]*>/, '').replace(/<\/[^>]*>$/, '');
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The dictionary's own predicate: the key as a word, any case. */
const wordPattern = (key, flags) => new RegExp(`\\b${escapeRe(key)}\\b`, flags);

/**
 * A book's equation-text dictionary, sorted as the renderer's `loadEquationTextDictionary` sorts it
 * (longest key first, ties in file order), but resolved against the book folder, not the cwd.
 * @param {string} bookDir  e.g. books/efnafraedi-2e
 * @returns {Array<[string, string]>|null}  null when the book has no file
 */
export function loadEquationText(bookDir) {
  const file = path.join(bookDir, 'glossary', 'equation-text.json');
  if (!fs.existsSync(file)) return null;
  const entries = Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).translations);
  entries.sort((a, b) => b[0].length - a[0].length);
  return entries;
}

/**
 * The render step on one `<m:mtext>`'s text, entry by entry, as `localizeMathMLText` runs it.
 * `fired` names every entry whose key matched, including one whose value equals what it replaced.
 * @param {string} text
 * @param {Array<[string, string]>|null} dictionary
 * @returns {{text: string, fired: string[]}}
 */
export function traceDictionary(text, dictionary) {
  let out = text;
  const fired = [];
  for (const [en, is] of dictionary ?? []) {
    if (!wordPattern(en, 'i').test(out)) continue;
    fired.push(en);
    out = out.replace(wordPattern(en, 'gi'), is);
  }
  return { text: out, fired };
}

/**
 * One leaf through inject, then render, with the real functions.
 * @param {string} leafXml  e.g. `<m:mtext>rebar</m:mtext>`
 * @param {{resolve: (label: string) => {value: string, source: string},
 *          dictionary: Array<[string, string]>|null}} ctx
 * @returns {{kind: 'mtext'|'mi', text: string,
 *            inject: {label: string, value: string, source: string}|null,
 *            injected: string, rendered: string, fired: string[]}}
 *   inject: what the map step asked and got; null when the leaf is empty and nothing was asked
 */
export function traceLeaf(leafXml, { resolve, dictionary }) {
  const kind = /^<m:mi\b/.test(leafXml) ? 'mi' : 'mtext';
  let inject = null;
  const spy = (label) => {
    const r = resolve(label);
    inject = { label, value: r.value, source: r.source };
    return r;
  };
  const injectedXml = substituteMathLabels(leafXml, spy);
  const injected = innerOf(injectedXml);
  const rendered = innerOf(localizeMathMLText(injectedXml, dictionary));
  const traced =
    kind === 'mtext' ? traceDictionary(injected, dictionary) : { text: injected, fired: [] };
  if (traced.text !== rendered) {
    throw new Error(
      `math-store-trace: traceDictionary gives "${traced.text}" for "${injected}", ` +
        `localizeMathMLText "${rendered}"`
    );
  }
  return { kind, text: innerOf(leafXml), inject, injected, rendered, fired: traced.fired };
}

/** For each `<m:math>` in document order, the id of the nearest element that holds it, or null. */
function mathElementIds(cnxml) {
  const doc = new DOMParser({ onError() {} }).parseFromString(cnxml, 'text/xml');
  const maths = doc.getElementsByTagName('m:math');
  const ids = [];
  for (let i = 0; i < maths.length; i++) {
    let node = maths[i];
    while (node && node.nodeType === 1 && !node.getAttribute('id')) node = node.parentNode;
    ids.push(node && node.nodeType === 1 ? node.getAttribute('id') : null);
  }
  return ids;
}

/**
 * Every leaf of every equation in a module, traced, with the equation's index in the module and the
 * id of the nearest element that holds it.
 * @param {string} cnxml
 * @param {Parameters<typeof traceLeaf>[1]} ctx
 * @returns {Array<ReturnType<typeof traceLeaf> &
 *            {elementId: string|null, mathIndex: number, leafIndex: number}>}
 */
export function traceCnxml(cnxml, ctx) {
  const maths = cnxml.match(MATH) || [];
  const ids = mathElementIds(cnxml);
  if (ids.length !== maths.length) {
    throw new Error(
      `math-store-trace: ${ids.length} <m:math> elements parsed, ${maths.length} matched in the text`
    );
  }
  return maths.flatMap((math, mathIndex) =>
    (math.match(LEAF) || []).map((leafXml, leafIndex) => ({
      elementId: ids[mathIndex],
      mathIndex,
      leafIndex,
      ...traceLeaf(leafXml, ctx),
    }))
  );
}

/**
 * The keys both stores hold: a value in the map and an entry, under the same key, in the dictionary.
 * In the map's order.
 * @param {Record<string, string>} overlay
 * @param {Array<[string, string]>|null} dictionary
 * @returns {string[]}
 */
export function sharedKeys(overlay, dictionary) {
  const inDictionary = new Set((dictionary ?? []).map(([en]) => en));
  return Object.keys(overlay).filter(
    (k) => typeof overlay[k] === 'string' && overlay[k].trim() !== '' && inDictionary.has(k)
  );
}

/**
 * For each shared key, the traced leaves where the map writes it (a translated value, or a self-map
 * keeping English), where the dictionary's entry for it fires, and where neither does and the key is
 * still there in English. A leaf can be in both of the first two.
 * @param {ReturnType<typeof traceCnxml>} rows
 * @param {{overlay: Record<string, string>, dictionary: Array<[string, string]>|null}} stores
 * @returns {Map<string, {map: object[], equationText: object[], english: object[]}>}
 */
export function attributeSharedKeys(rows, { overlay, dictionary }) {
  const out = new Map(
    sharedKeys(overlay, dictionary).map((k) => [k, { map: [], equationText: [], english: [] }])
  );
  for (const r of rows) {
    const mapKey = r.inject?.source.startsWith('overlay')
      ? overlayKeyFor(r.inject.label, overlay)
      : undefined;
    for (const [key, slot] of out) {
      const byMap = mapKey === key;
      const byDictionary = r.fired.includes(key);
      if (byMap) slot.map.push(r);
      if (byDictionary) slot.equationText.push(r);
      if (!byMap && !byDictionary && wordPattern(key, 'i').test(r.rendered)) slot.english.push(r);
    }
  }
  return out;
}

/**
 * The shared keys a page shows in both stores' words: some leaf shows the map's value (the map wrote
 * the leaf and the dictionary's entry for the key did not fire in it) and some leaf the dictionary's
 * (its entry fired). Both values are returned, so a caller can tell apart the keys whose values
 * differ, which readers meet as two words for one English key (§C295 (6b)). A key only one store
 * writes is left out, whatever its two values are.
 * @param {ReturnType<typeof attributeSharedKeys>} attribution
 * @param {{overlay: Record<string, string>, dictionary: Array<[string, string]>|null}} stores
 * @returns {Array<{key: string, mapValue: string, equationTextValue: string, map: number,
 *            equationText: number}>}
 *   map: the leaves that show the map's value; equationText: the leaves where the entry fired
 */
export function keysBothStoresWrite(attribution, { overlay, dictionary }) {
  const dictionaryValue = new Map(dictionary ?? []);
  const out = [];
  for (const [key, slot] of attribution) {
    const showsMap = slot.map.filter((r) => !slot.equationText.includes(r)).length;
    if (showsMap === 0 || slot.equationText.length === 0) continue;
    out.push({
      key,
      mapValue: overlay[key],
      equationTextValue: dictionaryValue.get(key),
      map: showsMap,
      equationText: slot.equationText.length,
    });
  }
  return out;
}

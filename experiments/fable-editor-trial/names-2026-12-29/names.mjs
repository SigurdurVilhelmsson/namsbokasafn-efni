/**
 * names.mjs: element names off the official list, the text by the rule, and the check on an answer.
 *
 * The re-request [USER] chose on 2026-12-29 (§C245): Fable's chapter runs of 2026-11-24 went out without the element
 * names ruled on 2026-11-20, so its text still has unofficial ones. The official list is Vísindavefur answer 89909
 * (docs/decisions/2026-11-20-official-element-names-visindavefur.md). The rule was drafted in November
 * (experiments/element-names, build-editor-fixes.py); this is that rule for Fable's text, with the forms Fable uses.
 *
 * ⚠️ Fable's layer never takes the text by the rule. The layer changes only by a recorded answer. The rule finds the
 * segments to send and says what an answer may change.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, markerProblem } from '../lib.mjs';

const ELEMENTS = JSON.parse(
  fs.readFileSync(
    path.join(
      REPO_ROOT,
      'experiments/element-names/evidence/2026-11-20-census/data/elements-table.json'
    ),
    'utf8'
  )
);

/**
 * Letters read as equal when a word is compared with a name: accents, þ and c, the ways the unofficial forms differ.
 * One letter for one, so an index stays an index. ð, æ and ö are left out: with them röðin ("the row") reads as rhodium.
 */
const EQUAL = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ý: 'y', þ: 't', c: 'k' };
const fold = (w) => w.toLowerCase().replace(/[áéíóúýþc]/g, (ch) => EQUAL[ch]);

/** Forms with neither ending the rule knows (-ium, -in): the short names, two misspellings and the W spelling. */
const SHORT_FORMS = {
  Li: ['lithium'],
  Be: ['berillium', 'berillin'],
  Ge: ['german'],
  Zr: ['sirkon'],
  Ru: ['ruten'],
  La: ['lantan'],
  Pr: ['praseodym'],
  Nd: ['neodym'],
  Gd: ['gadolin'],
  W: ['volfram'],
  Po: ['polon'],
  At: ['astat'],
  Ac: ['aktin'],
  Pa: ['protaktin'],
  Np: ['neptun'],
  Pu: ['pluton'],
  Am: ['amerisium', 'amerisin'],
};
/** A compound on this one can be an ordinary word (germanskur), so only its inflections count. */
const NO_COMPOUNDS = new Set(['Ge']);
/** Latin names the text quotes as Latin, when the English does too. */
const LATIN = new Set(['natrium', 'kalium']);
const PREFIX = /^mið/i;
const INFLECTIONS = ['', 's', 'i', 'ið', 'inu', 'sins'];
/** What follows lit- + -in in litinn ("the colour") and lítinn ("little"), and never a name. */
const NOT_A_TAIL = /^(?:n|na|nar|ni|num|a|u)$/;

/** Words that look like an unofficial name and are not one, where the English cannot tell. */
const NOT_A_NAME = [
  {
    segmentId: 'm68700:problem:fs-idp42865184',
    word: 'sirkoni',
    why: 'zircon, the mineral; the segment also names zirconium',
  },
];

const anchor = (names) => new RegExp(`(?<![a-z])(?:${names.join('|')})s?(?![a-z])`, 'i');

/** Every name the rule can find: { symbol, english, official, forms, anchor }. */
export const NAMES = ELEMENTS.flatMap((e) => {
  const official = e.official[0];
  const forms = [...(SHORT_FORMS[e.symbol] ?? [])];
  const english = e.english.filter((n) => !LATIN.has(n));
  if (official.endsWith('íum')) {
    const base = fold(official.slice(0, -3));
    forms.push(`${base}ium`, `${base}in`, ...english.map(fold));
  }
  if (forms.length === 0) return [];
  forms.sort((a, b) => b.length - a.length);
  return [{ symbol: e.symbol, english, official, forms, anchor: anchor(english) }];
});
export const LANTHANIDE = {
  symbol: 'La',
  english: ['lanthanide', 'lanthanoid'],
  official: 'lanþan',
  nominative: 'lanþaníð',
  gender: 'masculine',
  anchor: anchor(['lanthanide', 'lanthanoid']),
};

/** The text with everything that is not prose blanked out, each index kept. */
function proseOnly(text) {
  const blank = (s) => ' '.repeat(s.length);
  return text
    .replace(/\[\[(?:MATH|MEDIA|TABLE|xref|sub|sup):[^\]]*\]\]/g, blank)
    .replace(/\|[^|[\]]*\]\]/g, blank)
    .replace(/\[\[[A-Za-z]+:/g, blank)
    .replace(/https?:\/\/\S+/g, blank);
}

/** One word against the names the English has. Returns the hit without its index, or null. */
function matchWord(word, names, lanthanides) {
  const lead = PREFIX.exec(word)?.[0].length ?? 0;
  const body = word.slice(lead);
  const folded = fold(body);
  if (lanthanides && /^lantan(?:ið|oið)/.test(folded) && !/^lanþan/i.test(body)) {
    return { kind: 'lanthanide', name: LANTHANIDE, lead, form: 6 };
  }
  let best = null;
  for (const name of names) {
    if (body.toLowerCase().startsWith(name.official)) return null;
    const form = name.forms.find((f) => folded.startsWith(f));
    if (!form || (best && best.form >= form.length)) continue;
    const rest = body.slice(form.length).toLowerCase();
    if (NOT_A_TAIL.test(rest)) continue;
    if (/^ó?[ií]ð./.test(rest) || rest === 'íð') continue; // aktiníð-, lantaníð-: a word of their own
    if (NO_COMPOUNDS.has(name.symbol) && !INFLECTIONS.includes(rest)) continue;
    best = { kind: 'name', name, lead, form: form.length };
  }
  return best;
}

/**
 * The element names in `is` that are off the official list, in order. A word counts only when the English names the
 * element.
 * @param {string} en
 * @param {string} is
 * @param {{segmentId?: string, names?: object[]}} [at] `names` replaces the English anchor (the unanchored scan)
 * @returns {{index: number, word: string, kind: string, symbol: string, english: string, target: string}[]}
 */
export function offListNames(en, is, { segmentId, names } = {}) {
  const here = names ?? NAMES.filter((n) => n.anchor.test(en));
  const lanthanides = LANTHANIDE.anchor.test(en) || here.some((n) => n.symbol === 'La');
  const hits = [];
  for (const m of proseOnly(is).matchAll(/[\p{L}\p{M}]+/gu)) {
    const word = m[0];
    if (LATIN.has(word.toLowerCase()) && en.toLowerCase().includes(word.toLowerCase())) continue;
    if (NOT_A_NAME.some((x) => x.segmentId === segmentId && x.word === word)) continue;
    const hit = matchWord(word, here, lanthanides);
    if (!hit) continue;
    hits.push({
      index: m.index,
      word,
      kind: hit.kind,
      symbol: hit.name.symbol,
      english: hit.name.english[0],
      target: officialWord(word, hit),
    });
  }
  return hits;
}

/** The parts of a word around its name: what stands before it, and what follows. */
const partsOf = (word, { lead, form }) => [word.slice(0, lead), word.slice(lead + form)];

function officialWord(word, hit) {
  const [before, after] = partsOf(word, hit);
  const { official } = hit.name;
  const first = word[hit.lead];
  const name =
    first === first.toUpperCase() ? official[0].toUpperCase() + official.slice(1) : official;
  // The dative is -íum, as BÍN gives it first: osmíni → osmíum.
  return before + name + (after === 'i' && official.endsWith('íum') ? '' : after);
}

/** The text with every name off the list replaced by the rule. Nothing else changes. */
export function namesTarget({ en, is, segmentId }) {
  let out = is;
  for (const h of offListNames(en, is, { segmentId }).reverse()) {
    out = out.slice(0, h.index) + h.target + out.slice(h.index + h.word.length);
  }
  return out;
}

const tokens = (text) => text.match(/[\p{L}\p{M}]+|[^\p{L}\p{M}]/gu) ?? [];

/** Is `now` the same name as `target`, in any inflection the names take? */
function sameName(target, now) {
  const stem = target.replace(/(?:sins|inu|ið|s|i)$/, '');
  return [target, stem].some((t) => INFLECTIONS.some((i) => now === t + i));
}

/**
 * Sort one answer. Only `equals-target` and `names-only` changed the names and nothing else; a person reads the rest.
 * @param {{segmentId?: string, en: string, sent: string, answer: string|null}} p
 * @returns {{verdict: string, target: string, detail?: string}}
 */
export function judgeAnswer({ segmentId, en, sent, answer }) {
  const target = namesTarget({ en, is: sent, segmentId });
  const say = (verdict, detail) => ({ verdict, target, ...(detail ? { detail } : {}) });
  if (answer === null || answer === undefined) return say('not-answered');
  const markers = markerProblem(sent, answer);
  if (markers) return say('refused-markers', markers);
  if (answer === target) return say('equals-target');
  const left = offListNames(en, answer, { segmentId });
  if (left.length) return say('name-left', left.map((h) => h.word).join(', '));
  const want = tokens(target);
  const now = tokens(answer);
  const was = tokens(sent);
  if (now.length !== want.length) return say('other-change', 'words were added or dropped');
  const others = now.flatMap((t, i) => {
    if (t === want[i]) return [];
    const isName = want[i] !== was[i] && sameName(want[i], t);
    return isName ? [] : [`${want[i]} → ${t}`];
  });
  return others.length ? say('other-change', others.join('; ')) : say('names-only');
}

/**
 * b1Distance — the distance library for the B1 measurement (design §8).
 *
 * This file holds the normalisation step (§8.1): a stored segment text becomes the arrays the edit
 * distances compare, at character and at word level. It is a pure library with no database.
 *
 * Normalisation, in order: the editor view (the same function MT acceptance compares with), NFC,
 * trim, then one pass over the bracket markers. A marker is one token, or its inner text, or the
 * literal character it stands for, by `MARKER_CLASSES`. A well-formed marker of a type the table
 * lacks throws, so a new marker type stops the analysis instead of being counted wrongly. An
 * unclosed `[[`, a stray `]]`, a keep-type marker with no body (`[[i]]`) and a literal-type marker
 * in any form but the empty-body escape (`[[lb]]`, `[[lb:xyz]]`) stay literal text and are counted
 * in `malformed`.
 */

const { editorViewOf } = require('../../tools/lib/mt-normalize.cjs');
const { withOccurrences } = require('../../tools/lib/seg-markers.cjs');

/**
 * How each marker type of tools/lib/marker-types.json enters a distance.
 * - 'keep': the inner text stays, recursively; an attribute after the last top-level `|` (a class,
 *   an id, a url, a target) is dropped. `xref` and `docref` without a text part (`[[xref:id]]`)
 *   become one token keyed on the whole marker, so a changed target is one substitution.
 * - 'token': the whole marker is one element, its own text.
 * - 'literal': the character the marker stands for. `[[lb:]]` and `[[rb:]]` are the empty-body
 *   escapes for `[` and `]` (tools/lib/exercise-html.js escapeLiteralBrackets), and only that
 *   form is: a bare `[[lb]]` or one with a body is malformed.
 * @type {Readonly<Record<string, 'keep'|'token'|'literal'>>}
 */
const MARKER_CLASSES = Object.freeze({
  MATH: 'token',
  MEDIA: 'token',
  TABLE: 'token',
  BR: 'token',
  SPACE: 'token',
  lb: 'literal',
  rb: 'literal',
  sub: 'keep',
  sup: 'keep',
  xref: 'keep',
  link: 'keep',
  term: 'keep',
  docref: 'keep',
  fn: 'keep',
  span: 'keep',
  i: 'keep',
  b: 'keep',
  em: 'keep',
  u: 'keep',
  sc: 'keep',
});

const LITERAL_CHARS = Object.freeze({ lb: '[', rb: ']' });

const MARKER_SCAN = /\[\[([A-Za-z][\w-]*)(:|\]\])|\]\]/g;

// Letters, digits and combining marks, joined by one hyphen (U+002D, U+2010) or apostrophe
// (U+0027, U+2019) between two such runs.
const WORD = /[\p{L}\p{N}\p{M}]+(?:[-‐'’][\p{L}\p{N}\p{M}]+)*/gu;

/**
 * Match every well-formed marker in `text` with a stack, in one linear pass.
 * @returns {{markers: Map<number, object>, malformed: number}} markers by start index
 */
function matchMarkers(text) {
  const markers = new Map();
  const stack = [];
  let malformed = 0;
  MARKER_SCAN.lastIndex = 0;
  let m;
  while ((m = MARKER_SCAN.exec(text)) !== null) {
    if (m[1] === undefined) {
      // a closer
      const open = stack.pop();
      if (open) {
        markers.set(open.start, { ...open, bodyEnd: m.index, after: m.index + 2 });
      } else {
        malformed += 1; // a stray `]]`
      }
    } else if (m[2] === ':') {
      stack.push({ name: m[1], start: m.index, bodyStart: m.index + m[0].length });
    } else {
      markers.set(m.index, {
        name: m[1],
        start: m.index,
        bodyStart: null,
        bodyEnd: null,
        after: m.index + m[0].length,
      });
    }
  }
  malformed += stack.length; // unclosed openers stay literal
  return { markers, malformed };
}

function classOf(name) {
  if (!Object.prototype.hasOwnProperty.call(MARKER_CLASSES, name)) {
    throw new Error(`b1Distance: unknown marker type "${name}" (add it to MARKER_CLASSES)`);
  }
  return MARKER_CLASSES[name];
}

/**
 * Render text[lo, hi) into parts: {text} or {token}. A marker kept literal for its shape adds one
 * to `counts.malformed`.
 * @param {{malformed: number}} counts
 * @returns {{parts: Array<{text?: string, token?: string}>, cut: number|null}} `cut` is the part
 *   count at the last `|` that sits directly in text[lo, hi), not inside a nested marker; null if
 *   there is none. Only a caller rendering a marker body uses it, to keep the parts before the bar
 *   and drop the attribute after it. `normaliseForDistance` renders the whole segment and ignores
 *   it, because a `|` in the segment's own text is ordinary text.
 */
function renderRange(text, markers, lo, hi, counts) {
  const parts = [];
  let buf = '';
  let cut = null;
  const flush = () => {
    if (buf) parts.push({ text: buf });
    buf = '';
  };
  let i = lo;
  while (i < hi) {
    const mk = markers.get(i);
    if (mk && mk.after <= hi) {
      const cls = classOf(mk.name);
      const raw = text.slice(mk.start, mk.after);
      if (cls === 'token') {
        flush();
        parts.push({ token: raw });
      } else if (cls === 'literal') {
        if (mk.bodyStart === null || mk.bodyEnd > mk.bodyStart) {
          // Not the empty-body escape (a bare `[[lb]]`, which exercise-html.js refuses as a stray `[[`,
          // or one with a body): its characters stay literal and it is counted, as an unclosed opener
          // is, so no text vanishes uncounted.
          counts.malformed += 1;
          buf += raw;
        } else {
          buf += LITERAL_CHARS[mk.name];
        }
      } else if (mk.bodyStart === null) {
        // A keep-type marker with no body has no text to keep: literal and counted, as above.
        counts.malformed += 1;
        buf += raw;
      } else {
        const inner = renderRange(text, markers, mk.bodyStart, mk.bodyEnd, counts);
        if (inner.cut === null && (mk.name === 'xref' || mk.name === 'docref')) {
          flush();
          parts.push({ token: raw });
        } else {
          const kept = inner.cut === null ? inner.parts : inner.parts.slice(0, inner.cut);
          for (const p of kept) {
            if (p.text !== undefined) buf += p.text;
            else {
              flush();
              parts.push(p);
            }
          }
        }
      }
      i = mk.after;
    } else {
      if (text[i] === '|') {
        flush();
        cut = parts.length;
        // the bar and what follows it are only dropped if this range is a marker body
      }
      buf += text[i];
      i += 1;
    }
  }
  flush();
  return { parts, cut };
}

/**
 * Normalise a stored segment text for distance (design §8.1).
 *
 * @param {string} storedText - the text as stored (an editor's text or an MT layer)
 * @param {string} enContent - the English segment, which the editor view reads for term markers
 * @returns {{chars: string[], words: string[], malformed: number}} `chars` are code points with
 *   each token one element; `words` are word runs with each token a word of its own;
 *   `malformed` counts unclosed `[[` openers, stray `]]`, keep-type markers with no body and
 *   literal-type markers that are not the empty-body escape, each kept as literal text.
 * @throws {Error} a well-formed marker whose type is not in MARKER_CLASSES
 */
function normaliseForDistance(storedText, enContent) {
  if (typeof storedText !== 'string') {
    throw new TypeError('b1Distance: storedText must be a string');
  }
  const view = editorViewOf(enContent, storedText).normalize('NFC').trim();
  const matched = matchMarkers(view);
  const counts = { malformed: matched.malformed };
  // Top level: a `|` is ordinary text, so the cut is ignored.
  const { parts } = renderRange(view, matched.markers, 0, view.length, counts);
  const { malformed } = counts;

  const merged = [];
  for (const p of parts) {
    const last = merged[merged.length - 1];
    if (p.text !== undefined && last && last.text !== undefined) last.text += p.text;
    else merged.push({ ...p });
  }

  const chars = [];
  const words = [];
  for (const p of merged) {
    if (p.token !== undefined) {
      chars.push(p.token);
      words.push(p.token);
    } else {
      for (const ch of p.text) chars.push(ch);
      for (const w of p.text.matchAll(WORD)) words.push(w[0]);
    }
  }
  return { chars, words, malformed };
}

/**
 * Levenshtein distance by the plain two-row recurrence. The reference implementation (§8.2).
 * @param {number[]} xs
 * @param {number[]} ys
 * @returns {number}
 */
function wagnerFischer(xs, ys) {
  const m = xs.length;
  const n = ys.length;
  let prev = new Array(n + 1);
  let cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    const xi = xs[i - 1];
    for (let j = 1; j <= n; j++) {
      const sub = prev[j - 1] + (xi === ys[j - 1] ? 0 : 1);
      const del = prev[j] + 1;
      const ins = cur[j - 1] + 1;
      cur[j] = sub < del ? (sub < ins ? sub : ins) : del < ins ? del : ins;
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

/**
 * Levenshtein distance by Hyyro's blocked bit-vector form (Myers 1999 section 4): `a` is cut into
 * 32-row blocks and each symbol of `b` advances every block one column, carrying the horizontal
 * delta down. Independent of `wagnerFischer`; `compareImplementations` checks the two agree.
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number}
 */
function bitParallel(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const W = 32;
  const blocks = Math.ceil(m / W);
  const peq = Array.from({ length: blocks }, () => new Map()); // id -> this block's match mask
  for (let i = 0; i < m; i++) {
    const blk = peq[(i / W) | 0];
    blk.set(a[i], blk.get(a[i]) | 0 | (1 << (i % W)));
  }
  const pv = new Int32Array(blocks).fill(-1); // every vertical delta +1 (D[i][0] = i)
  const mv = new Int32Array(blocks);
  const lastRow = 1 << ((m - 1) % W); // row m inside the last block; rows below it are padding
  let score = m;
  for (let j = 0; j < n; j++) {
    let hin = 1; // row 0 is D[0][j] = j, so the top block's incoming delta is +1
    for (let k = 0; k < blocks; k++) {
      let eq = peq[k].get(b[j]) | 0;
      const Pv = pv[k];
      const Mv = mv[k];
      const xv = eq | Mv;
      if (hin < 0) eq |= 1;
      const xh = (((eq & Pv) + Pv) ^ Pv) | eq; // `^` wraps the sum to 32 bits
      let ph = Mv | ~(xh | Pv);
      let mh = Pv & xh;
      const bottom = k === blocks - 1 ? lastRow : 1 << 31;
      const hout = (ph & bottom) !== 0 ? 1 : (mh & bottom) !== 0 ? -1 : 0;
      ph <<= 1;
      mh <<= 1;
      if (hin < 0) mh |= 1;
      else if (hin > 0) ph |= 1;
      pv[k] = mh | ~(xv | ph);
      mv[k] = ph & xv;
      hin = hout;
    }
    score += hin; // the last block's delta at row m
  }
  return score;
}

/** Thrown when the two implementations return different distances (design §8.2). */
class B1DistanceDisagreement extends Error {
  constructor({ level, first, second, lengthX, lengthY }) {
    super(
      `b1Distance: implementations disagree at ${level ?? 'unknown'} level: ` +
        `${first} vs ${second} (lengths ${lengthX}, ${lengthY})`
    );
    this.name = 'B1DistanceDisagreement';
    this.level = level;
    this.first = first;
    this.second = second;
    this.lengthX = lengthX;
    this.lengthY = lengthY;
  }
}

/**
 * Run two implementations and return the first's value, or throw if they differ.
 * @param {number[]} xs
 * @param {number[]} ys
 * @param {(xs: number[], ys: number[]) => number} first
 * @param {(xs: number[], ys: number[]) => number} second
 * @param {string} [level] - carried on the error
 * @returns {number}
 * @throws {B1DistanceDisagreement}
 */
function compareImplementations(xs, ys, first, second, level) {
  const a = first(xs, ys);
  const b = second(xs, ys);
  if (a !== b) {
    throw new B1DistanceDisagreement({
      level,
      first: a,
      second: b,
      lengthX: xs.length,
      lengthY: ys.length,
    });
  }
  return a;
}

/**
 * Edit distance between two normalised texts at one level (design §8.2).
 * @param {{chars: string[], words: string[]}} a - a `normaliseForDistance` result
 * @param {{chars: string[], words: string[]}} b
 * @param {{level: 'char'|'word'}} opts
 * @returns {number}
 */
function distance(a, b, { level }) {
  if (level !== 'char' && level !== 'word') {
    throw new TypeError(`b1Distance: level must be 'char' or 'word', got ${level}`);
  }
  const xs = level === 'char' ? a.chars : a.words;
  const ys = level === 'char' ? b.chars : b.words;
  const ids = new Map();
  const toId = (t) => {
    let id = ids.get(t);
    if (id === undefined) {
      id = ids.size;
      ids.set(t, id);
    }
    return id;
  };
  const xi = xs.map(toId);
  const yi = ys.map(toId);
  return compareImplementations(xi, yi, wagnerFischer, bitParallel, level);
}

/**
 * Pair each final occurrence with the base layer's text for the same id, and list the base
 * occurrences the final text lacks. G1.12 serves every occurrence of a repeated id the first copy,
 * so a pair's `base` is the base layer's first copy, or null when the base lacks the id.
 *
 * `unpairedBase` holds each base occurrence whose key (id and occurrence, as the pairs are keyed)
 * no final occurrence has, so the analysis can tell a lost segment from a kept one. A later base
 * copy of a repeated id is paired by its key even though its own text is never compared, so a
 * complete duplicate-id unit lists nothing. What a lost segment does to a figure is the analysis's
 * call; this only reports it.
 * @param {Array<{segmentId: string, content: string}>} baseRecords
 * @param {Array<{segmentId: string, content: string}>} finalRecords
 * @returns {{
 *   pairs: Array<{key: string, segmentId: string, occurrence: number, base: string|null, final: string}>,
 *   unpairedBase: Array<{key: string, segmentId: string, occurrence: number}>
 * }}
 */
function pairForDistance(baseRecords, finalRecords) {
  const firstCopy = new Map();
  for (const r of baseRecords) {
    if (!firstCopy.has(r.segmentId)) firstCopy.set(r.segmentId, r.content);
  }
  const pairs = withOccurrences(finalRecords).map((r) => ({
    key: r.key,
    segmentId: r.segmentId,
    occurrence: r.occurrence,
    base: firstCopy.has(r.segmentId) ? firstCopy.get(r.segmentId) : null,
    final: r.content,
  }));
  const finalKeys = new Set(pairs.map((p) => p.key));
  const unpairedBase = withOccurrences(baseRecords)
    .filter((r) => !finalKeys.has(r.key))
    .map((r) => ({ key: r.key, segmentId: r.segmentId, occurrence: r.occurrence }));
  return { pairs, unpairedBase };
}

module.exports = {
  MARKER_CLASSES,
  normaliseForDistance,
  wagnerFischer,
  bitParallel,
  B1DistanceDisagreement,
  compareImplementations,
  distance,
  pairForDistance,
};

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
 * unclosed `[[` stays literal text and is counted in `malformed`.
 */

const { editorViewOf } = require('../../tools/lib/mt-normalize.cjs');

/**
 * How each marker type of tools/lib/marker-types.json enters a distance.
 * - 'keep': the inner text stays, recursively; an attribute after the last top-level `|` (a class,
 *   an id, a url, a target) is dropped. `xref` and `docref` without a text part (`[[xref:id]]`)
 *   become one token keyed on the whole marker, so a changed target is one substitution.
 * - 'token': the whole marker is one element, its own text.
 * - 'literal': the character the marker stands for. `[[lb:]]` and `[[rb:]]` are the empty-body
 *   escapes for `[` and `]` (tools/lib/exercise-html.js escapeLiteralBrackets).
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
 * Render text[lo, hi) into parts: {text} or {token}.
 * @returns {{parts: Array<{text?: string, token?: string}>, cut: number|null}} `cut` is the part
 *   count at the last top-level `|`.
 */
function renderRange(text, markers, lo, hi) {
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
        buf += LITERAL_CHARS[mk.name];
      } else if (mk.bodyStart !== null) {
        const inner = renderRange(text, markers, mk.bodyStart, mk.bodyEnd);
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
 *   `malformed` counts unclosed `[[` openers and stray `]]`.
 * @throws {Error} a well-formed marker whose type is not in MARKER_CLASSES
 */
function normaliseForDistance(storedText, enContent) {
  if (typeof storedText !== 'string') {
    throw new TypeError('b1Distance: storedText must be a string');
  }
  const view = editorViewOf(enContent, storedText).normalize('NFC').trim();
  const { markers, malformed } = matchMarkers(view);
  // Top level: a `|` is ordinary text, so the cut is ignored.
  const { parts } = renderRange(view, markers, 0, view.length);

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

module.exports = { MARKER_CLASSES, normaliseForDistance };

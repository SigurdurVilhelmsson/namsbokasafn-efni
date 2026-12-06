// tools/__tests__/math-label-substitute.test.js
import { describe, it, expect } from 'vitest';
import {
  buildGlossaryMap,
  resolveLabel,
  buildResolver,
  substituteMathLabels,
  reportMathLabels,
} from '../lib/math-label-substitute.js';
import { SHORT_LABEL_MAX, LOCALIZABLE_SHORT_LABELS } from '../lib/math-label-inventory.js';

// The mechanism tests below use `reaction` → `hvarf`, a label longer than SHORT_LABEL_MAX, so
// they do not depend on which short labels are ruled localizable. Until 2026-12-05 they used
// `rate` → `hraði`, which localizes only because LOCALIZABLE_SHORT_LABELS lists it, and that
// list is a ruling, provisional like every other (§C295, [USER] 2026-12-05).
const WORD = 'reaction';
const IS = 'hvarf';

describe('fixtures', () => {
  it('PRECONDITION: the mechanism label is longer than SHORT_LABEL_MAX', () => {
    expect([...WORD].length).toBeGreaterThan(SHORT_LABEL_MAX);
  });
});

describe('buildGlossaryMap', () => {
  it('keeps only approved terms with non-empty Icelandic, keyed lowercase', () => {
    const g = {
      terms: [
        { english: 'Rate', icelandic: 'hraði', status: 'approved' },
        { english: 'sub', icelandic: '', status: 'approved' }, // empty → dropped
        { english: 'cell', icelandic: 'ker', status: 'pending' }, // not approved → dropped
      ],
    };
    const { map } = buildGlossaryMap(g);
    expect(map.get('rate')).toBe('hraði');
    expect(map.has('sub')).toBe(false);
    expect(map.has('cell')).toBe(false);
  });

  it('reports a competition instead of resolving it silently (C18)', () => {
    const g = {
      terms: [
        { english: 'atom', icelandic: 'frumeind', status: 'approved' },
        { english: 'atom', icelandic: 'atóm', status: 'approved' },
      ],
    };
    const { collisions } = buildGlossaryMap(g);
    expect(collisions.competitions).toHaveLength(1);
    expect(collisions.competitions[0].candidates).toEqual(['frumeind', 'atóm']);
  });

  // BYTE-NEUTRALITY. This PR must not change a single rendered byte, so the
  // Map must keep resolving to the LAST qualifying entry exactly as before.
  // Stated as "last wins" rather than "same as before the change" because the
  // latter is untestable — it collapses to hardcoding the value.
  it('still resolves to the LAST qualifying entry (byte-neutral)', () => {
    const g = {
      terms: [
        { english: 'atom', icelandic: 'frumeind', status: 'approved' },
        { english: 'atom', icelandic: 'atóm', status: 'approved' },
      ],
    };
    const { map } = buildGlossaryMap(g);
    expect(map.get('atom')).toBe('atóm');
  });

  // The report must not be able to drift from the Map it describes. Asserting
  // them independently would let a confidently-wrong report ship green.
  it('chosen equals what the map actually returns', () => {
    const g = {
      terms: [
        { english: 'group', icelandic: 'flokkur', status: 'approved' },
        { english: 'group', icelandic: 'hópur', status: 'approved' },
      ],
    };
    const { map, collisions } = buildGlossaryMap(g);
    expect(collisions.competitions[0].chosen).toBe(map.get('group'));
  });
});

describe('resolveLabel precedence', () => {
  const glossaryMap = new Map([['dep', 'útfelling']]);
  it('overlay Icelandic wins', () => {
    expect(resolveLabel(WORD, { overlay: { [WORD]: IS }, glossaryMap })).toEqual({
      value: IS,
      source: 'overlay-translated',
    });
  });
  it('self-map → English, STOP (no glossary)', () => {
    expect(resolveLabel('ppm', { overlay: { ppm: 'ppm' }, glossaryMap })).toEqual({
      value: 'ppm',
      source: 'overlay-self',
    });
  });
  it('pending (empty) falls through to an approved glossary term', () => {
    // FIXTURE CHANGED 2026-09-04, not the assertion: this used `dep`, which the
    // [USER] short-label ruling now pins to English. The behaviour under test —
    // an empty overlay value falls through to the glossary — is unchanged for
    // labels longer than SHORT_LABEL_MAX, so the fixture moved rather than the test.
    const longMap = new Map([['deposition', 'útfelling']]);
    expect(
      resolveLabel('deposition', { overlay: { deposition: '' }, glossaryMap: longMap })
    ).toEqual({ value: 'útfelling', source: 'glossary' });
  });
  it('🔴 …but a SHORT pending label is no longer auto-upgraded by the glossary', () => {
    // [USER] ruling 2026-09-04. A short label that is not allow-listed keeps its English,
    // so the glossary may not reach it — this is what stops `E°cell` becoming `Eker°`.
    // The label and its glossary value are the test's own. Until 2026-12-05 this used
    // `dep`, which keeps its English only by ruling (§C295: rulings are provisional).
    const own = 'qzxwvu'.slice(0, SHORT_LABEL_MAX);
    expect(LOCALIZABLE_SHORT_LABELS.has(own)).toBe(false);
    const ownMap = new Map([[own, 'prufugildi']]);
    expect(resolveLabel(own, { overlay: { [own]: '' }, glossaryMap: ownMap })).toEqual({
      value: own,
      source: 'english',
    });
  });
  it('pending with no glossary term keeps English', () => {
    expect(resolveLabel('tet', { overlay: { tet: '' }, glossaryMap })).toEqual({
      value: 'tet',
      source: 'english',
    });
  });
  it('absent key behaves as pending', () => {
    expect(resolveLabel('zzz', { overlay: {}, glossaryMap })).toEqual({
      value: 'zzz',
      source: 'english',
    });
  });
});

describe('substituteMathLabels', () => {
  const resolve = buildResolver({ overlay: { [WORD]: IS, ppm: 'ppm' }, glossaryMap: new Map() });
  it('replaces a bare exact-match label', () => {
    expect(substituteMathLabels(`<m:mi>${WORD}</m:mi>`, resolve)).toBe(`<m:mi>${IS}</m:mi>`);
  });
  it('leaves a multi-word phrase untouched (whole-node, not substring)', () => {
    const s = '<m:mtext>14.82 g carbon</m:mtext>';
    expect(substituteMathLabels(s, resolve)).toBe(s);
  });
  it('leaves a self-map/English label byte-identical', () => {
    expect(substituteMathLabels('<m:mtext>ppm</m:mtext>', resolve)).toBe('<m:mtext>ppm</m:mtext>');
  });
  it('does not match a node containing child elements', () => {
    const s = `<m:mtext><m:mi>${WORD}</m:mi></m:mtext>`;
    // inner has "<" so the outer node is not matched; the inner m:mi still is
    expect(substituteMathLabels(s, resolve)).toBe(`<m:mtext><m:mi>${IS}</m:mi></m:mtext>`);
  });
  it('preserves surrounding whitespace inside the node', () => {
    expect(substituteMathLabels(`<m:mtext>  ${WORD}  </m:mtext>`, resolve)).toBe(
      `<m:mtext>  ${IS}  </m:mtext>`
    );
  });
  it('throws (OV-M2) if a resolved value carries a forbidden XML char', () => {
    const bad = buildResolver({ overlay: { [WORD]: 'a<b' }, glossaryMap: new Map() });
    expect(() => substituteMathLabels(`<m:mi>${WORD}</m:mi>`, bad)).toThrow(/forbidden/);
  });
  it('throws (OV-M2) on a self-map whose value carries a forbidden XML char', () => {
    const r = buildResolver({ overlay: { 'a"b': 'a"b' }, glossaryMap: new Map() });
    expect(() => substituteMathLabels('<m:mtext>a"b</m:mtext>', r)).toThrow(/forbidden/);
  });
  // A replacement string's `$` patterns must be written, not expanded (register, 2026-10-09:
  // the same shape renderItemBody had, fixed in e2a1d7a6a). `$&` and `$'` cannot reach here,
  // because FORBIDDEN_XML refuses `&` and `'`; `$$` and `` $` `` can, and String.replace
  // would turn them into `$` and the text before the label.
  it('writes a value holding `$$` literally', () => {
    const r = buildResolver({ overlay: { [WORD]: 'a$$b' }, glossaryMap: new Map() });
    expect(substituteMathLabels(`<m:mi>${WORD}</m:mi>`, r)).toBe('<m:mi>a$$b</m:mi>');
  });
  it('writes a value holding `$`` literally, even after leading whitespace', () => {
    const r = buildResolver({ overlay: { [WORD]: 'x$`y' }, glossaryMap: new Map() });
    expect(substituteMathLabels(`<m:mtext>  ${WORD}</m:mtext>`, r)).toBe(
      '<m:mtext>  x$`y</m:mtext>'
    );
  });
  it('does not throw on english-passthrough text containing legal quotes/entities', () => {
    const r = buildResolver({ overlay: { [WORD]: IS }, glossaryMap: new Map() });
    const s = '<m:mtext>"products" &amp; more</m:mtext>';
    expect(() => substituteMathLabels(s, r)).not.toThrow();
    expect(substituteMathLabels(s, r)).toBe(s);
  });
});

describe('resolveLabel — case + whitespace hardening', () => {
  // `solution` is longer than SHORT_LABEL_MAX; this used `acid`, which reaches the glossary
  // only because LOCALIZABLE_SHORT_LABELS lists it (§C295: rulings are provisional).
  const glossaryMap = new Map([['solution', 'lausn']]);
  it('#1 capitalized word falls back to the lowercase overlay key', () => {
    expect(resolveLabel('Reaction', { overlay: { [WORD]: IS }, glossaryMap })).toEqual({
      value: IS,
      source: 'overlay-translated',
    });
  });
  it('#1 a capitalized allow-listed short label is looked up lowercase on the allowlist', () => {
    // `Rate` covered this until 2026-12-05. Which short labels localize is a ruling
    // (provisional, §C295), so the label is read from the allowlist as it stands (`rate`
    // while it is on it) and the overlay value is the test's own.
    const word = LOCALIZABLE_SHORT_LABELS.has('rate')
      ? 'rate'
      : [...LOCALIZABLE_SHORT_LABELS].find((l) => /^[a-z]{3,}$/.test(l));
    expect(
      word,
      'the allowlist holds no all-letter label of 3+ chars, so this is vacuous'
    ).toBeTruthy();
    const capitalized = word[0].toUpperCase() + word.slice(1);
    expect(
      resolveLabel(capitalized, { overlay: { [word]: 'prufugildi' }, glossaryMap: new Map() })
    ).toEqual({ value: 'prufugildi', source: 'overlay-translated' });
  });
  it('#1 capitalized word falls back to the lowercased glossary key', () => {
    expect(resolveLabel('Solution', { overlay: {}, glossaryMap })).toEqual({
      value: 'lausn',
      source: 'glossary',
    });
  });
  it('#1 exact-case overlay key still wins over the lowercase fallback', () => {
    expect(
      resolveLabel('Reaction', {
        overlay: { Reaction: 'Hvarf', [WORD]: IS },
        glossaryMap: new Map(),
      })
    ).toEqual({ value: 'Hvarf', source: 'overlay-translated' });
  });
  it('#1 a formula / short / mixed token is NOT case-folded', () => {
    // "NaCl" lowercases to "nacl" which is not a key → stays english (no false hit)
    expect(resolveLabel('NaCl', { overlay: { nacl: 'x' }, glossaryMap: new Map() })).toEqual({
      value: 'NaCl',
      source: 'english',
    });
  });
  it('#4 whitespace-only overlay value is pending (falls through), not a translation', () => {
    expect(resolveLabel('vap', { overlay: { vap: ' ' }, glossaryMap: new Map() })).toEqual({
      value: 'vap',
      source: 'english',
    });
  });
  it('#4 value equal to the key after trimming is a self-map', () => {
    expect(resolveLabel('amu', { overlay: { amu: 'amu ' }, glossaryMap: new Map() })).toEqual({
      value: 'amu',
      source: 'overlay-self',
    });
  });
  it('#4 a trailing space on a real translation is trimmed off the emitted value', () => {
    expect(resolveLabel(WORD, { overlay: { [WORD]: `${IS} ` }, glossaryMap: new Map() })).toEqual({
      value: IS,
      source: 'overlay-translated',
    });
  });
});

describe('substituteMathLabels — entity-decoded matching (#5)', () => {
  // FIXTURE CHANGED 2026-09-04: this used `all` -> `allur`, and the [USER]
  // short-label ruling now pins any <=4-char label to English. The behaviour
  // under test is ENTITY PRESERVATION, not translation, so the fixture moved to a
  // long label rather than the check being retired.
  const resolve = buildResolver({ overlay: { solution: 'lausn' }, glossaryMap: new Map() });
  it('matches a label whose node carries a trailing entity-encoded NBSP, preserving the entity', () => {
    expect(substituteMathLabels('<m:mtext>solution&#x00A0;</m:mtext>', resolve)).toBe(
      '<m:mtext>lausn&#x00A0;</m:mtext>'
    );
  });
  it('#4 whitespace-only overlay never blanks a label (pending → unchanged)', () => {
    const r = buildResolver({ overlay: { rate: ' ' }, glossaryMap: new Map() });
    expect(substituteMathLabels('<m:mtext>rate</m:mtext>', r)).toBe('<m:mtext>rate</m:mtext>');
  });
});

describe('reportMathLabels', () => {
  it('flags a bucket-1 label absent from the overlay as unmapped', () => {
    const resolve = buildResolver({ overlay: {}, glossaryMap: new Map() });
    const r = reportMathLabels('<m:math><m:mi>newlabel</m:mi></m:math>', resolve, { overlay: {} });
    expect(r.unmapped).toContain('newlabel');
  });
  it('advises when a glossary fill exceeds 6 chars in a subscript slot', () => {
    // FIXTURE CHANGED 2026-09-04: `surr` is now pinned to English by the [USER]
    // short-label ruling, so it can never produce a glossary fill to advise about.
    // The check itself — "a long Icelandic fill in a subscript is hard to read" —
    // is unchanged, so the fixture moved to a long label.
    const overlay = { surroundings: '' };
    const glossaryMap = new Map([['surroundings', 'umhverfi']]); // 8 chars
    const resolve = buildResolver({ overlay, glossaryMap });
    const cnxml = '<m:math><m:msub><m:mi>q</m:mi><m:mtext>surroundings</m:mtext></m:msub></m:math>';
    const r = reportMathLabels(cnxml, resolve, { overlay });
    expect(r.longSubscriptFills).toEqual([{ token: 'surroundings', value: 'umhverfi', cp: 8 }]);
  });
  it('does not advise for a glossary fill in a non-subscript (inline) slot', () => {
    const overlay = { surr: '' };
    const glossaryMap = new Map([['surr', 'umhverfi']]);
    const resolve = buildResolver({ overlay, glossaryMap });
    const cnxml = '<m:math><m:mtext>surr</m:mtext></m:math>';
    const r = reportMathLabels(cnxml, resolve, { overlay });
    expect(r.longSubscriptFills).toEqual([]);
  });
});

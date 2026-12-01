// server/__tests__/b1DistanceAlgorithms.test.js
//
// The two independent edit distances and the pairing of records (design §8.2, §8.5).
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const {
  normaliseForDistance,
  wagnerFischer,
  bitParallel,
  compareImplementations,
  distance,
  pairForDistance,
  B1DistanceDisagreement,
} = require('../lib/b1Distance');

const n = (t) => normaliseForDistance(t, '');
const dc = (a, b) => distance(n(a), n(b), { level: 'char' });
const dw = (a, b) => distance(n(a), n(b), { level: 'word' });

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randSeq = (rnd, len, alphabet) =>
  Array.from({ length: len }, () => Math.floor(rnd() * alphabet));

describe('hand cases', () => {
  it('one_substitution_insertion_deletion', () => {
    // köttur -> kettur: ö becomes e, one substitution.
    expect(dc('köttur', 'kettur')).toBe(1);
    // kettir -> kettirnir: three letters appended, three insertions.
    expect(dc('kettir', 'kettirnir')).toBe(3);
    // 'hestur sá' -> 'hestur': the word sá is deleted, one word deletion.
    expect(dw('hestur sá', 'hestur')).toBe(1);
  });

  it('word_swap', () => {
    // Words: [rauður, bolti] -> [bolti, rauður]: both differ in place, 2 substitutions
    // (no cheaper path: delete+insert is also 2).
    expect(dw('rauður bolti', 'bolti rauður')).toBe(2);
    // Chars: 'rauður bolti' vs 'bolti rauður', 12 each, and no position holds the same
    // character in both, so twelve substitutions. Keeping the shared 'rauður' instead costs six
    // insertions before it and six deletions after it, also 12; nothing is cheaper.
    expect(dc('rauður bolti', 'bolti rauður')).toBe(12);
  });

  it('icelandic_letters', () => {
    expect(dc('þú', 'þu')).toBe(1);
    const composed = String.fromCharCode(0xe1);
    const decomposed = 'a' + String.fromCharCode(0x301);
    expect(dc(composed, decomposed)).toBe(0); // composed against a + U+0301
    expect(dw(composed, decomposed)).toBe(0);
  });

  it('math_moved_or_changed', () => {
    // Words: [MATH1, er] -> [er, MATH1]: two substitutions.
    expect(dw('[[MATH:1]] er', 'er [[MATH:1]]')).toBe(2);
    // One token substituted for another token.
    expect(dc('[[MATH:1]]', '[[MATH:2]]')).toBe(1);
  });

  it('marker_only_change', () => {
    // [[i:fast efni]] keeps its text, so the texts are equal at char level.
    expect(dc('[[i:fast efni]]', 'fast efni')).toBe(0);
    // bare xrefs are tokens keyed on the whole marker: one substitution.
    expect(dc('[[xref:a]]', '[[xref:b]]')).toBe(1);
  });

  it('empty_texts', () => {
    expect(dc('', 'abc')).toBe(3);
    expect(dc('', '')).toBe(0);
    expect(dw('', '')).toBe(0);
  });

  it('a_level_other_than_char_or_word_throws', () => {
    expect(() => distance(n('a'), n('b'), { level: 'line' })).toThrow(TypeError);
    expect(() => distance(n('a'), n('b'), { level: 'line' })).toThrow(/'char' or 'word', got line/);
    expect(() => distance(n('a'), n('b'), {})).toThrow(/got undefined/);
  });
});

describe('pairForDistance', () => {
  const rec = (segmentId, content) => ({ segmentId, content });

  it('duplicate_id_unit_pairs_first_copy', () => {
    const { pairs, unpairedBase } = pairForDistance(
      [rec('X', 'A1'), rec('X', 'A2')],
      [rec('X', 'A1b'), rec('X', 'A1c')]
    );
    expect(pairs.map((p) => p.key)).toEqual(['X', 'X#1']);
    expect(pairs.map((p) => p.base)).toEqual(['A1', 'A1']);
    expect(pairs.map((p) => p.final)).toEqual(['A1b', 'A1c']);
    expect(pairs.map((p) => p.occurrence)).toEqual([0, 1]);
    // Control for the list below: a complete duplicate-id unit loses nothing, though the base's second copy is
    // never compared.
    expect(unpairedBase).toEqual([]);
  });

  it('absent_base_is_null', () => {
    const { pairs } = pairForDistance([], [rec('Y', 'z')]);
    expect(pairs).toEqual([{ key: 'Y', segmentId: 'Y', occurrence: 0, base: null, final: 'z' }]);
  });

  it('a_base_segment_the_final_lacks_is_listed', () => {
    const { pairs, unpairedBase } = pairForDistance(
      [rec('A', 'a'), rec('B', 'b')],
      [rec('A', 'a2')]
    );
    expect(pairs.map((p) => p.key)).toEqual(['A']);
    expect(unpairedBase).toEqual([{ key: 'B', segmentId: 'B', occurrence: 0 }]);
  });

  it('a_lost_occurrence_of_a_repeated_id_is_listed', () => {
    const { pairs, unpairedBase } = pairForDistance(
      [rec('X', 'A1'), rec('X', 'A2')],
      [rec('X', 'A1b')]
    );
    expect(pairs.map((p) => p.key)).toEqual(['X']);
    expect(unpairedBase).toEqual([{ key: 'X#1', segmentId: 'X', occurrence: 1 }]);
  });

  it('re_served_base_is_used', () => {
    // The base layer's own text differs from the pure text; the distance is to the base.
    const pure = 'hestur';
    const base = 'hesturinn';
    const {
      pairs: [p],
    } = pairForDistance([rec('Z', base)], [rec('Z', 'hesturinn')]);
    expect(dc(p.base, p.final)).toBe(0);
    expect(dc(pure, p.final)).toBe(3);
  });
});

describe('agreement', () => {
  it('bit_parallel_agrees_across_block_boundaries', () => {
    const rnd = mulberry32(20261130);
    const lens = [0, 1, 31, 32, 33, 63, 64, 65, 96, 130];
    const alphabets = [2, 5, 1000];
    const perCell = 20;
    let compared = 0;
    const disagreements = [];
    for (const lx of lens) {
      for (const ly of lens) {
        for (const alphabet of alphabets) {
          for (let k = 0; k < perCell; k++) {
            const x = randSeq(rnd, lx, alphabet);
            const y = randSeq(rnd, ly, alphabet);
            const bp = bitParallel(x, y);
            const wf = wagnerFischer(x, y);
            compared += 1;
            if (bp !== wf)
              disagreements.push(`lx=${lx} ly=${ly} alphabet=${alphabet}: ${bp} vs ${wf}`);
          }
        }
      }
    }
    // Control: every cell of the grid was compared, so an empty list is not an empty loop.
    expect(compared).toBe(lens.length * lens.length * alphabets.length * perCell);
    expect(disagreements).toEqual([]);
  });

  it('random_pairs_agree', () => {
    const rnd = mulberry32(7);
    let bad = 0;
    for (let k = 0; k < 2000; k++) {
      const alphabet = [2, 4, 26, 500][k % 4];
      const x = randSeq(rnd, Math.floor(rnd() * 201), alphabet);
      const y = randSeq(rnd, Math.floor(rnd() * 201), alphabet);
      if (bitParallel(x, y) !== wagnerFischer(x, y)) bad += 1;
    }
    expect(bad).toBe(0);
  });

  it('metric_properties', () => {
    // Each implementation on its own, so a property one of them breaks is not hidden by the other.
    const violations = {};
    for (const [name, d] of [
      ['bitParallel', bitParallel],
      ['wagnerFischer', wagnerFischer],
    ]) {
      const rnd = mulberry32(99);
      violations[name] = 0;
      for (let k = 0; k < 200; k++) {
        const x = randSeq(rnd, Math.floor(rnd() * 120), 4);
        const y = randSeq(rnd, Math.floor(rnd() * 120), 4);
        const dxy = d(x, y);
        const ok =
          d(x, x) === 0 &&
          dxy === d(y, x) &&
          dxy >= Math.abs(x.length - y.length) &&
          dxy <= Math.max(x.length, y.length);
        if (!ok) violations[name] += 1;
      }
    }
    expect(violations).toEqual({ bitParallel: 0, wagnerFischer: 0 });
  });

  it('disagreement_throws', () => {
    let err;
    try {
      compareImplementations([1, 2], [1, 3], wagnerFischer, () => 99);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(B1DistanceDisagreement);
    expect([err.first, err.second]).toEqual([1, 99]);
    expect([err.lengthX, err.lengthY]).toEqual([2, 2]);
  });

  it('agreeing_implementations_return_the_value', () => {
    expect(compareImplementations([1, 2], [1, 3], wagnerFischer, bitParallel)).toBe(1);
  });
});

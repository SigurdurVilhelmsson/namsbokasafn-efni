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
    // Chars: 'rauður bolti' (12) vs 'bolti rauður' (12). A plain Levenshtein gives 12:
    // the best alignment keeps at most one common character in place.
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
});

describe('pairForDistance', () => {
  const rec = (segmentId, content) => ({ segmentId, content });

  it('duplicate_id_unit_pairs_first_copy', () => {
    const out = pairForDistance(
      [rec('X', 'A1'), rec('X', 'A2')],
      [rec('X', 'A1b'), rec('X', 'A1c')]
    );
    expect(out.map((p) => p.key)).toEqual(['X', 'X#1']);
    expect(out.map((p) => p.base)).toEqual(['A1', 'A1']);
    expect(out.map((p) => p.final)).toEqual(['A1b', 'A1c']);
    expect(out.map((p) => p.occurrence)).toEqual([0, 1]);
  });

  it('absent_base_is_null', () => {
    const out = pairForDistance([], [rec('Y', 'z')]);
    expect(out).toEqual([{ key: 'Y', segmentId: 'Y', occurrence: 0, base: null, final: 'z' }]);
  });

  it('re_served_base_is_used', () => {
    // The base layer's own text differs from the pure text; the distance is to the base.
    const pure = 'hestur';
    const base = 'hesturinn';
    const [p] = pairForDistance([rec('Z', base)], [rec('Z', 'hesturinn')]);
    expect(dc(p.base, p.final)).toBe(0);
    expect(dc(pure, p.final)).toBe(3);
  });
});

describe('agreement', () => {
  it('bit_parallel_agrees_across_block_boundaries', () => {
    const rnd = mulberry32(20261130);
    const lens = [0, 1, 31, 32, 33, 63, 64, 65, 96, 130];
    for (const lx of lens) {
      for (const ly of lens) {
        for (const alphabet of [2, 5, 1000]) {
          for (let k = 0; k < 20; k++) {
            const x = randSeq(rnd, lx, alphabet);
            const y = randSeq(rnd, ly, alphabet);
            const bp = bitParallel(x, y);
            if (bp !== wagnerFischer(x, y)) {
              throw new Error(`disagree lx=${lx} ly=${ly} alphabet=${alphabet}`);
            }
          }
        }
      }
    }
    expect(true).toBe(true);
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
    const rnd = mulberry32(99);
    let violations = 0;
    for (let k = 0; k < 200; k++) {
      const x = randSeq(rnd, Math.floor(rnd() * 120), 4);
      const y = randSeq(rnd, Math.floor(rnd() * 120), 4);
      const dxy = bitParallel(x, y);
      const ok =
        bitParallel(x, x) === 0 &&
        dxy === bitParallel(y, x) &&
        dxy >= Math.abs(x.length - y.length) &&
        dxy <= Math.max(x.length, y.length);
      if (!ok) violations += 1;
    }
    expect(violations).toBe(0);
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

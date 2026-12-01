// server/__tests__/b1DistanceLayers.test.js
//
// The distance over two committed MT layers (design §8.2). These are MT output, not research data.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { normaliseForDistance, distance, pairForDistance } = require('../lib/b1Distance');
const { parseSegmentRecords } = require('../../tools/lib/seg-markers.cjs');

const BOOK = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../books/efnafraedi-2e'
);
const MODULES = ['m68723', 'm68724', 'm68726']; // m68726 is the smallest other ch05 module in both layers
const read = (rel) => fs.readFileSync(path.join(BOOK, rel), 'utf8');

describe('real layers', () => {
  it('pure_mt_against_fable_layer', () => {
    const totals = { char: 0, word: 0 };
    let pairs = 0;
    let selfNonZero = 0;
    const unpaired = [];
    for (const m of MODULES) {
      const base = parseSegmentRecords(read(`02-mt-output/ch05/${m}-segments.is.md`));
      const fable = parseSegmentRecords(read(`02-mt-fable/ch05/${m}-segments.is.md`));
      const en = new Map(
        parseSegmentRecords(read(`02-for-mt/ch05/${m}-segments.en.md`)).map((r) => [
          r.segmentId,
          r.content,
        ])
      );
      const paired = pairForDistance(base, fable);
      unpaired.push(...paired.unpairedBase.map((u) => `${m}:${u.key}`));
      for (const p of paired.pairs) {
        expect(p.base).not.toBeNull();
        const enc = en.get(p.segmentId) ?? '';
        const a = normaliseForDistance(p.base, enc);
        const b = normaliseForDistance(p.final, enc);
        pairs += 1;
        for (const level of ['char', 'word']) {
          totals[level] += distance(a, b, { level });
          if (distance(a, a, { level }) !== 0) selfNonZero += 1;
          if (distance(b, b, { level }) !== 0) selfNonZero += 1;
        }
      }
    }
    expect(pairs).toBeGreaterThan(0);
    expect(totals.char).toBeGreaterThan(0); // control: the Fable layer changed some text
    expect(totals.word).toBeGreaterThan(0);
    expect(selfNonZero).toBe(0);
    expect(unpaired).toEqual([]); // the Fable layer kept every segment of the base (measured 2026-12-01)
  });
});

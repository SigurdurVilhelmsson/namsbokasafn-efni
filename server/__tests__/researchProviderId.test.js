// server/__tests__/researchProviderId.test.js — §C273: one reading of a token's `sub` for every research route.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const { providerIdOf } = require('../lib/researchProviderId');

describe('providerIdOf', () => {
  it.each([
    ['a string', 'a1b2-c3d4', 'a1b2-c3d4'],
    ['a string of digits', '93001', '93001'],
    ['a whole number', 93001, '93001'],
    ['zero', 0, '0'],
    ['a whole number written with a fraction part', 93001.0, '93001'],
  ])('%s is a provider id', (_name, sub, expected) => {
    expect(providerIdOf(sub)).toBe(expected);
  });

  it.each([
    ['an empty string', ''],
    ['a fraction', 93001.5],
    ['a number past the safe range', 2 ** 53],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['a boolean', true],
    ['null', null],
    ['undefined', undefined],
    ['an object', { id: '93001' }],
    ['an array', ['93001']],
  ])('%s is not', (_name, sub) => {
    expect(providerIdOf(sub)).toBe(null);
  });
});

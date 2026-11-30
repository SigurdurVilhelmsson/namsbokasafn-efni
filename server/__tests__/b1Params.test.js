// server/__tests__/b1Params.test.js
//
// The tick constants (plan Task 1) are an enforceable value in code; the frozen protocol's b1-params block is the
// record. This test ties the two, with controls that prove the comparison can fail.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { PROTOCOL_PATH, readParams } = require('../lib/b1Protocol');
const { B1_PARAMS, paramMismatches, idleCapCovers } = require('../lib/b1Params');

const read = () => readParams(fs.readFileSync(PROTOCOL_PATH, 'utf8'));

describe('b1Params', () => {
  it('every code constant equals the protocol block', () => {
    const r = read();
    expect(r.ok).toBe(true);
    expect(paramMismatches(r.params)).toEqual([]);
  });
  it('control: a doctored block is caught by name', () => {
    expect(paramMismatches({ ...read().params, TICK_MS: 4000 })).toEqual(['TICK_MS']);
  });
  it('control: a key missing from the block is caught by name', () => {
    const rest = { ...read().params };
    delete rest.CELL_FLOOR;
    expect(paramMismatches(rest)).toEqual(['CELL_FLOOR']);
  });
  it('the constants are frozen', () => {
    expect(Object.isFrozen(B1_PARAMS)).toBe(true);
  });
  it('the capture cap covers the sensitivity range once it is ruled', () => {
    expect(idleCapCovers(read().params.IDLE_SENSITIVITY_RANGE_MS)).toBe(true);
  });
  it('control: a range above the cap is caught', () => {
    expect(idleCapCovers([0, B1_PARAMS.TICK_IDLE_CAP_MS + 1])).toBe(false);
  });
});

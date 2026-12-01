// When the B1 calibration's outage case may start (design §8.4, plan call 11). The research-file outage monitor's
// real timer starts while server/index.js loads, so calibration-server.js stamps the clock either side of that load,
// and the k-th tick lies in [bootStartMs + k·period, bootEndMs + k·period + drift]. The case waits out any tick its
// window could reach.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { monitorTickWait } = require('../e2e/helpers/monitor-window');

const P = 300000;
const BASE = { bootStartMs: 0, bootEndMs: 1000, periodMs: P, windowMs: 30000, driftMs: 5000 };
const at = (nowMs, over = {}) => monitorTickWait({ ...BASE, nowMs, ...over });

describe('monitorTickWait', () => {
  it('is 0 when the window ends before the first tick can fire', () => {
    expect(at(100000)).toBe(0);
  });

  it("waits out the first tick's whole bracket when the window would reach its earliest time", () => {
    // window [280000, 310000] reaches 300000; the latest the tick can fire is 1000 + 300000 + 5000
    expect(at(280000)).toBe(26000);
  });

  it('counts a window that ends exactly at the earliest tick', () => {
    expect(at(270000)).toBe(36000);
  });

  it('waits for the rest of the bracket when the case starts inside it', () => {
    expect(at(300500)).toBe(5500);
  });

  it('is 0 just after a bracket, the next tick being a period away', () => {
    expect(at(306001)).toBe(0);
  });

  it('applies to a later tick, not only the first', () => {
    expect(at(580000)).toBe(26000);
  });

  it('widens the bracket by the time the server took to load', () => {
    // a 3 s load: the first tick may fire as late as 3000 + 300000 + 5000
    expect(at(280000, { bootEndMs: 3000 })).toBe(28000);
  });

  it('refuses when no window fits between two ticks', () => {
    expect(() => at(1000, { windowMs: 294000 })).toThrow(/no window fits/);
  });

  it('refuses a load that ends before it starts', () => {
    expect(() => at(1000, { bootStartMs: 2000, bootEndMs: 1000 })).toThrow(/bootEndMs/);
  });

  it('refuses a figure that is not a finite number', () => {
    expect(() => at(Number.NaN)).toThrow(/nowMs/);
    expect(() => at(1000, { bootStartMs: undefined })).toThrow(/bootStartMs/);
  });
});

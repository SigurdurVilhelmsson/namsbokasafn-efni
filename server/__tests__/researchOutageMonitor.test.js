import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createOutageMonitor } = require('../services/researchOutageMonitor');

function setup(initial = { ok: true, reason: null }) {
  let answer = initial;
  const check = vi.fn(() => {
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const reopen = vi.fn();
  const logger = { warn: vi.fn(), info: vi.fn() };
  const timer = { unref: vi.fn() };
  const schedule = vi.fn(() => timer);
  const monitor = createOutageMonitor({ check, reopen, logger, intervalMs: 1234, schedule });
  return { monitor, check, reopen, logger, timer, schedule, set: (a) => (answer = a) };
}

describe('outage monitor (spec §7.5)', () => {
  it('logs the state once at boot', () => {
    const up = setup();
    up.monitor.start();
    expect(up.logger.info).toHaveBeenCalledTimes(1);
    expect(up.logger.info).toHaveBeenCalledWith('Research file available');
    const down = setup({ ok: false, reason: 'missing' });
    down.monitor.start();
    expect(down.logger.warn).toHaveBeenCalledTimes(1);
    expect(down.logger.warn).toHaveBeenCalledWith(
      { reason: 'missing' },
      'Research file unavailable'
    );
  });

  it('logs nothing while the state holds', () => {
    const s = setup({ ok: false, reason: 'missing' });
    s.monitor.start();
    s.logger.warn.mockClear();
    s.monitor.tickOnce();
    s.monitor.tickOnce();
    expect(s.logger.warn).not.toHaveBeenCalled();
    expect(s.logger.info).not.toHaveBeenCalled();
  });

  it('logs each change once, with only the reason', () => {
    const s = setup();
    s.monitor.start();
    s.logger.info.mockClear();
    s.set({ ok: false, reason: 'unavailable' });
    s.monitor.tickOnce();
    s.monitor.tickOnce();
    expect(s.logger.warn).toHaveBeenCalledTimes(1);
    expect(s.logger.warn).toHaveBeenCalledWith(
      { reason: 'unavailable' },
      'Research file unavailable'
    );
    s.set({ ok: true, reason: null });
    s.monitor.tickOnce();
    expect(s.logger.info).toHaveBeenCalledTimes(1);
    expect(s.logger.info).toHaveBeenCalledWith('Research file available again');
    for (const call of [...s.logger.warn.mock.calls, ...s.logger.info.mock.calls]) {
      if (call.length > 1) expect(Object.keys(call[0])).toEqual(['reason']);
      else expect(typeof call[0]).toBe('string');
    }
  });

  it('a change of reason while down is logged once more', () => {
    const s = setup({ ok: false, reason: 'missing' });
    s.monitor.start();
    s.set({ ok: false, reason: 'corrupt' });
    s.monitor.tickOnce();
    s.monitor.tickOnce();
    expect(s.logger.warn).toHaveBeenCalledTimes(2);
    expect(s.logger.warn).toHaveBeenLastCalledWith(
      { reason: 'corrupt' },
      'Research file unavailable'
    );
  });

  it("its timer is unref'd", () => {
    const s = setup();
    s.monitor.start();
    expect(s.schedule).toHaveBeenCalledWith(expect.any(Function), 1234);
    expect(s.timer.unref).toHaveBeenCalledTimes(1);
  });

  it('a throwing check is an outage, and tickOnce never throws', () => {
    const s = setup();
    s.monitor.start();
    s.set(new Error('boom: secret detail'));
    expect(() => s.monitor.tickOnce()).not.toThrow();
    expect(s.logger.warn).toHaveBeenCalledWith(
      { reason: 'unavailable' },
      'Research file unavailable'
    );
  });

  it('tickOnce survives a throwing reopen and a throwing logger', () => {
    const s = setup();
    s.reopen.mockImplementation(() => {
      throw new Error('x');
    });
    s.logger.warn.mockImplementation(() => {
      throw new Error('y');
    });
    s.set({ ok: false, reason: 'missing' });
    expect(() => s.monitor.tickOnce()).not.toThrow();
  });

  it('reopen is called on every tick', () => {
    const s = setup();
    s.monitor.tickOnce();
    s.monitor.tickOnce();
    s.monitor.tickOnce();
    expect(s.reopen).toHaveBeenCalledTimes(3);
  });
});

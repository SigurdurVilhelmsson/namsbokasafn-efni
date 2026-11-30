import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);

// Never let anything here open a real handle under pipeline-output/ (as researchDb.test.js).
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'research-outage-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');

const { createOutageMonitor, createCaptureCheck } = require('../services/researchOutageMonitor');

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

  it('tickOnce survives a throwing reopen and a throwing logger, and still reopens, logs once and moves on', () => {
    const s = setup();
    s.monitor.start(); // as production: start() logs the first observation, and never calls reopen
    s.reopen.mockImplementation(() => {
      throw new Error('x');
    });
    s.logger.warn.mockImplementation(() => {
      throw new Error('y');
    });
    s.set({ ok: false, reason: 'missing' });
    expect(() => s.monitor.tickOnce()).not.toThrow();
    // Each threw, once: the tick still called reopen and still tried to log the change.
    expect(s.reopen).toHaveBeenCalledTimes(1);
    expect(s.logger.warn).toHaveBeenCalledTimes(1);
    // The state was recorded although the log line threw: the same state on the next tick logs nothing more.
    expect(() => s.monitor.tickOnce()).not.toThrow();
    expect(s.reopen).toHaveBeenCalledTimes(2);
    expect(s.logger.warn).toHaveBeenCalledTimes(1);
    expect(s.logger.info.mock.calls).toEqual([['Research file available']]); // start()'s, and no "available again"
  });

  // Started first, as production always does: a monitor never started logs its first observation as a change
  // ("available again"), a line production never writes for a file that was up all along. start() never calls reopen.
  it('reopen is called on every tick', () => {
    const s = setup();
    s.monitor.start();
    s.monitor.tickOnce();
    s.monitor.tickOnce();
    s.monitor.tickOnce();
    expect(s.reopen).toHaveBeenCalledTimes(3);
    expect(s.logger.info.mock.calls).toEqual([['Research file available']]); // no "available again"
  });
});

describe('the capture-availability check (spec §7.5): whether capture can happen, not /api/health', () => {
  // The real handle state (researchDb.status), on a temp file; the health verdict is stubbed.
  const { runAllMigrations } = require('../services/migrationRunner');
  const researchDb = require('../services/researchDb');
  const { researchPath } = require('../lib/researchDbPath').resolveResearchDbPath();

  beforeAll(() => runAllMigrations());
  afterEach(() => {
    researchDb._reset();
    for (const s of ['', '-wal', '-shm']) fs.rmSync(`${researchPath}${s}`, { force: true });
  });
  afterAll(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  /** A monitor wired as server/index.js wires it, with the health verdict stubbed. */
  function wired(healthAnswer) {
    const health = vi.fn(() => healthAnswer);
    const check = createCaptureCheck({ status: researchDb.status, health });
    const logger = { warn: vi.fn(), info: vi.fn() };
    const reopen = () => {
      try {
        researchDb.getHandle();
      } catch {
        /* as index.js: the failure is the monitor's to observe */
      }
    };
    const monitor = createOutageMonitor({
      check,
      reopen,
      logger,
      intervalMs: 1234,
      schedule: () => ({ unref() {} }),
    });
    return { monitor, logger, health };
  }

  it('a backup-stale health with an open handle logs no outage: sessions open and ticks are stored', () => {
    expect(researchDb.openAtBoot()).toEqual({ ok: true });
    const w = wired({ ok: false, reason: 'backup-stale' });
    w.monitor.start();
    w.monitor.tickOnce();
    w.monitor.tickOnce();
    expect(w.logger.warn).not.toHaveBeenCalled();
    expect(w.logger.info.mock.calls).toEqual([['Research file available']]);
  });

  it('a closed sticky handle (corrupt) with an ok health logs an outage, with its reason', () => {
    expect(researchDb.openAtBoot()).toEqual({ ok: true });
    const w = wired({ ok: true, reason: null });
    w.monitor.start();
    expect(w.logger.info.mock.calls).toEqual([['Research file available']]);
    researchDb.noteFailure({ code: 'SQLITE_CORRUPT' }); // closes the handle; getHandle never reopens it
    w.monitor.tickOnce();
    w.monitor.tickOnce();
    expect(w.logger.warn.mock.calls).toEqual([
      [{ reason: 'corrupt' }, 'Research file unavailable'],
    ]);
  });

  it('control: with an open handle, any other health failure is still an outage with its reason', () => {
    expect(researchDb.openAtBoot()).toEqual({ ok: true });
    const w = wired({ ok: false, reason: 'consent-unavailable' });
    w.monitor.start();
    expect(w.logger.warn.mock.calls).toEqual([
      [{ reason: 'consent-unavailable' }, 'Research file unavailable'],
    ]);
  });

  it('index.js gives the monitor this check, not the health verdict', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
    const start = src.indexOf('createOutageMonitor({');
    const block = src.slice(start, src.indexOf('}).start();', start));
    expect(block).toMatch(
      /check:\s*createCaptureCheck\(\{\s*status:\s*researchDb\.status,\s*health:\s*researchHealthNow\s*\}\)/
    );
  });

  it('an unavailable handle with no reason of its own reads unavailable, and the health is not asked', () => {
    const health = vi.fn(() => ({ ok: true, reason: null }));
    const check = createCaptureCheck({
      status: () => ({ state: 'unopened', reason: null, lastAttemptAtMs: null, sticky: false }),
      health,
    });
    expect(check()).toEqual({ ok: false, reason: 'unavailable' });
    expect(health).not.toHaveBeenCalled();
  });
});

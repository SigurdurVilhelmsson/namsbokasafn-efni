// server/__tests__/b1ActiveTime.test.js
//
// Active time, lookup time, loss, clock anomalies and overlap, computed from hand-built tick rows
// (design §8.3, §7.4). Every record is built here; nothing reads research data.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const {
  tickActivePart,
  computeActiveTime,
  activeStretches,
  compareSessions,
} = require('../lib/b1ActiveTime');

const params = {
  idleThresholdMs: 30000,
  lookupLimitMs: 60000,
  tickMs: 5000,
  idleCapMs: 1800000,
  lossLimitShare: 0.1,
};
const T0 = 1_000_000;

// A tick row whose wall clock is the end of its own span, one tick after the previous seq.
const rec = (seq, o = {}) => ({
  sessionId: 's1',
  seq,
  kind: 'tick',
  mode: 'edit',
  durMs: 5000,
  idleMs: 0,
  acts: 3,
  awayMs: null,
  sameSegment: null,
  modal: null,
  wallMs: T0 + seq * 5000,
  serverTimeMs: T0 + seq * 5000,
  ...o,
});
const modal = (seq, durMs, purpose, o = {}) =>
  rec(seq, {
    kind: 'modal',
    mode: purpose === 'propagation' ? 'propagation' : 'edit',
    durMs,
    idleMs: null,
    acts: null,
    modal: purpose,
    ...o,
  });
const sess = (sessionId, o = {}) => ({
  sessionId,
  editorKey: 'k1',
  page: 'editor',
  book: 'efnafraedi',
  issuedMs: T0,
  finalSeq: null,
  ...o,
});
const run = (sessions, records, p = params) => computeActiveTime(sessions, records, p).sessions;

// n consecutive active ticks of one session starting at wall offset `startTick` (in ticks).
const ticksOf = (sessionId, n, startTick) =>
  Array.from({ length: n }, (_, i) =>
    rec(i + 1, { sessionId, wallMs: T0 + (startTick + i + 1) * 5000 })
  );

describe('b1ActiveTime', () => {
  it('active_part_formula', () => {
    const f = (idleMs) => tickActivePart({ durMs: 5000, idleMs }, 30000);
    expect([f(0), f(28000), f(33000), f(40000)]).toEqual([5000, 5000, 2000, 0]);
  });

  it('a_tick_without_idle_time_has_no_active_part_and_is_counted', () => {
    // §C272, P15 item 22: the real client sends idleMs on every tick; a tick the ingest admits without one has an
    // unknown idle time, so none of it counts as active, and each session says how many it had.
    expect(tickActivePart({ durMs: 5000, idleMs: null }, 30000)).toBe(0);
    expect(tickActivePart({ durMs: 5000, idleMs: undefined }, 30000)).toBe(0);
    const [s] = run(
      [sess('s1')],
      [rec(1), rec(2, { idleMs: null }), rec(3, { idleMs: undefined }), rec(4)]
    );
    expect(s.totals).toMatchObject({ activeMs: 10000, recordedMs: 20000 });
    expect(s.flags.idleUnknownTicks).toBe(2);
    // Controls: a session with none reads 0, and a modal carries no idleMs by its kind, so it is no gap.
    expect(run([sess('s1')], ticksOf('s1', 3, 0))[0].flags.idleUnknownTicks).toBe(0);
    const [m] = run([sess('s1')], [modal(1, 12000, 'propagation')]);
    expect(m.flags.idleUnknownTicks).toBe(0);
    expect(m.byMode.propagation.modalActiveMs).toBe(12000);
  });

  it('a_tick_without_idle_time_ends_an_active_stretch', () => {
    const rows = [rec(1), rec(2), rec(3, { idleMs: null }), rec(4), rec(5)];
    expect(activeStretches(rows, params).map((t) => t.activeMs)).toEqual([10000, 10000]);
  });

  it('modal_counts_up_to_the_threshold_in_its_mode', () => {
    const [a] = run([sess('s1')], [modal(1, 12000, 'propagation')]);
    expect(a.byMode.propagation.modalActiveMs).toBe(12000);
    const [b] = run([sess('s1')], [modal(1, 90000, 'propagation')]);
    expect(b.byMode.propagation.modalActiveMs).toBe(30000);
    expect(b.totals.recordedMs).toBe(90000);
  });

  it('lookup_is_its_own_component', () => {
    const one = (o) => run([sess('s1')], [rec(1, { idleMs: 90000, ...o })])[0];
    const hit = one({ awayMs: 20000, sameSegment: 1 });
    expect([hit.totals.lookupMs, hit.totals.activeMs]).toEqual([20000, 0]);
    expect(one({ awayMs: 70000, sameSegment: 1 }).totals.lookupMs).toBe(0);
    expect(one({ awayMs: 20000, sameSegment: 0 }).totals.lookupMs).toBe(0);
    expect(one({ awayMs: 70000, sameSegment: 1 }).totals.activeMs).toBe(0);
  });

  it('loss_against_final_seq_or_highest_seq', () => {
    const seqs = [1, 2, 3, 4, 5, 6, 7, 8, 10].map((s) => rec(s));
    const [a] = run([sess('s1', { finalSeq: 12 })], seqs);
    expect(a.loss).toEqual({ claimed: 12, received: 9, share: 0.25, endKnown: true });
    expect(a.flags.overLossLimit).toBe(true);
    const [b] = run([sess('s1')], seqs);
    expect([b.loss.claimed, b.loss.endKnown, b.flags.endUnknown]).toEqual([10, false, true]);
    const [c] = run([sess('s1', { finalSeq: 5 })], [...seqs, rec(9)]);
    expect(c.loss.claimed).toBe(10);
    const [d] = run(
      [sess('s1', { finalSeq: 5 })],
      [1, 2, 3, 4, 5, 9].map((s) => rec(s))
    );
    expect(d.loss.claimed).toBe(9);
  });

  it('clock_anomaly_one_tick_rule', () => {
    const anomalies = (records) => run([sess('s1')], records)[0].flags.clockAnomalies;
    expect(anomalies([rec(1), rec(2, { wallMs: T0 + 5000 + 5000 + 6000 })])).toBe(1);
    expect(anomalies([rec(1), rec(2, { wallMs: T0 + 5000 + 5000 + 4000 })])).toBe(0);
    expect(
      anomalies([rec(1, { idleMs: 1800000 - 5000 }), rec(2, { wallMs: T0 + 5000 + 600000 })])
    ).toBe(0);
    expect(anomalies([rec(1), rec(2, { awayMs: 20000, wallMs: T0 + 5000 + 5000 + 20000 })])).toBe(
      0
    );
  });

  const overlapFixture = () => {
    const sessions = [
      sess('a', { issuedMs: T0 }),
      sess('b', { issuedMs: T0 + 1 }),
      sess('c', { editorKey: 'k2', issuedMs: T0 + 2 }),
    ];
    // a covers ticks 0-9, b covers ticks 7-16 (3 shared), c covers ticks 0-9 under another key.
    const records = [...ticksOf('a', 10, 0), ...ticksOf('b', 10, 7), ...ticksOf('c', 10, 0)];
    return { sessions, records };
  };

  it('overlap_counts_the_intersecting_span_once', () => {
    const { sessions, records } = overlapFixture();
    const [a, b, c] = run(sessions, records);
    expect([a.flags.overlapMs, b.flags.overlapMs, c.flags.overlapMs]).toEqual([0, 15000, 0]);
    expect(a.totals.activeMs + b.totals.activeMs).toBe(85000);
    expect(c.totals.activeMs).toBe(50000);
  });

  it('active_stretches_split_at_idle_and_away', () => {
    const rows = [];
    let seq = 0;
    let wall = T0;
    const push = (o) => {
      seq += 1;
      wall += o.durMs ?? 5000;
      wall += o.awayMs ?? 0;
      rows.push(rec(seq, { wallMs: wall, ...o }));
    };
    for (let i = 0; i < 6; i++) push({});
    for (let i = 0; i < 8; i++) push({ idleMs: 40000 + i * 5000 });
    for (let i = 0; i < 3; i++) push({});
    for (let i = 0; i < 4; i++) push(i === 0 ? { awayMs: 20000, sameSegment: 1 } : {});
    const s = activeStretches(rows.slice().reverse(), params);
    expect(s).toEqual([
      { startWallMs: T0, endWallMs: T0 + 6 * 5000, activeMs: 30000 },
      { startWallMs: T0 + 14 * 5000, endWallMs: T0 + 17 * 5000, activeMs: 15000 },
      { startWallMs: T0 + 17 * 5000 + 20000, endWallMs: T0 + 21 * 5000 + 20000, activeMs: 20000 },
    ]);
  });

  it('input_order_does_not_change_the_result', () => {
    const { sessions, records } = overlapFixture();
    let x = 12345;
    const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
    const shuffle = (arr) => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const base = computeActiveTime(sessions, records, params);
    const shuffled = computeActiveTime(shuffle(sessions), shuffle(records), params);
    expect(shuffled).toEqual(base);
    expect(base.sessions[1].flags.overlapMs).toBe(15000);
  });

  it('a_repeated_seq_after_the_first_is_ignored', () => {
    const [a] = run([sess('s1')], [rec(1), rec(1, { durMs: 5000, idleMs: 99999 }), rec(2)]);
    expect([a.totals.activeMs, a.loss.received]).toEqual([10000, 2]);
  });

  it('per_mode_figures_sum_to_the_total_under_overlap', () => {
    const sessions = [sess('a'), sess('b', { issuedMs: T0 + 1 })];
    const at = (n) => T0 + n * 5000;
    const records = [
      ...[1, 2, 3, 4].map((i) => rec(i, { sessionId: 'a', mode: 'editing', wallMs: at(i) })),
      rec(1, { sessionId: 'b', mode: 'review', wallMs: at(2) }),
      rec(2, { sessionId: 'b', mode: 'review', wallMs: at(3) }),
      modal(3, 5000, 'x', { sessionId: 'b', mode: 'review', wallMs: at(4) }),
      rec(4, { sessionId: 'b', mode: 'review', wallMs: at(5) }),
    ];
    const [a, b] = run(sessions, records);
    const sumModes = (r) =>
      Object.values(r.byMode).reduce((t, m) => t + m.activeMs + m.modalActiveMs, 0);
    expect([sumModes(a), sumModes(b)]).toEqual([a.totals.activeMs, b.totals.activeMs]);
    expect(b.flags.overlapMs).toBe(15000);
    expect([b.byMode.review.activeMs, b.byMode.review.modalActiveMs]).toEqual([5000, 0]);
    expect(a.byMode.editing.activeMs).toBe(20000);
  });

  it('repeated_seq_is_order_independent', () => {
    const early = rec(2, { durMs: 4000, serverTimeMs: T0 + 100 });
    const late = rec(2, { durMs: 5000, serverTimeMs: T0 + 900 });
    const records = [rec(1), early, late, rec(3)];
    let x = 777;
    const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
    const shuffle = (arr) => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const base = run([sess('s1')], records);
    for (let n = 0; n < 10; n++) expect(run([sess('s1')], shuffle(records))).toEqual(base);
    expect(base[0].totals.recordedMs).toBe(5000 + 4000 + 5000);
  });

  it('parameters_are_required', () => {
    expect(() => computeActiveTime([], [], { ...params, idleThresholdMs: null })).toThrow();
    expect(() => computeActiveTime([], [], { ...params, lookupLimitMs: -1 })).toThrow();
    expect(() => computeActiveTime([], [], { ...params, tickMs: 0 })).toThrow();
    expect(() => computeActiveTime([], [], { ...params, lossLimitShare: 2 })).toThrow();
    expect(() => computeActiveTime([], [], { ...params, lossLimitShare: null })).not.toThrow();
  });

  it('records_are_validated', () => {
    // A bad duration would otherwise give a NaN total or negative time; rows come from a validated ingest, so this is
    // defence. A null idleMs or awayMs (or an absent one) stays accepted.
    const one = (o) => () => run([sess('s1')], [rec(1, o)]);
    for (const durMs of [undefined, null, NaN, Infinity, -1, '5000']) {
      expect(one({ durMs }), `durMs ${String(durMs)}`).toThrow(/durMs/);
    }
    for (const idleMs of [NaN, Infinity, -1, '0']) {
      expect(one({ idleMs }), `idleMs ${String(idleMs)}`).toThrow(/idleMs/);
    }
    for (const awayMs of [NaN, -Infinity, -1, '20000']) {
      expect(one({ awayMs }), `awayMs ${String(awayMs)}`).toThrow(/awayMs/);
    }
    // Controls: the shapes the ingest admits still compute.
    expect(one({ durMs: 0 })).not.toThrow();
    expect(one({ idleMs: null })).not.toThrow();
    expect(one({ idleMs: undefined })).not.toThrow();
    expect(one({ awayMs: null, sameSegment: null })).not.toThrow();
    expect(one({ awayMs: 0, sameSegment: 1 })).not.toThrow();
    expect(() => run([sess('s1')], [modal(1, 4000, 'propagation')])).not.toThrow();
  });

  // §C272: the branches its review found untested; each test kills a mutant of its branch.
  it('clock_anomaly_skips_a_pair_with_a_sequence_gap', () => {
    const anomalies = (records) => run([sess('s1')], records)[0].flags.clockAnomalies;
    // A 12 s step against a 5 s tick: flagged between consecutive seqs, not across a lost record's gap.
    expect(anomalies([rec(1), rec(3, { wallMs: T0 + 5000 + 12000 })])).toBe(0);
    expect(anomalies([rec(1), rec(2, { wallMs: T0 + 5000 + 12000 })])).toBe(1);
  });

  it('clock_anomaly_checks_a_pair_after_a_modal', () => {
    // A modal carries no idleMs, so the idle-cap skip never applies after one: its pair is checked.
    const [s] = run(
      [sess('s1')],
      [modal(1, 4000, 'propagation'), rec(2, { wallMs: T0 + 5000 + 20000 })]
    );
    expect(s.flags.clockAnomalies).toBe(1);
  });

  it('clock_anomaly_a_step_of_exactly_one_tick_is_not_flagged', () => {
    const anomalies = (records) => run([sess('s1')], records)[0].flags.clockAnomalies;
    expect(anomalies([rec(1), rec(2, { wallMs: T0 + 5000 + 5000 + 5000 })])).toBe(0);
    expect(anomalies([rec(1), rec(2, { wallMs: T0 + 5000 + 5000 + 5001 })])).toBe(1);
  });

  it('an_issue_time_tie_is_broken_by_session_id', () => {
    // Same editor, same issue time, the same wall span: the overlap is netted from the later session id, whatever
    // the input order.
    const both = [sess('b', { issuedMs: T0 }), sess('a', { issuedMs: T0 })];
    const recs = [rec(1, { sessionId: 'b' }), rec(1, { sessionId: 'a' })];
    for (const order of [both, both.slice().reverse()]) {
      const byId = Object.fromEntries(run(order, recs).map((x) => [x.sessionId, x]));
      expect([byId.a.totals.activeMs, byId.a.flags.overlapMs]).toEqual([5000, 0]);
      expect([byId.b.totals.activeMs, byId.b.flags.overlapMs]).toEqual([0, 5000]);
    }
  });

  it('a_partly_active_record_continues_its_stretch', () => {
    // idleMs 33000 against a 30 s threshold leaves 2000 ms of the 5000 ms tick active: the stretch goes on through it.
    const rows = [rec(1), rec(2, { idleMs: 33000 }), rec(3, { idleMs: 40000 }), rec(4)];
    const out = activeStretches(rows, params);
    expect(out.map((t) => [t.startWallMs, t.activeMs])).toEqual([
      [T0, 7000],
      [T0 + 15000, 5000],
    ]);
  });

  it('compareSessions_orders_by_issue_time_then_id_and_is_a_comparator', () => {
    const a = sess('a', { issuedMs: T0 });
    const b = sess('b', { issuedMs: T0 });
    const c = sess('c', { issuedMs: T0 - 1 });
    expect(compareSessions(a, a)).toBe(0); // §C272: it used to answer 1 for a session against itself
    expect(Math.sign(compareSessions(a, b))).toBe(-1);
    expect(Math.sign(compareSessions(b, a))).toBe(1);
    expect(Math.sign(compareSessions(c, a))).toBe(-1);
  });

  it('overlap_with_earlier_sessions_counts_each_wall_instant_once', () => {
    // §C272, P15 item 7: two records of the later session overlap each other on the wall clock (a backward jump)
    // and both overlap the earlier session, which covers T0 .. T0+20000. The intersecting span is
    // T0+5000 .. T0+12000, 7000 ms, counted once; it used to be netted from both records (10000).
    const earlier = [1, 2, 3, 4].map((seq) => rec(seq, { sessionId: 's0' }));
    const later = [
      rec(1, { sessionId: 's1', mode: 'edit', wallMs: T0 + 10000 }),
      rec(2, { sessionId: 's1', mode: 'review', wallMs: T0 + 12000 }),
    ];
    const sessions = [sess('s0', { issuedMs: T0 }), sess('s1', { issuedMs: T0 + 1 })];
    for (const records of [[...earlier, ...later], [...later, ...earlier].reverse()]) {
      const s1 = run(sessions, records).find((x) => x.sessionId === 's1');
      expect(s1.flags.overlapMs).toBe(7000);
      expect(s1.totals.activeMs).toBe(3000);
      // The instant both records claim is netted from the earlier seq's mode.
      expect([s1.byMode.edit.activeMs, s1.byMode.review.activeMs]).toEqual([0, 3000]);
      const modeSum = Object.values(s1.byMode).reduce(
        (t, m) => t + m.activeMs + m.modalActiveMs,
        0
      );
      expect(modeSum).toBe(s1.totals.activeMs);
    }
  });

  it('overlap_inside_one_session_is_not_netted', () => {
    // P15 items 7 and 8: within one session a wall-clock overlap is a clock matter (a jump, or a millisecond of
    // rounding between the two clocks the client reads); the durations come from the page's own clock, so nothing
    // is netted.
    const [s] = run([sess('s1')], [rec(1, { wallMs: T0 + 10000 }), rec(2, { wallMs: T0 + 12000 })]);
    expect([s.totals.activeMs, s.flags.overlapMs]).toEqual([10000, 0]);
  });

  it('lossLimitShare_must_be_given_as_null_or_a_share', () => {
    // §C272: an analysis parameter left out fails loudly, as the others do; null is the explicit "not ruled".
    const withoutIt = { ...params };
    delete withoutIt.lossLimitShare;
    expect(() => computeActiveTime([], [], withoutIt)).toThrow(/lossLimitShare/);
    expect(() => computeActiveTime([], [], { ...params, lossLimitShare: undefined })).toThrow(
      /lossLimitShare/
    );
    expect(() => activeStretches([], withoutIt)).toThrow(/lossLimitShare/);
    expect(() => computeActiveTime([], [], { ...params, lossLimitShare: null })).not.toThrow();
  });

  it('a_repeated_seq_keeps_the_copy_that_has_the_number', () => {
    // §C272: a missing serverTimeMs used to compare as 0 and so win the tie. A missing number now sorts after any
    // number, so the copy that has it is kept, whatever the input order.
    const known = rec(1, { serverTimeMs: T0 + 5000, durMs: 5000 });
    for (const absent of [null, undefined]) {
      const missing = rec(1, { serverTimeMs: absent, durMs: 3000 });
      for (const order of [
        [known, missing],
        [missing, known],
      ]) {
        expect(run([sess('s1')], order)[0].totals.recordedMs).toBe(5000);
      }
    }
  });

  it('a_stretch_ends_where_its_last_records_active_part_ends', () => {
    // §C272: a partly active last record ends its stretch where its active part ends (its active part is at its
    // start), not at the record's wall end. idleMs 33000 against a 30 s threshold leaves 2000 ms of 5000.
    const rows = [rec(1), rec(2, { idleMs: 33000 }), rec(3, { idleMs: 40000 })];
    expect(activeStretches(rows, params)).toEqual([
      { startWallMs: T0, endWallMs: T0 + 5000 + 2000, activeMs: 7000 },
    ]);
    // A modal past the threshold counts up to it, so its stretch ends there too.
    const start = T0 + 5000 - 90000;
    expect(activeStretches([modal(1, 90000, 'propagation')], params)).toEqual([
      { startWallMs: start, endWallMs: start + 30000, activeMs: 30000 },
    ]);
  });

  it('per_editor_nothing_is_printed', () => {
    const src = fs.readFileSync(path.join(__dirname, '../lib/b1ActiveTime.js'), 'utf8');
    expect(src).not.toMatch(/console\./);
    expect(src).not.toMatch(/process\.stdout/);
  });
});

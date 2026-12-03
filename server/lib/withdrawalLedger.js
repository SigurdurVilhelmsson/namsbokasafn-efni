/**
 * The withdrawal ledger: a name-free copy of each research withdrawal in the research file, and the reconcile that
 * keeps it and sessions.db's consent record agreeing (§C252; design: docs/superpowers/specs/
 * 2026-12-03-c252-withdrawal-ledger-design.md §5.1–§5.5, §5.8).
 *
 * WHY: a withdrawal is recorded in sessions.db (research_consent.withdrawn_at_ms). Restoring sessions.db from a copy
 * taken before the withdrawal would bring the interval back to life. The ledger holds the same fact in the other file,
 * so each file heals the other: the ledger re-applies withdrawals to a restored sessions.db, and sessions.db refills
 * the ledger of a restored research file. Only restoring both from older copies, or restoring sessions.db before the
 * ledger row was written, loses a withdrawal (the design's §8).
 *
 * THE RECONCILE, in this order (researchDb.attemptOpen and research-withdrawal.js --write both run it):
 *   1. gap fill: every withdrawn starting row with no ledger row for its (id, given_at_ms) gets one;
 *   2. reapply: every ledger row whose starting row exists with the SAME id AND given_at_ms and is still live gets
 *      its withdrawn_at_ms back. Both, because a restore rolls back sqlite_sequence and so issues ids again: an id
 *      alone could name a later editor's interval;
 *   3. id floor: research_consent's AUTOINCREMENT sequence rises to the highest interval id the research file knows
 *      (editor_keys, withdrawal_ledger), so a restored sessions.db never issues an id the research file has seen and
 *      a new interval never inherits an old interval's key (editor_keys is keyed on the bare id).
 * It writes only when something changes: the reopen path runs inside requests, which may hold sessions.db locks on
 * other connections, so the common case must take no write lock at all.
 *
 * Interval ids and times read from the research file go through Number(): its handles read integers as BigInt.
 * This module writes no log line (§C269: a line would say a withdrawal exists, and inside a request it would date it).
 */

const { CONSENT_RECORDS, effectiveMs } = require('./retentionDates');

const STARTING_WITHDRAWN = `
  SELECT id, given_at_ms, withdrawn_at_ms FROM research_consent
   WHERE decision = 'consented' AND interval_id = id AND withdrawn_at_ms IS NOT NULL
   ORDER BY id`;

/** @returns {{ intervalId: number, startedAtMs: number, withdrawnAtMs: number }[]} by id, then start */
function ledgerRows(research) {
  return research
    .prepare(
      `SELECT interval_id, interval_started_at_ms, withdrawn_at_ms FROM withdrawal_ledger
        ORDER BY interval_id, interval_started_at_ms`
    )
    .all()
    .map((r) => ({
      intervalId: Number(r.interval_id),
      startedAtMs: Number(r.interval_started_at_ms),
      withdrawnAtMs: Number(r.withdrawn_at_ms),
    }));
}

/**
 * Whether the ledger holds this interval: the write guard's lookup (design §5.7).
 * @param {import('better-sqlite3').Database} research
 * @param {number} intervalId
 * @param {number} startedAtMs the interval's starting row's given_at_ms
 * @returns {boolean}
 */
function ledgerHolds(research, intervalId, startedAtMs) {
  return (
    research
      .prepare(
        'SELECT 1 FROM withdrawal_ledger WHERE interval_id = ? AND interval_started_at_ms = ?'
      )
      .get(intervalId, startedAtMs) !== undefined
  );
}

/**
 * Gap fill, then reapply, then id floor (see the header).
 * @param {{ sessions: import('better-sqlite3').Database, research: import('better-sqlite3').Database,
 *   write: boolean }} opts with write false it computes the same report and changes nothing
 * @returns {{ filled: number[], reapplied: number[], floor: number | null }} interval ids ascending; floor is the
 *   sequence value it set (or would set), null when the sequence is already at or above it
 */
function reconcileLedger({ sessions, research, write }) {
  const inLedger = research.prepare(
    'SELECT 1 FROM withdrawal_ledger WHERE interval_id = ? AND interval_started_at_ms = ?'
  );
  const toFill = sessions
    .prepare(STARTING_WITHDRAWN)
    .all()
    .filter((r) => inLedger.get(r.id, r.given_at_ms) === undefined);

  const liveStart = sessions.prepare(
    `SELECT 1 FROM research_consent
      WHERE id = ? AND decision = 'consented' AND interval_id = id AND given_at_ms = ?
        AND withdrawn_at_ms IS NULL`
  );
  const toReapply = ledgerRows(research).filter(
    (l) => liveStart.get(l.intervalId, l.startedAtMs) !== undefined
  );

  const known = research
    .prepare(
      `SELECT MAX(m) AS m FROM (SELECT MAX(interval_id) AS m FROM editor_keys
         UNION ALL SELECT MAX(interval_id) FROM withdrawal_ledger)`
    )
    .get().m;
  const maxKnown = known === null ? 0 : Number(known);
  const seqRow = sessions
    .prepare("SELECT seq FROM sqlite_sequence WHERE name = 'research_consent'")
    .get();
  const floor = maxKnown > (seqRow ? Number(seqRow.seq) : 0) ? maxKnown : null;

  if (write) {
    if (toFill.length > 0) {
      const insert = research.prepare(
        `INSERT OR IGNORE INTO withdrawal_ledger (interval_id, interval_started_at_ms, withdrawn_at_ms)
         VALUES (?, ?, ?)`
      );
      research
        .transaction(() => {
          for (const r of toFill) insert.run(r.id, r.given_at_ms, r.withdrawn_at_ms);
        })
        .immediate();
    }
    if (toReapply.length > 0 || floor !== null) {
      const reapply = sessions.prepare(
        `UPDATE research_consent SET withdrawn_at_ms = ?
          WHERE id = ? AND given_at_ms = ? AND withdrawn_at_ms IS NULL`
      );
      sessions
        .transaction(() => {
          for (const l of toReapply) reapply.run(l.withdrawnAtMs, l.intervalId, l.startedAtMs);
          if (floor === null) return;
          if (seqRow) {
            sessions
              .prepare(
                "UPDATE sqlite_sequence SET seq = ? WHERE name = 'research_consent' AND seq < ?"
              )
              .run(floor, floor);
          } else {
            sessions
              .prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('research_consent', ?)")
              .run(floor);
          }
        })
        .immediate();
    }
  }
  return {
    filled: toFill.map((r) => r.id),
    reapplied: toReapply.map((l) => l.intervalId),
    floor,
  };
}

/**
 * Ledger intervals whose id no research_consent row carries at all: the restored copy predates the consent itself.
 * research-withdrawal.js counts one due while its key row is still in the research file (design §5.5). An id that
 * some row carries is left out, whatever that row's start time: the key row could then be either interval's.
 * @returns {number[]} ascending, distinct
 */
function ledgerOnlyIntervals({ sessions, research }) {
  const anyRow = sessions.prepare('SELECT 1 FROM research_consent WHERE id = ?');
  const ids = [...new Set(ledgerRows(research).map((l) => l.intervalId))];
  return ids.filter((id) => anyRow.get(id) === undefined);
}

/**
 * Whether the ledger is retired: from CONSENT_RECORDS on (server/lib/retentionDates.js), when editorial retention
 * deletes the consent record it mirrors (design §5.8). Then nothing reconciles (the server's open and the withdrawal
 * run both ask this one rule), and research-withdrawal.js empties the ledger.
 * @param {number} nowMs
 * @returns {boolean}
 */
function ledgerRetired(nowMs) {
  return nowMs >= effectiveMs(CONSENT_RECORDS);
}

/**
 * Deletes every ledger row, once the consent record itself is gone (design §5.8; research-withdrawal.js calls it
 * from CONSENT_RECORDS on). An empty ledger is not written at all: a DELETE of nothing still appends WAL frames, and
 * the every-cycle run must change nothing when there is nothing to do.
 * @returns {boolean} whether any row was deleted
 */
function emptyLedger(research) {
  if (research.prepare('SELECT 1 FROM withdrawal_ledger LIMIT 1').get() === undefined) return false;
  return research.prepare('DELETE FROM withdrawal_ledger').run().changes > 0;
}

module.exports = { ledgerHolds, reconcileLedger, ledgerOnlyIntervals, emptyLedger, ledgerRetired };

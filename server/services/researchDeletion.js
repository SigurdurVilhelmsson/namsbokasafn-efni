/**
 * The immediate deletion at withdrawal (G1.1 + G1.2 spec §5.15 "When they run", §5.16; PR4
 * decision 14).
 *
 * The withdraw route, and a declined consent during a live interval (§5.14: declining while
 * consented is a withdrawal), call deleteIntervalRowsNow after their own commit. It deletes the
 * interval's events and their items by its key, its ticks, session ends and sessions (B1 spec
 * §7.10), all in one transaction, and its loss rows. The key row stays:
 * research-withdrawal.js completes the deletion (compaction, byte scan, the key row last) and
 * records it, and until it does the interval stays due.
 *
 * THE LEDGER ROW (§C252, docs/superpowers/specs/2026-12-03-c252-withdrawal-ledger-design.md §5.2): the same
 * research transaction first inserts the withdrawal's name-free ledger row (interval id, its start, its withdrawal
 * time, read from the starting row through researchConsent.withdrawalOf), before the key lookup, so it is written
 * even when the interval has no key. It is what lets a sessions.db restore from an older copy be undone (server/lib/
 * withdrawalLedger.js). When the research file is down or busy, nothing is written here, and research-withdrawal.js
 * and the server's next open of the file fill the gap from sessions.db. Reading the times here, not taking them from
 * the caller, keeps the three callers (the two routes, research-paper-consent.js) unable to drop them.
 *
 * Write-only to routes (§5.16): it reads the key only to delete by it, and returns statuses, never
 * a key or a count. Routes reach research data only through this module, researchLog and
 * researchTicks.
 *
 * Never throws, and logs only an error code, with the research routes' one shared message (B1 spec
 * §7.14; plan call 6): a line saying what failed would say that someone withdrew then. A failure
 * here never changes a route's response. Never give the call a try of its own: a test bans a try
 * wrapped round it (activityLogCallsiteGuard.test.js). A route handler's own try may hold it, as
 * route handlers hold activityLog.log: the call never throws, so that catch never sees it (§C212).
 */
const log = require('../lib/logger');
const { logResearchFailure } = require('../lib/researchLogRules');
const researchDb = require('./researchDb');
const researchConsent = require('./researchConsent');

/**
 * @param {number} intervalId the withdrawn interval
 * @returns {{ research: 'deleted' | 'no-key' | 'failed', losses: 'deleted' | 'failed' }}
 */
function deleteIntervalRowsNow(intervalId) {
  const result = { research: 'failed', losses: 'failed' };
  if (!Number.isSafeInteger(intervalId) || intervalId < 1) return result;
  try {
    // Read before the research file is opened: a failed read leaves no ledger row, and research-withdrawal.js's gap
    // fill writes it later (§C252 design §5.3).
    let withdrawal = null;
    try {
      withdrawal = researchConsent.withdrawalOf(intervalId);
    } catch (err) {
      logResearchFailure(log, err);
    }
    const db = researchDb.getHandle();
    result.research = db
      .transaction(() => {
        // The ledger row first, so it is written even when the interval has no key (§C252 design §5.2).
        if (withdrawal) {
          db.prepare(
            `INSERT OR IGNORE INTO withdrawal_ledger
               (interval_id, interval_started_at_ms, withdrawn_at_ms) VALUES (?, ?, ?)`
          ).run(intervalId, withdrawal.startedAtMs, withdrawal.withdrawnAtMs);
        }
        const row = db
          .prepare('SELECT editor_key FROM editor_keys WHERE interval_id = ?')
          .get(intervalId);
        if (!row) return 'no-key';
        db.prepare(
          'DELETE FROM research_event_items WHERE event_id IN (SELECT id FROM research_events WHERE editor_key = ?)'
        ).run(row.editor_key);
        db.prepare('DELETE FROM research_events WHERE editor_key = ?').run(row.editor_key);
        // B1 spec §7.10: the key's ticks, session ends and sessions, children before parents, in this same
        // transaction, so the withdrawal never leaves one kind of row behind while deleting another.
        db.prepare('DELETE FROM research_ticks WHERE editor_key = ?').run(row.editor_key);
        db.prepare('DELETE FROM research_session_ends WHERE editor_key = ?').run(row.editor_key);
        db.prepare('DELETE FROM research_sessions WHERE editor_key = ?').run(row.editor_key);
        return 'deleted';
      })
      .immediate();
  } catch (err) {
    // research-withdrawal.js completes the deletion; the interval stays due until it does (spec §5.15).
    logResearchFailure(log, err);
    researchDb.noteFailure(err);
  }
  try {
    researchConsent
      .getSessionsDb()
      .prepare('DELETE FROM research_capture_losses WHERE interval_id = ?')
      .run(intervalId);
    result.losses = 'deleted';
  } catch (err) {
    logResearchFailure(log, err); // the loss rows: research-withdrawal.js deletes them too (spec §5.15)
  }
  return result;
}

module.exports = { deleteIntervalRowsNow };

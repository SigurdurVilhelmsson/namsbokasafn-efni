/**
 * What research traffic may leave in the server's log (B1 spec §7.14, B-9).
 *
 * A failure line under /api/research/ carries a time, and a message that names an act ("consent withdrawal not
 * recorded") would say that someone tried that act then. So every log line reachable from a research route shares
 * one message and the error code only: the research route handlers, researchDeletion's two lines (the withdrawal
 * paths reach them) and researchLog.ensureKey's line (POST /consent reaches it, whatever its other callers). The
 * line names no act: a read, a decision and a withdrawal fail alike. The one exception is researchDb's "research
 * file unavailable" line: every caller of the research handle shares it, it names no act, and it is left as it is.
 * The tick session and ingest log nothing at all (§7.5). Never the error object or its message, which can quote a
 * path or a value.
 */

/** The one message a research route's failure logs (§7.14). A test pins it: a path-keyed count cannot see it. */
const RESEARCH_FAILURE_MESSAGE = 'Research request failed';

/**
 * Log a research route's failure: `{ errorCode }` and the shared message, nothing else.
 * @param {{ error: Function }} log a pino-shaped logger (fields, message)
 * @param {unknown} err what was thrown
 */
function logResearchFailure(log, err) {
  const errorCode = (err && (err.code || err.name)) || null;
  log.error({ errorCode }, RESEARCH_FAILURE_MESSAGE);
}

module.exports = { RESEARCH_FAILURE_MESSAGE, logResearchFailure };

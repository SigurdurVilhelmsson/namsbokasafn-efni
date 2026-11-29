/**
 * The research file's health right now: the /api/health endpoint's research check, moved here unchanged. The outage
 * monitor reads it as one input to its own check, whether capture can happen (researchOutageMonitor's
 * createCaptureCheck; spec §7.5, §7.11), and does not log this verdict as it stands.
 *
 * Returns { ok, reason } and nothing else, and never throws: the endpoint is public, so an error message must
 * never leave it.
 * @returns {{ ok: boolean, reason: string | null }}
 */
function researchHealthNow() {
  try {
    const { readResearchDbHealth } = require('../lib/researchDbHealth');
    const { resolveResearchDbPath } = require('../lib/researchDbPath');
    const { consentLookupFailing } = require('./researchLog');
    return readResearchDbHealth({
      ...resolveResearchDbPath(),
      consentLookupFailing: consentLookupFailing(),
    });
  } catch {
    return { ok: false, reason: 'unavailable' }; // never an error message: the endpoint is public
  }
}

module.exports = { researchHealthNow };

/**
 * Research routes: consent (spec §5.14; the data side only, decision 25) and the B1 tick session and
 * ingest (B1 spec §7.2, §7.5).
 *
 * A member records or withdraws their own decision. The page is /research (B1 spec §7.15): it reads
 * the caller's own decision state and withdraws, and records no decision. There is no read route to
 * research data. A visitor has no account row and gets none (as notifications.js does). No
 * activity_log row and no log line carries a decision. This file reaches research data only
 * through researchLog's write functions, researchDeletion's immediate deletion (PR4) and
 * researchTicks (B1 PR 2); Task 31's route scan forbids naming the research handle module or the
 * key table in any file under server/routes/.
 *
 * A failure logs one shared message and an error code (lib/researchLogRules.js, B1 spec §7.14):
 * a message naming the act would put a time on it. The tick session and ingest log nothing at all
 * (§7.5).
 *
 * Endpoints:
 *   GET  /api/research/consent            The caller's decision state
 *   POST /api/research/consent            Record a decision { decision, textVersion }
 *   POST /api/research/consent/withdraw   End the caller's live interval
 *   POST /api/research/session            Open a tick session { page, book, prevSessions? }
 *   POST /api/research/ticks              Send tick records { sessionId, ticks, finalSeq? }
 */
const express = require('express');
const router = express.Router();

const log = require('../lib/logger');
const { requireAuth } = require('../middleware/requireAuth');
const userService = require('../services/userService');
const researchConsent = require('../services/researchConsent');
const researchLog = require('../services/researchLog');
const researchDeletion = require('../services/researchDeletion');
const researchTicks = require('../services/researchTicks');
const { currentConsentText } = require('../lib/researchConsentText');
const { B1_PARAMS } = require('../lib/b1Params');
const { logResearchFailure } = require('../lib/researchLogRules');
const { providerIdOf } = require('../lib/researchProviderId');

const CONSENT_MESSAGES = Object.freeze({
  visitor:
    'Gestir eru ekki skráðir notendur og geta ekki tekið afstöðu til rannsóknarinnar; ekkert er geymt fyrir gest.',
  noText:
    'Samþykkistexti rannsóknarinnar hefur ekki verið birtur enn, svo ekki er hægt að skrá ákvörðun.',
  badDecision: 'Ákvörðun verður að vera „consented“ eða „declined“.',
  textChanged:
    'Samþykkistextinn hefur breyst frá því að síðunni var hlaðið. Lesið nýja textann og takið afstöðu aftur.',
  failed: 'Ekki tókst að skrá ákvörðunina.',
  // The GET's read failure, where nothing was being recorded. Approved by [USER] 2026-11-07
  // (register, ③ of the (C1 built) entry).
  readFailed: 'Ekki tókst að sækja ákvörðunina.',
});

// The tick session and ingest read `sub` the same way, so a member is found, or refused, alike on every route (§C273).
function memberOr403(req, res) {
  const providerId = providerIdOf(req.user.id);
  const user = providerId === null ? null : userService.findByProviderId(providerId);
  if (!user) {
    res.status(403).json({ error: 'Visitor', message: CONSENT_MESSAGES.visitor, visitor: true });
    return null;
  }
  return user;
}

const view = (userId) => {
  const current = currentConsentText();
  return {
    ...researchConsent.decisionStateFor(userId),
    currentTextVersion: current ? current.version : null,
  };
};

// The client still gets its own Icelandic message; the log gets only the shared one (§7.14).
const fail = (res, err, message = CONSENT_MESSAGES.failed) => {
  logResearchFailure(log, err);
  return res.status(500).json({ error: message });
};

router.get('/consent', requireAuth, (req, res) => {
  const user = memberOr403(req, res);
  if (!user) return undefined;
  try {
    return res.json(view(user.id));
  } catch (err) {
    return fail(res, err, CONSENT_MESSAGES.readFailed);
  }
});

router.post('/consent', requireAuth, (req, res) => {
  const user = memberOr403(req, res);
  if (!user) return undefined;
  try {
    const current = currentConsentText();
    if (!current) {
      return res.status(409).json({ error: 'NO_APPROVED_TEXT', message: CONSENT_MESSAGES.noText });
    }
    const { decision, textVersion } = req.body || {};
    if (decision !== 'consented' && decision !== 'declined') {
      return res
        .status(400)
        .json({ error: 'INVALID_DECISION', message: CONSENT_MESSAGES.badDecision });
    }
    if (textVersion !== current.version) {
      return res.status(409).json({
        error: 'CONSENT_TEXT_CHANGED',
        message: CONSENT_MESSAGES.textChanged,
        currentTextVersion: current.version,
      });
    }
    const result = researchConsent.recordDecision({
      userId: user.id,
      decision,
      text: current,
      nowMs: Date.now(),
    });
    // The response never depends on the key's minting (spec §5.16).
    if (result.outcome === 'started') researchLog.ensureKey(result.intervalId);
    // Declining during a live interval is a withdrawal (spec §5.14), so it deletes at once, as the withdraw route does
    // (spec §5.15). It never throws, and nothing it returns reaches the response.
    if (result.outcome === 'withdrew') researchDeletion.deleteIntervalRowsNow(result.intervalId);
    return res.json(view(user.id));
  } catch (err) {
    return fail(res, err);
  }
});

router.post('/consent/withdraw', requireAuth, (req, res) => {
  const user = memberOr403(req, res);
  if (!user) return undefined;
  try {
    const withdrawal = researchConsent.withdraw({ userId: user.id, nowMs: Date.now() });
    if (withdrawal.withdrawn) researchDeletion.deleteIntervalRowsNow(withdrawal.intervalId); // after the commit (spec §5.15)
    return res.json(view(user.id));
  } catch (err) {
    return fail(res, err);
  }
});

// The tick session (B1 spec §7.2; plan call 3). Every refusal is the same answer, a visitor's included (no 403
// here), so a decliner's page and an outage look alike to the browser; a throw is that refusal too. Never logs.
router.post('/session', requireAuth, (req, res) => {
  try {
    const { page, book, prevSessions } = req.body || {};
    return res.json(
      researchTicks.openSession({
        providerId: req.user.id,
        page,
        book,
        prevSessions,
        nowMs: Date.now(),
      })
    );
  } catch {
    return res.json({ capture: false, retryMs: B1_PARAMS.SESSION_RETRY_MS });
  }
});

// The tick ingest (B1 spec §7.5). `{ capture: false }` tells the page to stop: the ingest answers it when it cannot
// confirm the caller's consent (not consenting, the consent read failed, or the ingest failed unexpectedly: when
// consent cannot be confirmed, nothing is recorded), when the session is not the caller's, and when the input is
// malformed. Every other outcome is 204: an unavailable research file or a failed write never stops a consenting
// page, and its lost sequence numbers are the loss record. ingestTicks never throws; were it to, the answer would
// be 204. Never logs.
router.post('/ticks', requireAuth, (req, res) => {
  let answer = null;
  try {
    const { sessionId, ticks, finalSeq } = req.body || {};
    answer = researchTicks.ingestTicks({
      providerId: req.user.id,
      sessionId,
      ticks,
      finalSeq,
      nowMs: Date.now(),
    });
  } catch {
    answer = null;
  }
  if (answer && answer.capture === false) return res.json({ capture: false });
  return res.status(204).end();
});

module.exports = router;

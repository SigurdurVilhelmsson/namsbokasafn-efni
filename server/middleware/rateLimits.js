/**
 * The general and research rate limiters (B1 PR 2, plan call 11b).
 *
 * A ticking tab POSTs to /api/research/session and /api/research/ticks every few seconds, and editors behind one
 * school NAT share an IP, so those two routes are counted in their own bucket and never spend the budget an editor's
 * saves use. Only those two: every other request, the consent routes under /api/research included, stays in the
 * general bucket, so a flood of ticks can never refuse a withdrawal (§7.2, §7.5, §7.15). Each request is metered by
 * exactly one of the two limiters. Neither limiter logs anything per request.
 */
const { rateLimit } = require('express-rate-limit');

/** The two routes a ticking page calls (§7.2, §7.5), lowercased. */
const TICK_PATHS = new Set(['/api/research/session', '/api/research/ticks']);

/**
 * True for POST /api/research/session and POST /api/research/ticks, in any letter case (Express routes
 * case-insensitively) and with one trailing slash (Express routes `/ticks/` to `/ticks`). The full path is
 * `req.baseUrl + req.path`, so the answer is the same under the root mount and under `/api/research`.
 * Not `isResearchPath`: that one decides what the request timer and the error handler leave unlogged.
 * @param {import('express').Request} req
 * @returns {boolean}
 */
function isTickRequest(req) {
  if (!req || req.method !== 'POST') return false;
  const full = `${req.baseUrl || ''}${req.path || ''}`.toLowerCase();
  return TICK_PATHS.has(full.length > 1 && full.endsWith('/') ? full.slice(0, -1) : full);
}

const message = (config) => ({
  error: 'Too many requests',
  message: 'Please try again later',
  retryAfter: Math.ceil(config.rateLimit.windowMs / 1000),
});

/**
 * The limiter for every request except the session and tick POSTs. Authenticated users get 5x the limit but
 * are still rate-limited.
 * @param {{rateLimit: {windowMs: number, maxRequests: number}}} config
 * @returns {import('express').RequestHandler}
 */
function createGeneralLimiter(config) {
  return rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: (req) => {
      if (req.cookies && req.cookies.auth_token) {
        return config.rateLimit.maxRequests * 5;
      }
      return config.rateLimit.maxRequests;
    },
    skip: isTickRequest,
    standardHeaders: true,
    legacyHeaders: false,
    message: message(config),
  });
}

/**
 * The limiter for the session and tick POSTs only: its own store, an authenticated user's general cap (both
 * routes are signed-in). Mounted on /api/research; it skips every other request there.
 * @param {{rateLimit: {windowMs: number, maxRequests: number}}} config
 * @returns {import('express').RequestHandler}
 */
function createResearchLimiter(config) {
  return rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.maxRequests * 5,
    skip: (req) => !isTickRequest(req),
    standardHeaders: true,
    legacyHeaders: false,
    message: message(config),
  });
}

module.exports = { createGeneralLimiter, createResearchLimiter, isTickRequest };

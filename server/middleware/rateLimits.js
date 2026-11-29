/**
 * The general and research rate limiters (B1 PR 2, plan call 11b).
 *
 * A ticking tab POSTs to /api/research every few seconds, and editors behind one school NAT share an IP,
 * so research traffic is counted in its own bucket and never spends the budget an editor's saves use.
 * Neither limiter logs anything per request.
 */
const { rateLimit } = require('express-rate-limit');
const { isResearchPath } = require('../lib/researchLogRules');

const message = (config) => ({
  error: 'Too many requests',
  message: 'Please try again later',
  retryAfter: Math.ceil(config.rateLimit.windowMs / 1000),
});

/**
 * The limiter for every route except research paths. Authenticated users get 5x the limit but are
 * still rate-limited.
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
    skip: (req) => isResearchPath(req.path),
    standardHeaders: true,
    legacyHeaders: false,
    message: message(config),
  });
}

/**
 * The limiter for /api/research: its own store, an authenticated user's general cap for every request
 * (research routes are all signed-in).
 * @param {{rateLimit: {windowMs: number, maxRequests: number}}} config
 * @returns {import('express').RequestHandler}
 */
function createResearchLimiter(config) {
  return rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.maxRequests * 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: message(config),
  });
}

module.exports = { createGeneralLimiter, createResearchLimiter };

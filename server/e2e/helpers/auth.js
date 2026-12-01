/**
 * Auth helpers for E2E tests.
 *
 * Generates JWT tokens and injects them as httpOnly cookies
 * so tests can authenticate without the GitHub OAuth flow.
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = 'test-secret-for-e2e-not-production';
const JWT_ISSUER = 'namsbokasafn-pipeline';

/**
 * Default user IDs per role — distinct IDs model realistic editor vs reviewer
 * actors. Distinct IDs are required for approval in a book on
 * SELF_APPROVAL_REFUSED_BOOKS (server/lib/reviewPolicy.js), where
 * nobody may approve their own edit (G1.21 + s25 spec §6); elsewhere the
 * head-editor/admin tier may. Two users of one role also need distinct
 * usernames (see `identity` below).
 */
const DEFAULT_USER_IDS = {
  admin: 99999,
  'head-editor': 99998,
  editor: 99997,
  viewer: 99995,
};

/**
 * Create a JWT token for a test user with the given role.
 * @param {'admin'|'head-editor'|'editor'|'viewer'} role
 * @param {number|string} [userId] - Override the default user ID for this role. Production signs the Microsoft
 *   account id, a string; the default ids here are numbers. The research routes read either as the same caller
 *   (lib/researchProviderId.js, §C273).
 * @param {{username?: string, name?: string}} [identity] - Override the names the token carries. The
 *   segment editor tells one person's edit from another's by `username`, which defaults to one per role,
 *   so two users of the same role need this to be told apart.
 * @returns {string} Signed JWT
 */
function getTestToken(role = 'admin', userId, identity = {}) {
  const sub = userId ?? DEFAULT_USER_IDS[role] ?? 99999;
  return jwt.sign(
    {
      sub,
      username: identity.username ?? `test-${role}`,
      name: identity.name ?? `Test ${role.charAt(0).toUpperCase() + role.slice(1)}`,
      avatar: '',
      role,
      books: role === 'head-editor' ? ['efnafraedi-2e', '__e2e-fixture__'] : [],
    },
    JWT_SECRET,
    { issuer: JWT_ISSUER, expiresIn: '1h' }
  );
}

/**
 * Inject an auth cookie into the browser context so subsequent
 * navigations are authenticated.
 * @param {import('@playwright/test').Page} page
 * @param {'admin'|'head-editor'|'editor'|'viewer'} role
 * @param {number|string} [userId] - As getTestToken's
 * @param {{username?: string, name?: string}} [identity] - As getTestToken's
 */
async function loginAs(page, role = 'admin', userId, identity) {
  const token = getTestToken(role, userId, identity);
  await page.context().addCookies([
    {
      name: 'auth_token',
      value: token,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
    },
  ]);
}

module.exports = { getTestToken, loginAs, DEFAULT_USER_IDS };

'use strict';
/**
 * One reading of a sign-in token's `sub` for every research route (register §C273). The consent routes and the tick
 * session and ingest look the caller up by it, and they must find the same member or refuse alike: before this, the
 * consent routes found a member from a numeric `sub` (userService.findByProviderId converts with String()) while the
 * session and tick routes took only a string, so such a member could consent and was never captured, with no error.
 *
 * Production signs `sub` as a string (the Microsoft account id). Test helpers sign numbers, so a whole number is read as
 * its decimal string, which is the provider id findByProviderId would look up. Anything else is no caller.
 *
 * @param {unknown} sub the token's `sub` (req.user.id)
 * @returns {string|null} the provider id to look up, or null when `sub` is neither a non-empty string nor a safe integer
 */
function providerIdOf(sub) {
  if (typeof sub === 'string') return sub === '' ? null : sub;
  if (Number.isSafeInteger(sub)) return String(sub);
  return null;
}

module.exports = { providerIdOf };

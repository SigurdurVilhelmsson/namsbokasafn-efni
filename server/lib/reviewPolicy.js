/**
 * Review policy: which books refuse self-approval of an edit.
 *
 * Self-approval is refused in the chemistry (study) book, keyed on who WROTE the edit.
 */
const { STUDY_BOOKS } = require('./researchScope');

/** Books where a head editor may not approve an edit they wrote themselves. */
const SELF_APPROVAL_REFUSED_BOOKS = Object.freeze([...STUDY_BOOKS]);

/**
 * @param {string} book
 * @returns {boolean}
 */
function refusesSelfApproval(book) {
  return SELF_APPROVAL_REFUSED_BOOKS.includes(book);
}

/**
 * Whether an edit's stored author is the given user. `editor_id` is a TEXT column that can
 * hold "99999.0" for user 99999, so two numeric sides compare numerically; a strict string
 * compare would fail open (allow self-approval).
 *
 * @param {string|number|null|undefined} editorId
 * @param {string|number|null|undefined} userId
 * @returns {boolean}
 */
function isSameAuthor(editorId, userId) {
  if (editorId === null || editorId === undefined || userId === null || userId === undefined) {
    return false;
  }
  const a = String(editorId).trim();
  const b = String(userId).trim();
  if (a === '' || b === '') return false;
  if (a === b) return true;
  const na = Number(a);
  const nb = Number(b);
  return Number.isFinite(na) && Number.isFinite(nb) && na === nb;
}

module.exports = { SELF_APPROVAL_REFUSED_BOOKS, refusesSelfApproval, isSameAuthor };

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// requireRole pulls in auth.js, which requires JWT_SECRET at import time.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const {
  SELF_APPROVAL_REFUSED_BOOKS,
  refusesSelfApproval,
  isSameAuthor,
} = require('../lib/reviewPolicy');
const { STUDY_BOOKS } = require('../lib/researchScope');
const { isHeadEditorForBook } = require('../middleware/requireRole');

describe('self-approval policy', () => {
  it('lists every study book', () => {
    for (const b of STUDY_BOOKS) expect(SELF_APPROVAL_REFUSED_BOOKS).toContain(b);
  });
  it('is exactly the chemistry book today', () =>
    expect([...SELF_APPROVAL_REFUSED_BOOKS]).toEqual(['efnafraedi-2e']));
  it('refuses self-approval in chemistry', () =>
    expect(refusesSelfApproval('efnafraedi-2e')).toBe(true));
  it('allows it in another book', () => expect(refusesSelfApproval('liffraedi-2e')).toBe(false));
});

describe('isSameAuthor', () => {
  it('treats a TEXT-stored "99999.0" as user 99999', () =>
    expect(isSameAuthor('99999.0', 99999)).toBe(true));
  it('matches a provider id string to itself', () =>
    expect(isSameAuthor('p-abc', 'p-abc')).toBe(true));
  it('tells two users apart', () => expect(isSameAuthor('99998', 99999)).toBe(false));
  it('tells two provider ids apart', () => expect(isSameAuthor('p-abc', 'p-abd')).toBe(false));
  it('never matches an absent author', () => expect(isSameAuthor(null, 99999)).toBe(false));
  it('never matches an absent user', () => expect(isSameAuthor('99999', null)).toBe(false));
  it('never matches two absent sides', () => expect(isSameAuthor(null, null)).toBe(false));
});

describe('isHeadEditorForBook', () => {
  it('admin is head editor of any book', () =>
    expect(isHeadEditorForBook({ role: 'admin' }, 'x')).toBe(true));
  it('head editor of the book', () =>
    expect(
      isHeadEditorForBook({ role: 'head-editor', books: ['efnafraedi-2e'] }, 'efnafraedi-2e')
    ).toBe(true));
  it('head editor of another book is not', () =>
    expect(
      isHeadEditorForBook({ role: 'head-editor', books: ['liffraedi-2e'] }, 'efnafraedi-2e')
    ).toBe(false));
  it('an editor is not', () =>
    expect(isHeadEditorForBook({ role: 'editor', books: ['efnafraedi-2e'] }, 'efnafraedi-2e')).toBe(
      false
    ));
  it('no user is not', () => expect(isHeadEditorForBook(null, 'x')).toBe(false));
});

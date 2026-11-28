/**
 * Yfirlestrar lists only what the reader may approve (G1.21 / s25): where self-approval is refused,
 * the reader's own pending edits are neither listed nor counted.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const readModel = require('../services/dashboardReadModel');
const { createSegmentEditsSchema } = require('./helpers/segmentEditsSchema.cjs');

const REFUSING = 'efnafraedi-2e';
const OTHER = 'liffraedi-2e';

let db;
let n;
function add({ book = REFUSING, module = 'm00001', editor = '99999', status = 'pending' }) {
  n += 1;
  db.prepare(
    `INSERT INTO segment_edits (book, chapter, module_id, segment_id, original_content, edited_content,
       category, status, editor_id, editor_username, created_at)
     VALUES (?, 1, ?, ?, 'o', 'e', 'accuracy', ?, ?, 'u', ?)`
  ).run(book, module, `${module}:para:s${n}`, status, editor, `2026-11-0${n}`);
}

beforeEach(() => {
  db = new Database(':memory:');
  createSegmentEditsSchema(db);
  readModel._setTestDb(db);
  n = 0;
});

describe('getModulesWithPendingEdits({ excludeOwnFor })', () => {
  it('omits a unit holding only the reader own edits where self-approval is refused', () => {
    add({});
    expect(readModel.getModulesWithPendingEdits({ excludeOwnFor: { userId: 99999 } })).toEqual([]);
  });

  it('still lists that unit for another reader', () => {
    add({});
    const rows = readModel.getModulesWithPendingEdits({ excludeOwnFor: { userId: 88888 } });
    expect(rows.map((r) => r.pendingCount)).toEqual([1]);
  });

  it('keeps the reader own edits in a book that does not refuse self-approval', () => {
    add({ book: OTHER });
    const rows = readModel.getModulesWithPendingEdits({ excludeOwnFor: { userId: 99999 } });
    expect(rows.map((r) => r.book)).toEqual([OTHER]);
  });

  it('excludes the reader own edits from a mixed unit pendingCount', () => {
    add({});
    add({ editor: '77777' });
    add({ editor: '66666' });
    const rows = readModel.getModulesWithPendingEdits({ excludeOwnFor: { userId: 99999 } });
    expect(rows[0].pendingCount).toBe(2);
  });

  it('matches an author stored as "99999.0" (numeric-aware, like isSameAuthor)', () => {
    add({ editor: '99999.0' });
    expect(readModel.getModulesWithPendingEdits({ excludeOwnFor: { userId: 99999 } })).toEqual([]);
  });

  it('oldestAt comes from the edits that remain', () => {
    add({}); // own, oldest
    add({ editor: '77777' });
    const rows = readModel.getModulesWithPendingEdits({ excludeOwnFor: { userId: 99999 } });
    expect(rows[0].oldestAt).toBe('2026-11-02');
  });

  it('passing nothing counts everything, as before', () => {
    add({});
    add({ editor: '77777' });
    expect(readModel.getModulesWithPendingEdits()[0].pendingCount).toBe(2);
  });
});

// Ruling P19: the list counts, per segment, only the edit the unit shows on that segment (the newest by the GET's
// isNewer comparator, across all statuses), and only when it is pending and the reader may decide it. So the list
// and the review bar, which acts on each row's displayed edit, cannot disagree.
describe("getModulesWithPendingEdits({ excludeOwnFor }) counts only each segment's displayed edit (ruling P19)", () => {
  const OWNER = '99999';
  const REVIEWER = '77777';
  const THIRD = 88888; // another head editor of the book, reading the list
  /** One row on segment `seg` of m00002, at `at` (SQLite's "YYYY-MM-DD HH:MM:SS"). */
  function edit({ seg = 'x', status, editor, at }) {
    db.prepare(
      `INSERT INTO segment_edits (book, chapter, module_id, segment_id, original_content, edited_content,
         category, status, editor_id, editor_username, created_at)
       VALUES (?, 1, 'm00002', ?, 'o', 'e', 'accuracy', ?, ?, 'u', ?)`
    ).run(REFUSING, `m00002:para:${seg}`, status, editor, at);
  }
  const list = (userId) => readModel.getModulesWithPendingEdits({ excludeOwnFor: { userId } });

  it("(a) an owner's pending edit beneath a reviewer's newer approved edit is not counted", () => {
    edit({ status: 'pending', editor: OWNER, at: '2026-11-01 10:00:00' });
    edit({ status: 'approved', editor: REVIEWER, at: '2026-11-01 11:00:00' });
    expect(list(THIRD)).toEqual([]);
  });

  it("(b) beneath a reviewer's newer pending edit, only the reviewer's edit counts", () => {
    edit({ status: 'pending', editor: OWNER, at: '2026-11-01 10:00:00' });
    edit({ status: 'pending', editor: REVIEWER, at: '2026-11-01 11:00:00' });
    // pendingCount and oldestAt come from the counted edit only.
    expect(list(THIRD).map((r) => [r.pendingCount, r.oldestAt])).toEqual([
      [1, '2026-11-01 11:00:00'],
    ]);
  });

  it('(b) and for the reviewer themself, in a book that refuses self-approval, nothing', () => {
    edit({ status: 'pending', editor: OWNER, at: '2026-11-01 10:00:00' });
    edit({ status: 'pending', editor: REVIEWER, at: '2026-11-01 11:00:00' });
    expect(list(Number(REVIEWER))).toEqual([]);
  });

  it('a same-second tie goes to the higher id, as in the GET: a pending edit beneath it is not counted', () => {
    edit({ status: 'pending', editor: OWNER, at: '2026-11-01 10:00:00' });
    edit({ status: 'approved', editor: REVIEWER, at: '2026-11-01 10:00:00' });
    expect(list(THIRD)).toEqual([]);
  });

  it('(c) control: a segment whose newest edit is a pending edit by another author is counted', () => {
    edit({ status: 'approved', editor: REVIEWER, at: '2026-11-01 10:00:00' });
    edit({ status: 'pending', editor: OWNER, at: '2026-11-01 11:00:00' });
    expect(list(THIRD).map((r) => r.pendingCount)).toEqual([1]);
  });

  it('control: newest is by time, not by id — a pending edit with a newer time and a lower id is counted', () => {
    edit({ status: 'pending', editor: OWNER, at: '2026-11-01 12:00:00' });
    edit({ status: 'approved', editor: REVIEWER, at: '2026-11-01 11:00:00' });
    expect(list(THIRD).map((r) => r.pendingCount)).toEqual([1]);
  });

  it('segments are counted separately: each contributes its own displayed edit', () => {
    edit({ seg: 'x', status: 'pending', editor: OWNER, at: '2026-11-01 10:00:00' });
    edit({ seg: 'x', status: 'approved', editor: REVIEWER, at: '2026-11-01 11:00:00' });
    edit({ seg: 'y', status: 'pending', editor: OWNER, at: '2026-11-01 09:00:00' });
    expect(list(THIRD).map((r) => [r.pendingCount, r.oldestAt])).toEqual([
      [1, '2026-11-01 09:00:00'],
    ]);
  });

  it('the null path is unchanged: with no reader, every pending row counts', () => {
    edit({ status: 'pending', editor: OWNER, at: '2026-11-01 10:00:00' });
    edit({ status: 'approved', editor: REVIEWER, at: '2026-11-01 11:00:00' });
    expect(readModel.getModulesWithPendingEdits().map((r) => r.pendingCount)).toEqual([1]);
  });
});

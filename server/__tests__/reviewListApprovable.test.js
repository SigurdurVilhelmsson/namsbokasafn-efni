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

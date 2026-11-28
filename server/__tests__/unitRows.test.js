/**
 * G1.21 / s25 client value rules (spec §5, §10), tested without a DOM.
 * segment-editor.js cannot be required, so the rules that decide VALUES live in
 * public/js/unit-rows.js (the segment-save-state.js idiom).
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const U = require('../public/js/unit-rows');
const serverDir = join(dirname(fileURLToPath(import.meta.url)), '..');

const H = 'a'.repeat(64);
const edit = (id, status = 'pending', extra = {}) => ({
  id,
  status,
  editor_id: 1,
  approvable: true,
  contentSha256: H,
  ...extra,
});

function moduleData() {
  return {
    book: 'efnafraedi',
    chapter: 1,
    moduleId: 'm1',
    segments: [{ segmentId: 's1' }, { segmentId: 's2' }, { segmentId: 's3' }, { segmentId: 's4' }],
    edits: { s1: [edit(1)], s2: [edit(2, 'rejected')] },
    acceptances: { s3: { id: 9 } },
    stats: { old: true },
    otherPendingSegments: ['sX'],
  };
}

describe('applyUnitPayload', () => {
  it('applies edits, acceptances, suggestions, stats and otherPendingSegments for covered ids', () => {
    const md = moduleData();
    const unit = {
      book: 'efnafraedi',
      chapter: 1,
      moduleId: 'm1',
      segmentIds: ['s1', 's4'],
      edits: { s4: [edit(4)] },
      acceptances: { s1: { id: 7 } },
      suggestions: { s4: [{ rulingId: 'r' }] },
      stats: { fresh: true },
      otherPendingSegments: ['s2'],
    };
    expect(U.applyUnitPayload(md, unit)).toEqual(['s1', 's4']);
    expect(md.edits.s4[0].id).toBe(4);
    expect(md.acceptances.s1.id).toBe(7);
    expect(md.segments[3].suggestions).toEqual([{ rulingId: 'r' }]);
    expect(md.stats).toEqual({ fresh: true });
    expect(md.otherPendingSegments).toEqual(['s2']);
  });

  it('removes edits and acceptance of a covered id the payload leaves out', () => {
    const md = moduleData();
    md.segments[0].suggestions = [{ rulingId: 'old' }];
    md.acceptances.s1 = { id: 5 };
    U.applyUnitPayload(md, {
      book: 'efnafraedi',
      chapter: 1,
      moduleId: 'm1',
      segmentIds: ['s1'],
      edits: {},
      acceptances: {},
      suggestions: {},
      stats: {},
      otherPendingSegments: [],
    });
    expect(md.edits.s1).toBeUndefined();
    expect(md.acceptances.s1).toBeUndefined();
    expect('suggestions' in md.segments[0]).toBe(false);
    expect(md.edits.s2).toBeDefined(); // uncovered ids untouched
  });

  it('ignores a payload for another unit', () => {
    const md = moduleData();
    const before = JSON.stringify(md);
    const r = U.applyUnitPayload(md, {
      book: 'efnafraedi',
      chapter: 1,
      moduleId: 'm2',
      segmentIds: ['s1'],
      edits: {},
      acceptances: {},
      suggestions: {},
      stats: {},
      otherPendingSegments: [],
    });
    expect(r).toEqual([]);
    expect(JSON.stringify(md)).toBe(before);
  });

  // §C262 (deferred Task 7 minor): the case above varies only the unit id, so a book or chapter comparison could be
  // dropped from sameUnit with every test green.
  it('ignores a payload for the same unit id in another book, or in another chapter', () => {
    for (const other of [{ book: 'liffraedi' }, { chapter: 2 }]) {
      const md = moduleData();
      const before = JSON.stringify(md);
      const r = U.applyUnitPayload(md, {
        book: 'efnafraedi',
        chapter: 1,
        moduleId: 'm1',
        segmentIds: ['s1'],
        edits: {},
        acceptances: {},
        suggestions: {},
        stats: {},
        otherPendingSegments: [],
        ...other,
      });
      expect(r, JSON.stringify(other)).toEqual([]);
      expect(JSON.stringify(md), JSON.stringify(other)).toBe(before);
    }
  });

  it('a module with no edits or acceptances yet gets them from the payload', () => {
    const md = moduleData();
    delete md.edits;
    delete md.acceptances;
    const r = U.applyUnitPayload(md, {
      book: 'efnafraedi',
      chapter: 1,
      moduleId: 'm1',
      segmentIds: ['s1', 's2'],
      edits: { s1: [edit(1)] },
      acceptances: { s2: { id: 3 } },
      suggestions: {},
      stats: {},
      otherPendingSegments: [],
    });
    expect(r).toEqual(['s1', 's2']);
    expect(md.edits).toEqual({ s1: [edit(1)] });
    expect(md.acceptances).toEqual({ s2: { id: 3 } });
  });

  it('segmentIds that is not a list covers no row (only the GET builds a whole-unit view)', () => {
    const md = moduleData();
    const edits = JSON.stringify(md.edits);
    const r = U.applyUnitPayload(md, {
      book: 'efnafraedi',
      chapter: 1,
      moduleId: 'm1',
      segmentIds: null,
      edits: {},
      acceptances: {},
      suggestions: {},
      stats: {},
      otherPendingSegments: [],
    });
    expect(r).toEqual([]);
    expect(JSON.stringify(md.edits)).toBe(edits);
  });

  it('matches a number chapter against a string chapter (P1)', () => {
    const md = moduleData();
    const r = U.applyUnitPayload(md, {
      book: 'efnafraedi',
      chapter: '1',
      moduleId: 'm1',
      segmentIds: ['s1'],
      edits: {},
      acceptances: {},
      suggestions: {},
      stats: {},
      otherPendingSegments: [],
    });
    expect(r).toEqual(['s1']);
  });

  it('puts suggestions on every entry of a duplicated segment id', () => {
    const md = moduleData();
    md.segments.push({ segmentId: 's1' });
    U.applyUnitPayload(md, {
      book: 'efnafraedi',
      chapter: 1,
      moduleId: 'm1',
      segmentIds: ['s1'],
      edits: { s1: [edit(1)] },
      acceptances: {},
      suggestions: { s1: [{ rulingId: 'r' }] },
      stats: {},
      otherPendingSegments: [],
    });
    expect(md.segments[0].suggestions).toEqual([{ rulingId: 'r' }]);
    expect(md.segments[4].suggestions).toEqual([{ rulingId: 'r' }]);
  });

  it('returns only covered ids that exist in the module', () => {
    const md = moduleData();
    const r = U.applyUnitPayload(md, {
      book: 'efnafraedi',
      chapter: 1,
      moduleId: 'm1',
      segmentIds: ['s1', 'ghost'],
      edits: {},
      acceptances: {},
      suggestions: {},
      stats: {},
      otherPendingSegments: [],
    });
    expect(r).toEqual(['s1']);
  });
});

describe('isHandled / nextUnhandledAfter', () => {
  it('handled = any edit (rejected included) or an acceptance', () => {
    const md = moduleData();
    expect(U.isHandled(md, 's1')).toBe(true);
    expect(U.isHandled(md, 's2')).toBe(true);
    expect(U.isHandled(md, 's3')).toBe(true);
    expect(U.isHandled(md, 's4')).toBe(false);
  });

  it('nextUnhandledAfter skips handled rows and returns null at the end', () => {
    const md = moduleData();
    expect(U.nextUnhandledAfter(md, 's1')).toBe('s4');
    expect(U.nextUnhandledAfter(md, 's4')).toBeNull();
  });
});

describe('nextApprovableAfter', () => {
  it('from null finds the first approvable displayed edit', () => {
    const md = moduleData();
    md.edits.s1[0].approvable = false;
    md.edits.s2 = [edit(2, 'pending')];
    expect(U.nextApprovableAfter(md, null)).toBe('s2');
    expect(U.nextApprovableAfter(md, 's2')).toBeNull();
  });

  it('a segment whose edit list is empty is passed over, and counts as unhandled (§C262)', () => {
    const md = moduleData();
    md.edits.s1 = [];
    md.edits.s2 = [edit(2, 'rejected', { approvable: false })];
    md.edits.s3 = [edit(3)];
    expect(U.nextApprovableAfter(md, null)).toBe('s3');
    expect(U.isHandled(md, 's1')).toBe(false);
  });
});

describe('navigators from an id the module does not hold (§C262)', () => {
  it('find nothing, rather than starting over from the top', () => {
    const md = moduleData();
    expect(U.nextUnhandledAfter(md, 'ghost')).toBeNull();
    expect(U.nextApprovableAfter(md, 'ghost')).toBeNull();
    // Control: from no id at all, both find rows.
    expect(U.nextUnhandledAfter(md, null)).toBe('s4');
    expect(U.nextApprovableAfter(md, null)).toBe('s1');
  });
});

describe('navigators with a duplicated segment id', () => {
  function dup() {
    const md = moduleData();
    md.segments = [{ segmentId: 's1' }, { segmentId: 's2' }, { segmentId: 's1' }];
    md.edits = { s2: [edit(2, 'pending', { approvable: false })] };
    md.acceptances = {};
    return md;
  }

  it('nextUnhandledAfter never returns the starting id again', () => {
    const md = dup();
    expect(U.nextUnhandledAfter(md, 's1')).toBeNull();
  });

  it('nextApprovableAfter never returns the starting id again', () => {
    const md = dup();
    md.edits.s1 = [edit(1)];
    expect(U.nextApprovableAfter(md, 's1')).toBeNull();
  });

  it('control: still finds the next different row', () => {
    const md = dup();
    md.edits.s2 = [edit(2)];
    expect(U.nextApprovableAfter(md, 's1')).toBe('s2');
    md.edits.s2 = undefined;
    expect(U.nextUnhandledAfter(md, 's1')).toBe('s2');
  });
});

describe('reviewBarItems', () => {
  it('takes only the displayed edit, skips own (approvable false), dirty and hidden rows', () => {
    const md = moduleData();
    md.edits.s1 = [edit(11), edit(10)]; // displayed = newest
    md.edits.s2 = [edit(2, 'pending', { approvable: false })];
    md.edits.s3 = [edit(3)];
    md.edits.s4 = [edit(4)];
    const r = U.reviewBarItems(md, {
      shownSegmentIds: ['s1', 's2', 's3'],
      dirtySegmentIds: ['s3'],
    });
    expect(r.items).toEqual([{ editId: 11, segmentId: 's1' }]);
    expect(r.hiddenCount).toBe(1); // s4: approvable but not shown
  });

  it('yields one item for a duplicated segment id', () => {
    const md = moduleData();
    md.segments.push({ segmentId: 's1' });
    const r = U.reviewBarItems(md, {
      shownSegmentIds: ['s1'],
      dirtySegmentIds: [],
    });
    expect(r.items).toEqual([{ editId: 1, segmentId: 's1' }]);
  });
});

describe('unitApprovalBody (ruling P14: exactly { items }, the hash key always present)', () => {
  const items = [
    { editId: 11, segmentId: 's1' },
    { editId: 12, segmentId: 's2' },
    { editId: 13, segmentId: 's3' },
  ];

  it('carries only `items` at the top level', () => {
    expect(Object.keys(U.unitApprovalBody(items, () => H))).toEqual(['items']);
  });

  it('sends each edit with the hash its row draws', () => {
    const drawn = { 11: H, 12: 'b'.repeat(64) };
    expect(U.unitApprovalBody(items.slice(0, 2), (id) => drawn[id]).items).toEqual([
      { editId: 11, reviewedEditSha256: H },
      { editId: 12, reviewedEditSha256: 'b'.repeat(64) },
    ]);
  });

  it('sends null, never a missing key, when no row draws the edit', () => {
    const body = U.unitApprovalBody(items, (id) => (id === 11 ? H : id === 12 ? null : undefined));
    const sent = JSON.parse(JSON.stringify(body)).items;
    expect(sent.map((i) => Object.keys(i))).toEqual([
      ['editId', 'reviewedEditSha256'],
      ['editId', 'reviewedEditSha256'],
      ['editId', 'reviewedEditSha256'],
    ]);
    expect(sent.map((i) => i.reviewedEditSha256)).toEqual([H, null, null]);
  });
});

describe('unitApprovalNeedsReload (ruling P13)', () => {
  const items = [
    { editId: 11, segmentId: 's1' },
    { editId: 12, segmentId: 's2' },
  ];
  const unit = (segmentIds) => ({ book: 'efnafraedi', chapter: 1, moduleId: 'm1', segmentIds });

  it('applies in place when every answered edit is on a covered segment', () => {
    const answer = {
      approved: [11],
      leftOut: [{ editId: 12, code: 'REVIEW_TEXT_CHANGED' }],
      unit: unit(['s1', 's2']),
    };
    expect(U.unitApprovalNeedsReload(items, answer)).toBe(false);
  });

  it('reloads when a left-out edit is on a segment the unit does not cover (a withdrawn edit)', () => {
    const answer = {
      approved: [11],
      leftOut: [{ editId: 12, code: 'NOT_PENDING' }],
      unit: unit(['s1']),
    };
    expect(U.unitApprovalNeedsReload(items, answer)).toBe(true);
  });

  it('reloads when an approved edit is on an uncovered segment, or an answered id was not sent', () => {
    expect(U.unitApprovalNeedsReload(items, { approved: [11, 12], unit: unit(['s2']) })).toBe(true);
    expect(U.unitApprovalNeedsReload(items, { approved: [99], unit: unit(['s1', 's2']) })).toBe(
      true
    );
  });

  it('reloads when the answer carries no unit', () => {
    expect(U.unitApprovalNeedsReload(items, { approved: [11], leftOut: [] })).toBe(true);
    expect(U.unitApprovalNeedsReload(items, null)).toBe(true);
  });
});

describe('leftOutCounts (the toast names each reason once)', () => {
  it('counts by code, in the order each code first appears', () => {
    expect(
      U.leftOutCounts([
        { editId: 1, code: 'REVIEW_TEXT_CHANGED' },
        { editId: 2, code: 'NOT_PENDING' },
        { editId: 3, code: 'REVIEW_TEXT_CHANGED' },
      ])
    ).toEqual([
      { code: 'REVIEW_TEXT_CHANGED', count: 2 },
      { code: 'NOT_PENDING', count: 1 },
    ]);
  });

  it('reads a missing list as none', () => {
    expect(U.leftOutCounts(undefined)).toEqual([]);
    expect(U.leftOutCounts([])).toEqual([]);
  });
});

describe('changedIds (a background refresh redraws only the rows it changed)', () => {
  const before = { s1: { matches: [1] }, s2: { matches: [2] }, s3: { matches: [3] } };

  it('lists a changed, an added and a removed entry, and not an unchanged one', () => {
    const after = { s1: { matches: [1] }, s2: { matches: [2, 5] }, s4: { matches: [4] } };
    expect(U.changedIds(before, after).sort()).toEqual(['s2', 's3', 's4']);
  });

  it('lists nothing for two equal maps (control: the same maps with one change list one id)', () => {
    const same = JSON.parse(JSON.stringify(before));
    expect(U.changedIds(before, same)).toEqual([]);
    same.s1.matches.push(9);
    expect(U.changedIds(before, same)).toEqual(['s1']);
  });

  it('reads a missing map as empty', () => {
    expect(U.changedIds(null, { s1: {} })).toEqual(['s1']);
    expect(U.changedIds({ s1: {} }, undefined)).toEqual(['s1']);
    expect(U.changedIds(null, null)).toEqual([]);
  });
});

describe('the editor page loads the module before segment-editor.js', () => {
  it('has the script tag, in order', () => {
    const html = readFileSync(join(serverDir, 'views', 'segment-editor.html'), 'utf-8');
    const mod = html.indexOf('<script src="/js/unit-rows.js"></script>');
    expect(mod).toBeGreaterThan(-1);
    expect(mod).toBeLessThan(html.indexOf('<script src="/js/segment-editor.js"></script>'));
  });
});

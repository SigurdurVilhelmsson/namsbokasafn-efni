/**
 * unit-rows.js — the value rules for editing a unit's rows in place and for the
 * review bar (G1.21 / s25, spec §5 and §10).
 *
 * 🔴 WHY A SEPARATE FILE. segment-editor.js touches the DOM at load and cannot be
 * required, so the rules that decide VALUES live here, where `npm test` can
 * execute them (the segment-save-state.js idiom). Dual-loadable: browser global
 * `unitRows` plus CommonJS. The DOM plumbing stays in segment-editor.js.
 *
 * 🔴 NO HASHING HERE, OR ANYWHERE IN THE BROWSER: this file only carries the
 * server's rows and hashes as they arrived.
 *
 * `moduleData` is what the unit GET returned: { book, chapter, moduleId,
 * segments[], edits{seg -> rows newest first}, acceptances{seg -> row}, stats,
 * otherPendingSegments }. A `unit` is what an action returns: { book, chapter,
 * moduleId, segmentIds, edits, acceptances, suggestions, stats,
 * otherPendingSegments }.
 */
(function (root) {
  'use strict';

  function has(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function sameUnit(moduleData, unit) {
    // P1: a number chapter and a string chapter are the same chapter.
    return (
      String(moduleData.book) === String(unit.book) &&
      String(moduleData.chapter) === String(unit.chapter) &&
      String(moduleData.moduleId) === String(unit.moduleId)
    );
  }

  /**
   * Fold an action's returned rows into moduleData. A covered id absent from a
   * map of the payload now has none of that thing. Returns the covered ids that
   * exist in moduleData.segments ([] and no change for another unit's payload,
   * a late answer after the user switched units).
   * @param {object} moduleData
   * @param {object} unit
   * @returns {string[]}
   */
  function applyUnitPayload(moduleData, unit) {
    if (!moduleData || !unit || !sameUnit(moduleData, unit)) return [];
    const segments = Array.isArray(moduleData.segments) ? moduleData.segments : [];
    const present = {};
    segments.forEach(function (s) {
      present[s.segmentId] = true;
    });
    const covered = (Array.isArray(unit.segmentIds) ? unit.segmentIds : []).filter(function (id) {
      return has(present, id);
    });
    if (!moduleData.edits) moduleData.edits = {};
    if (!moduleData.acceptances) moduleData.acceptances = {};
    covered.forEach(function (id) {
      if (has(unit.edits, id)) moduleData.edits[id] = unit.edits[id];
      else delete moduleData.edits[id];
      if (has(unit.acceptances, id)) moduleData.acceptances[id] = unit.acceptances[id];
      else delete moduleData.acceptances[id];
    });
    // A duplicated id appears more than once; the server sets suggestions on every entry.
    const coveredSet = {};
    covered.forEach(function (id) {
      coveredSet[id] = true;
    });
    segments.forEach(function (s) {
      if (!has(coveredSet, s.segmentId)) return;
      if (has(unit.suggestions, s.segmentId)) s.suggestions = unit.suggestions[s.segmentId];
      else delete s.suggestions;
    });
    moduleData.stats = unit.stats;
    moduleData.otherPendingSegments = unit.otherPendingSegments;
    return covered;
  }

  /** The progress bar's rule: any edit (any status, rejected included) or an active acceptance. */
  function isHandled(moduleData, segmentId) {
    const e = moduleData.edits && moduleData.edits[segmentId];
    if (Array.isArray(e) && e.length > 0) return true;
    return has(moduleData.acceptances, segmentId) && !!moduleData.acceptances[segmentId];
  }

  function indexAfter(segments, segmentId) {
    if (segmentId === null || segmentId === undefined) return 0;
    for (let i = 0; i < segments.length; i++) {
      if (segments[i].segmentId === segmentId) return i + 1;
    }
    return segments.length; // unknown id: nothing follows
  }

  function nextMatching(moduleData, segmentId, test) {
    const segments = Array.isArray(moduleData.segments) ? moduleData.segments : [];
    for (let i = indexAfter(segments, segmentId); i < segments.length; i++) {
      // A duplicated id (G1.12) must not be returned as its own successor.
      if (segments[i].segmentId === segmentId) continue;
      if (test(segments[i].segmentId)) return segments[i].segmentId;
    }
    return null;
  }

  /** Next segment, in document order, that the progress bar counts as unhandled. */
  function nextUnhandledAfter(moduleData, segmentId) {
    return nextMatching(moduleData, segmentId, function (id) {
      return !isHandled(moduleData, id);
    });
  }

  function displayedEdit(moduleData, segmentId) {
    const e = moduleData.edits && moduleData.edits[segmentId];
    return Array.isArray(e) && e.length > 0 ? e[0] : null;
  }

  function isApprovable(moduleData, segmentId) {
    const d = displayedEdit(moduleData, segmentId);
    return !!d && d.approvable === true;
  }

  /** Next segment whose displayed edit the reader may approve; null `segmentId` starts at the top. */
  function nextApprovableAfter(moduleData, segmentId) {
    return nextMatching(moduleData, segmentId, function (id) {
      return isApprovable(moduleData, id);
    });
  }

  /**
   * One item per shown, non-dirty row whose displayed edit is approvable; a
   * duplicated segment id yields one item. `hiddenCount` counts approvable rows
   * that are not shown.
   * @returns {{items: Array<{editId: number, segmentId: string}>, hiddenCount: number}}
   */
  function reviewBarItems(moduleData, opts) {
    const shown = {};
    ((opts && opts.shownSegmentIds) || []).forEach(function (id) {
      shown[id] = true;
    });
    const dirty = {};
    ((opts && opts.dirtySegmentIds) || []).forEach(function (id) {
      dirty[id] = true;
    });
    const seen = {};
    const items = [];
    let hiddenCount = 0;
    (moduleData.segments || []).forEach(function (s) {
      const id = s.segmentId;
      if (has(seen, id)) return;
      seen[id] = true;
      if (!isApprovable(moduleData, id)) return;
      if (!has(shown, id)) {
        hiddenCount++;
        return;
      }
      if (has(dirty, id)) return;
      items.push({ editId: displayedEdit(moduleData, id).id, segmentId: id });
    });
    return { items: items, hiddenCount: hiddenCount };
  }

  /**
   * The unit approval's request body (spec §8, ruling P14): exactly `{ items }`, each item `{ editId,
   * reviewedEditSha256 }` with the hash key ALWAYS present. `hashFor(editId)` reads the hash from the row as drawn
   * (spec §7); anything but a string is sent as null, which the server decides per item (and refuses), so a missing
   * hash can never drop the key and turn the whole request into a 400.
   * @param {Array<{editId: number}>} items what the bar counts now (reviewBarItems)
   * @param {function(number): (string|null|undefined)} hashFor
   * @returns {{items: Array<{editId: number, reviewedEditSha256: (string|null)}>}}
   */
  function unitApprovalBody(items, hashFor) {
    return {
      items: (items || []).map(function (item) {
        const hash = hashFor(item.editId);
        return { editId: item.editId, reviewedEditSha256: typeof hash === 'string' ? hash : null };
      }),
    };
  }

  /**
   * Ruling P13: whether a unit approval's answer must be followed by a reload of the unit instead of being applied
   * in place. True when the answer has no `unit`, or when an edit it answered for (approved or left out) is on a
   * segment the `unit` does not cover: the server could not place that edit (it was withdrawn after the list
   * opened), so its row would go on showing it. An edit's segment is the one it was sent for; an answered id that
   * was not sent counts as uncovered.
   * @param {Array<{editId: number, segmentId: string}>} items what was sent
   * @param {{approved?: number[], leftOut?: Array<{editId: number, code: string}>, unit?: object}} answer
   * @returns {boolean}
   */
  function unitApprovalNeedsReload(items, answer) {
    if (!answer || !answer.unit) return true;
    const covered = {};
    (Array.isArray(answer.unit.segmentIds) ? answer.unit.segmentIds : []).forEach(function (id) {
      covered[id] = true;
    });
    const segmentOf = {};
    (items || []).forEach(function (item) {
      segmentOf[item.editId] = item.segmentId;
    });
    const answered = (Array.isArray(answer.approved) ? answer.approved : []).concat(
      (Array.isArray(answer.leftOut) ? answer.leftOut : []).map(function (left) {
        return left && left.editId;
      })
    );
    return answered.some(function (editId) {
      return !has(segmentOf, editId) || !has(covered, segmentOf[editId]);
    });
  }

  /**
   * A unit approval's left-out edits counted by code, in the order each code first appears, for the toast: one line
   * per reason, however many edits share it (a unit can leave hundreds out).
   * @param {Array<{editId: number, code: string}>|undefined} leftOut
   * @returns {Array<{code: string, count: number}>}
   */
  function leftOutCounts(leftOut) {
    const out = [];
    const at = {};
    (Array.isArray(leftOut) ? leftOut : []).forEach(function (left) {
      const code = String(left && left.code);
      if (!has(at, code)) {
        at[code] = out.length;
        out.push({ code: code, count: 0 });
      }
      out[at[code]].count++;
    });
    return out;
  }

  /**
   * The segment ids whose entry differs between two per-segment maps (the term data or the repetitions, before and
   * after a background refresh), compared as JSON. A missing map is empty, and a missing entry equals a null one.
   * The editor redraws only these rows, never the table: a full render would close a pane just opened and apply
   * the filters to rows updated in place (plan ruling 5).
   * @param {object|null} before
   * @param {object|null} after
   * @returns {string[]}
   */
  function changedIds(before, after) {
    const a = before && typeof before === 'object' ? before : {};
    const b = after && typeof after === 'object' ? after : {};
    const seen = {};
    const out = [];
    Object.keys(a)
      .concat(Object.keys(b))
      .forEach(function (id) {
        if (has(seen, id)) return;
        seen[id] = true;
        const was = JSON.stringify(has(a, id) ? a[id] : null);
        const now = JSON.stringify(has(b, id) ? b[id] : null);
        if (was !== now) out.push(id);
      });
    return out;
  }

  const api = {
    applyUnitPayload: applyUnitPayload,
    isHandled: isHandled,
    nextUnhandledAfter: nextUnhandledAfter,
    nextApprovableAfter: nextApprovableAfter,
    reviewBarItems: reviewBarItems,
    unitApprovalBody: unitApprovalBody,
    unitApprovalNeedsReload: unitApprovalNeedsReload,
    leftOutCounts: leftOutCounts,
    changedIds: changedIds,
  };
  if (typeof root !== 'undefined') root.unitRows = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * chapter-status.js — the one rule for a chapter's status badge (§C305 slice 1).
 *
 * The chapter card in books.html drew its badge with this arithmetic; it is
 * moved here unchanged so every place that shows a chapter status can call one
 * function. Classic dual-loadable script (browser global + CommonJS), the idiom
 * of segment-save-state.js.
 */
(function (root) {
  'use strict';

  /** The badge words. Frozen: the three states and their Icelandic labels. */
  const CHAPTER_STATUS_TEXT = Object.freeze({
    complete: 'Klárt',
    'in-progress': 'Í vinnslu',
    'not-started': 'Ekki byrjað',
  });

  /**
   * The status of one chapter, from one element of `/api/admin/books/:slug`'s
   * `chapters`. A missing count reads as 0. `state` is also the CSS modifier
   * class of `.chapter-card-badge`.
   *
   * @param {{progress: object, hasFaithful?: number, pipelineProgress?: {pct?: number}}|null|undefined} ch
   * @returns {null|{completed: number, inProgress: number, notStarted: number, pctComplete: number, pctInProgress: number, state: 'complete'|'in-progress'|'not-started', text: string}}
   *   null when `ch` or `ch.progress` is missing: no made-up status.
   */
  function chapterProgress(ch) {
    if (!ch || !ch.progress) return null;
    const total = ch.progress.total;
    const dbCompleted = (ch.progress.published || 0) + (ch.progress.reviewApproved || 0);
    const completed = Math.max(dbCompleted, ch.hasFaithful || 0);
    const inProgress =
      (ch.progress.inReview || 0) + (ch.progress.inMT || 0) + (ch.progress.inLocalization || 0);
    const notStarted = Math.max(0, total - completed - inProgress);
    let pctComplete = total > 0 ? Math.round((completed / total) * 100) : 0;
    const pctInProgress = total > 0 ? Math.round((inProgress / total) * 100) : 0;

    // When DB shows zero progress, fall back to filesystem-based pipeline progress
    const pp = ch.pipelineProgress;
    const usePipeline = completed + inProgress === 0 && pp && pp.pct > 0;
    if (usePipeline) {
      pctComplete = pp.pct;
    }

    let state;
    if (pctComplete === 100) state = 'complete';
    else if (pctComplete > 0 || completed + inProgress > 0) state = 'in-progress';
    else state = 'not-started';

    return {
      completed: completed,
      inProgress: inProgress,
      notStarted: notStarted,
      pctComplete: pctComplete,
      pctInProgress: pctInProgress,
      state: state,
      text: CHAPTER_STATUS_TEXT[state],
    };
  }

  const api = {
    chapterProgress: chapterProgress,
    CHAPTER_STATUS_TEXT: CHAPTER_STATUS_TEXT,
  };
  if (typeof root !== 'undefined') root.chapterStatus = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

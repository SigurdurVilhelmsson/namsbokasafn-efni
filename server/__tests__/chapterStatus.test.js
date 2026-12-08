// server/__tests__/chapterStatus.test.js
//
// The chapter card's status rule (§C305 slice 1). The rule lives in a classic
// dual-loadable script, so it is required through createRequire, the idiom of
// importConcepts.test.js: Vitest itself cannot be require()d.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chapterProgress, CHAPTER_STATUS_TEXT } = require('../public/js/chapter-status.js');

const ch = (progress, extra = {}) => ({
  progress: { total: 4, ...progress },
  hasFaithful: 0,
  pipelineProgress: { pct: 0 },
  ...extra,
});

describe('chapterProgress', () => {
  it("the 2026-12-08 record's case: pipeline progress, no faithful file, no DB counts → in progress", () => {
    expect(chapterProgress(ch({}, { pipelineProgress: { pct: 43 } }))).toMatchObject({
      state: 'in-progress',
      text: 'Í vinnslu',
      pctComplete: 43,
    });
  });
  it('nonzero DB counts keep the pipeline fallback off: pctComplete stays 0', () => {
    const r = chapterProgress(ch({ inReview: 1 }, { pipelineProgress: { pct: 100 } }));
    expect(r.pctComplete).toBe(0);
  });

  it('nonzero DB counts keep the pipeline fallback off: the state is in progress, not complete', () => {
    const r = chapterProgress(ch({ inReview: 1 }, { pipelineProgress: { pct: 100 } }));
    expect(r.state).toBe('in-progress');
  });

  it('all sections approved or published → complete at 100', () => {
    expect(chapterProgress(ch({ total: 5, published: 2, reviewApproved: 3 }))).toMatchObject({
      state: 'complete',
      text: 'Klárt',
      pctComplete: 100,
    });
  });
  it('faithful files count as completed when the DB counts fewer', () => {
    expect(chapterProgress(ch({ total: 5 }, { hasFaithful: 5 })).state).toBe('complete');
  });
  it('nothing anywhere → not started, every section waiting', () => {
    expect(chapterProgress(ch({}))).toMatchObject({
      state: 'not-started',
      text: 'Ekki byrjað',
      notStarted: 4,
    });
  });
  it('a chapter with no sections reads 0 %, not NaN', () => {
    expect(chapterProgress(ch({ total: 0 })).pctComplete).toBe(0);
  });
  it('in progress sums review, MT and localization; waiting never goes negative', () => {
    expect(
      chapterProgress(ch({ total: 2, inReview: 1, inMT: 1, inLocalization: 1 }))
    ).toMatchObject({ inProgress: 3, notStarted: 0 });
  });
  it.each([undefined, null, {}])('no chapter object (%o) → null, never a made-up status', (x) => {
    expect(chapterProgress(x)).toBeNull();
  });
  it("the three words are the card's", () => {
    expect(CHAPTER_STATUS_TEXT).toEqual({
      complete: 'Klárt',
      'in-progress': 'Í vinnslu',
      'not-started': 'Ekki byrjað',
    });
  });
});

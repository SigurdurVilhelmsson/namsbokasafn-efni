import { describe, it, expect } from 'vitest';
import { applyMathLabelSubstitution } from '../cnxml-inject.js';
import { buildResolver } from '../lib/math-label-substitute.js';
import { SHORT_LABEL_MAX } from '../lib/math-label-inventory.js';

// `reaction` is longer than SHORT_LABEL_MAX, so these tests do not depend on which short labels
// are ruled localizable. Until 2026-12-05 they used `rate`, which localizes only because
// LOCALIZABLE_SHORT_LABELS lists it, a ruling, provisional like every other (§C295).
describe('fixtures', () => {
  it('PRECONDITION: the label is longer than SHORT_LABEL_MAX', () => {
    expect([...'reaction'].length).toBeGreaterThan(SHORT_LABEL_MAX);
  });
});

describe('applyMathLabelSubstitution', () => {
  const resolve = buildResolver({ overlay: { reaction: 'hvarf' }, glossaryMap: new Map() });

  it('mutates eq.mathml in place and counts changed equations', () => {
    const equations = {
      'math-1': { mathml: '<m:math><m:mi>reaction</m:mi></m:math>' },
      'math-2': { mathml: '<m:math><m:mtext>14.82 g carbon</m:mtext></m:math>' },
    };
    const report = applyMathLabelSubstitution(equations, resolve);
    expect(equations['math-1'].mathml).toBe('<m:math><m:mi>hvarf</m:mi></m:math>');
    expect(equations['math-2'].mathml).toBe('<m:math><m:mtext>14.82 g carbon</m:mtext></m:math>');
    expect(report.modulesSubstituted).toBe(1);
  });

  it('tolerates equations without a mathml string', () => {
    const equations = { 'math-1': {}, 'math-2': null };
    expect(() => applyMathLabelSubstitution(equations, resolve)).not.toThrow();
  });
});

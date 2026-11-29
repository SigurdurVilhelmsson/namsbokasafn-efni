// server/__tests__/assignGateView.test.js
//
// The assign-gate model's trace viewer (server/verification/assign-gate/view.mjs) names each step in
// plain words. Since B-8 a chapter's owner may be an editor or a head editor (OWNER_ROLES), so the
// consent steps name the role of the user who acted, read from the trace's own state.
import { describe, it, expect } from 'vitest';
import { step } from '../verification/assign-gate/view.mjs';

const state = (role, consent) => ({
  role: { u1: role, u2: 'admin' },
  consent: { u1: consent, u2: 'none' },
});

describe('assign-gate view: consent steps name who acted', () => {
  it('a head editor recording a decision is named as one', () =>
    expect(step('RecordDecision', state('head', 'none'), state('head', 'declined'))).toBe(
      'a head editor records a consent decision'
    ));

  it('control: an editor recording a decision is named as an editor', () =>
    expect(step('RecordDecision', state('editor', 'none'), state('editor', 'consented'))).toBe(
      'an editor records a consent decision'
    ));

  it('a head editor withdrawing is named as one', () =>
    expect(step('Withdraw', state('head', 'consented'), state('head', 'withdrawn'))).toBe(
      'a head editor withdraws consent'
    ));
});

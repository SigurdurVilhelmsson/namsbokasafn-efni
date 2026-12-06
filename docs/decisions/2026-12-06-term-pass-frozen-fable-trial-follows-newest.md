# Decision: The AI term pass stays frozen on the 2026-11-02 ruling set; the Fable trial follows the newest set

- **Date:** 2026-12-06
- **Status:** Accepted
- **Context owners:** [USER], answering P2 (6d) of the register's 2026-12-05 ⏸ entry
- **Supersedes:** none
- **Related:** `docs/decisions/2026-11-01-ai-term-pass-prompt-freeze.md`;
  `docs/decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md`;
  `docs/decisions/2026-11-24-editors-start-from-fable-text.md`;
  `docs/audit/2026-12-05-chemistry-rulings-reversibility-audit.md` (blocker 6);
  register §C295 in `docs/plans/2026-07-21-post-item17-followup-campaign.md`

> **FROZEN EVIDENCE — banner-dated 2026-12-06.** This record is *evidence*, never status.
> It describes what was decided on that date and why. **If it disagrees with the active
> register in `docs/plans/`, the register wins** — this file is dated, the register is live.
> Do not sync it, do not update it, do not edit it. Supersede it instead.

## Question

Two places in the code each name "the" ruling set, and they name different files:

- `DEFAULT_RULING_SET` in `tools/ai-review/term-pass.js` names
  `experiments/terminology-consistency/results/2026-11-02/ruling-set-2026-11-02.json`;
- `RULING_SET_PATH` in `experiments/fable-editor-trial/lib.mjs` names
  `experiments/terminology-consistency/results/2026-12-05/ruling-set-2026-12-05.json`.

The 2026-12-05 record makes every chemistry wording ruling provisional and reversible, so a
reversal must reach every store that carries the ruling. §C295's audit (blocker 6) found that
two "current" pointers leave it unclear which one a reversal has to reach. Should they be made
to agree?

## Decision

**No: keep both.** The term pass stays frozen on the 2026-11-02 set, as the 2026-11-01 record
froze it. The Fable trial follows the newest compiled set. That newest set is to be named in one place, which other checks read
instead of each writing the path again (the first such reader is the house-style agreement test
that answers §C295's (6a)).

## Reasoning

### The term pass's set is a research input, not the current rulings

The 2026-11-01 record froze the term pass's prompt and ruling set so that the full run can be
reproduced from the inputs it used, and `tools/__tests__/ai-review-frozen-inputs.test.js` pins
the set's sha256 (`0aa33690…`). Moving the pointer would change what a re-run sends and what it
costs. The project is also a research evaluation (CLAUDE.md § *Purpose*), which needs each run
reconstructible from its own inputs. A difference between this set and the newest one is a
dated input, not a stale ruling.

### The Fable trial's set is where a reversal has to land

Chemistry's editors are served the Fable layer (2026-11-24 record), and the preview publishes it
(2026-12-04 record). The 2026-12-05 set exists because §C292 re-requests Fable titles under the
newest rulings. By the 2026-12-05 record a reversal is a new superseding entry, never an edit:
here that is a new amendments file and a new compiled set, and then the one pointer moves.

### Checked against the tree (`main` at `bd883deed`, 2026-12-06)

- Both pointers hold the values above.
- `amendments-2026-12-05.json` holds three `add` operations, all titles: *Solutions and
  Colloids*, *Lattice Structures in Crystalline Solids*, and *Occurrence, Preparation, and
  Properties of the Noble Gases*.
- `RULING_SET_PATH` is read by the trial's `lib.mjs` and `run-trial.mjs`, and by tests of the
  trial, the Fable re-request, Fable promotion and the term pass.
- `tools/promote-fable-layer.js` loads no ruling set of its own: it records the set each Fable run
  used, from that run's record (`seg.run.rulingSet ?? seg.trial.rulingSet`).
- ⚠️ **The name is no guide to which set is meant:** `tools/__tests__/helpers/term-pass-fixture.js`
  exports its own `RULING_SET_PATH`, which is `DEFAULT_RULING_SET`, the frozen 2026-11-02 set.
  Which tests import that one was not checked.

## Consequences

- A term-pass re-run sends the 2026-11-02 rulings, including any value a later ruling has
  reversed. Unfreezing it takes a new decision record and new hash pins, by the 2026-11-01
  record's own rule.
- A reversal reaches the Fable trial through a new amendments file, a new compiled set and a
  move of the one pointer.
- This forecloses a check that demands the two pointers agree, and any reading of the term
  pass's set as the current rulings.
- Follow-up work, tracked in the register (§C295): the one named pointer, and the (6a) test that
  reads it.

## Alternatives considered

1. **Unfreeze the term pass onto the newest set** (option (ii)): rejected. It changes what a
   term-pass re-run sends and costs, it ends the frozen research input, and it would need a new
   record and new hash pins.
2. **Leave the two pointers as they are, unrecorded**: rejected. The audit found exactly that
   ambiguity, and a reader cannot tell a deliberate difference from a forgotten one.

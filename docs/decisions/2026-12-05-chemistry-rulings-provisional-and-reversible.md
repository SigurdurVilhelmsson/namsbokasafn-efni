# Decision: chemistry's wording rulings are provisional pending human review, and every one must stay reversible

- **Date:** 2026-12-05
- **Status:** Accepted
- **Context owners:** [USER] (the ruling and its four answers, in chat on 2026-12-05) + pipeline (the record, and
  the lock-in found the same day that prompted the audit question)
- **Supersedes:** none. It qualifies, without editing them, the records listed under *Earlier records* below.
- **Related:** `docs/superpowers/specs/2026-12-05-c292-fable-segment-rerequest-design.md` (§5.5, where the lock-in
  was found); `docs/decisions/2026-11-28-one-sign-off-per-unit-head-editors-own-terms.md` (head editors decide
  terminology, reversibly); the active register `docs/plans/2026-07-21-post-item17-followup-campaign.md`

> **FROZEN EVIDENCE — banner-dated 2026-12-05.** This record is *evidence*, never status.
> It describes what was decided on that date and why. **If it disagrees with the active
> register in `docs/plans/`, the register wins** — this file is dated, the register is live.
> Do not sync it, do not update it, do not edit it. Supersede it instead.

## Question

The chemistry book (*Efnafræði*, `efnafraedi-2e`) has not yet had its human review. Over the autumn [USER] ruled on
much of its Icelandic wording: terms, chapter and section titles, equation labels, figure text. The code, data and
docs now carry those rulings into requests, gates, tests and served text. Are those rulings final? If they are not,
how must the project hold them so that a later change stays possible? What was at stake: a mechanism that treats a
ruling as settled can make the ruling hard or impossible to reverse, without anyone deciding that it should be.

## Decision

**Every ruling [USER] has made on chemistry's Icelandic wording is provisional: [USER]'s best judgment at the time,
pending human review and discussion.** Any of them may be reversed during that review. They may also be reversed
after it, if the wider audience (the Icelandic Chemical Society, other teachers and chemists) makes solid arguments
for a change. **Nothing may be designed or built so that such a ruling becomes locked in.** Each must be changeable in
one clearly documented place, a change must not rewrite history, and the tests must still pass after one.

[USER]'s four answers (2026-12-05) settle the shape:

1. **Scope: four kinds of ruling,** for chemistry:
   - terminology rulings (the compiled ruling sets, the book glossary layer, house-style terms);
   - chapter and section titles;
   - math and equation labels;
   - figure text and localizations.
2. **The provisional status lives as a field in the data** the code reads, one per ruling, defaulting to
   provisional, so that review can settle rulings one at a time and a test can check that every ruling carries one.
3. **Existing code and docs are audited first, and the report comes before any change.** The one exception is the
   §C292 replace step, which is fixed on its branch either way (see *Reasoning*).
4. **A reversal is recorded as a new superseding entry,** never as an edit to the old one. That means a new dated
   record in `docs/decisions/` whose `Supersedes:` names the old record, and in the data a new append-only input
   (for a ruling set, a new amendments file) rather than an edit to an old one.

## Reasoning

### The rulings are one person's judgment, made before review

The project's quality claim rests on human review (`README.md`; CLAUDE.md § *Human Review Required*). The rulings
were made to get the machine text and the AI layer onto a sensible footing before editors work. They were never meant
to pre-empt the review. A ruling that the machinery treats as final would turn a working choice into a settled one
without anyone deciding so.

### Reversal has to stay possible after review, not only during it

Terminology and titles are read by a wider community than the editors. If that community makes a solid case after
review, the project must be able to act on it. So reversibility is a property of the design, not a phase that ends.

### Why a field in the data, and why one per ruling

- CLAUDE.md § *One source of truth* puts an enforceable value in the file the code reads, with a test. Docs alone are
  checked by nothing.
- One field per ruling lets review settle rulings one at a time. A single book-wide setting could not say "this one
  is reviewed, that one is not".
- **A constraint the design must meet, not yet built:** several stores are byte-pinned. Compiled ruling sets are
  pinned by tests and named in run records, and `-fable.json` files and `layer-sources.json` are hashed by the study
  freeze manifest. A field written into any of those moves a pinned byte or forces a re-cut. Where the field lives
  (a sidecar keyed on ruling id is the candidate) is for the audit to propose and [USER] to approve.

### Why superseding entries, not edits

- Decision records here are append-only (`/decision-record`; CLAUDE.md § *One source of truth*). An edit would erase
  the reason a ruling was once made, which a reversal's own reviewers will want to read.
- The research design keeps its layers apart for comparison (CLAUDE.md § *Purpose*): the pure MT is never
  overwritten, the AI layer changes only through new recorded runs, and the editors' work is its own layer. A reversal
  that destroyed an earlier layer would also destroy the comparison.
- The data side already works this way for ruling sets: `tools/ai-review/compile-ruling-set.js` takes `add`,
  `remove`, `retarget` and `forms` operations from append-only amendments files (checked against the tree on
  2026-12-05).

### What prompted the question: two lock-ins found on the day

Both are in the §C292 branch (`fix/c292-fable-title-rerequest`), as built on 2026-12-05 and checked against its
commits:

- **The replace step allowed one change only.** `tools/promote-fable-layer.js` (at `a80d3ba3e`) replaced a unit's
  Fable files only when they were exactly the chapter run's own build. Once a re-requested title had landed, a second
  change (a reversed title in a new re-request) and a return to the chapter run's text were both refused.
- **A test pinned the ruled wording as current truth.** `tools/__tests__/fable-segment-rerequest.test.js` hard-coded
  the three ruled titles and the dated ruling set, so the first reversal would have turned it red.

### Earlier records: qualified here, not edited

Under the append-only rule, the records that hold chemistry wording rulings keep their text and their `Status:` line.
This record qualifies each of them: the rulings they record are provisional in the sense above. Those checked on
2026-12-05 by their titles:

- `docs/decisions/2026-09-21-chemistry-terminology-rulings.md`
- `docs/decisions/2026-09-23-bond-terms-singular-tengi.md`
- `docs/decisions/2026-09-26-pre-editor-pivot-translation-rulings.md` (its title repairs)
- `docs/decisions/2026-09-27-chemistry-terms-and-titles-ruling-sheet.md`
- `docs/decisions/2026-10-09-equation-label-rulings-c160.md`
- `docs/decisions/2026-10-11-chemistry-finish-preparation-answers.md` and
  `docs/decisions/2026-10-11-chemistry-finish-prep-follow-up-answers.md` (their wording rulings)
- `docs/decisions/2026-10-29-glossary-ruling-conflicts-resolved.md`
- `docs/decisions/2026-11-08-h3-four-form-rulings-chemistry.md`
- `docs/decisions/2026-09-15-figure-label-mt-joined-and-per-label.md` (figure wording)

This list is not claimed to be complete. The audit names every record and data store that holds such a ruling.

## Consequences

- **Every new mechanism that carries a chemistry wording ruling must let the value change later,** in one documented
  place, with history kept. A gate may enforce the ruling in force, but must not make it the last one possible.
- **Tests may pin a frozen, dated artifact** (a compiled ruling set of a given date, for example). They must not pin a
  ruled value as the current truth in a way that a correct reversal would turn red.
- **No reversal destroys a layer or the reason behind an earlier ruling.** Earlier values, competing alternatives and
  their reasons stay recoverable.
- **Where a reversal lands depends on the layer and the unit's state,** and that is not settled here:
  - the pure MT is never touched;
  - the Fable layer changes only through a new recorded run, and for a study unit that is a re-cut, which is
    [USER]'s decision;
  - once editors have opened a unit, a reversed term may belong in the editors' layer instead.
  The audit is to map this per layer, with who approves each.
- **The durable form of the rule belongs in CLAUDE.md.** It is proposed to [USER], not written here.
- **Follow-up work is tracked in the active register, not here:** the audit and its report, the status field's design
  and build, and the CLAUDE.md wording.

## Alternatives considered

1. **Only terms and chapter titles provisional.** Rejected by [USER]: equation labels, figure text and localizations
   are wording rulings of the same kind.
2. **One book-level setting** ("all chemistry rulings provisional until review closes"). Simpler, but it cannot mark
   one ruling reviewed while others stay open. Not chosen.
3. **Docs only.** Cheapest, but nothing checks it, and a marker no test reads drifts. Not chosen.
4. **Apply the constraint only to new work.** Rejected: the day's own build already held two lock-ins, so existing
   code may hold more. Audit first, report before changing.
5. **Record a reversal by editing the existing record.** Rejected: it breaks the append-only rule and erases why the
   earlier ruling was made.

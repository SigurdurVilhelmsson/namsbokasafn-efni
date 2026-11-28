# Decision: one sign-off per unit by a head editor who is not its owner; head editors decide terminology alone, reversibly

- **Date:** 2026-11-28
- **Status:** Accepted
- **Context owners:** [USER] (project lead), on Claude's laid-out options
- **Supersedes:** none. It adapts the Skerfur plan's SD4 (b) without replacing the plan's row (see the plan's dated note).
- **Related:**
  - `docs/plans/2026-10-23-skerfur-development-plan.md`: SD4, SD5, SD8, SD12; §3.1 "Conditional on SD4 (b)"; §4.1 B1;
    §4.3 B3
  - `docs/superpowers/specs/2026-11-19-book-glossary-layer-design.md` (the book glossary layer)
  - `docs/decisions/2026-11-24-editors-start-from-fable-text.md` (what the editor is served)
  - the active register in `docs/plans/` (the follow-up work)

> **FROZEN EVIDENCE — banner-dated 2026-11-28.** This record is *evidence*, never status.
> It describes what was decided on that date and why. **If it disagrees with the active
> register in `docs/plans/`, the register wins** — this file is dated, the register is live.
> Do not sync it, do not update it, do not edit it. Supersede it instead.

## Question

Which editing and approval workflow does the chemistry project use for its whole duration?

It must meet several requirements:
- The follow-on grant's deliverables: B1's approved final text per unit; the human-verified count (SD5); the module completion
  rule (SD8); B3's propagation of term decisions, confirmed by the chemistry society's terminology committee.
- It must put **consistent terminology first**.
- Changes and corrections must stay easy, and must propagate through the translated text when revised.
- It must fit inside a funded editing budget the review judged short.

It is fixed now because B1 measures the editing task. A workflow changed after the first unit opens is a confound in
the data (plan §1 point 1; the G1.21 row).

At stake: too heavy a process spends editing hours on review, and the plan's own SD4 analysis warned that per-segment
approval makes a head editor "a click on every edited segment of 134 units". Too light a process makes "reviewed" a
claim one person's reading cannot carry.

## Decision

**Option 1: one sign-off per unit.**
- Each chapter has one editor, its owner. Head editors also own chapters.
- The owner edits or accepts every segment, then marks the unit done.
- A **head editor who is not the owner** reviews that unit's **edited** segments as one list. They approve them
  together and send back only those that need work. Segments the owner accepted unchanged are not reviewed again: an
  acceptance already means a human read the segment (SD5).
- A head editor's own unit is signed off by another head editor, so a book that runs this workflow needs at least two.

**Terminology belongs to the head editors, and one head editor's decision is enough.** It is made in the book glossary
layer, whose history makes every decision reversible. B3 propagates it to every occurrence in its inflected form, with
the head editor approving each occurrence. The terminology committee confirms decisions in batches, as the contract
says. Editors raise term questions; they do not change the book glossary.

**Corrections later** use the same paths: a segment is re-edited and signed off; a term change goes through the book
glossary and propagates.

## Reasoning

### Trust plus reversibility, not more approvers
[USER] (2026-11-28): a head editor should be trusted to make a decision, as long as it can be reverted later. Many
chemistry terms have no official Icelandic translation, and debate is expected among the editors and in the Icelandic
chemistry community as the work proceeds. A two-person rule for every term decision would slow exactly the decisions
most likely to be revisited.

Reversal is already built:
- the book glossary layer records every change in its history (`book_glossary_change`; spec linked above);
- B3 rewrites the inflected forms when a decision changes.

So a wrong call costs one more decision, not a hunt through the book.

### One independent check per change is the minimum that makes "reviewed" honest
Every edited segment is still read by someone other than its author before it counts as approved. That keeps the
published credit and the final report's "human-verified" claim true. Segments accepted as served are not re-read:
reading them was the acceptance.

### The budget decides the review depth
The funded editing hours, plus the expected unpaid ones, fall below the review's estimate of what the book needs. The
hours are in the private funding companion, not here. Per-segment approval spends head-editor time on a decision per
edit. Reviewing only changed segments, as one list per unit, keeps the check while cutting its cost.

### It is SD4 (b) adapted, not reversed
SD4 chose (b): the editors review each other's work as head editors, with self-approval refused. Option 1 keeps
self-approval refused and keeps independent review. It changes two things:
- **who reviews:** the head editors, of every unit, rather than every editor reviewing the others;
- **the review's unit:** one list per unit rather than one approval per edit.

The plan listed "bulk approve per module from its diff list" as a dated intervention after the first unit (§3.1).
Option 1 makes it part of the task from the first unit, so the measured task never changes mid-study.

Checked against the tree on 2026-11-28:
- self-approval is permitted today (`server/services/segmentEditorService.js`, `approveEdit`'s comment);
- a chapter has exactly one assignee (`server/services/userService.js`, `setChapterAssignee`);
- head editors and admins skip the chapter check (`requireBookAccess`, noted at `hasChapterAccess`);
- no unit-level bulk approval exists.

## Consequences

- **Commits the project to these build items before approvals begin** (tracked in the register, not here):
  - a per-book refusal of self-approval that covers admins too. The SD4 condition stands;
  - the unit review list: a head editor approves a unit's edited segments together and sends individual segments
    back. It is in the editing task from the first unit;
  - G1.21's in-place row update, which now includes the review actions.
- **Head editors stay trusted to edit anywhere in their book.** The chapter check still exempts them, and this record
  does not change that.
- SD4 (b)'s condition **"approval rights without pipeline or publication rights"** no longer serves its purpose. It
  existed so editors who are not head editors could approve, and under Option 1 only head editors approve. Whether
  head editors keep pipeline and publication rights is not decided here.
- **B1:** a unit's approved final text is its text after the head editor's sign-off. G1.3 tells review time apart from
  editing time by ownership, as the plan specifies.
- **B3 and the committee are unchanged.** The committee's confirmation stays the external check on terminology.
- **Forecloses:**
  - two approvals of an edit;
  - a two-person rule for term decisions;
  - self-finalisation by the owner.

  Reversing to any of them after the first unit opens would be a dated protocol event in B1's data, as any change to
  the measured task is.

## Alternatives considered

1. **The owner finalises, and head editors spot-check a sample** — fewest review hours. Rejected: it reverses SD4,
   whose (c) "self-approval" was rejected, and "reviewed" would rest on one person's reading. The credit and the final
   report would have to say so.
2. **Every edit approved one at a time by a head editor (the code's flow today)** — most control. Rejected: the most
   head-editor time and clicks, which the SD4 analysis already ruled out at this team size and budget.
3. **Two approvals of every edit, or of every term decision** ([USER]'s first idea, withdrawn on 2026-11-28 as too
   cumbersome) — rejected for the reasons above. With only two head editors, an author's edit can have only one
   independent approver in any case.

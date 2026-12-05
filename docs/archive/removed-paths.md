# Removed paths

Every file removed by the simplification clean-up, with the commit it last existed at, so any of
them can be restored exactly:

```bash
git checkout <last existed at> -- <path>
```

**Append-only.** Add rows; never edit or delete one. The last column may be re-pointed when a record
it cites moves (for example into the block archive); nothing else in a row changes ([USER], 2026-12-05).
Each removal is authorised by a FINISHED ruling in
[`docs/audit/2026-11-29-simplification-sorting-list.md`](../audit/2026-11-29-simplification-sorting-list.md),
and nothing else may authorise one.

**Frozen documents may still link a removed path.** A banner-frozen document is evidence and is never
edited, so its links stay as written; this file is how such a link is followed. References from live
code, tests, config, CLAUDE.md or unfrozen documents are fixed in the same change as the removal.

## 2026-12-03 — experiments group

| Removed path | Last existed at | Last changed in | Ruling | Still cited by (frozen) |
|---|---|---|---|---|
| `experiments/c16-legacy-audit/README.md` | `4fa38cf367817db00ea0d4afbfaf705329acb8be` | `f72b702db` (2026-08-07) | §1, FINISHED (round 2, 2026-12-03) | `docs/audit/2026-08-07-c16-partially-live-legacy-audit.md` |
| `experiments/c16-legacy-audit/audit-guard-firings.mjs` | `4fa38cf367817db00ea0d4afbfaf705329acb8be` | `f72b702db` (2026-08-07) | §1, FINISHED (round 2, 2026-12-03) | `docs/audit/2026-08-07-c16-partially-live-legacy-audit.md` |
| `experiments/c16-legacy-audit/audit-guard-flip.mjs` | `4fa38cf367817db00ea0d4afbfaf705329acb8be` | `f72b702db` (2026-08-07) | §1, FINISHED (round 2, 2026-12-03) | `docs/audit/2026-08-07-c16-partially-live-legacy-audit.md` |

- **What it was:** the measurement harness behind the frozen C16 audit. It ran inject's real
  `reverseInlineMarkup` twice, as shipped and with the `hasApiMarkers` guard forced, and diffed the
  output. The audit itself stays where it is.
- **Why it went:** the scripts no longer ran. They patch the guard's multi-line shape, which became a
  single line on 2026-11-21 (§C248). Run on 2026-12-03, `audit-guard-firings.mjs` stopped with "PATCH
  TARGET NOT FOUND"; `audit-guard-flip.mjs` looks for the same pattern.
  Restoring them means updating that patch pattern before they can measure anything.
- **Restore the whole folder:** `git checkout 4fa38cf36 -- experiments/c16-legacy-audit`
- **Live reference fixed in the same change:** the comment above the C16 (a′) tests in
  `tools/__tests__/cnxml-inject.test.js` now gives that restore command instead of the folder path.
- **Register:** this removal changed no register entry.

## 2026-12-03 — unused tools group (§3)

Four of the seven §3 tools ruled FINISHED were removed. [USER] re-ruled the other three
(`audit-equation-notation.js`, `audit-equation-text.js`, `apply-glossary-supplement.js`) KEEP when
the removal check found a live use of each; the sorting list's §3 notes say what it was.

**Scope rule widened for this step ([USER], 2026-12-03):** evidence JSON, which cannot carry a banner,
counts as frozen. Unbannered dated plans, specs, audits and handoffs, and closed register entries,
that mention a tool only as history count as history. Neither blocks a removal, and both are listed
below. A live instruction to run a removed tool still blocks.

| Removed path | Last existed at | Last changed in | Ruling | Still cited by (frozen, history or evidence JSON) |
|---|---|---|---|---|
| `tools/repair-invented-markers.js` | `2b451662500c072a94a078792a758e31b9e983d4` | `8f04a5f8e` (2026-09-02) | §3, FINISHED (2026-12-03) | the superseded 2026-09-02 RESUME block, now in [the archive](../history/2026-12-05-register-superseded-resume-blocks.md#g3-9183); `experiments/figure-text-translation/evidence/2026-10-01-c40-design/facts.json` |
| `tools/__tests__/repair-invented-markers.test.js` | `2b451662500c072a94a078792a758e31b9e983d4` | `6b4572c09` (2026-11-19) | its tool's ruling | — |
| `tools/test-glossary-comparison.js` | `2b451662500c072a94a078792a758e31b9e983d4` | `b0bf3fbd9` (2026-03-19) | §3, FINISHED (2026-12-03) | `docs/superpowers/plans/2026-07-27-c14-glossary-export-runner.md` |
| `tools/normalize-svg-dimensions.js` | `2b451662500c072a94a078792a758e31b9e983d4` | `b94b6c58e` (2026-06-26) | §3, FINISHED (round 2, 2026-12-03) | `docs/plans/2026-06-26-render-null-byte-handoff.md`; `experiments/figure-text-translation/evidence/2026-09-17-c6b-build/reports/{final-review,spec-review}/review.json`; `experiments/figure-text-translation/evidence/2026-10-01-c40-design/facts.json` |
| `tools/__tests__/normalize-svg-dimensions.test.js` | `2b451662500c072a94a078792a758e31b9e983d4` | `b94b6c58e` (2026-06-26) | its tool's ruling | — |
| `tools/auto-insert-placeholders.js` | `2b451662500c072a94a078792a758e31b9e983d4` | `f51b88136` (2026-08-27) | §3, FINISHED (round 2, 2026-12-03) | `docs/audit/2026-06-10-security-quality-review.md`; `docs/audit/2026-06-28-audit-findings.json`; `docs/plans/2026-06-10-remediation-roadmap.md`; `docs/plans/2026-06-29-audit14-seg-markers-unification-{design,plan}.md`; `docs/plans/2026-07-07-byte-perfect-efnafraedi-roadmap.md`; `docs/plans/2026-08-25-plan-b-execution-handoff.md`; `docs/superpowers/specs/2026-07-08-chem-techdebt-sweep-design.md`; `test-results/g112-duplicate-ids-2026-11-12/{VERIFICATION,build-rulings}.md`; the register's §C82 L65, L85, L86 and L87 |

- **Why they went:**
  - `repair-invented-markers.js` writes into `02-mt-output/`, which the 2026-11-05 ruling (no hand
    repairs to pure MT) forbids.
  - `test-glossary-comparison.js` was a March glossary-arm experiment.
  - `normalize-svg-dimensions.js` is needed by neither the figure pipeline nor vefur, and running
    it would undo the §C162 print-size ruling.
  - `auto-insert-placeholders.js` is no longer needed: the API keeps the placeholders, and run on
    faithful files the tool would change editors' text outside the editor.
  - The round-2 answers with the evidence behind them are on the rulings page.
- **Restore any one of them:** `git checkout 2b4516625 -- <path>`.
- **Live references fixed in the same change:**
  - a comment in `.env.example` no longer lists `test-glossary-comparison.js` as a reader of
    `MALSTADUR_API_KEY`;
  - a comment in `tools/__tests__/api-translate-glossary-skip.test.js` now says the tool was removed;
  - `tools/__tests__/chapter-zero-cli-guards.test.js` lost its six `auto-insert-placeholders` tests
    and gained a dated note. Restore the file as it was with `git checkout 2b4516625 --
    tools/__tests__/chapter-zero-cli-guards.test.js`;
  - `docs/_generated/tools.md` was regenerated by `npm run docs:generate` (56 → 52 tools).
- **Register:** one line under §C82 L87, whose findings ①, ③, ⑤ and the `auto-insert` half of ②
  were about the removed tool.

## 2026-12-04 — server scripts group (§2a)

Twelve of the fifteen §2a scripts ruled FINISHED were removed: the August 2026 measurements,
benchmarks and acceptance gates of the §C36 concept-model work and the C24 matcher. [USER]
re-ruled the other three when the removal check found a live use of each: `bench-c24.js` and
`bench-resolve.js` to SKERFUR (open register item §C238), and `read-term-resolutions.js` to KEEP
(the method of the KEEP experiment `terminology-consistency`). The sorting list's §2a notes say
what each use was.

The scope rule is the one widened on 2026-12-03 (the tools group, above). Here, too, the five
`test-results/` notes count as frozen: each says at its top that it is dated evidence, not status.

| Removed path | Last existed at | Last changed in | Ruling | Still cited by (frozen, history or evidence JSON) |
|---|---|---|---|---|
| `server/scripts/b4b-contamination.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `218227f65` (2026-08-10) | §2a, FINISHED (2026-12-03) | `test-results/b4b-matcher-cutover-2026-08.md` |
| `server/scripts/b4b-control.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `218227f65` (2026-08-10) | §2a, FINISHED (2026-12-03) | `test-results/b4b-matcher-cutover-2026-08.md` |
| `server/scripts/b4b-measure.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `218227f65` (2026-08-10) | §2a, FINISHED (2026-12-03) | `test-results/b4b-matcher-cutover-2026-08.md` |
| `server/scripts/b4b-measure2.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `218227f65` (2026-08-10) | §2a, FINISHED (2026-12-03) | `test-results/b4b-matcher-cutover-2026-08.md` |
| `server/scripts/b4b-shape.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `218227f65` (2026-08-10) | §2a, FINISHED (2026-12-03) | `test-results/b4b-matcher-cutover-2026-08.md` |
| `server/scripts/bench-prepare-arms.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `4c957207f` (2026-08-08) | §2a, FINISHED (2026-12-03) | `test-results/{b1-resolve-gates,b4b1-matcher-perf}-2026-08.md`; `docs/superpowers/plans/2026-08-10-c36-b4b1-matcher-cutover.md`; `docs/superpowers/specs/2026-08-10-terminology-concept-model-part-b4b1-design.md`; the superseded 2026-09-02 RESUME block, now in [the archive](../history/2026-12-05-register-superseded-resume-blocks.md#g3-9183) |
| `server/scripts/build-c24-fixture.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `1b5662ecd` (2026-08-06) | §2a, FINISHED (2026-12-03) | `docs/superpowers/plans/2026-08-06-c24-terminology-matcher.md` |
| `server/scripts/capture-c24-golden.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `1b5662ecd` (2026-08-06) | §2a, FINISHED (2026-12-03) | `test-results/b4b-matcher-cutover-2026-08.md`; `docs/superpowers/plans/2026-08-{06-c24-terminology-matcher,10-c36-b4b0a-port-bin-inflections,10-c36-b4b1-matcher-cutover}.md`; `docs/superpowers/specs/2026-08-{07-terminology-concept-model-design,08-terminology-concept-model-part-b1-design,10-terminology-concept-model-part-b4b0-design,10-terminology-concept-model-part-b4b1-design}.md`; the register's §C36 Part B records of B3 and B4b-0 |
| `server/scripts/verify-b4a-gates.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `edb6261bf` (2026-08-10) | §2a, FINISHED (2026-12-03) | `test-results/{b4a-term-preference,b4b-matcher-cutover}-2026-08.md`; `docs/superpowers/plans/2026-08-{09-c36-b4a-term-preference,10-c36-b4b0a-port-bin-inflections,10-c36-b4b0b-pos-aware-inflections}.md`; `experiments/figure-text-translation/evidence/2026-10-01-c40-design/facts.json`; the superseded 2026-09-02 RESUME block, now in [the archive](../history/2026-12-05-register-superseded-resume-blocks.md#g3-9183); the register's §C36 Part B records of B4a and B4b-0b, and §C239 |
| `server/scripts/verify-b4b0-gates.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `19ce69147` (2026-08-11) | §2a, FINISHED (2026-12-03) | `test-results/{b4b-matcher-cutover,b4b1-matcher-perf}-2026-08.md`; `docs/plans/2026-11-03-g11-g12-implementation-plan-handoff.md`; `docs/superpowers/plans/2026-08-{10-c36-b4b0b-pos-aware-inflections,10-c36-b4b1-matcher-cutover,24-c82-plan-b-check-battery,24-c82-plan-c-driver-and-ledger}.md`; `docs/superpowers/plans/2026-11-03-g11-g12-{pr5-end-of-editing-export,served-versions-and-event-log}.md`; `docs/superpowers/specs/2026-08-{10-terminology-concept-model-part-b4b0-design,10-terminology-concept-model-part-b4b1-design,13-gated-per-module-remt-loop-design,13-remt-check-battery}.md` |
| `server/scripts/verify-b4b1-gates.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `6b799009a` (2026-08-11) | §2a, FINISHED (2026-12-03) | `test-results/b4b1-matcher-perf-2026-08.md`; `docs/superpowers/plans/2026-08-10-c36-b4b1-matcher-cutover.md`; `docs/superpowers/specs/2026-08-{10-terminology-concept-model-part-b4b1-design,12-marker-integrity-design}.md`; the "FOUR THINGS A NEW SESSION MUST NOT RE-DERIVE" list of the superseded 2026-09-06 RESUME block, now in [the archive](../history/2026-12-05-register-superseded-resume-blocks.md#g1-10299), and the register's §C49 |
| `server/scripts/verify-resolve-gates.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `d6518b5fc` (2026-08-08) | §2a, FINISHED (2026-12-03) | `test-results/{b1-resolve-gates,b3-export-cutover,b4a-term-preference,b4b-matcher-cutover}-2026-08.md`; `docs/superpowers/plans/2026-08-{08-c36-b3-export-cutover,08-terminology-concept-model-part-b1,10-c36-b4b0b-pos-aware-inflections}.md`; `docs/superpowers/specs/2026-08-08-terminology-concept-model-part-b3-design.md` |

- **Why they went:** each was a one-off measurement, benchmark or acceptance gate for a slice
  that merged in August 2026 (§C36 B1, B3, B4a, B4b-0 and B4b-1, and the C24 matcher). No test,
  workflow, cron or `package.json` script runs any of them, and no file `require`s one.
- **Two of them made test inputs, and neither is a live regenerator:**
  - `build-c24-fixture.js` wrote `server/__tests__/fixtures/c24-terms.json` and
    `c24-segments.json`, which three server test files and the test helper
    `seedC24Concepts.js` read. Run on 2026-12-04 against today's
    `books/efnafraedi-2e/glossary/glossary-unified.json`, it wrote different files (72,405 and
    4,295 bytes against the committed 74,465 and 4,398). Run against that glossary as it stood at
    `1b5662ecd`, the fixtures' own commit, it reproduced both byte for byte. Regenerating the
    fixtures today would change the inputs the frozen C24 golden was captured from.
  - `capture-c24-golden.js` wrote `c24-golden.json`, which must never be regenerated from `HEAD`.
    Its header's rule now lives in `server/__tests__/findTermsGolden.test.js`: regenerate only from
    a checkout at the pre-swap commit `c991e2b8`.
- **Restore any one of them:** `git checkout 20f7418af -- <path>`. At that commit each file's blob
  equals its blob at its last-changed commit.
- **Live references fixed in the same change** (comments, one runtime message and two sentences of
  CLAUDE.md; each now names the removal or a remaining caller):
  - `CLAUDE.md` § Commands: the rule "do not strip the bytes you find in source" is unchanged. Its
    example, the raw NUL and `U+0001` in `verify-b4b0-gates.js`'s hash input, is now in the past
    tense and points here. That script was the only tracked source file holding a raw `U+0001`.
  - `CLAUDE.md` § Commands, the NUL census: "the six that matter" became "the few that matter",
    because `verify-b4b0-gates.js` was one of the six;
  - `server/__tests__/findTermsGolden.test.js` (the regeneration rule above);
  - `server/__tests__/helpers/freshMigratedDb.js` (the `built.errors` check is now
    `scratchCorpus.js`'s);
  - `server/__tests__/terminologyService.test.js`, `server/services/terminologyService.js`
    (`alsoInScope`'s cross-concept contract);
  - `server/lib/conceptResolver.js` (`nocaseKey`'s consumer list, which is now empty);
  - `server/lib/sourceEnglish.js`;
  - `server/scripts/lib/scratchCorpus.js` (a dated note naming today's callers);
  - `server/scripts/bench-c24.js` (three comments and its `--expose-gc` error message);
  - `tools/lib/remt-selftest.js` and `tools/__tests__/remt-battery-selftest.test.js`: the record
    they cite is lines 289–301 of `git show 20f7418af:server/scripts/verify-b4b0-gates.js`.
- **Left in place, not ruled:** `server/scripts/lib/scratchCorpus.js` (five server tests import
  `seedBooks`; `bench-c24.js` is now the only caller of `buildCorpusDb`), and `conceptResolver.js`'s
  `nocaseKey` export, which nothing outside that file imports any more.
- **Register:** one line under §C239's `verify-b4a-gates.js:386` minor, which no longer applies,
  and one under §C49, whose `U+0001` count `verify-b4b1-gates.js` gate 4 used to report.

## 2026-12-04 — archived tools group (§4)

All of §4 was removed: the 16 files of `tools/archived/` and the one file of `scripts/archived/`,
ruled FINISHED as a group with no exceptions. They are the retired Matecat / manual-MT pipeline
(steps 1b and 2b, Matecat Align) and one-time generators and migrations from January to June 2026.
No test, workflow, cron or `package.json` script runs any of them, and no live file imports one.

[USER] answered three questions before the removal (2026-12-04):
- **`protect-segments-for-mt.js` goes with the rest.** It was the only writer of the
  `02-for-mt/*-links.json` files that the server's `mtReady` detector still checks for (register
  §C224, whose detector was never repointed). The link files stay (chemistry 84, microbiology 3,
  all tracked), so the detector's answers do not change.
- **`docs/guides/mt-guide-for-editors.md` counts as history.** The docs index labels it as the
  retired manual upload route, and open item §C210 logs it. Its instruction to run
  `node tools/unprotect-segments.js` has failed since the tool was archived. Not edited.
- **Every file in `docs/_archived/` counts as frozen** through that folder's README, which says
  it holds documentation that is no longer current. Not edited.

The other references follow the scope rule widened on 2026-12-03 (the tools group, above).
`CHANGELOG.md` and `logs/dev-journal.md` count as history: both are records of what happened.
So do `docs/workflow/editor-improvements-jan2026.md` (a January 2026 plan) and
`docs/workflow/development-plan-phases-9-13.md` (a plan created 2026-02-05), although CLAUDE.md
lists both: their mentions are a removed endpoint table, a stage mapping and past plan items.
Three more count as history by date, my own call: `docs/audit/findings/1a-dead-code.md` (an audit
dated 2026-03-13), `docs/openstax-expansion-feasibility-study.md` (a study dated 2026-02-11) and
`docs/pipeline/mt-file-splitting-fix.md` (a fix note dated 2026-02-08 in its title). The last has
no banner and still shows `node tools/protect-segments-for-mt.js` as the command its fix was
checked with, the same shape as the editor guide [USER] ruled history; it was not edited.

| Removed path | Last existed at | Last changed in | Ruling | Still cited by (frozen, history or evidence JSON) |
|---|---|---|---|---|
| `scripts/archived/update-status.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `c9145f2fb` (2026-03-13) | §4, FINISHED (2026-12-03) | `CHANGELOG.md`; `logs/dev-journal.md`; `docs/_archived/cli-manual.md`; `docs/audit/2026-07-11-{editorial-workflow-review,server-review-joint-summary}.md`; `docs/audit/2026-07-26-closure-audit{,-evidence,-runB-fable}.md`; `docs/audit/findings/1a-dead-code.md`; `docs/superpowers/plans/2026-03-13-editing-system-audit.md`; `docs/superpowers/specs/2026-03-13-editing-system-audit-design.md`; `docs/superpowers/plans/2026-11-08-e2-sever-update-status.md`; the register's 2026-11-08 block. `.claude/commands/chapter-status.md` and `docs/workflow/config-and-rerun-guide.md` say the npm script was archived on 2026-03-13, which stays true; neither names the path |
| `tools/archived/README.md` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `79c4a4455` (2026-11-08) | §4, FINISHED (2026-12-03) | (the folder; see below) |
| `tools/archived/apply-chemistry-tags.py` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `713d445c7` (2026-07-29) | §4, FINISHED (2026-12-03) | none |
| `tools/archived/compare-markers.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `5baa2208e` (2026-03-02) | §4, FINISHED (2026-12-03) | none |
| `tools/archived/fix-figure-captions.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `9ecd82e6d` (2026-01-21) | §4, FINISHED (2026-12-03) | none |
| `tools/archived/gen-college-physics-json.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `7aca8fd02` (2026-03-23) | §4, FINISHED (2026-12-03) | the register's §C108 |
| `tools/archived/gen-microbiology-json.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `9106075d0` (2026-03-09) | §4, FINISHED (2026-12-03) | the register's §C108 |
| `tools/archived/gen-organic-chemistry-json.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `7aca8fd02` (2026-03-23) | §4, FINISHED (2026-12-03) | the register's §C108; the superseded 2026-09-02 RESUME block, now in [the archive](../history/2026-12-05-register-superseded-resume-blocks.md#g3-9183) |
| `tools/archived/init-faithful-review.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `5baa2208e` (2026-03-02) | §4, FINISHED (2026-12-03) | `docs/decisions/2026-08-22-editorial-work-survives-the-clean-break.md`; `docs/openstax-expansion-feasibility-study.md` |
| `tools/archived/join-mt-output.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `5baa2208e` (2026-03-02) | §4, FINISHED (2026-12-03) | `docs/audit/2026-06-28-audit-findings.json`; `docs/plans/2026-07-30-target-architecture-assessment-legacy-inventory.md`; `docs/workflow/corrected-directory-structure.md`; the register's §C227 |
| `tools/archived/migrate-status-schema.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `5baa2208e` (2026-03-02) | §4, FINISHED (2026-12-03) | `docs/plans/2026-02-16-phase11-{implementation,status-modernization-design}.md`; `docs/workflow/development-plan-phases-9-13.md` |
| `tools/archived/prepare-for-align.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `4d8bcbfe9` (2026-06-13) | §4, FINISHED (2026-12-03) | `CHANGELOG.md`; `ROADMAP.md`; `docs/_archived/{cli-manual,master-pipeline,tools}.md`; `docs/audit/2026-06-28-audit-findings.json`; `docs/audit/2026-07-11-editorial-workflow-review.md`; `docs/audit/2026-07-26-closure-audit-evidence.md`; `docs/audit/2026-08-07-c16-partially-live-legacy-audit.md`; `docs/openstax-expansion-feasibility-study.md`; `docs/plans/2026-02-16-{phase11-implementation,validation-tm-reviewqueue-design,validation-tm-reviewqueue-implementation}.md`; `docs/plans/2026-06-12-editorial-throughput-roadmap.md`; `docs/plans/2026-07-30-target-architecture-assessment-legacy-inventory.md`; `docs/workflow/development-plan-phases-9-13.md`; the register's closed §C16(f) record |
| `tools/archived/protect-segments-for-mt.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `f22154f04` (2026-03-24) | §4, FINISHED (2026-12-03) | `ROADMAP.md`; `docs/_archived/{MT-SPLITTING-FIX-SUMMARY,master-pipeline}.md`; `docs/audit/2026-07-11-editorial-workflow-review.md`; `docs/audit/2026-07-26-closure-audit-evidence.md`; `docs/guides/mt-guide-for-editors.md`; `docs/openstax-expansion-feasibility-study.md`; `docs/pipeline/mt-file-splitting-fix.md`; `docs/plans/2026-02-04-ch01-cnxml-pipeline.md`; `docs/plans/2026-02-16-phase11-{implementation,status-modernization-design}.md`; `docs/plans/2026-07-30-target-architecture-assessment-legacy-inventory.md`; `docs/superpowers/plans/2026-03-18-api-translate-followup.md`; `docs/superpowers/specs/2026-03-18-api-translate-design.md`; `docs/workflow/{corrected-directory-structure,directory-structure,editor-improvements-jan2026,mt-process}.md`; the register's closed §C16(f) and §C141 records, and §C224 |
| `tools/archived/repair-mt-document-links.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `97f417353` (2026-03-06) | §4, FINISHED (2026-12-03) | none |
| `tools/archived/restore-segments-from-mt.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `5baa2208e` (2026-03-02) | §4, FINISHED (2026-12-03) | `docs/_archived/master-pipeline.md`; `docs/audit/2026-07-11-editorial-workflow-review.md`; `docs/audit/2026-07-26-closure-audit-evidence.md`; `docs/plans/2026-02-04-ch01-cnxml-pipeline.md`; `docs/workflow/{editor-improvements-jan2026,mt-process}.md` |
| `tools/archived/translate-markdown.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `c195fd902` (2026-06-23) | §4, FINISHED (2026-12-03) | `docs/audit/2026-06-28-audit-findings.json`; `docs/plans/2026-07-30-target-architecture-assessment-legacy-inventory.md` |
| `tools/archived/unprotect-segments.js` | `a5bbc12c5eeb1ea40402f621b1a11fbb5514cf1b` | `f22154f04` (2026-03-24) | §4, FINISHED (2026-12-03) | `ROADMAP.md`; `docs/audit/2026-07-11-editorial-workflow-review.md`; `docs/audit/2026-07-26-closure-audit-evidence.md`; `docs/guides/mt-guide-for-editors.md`; `docs/openstax-expansion-feasibility-study.md`; `docs/plans/2026-02-16-phase11-implementation.md`; `docs/superpowers/plans/2026-03-18-api-translate-followup.md`; `docs/superpowers/specs/2026-03-18-api-translate-design.md`; `docs/workflow/{corrected-directory-structure,directory-structure,mt-process}.md`; the register's closed §C16(f) and §C141 records |

- **The folders themselves** (`tools/archived/`, `scripts/archived/`) are named by `ROADMAP.md`;
  `docs/_archived/{README,master-pipeline}.md`; `docs/audit/2026-06-28-audit-findings.json`;
  `docs/audit/2026-07-11-editorial-workflow-review.md`;
  `docs/audit/2026-07-26-closure-audit{,-evidence,-runB-fable}.md`;
  `docs/audit/2026-08-07-c16-partially-live-legacy-audit.md`;
  `docs/decisions/2026-08-06-mideind-toolchain-evaluation.md`;
  `docs/decisions/2026-08-22-editorial-work-survives-the-clean-break.md`;
  `docs/plans/2026-06-12-editorial-throughput-roadmap.md`;
  `docs/plans/2026-06-28-pipeline-architecture-implementation-plan.md`;
  `docs/plans/2026-06-29-audit14-seg-markers-unification-design.md`;
  `docs/plans/2026-07-30-target-architecture-assessment{,-legacy-inventory}.md`;
  `docs/superpowers/plans/2026-11-08-e2-sever-update-status.md`;
  `docs/superpowers/specs/2026-03-13-editing-system-audit-design.md`;
  `docs/workflow/mt-process.md`; the register's closed entries (§C16(f), C55, C115, §C141,
  §C227); and the sorting list.
- **Restore any one of them:** `git checkout a5bbc12c5 -- <path>`. At that commit each file's blob
  equals its blob at its last-changed commit (checked for all 17).
- **A restored file is now linted and format-checked.** `eslint.config.js` and `.prettierignore`
  no longer ignore `tools/archived/`. Measured at `a5bbc12c5` with the ignores off: `npm run lint`
  would report one error (`repair-mt-document-links.js`, an unused `segId`) and
  `npm run format:check` would flag `fix-figure-captions.js`, `gen-college-physics-json.js` and
  `gen-organic-chemistry-json.js`. Restore the two ignore entries too, or fix those files.
- **What they wrote, and what writes it now:**
  - The `gen-*-json.js` generators wrote `server/data/{college-physics-2e,microbiology,organic-chemistry}.json`,
    which stay committed. They ordered sections alphabetically by filename, the defect §C108
    records. What still writes a catalogue: `server/services/bookDataGenerator.js`
    (`generateBookData`, from OpenStax's book structure plus the database's Icelandic titles;
    reached from the admin route and `tools/generate-book-data.cjs`), which the folder README
    already named as the generators' successor; `bookRegistration.registerBook` (only when
    `server/data/<slug>.json` is missing); and `tools/translate-chapter-titles.js` (titles only).
    Whether `bookDataGenerator` shares the alphabetical defect was not checked.
  - `protect-segments-for-mt.js` wrote the `-links.json` files above; nothing writes them now.
    `api-translate.js` and `tools/lib/mt-layers.js` only copy one that exists.
  - Three of the others wrote into `02-mt-output/` (`repair-mt-document-links.js`,
    `restore-segments-from-mt.js`, `unprotect-segments.js`), which the 2026-11-05 ruling against
    hand repairs to pure MT now forbids. `init-faithful-review.js` copied MT output into
    `03-faithful-translation/`, `prepare-for-align.js` wrote the alignment staging folder, the two
    status scripts wrote `status.json`, and `apply-chemistry-tags.py`, `fix-figure-captions.js` and
    `translate-markdown.js` rewrote markdown files they were given, and `join-mt-output.js` joined
    MT segments into whole modules in a folder that no longer exists. `compare-markers.js` only
    reported.
- **What they imported from `tools/lib/`:** `malstadur-api.js` and `parseArgs.js`, both still
  imported by live tools. `tools/lib/mathjax-render.js`'s `renderLatex` said it was "only used by
  archived tools"; nothing imports it, archived tools included. Its comment now says so; the
  function stays (not ruled).
- **The folder README's one rule-like note,** that `terminologyService.importFromKeyTerms` still
  parses `:::definition`, is owned by the register's §C16(b), so nothing is lost. Its entry for
  `clean-markdown.js` said that file was deleted outright in `89b86d22`; restore it from that
  commit's parent.
- **Live references fixed in the same change** (each now names the removal):
  - `CLAUDE.md`, two sentences. § Extract-Inject-Render Pipeline: "Legacy protect/unprotect steps
    (1b, 2b) are archived in `tools/archived/`" now says their tools were removed and points here.
    § Status Updates: "the old one is archived at `scripts/archived/update-status.js`" likewise.
  - `LICENSE` (the E-2 enumeration): the sentence about retired scripts under `tools/archived/`
    writing into `server/data/` became a dated italic note, in the form that file already uses for
    a deleted edge.
  - `.gitignore` (a commented-out `tools/archived/` line), `.prettierignore` and
    `eslint.config.js` (their `tools/archived/` ignore entries);
  - `scripts/generate-tool-inventory.js`: dead `protect-segments-for-mt` and `prepare-for-align`
    entries in three lists. It reads only `tools/*.js`, so they never matched, and
    `npm run docs:generate` writes the same files with or without them;
  - `server/__tests__/pipelineServiceNoProtectJobs.test.js`,
    `tools/__tests__/catalogue-section-order-corpus.test.js` and
    `tools/__tests__/source-write-guard.test.js` (comments);
  - `docs/workflow/simplified-workflow.md` (eight places; each warning that the old command fails
    is kept), `docs/technical/cli-reference.md` (its "Archived Tools" section is now "Removed
    Tools") and `docs/technical/architecture.md`.
- **Left in place:** `vitest.config.js`'s `**/archived/**` excludes and
  `server/__tests__/envExampleCensus.test.js`'s skip of directories named `archived` name no path
  and match nothing now (no tracked directory of that name remains). `books/efnafraedi-2e/for-align/.gitkeep`,
  which the 2026-07-30 legacy inventory said to delete with `prepare-for-align.js`, is under
  `books/` and was not touched.
- **Register:** a dated line under §C224 (the `-links.json` writer is gone) and one under §C108
  (its generators are no longer in the tree).

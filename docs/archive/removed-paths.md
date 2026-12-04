# Removed paths

Every file removed by the simplification clean-up, with the commit it last existed at, so any of
them can be restored exactly:

```bash
git checkout <last existed at> -- <path>
```

**Append-only.** Add rows; never edit or delete one. Each removal is authorised by a FINISHED ruling in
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
| `tools/repair-invented-markers.js` | `2b451662500c072a94a078792a758e31b9e983d4` | `8f04a5f8e` (2026-09-02) | §3, FINISHED (2026-12-03) | the register's superseded 2026-09-02 RESUME block; `experiments/figure-text-translation/evidence/2026-10-01-c40-design/facts.json` |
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
| `server/scripts/bench-prepare-arms.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `4c957207f` (2026-08-08) | §2a, FINISHED (2026-12-03) | `test-results/{b1-resolve-gates,b4b1-matcher-perf}-2026-08.md`; `docs/superpowers/plans/2026-08-10-c36-b4b1-matcher-cutover.md`; `docs/superpowers/specs/2026-08-10-terminology-concept-model-part-b4b1-design.md`; the register's superseded 2026-09-02 RESUME block |
| `server/scripts/build-c24-fixture.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `1b5662ecd` (2026-08-06) | §2a, FINISHED (2026-12-03) | `docs/superpowers/plans/2026-08-06-c24-terminology-matcher.md` |
| `server/scripts/capture-c24-golden.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `1b5662ecd` (2026-08-06) | §2a, FINISHED (2026-12-03) | `test-results/b4b-matcher-cutover-2026-08.md`; `docs/superpowers/plans/2026-08-{06-c24-terminology-matcher,10-c36-b4b0a-port-bin-inflections,10-c36-b4b1-matcher-cutover}.md`; `docs/superpowers/specs/2026-08-{07-terminology-concept-model-design,08-terminology-concept-model-part-b1-design,10-terminology-concept-model-part-b4b0-design,10-terminology-concept-model-part-b4b1-design}.md`; the register's §C36 Part B records of B3 and B4b-0 |
| `server/scripts/verify-b4a-gates.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `edb6261bf` (2026-08-10) | §2a, FINISHED (2026-12-03) | `test-results/{b4a-term-preference,b4b-matcher-cutover}-2026-08.md`; `docs/superpowers/plans/2026-08-{09-c36-b4a-term-preference,10-c36-b4b0a-port-bin-inflections,10-c36-b4b0b-pos-aware-inflections}.md`; `experiments/figure-text-translation/evidence/2026-10-01-c40-design/facts.json`; the register's superseded 2026-09-02 RESUME block, its §C36 Part B records of B4a and B4b-0b, and §C239 |
| `server/scripts/verify-b4b0-gates.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `19ce69147` (2026-08-11) | §2a, FINISHED (2026-12-03) | `test-results/{b4b-matcher-cutover,b4b1-matcher-perf}-2026-08.md`; `docs/plans/2026-11-03-g11-g12-implementation-plan-handoff.md`; `docs/superpowers/plans/2026-08-{10-c36-b4b0b-pos-aware-inflections,10-c36-b4b1-matcher-cutover,24-c82-plan-b-check-battery,24-c82-plan-c-driver-and-ledger}.md`; `docs/superpowers/plans/2026-11-03-g11-g12-{pr5-end-of-editing-export,served-versions-and-event-log}.md`; `docs/superpowers/specs/2026-08-{10-terminology-concept-model-part-b4b0-design,10-terminology-concept-model-part-b4b1-design,13-gated-per-module-remt-loop-design,13-remt-check-battery}.md` |
| `server/scripts/verify-b4b1-gates.js` | `20f7418af6332ef7a8d1c8e20dd88f91f562753c` | `6b799009a` (2026-08-11) | §2a, FINISHED (2026-12-03) | `test-results/b4b1-matcher-perf-2026-08.md`; `docs/superpowers/plans/2026-08-10-c36-b4b1-matcher-cutover.md`; `docs/superpowers/specs/2026-08-{10-terminology-concept-model-part-b4b1-design,12-marker-integrity-design}.md`; the register's "four things a new session must not re-derive" list (a superseded RESUME block) and §C49 |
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

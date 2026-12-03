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

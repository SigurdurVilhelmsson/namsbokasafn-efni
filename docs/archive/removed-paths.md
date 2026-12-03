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

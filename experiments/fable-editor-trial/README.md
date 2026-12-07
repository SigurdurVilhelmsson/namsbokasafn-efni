# Fable editor trial

Claude Fable 5.2 edits chemistry's machine translation as an editor would, one request per
module, and the result is compared with the MT and the term pass. It began as a side trial on one
chapter, ch10 (plan and guard rails:
[docs/plans/2026-11-14-fable-editor-trial-plan.md](../../docs/plans/2026-11-14-fable-editor-trial-plan.md)),
and whole-book runs followed. On 2026-11-24 the project decided that chemistry's editors start
from Fable's text ([decision](../../docs/decisions/2026-11-24-editors-start-from-fable-text.md)),
and on 2026-12-04 that chemistry's preview track publishes it
([decision](../../docs/decisions/2026-12-04-chemistry-preview-publishes-fable-layer.md)).

**The runs committed here are the source of the Fable layer**, `books/efnafraedi-2e/02-mt-fable/`.
`tools/promote-fable-layer.js` builds the layer from them and is the only thing that writes it
(see the root [README § Text layers](../../README.md#text-layers)). The scripts in this directory
still write nothing under `books/`: `run-trial.mjs` checks that before and after a run.

| File | What it does |
|---|---|
| `prompt-v1.md` | The system prompt. Committed before the run; its sha256 goes into the run record. |
| `run-trial.mjs` | Builds the requests and sends them through `tools/ai-review/harness.js`: a chapter (`--chapter`), named modules (`--module`), or named segments (`--segment`, a re-request). Without `--yes`, a free dry run. |
| `promote.mjs` | Copies a finished run from the records directory into `runs/<runId>/`, with its ledger lines. |
| `layer-sources.json` | The chooser table: which run supplies each chapter of the Fable layer, and each module or segment re-request that replaces part of one, with its reason. `tools/promote-fable-layer.js` reads it. |
| `compare.mjs` | `report` writes `results/<runId>/` (metrics, report, FE layer files, blind sheet and sealed key); `score` scores the filled-in blind answers. |
| `lib.mjs` · `records-io.mjs` | The shared, tested pieces (`tools/__tests__/fable-editor-trial.test.js`) and small readers for a run's record files. |
| `runs/` · `results/` | The promoted runs, one directory per run id, and their comparison reports. |

The commands, in order, are in the plan's §5.4; `run-trial.mjs --help` lists every flag. Two rules: `--records` is an absolute path outside the
repository, and do not open `results/<runId>/blind-key.b64` before you have ranked the sheet.

`blind-answers.csv` has one row per item: `rank_A`…`rank_C` (1 = best; ties allowed) and
`accept_A`…`accept_C` (`y` or `n`, would accept as is). A `-` marks a letter the item does not have,
because two conditions gave the same text.

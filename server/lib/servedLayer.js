/**
 * servedLayer — the book-to-layer setting (spec docs/superpowers/specs/2026-11-24-fable-layer-serving-design.md §6.3).
 *
 * The setting itself now lives in `tools/lib/served-layer.cjs` (§C291), because the command-line
 * tools must read it too and MIT tools/ code may not import AGPL server/ code (root LICENSE, gap
 * E-2). This file re-exports that module unchanged, so the loader, the assign gate, the
 * suggestion view and the publish routes all read the same object: `servedLayerFor`,
 * `SERVED_LAYER_BY_BOOK`, `FABLE_LAYER`, `MT_OUTPUT_LAYER`, and the directory lookups
 * `servedLayerDirFor` and `trackSourceDirFor`. To serve another book from the Fable layer, change
 * `tools/lib/served-layer.cjs` and its tests, nothing else.
 *
 * server/__tests__/previewSourceAgreement.test.js pins that this module IS that one (not a copy).
 */

module.exports = require('../../tools/lib/served-layer.cjs');

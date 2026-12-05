'use strict';
/**
 * served-layer — the book-to-layer setting, and the directory each publication track reads.
 *
 * This is the ONE setting that says which text layer a book is served from (spec
 * docs/superpowers/specs/2026-11-24-fable-layer-serving-design.md §6.3). Editors are served that
 * layer, and since §C291 (spec docs/superpowers/specs/2026-12-04-c291-preview-source-follows-served-layer-design.md,
 * decision docs/decisions/2026-12-04-chemistry-preview-publishes-fable-layer.md) the `mt-preview`
 * track injects, validates and titles its pages from it too. To serve another book from the Fable
 * layer, change `SERVED_LAYER_BY_BOOK` here and its tests, nothing else.
 *
 * It lives in tools/lib as a .cjs because BOTH trees must read it: the server (AGPL) through
 * `server/lib/servedLayer.js`, which re-exports this module, and the command-line tools (MIT),
 * which may not import server/ (root LICENSE, gap E-2). Before §C291 the server and the tools each
 * restated `'mt-preview': '02-mt-output'`, so a server-side publish could put pure MT back on a
 * chapter the command line had injected from another layer.
 *
 * A book absent from the map is served from `'mt-output'`, the pure MT layer. No lookup here
 * throws, whatever it is given. It requires nothing, so any caller can load it without opening a
 * database.
 */

/** The layer name in code and in the database. */
const FABLE_LAYER = 'fable';

/** The layer every book not named below is served from. */
const MT_OUTPUT_LAYER = 'mt-output';

/** Book slug → served layer. Frozen; read through `servedLayerFor`. */
const SERVED_LAYER_BY_BOOK = Object.freeze({ 'efnafraedi-2e': FABLE_LAYER });

/**
 * Served layer → its directory under `books/<slug>/`. The names match `LAYER_DIRS` in
 * tools/lib/mt-layers.js (pinned by tools/__tests__/served-layer.test.js).
 */
const SERVED_LAYER_DIRS = Object.freeze({
  [FABLE_LAYER]: '02-mt-fable',
  [MT_OUTPUT_LAYER]: '02-mt-output',
});

/** The publication track whose source is the served layer. */
const PREVIEW_TRACK = 'mt-preview';

/** The publication tracks, preview first. */
const TRACKS = Object.freeze([PREVIEW_TRACK, 'faithful', 'localized']);

/** The reviewed tracks read their own directories, whatever the book. */
const REVIEWED_TRACK_DIRS = Object.freeze({
  faithful: '03-faithful-translation',
  localized: '04-localized-content',
});

/**
 * @param {unknown} book - a book slug; any other value is treated as an unknown book
 * @returns {'fable' | 'mt-output'}
 */
function servedLayerFor(book) {
  if (typeof book === 'string' && Object.hasOwn(SERVED_LAYER_BY_BOOK, book)) {
    return SERVED_LAYER_BY_BOOK[book];
  }
  return MT_OUTPUT_LAYER;
}

/**
 * The directory, relative to `books/<slug>/`, that a book is served from.
 * @param {unknown} book
 * @returns {'02-mt-fable' | '02-mt-output'}
 */
function servedLayerDirFor(book) {
  return SERVED_LAYER_DIRS[servedLayerFor(book)];
}

/**
 * The directory, relative to `books/<slug>/`, that a publication track reads its segments from:
 * the served layer for `mt-preview`, the reviewed directories for the other two.
 * @param {unknown} book
 * @param {unknown} track
 * @returns {string | null} null for anything that is not a track
 */
function trackSourceDirFor(book, track) {
  if (track === PREVIEW_TRACK) return servedLayerDirFor(book);
  if (typeof track === 'string' && Object.hasOwn(REVIEWED_TRACK_DIRS, track)) {
    return REVIEWED_TRACK_DIRS[track];
  }
  return null;
}

module.exports = {
  FABLE_LAYER,
  MT_OUTPUT_LAYER,
  SERVED_LAYER_BY_BOOK,
  SERVED_LAYER_DIRS,
  PREVIEW_TRACK,
  TRACKS,
  servedLayerFor,
  servedLayerDirFor,
  trackSourceDirFor,
};

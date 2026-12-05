/**
 * §C291: the book-to-layer setting, and the directory each layer lives in.
 *
 * `tools/lib/served-layer.cjs` is the ONE place that says which text layer a book is
 * served from (spec docs/superpowers/specs/2026-12-04-c291-preview-source-follows-served-layer-design.md).
 * The editor serves it, and the preview track publishes it: the server's publish routes and
 * the command-line inject both read `trackSourceDirFor`. `server/lib/servedLayer.js`
 * re-exports this module; that the two are one object is pinned on the server side
 * (server/__tests__/previewSourceAgreement.test.js), because a tools/ test may not
 * import server/ (root LICENSE, gap E-2).
 */
import { describe, it, expect } from 'vitest';
import servedLayer from '../lib/served-layer.cjs';
import { LAYER_DIRS } from '../lib/mt-layers.js';

const {
  SERVED_LAYER_BY_BOOK,
  SERVED_LAYER_DIRS,
  MT_OUTPUT_LAYER,
  PREVIEW_TRACK,
  TRACKS,
  servedLayerDirFor,
  trackSourceDirFor,
} = servedLayer;

const ODD_INPUTS = [undefined, null, 42, {}, '', '__proto__', 'toString', 'hasOwnProperty'];

describe('served-layer: the directory a book is served from', () => {
  it('serves chemistry from the Fable layer directory', () => {
    expect(servedLayerDirFor('efnafraedi-2e')).toBe('02-mt-fable');
  });

  it('serves any other book from the pure MT directory', () => {
    expect(servedLayerDirFor('liffraedi-2e')).toBe('02-mt-output');
  });

  it('falls back to the pure MT directory for unknown or odd input, without throwing', () => {
    for (const v of ODD_INPUTS) expect(servedLayerDirFor(v)).toBe('02-mt-output');
  });

  it('has a directory for every layer the setting can return', () => {
    const layers = new Set([...Object.values(SERVED_LAYER_BY_BOOK), MT_OUTPUT_LAYER]);
    for (const layer of layers) expect(Object.hasOwn(SERVED_LAYER_DIRS, layer)).toBe(true);
  });

  it('freezes the directory map', () => {
    expect(Object.isFrozen(SERVED_LAYER_DIRS)).toBe(true);
  });

  // Two independently written literals: if mt-layers ever renames a layer directory, the
  // preview would read a directory nothing writes. This is a drift check, not a tautology.
  it('names the same directories mt-layers.js reads and writes', () => {
    expect(SERVED_LAYER_DIRS.fable).toBe(LAYER_DIRS.fable);
    expect(SERVED_LAYER_DIRS['mt-output']).toBe(LAYER_DIRS.pure);
  });
});

describe('served-layer: the source directory of each publication track', () => {
  it("chemistry's preview track reads the Fable layer", () => {
    expect(trackSourceDirFor('efnafraedi-2e', PREVIEW_TRACK)).toBe('02-mt-fable');
  });

  it("another book's preview track still reads pure MT", () => {
    expect(trackSourceDirFor('liffraedi-2e', 'mt-preview')).toBe('02-mt-output');
  });

  it('the reviewed tracks read their own directories, whatever the book', () => {
    for (const book of ['efnafraedi-2e', 'liffraedi-2e', 'no-such-book']) {
      expect(trackSourceDirFor(book, 'faithful')).toBe('03-faithful-translation');
      expect(trackSourceDirFor(book, 'localized')).toBe('04-localized-content');
    }
  });

  it('an unknown track has no source directory, and the lookup never throws', () => {
    for (const track of ['bogus', ...ODD_INPUTS]) {
      expect(trackSourceDirFor('efnafraedi-2e', track)).toBe(null);
    }
  });

  it('names exactly the three publication tracks, preview first', () => {
    expect(TRACKS).toEqual(['mt-preview', 'faithful', 'localized']);
    expect(PREVIEW_TRACK).toBe('mt-preview');
    expect(Object.isFrozen(TRACKS)).toBe(true);
  });
});

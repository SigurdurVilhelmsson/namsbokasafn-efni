// server/__tests__/b1DistanceMarkerCorpus.test.js
//
// The marker table of the distance library is anchored on the corpus, not on a list copied from
// the table's own source (design §8.1). Every `[[type` the study books carry in the English, MT
// and AI-revised layers must be classified, and every Icelandic segment must normalise.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { MARKER_CLASSES, normaliseForDistance } = require('../lib/b1Distance');
const { STUDY_BOOKS } = require('../lib/researchScope');
const { parseSegments } = require('../services/segmentParser');
const taxonomy = require('../../tools/lib/marker-types.json');

const BOOKS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../books');
const LAYERS = ['02-for-mt', '02-mt-output', '02-mt-fable'];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const TYPE_PREFIX = /\[\[([A-Za-z][\w-]*)(?=[:|\]])/g;

describe('the marker table against the taxonomy and the corpus', () => {
  it('every_marker_type_the_taxonomy_lists_is_classified', () => {
    expect(Object.keys(MARKER_CLASSES).sort()).toEqual(Object.keys(taxonomy.types).sort());
  });

  it('every_marker_type_in_the_study_books_is_classified', () => {
    const found = new Map(); // type -> first file
    for (const book of STUDY_BOOKS) {
      for (const layer of LAYERS) {
        for (const file of walk(path.join(BOOKS, book, layer))) {
          if (!/\.(md|json|jsonl)$/.test(file)) continue;
          const text = fs.readFileSync(file, 'utf8');
          for (const m of text.matchAll(TYPE_PREFIX)) {
            if (!found.has(m[1])) found.set(m[1], path.relative(BOOKS, file));
          }
        }
      }
    }
    // Control: an empty walk must not pass.
    expect(found.size).toBeGreaterThan(10);
    const unclassified = [...found].filter(([t]) => !(t in MARKER_CLASSES));
    expect(unclassified).toEqual([]);
  });

  it('every_segment_in_the_study_books_normalises', () => {
    let segments = 0;
    let malformed = 0;
    const started = Date.now();
    for (const book of STUDY_BOOKS) {
      // English segments by id, for the editor view's term-marker repair (matching English where
      // present, else an empty string).
      const en = new Map();
      for (const file of walk(path.join(BOOKS, book, '02-for-mt'))) {
        if (!file.endsWith('-segments.en.md')) continue;
        for (const s of parseSegments(fs.readFileSync(file, 'utf8')))
          en.set(s.segmentId, s.content);
      }
      for (const layer of ['02-mt-output', '02-mt-fable']) {
        for (const file of walk(path.join(BOOKS, book, layer))) {
          if (!file.endsWith('-segments.is.md')) continue;
          for (const s of parseSegments(fs.readFileSync(file, 'utf8'))) {
            malformed += normaliseForDistance(s.content, en.get(s.segmentId) ?? '').malformed;
            segments += 1;
          }
        }
      }
    }
    // Control: the walk must have reached segments.
    expect(segments).toBeGreaterThan(1000);
    console.log(
      `b1Distance corpus walk: ${segments} segments, malformed total ${malformed}, ${Date.now() - started} ms`
    );
  });

  // P4's table is the protocol draft's copy of MARKER_CLASSES (P15 item 10). It sits in a fenced
  // ```b1-marker-classes block, the way ```b1-params holds the parameters.
  describe('protocol_table_equals_code', () => {
    const PROTOCOL = path.resolve(BOOKS, '../docs/research/b1-measurement-protocol.md');

    /** @returns {Record<string, string>} the parsed block of the protocol draft */
    function protocolTable() {
      const blocks = [
        ...fs.readFileSync(PROTOCOL, 'utf8').matchAll(/```b1-marker-classes\n([\s\S]*?)\n```/g),
      ];
      expect(blocks.length, 'the protocol draft holds exactly one b1-marker-classes block').toBe(1);
      return JSON.parse(blocks[0][1]);
    }

    /** The marker types whose class differs between two tables, missing or extra ones included. */
    const differences = (a, b) =>
      [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();

    it('the_protocol_block_deep_equals_the_code_table', () => {
      expect(protocolTable()).toEqual(MARKER_CLASSES);
    });

    it('a_doctored_block_is_caught_by_name', () => {
      // Control: the comparison can fail. One class changed, one type removed, one type invented.
      const doctored = { ...protocolTable(), i: 'token', zz: 'keep' };
      delete doctored.u;
      expect(differences(doctored, MARKER_CLASSES)).toEqual(['i', 'u', 'zz']);
    });
  });
});

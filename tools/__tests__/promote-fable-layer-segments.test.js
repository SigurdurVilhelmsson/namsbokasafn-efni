/**
 * §C292: promote-fable-layer composes a unit from its chapter run and a segment re-request
 * (design docs/superpowers/specs/2026-12-05-c292-fable-segment-rerequest-design.md §5.3–§5.5).
 *
 * The segment runs here are made the way the paid run will be made: the real runner
 * (run-trial.mjs --segment) on a mock transport, then the trial's own promote and report, inside a
 * temporary trial root that also holds a copy of ch00's committed chapter run. The book is a
 * temporary copy too, so nothing is written under the real books/ (checked at the end).
 *
 * The unit is ch00's only one, m68662. Three named segments cover the three things a named
 * occurrence can take from a re-request:
 *   P1  edited by the chapter run, edited again by the re-request → the re-request's text;
 *   T3  left alone by the chapter run, edited by the re-request   → the re-request's text;
 *   P2  edited by the chapter run, left out by the re-request      → the input, its tags line gone.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { promoteFableLayer, readSources } from '../promote-fable-layer.js';
import { parseLayerFile } from '../lib/mt-layers.js';
import { writeMtLock, writeFreezeLock, freezeLockState, mtLockPathFor } from '../lib/mt-lock.cjs';
import {
  REPO_ROOT,
  RULING_SET_PATH,
  readPinnedInputs,
  unitSegments,
} from '../../experiments/fable-editor-trial/lib.mjs';
import {
  copyChapterRun,
  segmentRun as fixtureSegmentRun,
} from './helpers/fable-segment-fixture.js';
import {
  readJson,
  readLayer,
  provenanceHashOffenders,
  tagsWithoutRunOrKey,
  untaggedNotBase,
  beforeHashOffenders,
  afterHashOffenders,
  equalHashOffenders,
  feTextOffenders,
  refusedOffenders,
} from './helpers/fable-layer-checks.js';

const REAL_BOOK = path.join(REPO_ROOT, 'books', 'efnafraedi-2e');
const TRIAL = path.join(REPO_ROOT, 'experiments', 'fable-editor-trial');
const WRITTEN_BY = { tool: 'tools/promote-fable-layer.js', commit: 'test' };
const NO_HISTORY = {
  gitShow: (_commit, repoRel) => fs.readFileSync(path.join(REPO_ROOT, repoRel), 'utf8'),
};
const CH = 'ch00';
const STEM = 'm68662';
const P1 = 'm68662:para:pref-p-001';
const T3 = 'm68662:title:pref-sec-003-title';
const P2 = 'm68662:para:pref-p-002';
const P9 = 'm68662:para:pref-p-009'; // holds a [[b:…]] marker
const CH00_RUN = readSources().chapters[CH];

const temps = [];
const tmp = (name) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `fable-seg-promote-${name}-`));
  temps.push(d);
  return d;
};
afterAll(() => {
  for (const d of temps.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

const booksStatus = () =>
  execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'books/'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });

/** The input text of each ch00 occurrence (what Fable was sent), by occurrence key. */
const INPUT = new Map(
  unitSegments(readPinnedInputs(CH, NO_HISTORY).inputs.find((u) => u.stem === STEM)).map((s) => [
    s.key,
    s.is,
  ])
);
const TEXT_P1 = INPUT.get(P1).replace(/^\p{L}+/u, 'SEGTOKENA');
const TEXT_T3 = 'SEGTOKENB um Chemistry 2e';
const TEXT_P1B = INPUT.get(P1).replace(/^\p{L}+/u, 'SEGTOKENC');

/** Run the real runner on `segments` (shared fixture: ./helpers/fable-segment-fixture.js). */
const segmentRun = (trialRoot, segments, edits, extraArgs = []) =>
  fixtureSegmentRun({
    trialRoot,
    chapter: CH,
    segments,
    edits,
    recordsDir: tmp('records'),
    inputOptions: NO_HISTORY,
    extraArgs,
  });

/** A temp `books/efnafraedi-2e` holding only ch00 of the layers the writer reads. */
function tempBook() {
  const book = path.join(tmp('book'), 'books', 'efnafraedi-2e');
  for (const layer of [
    '02-for-mt',
    '02-structure',
    '02-mt-output',
    '02-mt-selected',
    '02-mt-revised',
  ]) {
    const from = path.join(REAL_BOOK, layer, CH);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(book, layer, CH), { recursive: true });
  }
  return book;
}

let BEFORE;
let ROOT; // temp trial root: ch00's chapter run plus the segment runs
let RUN; // the re-request: P1 and T3 edited, P2 left out
let RUN_MEDIUM; // the same request at effort medium
let RUN_MARKERS; // an edit of P9 that drops its marker
let RUN2; // a later re-request of P1, edited differently (a ruling reversed again)
let W2; // a whole-unit run of the unit, no edits (a changed chapter run)
beforeAll(async () => {
  BEFORE = booksStatus();
  ROOT = tmp('trial');
  copyChapterRun(ROOT, CH00_RUN);
  RUN = await segmentRun(ROOT, [P1, T3, P2], { [P1]: TEXT_P1, [T3]: TEXT_T3 });
  RUN_MEDIUM = await segmentRun(ROOT, [P1], { [P1]: TEXT_P1 }, ['--effort', 'medium']);
  RUN_MARKERS = await segmentRun(ROOT, [P9], { [P9]: 'Ekkert merki eftir' });
  RUN2 = await segmentRun(ROOT, [P1], { [P1]: TEXT_P1B });
  W2 = await segmentRun(ROOT, [], {}, ['--module', STEM]);
}, 180_000);

const entry = (over = {}) => ({
  run: RUN,
  segments: [P1, T3, P2],
  expect: { [P1]: TEXT_P1, [T3]: TEXT_T3, [P2]: INPUT.get(P2) },
  reason: 'test: re-request three segments',
  ...over,
});
const sourcesWith = (seg, extra = {}) => ({
  format: 'fable-layer-sources/1',
  chapters: { [CH]: CH00_RUN },
  segments: { [`${CH}/${STEM}`]: seg },
  ...extra,
});
const baseSources = { format: 'fable-layer-sources/1', chapters: { [CH]: CH00_RUN } };
const promoteWith = (bookDir, sources, extra = {}) =>
  promoteFableLayer({
    chapters: [CH],
    bookDir,
    trialRoot: ROOT,
    sources,
    writtenBy: WRITTEN_BY,
    inputOptions: NO_HISTORY,
    ...extra,
  });
const layerFile = (bookDir, suffix) => path.join(bookDir, '02-mt-fable', CH, `${STEM}-${suffix}`);
const bodies = (text) => new Map(parseLayerFile(text).records.map((r) => [r.key, r.body]));
const tagsOf = (bookDir) =>
  fs
    .readFileSync(layerFile(bookDir, 'tags.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));

// The corpus test's checks (shared in ./helpers/fable-layer-checks.js), run over a composed unit, a
// unit re-requested again and a reverted one, so the committed layer's first unit of each kind is
// not the first one those checks have seen. Each is built fresh: a replace gives the same bytes.
const revertEntry = () => {
  const base = tempBook();
  promoteWith(base, baseSources);
  const text = bodies(fs.readFileSync(layerFile(base, 'segments.is.md'), 'utf8'));
  return {
    run: null,
    segments: [P1, T3, P2],
    expect: { [P1]: text.get(P1), [T3]: text.get(T3), [P2]: text.get(P2) },
    reason: 'test: back to the chapter run',
    history: [{ run: RUN, segments: [P1, T3, P2], reason: entry().reason }],
  };
};
const laterEntry = () => ({
  run: RUN2,
  segments: [P1],
  expect: { [P1]: TEXT_P1B },
  reason: 'test: the ruling reversed again',
  history: [{ run: RUN, segments: [P1, T3, P2], reason: entry().reason }],
});
describe.each([
  ['composed', () => entry(), () => [CH00_RUN, RUN]],
  ['re-requested again', laterEntry, () => [CH00_RUN, RUN2]],
  ['reverted', revertEntry, () => [CH00_RUN]],
])('the corpus checks hold for a %s unit', (_kind, makeEntry, usedRuns) => {
  let book;
  let units;
  let sources;
  beforeAll(() => {
    sources = sourcesWith(makeEntry());
    book = tempBook();
    promoteWith(book, sources);
    units = readLayer(path.join(book, '02-mt-fable'));
  });
  const clean = ({ checked, offenders }) => {
    expect(checked).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  };

  it('the unit checked is the one meant: its used runs', () => {
    expect(units.map((u) => u.unit)).toEqual([`${CH}/${STEM}`]);
    const used = readJson(units[0].provenanceFile).runs.filter((r) => r.used);
    expect(used.map((r) => r.runId)).toEqual(usedRuns());
  });
  it('provenance hashes match the files', () => clean(provenanceHashOffenders(units)));
  it('every tags line has a run and a requestKey', () => clean(tagsWithoutRunOrKey(units)));
  it('every untagged segment serves the base text', () => clean(untaggedNotBase(units, book)));
  it('every beforeSha256 is the base body hash', () => clean(beforeHashOffenders(units, book)));
  it('every afterSha256 is the served body hash', () => clean(afterHashOffenders(units)));
  it('no tags line records no change', () => clean(equalHashOffenders(units)));
  it('the text is what the used runs’ fe-layer files say', () =>
    clean(feTextOffenders(units, ROOT)));
  it('the refused count is the whole-unit run’s, less re-requested rows', () =>
    clean(refusedOffenders(units, sources, ROOT)));
});

describe('a composed unit', () => {
  it('takes the re-request at the named occurrences and the chapter run everywhere else', () => {
    const base = tempBook();
    promoteWith(base, baseSources);
    const composed = tempBook();
    promoteWith(composed, sourcesWith(entry()));
    const b = bodies(fs.readFileSync(layerFile(base, 'segments.is.md'), 'utf8'));
    const c = bodies(fs.readFileSync(layerFile(composed, 'segments.is.md'), 'utf8'));
    const differ = [...c.keys()].filter((k) => c.get(k) !== b.get(k));
    expect(differ.sort()).toEqual([P1, P2, T3].sort());
    expect([c.get(P1), c.get(T3), c.get(P2)]).toEqual([TEXT_P1, TEXT_T3, INPUT.get(P2)]);
    // Control: the chapter run really had edited P1 and P2, and left T3 alone.
    expect([b.get(P1) !== INPUT.get(P1), b.get(P2) !== INPUT.get(P2), b.get(T3)]).toEqual([
      true,
      true,
      INPUT.get(T3),
    ]);
  });

  it('credits each tags line to the run whose request sent it', () => {
    const composed = tempBook();
    promoteWith(composed, sourcesWith(entry()));
    const byKey = new Map(tagsOf(composed).map((t) => [t.key, t]));
    expect([byKey.get(P1).run, byKey.get(P1).requestKey]).toEqual([RUN, `${CH}/${STEM}/s001`]);
    expect([byKey.get(T3).run, byKey.get(T3).requestKey]).toEqual([RUN, `${CH}/${STEM}/s001`]);
    expect(byKey.has(P2)).toBe(false);
    const others = [...byKey.values()].filter((t) => ![P1, T3].includes(t.key));
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((t) => t.run === CH00_RUN && t.requestKey === `${CH}/${STEM}/001`)).toBe(
      true
    );
  });

  it('names both runs as used, the re-request with its segments, reason, ruling set and term rule', () => {
    const composed = tempBook();
    promoteWith(composed, sourcesWith(entry()));
    const prov = JSON.parse(fs.readFileSync(layerFile(composed, 'fable.json'), 'utf8'));
    expect(prov.runs.map((r) => [r.runId, r.used])).toEqual([
      [CH00_RUN, true],
      [RUN, true],
    ]);
    const seg = prov.runs[1];
    expect([seg.segments, seg.reason, seg.requestKeys, seg.termsRule]).toEqual([
      [P1, T3, P2],
      'test: re-request three segments',
      [`${CH}/${STEM}/s001`],
      'all-matching',
    ]);
    // the set the run recorded, which is the set the trial sends: no ruling set is named here, so a
    // reversal compiled into a new set and pointed at by RULING_SET_PATH keeps this green
    expect([seg.rulingSet, seg.rulingSet?.path]).toEqual([
      readJson(path.join(ROOT, 'runs', RUN, 'run.json')).rulingSet,
      RULING_SET_PATH,
    ]);
    expect(seg.harnessCommit).toBe('d'.repeat(40));
    expect(prov.counts.changed).toBe(tagsOf(composed).length);
  });
});

describe('what promote refuses for a segments entry (and writes nothing)', () => {
  const refuses = (seg, re, extra) => {
    const book = tempBook();
    expect(() => promoteWith(book, sourcesWith(seg, extra))).toThrow(re);
    expect(fs.existsSync(path.join(book, '02-mt-fable'))).toBe(false);
  };

  it('a composed text that is not, as a whole value, the expected text', () => {
    refuses(entry({ expect: { ...entry().expect, [T3]: `${TEXT_T3} ` } }), /expect/);
  });

  it('an expect that does not name exactly the entry’s segments', () => {
    const two = Object.fromEntries(Object.entries(entry().expect).filter(([id]) => id !== P2));
    refuses(entry({ expect: two }), /expect/);
  });

  it('a named segment the re-request did not send', () => {
    refuses(
      entry({ segments: [P1, T3, P2, P9], expect: { ...entry().expect, [P9]: INPUT.get(P9) } }),
      /not sent/
    );
  });

  it('a named segment whose edit was refused for its markers', () => {
    refuses(
      { run: RUN_MARKERS, segments: [P9], expect: { [P9]: INPUT.get(P9) }, reason: 'test' },
      /refused-markers/
    );
  });

  it('a re-request run at another effort than the chapter run', () => {
    refuses(
      { run: RUN_MEDIUM, segments: [P1], expect: { [P1]: TEXT_P1 }, reason: 'test' },
      /effort/
    );
  });

  it('a unit with both a module override and a segments entry', () => {
    refuses(entry(), /both/, {
      modules: { [`${CH}/${STEM}`]: { run: CH00_RUN, reason: 'test' } },
    });
  });

  it('an entry naming no unit of its chapter', () => {
    const book = tempBook();
    expect(() =>
      promoteWith(book, { ...baseSources, segments: { [`${CH}/m00000`]: entry() } })
    ).toThrow(/matches no unit/);
  });

  // A whole-unit run's keys are NNN like the chapter run's, so its tags lines could be credited to
  // the wrong run (fable-layer.js finds the first used run holding the key).
  it('a re-request whose request keys the chapter run also used', () => {
    const baseText = new Map(
      parseLayerFile(
        fs.readFileSync(
          path.join(TRIAL, 'results', CH00_RUN, 'fe-layer', `${STEM}-segments.is.md`),
          'utf8'
        )
      ).records.map((r) => [r.key, r.body])
    );
    refuses(
      { run: CH00_RUN, segments: [P1], expect: { [P1]: baseText.get(P1) }, reason: 'test' },
      /in both runs/
    );
  });

  it('an entry without a reason', () => {
    refuses(entry({ reason: '' }), /reason/);
  });
});

describe('replacing a unit already in the layer', () => {
  it('replaces the chapter run’s own build with the composed unit', () => {
    const book = tempBook();
    promoteWith(book, baseSources);
    const res = promoteWith(book, sourcesWith(entry()));
    expect(res.replaced.map((p) => path.basename(p)).sort()).toEqual(
      [`${STEM}-fable.json`, `${STEM}-segments.is.md`, `${STEM}-tags.jsonl`].sort()
    );
    const fresh = tempBook();
    promoteWith(fresh, sourcesWith(entry()));
    for (const s of ['segments.is.md', 'fable.json', 'tags.jsonl']) {
      expect(fs.readFileSync(layerFile(book, s), 'utf8')).toBe(
        fs.readFileSync(layerFile(fresh, s), 'utf8')
      );
    }
  });

  it('a second promote of the composed unit changes nothing', () => {
    const book = tempBook();
    promoteWith(book, sourcesWith(entry()));
    const res = promoteWith(book, sourcesWith(entry()));
    expect([res.written, res.replaced]).toEqual([[], []]);
    expect(res.unchanged).toHaveLength(3);
  });

  it('refuses, touching nothing, when the files are neither build', () => {
    const book = tempBook();
    promoteWith(book, baseSources);
    const file = layerFile(book, 'segments.is.md');
    const altered = fs.readFileSync(file, 'utf8') + 'x';
    fs.writeFileSync(file, altered);
    const tags = fs.readFileSync(layerFile(book, 'tags.jsonl'), 'utf8');
    expect(() => promoteWith(book, sourcesWith(entry()))).toThrow(/different bytes/);
    expect(fs.readFileSync(file, 'utf8')).toBe(altered);
    expect(fs.readFileSync(layerFile(book, 'tags.jsonl'), 'utf8')).toBe(tags);
  });

  it('a dry run reports the replacement and writes nothing', () => {
    const book = tempBook();
    promoteWith(book, baseSources);
    const before = fs.readFileSync(layerFile(book, 'segments.is.md'), 'utf8');
    const res = promoteWith(book, sourcesWith(entry()), { dryRun: true });
    expect(res.replaced).toHaveLength(3);
    expect(fs.readFileSync(layerFile(book, 'segments.is.md'), 'utf8')).toBe(before);
  });

  it('control: without a segments entry, different bytes are still never overwritten', () => {
    const book = tempBook();
    promoteWith(book, baseSources);
    fs.writeFileSync(layerFile(book, 'segments.is.md'), 'altered');
    expect(() => promoteWith(book, baseSources)).toThrow(/different bytes/);
  });
});

// [USER] 2026-12-05 (docs/decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md): a
// ruling stays reversible, so a composed unit must be replaceable again, by a later re-request or by
// a declared return to the chapter run, with every earlier re-request kept on record.
const FILES = ['segments.is.md', 'fable.json', 'tags.jsonl'];
const THREE = FILES.map((s) => `${STEM}-${s}`).sort();
const historyOf = (e) => [{ run: e.run, segments: e.segments, reason: e.reason }];
const later = (over = {}) => ({
  run: RUN2,
  segments: [P1],
  expect: { [P1]: TEXT_P1B },
  reason: 'test: the ruling reversed again',
  history: historyOf(entry()),
  ...over,
});
const composedBook = () => {
  const book = tempBook();
  promoteWith(book, sourcesWith(entry()));
  return book;
};
const chapterRunText = () => {
  const base = tempBook();
  promoteWith(base, baseSources);
  return { base, text: bodies(fs.readFileSync(layerFile(base, 'segments.is.md'), 'utf8')) };
};
const runsOf = (book) =>
  JSON.parse(fs.readFileSync(layerFile(book, 'fable.json'), 'utf8')).runs.map((r) => [
    r.runId,
    r.used,
  ]);
const sameFiles = (a, b) =>
  FILES.every(
    (s) => fs.readFileSync(layerFile(a, s), 'utf8') === fs.readFileSync(layerFile(b, s), 'utf8')
  );

describe('a reversal: a composed unit stays replaceable, with its history kept', () => {
  it('a later re-request replaces a composed unit and keeps the first on record', () => {
    const book = composedBook();
    const res = promoteWith(book, sourcesWith(later()));
    expect(res.replaced.map((p) => path.basename(p)).sort()).toEqual(THREE);
    const fresh = tempBook();
    promoteWith(fresh, sourcesWith(later()));
    expect(sameFiles(book, fresh)).toBe(true);
    expect(runsOf(book)).toEqual([
      [CH00_RUN, true],
      [RUN, false],
      [RUN2, true],
    ]);
    const first = JSON.parse(fs.readFileSync(layerFile(book, 'fable.json'), 'utf8')).runs[1];
    expect([first.segments, first.reason]).toEqual([entry().segments, entry().reason]);
    const { text: chapter } = chapterRunText();
    const now = bodies(fs.readFileSync(layerFile(book, 'segments.is.md'), 'utf8'));
    expect([now.get(P1), now.get(T3), now.get(P2)]).toEqual([
      TEXT_P1B,
      chapter.get(T3),
      chapter.get(P2),
    ]);
  });

  it('a declared revert returns the named occurrences to the chapter run, keeping the re-request on record', () => {
    const book = composedBook();
    const { base, text } = chapterRunText();
    const revert = {
      run: null,
      segments: [P1, T3, P2],
      expect: { [P1]: text.get(P1), [T3]: text.get(T3), [P2]: text.get(P2) },
      reason: 'test: back to the chapter run',
      history: historyOf(entry()),
    };
    const res = promoteWith(book, sourcesWith(revert));
    expect(res.replaced.map((p) => path.basename(p)).sort()).toEqual(THREE);
    for (const s of ['segments.is.md', 'tags.jsonl']) {
      expect(fs.readFileSync(layerFile(book, s), 'utf8')).toBe(
        fs.readFileSync(layerFile(base, s), 'utf8')
      );
    }
    expect(runsOf(book)).toEqual([
      [CH00_RUN, true],
      [RUN, false],
    ]);
  });

  it('refuses a revert whose expect is not the chapter run’s text', () => {
    const book = composedBook();
    const revert = {
      run: null,
      segments: [P1],
      expect: { [P1]: TEXT_P1 },
      reason: 'test',
      history: historyOf(entry()),
    };
    expect(() => promoteWith(book, sourcesWith(revert))).toThrow(/expect/);
  });

  it('refuses to drop the entry of a composed unit: a revert is declared, with its reason', () => {
    const book = composedBook();
    expect(() => promoteWith(book, baseSources)).toThrow(/declare/);
  });

  it('refuses a replace whose history drops an earlier re-request', () => {
    const book = composedBook();
    expect(() => promoteWith(book, sourcesWith(later({ history: undefined })))).toThrow(/history/);
  });

  it('refuses, touching nothing, when a composed unit was edited by hand', () => {
    const book = composedBook();
    const file = layerFile(book, 'segments.is.md');
    const altered = fs.readFileSync(file, 'utf8').replace('SEGTOKENA', 'HANDEDIT');
    fs.writeFileSync(file, altered);
    expect(() => promoteWith(book, sourcesWith(later()))).toThrow(/different bytes/);
    expect(fs.readFileSync(file, 'utf8')).toBe(altered);
  });

  it('refuses when the whole-unit run changed: only re-requested occurrences may change', () => {
    const book = composedBook();
    expect(() => promoteWith(book, { ...sourcesWith(later()), chapters: { [CH]: W2 } })).toThrow(
      /whole-unit run/
    );
  });

  it('refuses a revert that names no earlier re-request', () => {
    const book = tempBook();
    const { text } = chapterRunText();
    expect(() =>
      promoteWith(
        book,
        sourcesWith({ run: null, segments: [P1], expect: { [P1]: text.get(P1) }, reason: 'test' })
      )
    ).toThrow(/history/);
  });

  it('refuses a history item without a reason', () => {
    const book = tempBook();
    expect(() =>
      promoteWith(book, sourcesWith(later({ history: [{ run: RUN, segments: [P1], reason: '' }] })))
    ).toThrow(/reason/);
  });
});

// [USER], 2026-12-05: the unit's MT lock, when it is an editing marker (or any marker whose bytes are
// not the freeze body, an unreadable one included), refuses the §C292 replace. A freeze marker alone does not, because replacing a frozen unit is a re-cut that
// [USER] authorises. These books are copied WITHOUT any .locked file, so each test plants the marker
// it is about. (tempBook()'s copy carries m68662's real freeze marker, copied and never opened, which
// is why the replace tests above pass under this rule.)
const unlockedBook = () => {
  const book = path.join(tmp('unlocked'), 'books', 'efnafraedi-2e');
  for (const layer of [
    '02-for-mt',
    '02-structure',
    '02-mt-output',
    '02-mt-selected',
    '02-mt-revised',
  ]) {
    const from = path.join(REAL_BOOK, layer, CH);
    if (fs.existsSync(from)) {
      fs.cpSync(from, path.join(book, layer, CH), {
        recursive: true,
        filter: (src) => !src.endsWith('.locked'),
      });
    }
  }
  return book;
};
const mtOf = (book, stem = STEM) => path.join(book, '02-mt-output', CH, `${stem}-segments.is.md`);
const snapshot = (book) => FILES.map((s) => fs.readFileSync(layerFile(book, s), 'utf8'));
const LOCKED = /locked for editing/;

describe('an opened unit: its MT lock refuses the replace, a freeze marker does not', () => {
  it('the books here hold no marker until a test plants one (and do hold the MT file)', () => {
    const book = unlockedBook();
    expect([freezeLockState(mtOf(book)), fs.existsSync(mtOf(book))]).toEqual(['absent', true]);
  });

  it('control: with no marker, the replace goes ahead', () => {
    const book = unlockedBook();
    promoteWith(book, baseSources);
    const r = promoteWith(book, sourcesWith(entry()));
    expect(r.replaced.map((p) => path.basename(p)).sort()).toEqual(THREE);
  });

  it('an editing marker refuses it, naming the marker, and leaves files and marker as they were', () => {
    const book = unlockedBook();
    promoteWith(book, baseSources);
    writeMtLock(mtOf(book), { by: 'test' });
    const before = snapshot(book);
    expect(() => promoteWith(book, sourcesWith(entry()))).toThrow(
      /locked for editing.*m68662-segments\.locked/
    );
    expect([snapshot(book), freezeLockState(mtOf(book))]).toEqual([before, 'foreign']);
  });

  it('a dry run refuses it the same way', () => {
    const book = unlockedBook();
    promoteWith(book, baseSources);
    writeMtLock(mtOf(book), { by: 'test' });
    expect(() => promoteWith(book, sourcesWith(entry()), { dryRun: true })).toThrow(LOCKED);
  });

  it('a declared revert is a replace, and is refused under it too', () => {
    const book = unlockedBook();
    promoteWith(book, sourcesWith(entry()));
    writeMtLock(mtOf(book), { by: 'test' });
    expect(() => promoteWith(book, sourcesWith(revertEntry()))).toThrow(LOCKED);
  });

  it('an unreadable marker refuses it (read as locked: the safe direction)', () => {
    const book = unlockedBook();
    promoteWith(book, baseSources);
    fs.writeFileSync(mtLockPathFor(mtOf(book)), '');
    expect(() => promoteWith(book, sourcesWith(entry()))).toThrow(LOCKED);
  });

  it('a freeze marker does not: replacing a frozen unit is a re-cut, and the marker stays', () => {
    const book = unlockedBook();
    promoteWith(book, baseSources);
    expect(writeFreezeLock(mtOf(book))).toBe('written');
    expect(promoteWith(book, sourcesWith(entry())).replaced.length).toBe(3);
    expect(freezeLockState(mtOf(book))).toBe('freeze');
  });

  // By design, and a limit to know: an editor's first save on a frozen unit writes no editing marker
  // (writeMtLock leaves any existing marker alone), so the marker stays the freeze marker and promote
  // cannot see the edit. Every chemistry unit is frozen, so on chemistry this refusal fires only on a
  // unit frozen by nobody. Whether such a unit was edited is a question for [USER] when authorising a
  // re-cut, not one promote can answer.
  it("on a frozen unit, an editor's first save leaves the freeze marker, and the replace goes ahead", () => {
    const book = unlockedBook();
    promoteWith(book, baseSources);
    writeFreezeLock(mtOf(book));
    writeMtLock(mtOf(book), { by: 'test' });
    expect(freezeLockState(mtOf(book))).toBe('freeze');
    expect(promoteWith(book, sourcesWith(entry())).replaced.length).toBe(3);
  });

  it('an editing marker does not stop a promote that changes nothing', () => {
    const book = unlockedBook();
    promoteWith(book, sourcesWith(entry()));
    writeMtLock(mtOf(book), { by: 'test' });
    const r = promoteWith(book, sourcesWith(entry()));
    expect([r.replaced, r.unchanged.length]).toEqual([[], 3]);
  });

  it("another unit's editing marker does not stop this unit's replace", () => {
    const book = unlockedBook();
    promoteWith(book, baseSources);
    writeMtLock(mtOf(book, 'm00000'), { by: 'test' });
    expect(promoteWith(book, sourcesWith(entry())).replaced.length).toBe(3);
  });
});

// §C295, [USER] 2026-12-05: "Go with (a), name it reviewStatus, and do the layer-sources.json field
// as a follow-up once #913 merges" (design docs/superpowers/specs/2026-12-05-c295-reversible-rulings-design.md).
// A segments entry may say whether its ruled wording (`expect`) is `provisional` or `confirmed`; an
// absent field reads as provisional (C5). The status lives in the chooser table only. It never
// reaches the unit's provenance, so confirming a ruling changes no Fable layer byte: it is neither a
// replace nor, on a frozen unit, a re-cut.
describe('reviewStatus on a segments entry', () => {
  it.each(['provisional', 'confirmed'])('an entry marked %s promotes', (status) => {
    const book = tempBook();
    const r = promoteWith(book, sourcesWith(entry({ reviewStatus: status })));
    expect(r.written.map((p) => path.basename(p)).sort()).toEqual(THREE);
  });

  it.each([['reviewed'], [''], [true], [null]])(
    'refuses %j, writing nothing: a status is provisional or confirmed',
    (bad) => {
      const book = tempBook();
      expect(() => promoteWith(book, sourcesWith(entry({ reviewStatus: bad })))).toThrow(
        /reviewStatus must be provisional or confirmed/
      );
      expect(fs.existsSync(path.join(book, '02-mt-fable'))).toBe(false);
    }
  );

  it('the status changes no written byte (control: the reason does)', () => {
    const built = (seg) => {
      const book = tempBook();
      promoteWith(book, sourcesWith(seg));
      return snapshot(book);
    };
    const absent = built(entry());
    expect(built(entry({ reviewStatus: 'provisional' }))).toEqual(absent);
    expect(built(entry({ reviewStatus: 'confirmed' }))).toEqual(absent);
    const reasoned = built(entry({ reason: 'test: another reason' }));
    expect(reasoned[FILES.indexOf('fable.json')]).not.toBe(absent[FILES.indexOf('fable.json')]);
  });

  it.each([
    [undefined, 'provisional'],
    ['provisional', 'confirmed'],
    ['confirmed', 'provisional'],
  ])(
    'a composed unit whose status goes from %s to %s is unchanged, even under an editing marker',
    (from, to) => {
      const book = unlockedBook();
      promoteWith(book, sourcesWith(entry(from ? { reviewStatus: from } : {})));
      writeMtLock(mtOf(book), { by: 'test' });
      const before = snapshot(book);
      const r = promoteWith(book, sourcesWith(entry({ reviewStatus: to })));
      expect([r.written, r.replaced, r.unchanged.length]).toEqual([[], [], 3]);
      expect(snapshot(book)).toEqual(before);
    }
  );
});

describe('the real tree', () => {
  it('is untouched by every test above', () => {
    expect(booksStatus()).toBe(BEFORE);
  });
});

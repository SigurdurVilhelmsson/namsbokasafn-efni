/**
 * chapter-term-check — the two per-chapter checks [USER] ruled on 2026-09-19
 * (docs/decisions/2026-09-19-glossary-subset-standard-per-chapter.md):
 *   (a) glossary subset candidates — approved terms the chapter's MT renders inconsistently;
 *   (b) short math labels the book's map translates but the short-label default keeps English.
 * Beside them, (c) lists the math labels the book's map renders in the chapter, each with its
 * review status (§C295 P3 (a), [USER] 2026-12-06), read from `math-label-status.json`.
 *
 * Each check carries a POSITIVE control on the defect that motivated it: `enthalpy` on the
 * kept glossary-off probe, and `rxn` against the allowlist as it was before 2026-09-19.
 *
 * ⚠️ The short-label tests pass their own overlay, allowlist and ruled set (§C295, [USER]
 * 2026-12-05): chemistry's wording rulings are provisional, so a test that read the live
 * `math-label-map.json`, `LOCALIZABLE_SHORT_LABELS` or `RULED_ENGLISH_SHORT_LABELS` would turn
 * red on the first correct reversal. They read only `01-source`, which never changes.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  stemOf,
  containsStem,
  usesHeadword,
  headwordSpans,
  glossaryCoverage,
  findSuppressedShortLabels,
  formatShortLabelReport,
  findMapLabels,
  formatMapLabelReport,
  chapterMathTokens,
} from '../lib/chapter-term-check.js';
import { parseSegmentsMap } from '../lib/seg-markers.cjs';
import { REVIEW_STATUSES } from '../lib/review-status.cjs';
import { loadGlossary } from '../api-translate.js';
import { bookToDomain } from '../lib/book-rendering-config.js';
import {
  LOCALIZABLE_SHORT_LABELS,
  RULED_ENGLISH_SHORT_LABELS,
} from '../lib/math-label-inventory.js';
import { loadMathLabelResolver, resolveLabel } from '../lib/math-label-substitute.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CHEM = path.join(ROOT, 'books/efnafraedi-2e');
const read = (p) => fs.readFileSync(p, 'utf8');

describe('stemOf', () => {
  it('drops one letter from a short word', () => {
    expect(stemOf('vermi')).toBe('verm');
  });
  it('drops two letters from a longer word', () => {
    expect(stemOf('vermibreyting')).toBe('vermibreyti');
  });
  it('uses the longest word of a multi-word target', () => {
    expect(stemOf('staðlað myndunarvermi')).toBe('myndunarver');
  });
  it('returns null for a target too short to stem safely', () => {
    expect(stemOf('pH')).toBe(null);
  });
});

describe('usesHeadword — what the English prose says, not what the wire selects', () => {
  it('matches the word and its plural', () => {
    expect([usesHeadword('pound', 'one pound'), usesHeadword('pound', 'two pounds')]).toEqual([
      true,
      true,
    ]);
  });
  it('does not fire inside a longer word (pound in compound)', () => {
    expect(usesHeadword('pound', 'a compound of')).toBe(false);
  });
  it('does not fire on a longer word built on it (acid in acidic)', () => {
    expect(usesHeadword('acid', 'an acidic solution')).toBe(false);
  });
  it('keeps a short headword case-sensitive (As is arsenic, as is not)', () => {
    expect([usesHeadword('As', 'As and Sb'), usesHeadword('As', 'as we saw')]).toEqual([
      true,
      false,
    ]);
  });
});

describe('containsStem', () => {
  it('finds a 3-letter stem before a vowel, including in a compound', () => {
    expect([containsStem('orku', 'ork'), containsStem('varmaorka', 'ork')]).toEqual([true, true]);
  });
  it('does not find a 3-letter stem before a consonant', () => {
    expect(containsStem('korktappi', 'ork')).toBe(false);
  });
  it('finds a 4-letter stem anywhere', () => {
    expect(containsStem('myndunarvermi', 'verm')).toBe(true);
  });
  it('gives a vowel-final 4-letter word a 3-letter stem, and a consonant-final one 4', () => {
    expect([stemOf('orka'), stemOf('pund')]).toEqual(['ork', 'pund']);
  });
  it('folds u-umlaut in the Icelandic text, so the term jafna is covered by jöfnu', () => {
    const [row] = glossaryCoverage({
      en: new Map([['m:p:1', 'Balance the equation.']]),
      is: new Map([['m:p:1', 'Stillið jöfnuna.']]),
      terms: [{ sourceWord: 'equation', targetWord: 'jafna' }],
      minSegments: 1,
    });
    expect(row.covered).toBe(1);
  });
});

describe('(a) glossaryCoverage — synthetic', () => {
  const terms = [{ sourceWord: 'enthalpy', targetWord: 'vermi' }];
  const en = new Map();
  const isLow = new Map();
  const isHigh = new Map();
  for (let i = 0; i < 10; i++) {
    en.set(`m1:para:p${i}`, `The enthalpy of step ${i}.`);
    isLow.set(`m1:para:p${i}`, i < 2 ? `Vermi skrefs ${i}.` : `Varmi skrefs ${i}.`);
    isHigh.set(`m1:para:p${i}`, `Vermi skrefs ${i}.`);
  }
  // Background a real chapter has: without it every segment carries varmi, and a word
  // present everywhere cannot be told apart from the one that replaced the term.
  for (let i = 0; i < 30; i++) {
    for (const m of [en, isLow, isHigh])
      m.set(`m1:para:bg${i}`, m === en ? 'Water boils.' : 'Vatn sýður.');
  }

  it('flags a term the MT renders inconsistently', () => {
    const [row] = glossaryCoverage({ en, is: isLow, terms, minSegments: 5, threshold: 0.8 });
    expect([row.total, row.covered, row.kept, row.candidate]).toEqual([10, 2, 0, true]);
  });

  it('does not flag a term the MT renders consistently', () => {
    const [row] = glossaryCoverage({ en, is: isHigh, terms, minSegments: 5, threshold: 0.8 });
    expect([row.covered, row.candidate]).toEqual([10, false]);
  });

  it('does not flag a term whose coverage EQUALS the threshold', () => {
    const [row] = glossaryCoverage({ en, is: isLow, terms, minSegments: 5, threshold: 0.2 });
    expect([row.coverage, row.candidate]).toEqual([0.2, false]);
  });

  it('does not flag a term seen in fewer segments than the minimum', () => {
    const [row] = glossaryCoverage({ en, is: isLow, terms, minSegments: 11, threshold: 0.8 });
    expect(row.candidate).toBe(false);
  });

  it('counts a headword the MT kept verbatim (a symbol) as kept, not as a miss', () => {
    const kg = new Map([['m1:para:k', 'Mass in kg.']]);
    const kgIs = new Map([['m1:para:k', 'Massi í kg.']]);
    const [row] = glossaryCoverage({
      en: kg,
      is: kgIs,
      terms: [{ sourceWord: 'kg', targetWord: 'kílógramm' }],
      minSegments: 1,
    });
    expect([row.covered, row.kept, row.candidate]).toEqual([0, 1, false]);
  });

  it('counts an English WORD left in the Icelandic as a miss, not as kept', () => {
    const [row] = glossaryCoverage({
      en: new Map([['m:p:1', 'The equation.']]),
      is: new Map([['m:p:1', 'The equation.']]),
      terms: [{ sourceWord: 'equation', targetWord: 'jafna' }],
      minSegments: 1,
    });
    expect([row.covered, row.kept, row.candidate]).toEqual([0, 0, true]);
  });

  it('names the OTHER glossary term an uncovered segment used — the collapse', () => {
    const withHeat = [...terms, { sourceWord: 'heat', targetWord: 'varmi' }];
    const rows = glossaryCoverage({
      en,
      is: isLow,
      terms: withHeat,
      minSegments: 5,
      threshold: 0.8,
    });
    const row = rows.find((r) => r.sourceWord === 'enthalpy');
    expect(row.collisions[0]).toEqual({ sourceWord: 'heat', targetWord: 'varmi', count: 8 });
  });
});

describe('(a) collisions ignore a word common to the whole chapter', () => {
  it('does not report efni, present in every segment, as what replaced the term', () => {
    const en = new Map();
    const is = new Map();
    for (let i = 0; i < 10; i++) {
      en.set(`m:p:${i}`, 'The enthalpy.');
      is.set(`m:p:${i}`, 'Varmi efnis.');
    }
    for (let i = 0; i < 30; i++) {
      en.set(`m:b:${i}`, 'Water.');
      is.set(`m:b:${i}`, 'Vatn er efni.');
    }
    const terms = [
      { sourceWord: 'enthalpy', targetWord: 'vermi' },
      { sourceWord: 'heat', targetWord: 'varmi' },
      { sourceWord: 'substance', targetWord: 'efni' },
    ];
    const row = glossaryCoverage({ en, is, terms }).find((r) => r.sourceWord === 'enthalpy');
    expect(row.collisions.map((c) => c.targetWord)).toEqual(['varmi']);
  });
});

describe('(a) rivals — the word the MT wrote instead, from its OWN output', () => {
  // `collisions` can only name another glossary TARGET. The MT's own word (raflausn for
  // electrolyte, efnismagnsfræði for stoichiometry) usually has no row at all, so a ruling
  // sheet needs it read from the Icelandic itself. A large background keeps lift realistic.
  const build = (uncoveredText, n = 8) => {
    const en = new Map();
    const is = new Map();
    for (let i = 0; i < n; i++) {
      en.set(`m:p:${i}`, `The electrolyte ${i}.`);
      is.set(`m:p:${i}`, typeof uncoveredText === 'function' ? uncoveredText(i) : uncoveredText);
    }
    for (let i = 0; i < 100; i++) {
      en.set(`m:b:${i}`, 'Water.');
      is.set(`m:b:${i}`, 'Vatn er efni.');
    }
    return glossaryCoverage({
      en,
      is,
      terms: [{ sourceWord: 'electrolyte', targetWord: 'rafkleyfi' }],
      minSegments: 1,
    })[0];
  };

  it('names the word the uncovered segments used', () => {
    expect(build('Um raflausn.').rivals[0]).toEqual({ form: 'raflausn', count: 8 });
  });

  it('merges inflected forms of one word, reporting the commonest', () => {
    const row = build((i) => (i < 5 ? 'Gufuþrýstingur hér.' : 'Um gufuþrýsting.'));
    expect(row.rivals[0]).toEqual({ form: 'gufuþrýstingur', count: 8 });
  });

  it('does not report a word common to the whole chapter', () => {
    expect(build('Raflausn er efni.').rivals.map((r) => r.form)).not.toContain('efni');
  });

  it('is empty when every segment carries the approved form', () => {
    expect(build('Um rafkleyfi.').rivals).toEqual([]);
  });
});

describe('(a) glossaryCoverage — the ch05 enthalpy control, on the real corpus', () => {
  const en = parseSegmentsMap(read(path.join(CHEM, '02-for-mt/ch05/m68727-segments.en.md')));
  const terms = loadGlossary(path.join(CHEM, 'glossary'), bookToDomain('efnafraedi-2e')).terms;
  const enthalpy = (isPath) =>
    glossaryCoverage({
      en,
      is: parseSegmentsMap(read(isPath)),
      terms,
      minSegments: 5,
      threshold: 0.8,
    }).find((r) => r.sourceWord === 'enthalpy');

  it('🔴 POSITIVE CONTROL — flags enthalpy on the kept glossary-off probe', () => {
    const probe = path.join(
      ROOT,
      'test-results/c-ch05-glossary-arm-probe-2026-09-19/m68727-segments.is.no-glossary.md'
    );
    expect(enthalpy(probe).candidate).toBe(true);
  });

  // ⚠️ A PREMISE PIN on the committed MT: it goes red if ch05 is ever re-bought without the
  // subset. That is the corpus moving, not the tool breaking — re-check, do not delete.
  it('does not flag enthalpy on the committed --glossary-only MT', () => {
    const committed = path.join(CHEM, '02-mt-output/ch05/m68727-segments.is.md');
    expect(enthalpy(committed).candidate).toBe(false);
  });
});

describe('(b) findSuppressedShortLabels', () => {
  const { overlay, glossaryMap } = loadMathLabelResolver(CHEM);
  const ch05 = chapterMathTokens(path.join(CHEM, '01-source/ch05'));

  // The map and allowlist as they stood on 2026-09-19, the day the motivating defect was found
  // (ch05's re-render turned published `hvarf` into `rxn`). Dated, so a later reversal of
  // either leaves these tests green; ch05's `01-source` supplies the real tokens.
  const OVERLAY_2026_09_19 = { rxn: 'hvarf', mol: 'mól' };
  const ALLOWLIST_BEFORE_2026_09_19 = new Set(['mol']);
  const ALLOWLIST_FROM_2026_09_19 = new Set(['mol', 'rxn']);

  it('🔴 POSITIVE CONTROL — flags rxn against the allowlist as it stood before 2026-09-19', () => {
    const rows = findSuppressedShortLabels(ch05, {
      overlay: OVERLAY_2026_09_19,
      allowlist: ALLOWLIST_BEFORE_2026_09_19,
    });
    expect(rows.find((r) => r.label === 'rxn')).toMatchObject({ via: 'overlay', value: 'hvarf' });
  });

  it('does not flag rxn once it is on the allowlist, as it has been since 2026-09-19', () => {
    const rows = findSuppressedShortLabels(ch05, {
      overlay: OVERLAY_2026_09_19,
      allowlist: ALLOWLIST_FROM_2026_09_19,
    });
    expect(rows.map((r) => r.label)).not.toContain('rxn');
  });

  it('never flags an allow-listed label (mol)', () => {
    const rows = findSuppressedShortLabels(ch05, {
      overlay: OVERLAY_2026_09_19,
      allowlist: ALLOWLIST_FROM_2026_09_19,
    });
    expect(rows.map((r) => r.label)).not.toContain('mol');
  });

  it('CONTROL: mol is flagged when it is off the allowlist, so the test above can fail', () => {
    const rows = findSuppressedShortLabels(ch05, {
      overlay: OVERLAY_2026_09_19,
      allowlist: new Set(),
    });
    expect(rows.map((r) => r.label)).toContain('mol');
  });

  describe('a ruled label stays off the ask list, carrying its review status (§C295)', () => {
    // `qzx` is a test-owned label: no book carries it, so no ruling can ever reach it.
    const token = [{ text: 'qzx', context: 'E_qzx' }];
    const ctx = (ruledEnglish) => ({ overlay: { qzx: 'kúx' }, allowlist: new Set(), ruledEnglish });
    const row = (ruledEnglish) => findSuppressedShortLabels(token, ctx(ruledEnglish))[0];

    it('marks a ruled label as ruled, with its entry’s provisional status', () => {
      const ruled = new Map([['qzx', { ruled: '2026-09-04 [USER]', reviewStatus: 'provisional' }]]);
      expect(row(ruled)).toMatchObject({ label: 'qzx', ruled: true, reviewStatus: 'provisional' });
    });

    it('carries a confirmed status through unchanged', () => {
      const ruled = new Map([['qzx', { ruled: '2026-09-04 [USER]', reviewStatus: 'confirmed' }]]);
      expect(row(ruled)).toMatchObject({ ruled: true, reviewStatus: 'confirmed' });
    });

    it('reads a ruled label with no recorded status as provisional, never confirmed', () => {
      expect(row(new Set(['qzx']))).toMatchObject({ ruled: true, reviewStatus: 'provisional' });
    });

    it('CONTROL: the same label with no ruling is a new question, with no status', () => {
      expect(row(new Map())).toMatchObject({ ruled: false, reviewStatus: null });
    });

    it('lists the unruled labels first', () => {
      const tokens = [
        { text: 'qzx', context: '' },
        { text: 'qzy', context: '' },
      ];
      const rows = findSuppressedShortLabels(tokens, {
        overlay: { qzx: 'kúx', qzy: 'kúy' },
        allowlist: new Set(),
        ruledEnglish: new Map([['qzx', { reviewStatus: 'provisional' }]]),
      });
      expect(rows.map((r) => [r.label, r.ruled])).toEqual([
        ['qzy', false],
        ['qzx', true],
      ]);
    });

    // The default reads the live constant. It checks each entry against itself, so it pins no
    // label and no status: a reversal or a confirmation leaves it green.
    it('by default reads each label of RULED_ENGLISH_SHORT_LABELS with that entry’s status', () => {
      for (const [label, entry] of RULED_ENGLISH_SHORT_LABELS) {
        const rows = findSuppressedShortLabels([{ text: label, context: '' }], {
          overlay: { [label]: `${label}-x` },
          allowlist: new Set(),
        });
        expect(rows[0], label).toMatchObject({ ruled: true, reviewStatus: entry.reviewStatus });
      }
    });
  });

  describe('the glossary tier — no chemistry chapter reaches it today, so it is tested here', () => {
    const glossaryMap = new Map([
      ['foo', 'bar'],
      ['log', 'logri'],
    ]);
    const labels = (text, allowlist) =>
      findSuppressedShortLabels([{ text, context: '' }], { glossaryMap, allowlist });
    it('flags a short word the glossary would translate', () => {
      expect(labels('foo')).toMatchObject([{ label: 'foo', via: 'glossary', value: 'bar' }]);
    });
    it('does not flag it once allow-listed', () => {
      expect(labels('foo', new Set(['foo']))).toEqual([]);
    });
    it('does not flag a stoplisted symbol, which never reaches the glossary', () => {
      expect(labels('log')).toEqual([]);
    });
  });

  it('RULED_ENGLISH_SHORT_LABELS and the allowlist are disjoint', () => {
    const labels = [...RULED_ENGLISH_SHORT_LABELS.keys()];
    // CONTROL: the keys are labels, so the filter below compares labels, not [key, entry] pairs
    // (spreading a Map yields pairs, which no allowlist holds, and would pass vacuously).
    expect(labels.every((t) => typeof t === 'string')).toBe(true);
    expect(labels.filter((t) => LOCALIZABLE_SHORT_LABELS.has(t))).toEqual([]);
  });

  // §C295: each ruling keeps its date and authority beside it, and a review status from the two
  // values review-status.cjs owns. The test asserts the shape, never which status, so a
  // confirmation (a new value in `reviewStatus`) leaves it green.
  it('each RULED_ENGLISH_SHORT_LABELS entry records its ruling date and a review status', () => {
    for (const [label, entry] of RULED_ENGLISH_SHORT_LABELS) {
      expect([label, entry.ruled], label).toEqual([
        label,
        expect.stringMatching(/^\d{4}-\d{2}-\d{2} /),
      ]);
      expect(REVIEW_STATUSES, label).toContain(entry.reviewStatus);
    }
  });

  // Two implementations of one rule must agree ON THE CORPUS (CLAUDE.md): the overlay tier
  // spells out resolveLabel's short-label predicate so the allowlist can be injected.
  it('agrees with resolveLabel on every token of four chemistry chapters', () => {
    let seen = 0;
    for (const ch of ['ch05', 'ch10', 'ch16', 'ch17']) {
      const tokens = chapterMathTokens(path.join(CHEM, '01-source', ch));
      const flagged = new Set(
        findSuppressedShortLabels(tokens, { overlay, glossaryMap })
          .filter((r) => r.via === 'overlay')
          .map((r) => r.label)
      );
      const truth = new Set(
        tokens
          .map((t) => t.text)
          .filter(
            (t) => resolveLabel(t, { overlay, glossaryMap }).source === 'english-short-default'
          )
      );
      expect([...flagged].sort(), ch).toEqual([...truth].sort());
      seen += truth.size;
    }
    // Non-vacuity: agreeing on an empty set would prove nothing (ch10/ch16/ch17 carry the
    // ruled vap/fus/sys/surr/rev/cell, so this is non-zero on today's corpus).
    expect(seen).toBeGreaterThan(0);
  });
});

describe('formatShortLabelReport — what each chapter’s review prints for (b)', () => {
  const r = (label, ruled, reviewStatus) => ({
    label,
    via: 'overlay',
    value: `${label}-is`,
    count: 2,
    context: `E_${label}`,
    ruled,
    reviewStatus,
  });
  const lines = (labels) => formatShortLabelReport(labels, { letter: 'b' });
  const lineFor = (labels, label) => lines(labels).find((l) => l.includes(` ${label} → `));

  it('marks a provisional ruling as ruled and provisional', () => {
    expect(lineFor([r('qzx', true, 'provisional')], 'qzx')).toMatch(
      /^ {2}ruled, provisional +qzx → qzx-is/
    );
  });

  it('marks a confirmed ruling as ruled and confirmed, read from the row', () => {
    expect(lineFor([r('qzx', true, 'confirmed')], 'qzx')).toMatch(/^ {2}ruled, confirmed +qzx → /);
  });

  it('asks about an unruled label', () => {
    expect(lineFor([r('qzy', false, null)], 'qzy')).toMatch(/^ {2}❓ ASK +qzy → /);
  });

  // The rows list confirmed first: the heading follows REVIEW_STATUSES' order, not the rows'.
  it('counts unruled and ruled labels in its heading, ruled ones by review status', () => {
    const rows = [
      r('qzy', false, null),
      r('qzw', true, 'confirmed'),
      r('qzx', true, 'provisional'),
    ];
    expect(lines(rows)[0]).toBe(
      '(b) short math labels kept English though a map translates them — 1 unruled, ' +
        '2 already ruled (1 provisional, 1 confirmed)'
    );
  });

  it('prints a plain count when nothing is ruled', () => {
    expect(lines([r('qzy', false, null)])[0]).toMatch(/— 1 unruled, 0 already ruled$/);
  });

  it('tells the reader a provisional ruling can be re-opened, only when one is listed', () => {
    const reopen = /re-opens/;
    expect([
      lines([r('qzx', true, 'provisional')]).some((l) => reopen.test(l)),
      lines([r('qzx', true, 'confirmed')]).some((l) => reopen.test(l)),
    ]).toEqual([true, false]);
  });

  it('keeps the instruction for open questions', () => {
    expect(lines([r('qzy', false, null)]).at(-1)).toMatch(/rules each ❓/);
  });
});

describe('(c) findMapLabels — the labels the map renders, each with its review status', () => {
  // Own overlay and statuses (the header's rule): `cell` is short and not allow-listed, so the
  // default keeps it English and the map's value never reaches a reader.
  const overlay = { 'heat of fusion': 'bræðsluvarmi', rate: 'hraði', at: 'at', cell: 'ker' };
  const mathLabels = {
    'heat of fusion': { value: 'bræðsluvarmi', reviewStatus: 'confirmed' },
    rate: { value: 'hraði', reviewStatus: 'provisional' },
    at: { value: 'at', reviewStatus: 'provisional' },
  };
  const tok = (text) => ({ text, context: `ctx ${text}`, position: 'base' });
  const tokens = ['Rate', 'rate', 'heat of fusion', 'at', 'cell', 'nothing ruled'].map(tok);
  const byLabel = (rows) => Object.fromEntries(rows.map((r) => [r.label, r]));

  it('lists the map keys the chapter reaches, a capitalized word under its lowercase key', () => {
    const rows = findMapLabels(tokens, { overlay, mathLabels });
    expect(rows.map((r) => r.label).sort()).toEqual(['at', 'heat of fusion', 'rate']);
  });

  it('counts every occurrence of a key', () => {
    expect(byLabel(findMapLabels(tokens, { overlay, mathLabels })).rate.count).toBe(2);
  });

  it("carries each entry's status, and the value readers see", () => {
    const row = byLabel(findMapLabels(tokens, { overlay, mathLabels }))['heat of fusion'];
    expect(row).toMatchObject({ value: 'bræðsluvarmi', self: false, reviewStatus: 'confirmed' });
  });

  it('marks a self-map', () => {
    expect(byLabel(findMapLabels(tokens, { overlay, mathLabels })).at.self).toBe(true);
  });

  it('reads a stale confirmed entry as provisional, with a note, and lists it first', () => {
    const changed = { ...overlay, 'heat of fusion': 'bræðsluorka' };
    const rows = findMapLabels(tokens, { overlay: changed, mathLabels });
    expect(rows[0]).toMatchObject({
      label: 'heat of fusion',
      reviewStatus: 'provisional',
      note: 'stale status entry (records "bræðsluvarmi")',
    });
  });

  it('reads every label as provisional when the book has no status file', () => {
    const rows = findMapLabels(tokens, { overlay, mathLabels: null });
    expect(rows.map((r) => [r.reviewStatus, r.note])).toEqual(
      rows.map(() => ['provisional', 'no status file'])
    );
  });
});

describe('formatMapLabelReport — what each chapter’s review prints for (c)', () => {
  const r = (label, reviewStatus, extra = {}) => ({
    label,
    value: `${label}-is`,
    self: false,
    count: 2,
    context: `ctx ${label}`,
    reviewStatus,
    note: null,
    ...extra,
  });
  const lines = (rows, opts = {}) =>
    formatMapLabelReport(rows, { letter: 'c', hasStatusFile: true, ...opts });

  it('prints each label with its status, the value readers see and its count', () => {
    expect(lines([r('qzx', 'provisional')])[1]).toMatch(/^ {2}provisional +qzx → qzx-is {2}\(×2\)/);
  });

  it('prints a self-map as kept English', () => {
    expect(lines([r('qzx', 'confirmed', { self: true, value: 'qzx' })])[1]).toMatch(
      /^ {2}confirmed +qzx → qzx \(kept English\)/
    );
  });

  it('prints a note beside its row', () => {
    const note = 'stale status entry (records "old")';
    expect(lines([r('qzx', 'provisional', { note })])[1]).toContain(note);
  });

  // The rows list confirmed first: the heading follows REVIEW_STATUSES' order, not the rows'.
  it('counts the labels in its heading, by review status', () => {
    expect(lines([r('qzw', 'confirmed'), r('qzx', 'provisional')])[0]).toBe(
      "(c) math labels the book's map renders in this chapter — 2 (1 provisional, 1 confirmed)"
    );
  });

  it('says so in its heading when the book has no status file', () => {
    expect(lines([r('qzx', 'provisional')], { hasStatusFile: false })[0]).toMatch(
      /no math-label-status\.json, so each reads provisional$/
    );
  });

  it('tells the reader how a provisional ruling is reversed, only when one is listed', () => {
    const how = /reversible/;
    expect([
      lines([r('qzx', 'provisional')]).some((l) => how.test(l)),
      lines([r('qzx', 'confirmed')]).some((l) => how.test(l)),
    ]).toEqual([true, false]);
  });

  it('prints a bare heading for a chapter the map does not reach', () => {
    expect(lines([])).toEqual(["(c) math labels the book's map renders in this chapter — 0"]);
  });
});

describe('the CLI', () => {
  const tool = path.join(ROOT, 'tools/chapter-term-check.js');
  const run = (...a) => spawnSync(process.execPath, [tool, ...a], { encoding: 'utf8' });

  it('produces both sections and exits 0 on a real chapter', () => {
    const r = run('--book', 'efnafraedi-2e', '--chapter', '5');
    expect([
      r.status,
      /\(a\) glossary subset/.test(r.stdout),
      /\(b\) short math labels/.test(r.stdout),
    ]).toEqual([0, true, true]);
  });

  // The CLI prints through formatShortLabelReport. Pins no label: every ruled line must carry a
  // review status, whichever labels are ruled today (none ruled would leave it vacuous, not red).
  it('prints each ruled short label with its review status, never a bare "ruled"', () => {
    const r = run('--book', 'efnafraedi-2e', '--chapter', '17', '--pre-buy');
    const ruledLines = r.stdout.split('\n').filter((l) => /^ {2,4}ruled\b/.test(l));
    expect(r.status).toBe(0);
    for (const l of ruledLines)
      expect(l).toMatch(new RegExp(`^ {2}ruled, (${REVIEW_STATUSES.join('|')}) +\\S+ → `));
  });

  // (c) reads the live map and status file, so it pins no label or value: only that each row
  // carries a review status.
  it('prints (c), the labels the map renders, each with its review status', () => {
    const r = run('--book', 'efnafraedi-2e', '--chapter', '5');
    const rows = r.stdout.split('\n').filter((l) => /^ {2}(provisional|confirmed) /.test(l));
    expect([r.status, /\(c\) math labels the book's map renders/.test(r.stdout)]).toEqual([
      0,
      true,
    ]);
    expect(rows.length).toBeGreaterThan(0);
    for (const l of rows)
      expect(l).toMatch(new RegExp(`^ {2}(${REVIEW_STATUSES.join('|')}) +\\S.* → .*\\(×\\d+\\)`));
  });

  it('letters the map labels (d) before a buy', () => {
    const r = run('--book', 'efnafraedi-2e', '--chapter', '17', '--pre-buy');
    expect([r.status, /\(d\) math labels the book's map renders/.test(r.stdout)]).toEqual([
      0,
      true,
    ]);
  });

  it('gives each map label its review status in --json', () => {
    const r = run('--book', 'efnafraedi-2e', '--chapter', '5', '--json');
    const { mapLabels } = JSON.parse(r.stdout);
    expect(mapLabels.length).toBeGreaterThan(0);
    for (const m of mapLabels) expect(REVIEW_STATUSES).toContain(m.reviewStatus);
  });

  it('exits 2 without --chapter', () => {
    expect(run('--book', 'efnafraedi-2e').status).toBe(2);
  });

  // 🔴 parseArgs parses a `number` option with parseInt, so `--threshold 0.8` used to become
  // 0 — every term then passed and the check printed "0 candidates", exit 0.
  it('honours a fractional --threshold', () => {
    const r = run('--book', 'efnafraedi-2e', '--chapter', '5', '--threshold', '0.8');
    expect(r.stdout).toMatch(/coverage < 80%/);
  });

  it('exits 2 on a --threshold outside (0, 1]', () => {
    expect(run('--book', 'efnafraedi-2e', '--chapter', '5', '--threshold', '35').status).toBe(2);
  });

  // ⚠️ No real-corpus --book-wide run here: it takes ~40 s over chemistry's 22k segments.
  // The mode only merges per-chapter maps that the tests above already exercise.
  it('--book-wide refuses --chapter', () => {
    expect(run('--book', 'efnafraedi-2e', '--book-wide', '--chapter', '5').status).toBe(2);
  });
});

describe('headwordSpans — where usesHeadword fires, as [start, end) ranges', () => {
  it('finds every word-bounded use, plurals included', () => {
    const t = 'A fuel cell and two fuel cells; a cell.';
    expect(headwordSpans('cell', t)).toEqual([
      [7, 11],
      [25, 30],
      [34, 38],
    ]);
    expect(headwordSpans('cell', t).map(([s, e]) => t.slice(s, e))).toEqual([
      'cell',
      'cells',
      'cell',
    ]);
    expect(headwordSpans('fuel cell', t)).toEqual([
      [2, 11],
      [20, 30],
    ]);
  });

  it('keeps usesHeadword’s word boundaries and case rules', () => {
    expect(headwordSpans('pound', 'a compound of')).toEqual([]);
    expect(headwordSpans('As', 'As we saw, As is arsenic; as well')).toEqual([
      [0, 2],
      [11, 13],
    ]);
    expect(headwordSpans('cell', 'CELLS')).toEqual([[0, 5]]);
  });

  it('agrees with usesHeadword on every input of its own tests', () => {
    const cases = [
      ['pound', 'one pound'],
      ['pound', 'two pounds'],
      ['pound', 'a compound of'],
      ['acid', 'an acidic solution'],
      ['As', 'As we saw'],
      ['as', 'As we saw'],
      ['cell', 'E[[sub:cell]]'],
      ['meter', 'a calorimeter'],
    ];
    for (const [h, t] of cases) {
      expect(headwordSpans(h, t).length > 0, `${h} in ${t}`).toBe(usesHeadword(h, t));
    }
  });

  it('is repeatable: a cached global pattern keeps no position between calls', () => {
    const t = 'cell cell';
    expect(headwordSpans('cell', t)).toEqual(headwordSpans('cell', t));
    expect(usesHeadword('cell', t)).toBe(true);
  });
});

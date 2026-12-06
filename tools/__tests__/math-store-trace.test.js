// tools/__tests__/math-store-trace.test.js
//
// §C295 blocker 6's (6b), [USER] 2026-12-06, answer (i): trace which store a reader's equation text
// comes from before deciding anything about the keys both stores hold. The math map
// (math-label-map.json) is applied at inject, to a whole <m:mtext>/<m:mi> leaf; glossary/
// equation-text.json is applied at render, to words inside <m:mtext> only, so it acts on whatever
// English inject left.
//
// Mostly a trace: the fixtures carry their own map and dictionary, and the corpus tests check the
// trace against the real functions. One describe is a gate, added 2026-12-06 so that [USER]'s answers
// to the trace's questions could be built test-first; the gate itself was not ruled. It is narrower
// than an agreement test of the two stores ((6b)'s option (ii)): it fails only where chemistry's pages
// show one English key in both stores' words. No test pins a ruled value (CLAUDE.md § Chemistry's
// wording rulings are provisional), and no fixture uses a ruled word as a value: the values are
// tokens such as `rmap` (written by the map) and `rdict` (by the dictionary).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  loadEquationText,
  traceDictionary,
  traceLeaf,
  traceCnxml,
  sharedKeys,
  attributeSharedKeys,
  keysBothStoresWrite,
} from '../lib/math-store-trace.js';
import {
  buildResolver,
  substituteMathLabels,
  loadMathLabelResolver,
} from '../lib/math-label-substitute.js';
import { localizeMathMLText } from '../lib/mathml-to-latex.js';
import { loadEquationTextDictionary, renderCnxmlToHtml } from '../cnxml-render.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHEMISTRY = path.join(ROOT, 'books', 'efnafraedi-2e');
/** Entries longest key first, as the renderer's loader sorts them. */
const sorted = (o) => Object.entries(o).sort((a, b) => b[0].length - a[0].length);
const leaf = (text, kind = 'mtext') => `<m:${kind}>${text}</m:${kind}>`;

describe('traceDictionary: the render step, entry by entry', () => {
  it('replaces a key inside a longer text and names the entry that fired', () => {
    expect(traceDictionary('no reaction', sorted({ reaction: 'rdict' }))).toEqual({
      text: 'no rdict',
      fired: ['reaction'],
    });
  });

  it('tries the longest key first, so a shorter key inside it does not fire', () => {
    const d = sorted({ reaction: 'rdict', 'heat of reaction': 'hdict' });
    expect(traceDictionary('heat of reaction', d).fired).toEqual(['heat of reaction']);
  });

  it('never fires a key that starts with a bracket at the start of a text', () => {
    expect(
      traceDictionary('(average) mileage', sorted({ '(average) mileage': 'x' })).fired
    ).toEqual([]);
  });

  it('fires inside an Icelandic word at an accented letter, because \\b is ASCII-only', () => {
    expect(traceDictionary('qál', sorted({ l: 'ldict' }))).toEqual({
      text: 'qáldict',
      fired: ['l'],
    });
  });
});

describe('traceLeaf: one leaf through inject, then render', () => {
  // `qzk` is short and on no allowlist, so the short-label default keeps it English.
  const overlay = { reaction: 'rmap', plasma: 'plasma', qzk: 'qmap', aluminum: 'qál' };
  const dictionary = sorted({ reaction: 'rdict', plasma: 'pdict', qzk: 'qdict', l: 'ldict' });
  const resolve = buildResolver({ overlay });
  const t = (text, kind) => traceLeaf(leaf(text, kind), { resolve, dictionary });

  it('the map writes a whole-leaf key at inject, and render finds no English left', () => {
    expect(t('reaction')).toMatchObject({
      kind: 'mtext',
      inject: { label: 'reaction', value: 'rmap', source: 'overlay-translated' },
      injected: 'rmap',
      rendered: 'rmap',
      fired: [],
    });
  });

  it('folds a capitalized word to its map key', () => {
    expect(t('Reaction').injected).toBe('rmap');
  });

  it('leaves an all-caps label to the dictionary, which ignores case', () => {
    expect(t('REACTION')).toMatchObject({ injected: 'REACTION', rendered: 'rdict' });
  });

  it('leaves a key inside a longer leaf to the dictionary', () => {
    expect(t('no reaction')).toMatchObject({ injected: 'no reaction', rendered: 'no rdict' });
  });

  it('a self-map keeps English at inject, and the dictionary then translates it', () => {
    expect(t('plasma')).toMatchObject({
      inject: { source: 'overlay-self' },
      injected: 'plasma',
      rendered: 'pdict',
    });
  });

  it('a short label the default keeps English is translated by the dictionary', () => {
    expect(t('qzk')).toMatchObject({
      inject: { source: 'english-short-default' },
      injected: 'qzk',
      rendered: 'qdict',
    });
  });

  it('the dictionary never touches an <m:mi>', () => {
    expect(t('no reaction', 'mi')).toMatchObject({
      kind: 'mi',
      rendered: 'no reaction',
      fired: [],
    });
  });

  it('shows the dictionary rewriting a value the map wrote', () => {
    expect(t('aluminum')).toMatchObject({ injected: 'qál', rendered: 'qáldict', fired: ['l'] });
  });

  it('an empty leaf asks the map nothing', () => {
    expect(t('  ').inject).toBeNull();
  });
});

const FIXTURE = `<document xmlns="http://cnx.rice.edu/cnxml" xmlns:m="http://www.w3.org/1998/Math/MathML">
<content>
<equation id="eq-1"><m:math><m:mrow><m:msub><m:mi>q</m:mi><m:mtext>rebar</m:mtext></m:msub></m:mrow></m:math></equation>
<para id="para-1">Heat <m:math><m:msub><m:mi>q</m:mi><m:mtext>i,rebar</m:mtext></m:msub></m:math> and
<m:math><m:msub><m:mi>T</m:mi><m:mi>i,rebar</m:mi></m:msub></m:math>.</para>
</content></document>`;

describe('traceCnxml: every leaf of every equation, with the id of the element that holds it', () => {
  const overlay = { rebar: 'bmap' };
  const dictionary = sorted({ rebar: 'sdict' });
  const rows = traceCnxml(FIXTURE, { resolve: buildResolver({ overlay }), dictionary });

  it('lists the leaves in document order, each under its nearest element with an id', () => {
    expect(rows.map((r) => [r.elementId, r.kind, r.text])).toEqual([
      ['eq-1', 'mi', 'q'],
      ['eq-1', 'mtext', 'rebar'],
      ['para-1', 'mi', 'q'],
      ['para-1', 'mtext', 'i,rebar'],
      ['para-1', 'mi', 'T'],
      ['para-1', 'mi', 'i,rebar'],
    ]);
  });

  it('numbers the equations of the module in order', () => {
    expect([...new Set(rows.map((r) => r.mathIndex))]).toEqual([0, 1, 2]);
  });
});

describe('attributeSharedKeys: for each key both stores hold, which one writes what readers see', () => {
  const overlay = { rebar: 'bmap', water: 'wv', mapOnly: 'x' };
  const dictionary = sorted({ rebar: 'sdict', water: 'wv', dictOnly: 'y' });
  const rows = traceCnxml(FIXTURE, { resolve: buildResolver({ overlay }), dictionary });

  it('takes the keys with a value in the map and an entry in the dictionary', () => {
    expect(sharedKeys(overlay, dictionary)).toEqual(['rebar', 'water']);
  });

  it('counts, per key, the leaves the map writes, the dictionary writes, and neither', () => {
    const rebar = attributeSharedKeys(rows, { overlay, dictionary }).get('rebar');
    expect([rebar.map.length, rebar.equationText.length, rebar.english.length]).toEqual([1, 1, 1]);
  });

  it('names where each lands', () => {
    const rebar = attributeSharedKeys(rows, { overlay, dictionary }).get('rebar');
    expect([rebar.map[0].elementId, rebar.equationText[0].rendered, rebar.english[0].kind]).toEqual(
      ['eq-1', 'i,sdict', 'mi']
    );
  });

  it('lists a shared key the module never uses with nothing in it', () => {
    const water = attributeSharedKeys(rows, { overlay, dictionary }).get('water');
    expect([water.map, water.equationText, water.english]).toEqual([[], [], []]);
  });
});

const BOTH = `<document xmlns="http://cnx.rice.edu/cnxml" xmlns:m="http://www.w3.org/1998/Math/MathML">
<content>
<equation id="eq-a"><m:math><m:msub><m:mi>q</m:mi><m:mtext>rebar</m:mtext></m:msub><m:msub><m:mi>T</m:mi><m:mtext>i,rebar</m:mtext></m:msub></m:math></equation>
<equation id="eq-b"><m:math><m:msub><m:mi>T</m:mi><m:mtext>final</m:mtext></m:msub><m:msub><m:mi>V</m:mi><m:mtext>volume</m:mtext></m:msub><m:mtext>total volume</m:mtext></m:math></equation>
</content></document>`;

describe('keysBothStoresWrite: the shared keys a page shows from both stores', () => {
  const overlay = { rebar: 'bmap', final: 'fmap', volume: 'vv' };
  const dictionary = sorted({ rebar: 'sdict', final: 'fdict', volume: 'vv' });
  const rows = traceCnxml(BOTH, { resolve: buildResolver({ overlay }), dictionary });
  const both = keysBothStoresWrite(attributeSharedKeys(rows, { overlay, dictionary }), {
    overlay,
    dictionary,
  });

  it('lists a key the map writes in one leaf and the dictionary in another, with both values', () => {
    expect(both.find((k) => k.key === 'rebar')).toEqual({
      key: 'rebar',
      mapValue: 'bmap',
      equationTextValue: 'sdict',
      map: 1,
      equationText: 1,
    });
  });

  it('lists a key both write with one value too, so a caller can tell the two cases apart', () => {
    expect(both.find((k) => k.key === 'volume')).toMatchObject({
      mapValue: 'vv',
      equationTextValue: 'vv',
    });
  });

  it('leaves out a key only one store writes, even when the two values differ', () => {
    expect(both.map((k) => k.key)).not.toContain('final');
  });

  it('does not count a map write the dictionary then rewrote as the map showing its word', () => {
    // A self-map keeps the English and the dictionary translates it: the page shows one word.
    const o = { plasma: 'plasma' };
    const d = sorted({ plasma: 'pdict' });
    const r = traceCnxml(
      '<document xmlns:m="m"><content><para id="p"><m:math><m:mtext>plasma</m:mtext></m:math></para></content></document>',
      { resolve: buildResolver({ overlay: o }), dictionary: d }
    );
    expect(
      keysBothStoresWrite(attributeSharedKeys(r, { overlay: o, dictionary: d }), {
        overlay: o,
        dictionary: d,
      })
    ).toEqual([]);
  });
});

describe('loadEquationText', () => {
  it("returns the renderer's own entries, in its order", () => {
    // The renderer's loader resolves books/ against the cwd; vitest runs from the repo root.
    expect(loadEquationText(CHEMISTRY)).toEqual(loadEquationTextDictionary('efnafraedi-2e'));
  });

  it('returns null for a book with no file', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'math-store-trace-'));
    try {
      expect(loadEquationText(tmp)).toBeNull();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

/** Every module of a book's 01-source, as [chapterDir, moduleId, cnxml]. */
function sourceModules(bookDir) {
  const src = path.join(bookDir, '01-source');
  return fs
    .readdirSync(src)
    .filter((d) => fs.statSync(path.join(src, d)).isDirectory())
    .sort()
    .flatMap((d) =>
      fs
        .readdirSync(path.join(src, d))
        .filter((f) => f.endsWith('.cnxml'))
        .sort()
        .map((f) => [d, f.slice(0, -6), fs.readFileSync(path.join(src, d, f), 'utf8')])
    );
}
const LEAVES = /<m:m(?:text|i)\b[^>]*>[^<]*<\/m:m(?:text|i)>/g;
const innerOf = (l) => l.replace(/^<[^>]*>/, '').replace(/<\/[^>]*>$/, '');

describe("the trace agrees with the real functions on chemistry's 01-source", () => {
  const { resolve } = loadMathLabelResolver(CHEMISTRY);
  const dictionary = loadEquationText(CHEMISTRY);
  const modules = sourceModules(CHEMISTRY);

  it('gives each leaf the text the whole-equation inject and render give it', () => {
    const disagree = [];
    let leaves = 0;
    for (const [d, id, cnxml] of modules) {
      const rows = traceCnxml(cnxml, { resolve, dictionary });
      const maths = cnxml.match(/<m:math[^>]*>[\s\S]*?<\/m:math>/g) || [];
      const real = maths.flatMap((m, i) =>
        (localizeMathMLText(substituteMathLabels(m, resolve), dictionary).match(LEAVES) || []).map(
          (l) => [i, innerOf(l)]
        )
      );
      leaves += real.length;
      if (real.length !== rows.length) {
        disagree.push(`${d}/${id}: ${rows.length} traced leaves, ${real.length} real`);
        continue;
      }
      rows.forEach((r, k) => {
        if (r.mathIndex !== real[k][0] || r.rendered !== real[k][1])
          disagree.push(`${d}/${id} #${k}: traced "${r.rendered}", real "${real[k][1]}"`);
      });
    }
    expect(leaves).toBeGreaterThan(0);
    expect(disagree).toEqual([]);
  });

  it('CONTROL: the map writes some leaves and the dictionary writes others', () => {
    const rows = modules.flatMap(([, , cnxml]) => traceCnxml(cnxml, { resolve, dictionary }));
    expect([
      rows.some((r) => r.inject?.source === 'overlay-translated'),
      rows.some((r) => r.fired.length > 0),
    ]).toEqual([true, true]);
  });

  it('CONTROL: with one store emptied, nothing is attributed to it', () => {
    const noDict = modules.flatMap(([, , c]) => traceCnxml(c, { resolve, dictionary: [] }));
    const noMap = modules.flatMap(([, , c]) =>
      traceCnxml(c, { resolve: buildResolver({ overlay: {} }), dictionary })
    );
    expect([
      noDict.some((r) => r.fired.length > 0),
      noMap.some((r) => r.inject?.source?.startsWith('overlay')),
    ]).toEqual([false, false]);
  });
});

describe("on chemistry's pages, a key both stores hold reads in one word (§C295 (6b))", () => {
  // [USER]'s answers to (6b)'s Q1 and Q2, 2026-12-06, removed the two places where one did not:
  // equation-text.json takes the map's value for `rebar`, and the two "no reaction" leaves get map
  // entries of their own. The check reads which store wrote each leaf and compares the two stores'
  // values for that key; it pins no value, so a reversal made in both stores stays green.
  const REMEDY =
    'a key both stores hold reaches readers in two words: give equation-text.json the map value, ' +
    'or give the longer leaf its own math-label-map.json entry (§C295 (6b))';
  let memo;
  const both = () => {
    if (memo) return memo;
    const { resolve, overlay } = loadMathLabelResolver(CHEMISTRY);
    const dictionary = loadEquationText(CHEMISTRY);
    const rows = sourceModules(CHEMISTRY).flatMap(([, , c]) =>
      traceCnxml(c, { resolve, dictionary })
    );
    memo = keysBothStoresWrite(attributeSharedKeys(rows, { overlay, dictionary }), {
      overlay,
      dictionary,
    });
    return memo;
  };

  it('CONTROL: some shared key is written by both stores, so the check below can see one', () => {
    expect(both().length).toBeGreaterThan(0);
  });

  it('no shared key that both stores write has two values', () => {
    expect(
      both().filter((k) => k.mapValue !== k.equationTextValue),
      REMEDY
    ).toEqual([]);
  });
});

describe('a real render carries what the trace predicts', () => {
  // Sentinel dictionary values: a token that cannot come from the source, counted inside the page's
  // <mtext> elements (its assistive MathML), against the trace's own prediction for the module.
  let memo;
  const setup = () => {
    if (memo) return memo;
    const { resolve } = loadMathLabelResolver(CHEMISTRY);
    const dictionary = (loadEquationText(CHEMISTRY) ?? []).map(([en], i) => [en, `QZE${i}QZ`]);
    const sample = sourceModules(CHEMISTRY).find(([, , c]) =>
      traceCnxml(c, { resolve, dictionary }).some((r) => r.fired.length > 0)
    );
    memo = { resolve, dictionary, sample };
    return memo;
  };

  it('finds a module where the dictionary writes (CONTROL: the comparison below has something to compare)', () => {
    expect(setup().sample).toBeDefined();
  });

  it('shows every sentinel the trace predicts, and no other, in the rendered equations', () => {
    const { resolve, dictionary, sample } = setup();
    const [, moduleId, cnxml] = sample;
    const predicted = traceCnxml(cnxml, { resolve, dictionary })
      .flatMap((r) => r.rendered.match(/QZE\d+QZ/g) || [])
      .sort();
    const { html } = renderCnxmlToHtml(substituteMathLabels(cnxml, resolve), {
      moduleId,
      equationTextDictionary: dictionary,
    });
    const found = [...html.matchAll(/<mtext[^>]*>([^<]*)<\/mtext>/g)]
      .flatMap((m) => m[1].match(/QZE\d+QZ/g) || [])
      .sort();
    expect(predicted.length).toBeGreaterThan(0);
    expect(found).toEqual(predicted);
  });
});

describe('the CLI', () => {
  const tool = path.join(ROOT, 'tools', 'trace-math-label-stores.js');
  const run = (...a) => spawnSync(process.execPath, [tool, ...a], { encoding: 'utf8' });

  it('lists every key both stores hold, with where each store writes it, in --json', () => {
    const r = run('--book', 'efnafraedi-2e', '--json');
    const out = JSON.parse(r.stdout);
    const overlay = JSON.parse(
      fs.readFileSync(path.join(CHEMISTRY, 'math-label-map.json'), 'utf8')
    );
    const dictionary = loadEquationText(CHEMISTRY);
    expect(r.status).toBe(0);
    expect(out.keys.map((k) => k.key).sort()).toEqual(sharedKeys(overlay, dictionary).sort());
    for (const k of out.keys)
      expect(Object.keys(k).sort()).toEqual(
        ['differ', 'english', 'equationText', 'equationTextValue', 'key', 'map', 'mapValue'].sort()
      );
  });

  it('prints the keys whose two values differ first', () => {
    const r = run('--book', 'efnafraedi-2e');
    expect([r.status, /values differ/.test(r.stdout)]).toEqual([0, true]);
  });

  it('says so for a book with no equation-text.json, and exits 0', () => {
    const r = run('--book', 'liffraedi-2e');
    expect([r.status, /no glossary\/equation-text\.json/.test(r.stdout)]).toEqual([0, true]);
  });

  it('exits 1 without --book, as the other tools do', () => {
    const r = run();
    expect([r.status, /--book is required/.test(r.stderr)]).toEqual([1, true]);
  });
});

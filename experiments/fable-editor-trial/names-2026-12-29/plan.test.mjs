/**
 * The names re-request's list, its requests and its cost (§C245). The book is a small invented one in a temporary
 * folder, so nothing here depends on today's chemistry text.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildList,
  buildNamesRequests,
  clashingRulings,
  estimateCost,
  fitOutput,
  main,
} from './plan.mjs';

const EN = `<!-- SEG:m1:para:a -->
The energy of lithium and sodium.

<!-- SEG:m1:para:b -->
Nothing to see here.

<!-- SEG:m1:para:c -->
A tungsten lamp and a lithium ion battery.

<!-- SEG:m1:para:d -->
The lanthanide series, also the lanthanoid series.
`;
const MT = `<!-- SEG:m1:para:a -->
MT-texti um litín og natríum.

<!-- SEG:m1:para:b -->
Hér er ekkert að sjá.

<!-- SEG:m1:para:c -->
MT-texti: volframlampi og litíumjónarafhlaða.

<!-- SEG:m1:para:d -->
MT-texti: lantaníðaröðin, einnig lantanóíðaröðin.
`;
const FABLE = `<!-- SEG:m1:para:a -->
Orka litíns og natríums.

<!-- SEG:m1:para:b -->
Hér er ekkert að sjá.

<!-- SEG:m1:para:c -->
Volframlampi og litíumjónarafhlaða.

<!-- SEG:m1:para:d -->
Lantaníðaröðin, einnig lantanóíðaröðin.
`;
const ruling = (id, en, is) => ({
  id,
  en: [en],
  enNorm: en,
  is,
  competitors: [],
  scope: { kind: 'book' },
  scopeStatus: 'default',
  sense: null,
  kinds: ['entry'],
  sources: [],
  matchable: true,
});

let bookDir;
let list;
const layer = (dir) => path.join(bookDir, dir, 'ch01');
beforeAll(() => {
  bookDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fable-names-'));
  for (const [dir, file, text] of [
    ['02-for-mt', 'm1-segments.en.md', EN],
    ['02-mt-output', 'm1-segments.is.md', MT],
    ['02-mt-fable', 'm1-segments.is.md', FABLE],
  ]) {
    fs.mkdirSync(layer(dir), { recursive: true });
    fs.writeFileSync(path.join(layer(dir), file), text);
  }
  list = buildList({ bookDir, rerequested: ['ch01/m1'] });
});
afterAll(() => fs.rmSync(bookDir, { recursive: true, force: true }));

const build = (opts = {}) =>
  buildNamesRequests({
    list,
    bookDir,
    rulings: [ruling('energy', 'energy', 'orka'), ruling('zinc', 'zinc', 'sink')],
    prompt: 'PROMPT',
    ...opts,
  });
const sentDoc = (opts) => JSON.parse(build(opts)[0].body.messages[0].content);

describe('the segment list', () => {
  it('names each segment of Fable’s text with an off-list name, and no other', () =>
    expect(list.units[0].segments.map((s) => s.key)).toEqual([
      'm1:para:a',
      'm1:para:c',
      'm1:para:d',
    ]));

  it('says which names, and what each becomes', () =>
    expect(list.units[0].segments[0].names).toEqual([
      { element: 'lithium', from: 'litíns', to: 'liþíums' },
    ]));

  it('marks what a segment waits for', () =>
    expect(list.units[0].segments.map((s) => s.waitsFor ?? null)).toEqual([
      null,
      ['lithium-ion-battery'],
      ['oid-alternatives'],
    ]));

  it('marks a unit that already has a re-request', () =>
    expect(list.units[0].hasRerequest).toBe(true));
});

describe('a segment that waits', () => {
  const keys = (opts) => build(opts).flatMap((r) => r.segments.map((s) => s.key));

  it('is left out of the requests', () => expect(keys()).toEqual(['m1:para:a']));

  it('goes in when what it waits for is named', () =>
    expect(keys({ include: ['lithium-ion-battery'] })).toEqual(['m1:para:a', 'm1:para:c']));

  it('refuses a name that nothing waits for', () =>
    expect(() => build({ include: ['lithium'] })).toThrow(/nothing waits for lithium/));

  it('takes its unit out when nothing else is left in it', () => {
    const only = { ...list, units: [{ ...list.units[0], segments: [list.units[0].segments[1]] }] };
    expect(build({ list: only })).toEqual([]);
  });
});

describe('a request', () => {
  it('carries Fable’s text, not the machine translation', () =>
    expect(sentDoc().segments[0].is).toBe('Orka litíns og natríums.'));

  it('carries the official name of every listed element its English names, the kept ones too', () =>
    expect(sentDoc().names.map((n) => n.is)).toEqual(['liþíum', 'natríum']));

  it('carries every house term that matches, the satisfied ones too', () =>
    expect(sentDoc().terms).toEqual([{ en: ['energy'], is: 'orka' }]));

  it('leaves the module’s English out unless asked', () =>
    expect([
      sentDoc().englishContext,
      typeof sentDoc({ withContext: true }).englishContext,
    ]).toEqual([undefined, 'string']));

  it('has a key no other run uses', () => expect(build()[0].key).toBe('ch01/m1/n001'));

  it('refuses when Fable’s text has changed since the list was made', () => {
    const file = path.join(layer('02-mt-fable'), 'm1-segments.is.md');
    fs.writeFileSync(file, FABLE.replace('sjá', 'skoða'));
    try {
      expect(() => build()).toThrow(/ch01\/m1.*changed since the list was made/);
    } finally {
      fs.writeFileSync(file, FABLE);
    }
  });
});

describe('house rulings that clash with the names', () => {
  it('are found, with the text the rule gives', () =>
    expect(
      clashingRulings([
        ruling('lithium-ion-battery', 'lithium ion battery', 'Litíumjónarafhlaða'),
        ruling('energy', 'energy', 'orka'),
      ])
    ).toEqual([
      { id: 'lithium-ion-battery', is: 'Litíumjónarafhlaða', byTheRule: 'Liþíumjónarafhlaða' },
    ]));

  it('go into a request with the text the rule gives, when that is settled', () =>
    expect(
      sentDoc({ rulings: [ruling('lithium-salt', 'lithium', 'litíumsalt')] }).terms.map((t) => t.is)
    ).toEqual(['liþíumsalt']));

  it('stay out of every request while they wait for [USER]', () =>
    expect(
      sentDoc({ rulings: [ruling('lithium-ion-battery', 'lithium', 'Litíumjónarafhlaða')] }).terms
    ).toEqual([]));

  it('go in once [USER] has ruled and they are named', () =>
    expect(
      sentDoc({
        rulings: [ruling('lithium-ion-battery', 'lithium', 'Litíumjónarafhlaða')],
        include: ['lithium-ion-battery'],
      }).terms.map((t) => t.is)
    ).toEqual(['Liþíumjónarafhlaða']));
});

describe('the cost', () => {
  it('fits output tokens on answer length', () => {
    const fit = fitOutput([
      { chars: 0, tokens: 100 },
      { chars: 10, tokens: 120 },
      { chars: 20, tokens: 140 },
    ]);
    expect(fit).toEqual({ perRequest: 100, perChar: 2 });
  });

  it('is half price in a batch', () => {
    const cal = { inputTokensPerChar: 0.4, output: { perRequest: 1000, perChar: 2 } };
    const at = (batch) => estimateCost({ requests: build(), calibration: cal, batch }).expectedUsd;
    expect(at(true)).toBeCloseTo(at(false) / 2, 10);
  });
});

describe('the dry run', () => {
  it('has no flag that sends', () => expect(() => main(['--yes'])).toThrow(/--yes/));

  it('imports nothing that can send', () => {
    const source = fs.readFileSync(new URL('./plan.mjs', import.meta.url), 'utf8');
    expect(source.match(/from '[^']*(?:harness|transport|run-trial|anthropic)[^']*'/g)).toBe(null);
  });
});

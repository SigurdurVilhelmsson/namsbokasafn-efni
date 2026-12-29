/**
 * The element-names re-request (§C245, [USER] 2026-12-29): which words are off the official list, what each becomes,
 * and what an answer may change. The sentences are invented; the English anchors every judgement.
 */
import { describe, it, expect } from 'vitest';
import { offListNames, namesTarget, judgeAnswer } from './names.mjs';

const words = (en, is) => offListNames(en, is).map((h) => h.word);
const target = (en, is) => namesTarget({ en, is });

describe('a word off the official list', () => {
  it.each([
    ['lithium', 'litíum'],
    ['lithium', 'litín'],
    ['helium', 'helín'],
    ['plutonium', 'plúton'],
    ['zirconium', 'sirkóníum'],
    ['americium', 'amerísín'],
    ['protactinium', 'prótaktiníum'],
    ['gadolinium', 'gadólín'],
    ['caesium', 'sesín'],
    ['tungsten', 'volfram'],
    ['barium', 'barium'],
  ])('%s: %s', (en, is) => expect(words(`The ${en} atom`, `Um ${is} hér`)).toEqual([is]));

  it('is found inside a compound', () =>
    expect(words('lithium chloride', 'litíumklóríð leysist')).toEqual(['litíumklóríð']));

  it('is found after a prefix', () =>
    expect(words('the central beryllium atom', 'miðberyllínatómið')).toEqual([
      'miðberyllínatómið',
    ]));

  it('is found in a term marker’s text', () =>
    expect(words('[[term:helium|term-1]]', '[[term:helín|term-1]]')).toEqual(['helín']));
});

describe('a word that is left alone', () => {
  it.each([
    ['the official name', 'lithium', 'liþíum og liþíumjón'],
    ['the amino acid serine', 'the amino acid serine', 'amínósýran serín'],
    ['a word that only ends like cerium', 'cerium in glycerin', 'glýserín'],
    ['the mineral beryl', 'beryllium in beryl', 'steindin beryll'],
    ['a Latin name the English quotes', 'sodium, Na (from [[i:natrium]])', 'Na (úr [[i:natrium]])'],
    ['the house word for actinide', 'actinium and the actinides', 'aktiníðar'],
    ['a web address', 'potassium http://x.is/potassium.php', 'sjá http://x.is/potassium.php'],
    ['a marker’s id', 'helium [[xref:helium]]', '[[xref:helium]]'],
    ['the person', 'einsteinium, after Einstein', 'eftir Einstein'],
    ['“the row”', 'the row with rhodium', 'röðin, röðina og röðinni'],
    ['“the colour”', 'lithium colours the flame', 'litinn, litina og litinn'],
    ['“little”', 'a little lithium', 'lítinn hluta'],
    ['“cooling”', 'cooling with potassium', 'kæling og kælingu'],
    ['“the ability”', 'the ability of hafnium', 'hæfnin og hæfninni'],
    ['a polonium-like word with no polonium in the English', 'the element', 'pólon'],
  ])('%s', (_what, en, is) => expect(words(en, is)).toEqual([]));

  it('the mineral zircon, in the one segment that names both', () => {
    const at = { segmentId: 'm68700:problem:fs-idp42865184' };
    const hits = offListNames('zirconium in zircon', 'sirkóníums í sirkoni', at);
    expect(hits.map((h) => h.word)).toEqual(['sirkóníums']);
  });
});

describe('the text by the rule', () => {
  it.each([
    ['nominative', 'lithium', 'litín', 'liþíum'],
    ['genitive', 'lithium', 'litíns', 'liþíums'],
    ['dative, as BÍN gives it first', 'osmium', 'osmíni', 'osmíum'],
    ['the definite form', 'strontium', 'strontínið', 'strontíumið'],
    ['a compound keeps its tail', 'helium', 'helínatómsins', 'helíumatómsins'],
    ['a capital stays', 'plutonium', 'Plútons', 'Plútóníums'],
    ['tungsten in the dative', 'tungsten', 'volframi', 'wolframi'],
    ['lanthanum in the dative', 'lanthanum', 'lantani', 'lanþani'],
    ['the lanthanides', 'lanthanides', 'lantaníðar', 'lanþaníðar'],
    ['the prefix stays', 'beryllium', 'miðberyllínatómið', 'miðberyllíumatómið'],
  ])('%s', (_what, en, is, want) => expect(target(en, is)).toBe(want));

  it('changes nothing but the names', () =>
    expect(target('Lithium, [[sub:2]] helium', 'Litín, [[sub:2]] og  helíns.')).toBe(
      'Liþíum, [[sub:2]] og  helíums.'
    ));
});

describe('an answer', () => {
  const en = 'The energy of lithium is lower.';
  const sent = 'Orka litíns er lægri.';
  const judge = (answer) => judgeAnswer({ en, sent, answer }).verdict;

  it('passes when it is the text by the rule', () =>
    expect(judge('Orka liþíums er lægri.')).toBe('equals-target'));

  it('is set apart when the name has another inflection than the rule gives', () =>
    expect(judge('Orka liþíumsins er lægri.')).toBe('names-only'));

  it('is read by a person when anything else changed', () =>
    expect(judge('Orkan í liþíums er lægri.')).toBe('other-change'));

  it('is read by a person when only a space changed', () =>
    expect(judge('Orka liþíums er  lægri.')).toBe('other-change'));

  it('fails when an unofficial name is left', () => expect(judge(sent)).toBe('name-left'));

  it('fails when it is missing', () => expect(judge(null)).toBe('not-answered'));

  it('fails when a marker changed', () =>
    expect(judgeAnswer({ en, sent: 'litín[[sub:2]]', answer: 'liþíum[[sub:3]]' }).verdict).toBe(
      'refused-markers'
    ));

  it('fails when a name became another element’s', () =>
    expect(judge('Orka helíums er lægri.')).toBe('other-change'));
});

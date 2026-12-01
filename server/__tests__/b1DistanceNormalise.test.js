// server/__tests__/b1DistanceNormalise.test.js
//
// Normalisation for the B1 distance library (design §8.1). Arrays are compared by value.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { normaliseForDistance } = require('../lib/b1Distance');

const norm = (t, en = '') => normaliseForDistance(t, en);

describe('normaliseForDistance', () => {
  it('editor_view_is_the_acceptance_view', () => {
    expect(norm('\\[\\[MATH:4\\]\\]').chars).toEqual(norm('[[MATH:4]]').chars);
  });

  it('nfc_makes_composed_and_decomposed_equal', () => {
    const composed = 'á';
    const decomposed = 'á';
    expect(norm(decomposed).chars).toEqual(norm(composed).chars);
    expect(norm(decomposed).words).toEqual(norm(composed).words);
  });

  it('icelandic_letters_are_one_char_each', () => {
    expect(norm('þðæö').chars).toEqual(['þ', 'ð', 'æ', 'ö']);
  });

  it('math_is_one_token_in_chars_and_words', () => {
    const r = norm('[[MATH:1]]kg');
    expect(r.chars).toEqual(['[[MATH:1]]', 'k', 'g']);
    expect(r.words).toEqual(['[[MATH:1]]', 'kg']);
  });

  it('different_math_markers_are_different_tokens', () => {
    expect(norm('[[MATH:1]]').chars).not.toEqual(norm('[[MATH:2]]').chars);
  });

  it('kept_inner_text_joins_its_word', () => {
    expect(norm('H[[sub:2]]O').words).toEqual(['H2O']);
  });

  it('attribute_after_last_bar_is_dropped', () => {
    expect(norm('[[em:áhersla|emphasis-one]]').chars).toEqual(norm('áhersla').chars);
  });

  it('nested_markers_keep_their_text', () => {
    expect(norm('[[term:osmotic pressure ([[i:Π]])|term-1]]').chars).toEqual(
      norm('osmotic pressure (Π)').chars
    );
  });

  it('bare_xref_is_one_token_keyed_on_its_target', () => {
    expect(norm('[[xref:CNX_Chem_05_02]]').chars).toEqual(['[[xref:CNX_Chem_05_02]]']);
    expect(norm('[[xref:Figure 5.2|CNX_Chem_05_02]]').chars).toEqual(norm('Figure 5.2').chars);
  });

  it('words_keep_internal_hyphens_and_apostrophes', () => {
    expect(norm('van’t Hoff-stuðull, sjá.').words).toEqual(['van’t', 'Hoff-stuðull', 'sjá']);
  });

  it('unknown_marker_type_throws', () => {
    expect(() => norm('[[zz:text]]')).toThrow(/zz/);
  });

  it('unclosed_marker_is_literal_and_counted', () => {
    const r = norm('a [[i:b');
    expect(r.chars).toEqual(norm('a [[i:b').chars);
    expect(r.chars.join('')).toBe('a [[i:b');
    expect(r.malformed).toBe(1);
  });

  it('whitespace_is_trimmed_only', () => {
    expect(norm('  a  b ').chars).toEqual(['a', ' ', ' ', 'b']);
  });

  it('lb_and_rb_are_the_brackets_they_escape', () => {
    expect(norm('[[lb:]]x[[rb:]]').chars).toEqual(['[', 'x', ']']);
  });

  it('attribute_cut_is_at_the_last_top_level_bar', () => {
    expect(norm('[[term:a [[xref:b|c]] d|t]]').chars).toEqual(norm('a b d').chars);
    expect(norm('[[em:a|b|c]]').chars).toEqual(norm('a|b').chars);
  });

  it('bare_keep_marker_is_literal_and_counted', () => {
    // A keep-type marker with no body has no text to keep; like an unclosed opener it stays literal and is counted.
    const r = norm('a [[i]] b');
    expect(r.chars.join('')).toBe('a [[i]] b');
    expect(r.malformed).toBe(1);
    expect(norm('[[xref]] x').chars.join('')).toBe('[[xref]] x');
    expect(norm('[[xref]] x').malformed).toBe(1);
    // Controls: a well-formed keep marker is not malformed, and a bare unknown type still throws.
    expect(norm('[[i:b]]').malformed).toBe(0);
    expect(() => norm('[[zz]]')).toThrow(/zz/);
  });

  it('literal_marker_with_a_body_is_literal_and_counted', () => {
    // `[[lb:]]` and `[[rb:]]` are empty-body escapes; a body is not the escape, so the marker stays literal.
    const r = norm('x[[lb:xyz]]y');
    expect(r.chars.join('')).toBe('x[[lb:xyz]]y');
    expect(r.malformed).toBe(1);
    expect(norm('[[rb:q]]').chars.join('')).toBe('[[rb:q]]');
    expect(norm('[[rb:q]]').malformed).toBe(1);
    // Control: the empty-body escape is the bracket, and not malformed.
    expect(norm('[[lb:]]').chars).toEqual(['[']);
    expect(norm('[[lb:]]').malformed).toBe(0);
  });

  it('bare_literal_marker_is_literal_and_counted', () => {
    // Only the empty-body escape is the bracket. tools/lib/exercise-html.js emits `[[lb:]]` and refuses a bare
    // `[[lb]]` as a stray `[[`, so here a bare one stays literal and is counted, like `[[i]]`.
    const r = norm('x[[lb]]y');
    expect(r.chars.join('')).toBe('x[[lb]]y');
    expect(r.malformed).toBe(1);
    expect(norm('[[rb]]').chars.join('')).toBe('[[rb]]');
    expect(norm('[[rb]]').malformed).toBe(1);
    // Control: the empty-body escape is still the bracket, and not malformed.
    expect(norm('[[rb:]]').chars).toEqual([']']);
    expect(norm('[[rb:]]').malformed).toBe(0);
  });

  it('stray_closer_is_literal_and_counted', () => {
    const r = norm('x ]] y');
    expect(r.chars.join('')).toBe('x ]] y');
    expect(r.malformed).toBe(1);
  });
});

/**
 * [USER] RULING 2026-09-04 — A SHORT MATH ABBREVIATION KEEPS ITS ENGLISH BY
 * DEFAULT. Localization is opt-in, via an explicit allowlist.
 *
 * The trigger was `E°cell` rendering as `Eker°` in published chemistry
 * (`17-key-terms.html`), alongside `Ekerfis°` from `sys → kerfi`. `cell` really
 * does mean *ker*, but **`E°cell` is international formula convention** — this is
 * the §C82 ③ wrong-REGISTER class: an entry correct for the WORD and wrong for
 * the SYMBOL, exactly like `ln → náttúrlegur logri` ruining `S = k ln W`.
 *
 * 🔴 THE GUARD MUST OUTRANK THE CURATED OVERLAY, and that is the whole point.
 * `cell → ker` IS an overlay entry — a deliberate curation — so a rule that only
 * gated the glossary would change nothing. CLAUDE.md records that the overlay is
 * checked first and outranks the symbol guard; this ruling narrows that for short
 * tokens.
 *
 * ⚠️ WHY THE DEFAULT IS INVERTED RATHER THAN THE MAP HAND-EDITED. Editing the 43
 * short entries fixes today's corpus and nothing else: `inventory-math-labels.js`
 * regenerates the skeleton from source and a later curation pass re-fills them.
 * A default enforced in code holds without anyone remembering it.
 *
 * ⚠️ §C295 ([USER] 2026-12-05): these rulings are provisional, so the tests below pin the RULE,
 * never a label. They use labels of their own (built from SHORT_LABEL_MAX, so the threshold is
 * not pinned either), and they check the ruled and allow-listed sets as they stand. A reversal —
 * `cell` localized, `rxn` returned to English — moves a label between those sets and keeps
 * every test here green. The labels named above are the dated history.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveLabel } from '../lib/math-label-substitute.js';
import {
  LOCALIZABLE_SHORT_LABELS,
  RULED_ENGLISH_SHORT_LABELS,
  SHORT_LABEL_MAX,
} from '../lib/math-label-inventory.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Labels of the test's own: SHORT is exactly SHORT_LABEL_MAX letters, LONG one more. No book
// carries them, so no ruling can reach them.
const SHORT = 'qzxwvu'.slice(0, SHORT_LABEL_MAX);
const LONG = 'qzxwvu'.slice(0, SHORT_LABEL_MAX + 1);
// The ruled labels, read as labels: `.keys()` serves a Set and a Map alike.
const RULED = [...RULED_ENGLISH_SHORT_LABELS.keys()];

describe('short math labels keep English unless allow-listed', () => {
  it('PRECONDITION: the test-owned labels are short and long as intended, and on neither list', () => {
    expect([SHORT.length, LONG.length]).toEqual([SHORT_LABEL_MAX, SHORT_LABEL_MAX + 1]);
    for (const t of [SHORT, LONG]) {
      expect(LOCALIZABLE_SHORT_LABELS.has(t), t).toBe(false);
      expect(RULED, t).not.toContain(t);
    }
  });

  it('🔴 an overlay TRANSLATION of a short label is refused (the E°cell → Eker° defect)', () => {
    const r = resolveLabel(SHORT, { overlay: { [SHORT]: 'ÞÝTT' } });
    expect([r.value, r.source]).toEqual([SHORT, 'english-short-default']);
  });

  it('🔴 every label the 2026-09-04 ruling named keeps its English while it stays ruled', () => {
    // Reads RULED_ENGLISH_SHORT_LABELS as it stands: a ruling reversed leaves that set, so this
    // stays green. CONTROL: the entries are labels (strings), not [label, entry] pairs.
    expect(RULED.every((t) => typeof t === 'string')).toBe(true);
    for (const t of RULED) {
      expect(resolveLabel(t, { overlay: { [t]: 'ÞÝTT' } }).value, `overlay for ${t}`).toBe(t);
      expect(
        resolveLabel(t, { glossaryMap: new Map([[t, 'ÞÝTT']]) }).value,
        `glossary for ${t}`
      ).toBe(t);
    }
  });

  it('🔴 every allow-listed short label localizes through the overlay (rxn → hvarf since 2026-09-19)', () => {
    // Reads LOCALIZABLE_SHORT_LABELS as it stands. resolveLabel takes no allowlist argument, so
    // the localizing path can only be shown on the live list; the non-empty test below keeps
    // this from passing over an empty one.
    for (const t of LOCALIZABLE_SHORT_LABELS) {
      expect(resolveLabel(t, { overlay: { [t]: 'ÞÝTT' } }).value, `overlay for ${t}`).toBe('ÞÝTT');
    }
  });

  it('the glossary cannot reach a short label either — the overlay is not the only route', () => {
    const glossaryMap = new Map([[SHORT, 'ÞÝTT']]);
    expect(resolveLabel(SHORT, { glossaryMap }).value).toBe(SHORT);
  });

  it('CONTROL — the glossary does reach a LONG label, so the test above can fail', () => {
    const glossaryMap = new Map([[LONG, 'ÞÝTT']]);
    expect(resolveLabel(LONG, { glossaryMap }).value).toBe('ÞÝTT');
  });

  it('🔴 CONTROL — a LONG label is untouched by this rule', () => {
    // The ruling is about 2-4 letter abbreviations. `cathode` (7) still localizes.
    expect(resolveLabel('cathode', { overlay: { cathode: 'katóða' } }).value).toBe('katóða');
  });

  it('a self-map still reports overlay-self, so collision MASKING keeps working', () => {
    // loadMathLabelResolver annotates a glossary collision as "masked" via
    // source.startsWith('overlay'). Short-circuiting before the overlay would
    // silently un-mask every 2-3 char entry (at, si, ppm) in that report.
    expect(resolveLabel('at', { overlay: { at: 'at' } }).source).toBe('overlay-self');
  });

  it('an EMPTY overlay value can no longer be auto-upgraded by the glossary', () => {
    // When this was written, 7 entries (con, dep, eff, ele, frz, sub, tet) were empty, i.e.
    // "pending": they fall through and the glossary may translate them later. For short
    // tokens that upgrade is now refused.
    const glossaryMap = new Map([[SHORT, 'samtenging']]);
    expect(resolveLabel(SHORT, { overlay: { [SHORT]: '' }, glossaryMap }).value).toBe(SHORT);
  });

  it('CONTROL — an empty overlay value on a LONG label does fall through to the glossary', () => {
    const glossaryMap = new Map([[LONG, 'samtenging']]);
    expect(resolveLabel(LONG, { overlay: { [LONG]: '' }, glossaryMap }).value).toBe('samtenging');
  });

  it('the allowlist is non-empty and holds only short tokens — a vacuous list would pass everything', () => {
    expect(LOCALIZABLE_SHORT_LABELS.size).toBeGreaterThan(0);
    for (const t of LOCALIZABLE_SHORT_LABELS) {
      expect([...t].length, `${t} is not short`).toBeLessThanOrEqual(SHORT_LABEL_MAX);
      expect(t, `${t} must be lowercase`).toBe(t.toLowerCase());
    }
  });
});

describe('over the real chemistry overlay', () => {
  const mapPath = path.join(REPO_ROOT, 'books/efnafraedi-2e/math-label-map.json');
  const overlay = JSON.parse(fs.readFileSync(mapPath, 'utf8'));

  it('🔴 no short, non-allow-listed key resolves to anything but its English', () => {
    const offenders = [];
    for (const key of Object.keys(overlay)) {
      if ([...key].length > SHORT_LABEL_MAX) continue;
      if (LOCALIZABLE_SHORT_LABELS.has(key.toLowerCase())) continue;
      const r = resolveLabel(key, { overlay });
      if (r.value !== key) offenders.push(`${key} -> ${r.value}`);
    }
    expect(offenders).toEqual([]);
  });

  it('CONTROL — every allow-listed key this map translates DOES still localize', () => {
    // Which keys these are is read from the map and the allowlist, never named here (§C295):
    // the set is computed from the values, and resolveLabel must agree with it on every key.
    const translates = (k) => {
      const v = String(overlay[k] ?? '').trim();
      return v.length > 0 && v !== k && v !== k.toLowerCase();
    };
    const expected = Object.keys(overlay).filter(
      (k) => LOCALIZABLE_SHORT_LABELS.has(k.toLowerCase()) && translates(k)
    );
    const localized = expected.filter((k) => resolveLabel(k, { overlay }).value !== k);
    // Non-vacuity: if this is empty the previous test proves nothing, because
    // "everything renders English" would satisfy it trivially.
    expect(expected.length).toBeGreaterThan(0);
    expect(localized).toEqual(expected);
  });
});

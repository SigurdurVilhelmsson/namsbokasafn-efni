# B1 PR 3 — the distance library, active time and calibration — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build what the B1 analysis computes from: two independent edit distances over normalised text, active time
from tick rows, a scripted calibration that shows the whole chain reproduces known truths, and the runbook for
[USER]'s stopwatch check.

**Architecture:** Two pure libraries, `server/lib/b1Distance.js` (normalisation, a marker table, Wagner–Fischer and
Hyyrö's bit-parallel algorithm, which must agree on every pair) and `server/lib/b1ActiveTime.js` (active time,
lookup time, loss, clock anomalies, overlap and active stretches over tick rows). A test-only server entry
(`server/e2e/calibration-server.js`) lists a calibration consent text and starts the real server only on a throwaway
database. A Playwright project drives the real tick client against it, reads the throwaway research file, and
compares the computed active time with each case's truth. A report script prints a throwaway file's sessions and
stretches for the stopwatch check.

**Tech Stack:** Node 22, better-sqlite3 (server tree only), Vitest (unit), Playwright 1.65.1 (E2E, `page.clock`).

**Spec:** `docs/superpowers/specs/2026-11-28-b1-measurement-protocol-ticks-calibration-design.md` §8, read with its
✏️ AMENDED 2026-11-29 and 2026-11-30 blocks (they change §7.3, §7.4, §7.5 and §7.9, which §8 reads). The protocol
draft `docs/research/b1-measurement-protocol.md` P4, P5, P6, P8 and P15 state what the code computes.

## Global Constraints

- **No Claude Code session reads research data** (CLAUDE.md § Purpose). Every test uses synthetic rows or the
  calibration's throwaway file, which holds synthetic data. No script in this PR prints anything per editor.
- **Production gains no switch.** Capture is switched on only by `server/e2e/calibration-server.js` through
  `researchConsentText._setTestApprovedTexts`. No environment variable or flag in `server/index.js` changes it.
- **The calibration entry and the report script refuse any database outside `os.tmpdir()`**, including an unset
  `SESSIONS_DB_PATH` (which resolves to production's file through `resolveDbPath()`).
- **Values are compared by value, never by count** (design §8.4, §10). A row count is never the evidence.
- **Every regression test is run red first:** against the broken code, or against a planted mutant for a test-only
  change. A mutant is planted on a golden copy (`cp` first, restore from it, `cmp` after every round); never
  `git checkout --` and never `git stash` to undo one (CLAUDE.md).
- **A failing calibration case is a finding about PR 2's client or server.** It goes to [USER] with the evidence. The
  truth, the one-tick tolerance and the case's emulation are never adjusted to make it pass.
- **Analysis parameters are arguments.** `idleThresholdMs`, `lookupLimitMs` and `lossLimitShare` are not ruled yet
  (P15 items 2, 3, 6). The libraries take them as parameters and never read a default. Tests and the calibration
  choose their own values and say so.
- **Server modules are CommonJS; test files import vitest and use `createRequire`** (copy the header from
  `server/__tests__/importConcepts.test.js`). `better-sqlite3` resolves only from `server/`.
- **E2E login ids are fixed numbers.** None is computed from a clock (#857's guard,
  `server/__tests__/e2eLoginIdsAvoidSeededUsers.test.js`). Test code dials the server by the name `localhost`, never
  `127.0.0.1` (#855's guard).
- **Comments cite design sections, protocol sections or plain reasons**, never a build ledger. Write [USER], never a
  name. Nothing names a grant or fund.
- **The full gate before the PR:** `npm test`, `npm run lint`, `npm run format:check`, `npm run docs:check`, and
  `cd server && CI=1 npm run test:e2e`.

## Measured before this plan (2026-11-30, Playwright 1.65.1, headless Chromium)

- **Every page reads visible and focused.** A background tab in the same context, a page in a second context and a
  CDP-minimised window all report `visibilityState === 'visible'` and `document.hasFocus() === true`. No `blur`,
  `focus` or `visibilitychange` event fires on `bringToFront`. So no real away, blur or unfocused tab can be produced
  in CI.
- **The tick client's away handlers accept any event.** `onVisibility`, `onBlur` and `onFocus` in
  `server/public/js/activity-ticks.js` read `document.visibilityState` and `document.hasFocus()` live and do not
  check `isTrusted` (only activity does). So a page-side shim can drive them (call 9).
- **`page.clock` drives both clocks and the timers.** After `clock.install()`, `clock.runFor(15000)` fires a 5 s
  interval three times, and `performance.now()` and `Date.now()` both move 15 000 ms. `fastForward` fires the
  interval once (coalesced), so the spec uses `runFor`. `setSystemTime` moves `Date.now()` only.
- **A native dialog blocks the page's clock.** `clock.fastForward` called while a `confirm()` is open does not
  return. With the installed clock running freely, real time flows into `performance.now()`: a dialog held 3 s
  measured 3006 ms.
- **A renamed research file reads as unavailable.** `researchDb.peekHandle()` returns the handle only while
  `stillAtPath()` (same inode and device at the path) holds, and the session and tick paths use only `peekHandle`.
  Renaming the file back restores it. A `getHandle()` call during the window closes the handle, and then only the
  outage monitor's real 5-minute timer or another `getHandle()` caller reopens it.

## Calls beyond the spec, for [USER] to check

1. **The editor view moves into `tools/lib/mt-normalize.cjs`.** `acceptanceService.editorViewOf` is not exported,
   and requiring the service pulls the editorial database module into a pure library. The function moves verbatim
   into `mt-normalize.cjs`, which already holds the three steps it composes, and `acceptanceService` imports it from
   there. MT acceptance runs the same code.
2. **A one-token marker is one element of a token array**, its own canonical text (for example `[[MATH:3]]`), not a
   private-use code point. The distance is the same, since Levenshtein needs only equality. A bare `[[xref:id]]` or
   `[[docref:target]]` cannot be given a code point without a collision-prone hash.
3. **The marker table (P15 item 10's proposal), classified by shape:**
   - *keep inner text*: `i`, `b`, `u`, `em`, `sc`, `sub`, `sup`, `span`, `term`, `fn`, `link`, and `xref` and
     `docref` when they carry a text part (`[[xref:text|id]]`). An attribute after the last top-level `|` (a class,
     an id, a url, a target) is dropped;
   - *one token*: `MATH`, `MEDIA`, `TABLE`, `BR`, `SPACE`, and a bare `[[xref:id]]` or `[[docref:target]]`, keyed on
     the whole marker, so a changed target is one substitution;
   - `lb` and `rb`: the literal character they stand for, once Task 1 confirms in `tools/cnxml-extract.js` what they
     encode;
   - *drop*: nothing.

   Markers nest (chemistry's `02-for-mt` holds 452 openers inside a `term` body), so inner text is normalised
   recursively. A well-formed marker of a type the table lacks throws, so a new marker type stops the analysis
   instead of counting wrongly. An unclosed `[[` is kept as literal characters and counted in the result's
   `malformed`.
4. **Whitespace is trimmed at both ends and otherwise kept.** The editor view already joins hard wraps.
5. **Overlap is placed on the wall clock.** A record's active span is
   `[wallMs − durMs, wallMs − durMs + activePart)`. The intersecting span is subtracted from the later-issued session
   (`issuedMs`, then `sessionId`) and reported as its `overlapMs`, so per-session totals sum to the union. This is the
   one place the analysis reads the wall clock, and a session with a clock anomaly can be misplaced; the protocol
   (P15 item 7) can rule otherwise.
6. **A clock anomaly is P15 item 8's one-tick rule:** for consecutive records `a`, `b` of a session,
   `|(b.wallMs − a.wallMs) − (b.durMs + (b.awayMs ?? 0))| > tickMs`, skipping the pair when `a` is a tick whose
   `idleMs ≥ idleCapMs − tickMs` (ticking stopped at the cap and resumed). `research-tick-health.js` keeps its own
   60-second instrument-health rule unchanged; the two answer different questions.
7. **`b1Params.js` gains the four analysis keys, as `null`:** `IDLE_THRESHOLD_MS`, `IDLE_SENSITIVITY_RANGE_MS`,
   `LOOKUP_LIMIT_MS` and `LOSS_LIMIT_SHARE`, matching the protocol block. The report script reads them as defaults,
   and the freeze PR fills the block and the constants together (design §6.5 step 5).
8. **Loss counts against `max(finalSeq, highest received seq)`,** so a session whose end row is lower than a received
   number never reads as negative loss.
9. **Presence is emulated in the calibration; everything else is real.** An init script
   (`server/e2e/helpers/presence.js`) makes `document.visibilityState` and `document.hasFocus()` controllable per page and dispatches
   `blur`, `visibilitychange` and `focus` in the order a browser does. The client's own handlers, timer, transport,
   the server, the research file and the analysis all run unchanged. Each case below says what is emulated.
10. **A killed tab keeps no known end.** §8.4's table says its `final_seq` arrives with the next session request, but
    the AMENDED 2026-11-29 block sends only entries a page marked ended at `pagehide`. The case asserts the
    amended behaviour: the killed session counts as *end unknown* and the other session is unaffected.
11. **The outage is emulated by renaming the research file away and back** (the at-path check above). No switch is
    added.
12. **Consent goes through the real route.** The calibration seed adds editors and assignments only. Each case's
    editor consents (or declines) by `POST /api/research/consent` with `{decision, textVersion: 'b1-calibration'}`,
    which also mints the editor key the real way.
13. **One consenting editor per case,** so cases cannot overlap each other (overlap is per editor key) and the
    withdrawal case deletes only its own rows.
14. **The calibration server's output goes to a log file** in the throwaway directory, because Playwright's piped
    `webServer` output is not readable from a spec.
15. **The modal case runs on the free-running page clock** (`clock.resume()` while the dialog is open), because a
    dialog blocks the page and its clock cannot be advanced then.

## Review Focus

1. **Composed against decomposed Icelandic letters** (`á` as one code point or as `a` + U+0301) must give distance 0
   at both levels, or every editor who types on a different keyboard inflates the figure. → Task 1,
   `nfc_makes_composed_and_decomposed_equal`.
2. **A final text holding a marker type the extractor never emitted, or an unclosed `[[`,** must stop loudly (an
   unknown type) or be counted (malformed), never silently tokenised. → Task 1, `unknown_marker_type_throws` and
   `unclosed_marker_is_literal_and_counted`.
3. **Segments whose token count crosses a 32-bit block boundary** (31, 32, 33, 63, 64, 65 tokens) are where a
   bit-parallel implementation breaks. → Task 2, `bit_parallel_agrees_across_block_boundaries`.
4. **Records arriving in any order**, as a query without `ORDER BY` would return them, must give the same result as
   sorted input. → Task 3, `input_order_does_not_change_the_result`.
5. **The report script pointed at a real research file** must refuse before opening anything. → Task 5,
   `refuses_a_path_outside_the_temporary_directory`.

---

### Task 1: The editor view, normalisation and the marker table

**Files:**
- Modify: `tools/lib/mt-normalize.cjs` (add and export `editorViewOf`)
- Modify: `server/services/acceptanceService.js` (delete the local `editorViewOf`; import it from `mt-normalize.cjs`)
- Create: `server/lib/b1Distance.js`
- Test: `server/__tests__/b1DistanceNormalise.test.js`, `server/__tests__/b1DistanceMarkerCorpus.test.js`

**Interfaces:**
- Produces: `editorViewOf(enContent: string, storedText: string|null): string|null` in `mt-normalize.cjs`, the body
  moved verbatim.
- Produces, from `b1Distance.js`:
  - `MARKER_CLASSES: Readonly<Record<string, 'keep' | 'token' | 'literal'>>`, one entry for every type in
    `tools/lib/marker-types.json`. `xref` and `docref` are `'keep'`, and their bare form becomes a token by shape.
  - `normaliseForDistance(storedText: string, enContent: string): {chars: string[], words: string[],
    malformed: number}`.

- [ ] **Step 1: Move `editorViewOf`.** Move the function verbatim into `mt-normalize.cjs`, export it, and import it
  in `acceptanceService.js`. Run `npx vitest run server/__tests__/acceptance*.test.js server/__tests__/segmentParser*.test.js`
  (every acceptance test). Expected: as green as on `main`; this is a move, with no behaviour to test red.
- [ ] **Step 2: Write the failing normalisation tests** in `b1DistanceNormalise.test.js`. Each one compares arrays by
  value:
  - `editor_view_is_the_acceptance_view`: for one stored text holding a backslash-escaped marker
    (`'\\[\\[MATH:4\\]\\]'`), `normaliseForDistance(t, en).chars` equals that of the unescaped text.
  - `nfc_makes_composed_and_decomposed_equal`: `'á'` (U+00E1) and `'á'` give equal `chars` and `words`.
  - `icelandic_letters_are_one_char_each`: `normaliseForDistance('þðæö', '').chars` is `['þ','ð','æ','ö']`.
  - `math_is_one_token_in_chars_and_words`: `'[[MATH:1]]kg'` gives chars `['[[MATH:1]]','k','g']` and words
    `['[[MATH:1]]','kg']`; `'[[MATH:1]]'` and `'[[MATH:2]]'` give different tokens.
  - `kept_inner_text_joins_its_word`: `'H[[sub:2]]O'` gives words `['H2O']`.
  - `attribute_after_last_bar_is_dropped`: `'[[em:áhersla|emphasis-one]]'` and `'áhersla'` give equal chars.
  - `nested_markers_keep_their_text`: `'[[term:osmotic pressure ([[i:Π]])|term-1]]'` gives the chars of
    `'osmotic pressure (Π)'`.
  - `bare_xref_is_one_token_keyed_on_its_target`: `'[[xref:CNX_Chem_05_02]]'` gives chars `['[[xref:CNX_Chem_05_02]]']`;
    `'[[xref:Figure 5.2|CNX_Chem_05_02]]'` gives the chars of `'Figure 5.2'`.
  - `words_keep_internal_hyphens_and_apostrophes`: `"van’t Hoff-stuðull, sjá."` gives words
    `['van’t', 'Hoff-stuðull', 'sjá']`. The word pattern is letters, digits and combining marks
    (`[\p{L}\p{N}\p{M}]+`), joined by single U+002D, U+2010, U+0027 or U+2019 between two such runs.
  - `unknown_marker_type_throws`: `'[[zz:text]]'` throws an error whose message names `zz`.
  - `unclosed_marker_is_literal_and_counted`: `'a [[i:b'` gives the chars of `'a [[i:b'` and `malformed: 1`.
  - `whitespace_is_trimmed_only`: `'  a  b '` gives chars `['a',' ',' ','b']`.
- [ ] **Step 3: Run them.** `npx vitest run server/__tests__/b1DistanceNormalise.test.js`. Expected: FAIL, module
  not found.
- [ ] **Step 4: Confirm `lb` and `rb`.** Read what `tools/cnxml-extract.js` emits them for and give each the literal
  character it stands for. If either is not a stand-in for one character, stop and report it before classifying it.
- [ ] **Step 5: Implement `b1Distance.js`'s normalisation.** In order: `editorViewOf`, NFC, trim, then one
  recursive-descent pass over `[[type:body]]` and `[[TYPE]]` markers, tracking nesting depth so a body's `]]` is
  found at depth 0. One token per `'token'` marker, its inner text recursively for `'keep'` (cut at the last `|` at
  depth 0 for an attribute), literal text for an unclosed opener. Then chars are code points, with a token as one
  element. Words come from the joined text, with each token a word of its own at its position.
- [ ] **Step 6: Run them.** Expected: PASS.
- [ ] **Step 7: Write the corpus-anchored table test** `b1DistanceMarkerCorpus.test.js`:
  - `every_marker_type_the_taxonomy_lists_is_classified`: the keys of `MARKER_CLASSES` equal the types in
    `tools/lib/marker-types.json`;
  - `every_marker_type_in_the_study_books_is_classified`: for each book in `STUDY_BOOKS`
    (`server/lib/researchScope.js`), every `[[type` prefix (pattern `/\[\[([A-Za-z][\w-]*)(?=[:|\]])/g`, as
    `tools/__tests__/api-translate-span-marker.test.js` uses) found in `02-for-mt/`, `02-mt-output/` and
    `02-mt-fable/` is a key of `MARKER_CLASSES`. A control asserts that more than ten distinct types were found, so an
    empty walk cannot pass;
  - `every_segment_in_the_study_books_normalises`: `normaliseForDistance` runs on every Icelandic segment of those
    two layers without throwing, and `malformed` totals are reported in the test's output.
- [ ] **Step 8: Run it red, then green.** Plant a mutant on a golden copy of `b1Distance.js` (delete `MEDIA` from
  `MARKER_CLASSES`), run the test, and see it name `MEDIA`. Restore from the golden copy, `cmp`, and run again.
  Expected: PASS. Record the runtime; if the segment walk exceeds 20 s, restrict it to the frozen study units listed
  in `books/efnafraedi-2e/freeze/` and say so in the test's comment.
- [ ] **Step 9: Commit** `refactor(acceptance): move editorViewOf into mt-normalize` (Step 1, separately), then
  `feat(b1): normalisation and the marker table for the distance library (design §8.1)`.

### Task 2: Two independent edit distances

**Files:**
- Modify: `server/lib/b1Distance.js`
- Test: `server/__tests__/b1DistanceAlgorithms.test.js`, `server/__tests__/b1DistanceLayers.test.js`

**Interfaces:**
- Consumes: `normaliseForDistance` (Task 1); `parseSegmentRecords`, `withOccurrences`, `occurrenceKey` from
  `tools/lib/seg-markers.cjs`.
- Produces:
  - `wagnerFischer(xs: number[], ys: number[]): number` and `bitParallel(xs: number[], ys: number[]): number`, over
    integer token ids;
  - `compareImplementations(xs, ys, first, second): number`, which returns `first`'s value or throws
    `B1DistanceDisagreement` (an exported `Error` subclass carrying `level`, both values and both lengths);
  - `distance(a, b, {level: 'char' | 'word'}): number`, where `a` and `b` are `normaliseForDistance` results. It maps
    the two token arrays to ids through one shared `Map` and calls `compareImplementations` with the two real
    implementations;
  - `pairForDistance(baseRecords, finalRecords): Array<{key, segmentId, occurrence, base: string|null, final: string}>`,
    one entry per final occurrence. `base` is the base layer's **first** copy of that id (G1.12: every occurrence of
    a repeated id is served the first copy), or `null` when the base lacks the id.

- [ ] **Step 1: Write the failing hand cases** (design §8.5) in `b1DistanceAlgorithms.test.js`. Each expected value is
  worked out by hand in a comment beside it, at both levels, through `distance(normalise(a), normalise(b), …)`:
  - `one_substitution_insertion_deletion`: `'köttur'`→`'kettur'` char 1; `'kettir'`→`'kettirnir'` char 3;
    `'hestur sá'`→`'hestur'` word 1;
  - `word_swap`: `'rauður bolti'`→`'bolti rauður'` word 2, char 12 (checked with a plain Levenshtein while writing
    this plan; write the working in the comment);
  - `icelandic_letters`: `'þú'`→`'þu'` char 1; composed and decomposed `'á'` char 0;
  - `math_moved_or_changed`: `'[[MATH:1]] er'`→`'er [[MATH:1]]'` word 2; `'[[MATH:1]]'`→`'[[MATH:2]]'` char 1;
  - `marker_only_change`: `'[[i:fast efni]]'`→`'fast efni'` char 0; `'[[xref:a]]'`→`'[[xref:b]]'` char 1;
  - `duplicate_id_unit_pairs_first_copy`: base records `X:'A1'`, `X:'A2'`, final `X:'A1b'`, `X:'A1c'` →
    `pairForDistance` gives keys `X` and `X#1`, both with base `'A1'`;
  - `re_served_base_is_used`: a base record whose text differs from the pure text gives the distance to the base,
    not to the pure text;
  - `empty_texts`: `''`→`'abc'` char 3; `''`→`''` 0.
- [ ] **Step 2: Write the agreement tests** in the same file:
  - `bit_parallel_agrees_across_block_boundaries`: for lengths `[0, 1, 31, 32, 33, 63, 64, 65, 96, 130]` on each
    side, 20 pairs each from a seeded PRNG (mulberry32, seed in the test), alphabets of 2, 5 and 1000 ids:
    `bitParallel(x, y) === wagnerFischer(x, y)`;
  - `random_pairs_agree`: 2000 seeded pairs, lengths 0–200;
  - `metric_properties`: `d(x,x) = 0`, `d(x,y) = d(y,x)`, `|x|−|y| ≤ d ≤ max(|x|,|y|)` on 200 seeded pairs;
  - `disagreement_throws`: `compareImplementations([1,2],[1,3], wagnerFischer, () => 99)` throws
    `B1DistanceDisagreement` carrying both values; control: the two real implementations on the same input return 1.
- [ ] **Step 3: Run them.** `npx vitest run server/__tests__/b1DistanceAlgorithms.test.js`. Expected: FAIL, the
  functions do not exist.
- [ ] **Step 4: Implement `wagnerFischer`** (two rows) **and `bitParallel`.** This is the algorithm the tests check
  `bitParallel` against. It is Hyyrö's 2003 block form, as in Myers 1999 §4 and edlib's `calculateBlock`. `a` is cut
  into 32-row blocks. Each symbol of `b` advances every block one column, top block first, carrying the horizontal
  delta down. Row 0 is `D[0][j] = j`, so the top block's incoming delta is +1:
  ```js
  function bitParallel(a, b) {
    const m = a.length, n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const W = 32, blocks = Math.ceil(m / W);
    const peq = Array.from({ length: blocks }, () => new Map()); // id → this block's match mask
    for (let i = 0; i < m; i++) {
      const blk = peq[(i / W) | 0];
      blk.set(a[i], (blk.get(a[i]) | 0) | (1 << i % W));
    }
    const pv = new Int32Array(blocks).fill(-1); // every vertical delta +1 (D[i][0] = i)
    const mv = new Int32Array(blocks);
    const lastRow = 1 << (m - 1) % W; // row m inside the last block; rows below it are padding
    let score = m;
    for (let j = 0; j < n; j++) {
      let hin = 1;
      for (let k = 0; k < blocks; k++) {
        let eq = peq[k].get(b[j]) | 0;
        const Pv = pv[k], Mv = mv[k];
        const xv = eq | Mv;
        if (hin < 0) eq |= 1;
        const xh = (((eq & Pv) + Pv) ^ Pv) | eq; // `^` wraps the sum to 32 bits
        let ph = Mv | ~(xh | Pv);
        let mh = Pv & xh;
        const bottom = k === blocks - 1 ? lastRow : 1 << 31;
        const hout = (ph & bottom) !== 0 ? 1 : (mh & bottom) !== 0 ? -1 : 0;
        ph <<= 1;
        mh <<= 1;
        if (hin < 0) mh |= 1;
        else if (hin > 0) ph |= 1;
        pv[k] = mh | ~(xv | ph);
        mv[k] = ph & xv;
        hin = hout;
      }
      score += hin; // the last block's delta at row m
    }
    return score;
  }
  ```
  If an agreement test fails, the tests are the authority, not this outline: find the case and fix the code.
- [ ] **Step 5: Implement `compareImplementations`, `distance` and `pairForDistance`.** Run the tests. Expected:
  PASS.
- [ ] **Step 6: Write the real-layer test** `b1DistanceLayers.test.js`, `pure_mt_against_fable_layer`. For three
  chemistry modules present in both `books/efnafraedi-2e/02-mt-output/` and `02-mt-fable/` (`ch05/m68723`,
  `ch05/m68724`, and the smallest other `ch05` module present in both), pair the Icelandic segment files with `pairForDistance` (EN content from
  `02-for-mt/` for the editor view). Assert at both levels:
  - every pair's `distance` returns without throwing;
  - the total over all pairs is greater than 0 (control: the Fable layer changed some text);
  - every `distance(x, x)` is 0.
  These are committed MT layers, not research data (design §8.2). Record the runtime in the commit message.
- [ ] **Step 7: Run it red, then green.** Plant a mutant on a golden copy (change `1 << 31` to `1 << 30`), run the
  agreement and layer tests, and see them fail. Restore, `cmp`, and run again. Expected: PASS.
- [ ] **Step 8: Commit** `feat(b1): two independent edit distances that must agree (design §8.2, §8.5)`.

### Task 3: Active time

**Files:**
- Modify: `server/lib/b1Params.js` (four keys, `null`; call 7)
- Create: `server/lib/b1ActiveTime.js`
- Test: `server/__tests__/b1ActiveTime.test.js`; `server/__tests__/b1Params.test.js` stays green unchanged

**Interfaces:**
- Consumes: record and session shapes from the research tables (design §7.9 and the AMENDED 2026-11-29 block:
  `research_session_ends` holds `final_seq`).
- Produces, from `b1ActiveTime.js` (pure; no `require` of a database module):
  - `tickActivePart({durMs, idleMs}, idleThresholdMs): number` =
    `clamp(idleThresholdMs − (idleMs − durMs), 0, durMs)` (design §8.3);
  - `computeActiveTime(sessions, records, params) → {sessions: SessionResult[]}`, where:
    - `sessions` is `[{sessionId, editorKey, page, book, issuedMs, finalSeq: number|null}]`;
    - `records` is `[{sessionId, seq, kind, mode, durMs, idleMs, acts, awayMs, sameSegment, modal, wallMs,
      serverTimeMs}]`, in any order;
    - `params` is `{idleThresholdMs, lookupLimitMs, tickMs, idleCapMs, lossLimitShare: number|null}`;
    - each `SessionResult` is `{sessionId, editorKey, page, book, byMode: {[mode]: {activeMs, modalActiveMs,
      lookupMs}}, totals: {activeMs, lookupMs, recordedMs}, loss: {claimed, received, share, endKnown}, flags:
      {endUnknown, overLossLimit, clockAnomalies, overlapMs}}`;
  - `activeStretches(sessionRecords, params) → [{startWallMs, endWallMs, activeMs}]`: maximal runs of records with
    consecutive `seq`, no `awayMs` on the later record, and an active part above 0.

- [ ] **Step 1: Write the failing tests**, each comparing numbers by value on hand-built records (a builder in the
  test, `rec(seq, overrides)`), with `params = {idleThresholdMs: 30000, lookupLimitMs: 60000, tickMs: 5000,
  idleCapMs: 1800000, lossLimitShare: 0.1}`:
  - `active_part_formula`: `idleMs 0, dur 5000` → 5000; `idleMs 28000, dur 5000` → 5000 (`30000−23000` capped at
    `durMs`); `idleMs 33000, dur 5000` → 2000; `idleMs 40000, dur 5000` → 0;
  - `modal_counts_up_to_the_threshold_in_its_mode`: a modal of 12000 ms in mode `propagation` adds 12000 to
    `byMode.propagation.modalActiveMs`; one of 90000 ms adds 30000; `totals.recordedMs` keeps 90000;
  - `lookup_is_its_own_component`: `awayMs 20000, sameSegment 1` adds 20000 to `lookupMs` and nothing to `activeMs`;
    `awayMs 70000` (over the limit) and `sameSegment 0` add nothing to either;
  - `loss_against_final_seq_or_highest_seq`: seqs 1–8 and 10 received, `finalSeq 12` → claimed 12, received 9, share
    0.25, `overLossLimit` true; no end row → claimed 10, `endUnknown` true; `finalSeq 5` with seq 9 received →
    claimed 9 (call 8);
  - `clock_anomaly_one_tick_rule`: consecutive ticks whose wall step is `durMs + 6000` → 1 anomaly; `+ 4000` → 0;
    after a tick with `idleMs ≥ idleCapMs − tickMs` → 0; a record with `awayMs 20000` and wall step
    `durMs + 20000` → 0;
  - `overlap_counts_the_intersecting_span_once`: two sessions of one editor key, each with 10 active ticks whose wall
    spans overlap for 3 ticks → the later session's `overlapMs` 15000; the sum of both `totals.activeMs` equals the
    union, 85000; a third session of another key overlapping in time → `overlapMs` 0;
  - `active_stretches_split_at_idle_and_away`: 6 active ticks, 8 idle ticks past the threshold, then an away of
    20000 ms and 4 active ticks → three stretches with the expected start, end and `activeMs`;
  - `input_order_does_not_change_the_result`: the overlap fixture shuffled with a seeded PRNG gives a deep-equal
    result;
  - `parameters_are_required`: `computeActiveTime([], [], {...params, idleThresholdMs: null})` throws, and so do a
    negative `lookupLimitMs` and a `tickMs` of 0;
  - `per_editor_nothing_is_printed`: `b1ActiveTime.js` holds no `console.` and no `process.stdout` (source scan).
- [ ] **Step 2: Run them.** `npx vitest run server/__tests__/b1ActiveTime.test.js`. Expected: FAIL, module not
  found.
- [ ] **Step 3: Implement `b1ActiveTime.js`.** Sort each session's records by `seq` and ignore a repeated `seq` after
  the first. Apply call 5 for overlap, call 6 for anomalies and call 8 for loss, and validate the parameters first.
- [ ] **Step 4: Add the four keys to `B1_PARAMS`** as `null` (call 7). Run `npx vitest run
  server/__tests__/b1ActiveTime.test.js server/__tests__/b1Params.test.js server/__tests__/b1Protocol.test.js`.
  Expected: PASS. The block already holds the four as `null`, so `paramMismatches` stays empty.
- [ ] **Step 5: Run red.** Plant a mutant on a golden copy of `b1ActiveTime.js` (drop `− durMs` from the formula),
  see `active_part_formula` fail, restore, `cmp`, and run again.
- [ ] **Step 6: Commit** `feat(b1): active time, lookup, loss, clock anomalies and overlap from tick rows (design §8.3)`.

### Task 4: The throwaway guard and the calibration entry

**Files:**
- Create: `server/lib/throwawayPath.js`, `server/e2e/calibration-text.js`, `server/e2e/calibration-server.js`
- Modify: `server/__tests__/researchConsentText.test.js` (allowlist exactly one file)
- Test: `server/__tests__/throwawayPath.test.js`, `server/__tests__/calibrationServerGuard.test.js`

**Interfaces:**
- Produces:
  - `throwawayPathProblem(p: unknown): string|null`, which is `null` only when `p` is a non-empty string whose
    `path.resolve`d form lies strictly inside `fs.realpathSync(os.tmpdir())`. It resolves the nearest existing
    ancestor directory with `realpathSync`, so a symlink cannot escape;
  - `CALIBRATION_TEXT = {version: 'b1-calibration', body: <a fixed English sentence>}`, exported from
    `server/e2e/calibration-text.js`. It is a file of its own because requiring `calibration-server.js` would start
    the server; the entry and the spec both read it.

- [ ] **Step 1: Write the failing guard tests.**
  - `throwawayPath.test.js`:
    - `unset_and_empty_are_refused`: `undefined` and `''` give a problem;
    - `production_default_is_refused`: `resolveDbPath()` with `SESSIONS_DB_PATH` deleted from `process.env` gives a
      problem;
    - `outside_tmpdir_is_refused`: the repo's `pipeline-output/e2e-sessions.db` gives a problem;
    - `dotdot_escape_is_refused`: `path.join(os.tmpdir(), '..', 'x.db')` gives a problem;
    - `symlink_escape_is_refused`: a symlink inside `os.tmpdir()` pointing at a directory outside it, plus
      `/x.db`, gives a problem;
    - `inside_tmpdir_is_accepted`: `path.join(os.tmpdir(), 'b1cal-test', 'sessions.db')` (directory created) gives
      `null`.
  - `calibrationServerGuard.test.js` spawns `node server/e2e/calibration-server.js` (`spawnSync`, 20 s timeout) three
    times: with `SESSIONS_DB_PATH` unset, set to the repo's `pipeline-output/sessions.db`, and set to a path outside
    the temporary directory. Each must exit with status 2, write a line naming the problem to stderr, and print no
    listening line.
- [ ] **Step 2: Run them.** Expected: FAIL (module and entry missing).
- [ ] **Step 3: Implement `throwawayPath.js` and `calibration-server.js`.** The entry checks the guard **before
  requiring anything else from the server**. On a problem it writes the line, sets `process.exitCode = 2` and loads
  nothing more. Otherwise it calls `_setTestApprovedTexts([{version: CALIBRATION_TEXT.version, sha256: <sha256 of the
  body>}])` and then `require('../index.js')`. Requiring `index.js` starts the server, because it calls
  `app.listen(PORT, HOST, …)` unconditionally as it loads (read while writing this plan), so the override must be in
  place before the `require`.
- [ ] **Step 4: Allowlist the entry in the seam guard.** `filesNamingSeam(SERVER_DIR)` must equal
  `[MODULE_REL, 'e2e/calibration-server.js'].sort()`. Add `a_second_e2e_file_naming_the_seam_fails`: a temporary
  file under a copied tree naming the seam is reported. Run red by deleting the allowlist entry on a golden copy.
- [ ] **Step 5: Run.** `npx vitest run server/__tests__/throwawayPath.test.js
  server/__tests__/calibrationServerGuard.test.js server/__tests__/researchConsentText.test.js`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(b1): a calibration entry that starts only on a throwaway database (design §8.4)`.

### Task 5: The calibration report script

**Files:**
- Create: `server/scripts/b1-calibration-report.js`
- Test: `server/__tests__/b1CalibrationReport.test.js`

**Interfaces:**
- Consumes: `throwawayPathProblem` (Task 4), `computeActiveTime` and `activeStretches` (Task 3), `B1_PARAMS`
  (Task 3's keys).
- Produces: `readCalibrationRows(db) → {sessions, records}` (sessions joined to `research_session_ends`), exported
  for the spec, and a CLI: `node server/scripts/b1-calibration-report.js --research <file> [--idle-threshold-ms N]
  [--lookup-limit-ms N] [--json]`.

- [ ] **Step 1: Write the failing tests** on a synthetic file built in `os.tmpdir()` with `ensureResearchSchema`
  (`server/lib/researchSchema.js`), using row builders like `server/__tests__/researchTickHealth.test.js`'s:
  - `refuses_a_path_outside_the_temporary_directory`: `--research pipeline-output/research.db` exits 2 and never
    opens the file. Assert with a path that does not exist, so an open would fail differently;
  - `refuses_without_research_flag` and `refuses_unruled_threshold`: with `B1_PARAMS.IDLE_THRESHOLD_MS` null and no
    flag, exit 2 with a message naming `--idle-threshold-ms`;
  - `prints_sessions_and_stretches`: `--json` on a fixture of two sessions gives per-session mode totals, lookup,
    flags and stretches equal to `computeActiveTime`'s and `activeStretches`' output;
  - `exit_code_defaults_to_failure`: the script sets `process.exitCode = 1` on entry and 0 only after printing (a
    source check, plus a run on an unreadable file exiting non-zero).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement it.** The script opens the file `readonly` with `fileMustExist`, prints a header line saying
  the data are calibration data from a throwaway file, and uses `process.exitCode` only (CLAUDE.md: never
  `process.exit()` after a write). Times in the human output are ISO strings of `wallMs`, so [USER] can line them up
  with a stopwatch.
- [ ] **Step 4: Run.** Expected: PASS. Run red by removing the guard call on a golden copy.
- [ ] **Step 5: Commit** `feat(b1): the calibration report script, throwaway files only (design §8.6)`.

### Task 6: The calibration harness and its first cases

**Files:**
- Create: `server/e2e/calibration-paths.js`, `server/e2e/calibration-seed.js`, `server/e2e/helpers/presence.js`,
  `server/e2e/b1-calibration.spec.js`
- Modify: `server/e2e/playwright.config.js`

**Interfaces:**
- Consumes: `CALIBRATION_TEXT` (Task 4), `readCalibrationRows` (Task 5), `computeActiveTime` (Task 3),
  `deriveResearchPath` (`server/lib/researchDbPath.js`), `loginAs`/`getTestToken` (`server/e2e/helpers/auth.js`).
- Produces:
  - `calibration-paths.js` exports `{dir, sessionsDb, researchDb, logFile, port: 3457}`, with `dir` =
    `path.join(os.tmpdir(), 'namsbokasafn-b1-calibration')`;
  - `presence.js` exports `installPresence(page)` (an init script; the page starts present) and
    `setPresence(page, {visible, focused})`. Leaving focus dispatches `blur` before `visibilitychange`, and returning
    dispatches `visibilitychange` before `focus`.

- [ ] **Step 1: Add the project.** In `playwright.config.js`:
  - `webServer` becomes an array: the existing server unchanged, plus one on port 3457 whose command removes and
    recreates `dir`, runs `seed-fixture.js` then `calibration-seed.js` with `SESSIONS_DB_PATH=sessionsDb`, and starts
    `calibration-server.js` with the same `JWT_SECRET` and `RATE_LIMIT_MAX` as the first server and
    `> logFile 2>&1`;
  - the `chromium` project ignores `['assignments.spec.js', 'b1-calibration.spec.js']`;
  - a new project `b1-calibration` matches `b1-calibration.spec.js` with `baseURL: 'http://localhost:3457'`.
- [ ] **Step 2: Write `calibration-seed.js`.** Fixed provider ids in one block (93001–93020; confirm none is seeded or
  computed elsewhere in `server/e2e/`). It adds one editor per case with an assignment to the chemistry chapter that
  holds the module the cases open, a second editor in that chapter without an assignment there (`review`), and a
  chapter no one holds (`unassigned`). For the book-glossary case it adds whatever role
  `server/e2e/activity-ticks.spec.js`'s glossary test uses. No consent rows (call 12).
- [ ] **Step 3: Write the harness in the spec.**
  - `beforeAll` consents each case's editor through `POST /api/research/consent` with
    `{decision: 'consented', textVersion: CALIBRATION_TEXT.version}` (the decliner sends `'declined'`).
  - Each case gets a page with `installPresence` and `page.clock.install({time: T0})` then `clock.pauseAt(T0)`, and
    opens its unit. It drives activity with `page.keyboard` in the segment editor (trusted events) and advances time
    with `clock.runFor`. It flushes by `runFor(tickMs)` and `waitForResponse('**/api/research/ticks')`, or by
    navigating away for `pagehide`. It reads its session id with `page.evaluate(() => ActivityTicks.sessionId())`.
  - Each case reads the research file read-only through `readCalibrationRows`, filters to its own editor's
    sessions, and runs `computeActiveTime` with `{idleThresholdMs: 30000, lookupLimitMs: 60000, tickMs: 5000,
    idleCapMs: <the session answer's idleCapMs>, lossLimitShare: null}`. These are test values, not proposals.
  - **Pass:** each computed value within 5000 ms of the case's truth (design §8.4).
- [ ] **Step 4: Write the first six cases.** What is real and what is emulated is stated for each:

| Test | Real / emulated | Truth asserted |
|---|---|---|
| `active_stretch_counts_n_ticks` | all real | typing every 2 s for 12 ticks, flushed at the 12th → `editing` active 60000 ± 5000; 0 anomalies; loss 0 |
| `idle_stretch_counts_only_within_threshold` | all real | typing every 2 s for 15 s, then 120 s with no activity → truth = (last keystroke − first tick's start) + 30000, ± 5000; 0 anomalies |
| `system_clock_jump_changes_nothing_but_one_flag` | all real (`setSystemTime` +1 h after the 6th of 12 ticks) | the active-stretch truth, 60000 ± 5000; exactly 1 clock anomaly |
| `each_mode_is_stamped_and_counted` | all real | 4 active ticks each, flushed: the holder's unit → `editing`; the non-holder in that chapter → `review`; a unit in the unheld chapter → `unassigned`; the book glossary page → `term-decision`. Each mode's active time is 20000 ± 5000 |
| `decliner_is_never_captured` | all real | the page shows no consent line; no `research_sessions` row and no tick row for the editor's key |
| `research_paths_never_reach_the_server_log` | all real; read after the other cases | `logFile` holds no line matching `/\/api\/research\//i`; control: it holds a line for an `/api/health` request the spec makes |

- [ ] **Step 5: Run.** `cd server && CI=1 npx playwright test -c e2e/playwright.config.js --project b1-calibration
  --reporter=list`. Expected: PASS. If a truth fails, stop and report it with the rows, as the Global Constraints
  require. Then run the whole E2E suite once to show the first project is unchanged.
- [ ] **Step 6: Run red.** The control for the whole spec: plant, on a golden copy of `b1ActiveTime.js`, the Task 3
  mutant (drop `− durMs`), run `active_stretch_counts_n_ticks` and `idle_stretch_counts_only_within_threshold`, and
  see the idle case fail by value. Restore and `cmp`.
- [ ] **Step 7: Commit** `test(b1): calibration harness and its first cases on the real tick chain (design §8.4)`.

### Task 7: The remaining calibration cases

**Files:**
- Modify: `server/e2e/b1-calibration.spec.js`

**Interfaces:**
- Consumes: Task 6's harness, `setPresence`, `calibration-paths.js`.

- [ ] **Step 1: Measure two behaviours before writing their cases.**
  - Does `page.close()` fire `pagehide` on this page? Use the loopback-proxy technique of `activity-ticks.spec.js`'s
    header, or count the server's received batches.
  - Does a `getHandle()` caller run during a page load of the segment editor? Check by reading the routes a load
    requests.

  Record both answers in the spec's header comment.
- [ ] **Step 2: Write the cases:**

| Test | Real / emulated | Truth asserted |
|---|---|---|
| `hidden_tab_counts_no_time_and_records_away` | presence emulated (`visible: false`), the rest real | no active time while hidden; the first record after the return has `awayMs` = hidden length ± 5000; 0 anomalies |
| `blur_back_to_same_segment_is_lookup` | focus emulated, the rest real | `lookupMs` = blur length ± 5000 (under 60 s); active excludes it |
| `unfocused_second_tab_sends_no_ticks` | presence emulated (second page unfocused) | that page's session has no tick rows while unfocused; the total is one tab's time ± 5000 |
| `two_devices_overlap_counted_once` | real (two contexts, both present, as headless Chromium is) | one session's `overlapMs` ≈ the shared span ± 5000; the summed active time equals the union ± 5000 |
| `propagation_modal_counts_up_to_threshold` | real dialog held 4 s of real time; free-running clock while open (call 15) | one `modal` record, mode `propagation`, `durMs` 4000 ± 1000. Computed with `idleThresholdMs: 2000` for this case only, so the cap shows inside Playwright's 30 s test timeout: `modalActiveMs` 2000, `recordedMs` includes the whole length; 0 anomalies |
| `pagehide_beacon_arrives_whole` | real navigation and beacon | no sequence gap; a `research_session_ends` row equal to the highest seq |
| `blocked_beacon_end_arrives_with_next_session` | `navigator.sendBeacon` replaced by `() => false` on the first page (an init script); the rest real | after reopening in the same context, the old session's end row exists (sent as `prevSessions`), and its lost tail reads as loss > 0 |
| `killed_tab_keeps_no_end_other_session_unaffected` | presence emulated to alternate the two pages; tab killed by `page.close()` per Step 1 | the killed session is `endUnknown` (call 10); the glossary session's records and end are intact; both kept their own local-storage entries until the kill |
| `outage_at_load_then_session_after_retry` | outage emulated by renaming the research file away and back (call 11) | the first answer is `capture: false`; after the rename back and `runFor(SESSION_RETRY_MS)`, a session is granted. If the log shows an outage-monitor line inside the window, the failure message says the monitor's timer overlapped it |
| `withdrawal_mid_session_stops_and_deletes` | real consent page, in a second page of the context | the next ingest answers `capture: false`; ticking stops; the consent line is hidden; no `research_ticks` or `research_sessions` row and no editor key remain for that editor |

- [ ] **Step 3: Run** the project as in Task 6, Step 5. Expected: PASS, or a finding reported to [USER].
- [ ] **Step 4: Run red** for the emulation: with `setPresence` replaced by a no-op on a golden copy of `presence.js`,
  `hidden_tab_counts_no_time_and_records_away` must fail (time is counted while "hidden"). Restore and `cmp`.
- [ ] **Step 5: Commit** `test(b1): the remaining calibration cases (design §8.4)`.

### Task 8: The runbook, the protocol draft and the design

**Files:**
- Create: `docs/research/b1-stopwatch-check.md`
- Modify: `docs/research/b1-measurement-protocol.md` (P4's table; P15 items 10 and 11)
- Modify: the design (a new ✏️ AMENDED block)
- Test: `server/__tests__/b1DistanceMarkerCorpus.test.js` (the protocol block agrees with `MARKER_CLASSES`)

- [ ] **Step 1: Write the runbook** (design §8.6), for [USER] with Claude:
  1. a worktree at the commit in production's `pipeline-output/.deployed-commit`, with both `node_modules` trees;
  2. `SESSIONS_DB_PATH` inside the temporary directory;
  3. the seed and `calibration-server.js`, with [USER] as the assigned editor of one real chemistry chapter,
     consenting to the calibration text;
  4. 15–20 minutes of real work in one unit, with active and idle stretches noted on a stopwatch;
  5. `b1-calibration-report.js --research <file> --idle-threshold-ms <the value under test>`;
  6. Claude compares the stretches (a throwaway file, allowed).

  **Pass:** every stretch within one tick (5 s) plus the allowance. The allowance is proposed here as **2 s per
  stretch boundary** (`[PROPOSED]`, P15 item 11): the time to see the stopwatch and press it at a change of
  activity. Nothing touches production or a real unit.
- [ ] **Step 2: Write the marker table into P4** as a fenced ` ```b1-marker-classes ` JSON block (P15 item 10 stays
  `[PROPOSED]`, with its text pointing at the block). Add `protocol_table_equals_code` to the corpus test: the parsed
  block deep-equals `MARKER_CLASSES`, with a control that a doctored copy is caught by name. Run `npx vitest run
  server/__tests__/b1Protocol.test.js` too: its section test requires P1–P15 once each, in order, so add no heading.
- [ ] **Step 3: Write P15 item 11's text** with the proposed allowance and its reasoning.
- [ ] **Step 4: Add the design's ✏️ AMENDED block** under the 2026-11-30 ones: PR 3's departures from §8 (calls 1, 2,
  3, 5, 6, 9, 10, 11, 12, 15), each with its reason and its cost if wrong.
- [ ] **Step 5: Run** `npm run docs:check` and the two tests. Expected: PASS.
- [ ] **Step 6: Commit** `docs(b1): stopwatch runbook, marker table in the protocol draft, design amendment`.

### Task 9: The gate, the model check, the PR

- [ ] **Step 1:** `git status --porcelain` is empty, and no golden copy is left in the tree.
- [ ] **Step 2: The full gate** (Global Constraints). Record each command's result.
- [ ] **Step 3:** The `verify-research-withdrawal` skill, because Task 6's seed and Task 7's withdrawal case touch
  consent and deletion paths only through the routes. Run it to show nothing it watches changed.
- [ ] **Step 4:** Rebase on `main`, write the register entry (newest first, the house form: what was built, the
  calls for [USER], the measured facts above, NEXT = the stopwatch check, then [USER]'s rulings at freeze step 4),
  and open the PR. The PR description lists calls 1–15 for [USER]'s review.
- [ ] **Step 5:** After merge, roll the dashboard from the register (s09; gate G1.3, G1.5 and G1.6 notes), per
  memory `dashboard-artifact`.

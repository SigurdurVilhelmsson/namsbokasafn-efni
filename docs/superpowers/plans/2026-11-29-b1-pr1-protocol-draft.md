# B1 PR 1: the protocol draft and the consent gate — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Land the B1 measurement protocol as a draft under `docs/research/`, with every open value marked for
[USER], and a test that refuses any listed consent text until the protocol is frozen and pinned by sha256.

**Architecture:** The gate's decision is a pure function in `server/lib/b1Protocol.js`, taking the consent list, the
protocol file's bytes and the pinned sha256, and returning a list of problems. It fails closed on anything it does not
recognise. A unit test drives it red on fixtures. A second test applies it to the real consent list and the real
file, so CI enforces design §6.7 from this PR on. The protocol is English prose, written from a coverage matrix
(below) that unions every source naming something the protocol must fix.

**Tech Stack:** Node 22, Vitest, Markdown.

**Spec:** `docs/superpowers/specs/2026-11-28-b1-measurement-protocol-ticks-calibration-design.md`, §6 (and §2 B-2,
B-3, B-4; §7.12 for the parameter block; §8.1 and §8.3 for the definitions P4 and P5 state). The second of four plans;
PR 0 is merged and deployed (#841).

## Global Constraints

- Node 22 (`.nvmrc`). `server/` is CommonJS. Test files use `import` for vitest and node builtins, and
  `createRequire(import.meta.url)` for server modules (header as in `server/__tests__/researchConsentText.test.js`).
- Run `npm test` from the repo root. The CI gate is `npm test` + `npm run lint` + `npm run format:check` +
  `cd server && CI=1 npm run test:e2e`. PR 1 adds a file under `server/`, so all four apply: it is not docs-only.
- Resolve the protocol's path from `__dirname`, never `process.cwd()` (CLAUDE.md § Tech Stack).
- No file may name `_setTestApprovedTexts` outside `server/__tests__/` and its module
  (`researchConsentText.test.js` walks `server/` for it). The gate reads the exported `APPROVED_CONSENT_TEXTS`.
- **The protocol is public and goes to OSF.** It names no grant or fund. It writes `[USER]` for the investigator, as
  every committed file does (CLAUDE.md § public repository); how the frozen file names them is a freeze question
  (open value 16).
- **No number is invented.** A value no source fixes is marked `[PROPOSED]` with reasoning from the instrument
  itself. A value SD6 leaves open is marked `[RULING NEEDED]`. No literature is cited from memory.
- Sources disagree in places. Precedence: a later decision record over an earlier one, and the B1 design over the
  Skerfur plan's §4.1 where it records a newer decision. Concretely: editors start from Fable's text (the 2026-11-24
  record supersedes §4.1's D7 note), and the final text is the text after a head editor's sign-off (the 2026-11-28
  record).
- Never bare `git stash`. A git worktree needs both dependency trees: symlink `node_modules` and
  `server/node_modules` from the main checkout.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A draft whose prose quotes the frozen banner at the start of a line** (P14 describing the freeze, say) must not
   read as frozen. Exactly one line may start with `Status: ` (Task 1, test `banner: two Status lines is unknown`).
2. **The frozen file edited after the freeze, with the consent list still empty,** must fail. The sha256 rule holds
   whether or not a text is listed (Task 1, test `pinned sha256 and an edited file fails with an empty list`).
3. **A freeze PR that leaves a marker or an unruled parameter behind** must fail (Task 1, tests `frozen with an open
   marker fails` and `frozen with a null parameter fails`).
4. **The protocol file missing or renamed** must fail, not skip (Task 1, `missing file fails`; Task 2, the real-file
   test runs red before the file exists).
5. **Line endings rewritten by a checkout** would change the sha256 the freeze pins. `.gitattributes` sets
   `docs/research/*.md -text`, and the banner parse accepts `\r\n` (Task 1, test `banner: CRLF draft reads as
   draft`; Task 2 adds the attribute).

## Interfaces fixed here (PR 2 and the freeze PR consume them)

| Name | Value |
|---|---|
| Protocol path | `docs/research/b1-measurement-protocol.md` (`PROTOCOL_PATH`, absolute) |
| `FROZEN_PROTOCOL_SHA256` | `null` until the freeze PR sets it to 64 lowercase hex (design §6.5 step 5) |
| Draft banner | exactly `Status: DRAFT — not frozen` (an em dash, U+2014), its own line, within the first 10 lines |
| Frozen banner | `Status: FROZEN YYYY-MM-DD`, matching `/^Status: FROZEN \d{4}-\d{2}-\d{2}$/` |
| Open markers | `[RULING NEEDED]` and `[PROPOSED]` (the literal bracketed strings) |
| Parameter block | exactly one fence opened by the line ` ```b1-params ` and closed by ` ``` `; the body is a JSON object |
| `PARAM_KEYS` | `TICK_MS`, `TICK_IDLE_CAP_MS`, `QUEUE_MAX`, `BEACON_MAX_BYTES`, `INGEST_MAX`, `SESSION_RETRY_MS`, `PREV_SESSIONS_MAX`, `OUTAGE_CHECK_MS`, `CELL_FLOOR`, `IDLE_THRESHOLD_MS`, `IDLE_SENSITIVITY_RANGE_MS`, `LOOKUP_LIMIT_MS`, `LOSS_LIMIT_SHARE` |
| An unruled value | JSON `null` |
| Section headings | `## P1. Purpose` … `## P15. Values open for [USER]`, each once, in order |

**Ruling (deviation from §6.2):** §6.2 gives the block's parsing test to PR 2. PR 1 parses it already, because the
gate's frozen-state rule needs it (no `null` once frozen) and a malformed block should fail the day it is written.
PR 2's test then only compares values with `b1Params.js`. Cost if wrong: one small parser lands a PR early.

---

### Task 1: The gate's decision, as a pure function

**Files:**
- Create: `server/lib/b1Protocol.js`
- Test: `server/__tests__/b1Protocol.test.js` (the `describe('gate decision (fixtures)')` block)

**Interfaces:**
- Produces, from `server/lib/b1Protocol.js`:
  - `PROTOCOL_PATH: string`, `FROZEN_PROTOCOL_SHA256: string | null` (= `null`), `DRAFT_BANNER: string`,
    `FROZEN_BANNER_RE: RegExp`, `OPEN_MARKERS: string[]`, `PARAM_KEYS: string[]` (the table's values);
  - `readBanner(text: string) → { state: 'draft' | 'frozen' | 'unknown' }`;
  - `readParams(text: string) → { ok: true, params: object } | { ok: false, problem: string }`;
  - `gateProblems({ approvedTexts: readonly object[], protocolBytes: Buffer | null, frozenSha256: string | null }) → string[]`
    (empty means the gate passes).

- [ ] **Step 1: Write the failing fixture tests**

Build fixtures with one helper, `doc({ banner, body, params })`, that returns a `Buffer` holding a title line, the
banner line, the body and a ` ```b1-params ` block (default: every `PARAM_KEYS` key, draft values from Task 2, Step 4).
`T = [{ version: 'v1', sha256: 'a'.repeat(64) }]`. `sha(b)` is sha256 hex of a buffer; `text(b)` is
`b.toString('utf8')`. Each test asserts on `gateProblems(...)`:

```js
it('empty list, draft, no pin: passes', () =>
  expect(gateProblems({ approvedTexts: [], protocolBytes: doc({}), frozenSha256: null })).toEqual([]));
it('listed text with a draft fails', () =>
  expect(gateProblems({ approvedTexts: T, protocolBytes: doc({}), frozenSha256: null })).toContainEqual(
    expect.stringMatching(/consent text listed while the protocol is not frozen/)));
it('listed text, frozen banner, matching pin: passes', () => {
  const b = doc({ banner: 'Status: FROZEN 2027-01-15', params: allRuled });
  expect(gateProblems({ approvedTexts: T, protocolBytes: b, frozenSha256: sha(b) })).toEqual([]);
});
it('frozen banner with the wrong pin fails', ...);          // /sha256 differs/
it('pinned sha256 and an edited file fails with an empty list', ...); // pin = sha(original), bytes = edited; /sha256 differs/
it('frozen banner with no pin fails', ...);                 // /FROZEN_PROTOCOL_SHA256 is not set/
it('pin set but the banner says DRAFT fails', ...);         // /banner says DRAFT/
it('pin that is not 64 lowercase hex fails', ...);          // frozenSha256: 'ABC'; /not 64 lowercase hex/
it('missing file fails', ...);                              // protocolBytes: null, empty list; /protocol file missing/
it('frozen with an open marker fails', ...);                // body contains '[PROPOSED]'; /open marker/
it('frozen with a null parameter fails', ...);              // params: IDLE_THRESHOLD_MS null; /unruled parameter/
it('unreadable parameter block fails in a draft too', ...); // body JSON broken; /b1-params/
```

And on the two readers:

```js
it('banner: draft', () => expect(readBanner(text(doc({})))).toEqual({ state: 'draft' }));
it('banner: two Status lines is unknown', () =>      // banner line plus a body line starting 'Status: FROZEN 2027-01-15'
  expect(readBanner(...).state).toBe('unknown'));
it('banner: quoted mid-line is not a second banner', ...);  // body: 'The freeze sets `Status: FROZEN <date>`.' → 'draft'
it('banner: CRLF draft reads as draft', ...);               // same doc joined with '\r\n' → 'draft'
it('banner: below line 10 is unknown', ...);
it('banner: a near miss is unknown', ...);                  // 'Status: DRAFT - not frozen' (hyphen) → 'unknown'
it('params: a missing key fails', ...);                     // /missing: LOSS_LIMIT_SHARE/
it('params: an extra key fails', ...);                      // /unexpected: FOO/
it('params: two blocks fail', ...);
it('params: a range must be two ascending numbers', ...);   // IDLE_SENSITIVITY_RANGE_MS: [600000, 60000] fails
```

`allRuled` is the draft parameters with every `null` replaced by a number, and `IDLE_SENSITIVITY_RANGE_MS` by
`[60000, 600000]`. These numbers exist only in the fixture; they are not proposals.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run server/__tests__/b1Protocol.test.js`
Expected: FAIL, `Cannot find module '../lib/b1Protocol'`.

- [ ] **Step 3: Implement `server/lib/b1Protocol.js`**

Rules the tests fix, stated once:
- `readBanner` splits on `/\r?\n/`. Exactly one line may start with `Status: `, and it must be among the first 10
  lines; it is `draft` if it equals `DRAFT_BANNER`, `frozen` if it matches `FROZEN_BANNER_RE`, else `unknown`.
- `readParams` finds lines equal to ` ```b1-params `. Exactly one, closed by the next line equal to ` ``` `. The body
  parses as a plain object whose key set equals `PARAM_KEYS`. Each value is `null`, a finite number ≥ 0, or (only
  `IDLE_SENSITIVITY_RANGE_MS`) an array of two such numbers, the first ≤ the second. Problems name the keys.
- `gateProblems` decodes the bytes as UTF-8 for the readers and hashes the raw bytes. It collects every problem, not
  only the first. The messages the tests match, each a condition → message:
  - no bytes → `protocol file missing` (and nothing else is checked);
  - banner `unknown` → `protocol banner not recognised`;
  - `readParams` fails → `b1-params block: <its problem>`;
  - a non-empty list and no pin → `consent text listed while the protocol is not frozen`;
  - a pin that fails `/^[0-9a-f]{64}$/` → `FROZEN_PROTOCOL_SHA256 is not 64 lowercase hex`;
  - a pin and a `draft` banner → `FROZEN_PROTOCOL_SHA256 is set but the banner says DRAFT`;
  - a `frozen` banner and no pin → `banner says FROZEN but FROZEN_PROTOCOL_SHA256 is not set`;
  - a pin whose value is not the bytes' sha256 → `protocol sha256 differs from FROZEN_PROTOCOL_SHA256 (edited after the freeze?)`;
  - a `frozen` banner and the text holds an open marker → `frozen protocol still holds an open marker: <marker>`;
  - a `frozen` banner and a `null` parameter → `frozen protocol has an unruled parameter: <key>`.
- The module's header comment says what it is for, that `FROZEN_PROTOCOL_SHA256` is set only by the freeze PR
  (design §6.5 step 5), and that nothing at runtime requires it.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run server/__tests__/b1Protocol.test.js`
Expected: PASS, every fixture test.

- [ ] **Step 5: Confirm nothing at runtime requires the module, and lint**

Run: `grep -rn "b1Protocol" server --include=*.js | grep -v __tests__ | grep -v "server/lib/b1Protocol.js"; npx eslint server/lib/b1Protocol.js server/__tests__/b1Protocol.test.js && npx prettier --check server/lib/b1Protocol.js server/__tests__/b1Protocol.test.js`
Expected: the grep prints nothing; eslint and prettier exit 0.

- [ ] **Step 6: Commit**

```bash
git add server/lib/b1Protocol.js server/__tests__/b1Protocol.test.js
git commit -m "feat(research): the B1 consent gate's decision as a pure function (design §6.7)"
```

### Task 2: The real gate, and the protocol's skeleton

**Files:**
- Modify: `server/__tests__/b1Protocol.test.js` (add `describe('the real consent list and protocol')`)
- Create: `docs/research/README.md`, `docs/research/b1-measurement-protocol.md`
- Modify: `.gitattributes` (one line)

**Interfaces:**
- Consumes: Task 1's exports; `APPROVED_CONSENT_TEXTS` from `server/lib/researchConsentText.js` (the export, never
  `currentConsentText()`, which the seam can override).

- [ ] **Step 1: Write the real-file tests**

```js
const bytes = fs.existsSync(PROTOCOL_PATH) ? fs.readFileSync(PROTOCOL_PATH) : null;
it('the gate passes on the real list, file and pin', () =>
  expect(gateProblems({ approvedTexts: APPROVED_CONSENT_TEXTS, protocolBytes: bytes,
    frozenSha256: FROZEN_PROTOCOL_SHA256 })).toEqual([]));
it('control: the same file fails the gate when a text is listed and no pin is set', () =>
  expect(gateProblems({ approvedTexts: [{ version: 'x', sha256: 'a'.repeat(64) }], protocolBytes: bytes,
    frozenSha256: null })).not.toEqual([]));
it('the sections are P1 to P15, each once, in order', () =>
  expect(headings(bytes)).toEqual(Array.from({ length: 15 }, (_, i) => `P${i + 1}`)));
```

`headings` returns the `n` of every line matching `/^## P(\d+)\. /`, as `P<n>`. The control only holds while the
file is a draft; when the freeze PR sets the pin, it changes this control to assert the pass with the pin instead
(design §6.5 step 5 edits the same file).

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run server/__tests__/b1Protocol.test.js`
Expected: FAIL: `protocol file missing` in the first test, and the headings test fails on a null buffer.

- [ ] **Step 3: Add the line-ending attribute**

Append to `.gitattributes`, with a two-line comment saying the freeze pins the protocol's sha256 over its bytes, so no
checkout may rewrite its line endings:

```
docs/research/*.md -text
```

- [ ] **Step 4: Write the skeleton and the README**

`docs/research/b1-measurement-protocol.md`:
- line 1: `# B1 measurement protocol: post-editing extent and active time (G1.5)`; line 2 blank; line 3 the draft
  banner;
- a short preamble: what the file is, that it is registered on OSF once frozen (B-2), that the draft steers PR 2 and
  PR 3 and is frozen after calibration (B-3, design §6.5), and what the two markers mean. The frozen-state rule
  rejects any occurrence of a marker, so the freeze PR deletes that sentence with the markers; write it as one
  sentence so the deletion is clean;
- the fifteen headings, each with a one-line placeholder that Task 3 replaces;
- at the end of P5's section, the parameter block, with these draft values:
  `TICK_MS` 5000, `TICK_IDLE_CAP_MS` 1800000, `QUEUE_MAX` 720, `BEACON_MAX_BYTES` 60000, `INGEST_MAX` 1000,
  `SESSION_RETRY_MS` 300000, `PREV_SESSIONS_MAX` 20, `OUTAGE_CHECK_MS` 300000, `CELL_FLOOR` 3, and `null` for
  `IDLE_THRESHOLD_MS`, `IDLE_SENSITIVITY_RANGE_MS`, `LOOKUP_LIMIT_MS`, `LOSS_LIMIT_SHARE` (design §7.12 and §6.4).

`docs/research/README.md`: what the folder holds; its one rule, **a frozen file is never edited** (changes are new,
dated amendment files that cite the frozen file's sha256, design §6.1); the planned files (the registration record,
B2's amendment) as future names, not links; that `server/lib/b1Protocol.js` and its test enforce the banner, the pin
and the consent gate. No line in either file except the banner starts with `Status: ` (Review Focus 1).

- [ ] **Step 5: Run the tests to see them pass**

Run: `npx vitest run server/__tests__/b1Protocol.test.js server/__tests__/researchConsentText.test.js`
Expected: PASS, both files.

- [ ] **Step 6: Commit**

```bash
git add .gitattributes docs/research server/__tests__/b1Protocol.test.js
git commit -m "test(research): no consent text while the B1 protocol is a draft; the protocol's skeleton (design §6.1, §6.7)"
```

### Task 3: The protocol's content

**Files:**
- Modify: `docs/research/b1-measurement-protocol.md`

**Interfaces:**
- Consumes: Task 2's skeleton. Keeps the banner, the headings and the parameter block exactly as the test reads them.

The builder writes the prose, citing each source by path and section in the text (relative links from
`docs/research/`). English, for reviewers and the published report. Every decided item is stated as decided, with
its source; every open item carries its marker in place and is listed in P15.

**The coverage matrix.** One row per section: what it must state, and where that comes from. It unions the B1
design's §6.2–§6.4, the Skerfur plan's §4.1 ("The protocol (G1.5) fixes"), and the served-version design's G1.5 row
(`docs/superpowers/specs/2026-11-03-served-version-and-event-log-design.md`, the dependency table, with §5.9 and
§5.22). Sources are named as in the design.

| § | Must state | Sources |
|---|---|---|
| P1 Purpose | The two contract figures; aggregate only; never comparing editors; never used to verify, adjust or audit anyone's hours, pay or workload (throughput checks use pooled figures or unit counts). **There is no control arm** (the 2026-10-28 AI-term-pass record, not superseded by 2026-11-24): this file registers a measurement method, not a comparison between conditions | Skerfur §4.1 (Contract; the last bullet of the list); design §1; the two decision records |
| P2 Population | **The 134 units**, by rule: every unit in the freeze manifest whose `moduleId` is a module file (`m` + digits), outside ch01–ch02: 120 in ch03–ch21, 1 in ch00, 13 appendices (Step 1 verifies). Cite tag `freeze-efnafraedi-2e-2026-11-25` and the manifest's sha256. ch01–ch02 (15 units) are captured and reported as their own stratum. The manifest's 21 `chapter-metadata` units (one title segment each) are not module files and sit outside the 134 (open value 12). Segment classes under D12: alts are fully reviewed and timed like prose; table summaries get flag-only review and sit in their own tier. A unit is **complete** when a head editor who is not its owner has signed it off. Pilot units are in the population; the pilot reads instrument health only | Skerfur plan "Words used" (a unit is a module file; 149 − 15 = 134); the freeze manifest; D12 record (2026-10-28); sign-off record (2026-11-28); Skerfur §4.1 |
| P3 Text layers and data | **Pure:** the MT API output as received; `HAND REPAIR`s and re-requests are documented steps, reported separately. **Served:** Fable's edit of the frozen MT, fixed by the freeze tag (the 2026-11-24 record, which supersedes §4.1's D7 note). **Final:** the text after the head editor's sign-off, taken at an end-of-editing tag named when it is cut. **What a research figure may read** (§5.22, as A1 reads it), listed, and what it never reads | design §6.2 P3; 2026-11-24 and 2026-11-28 records; served-version §5.22 |
| P4 Distance | §8.1's normalisation (editor view, NFC, the marker classes, code points, words) and §8.2's two implementations that must agree. The contract figure: per-unit pure → final over every segment, n complete of 134, plus the reviewed share of the rest. The research decomposition: pure → served, served → final, pure → final, by origin and segment type; hand effort from the last whole-text assist; each unit at its first completion; B3 changes after completion separately. The marker classification table is fixed by PR 3's corpus-anchored test (open value 10) | design §6.2 P4, §8.1, §8.2; Skerfur §4.1 (Two distance outputs) |
| P5 Time | The tick (§7.4); the active-part rule `clamp(idleThresholdMs − (idleMs − durMs), 0, durMs)` (§8.3); the four modes plus `unassigned` (§7.6), and that a head editor in someone else's unit is in `review` mode; lookup time as its own component; modal records; overlapping sessions; reading time counts. Per 100 English source characters (primary), per source word and per 100 Icelandic characters (secondary). Term-decision time is its own component (B-1). Not captured: any other page, including `/terminology` (design §14 call 3). The estimand is open value 1. The parameter block closes this section | design §6.2 P5, §7.4, §7.6, §8.3; SD6 row (Skerfur §8) |
| P6 Character counting | The denominator (open value 5), how markers and `[[MATH:n]]` count | design §6.4 |
| P7 Assists | The event log's three vocabularies (write path, item type, acceptance origin); assists labelled by type and reported as their own category | served-version §5.10; Skerfur §4.1 |
| P8 Data quality | The loss rate from sequence gaps against `final_seq` where known (open value 6); sessions whose end is unknown counted and reported, never dropped; outage windows from the outage monitor, to the nearest 5 minutes, never per session; clock anomalies flagged, never excluded (open value 8); overlap (open value 7); units with a decliner's act (open value 15); what is excluded and how it is reported | design §6.2 P8, §7.5; served-version §5.9 |
| P9 Strata and exclusions | ch01–ch02; `chapter-metadata` (open value 12); [USER] as participant (open value 4, `editor_keys.stratum`); calibration data never in the population | design §6.2 P9; served-version §5.16 |
| P10 The cell rule | All-editor pools, or breakdowns along dimensions every editor contributes to; each cell holds units from at least three editors (ruled 2026-11-26, Act 90/2018 data minimisation); never by chapter, chapter group or calendar period; never complementary cells | Skerfur §4.1 and SD6 row; design §6.2 P10 |
| P11 Intervention calendar | Each change to the tool reaches every editor at once and is dated; the consent line is present from the first unit; figures by period are descriptive only; each unit's sequence number within its editor is a learning covariate | Skerfur §4.1; design §12 (the consent line row) |
| P12 No re-extraction | None between the freeze and the end of editing, except as a dated protocol event with an old → new id map applied to every B1 table (open value 14 names its writer) | Skerfur §4.1; served-version G1.5 row |
| P13 The derived dataset | §6.3 in full: aggregate tables only, at the three-editor floor; built by [USER] after the last planned publication and before 31 December 2029; an encrypted file in [USER]'s own storage, never on the server or in either backup tier; one `research_derived_datasets` row as its server record; deleted on 31 December 2030, recorded in the register, with a calendar reminder set at the freeze. Analysis copies: open value 13 | design §6.3 (B-4); G1.15(b) dates design; `server/scripts/research-retention.js` (decision 12) |
| P14 Amendments | Dated, reasoned, appended as new files citing the frozen file's sha256; never edited in place; the same registration steps apply. B2's change categories and validation design join as the first amendment, before any B2 data exists. The freeze steps of §6.5, described with the banners quoted inline, never at the start of a line | design §6.1, §6.5, §6.6; Skerfur §4.1 |
| P15 Values open for [USER] | The list below, in this order, each with its marker, its proposal or its options, and the section it fills | design §6.4; this plan |

**P15's list.** Every item also carries its marker where it applies in the text. Items 5–15 are applied at analysis
and change nothing PR 2 captures (checked for each new one: 12 to 15 read rows PR 2 writes anyway, and decide only
how they are counted).

| # | Value | Marker | Proposal or options |
|---|---|---|---|
| 1 | The estimand's exact form | `[RULING NEEDED]` | Total active time over total characters, or a mean of per-unit rates. The plan leaves it open |
| 2 | The idle threshold and its sensitivity range | `[RULING NEEDED]` | Fixed before any data; no number given. The capture cap (`TICK_IDLE_CAP_MS`, provisionally 30 minutes) must be at least the range's top |
| 3 | The lookup limit | `[RULING NEEDED]` | Pre-registered; no number given |
| 4 | Whether [USER] is a participant | `[RULING NEEDED]` | A declared stratum, or excluded |
| 5 | Which characters enter the denominator | `[PROPOSED]` | Design §6.4's row, verbatim in substance |
| 6 | The loss limit | `[PROPOSED]` | A session missing more than **10%** of its sequence numbers is excluded from the time figures; the excluded share is reported, and the figures are also reported with no exclusion. Reasoning from the instrument: a failed POST keeps its queue, the beacon carries the tail, and `prevSessions` recovers `final_seq`, so loss should be near zero; a session past a tenth has had a transport failure its time total cannot absorb |
| 7 | Overlap | `[PROPOSED]` | Design §6.4's row |
| 8 | Clock anomalies | `[PROPOSED]` | Design §6.4's row |
| 9 | How a modal record counts | `[PROPOSED]` | In its mode, up to the idle threshold (§8.3) |
| 10 | The marker classes | `[PROPOSED]` | The principle (keep inner text, one token, drop) now; the table lands with PR 3 |
| 11 | The stopwatch allowance for reaction time | `[PROPOSED]` | Proposed with PR 3's runbook (§8.6); the draft says so |
| 12 | The `chapter-metadata` units | `[PROPOSED]` | Outside the 134 (not module files); captured; reported as their own stratum |
| 13 | Where analysis copies live | `[PROPOSED]` | Only in [USER]'s own encrypted storage, off the server and outside both backup tiers; never read by a Claude session; deleted with the raw rows by 31 December 2029 |
| 14 | Who writes the re-extraction id map | `[PROPOSED]` | The PR that re-extracts, as a dated amendment (P14) carrying the map as a committed file and the script that applies it to every B1 table; [USER] runs the script on production |
| 15 | Units with a decliner's act | `[PROPOSED]` | A unit is *fully captured* only when its signed-off text can be derived by value from logged events and the end-of-editing text; otherwise *partly captured*: counted and reported, left out of per-unit time rates and of completion and suggestion-precision figures, never imputed. The contract distance figure, computed from committed text, includes every unit |
| 16 | How the frozen, registered file names the investigator | `[RULING NEEDED]` | The draft writes `[USER]`, as the repository does |
| 17 | Whether the registered file carries the contract's credit sentence | `[RULING NEEDED]` | The sentence lives in the private funding companion and is never quoted here |

- [ ] **Step 1: Verify the population, and the manifest's sha256**

Run:
```bash
F=books/efnafraedi-2e/freeze/freeze-efnafraedi-2e-2026-11-25/freeze.json
git show freeze-efnafraedi-2e-2026-11-25:$F | sha256sum
node -e 'const f=require("./'$F'");const m=f.units.filter(u=>/^m\d+$/.test(u.moduleId));const p=m.filter(u=>u.chapter!==1&&u.chapter!==2);console.log(p.length,p.filter(u=>u.chapter>=3).length,p.filter(u=>u.chapter===0).length,p.filter(u=>u.chapterDir==="appendices").length,m.length-p.length,f.units.length-m.length)'
```
Expected: `8e8a28b6927ac0baeff546f19c2dd746a31c71fa9084b6a3bd0cb9bc9655ea89`, then `134 120 1 13 15 21`. P2 quotes
the sha256 and the counts from this output. Anything else is a stop: write P2's count as `[RULING NEEDED]` and report.

- [ ] **Step 2: Write P1–P15 from the matrix, keeping the parameter block at the end of P5**

- [ ] **Step 3: Check the text against the matrix**

Run:
```bash
P=docs/research/b1-measurement-protocol.md
grep -c '\[RULING NEEDED\]' $P; grep -c '\[PROPOSED\]' $P
grep -nE '^Status: ' $P
grep -niE 'grant|fund|sjóð' $P docs/research/README.md
npx vitest run server/__tests__/b1Protocol.test.js
```
Expected: at least 6 and at least 11 marker lines (each P15 item, plus each in-place use); one `Status:` line, line
3; no grant or fund named; the test passes. Then read P15 against the table above, item by item, and each matrix row
against its section.

- [ ] **Step 4: Commit**

```bash
git add docs/research/b1-measurement-protocol.md
git commit -m "docs(research): the B1 measurement protocol, draft (G1.5; design §6.2–§6.4)"
```

### Task 4: The full gate, the PR, and the record

**Files:** none new.

- [ ] **Step 1: Run the CI gate in the worktree**

```bash
npm test 2>&1 | tail -5; echo "exit=${PIPESTATUS[0]}"
npm run lint && npm run format:check
(cd server && CI=1 npm run test:e2e) 2>&1 | tail -5; echo "e2e exit=${PIPESTATUS[0]}"
```

Expected: every command exits 0. If `npm test` has failing files, list them by name and compare with the same list
from `main`; only a file red here and green on `main` is this PR's.

- [ ] **Step 2: Push and open the PR, with [USER]'s go**

The branch also carries the two register commits made before it (the PR 0 deploy entry and §C258's closure). PR
title: `docs(research): the B1 protocol draft, and no consent text until it is frozen (PR 1)`. The body says:
- what lands, and the interfaces table above (PR 2 and the freeze PR consume it);
- **for [USER]:** P15's seventeen items, the four SD6 rulings first, then the proposals, then the two freeze
  questions; none blocks PR 2 or PR 3;
- the 134's make-up and the 21 `chapter-metadata` units outside it;
- the deviation from §6.2 (the block parsed in PR 1);
- that merging puts prod behind `main` until the next deploy (it carries a `server/` file and the register);
- ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

- [ ] **Step 3: After merge, record it**

In the register's ⏩ RESUME block: PR 1 merged; the protocol is a draft; the gate is live in CI; P15 waits on
[USER] at freeze step 4. Bring the dashboard into line in the same session (memory note `dashboard-artifact`): s09's
next becomes PR 2, and the G1.5 gate note says the draft has landed.

---

✏️ **Amended 2026-11-29, after the final review** (the plan above is otherwise as executed):
- **The coverage matrix missed one row:** P8 now states the withdrawal rule, which the served-version design (§5.15)
  gives to the protocol: results not yet published are recomputed without a withdrawn editor; published aggregates
  stay. PR 2 and PR 3's plans inherit it.
- **P15 grew from 17 to 20 items:** 16, which modes make up the primary time figure; 17, where the intervention
  calendar's dates are kept; 18, the derived dataset's tables. The two questions about the registered file moved to
  19 and 20. Item 6 also covers the loss of a session whose end is unknown.
- **The protocol's prose says "the development plan"**, not the name the plan's filename carries, which is the
  follow-on grant's (CLAUDE.md: filenames in citations only).
- **The gate** fails closed on a consent list that is not an array, and matches a marker wrapped across lines.

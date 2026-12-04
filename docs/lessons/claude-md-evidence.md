# Evidence behind CLAUDE.md's durable rules

**What this file is.** CLAUDE.md states each durable rule. The measured evidence behind a
rule (the dated incident, the numbers, the branch it happened on) is moved here, word for
word, so that the always-loaded file stays short. A rule in CLAUDE.md links to its entry
here as `[evidence → <id>]`.

**Who owns what** (CLAUDE.md § One source of truth): CLAUDE.md owns the rule; this file
holds evidence. Cite an entry as evidence and never restate a rule from it. If an entry and
its rule seem to disagree, the rule in CLAUDE.md wins; then fix whichever is wrong.

**Format.** Each entry's text sits between `<!-- evidence:<id> begin -->` and
`<!-- evidence:<id> end -->` lines, exactly as it stood in CLAUDE.md, line breaks and
indentation included. Putting each entry back in place of its link, and undoing the edits
its slice lists as deliberate (named in that slice's PR), rebuilds the earlier CLAUDE.md byte
for byte; that is how each move was proved. Keep the text between the markers unchanged; new
evidence for an amended rule goes in a new entry.

## npm advisories
Moved on 2026-12-04 from CLAUDE.md § Tech Stack, rule "npm advisories", at base commit `b220302f5`.

### npm-1

*`npm ls` said safe while `npm audit` reported the advisory (nanoid, 2026-08-08)*

<!-- evidence:npm-1 begin -->
Measured 2026-08-08: `npm ls nanoid` reported a
    version *newer* than the advisory — i.e. safe — while `npm audit` reported the vulnerability,
    because the working tree had drifted ahead of the committed lockfile. Reading `npm ls` as the
    answer concludes a real red is spurious.
<!-- evidence:npm-1 end -->

### npm-2

*Four nodemailer advisories that the declared caret range already cleared (§P0, 2026-09-10)*

<!-- evidence:npm-2 begin -->
Measured
    2026-09-10 (§P0): four nodemailer advisories scoped **`<=9.1.0`** against a declared `^9.0.5`.
    A register entry read that as *"`^9.0.5` does not admit `10.x`, so the major bump is the
    route"* — and Dependabot's PR, proposing exactly `10.0.0`, **corroborated the misreading**.
    **9.1.1 exists.** The caret already admitted the fix, and the whole P0 was a 4-line lockfile
    diff.
<!-- evidence:npm-2 end -->

### npm-3

*Why CI could not speak to the nodemailer bump*

<!-- evidence:npm-3 begin -->
Measured on the same nodemailer bump: the sole consumer is `sendEmail`, which returns early
    unless `isEmailConfigured()` finds `SMTP_HOST`/`USER`/`PASS`, **no `SMTP_*` variable is set in
    any workflow**, and the `require('nodemailer')` is **lazy — inside the function**. So the
    module is never even loaded by a CI run, no test references `sendEmail` at all, and a green
    suite on a major bump would have been worth nothing.
<!-- evidence:npm-3 end -->

### npm-4

*An override on the parent package while the vulnerable one sat beneath it*

<!-- evidence:npm-4 begin -->
Both were live in the same incident: an override pinned the *parent* package
    while the vulnerable one sat underneath it, and the parent's caret range already permitted the
    fix.
<!-- evidence:npm-4 end -->

### npm-5

*A `>=` override resolved nanoid three majors up*

<!-- evidence:npm-5 begin -->
Applying a prescribed `">=3.3.17"` for nanoid and regenerating produced
      **`nanoid@6.0.1`** in the lockfile — three majors up. postcss declares `^3.3.16` and does
      `require('nanoid/non-secure')`, while nanoid ≥5 is ESM-only.
<!-- evidence:npm-5 end -->

### npm-6

*`npm audit` green on the mis-resolved tree; `npm ls` caught it*

<!-- evidence:npm-6 begin -->
**`npm audit` reported `found 0 vulnerabilities` on that tree** — the gate the
      override existed to turn green went green while the tree was wrong. `npm ls <pkg>` caught it
      (`invalid: nanoid@3.3.16 … ">=3.3.17"`, exit `ELSPROBLEMS`).
<!-- evidence:npm-6 end -->

### npm-7

*Where the nanoid lesson was measured, and when it was rescued into CLAUDE.md (its "here")*

<!-- evidence:npm-7 begin -->
*(Measured 2026-08-08 on `fix/c37-nanoid-audit-override`, a branch whose own approach `main`
      then superseded by overriding `postcss` instead. The lesson was rescued here on 2026-08-11
      before that branch was deleted — it existed nowhere else.)*
<!-- evidence:npm-7 end -->

### npm-8

*Looking up one advisory in the second tree missed three more (§C197, 2026-09-30)*

<!-- evidence:npm-8 begin -->
Measured 2026-09-30 (§C197): the log died on root's
      `brace-expansion`; checking that one package in `server/package-lock.json` confirmed it there
      too, and filed the item as a small two-tree fix. **Running the audit in `server/` found three
      more — one high (`nodemailer`) that no in-range version cleared, forcing a major.** The failing
      step hid them, and a lookup can only find what you already know to look for.
<!-- evidence:npm-8 end -->

## Glossary
Moved on 2026-12-04 from CLAUDE.md § Extract-Inject-Render Pipeline, the glossary rules (headword matching; `glossary-unified.json`'s producers and gates; math labels; the concept model; adding and deleting terms; computed subsets), at base commit `71445eedb`.

### gl-1

*`As → arsen` and the substring matcher (2026-08-30)*

<!-- evidence:gl-1 begin -->
Measured 2026-08-30 on `filterGlossaryForText` (`tools/api-translate.js`, literally `lowerText.includes(t.sourceWord.toLowerCase())`): `As → arsen` selects wherever the letters *as* appear at all — wherever the letters *as* appear at all, so a word-boundary count understates the exposure several-fold.
<!-- evidence:gl-1 end -->

### gl-2

*What the short-headword fix changed on the paid wire (§C116)*

<!-- evidence:gl-2 begin -->
Measured effect: term-file pairs on the paid wire **37,311 → 27,549 (−26.2%)**, `Ti → títan` from 218 of 219 files to 9, with no long headword changing.
<!-- evidence:gl-2 end -->

### gl-3

*`at` withheld from the MT yet reaching 21 math labels; biology's `missing` (§C71/§C72, 2026-08-12)*

<!-- evidence:gl-3 begin -->
Measured 2026-08-12 (§C71/§C72): `at → astat | marsnákaætt` was correctly withheld from the MT while reaching **21 leaf math labels** in chemistry; the same day, the biology comma-list `missing → "skemmdar, horfnar og viðgerðar tennur"` was withheld from the MT and was in the render map, harmless only because the word never appears in `<m:mtext>`.
<!-- evidence:gl-3 end -->

### gl-4

*`cell → ker` turned `E°cell` into `Eker°` in published chemistry*

<!-- evidence:gl-4 begin -->
a *curated overlay* entry, `cell → ker`, rendered `E°cell` as `Eker°` in published chemistry (`17-key-terms.html`; ruled and fixed in `94ad869e`) — correct for the WORD, wrong in a formula subscript. That is the wrong-REGISTER class above, reached through the overlay instead of the glossary — and `cell` is a *word* by the guard's own test, so the guard could never have caught it.
<!-- evidence:gl-4 end -->

### gl-5

*Why the symbol guard is subsumed by the short-label default (2026-09-17)*

<!-- evidence:gl-5 begin -->
Measured 2026-09-17: every `DEFAULT_STOPLIST` entry is within `SHORT_LABEL_MAX`, and no allowlist entry is a symbol by the guard's test, so every token the guard would stop is already stopped by the short-label default and removing the guard changes no result.
<!-- evidence:gl-5 end -->

### gl-6

*`magnesium→magnesín` obeyed and propagated into compounds (§C73, 2026-08-12)*

<!-- evidence:gl-6 begin -->
Measured 2026-08-12 (§C73) on real corpus text: Málstaður renders `sodium → natríum` and `magnesium → magnesíum` **correctly with no glossary at all**; supplied with our own entries it **obeyed** `magnesium→magnesín` — and the wrong stem then propagated into every compound (`magnesíumklóríð` → `magnesínklóríð`).
<!-- evidence:gl-6 end -->

### gl-7

*`sodium→natrín` obeyed on 2 of 5 tokens (the committed probe)*

<!-- evidence:gl-7 begin -->
Measured from the committed artifact (`test-results/c73-sodium-probe-2026-08-12.json`): **bare arm `natrín` ×0 / `natríum` ×5; with-glossary arm `natrín` ×2 / `natríum` ×3.** So the bad entry was **obeyed on 2 of 5 tokens** — compliance is partial **within a single segment set**, not merely partial across terms.
<!-- evidence:gl-7 end -->

### gl-8

*The first production export wrote a wholesale producer swap*

<!-- evidence:gl-8 begin -->
The first prod run **wrote and pushed**: the guard (`server/lib/glossaryExportDecision.js`, `SHRINK_RATIO = 0.5`) measures **size**, so a −36.5% wholesale producer swap passed and pure growth was structurally invisible.
<!-- evidence:gl-8 end -->

### gl-9

*A committed file holding `null` walked past all three gates*

<!-- evidence:gl-9 begin -->
A committed `glossary-unified.json` holding the four bytes `null` **parsed**, so `readExisting` returned `{kind:'ok', payload:null}` — `kind` was not `'absent'`, so §C21's gate never fired, while `null` is the exact sentinel `producerVerdict` uses for *"no previous producer"*. Measured: all three gates stood down and the cron **wrote**. Only `null` slipped; `[]`, numbers and strings parse non-null and refuse. Closed by classifying a non-object payload as `corrupt`.
<!-- evidence:gl-9 end -->

### gl-10

*Migration 047's docstring predicted the reverted DELETE (2026-08-08)*

<!-- evidence:gl-10 begin -->
— its own docstring opens *"THIS IS ENFORCEMENT, NOT A ONE-TIME SEED — and that is deliberate"* — and it predicted this incident in writing on 2026-08-08 (*"if the table is ever made user-writable, this must be revisited"*). A hand-run `DELETE` is that write.
<!-- evidence:gl-10 end -->

### gl-11

*What chemistry-only domain scoping would have dropped*

<!-- evidence:gl-11 begin -->
measured, chemistry-only drops **1,632 of 2,021 terms** (114 of them multi-word chemistry, `acetic acid`, `amino acid`, `aqueous solution`) to fix **67**
<!-- evidence:gl-11 end -->

### gl-12

*The model already compounds and inflects correctly unprompted (2026-08-30)*

<!-- evidence:gl-12 begin -->
Measured 2026-08-30 against the committed MT output, which was produced under an older glossary and is therefore §C73's unprompted control: the model already compounds **and inflects** correctly (`mólmassa`, `eðlisvarmi/-varma`, `jafngildispunktur`, `rannsóknarstofubúnaði`), while several proposed bound stems appear **0 times** in 3.4M characters of its own output.
<!-- evidence:gl-12 end -->

### gl-13

*Five bought chapters drifted from house terminology under a curated subset (2026-09-21)*

<!-- evidence:gl-13 begin -->
Measured 2026-09-21 across five already-bought chapters:
`buffer → stuðpúði` became *jafnalausn*, `catalysis → hvötun` became *hvörf* (= **reactions**),
`polyprotic acid → fjölvirk sýra` became *fjölróteindasýra*, `conjugate → samoka` became *samtengd*,
and `unit cell → grindareining` became **two invented terms at once** (*einingarfruma* 67 ×,
*einingarhólf* 10 ×).
<!-- evidence:gl-13 end -->

### gl-14

*The ch10 curation's false premise about `grindareining`*

<!-- evidence:gl-14 begin -->
— the
handoff excluded `cell` from ch10 saying *"118× unit cell (already `grindareining`)"*, and that
chapter's MT contains **zero** `grindareining`.
<!-- evidence:gl-14 end -->

### gl-15

*Audited subsets dropped ruled terms in all six remaining chemistry units*

<!-- evidence:gl-15 begin -->
Measured on all six remaining chemistry units, and it happened in **every one**. ch17's audited subset excluded `cell` as *already-handled*; the chapter's own MT split **`ker` 268 / `rafhlað-` 98**, and the control behind that verdict was a **2026-06-30 full-glossary-era** file with no `arm` recorded — the audit's own defect ①, *rule 3 reads a glossary-ON output as an unprompted control*. **ch20 was the extreme: a NINE-term audited subset omitted SIX of its own chapter-scoped rulings**, including `hydrocarbon` at 105 EN with `vetniskolefni` **3** against `kolvetni` **45**.
<!-- evidence:gl-15 end -->

### gl-16

*The two counter-examples: `hydroxide` in ch18, `group` in ch20*

<!-- evidence:gl-16 begin -->
`hydroxide` was rightly omitted from ch18 — 83 EN → `hýdroxíð` **83**, already 100%, and its own entry says the row *pins* a choice the model makes. `group` was rightly omitted from ch20 — its entry says **"SEND IT IN ch02's SUBSET ONLY … in ch20 the same English word means a FUNCTIONAL group, where hópur is right"**.
<!-- evidence:gl-16 end -->

### gl-17

*`rafhlöð-` after ch17's buy came from `battery`, not `cell`*

<!-- evidence:gl-17 begin -->
After ch17's buy `rafhlöð-` still stood at 68 and that is **correct**: ch17 is the batteries chapter and its English carries **116** `battery`/`batteries`. Reading those as `cell` leakage is the wrong unit, and it would have read as a failed ruling.
<!-- evidence:gl-17 end -->

## Extraction and reach
Moved on 2026-12-04 from CLAUDE.md § Extract-Inject-Render Pipeline, the extraction and reach rules (proving reach with a sentinel; censusing and parsing CNXML; container titles; `book-config.json`; the SEG marker; correctness references), at base commit `f2ff72a51`.

### ex-1

*§C81's figure alts discarded at inject on merged `main` (§C89, 2026-08-16)*

<!-- evidence:ex-1 begin -->
Measured 2026-08-16 (§C89): §C81's figure `alt` translations were extracted, sent to the paid MT and then **discarded at inject** — **627 of 951 chemistry alt segments (65.9%), across 130 of 149 modules**, on merged `main`. `buildFigure`'s id-bearing path returned the source figure block **verbatim**, English `alt` included, and `readAlt(…, getSeg)` sat only in a fallback branch.
<!-- evidence:ex-1 end -->

### ex-2

*Three wrong numbers from regex counts in one C13 session*

<!-- evidence:ex-2 begin -->
Regex counts over `<para>`/`<figure>` nesting produced three wrong numbers in one C13 session (an over-generalised book attribution, a glob silently scoped to one book, and a miscount that included an empty `<caption>`).
<!-- evidence:ex-2 end -->

### ex-3

*The injector's half of §C115 was `indexOf('>')`, which the rule's `[^>]*` wording missed*

<!-- evidence:ex-3 begin -->
The rule above named `[^>]*`. The
  injector's half of §C115 was **`mediaBlock.indexOf('>')`**, under a comment stating *"The `<media>`
  opening tag is everything up to the first `'>'`"* — the same false premise in **imperative** form,
  invisible to every `[^>]*` sweep, and found only by a sentinel that compared VALUES end to end.
<!-- evidence:ex-3 end -->

### ex-4

*Fixing extraction alone manufactured a §C89 drop on m68727*

<!-- evidence:ex-4 begin -->
Measured on m68727: with extraction fixed and injection not,
  the alt was extracted, sent to the paid MT and **discarded at inject** — emitted 1149, reached
  1148 — i.e. a fresh §C89 drop manufactured by a partial fix.
<!-- evidence:ex-4 end -->

### ex-5

*The quote-aware span checked over the two kept books: 457 of 491 modules byte-identical*

<!-- evidence:ex-5 begin -->
Over the two kept books: same match count (3,312 `<media>` open tags), same speed,
  and full-corpus extraction output **457 of 491 modules byte-identical** with the 34 changed ones
  individually accounted for.
<!-- evidence:ex-5 end -->

### ex-6

*The two title primitives disagreed on a self-closing `<title/>`*

<!-- evidence:ex-6 begin -->
The raw-source and DOM primitives above disagreed on a **self-closing `<title/>`** across 5 real organic containers (organic source carries 20; chemistry carries none, so chemistry was safe **by luck**).
<!-- evidence:ex-6 end -->

### ex-7

*The item-17 licence key broke a golden `toEqual` migration oracle*

<!-- evidence:ex-7 begin -->
The item-17 licence key leaked through `book-rendering-config.js` `mergeWithShared()`'s lossless passthrough into `getBookRenderConfig()`'s object and broke a golden `toEqual` migration oracle.
<!-- evidence:ex-7 end -->

### ex-8

*Ids with a dot and a slash: `parseSegments` kept all three, `countModuleSegments` matched 1 of 3*

<!-- evidence:ex-8 begin -->
Measured on a 3-marker document whose 2nd and 3rd ids carry a dot and a slash: `parseSegments` returned all three records, ids intact (`good`, `fs.id`, `a/b`); `countModuleSegments` matched **1 of 3**.
<!-- evidence:ex-8 end -->

### ex-9

*94 of 149 chemistry modules could not be re-injected while `translation-errors.json` read green (§C118, 2026-09-01)*

<!-- evidence:ex-9 begin -->
Measured 2026-09-01 (§C118): **94 of 149 chemistry modules cannot be re-injected at all** — their committed MT predates the re-extraction — while `translation-errors.json` reports `totalChecked: 149 … green: true` over their stale output, because it measures the committed tree rather than what the run wrote.
<!-- evidence:ex-9 end -->

### ex-10

*A literal `[[term:` on a prepared page that neither check could show (§C140 ㉟)*

<!-- evidence:ex-10 begin -->
Measured on §C140 ㉟: a prepared page carried a literal `[[term:`. For chemistry ch03, `render-oracle-check` showed only its known 27-of-424 anchor gaps, and `source-roundtrip-check` exited 1 on its known 20 `meaning#` id renames (not a loss; see the register). Neither could have shown the marker.
<!-- evidence:ex-10 end -->

### ex-11

*The `<span>` fix: every stage reported success, and readers would still have seen `(X=F)`*

<!-- evidence:ex-11 begin -->
In the `<span>` fix the marker was emitted, the marker was resolved, `assertNoMarkerResidue` passed and tag counts matched — and a later pass escaped the `<` that had just been written, so readers would still have seen `(X=F)`.
<!-- evidence:ex-11 end -->

## Commands traps
Moved on 2026-12-04 from CLAUDE.md § Commands, the tooling traps (unknown and unimplemented flags; `process.exit` with output in flight; mutation-test restores; NUL bytes and `grep`), at base commit `3c6e1313e`.

### cm-1

*An undeclared `--output-dir` was dropped with no warning; `api-translate.js` never had that flag (2026-08-07)*

<!-- evidence:cm-1 begin -->
Measured 2026-08-07: passing `--output-dir /tmp/scratch` to a parser that
does not declare it returns cleanly, with the flag absent from the result and **no warning on
stderr**. The tool then runs at full strength with its defaults. This is how a "safe rehearsal into
a scratch directory" becomes a **full-strength run over the real, READ-ONLY `02-mt-output` tree** —
`api-translate.js` has no `--output-dir` option at all, and never had one, though a register entry
described it as "parsed but never read".
<!-- evidence:cm-1 end -->

### cm-2

*The `--output-dir` run of `cnxml-extract.js`: exit 0, scratch directory empty, 3 files modified in the tracked tree*

<!-- evidence:cm-2 begin -->
Verified by running
`node tools/cnxml-extract.js --book orverufraedi --chapter 1 --module m58781 --output-dir <scratch>`
— exit **0**, scratch directory **empty**, stdout printing `→ books/orverufraedi/02-for-mt/…`,
and `git status` showing **3 modified files** in the tracked tree.
<!-- evidence:cm-2 end -->

### cm-3

*A `--json` payload cut to exactly 65,536 bytes through a pipe (`tools/remt-battery.js`, 2026-08-24)*

<!-- evidence:cm-3 begin -->
Measured 2026-08-24 on `tools/remt-battery.js`: a `--json` payload came
back as **150,342 valid bytes** through a `>` redirect and **exactly 65,536** (the pipe buffer)
through `| cat`, 3 runs of 3, `JSON.parse` → `Unterminated string`.
<!-- evidence:cm-3 end -->

### cm-4

*A mutation-test harness's own restore step deleted an uncommitted guard (`tools/lib/remt-checks-extract.js`, 2026-08-24)*

<!-- evidence:cm-4 begin -->
Measured 2026-08-24 while mutation-testing `tools/lib/remt-checks-extract.js`:
a guard written and verified but **not yet committed** was deleted by the harness's own restore
step after round 1; rounds 2–4 then asserted their anchors successfully, ran, and reported red
counts **against a file that had reverted underneath them**. The output looked like evidence.
<!-- evidence:cm-4 end -->

### cm-5

*`git stash` swept in four timestamp-dirty manifests, and the pop came back conflicted (§C177)*

<!-- evidence:cm-5 begin -->
Measured while sizing §C177: a run had left four
  tracked `books/*/02-structure/*-manifest.json` files dirty on nothing but their
  `extractedAt` timestamp. `git stash` swept them in with the two source files, and the
  pop came back **`UU` conflicted**, stranding the tree mid-measurement — the source
  files survived only because golden copies existed.
<!-- evidence:cm-5 end -->

### cm-6

*A sister session's NUL census reported zero hits; one flag apart, `grep -laUP` found the file (2026-09-02)*

<!-- evidence:cm-6 begin -->
Measured 2026-09-02, after a
sister session ran `git ls-files -z docs/ | xargs -0 grep -lUP '\x00'` and reported **ZERO**
hits — concluding this rule's own enumeration was stale. It is not; the command is. On one
known-NUL file: `grep -lUP '\x00' <file>` → **no match**, `grep -laUP '\x00' <file>` → the
filename. Same file, same pattern, one flag apart.
<!-- evidence:cm-6 end -->

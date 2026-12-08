# Decision: No framework move for Ritstjóri's interface now; restructure the vanilla client toward a framework's shape, and make any framework move on a fork or after the editing study

- **Date:** 2026-12-08
- **Status:** Accepted
- **Context owners:** [USER] (ruled in chat on 2026-12-08, after a research session on moving the editor to
  Svelte; the two open points answered the same day) + pipeline (the research and the record)
- **Supersedes:** none. It answers the reopening clause of
  [`2026-08-12-matecat-evaluation-and-editor-architecture.md`](2026-08-12-matecat-evaluation-and-editor-architecture.md)
  without changing that record's decision.
- **Related:** register §C305 in `docs/plans/2026-07-21-post-item17-followup-campaign.md`;
  `docs/audit/2026-11-13-interface-walkthrough-audit.md`;
  `docs/superpowers/specs/2026-11-28-b1-measurement-protocol-ticks-calibration-design.md`;
  `docs/plans/2026-10-23-skerfur-development-plan.md` (§6, and the intervention calendar in §4.1);
  `docs/technical/openstax-tools-analysis.md`

> **FROZEN EVIDENCE — banner-dated 2026-12-08.** This record is *evidence*, never status.
> It describes what was decided on that date and why. **If it disagrees with the active
> register in `docs/plans/`, the register wins** — this file is dated, the register is live.
> Do not sync it, do not update it, do not edit it. Supersede it instead.

## Question

Should Ritstjóri's interface (`server/public/`, `server/views/`) move to Svelte, matching the reader
(namsbokasafn-vefur: SvelteKit 2, Svelte 5, Vite), or to another framework, before the editing study's
first unit opens in January? If not, what should the client code do in the meantime?

At stake: the window before the first unit is the only time before the study ends when the instrumented
pages can change without confounding B1. A wholesale port in that window would carry the January start
with it.

## Decision

**No wholesale framework move now.** Restructure the existing vanilla client toward a framework's shape,
so that a later move (Svelte or another) mostly rewrites display code and keeps the logic:

- the rules that decide values live in DOM-free modules that `npm test` can execute; display code only
  renders from them;
- one derivation per concept, and every place that shows it reads that one derivation;
- shared interface pieces (dialogs, toasts, strings) are shared vanilla modules;
- inline `<script>` blocks and inline `on…=` handlers move into files;
- functions that highlight or diff text return data, not HTML strings, wherever a call chain is touched.

Two constraints, both [USER]'s answers of 2026-12-08:

- **No bundler, and no build step in `deploy.sh`.** Native ES modules (`<script type="module">`) and
  vendored files are allowed. The client modules the server also `require`s stay CommonJS-loadable.
- **The two instrumented pages, the segment editor and the book glossary, are restructured only before
  the first unit opens.** From then until the study ends they take bug fixes and dated interventions
  only. Other pages may go on being restructured during the study.

**Any framework move happens on a fork of the repository or after the editing study ends.**

## Reasoning

### The August record's reopening test, re-run on 2026-12-08

The 2026-08-12 record reopens the framework question on any of three conditions. Checked against the tree:

- **(a) Decorations inside the editable field: not met.** No `contenteditable` in the client. The AI term
  pass's suggestions (G1.23) are drawn in the read-only row display and preview; `segment-editor.js` says
  the redraw "never writes the textarea". The marker backdrop behind the textarea predates August.
- **(b) The same state rendered in three or more places, drifting: met once.** `server/views/books.html`
  draws a chapter's status badge in three places from two derivations. The chapter card uses pipeline
  progress as a fallback; the detail header and the Kafli tab count faithful files only, in two copied
  blocks. A chapter with pipeline progress and no faithful file reads "Í vinnslu" on its card and
  "Ekki hafið" in its header. Checked by reading the code, not in a browser. The audit's other inconsistency rows (books-14,
  books-20, my-work-A-18, admin-25, admin-26) sit in its appendix A8, "hypotheses, not findings", and
  were not re-checked.
- **(c) A build step for an unrelated reason: not met.** `server/package.json` has no build script, and
  `scripts/deploy.sh` installs both trees with `npm ci --omit=dev`.

**This decision is the answer to (b).** The drift is fixed by one derivation, which needs no framework,
and the restructuring makes that rule general.

### The client is growing, and it has already started moving this way

- From 2026-08-12 to 2026-12-08, `server/public/js`, `server/views` and `common.css` together grew from
  24,896 to 34,665 lines. `segment-editor.js` grew from 2,928 to 5,815 lines, and `segment-editor.html`
  from 1,641 to 2,311.
- Since 2026-08-12, 165 commits touched the client, against 286 in all the time before.
- November's work split value rules into DOM-free, dual-loadable files (`segment-save-state.js`,
  `unit-rows.js`, `suggestion-placement.js`, `word-diff.js`).
  - `segment-save-state.js`'s header gives the reason: `segment-editor.js` "touches the DOM at load and
    cannot be required, and no DOM test environment exists".
  - `unit-rows.js` repeats the first half.
  - The other two state other grounds. `suggestion-placement.js` is one file so that the browser and the
    server "decide identically"; `word-diff.js` says only that it follows `segment-validation.js`'s
    dual-load pattern. That is a framework's split between state and view, done by hand. This decision makes it the
  direction rather than a per-file workaround.

### The editing study sets the window

- **The instrument is in the page.** `activity-ticks.js` measures the segment editor and the book
  glossary. `ActivityTicks.modal` wraps the browser's native `confirm`/`prompt`, and P15 rules how a modal
  record counts (B1 design §7.3, and the parameter list).
- **Its validation ran on a commit.**
  - [USER]'s stopwatch check (design §8.6, B-5) passed on 2026-12-02 at production's commit `74535b3cc`.
  - The design's freeze order (§6.5) and the register do not say whether a later editor change undoes
    that pass. #942 changed the editor on 2026-12-07, after it, and its register entries do not mention
    B1. Whether restructuring calls for a re-run is [USER]'s to rule.
  - The scripted calibration, `server/e2e/b1-calibration.spec.js`, must pass on `main` at freeze step 1
    in any case. It drives the real page by `#segments-body`, `.btn-edit` and the pane's textarea.
- **Changes after the first unit confound the study.** The register's 2026-11-28 entry says "any change
  to the editing task after the first unit opens is a confound for B1". The follow-on plan lets interface
  changes in after that only as pre-registered dated interventions that reach all editors at once.
- **So a wholesale port had a deadline.** It would have had to land and pass that calibration before the B1 freeze,
  and perhaps survive a re-run stopwatch check, inside the same weeks as consent, the freeze and the
  pre-registration. [USER] judged that not worth the risk to the January start. The effort of a port was
  not measured.

### What the reference projects show

Read from each project's manifest through the GitHub API on 2026-12-08. **Matecat's source was not read**,
per the 2026-08-12 record's rule against contamination by reading.

| Project | Front end |
|---|---|
| Matecat (LGPL-3.0) | React 18; `draft-js` 0.11.4 (its repository is archived; last push 2023-02-06); Flux; Immutable.js; jQuery; Vite |
| Pontoon (Mozilla) | React 16 and Redux; CodeMirror 6 as the edit field (`translationform/components/EditField.tsx`) |
| Weblate | Server-rendered Django; its client manifest lists Bootstrap and small libraries, no framework |
| OpenStax rex-web | React 16, Redux 4.0.1, TypeScript 4, Create React App 4 |
| OpenStax openstax.org (`os-webview`) | Preact, aliased in as `react` |
| OpenStax CORGI (internal staff tool) | Svelte 3 |

Three lessons:

1. **The hard part of a translation editor is the edit field, and it is chosen apart from the UI
   framework.** Matecat's choice sits in an archived repository; Pontoon's is maintained (CodeMirror moved its
   repositories to `code.haverbeke.berlin`, and `@codemirror/view` 6.44.2 was released on 2026-11-26).
2. **Projects live on their framework for years:** several of the versions above are majors behind. That
   shows they did not upgrade, not that upgrading hurt. Either way, the choice deserves the study's end,
   not a December deadline.
3. **A server-rendered client with small libraries is a workable shape for a translation interface**
   (Weblate), which is the shape Ritstjóri already has.

### Why a framework's shape pays whichever framework follows, or none

- **What carries over to any framework.** A framework port keeps these and rewrites what sits around
  them:
  - the DOM-free value rules and their tests;
  - one derivation per concept;
  - highlighters that return data. `segment-editor.js` interpolates pre-built HTML strings 14 times and
    assigns `innerHTML` 49 times, and `marker-highlight.js`, `term-highlight.js`, `word-diff.js`,
    `suggestion-placement.js` and `htmlUtils.js` return HTML strings. A template framework could escape
    these only through its raw-HTML hatch (`{@html}`, `unsafeHTML`) until the chain returns data.
- **What is worth doing for its own sake,** even though a port would rewrite it:
  - **Moving inline scripts and handlers into files** (198 inline `onclick|onchange|oninput|onsubmit|
    onkeydown|onkeyup|onblur|onfocus` attributes in views and client scripts on 2026-12-08). It is what lets
    the CSP in `server/index.js` drop `'unsafe-inline'` for `script-src` and `script-src-attr`. It is also
    the step a module-based library (Lit, Preact 11) needs first.
  - **Shared vanilla dialog and toast modules.** They answer the cross-page inconsistency the audit verified
    live ("Skoða sem", SH-01).
- **The E2E suite is the safety net, if ids and classes are kept.** Of 1,209 `locator(` calls in
  `server/e2e/`, 890 use a CSS id or class. The liability is the tests that assert on client source text. Three
  were read and confirmed to do so (`servedBaseClientPins`, `termFallbackClientPins`,
  `clientMessageContracts`), and at most 29 test files read client source as text, some of them to execute
  it.

### Why no bundler

- Production installs no dev dependencies, so a build would have to run on the internet-facing server,
  be committed to a public repository, or travel by a second deploy route. CLAUDE.md pins one route,
  `./scripts/deploy.sh`.
- A bundler's tree would enter the audited `server/` lockfile.
- Native ES modules give imports in place of globals without any of that.
- Five client modules are loaded by the server as well as the browser, and so stay CommonJS-loadable:
  - `segment-validation`
  - `accept-eligibility`
  - `suggestion-placement`
  - `bin-credit`
  - `book-glossary-view`

  Eight server files `require` them (`routes/localization-editor.js`, `routes/terminology.js`,
  `services/bookGlossaryInflections.js`, `services/moduleOpenings.js`, `services/servedEdit.js`,
  `services/suggestionView.js`, `services/propagationService.js`, `lib/suggestionLogs.js`).

## Consequences

- **Commits new and touched client code to the shape in the Decision section.** Restructuring is
  behaviour-preserving, keeps the ids and classes E2E and the calibration spec select on, and keeps
  native `confirm`/`prompt` wherever ticks wrap them.
  - **Replacing one of those dialogs changes what ticks record.** Native modals block timers (B1 design,
    its notes on the existing code), so an in-page dialog would be ticked rather than logged as one
    `modal` record. The propagation-preview mode is defined as that `confirm()`.
  - Whether such a change needs a protocol ruling is [USER]'s. §C218's wanted three-choice Back dialog is
    such a change.
- **Fixes an order for the instrumented pages:**
  1. restructuring of the segment editor and the book glossary lands before the last editor change
     ahead of the B1 freeze, so the freeze's calibration step runs on code that includes it;
  2. whether the stopwatch check is re-run on that code is [USER]'s to rule;
  3. from the first unit until the study ends, those two pages take bug fixes and dated interventions
     only.

  A visible change on any other page editors use (Heim, Orðasafn) is still an interface change under the
  follow-on plan's intervention calendar. The date belongs to the register.
- **Forecloses, until a new record supersedes this one:**
  - a framework in this repository's `server/` before the study ends;
  - a bundler or a build step in the deploy path.

  Reversing either costs a new record and, for a bundler, the build-location decision (where it runs,
  given `--omit=dev`).
- **Keeps a later move cheap.** The restructuring is framework-neutral, so nothing is lost if no framework
  ever follows. A fork that ports the interface can be checked against this repository's E2E suite and
  calibration spec.
- **Leaves the edit-field question separate.** If decorations inside the edit box become necessary
  (B2's term check and B3's propagation are the likeliest source), the edit-field library is its own
  decision (CodeMirror 6, as in Pontoon, is the candidate this research found). It would most likely need
  a one-off bundle, which is the 2026-08-12 record's condition (c).
- **The follow-up work is tracked in register §C305**, not here.

## Alternatives considered

1. **A wholesale Svelte port now, matching the reader** — rejected. It would have to be done before the
   B1 freeze, with:
   - a build location chosen against `--omit=dev`;
   - the source-pinning tests rewritten;
   - the calibration and stopwatch check re-run.

   It would deliver no editorial value by itself: the audit's ten main findings are behaviours (lost text,
   missing links, English errors, identifiers on screen, contrast, keyboard access).
2. **Svelte page by page through `mount()`** (checked in the Svelte 5 docs) — deferred to a fork or the
   study's end, not rejected. It needs a bundler, which this record rules out for now.
3. **Lit** — not adopted now. It is the closest fit to the no-bundler constraint (an ES-module bundle; its
   `html` templates escape interpolated text; `unsafeHTML` is the hatch). But it needs module pages first,
   which this restructuring provides, and the framework choice belongs with the study's end.
4. **Preact with htm** — its no-build route depends on `htm` 3.1.1, released in 2022, whose standalone
   bundle carries an older Preact. Preact 11.3.0 ships no UMD build.
5. **htmx** — suits pages whose state lives on the server, but would add server-side templates beside the
   JSON API, and leaves the editor's client state (drafts, the retry queue, ticks) where it is. Its CSP
   behaviour was not checked.
6. **Alpine.js** — rejected. Its standard build needs `'unsafe-eval'` (the CSP has none), and its CSP
   build bans assignments, arrow functions, template literals and `x-html` (checked in Alpine's docs).
7. **The status quo with no direction** — rejected. The drift in `books.html` and the growth rate make a
   later move costlier every month.
8. **Adopting Matecat's or OpenStax's system** — out of scope: covered by the 2026-08-12 record and
   `docs/technical/openstax-tools-analysis.md`.

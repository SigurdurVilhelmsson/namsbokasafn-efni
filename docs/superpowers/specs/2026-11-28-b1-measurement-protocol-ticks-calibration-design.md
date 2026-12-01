# B1 measurement: the frozen protocol (G1.5), active-time ticks (G1.3) and calibration by value (G1.6) — design

**Status:** proposed 2026-11-28; the builder check's answers added 2026-11-29 (§2 B-8 to B-10, §14, §15). For
[USER]'s approval. Branch `docs/b1-measurement-design`.

**Implements:** the Skerfur plan's §3.1 rows G1.3, G1.5 and G1.6, and its §4.1
([`docs/plans/2026-10-23-skerfur-development-plan.md`](../../plans/2026-10-23-skerfur-development-plan.md)); register §C255.

**Builds on:**
- the served-version and event-log design ([`2026-11-03-served-version-and-event-log-design.md`](2026-11-03-served-version-and-event-log-design.md)).
  It fixed the conventions this design fills in: the editor key (§5.16), the session id and per-act idempotency
  (§5.10), and what a research figure may read (§5.22);
- the G1.15(b) retention-dates design ([`2026-11-21-g115b-retention-dates-design.md`](2026-11-21-g115b-retention-dates-design.md));
- the decisions that editors start from Fable's text
  ([2026-11-24](../../decisions/2026-11-24-editors-start-from-fable-text.md)) and that each unit has one sign-off by a
  head editor who is not its owner ([2026-11-28](../../decisions/2026-11-28-one-sign-off-per-unit-head-editors-own-terms.md)).

> **✏️ AMENDED 2026-11-29: PR 2's plan departs from §7 in fifteen places and adds one thing.** The plan is
> [`docs/superpowers/plans/2026-11-29-b1-pr2-ticks.md`](../plans/2026-11-29-b1-pr2-ticks.md); its "Calls beyond the
> spec" give the reasons. [USER] approved the first two on 2026-11-29 and let the rest of the plan's calls stand; the
> last eleven are the build's.
> - **§7.9, §7.2, §7.5:** a session's end is a row in `research_session_ends (session_id, editor_key, final_seq,
>   recorded_ms)`, inserted once after a duplicate check, not a `research_sessions.final_seq` column set later. Setting
>   a column is an `UPDATE`, which the append-only guard forbids. Wherever this design says a body "sets
>   `final_seq`", read "inserts that row"; §8 reads the value through a join.
> - **§7.2, §7.5:** the session and tick paths never attempt to open the research file (`researchDb.peekHandle()`),
>   because an open attempt logs at the time of the request that caused it. The outage monitor's timer drives
>   reopening.
> - **§7.2:** both answers carry `retryMs`; a capture answer also carries `queueMax`, `beaconMaxBytes`, `prevSessionsMax` and `ack` (the
>   `prevSessions` ids whose end the server holds).
> - **§7.11:** the tick-health floor counts editor keys with sessions in the window, not keys with ticks, so a total
>   write failure stays visible.
> - **§7.14:** for a research path the error handler logs no error object and no message, only its type, code, status
>   and method: a JSON parse failure carries the raw request body, and Node's parse message quotes part of it.
> - **§7.15:** the confirmation text also names the second deletion step, in the consent text's own words ([USER]'s
>   instruction; they approved the wording on 2026-11-29).
> - **§7.2, §7.3 (the build's, from Task 3's review):** the browser sends as `prevSessions` only the entries their own
>   page marked ended (at `pagehide` or a book switch), keeps at most `prevSessionsMax` of them, and a page restored
>   from the back-forward cache asks for a new session. An unmarked entry may belong to a page still open in another
>   tab, and recording its end early, and write-once, would hide a later tail loss. So a tab killed without
>   `pagehide` gets no known end: it counts as *end unknown* (§7.5), which the loss record reports.
> - **§7.2:** "Ticks naming another book are dropped" cannot arise: a record carries no book (§7.4), the stored book is
>   the session's, and a book switch starts a new session.
> - **§7.14, the residual:** "the session route shares that message" does not hold, because the session and tick
>   routes never log (§7.5). The shared message now comes from the consent routes (the page's read among them, which
>   any member visiting `/research` makes), `researchDeletion` and `researchLog.ensureKey`. It names no act, but a
>   line's time still dates a failed consent-page request.
> - **An addition (the build's):** research paths get their own rate-limit bucket. The general limiter is keyed by
>   IP, a ticking tab posts every 5 seconds, and editors behind one school NAT share an IP, so ticks could otherwise
>   use up the budget their saves need. *(Narrowed by the final review: the bucket covers only the session and tick
>   routes, so ticks can never refuse a withdrawal.)*
> - **§7.5 (the build's, from the final review):** the outage monitor records whether capture can happen, not
>   `/api/health`'s verdict: a closed or sticky research handle is an outage, and `backup-stale` is not.
>   `/api/health` itself is unchanged. P8 reads its outage windows from these lines.
> - **§7.11 (the build's, from the final review):** the share of modal time is modal time over recorded time
>   (`TOTAL(dur_ms)`, which cannot overflow on an unbounded modal length), not a share of records.
> - **§7.3 (the build's, from Task 11's review):** a partial tick is also pushed at an away and at a modal's start,
>   not only at `pagehide`, so the present time just before them is recorded; `awayMs` rides on the first record
>   after each return. Without it, about half a tick per away or dialog was lost.
> - **§7.3 (the build's, at [USER]'s request before merge):** only a `204` acknowledges a ticks POST, so an
>   unreadable answer keeps the records; and a failed first session request is retried at the 1st, 2nd, 4th, 8th…
>   activity and at each return to visible, before any `retryMs` is known.
> - **§7.2, §7.3 (the build's, from Task 13's review):** `ActivityTicks` also exposes `stop()`, which ends the session
>   as a book switch does. The segment editor calls it when the editor leaves a unit or changes book, so it captures
>   only while a unit is open, which is when the consent line shows (§7.8). A segment-editor session is therefore one
>   unit visit, not one page load.
> - **§7.7 (the build's):** the unit-approval route admits a top-level `sessionId` beside `items`; it refused every
>   other key before (G1.21's ruling P14). Its 400 message names both keys, in the Icelandic [USER] approved on
>   2026-11-30.
>
> **✏️ AMENDED 2026-11-30: §C271 (B1 PR 2's deferred review minors) changes §7.3 in four places and the consent page
> in one, each [USER]'s call on 2026-11-30.** The register's §C271 entry and its PR give the evidence.
> - **§7.3, activity:** a native dialog's close counts as activity: it sets the last-activity time and adds no act. A
>   dialog's clicks and keys never reach the page, yet its close is always the editor's own act. Without this, the
>   ticks after a dialog report `idleMs` too high by the dialog's length, and after a dialog longer than `idleCapMs`
>   ticking waits for the next keystroke. *Cost if wrong:* a dialog's close resets idleness although the editor did
>   nothing else.
> - **§7.3, away detection:** the tick timer also notices an away that no event announced (the page no longer
>   visible or focused), so that away gets `awayMs` and `sameSegment`, which it never got before. Time away never becomes
>   a duration: the span between the last tick and an away only the timer notices, up to one `tickMs`, is not recorded,
>   and neither are the acts in it. *Cost if wrong:* the away is stamped up to one `tickMs` late, so its `awayMs` is
>   short by at most that, and up to one `tickMs` of present time before it goes unrecorded (the safe direction).
> - **§7.3, the first return:** a page that starts hidden or unfocused records no `awayMs` and no `sameSegment` on its
>   first return, because time before first use is not an interruption. Active time is unaffected. *Cost if wrong:* an
>   interruption analysis loses those records. Before this, a background tab's waiting time, possibly hours, counted as
>   an away.
> - **§7.3, transport:** every `pagehide` beacon blob carries `finalSeq`, not only the last. Browsers cap the keepalive
>   bodies in flight from one document at 64 KiB in total, so with `BEACON_MAX_BYTES` at 60,000 a second blob is
>   refused while the first is sending, and the last blob, the one that carried `finalSeq`, was the one most likely
>   lost. The record is unchanged, and the server records the end once.
> - **§7.15, §7.3 (local storage):** after a successful withdrawal the consent page clears every `research-ticks:`
>   entry this browser holds, because the consent text's "everything recorded is deleted" covers them. Each entry
>   holds the time a capture began. The page also clears them whenever it reads a state that is not consented
>   (undecided, declined or withdrawn), which covers a withdrawal made from another browser too. An entry that a
>   ticking tab still open at the withdrawal rewrites afterwards stays, marked ended, until this browser next opens the
>   consent page or the editor consents again.
> - **Not changed:** whether Firefox or Safari fire a blur around a native dialog is unmeasured (Chromium 159 does not).
>   Durations are not counted twice either way. The sign in the data depends on when the blur is delivered, and both
>   forms are written next to the code: a blur before the dialog blocks gives a modal record followed by a tick whose
>   `awayMs` is about that modal's `durMs`; a blur delivered only after the dialog closes gives a modal record followed
>   by a tick with a small non-null `awayMs`.
> - **§7.8 (enforcement, not a change):** "no consent line, no capture" is now checked where a session is requested,
>   where an answer begins one, and at every tick. If the line is missing, detached or hidden, the session stops, and
>   the time since the last tick is not recorded.

> **✏️ AMENDED 2026-11-30: §7.14's `location` is a regex, as PR 2 (#852) built it and as production has it since
> 2026-11-30.** It reads `location ~* ^/api/research(/|$)`, not `location ^~ /api/research/`. Express matches routes
> in any letter case, so `/API/RESEARCH/ticks` reaches the research router, while a prefix location is case-sensitive:
> such a request would fall through to `location /` and be logged with the editor's address. `~*` matches in any case,
> and `(/|$)` keeps a path like `/api/researchers` out. nginx checks regex locations after the prefix ones, and a
> matching regex wins over `location /`. §7.14's checks read accordingly: `sudo nginx -T` shows both log lines inside
> that block, and the counts match `/api/research` in any case. *Cost if wrong:* nginx uses the first matching regex
> location in the order they appear, so a regex location matching these paths added above it would take them; the
> editor site has no other regex location today.

> **✏️ AMENDED 2026-11-30: B1 PR 3 departs from §8 in eighteen places and adds two readings, one bullet each.** The
> killed-tab case has two bullets because it departs twice: once where the 2026-11-29 amendment superseded the table's
> row, and once in how the build kills the tab. The plan is
> [`docs/superpowers/plans/2026-11-30-b1-pr3-distance-active-time-calibration.md`](../plans/2026-11-30-b1-pr3-distance-active-time-calibration.md);
> its "Calls beyond the spec" give the reasons. The five marked *(the build's)* were made during the build and give
> their own reasons; two of them extend a plan call and follow its bullet. They were marked, and the §8.6 reading
> added, on 2026-12-01.
> - **§8.1:** the editor view moves into `tools/lib/mt-normalize.cjs`. `acceptanceService.editorViewOf` is not
>   exported, and requiring the service would pull the editorial database module into a pure library. The function
>   moves verbatim next to the three steps it composes, and the service imports it from there, so MT acceptance runs
>   the same code. *Cost if wrong:* none in behaviour; a reader looking for the function in the service finds an import.
> - **§8.1, §8.2:** a one-token marker is one element of a token array, its own canonical text (for example
>   `[[MATH:3]]`), not a private-use code point. Levenshtein needs only equality, so the distance is the same, and a
>   bare `[[xref:id]]` or `[[docref:target]]` cannot be given a code point without a collision-prone hash. *Cost if
>   wrong:* none in value; P4 now says so.
> - **§8.1:** the marker table is classified by shape, as the protocol draft's `b1-marker-classes` block, and `lb`
>   and `rb` are the literal characters `[` and `]` (from `tools/lib/exercise-html.js`). No type is dropped outright.
>   A well-formed marker of a type the table lacks throws, so a new type stops the analysis instead of counting
>   wrongly. An unclosed `[[` stays literal text and is counted as malformed. *Cost if wrong:* a type the extractor
>   adds later stops the analysis until it is classified, which is the intended failure.
> - **§8.1, malformed markers (the build's):** three more shapes stay literal text and are counted as malformed, where
>   the plan named only an unclosed `[[`. A stray `]]` was counted from the build's first commit. A `keep` marker with
>   no body (`[[i]]`) and a `literal` marker with a body (`[[lb:xyz]]`) were added by the final review's fix wave:
>   before it the first was dropped and the second lost its body, neither counted, so text could leave the distance
>   without a trace. The study books' MT and Fable layers hold neither of those two (their malformed total is the same
>   before and after the fix). *Cost if wrong:* none in value on that corpus; in an editor's text such a shape counts
>   as characters instead of vanishing.
> - **§8.1, trim:** whitespace is removed at both ends of the text and kept everywhere else, a step between NFC and
>   the markers that §8.1 does not list. Whitespace at the ends is not part of the text a reader sees, while a changed
>   space inside it is a changed character; the editor view already joins hard wraps. *Cost if wrong:* an edit that
>   only adds or removes whitespace at an end counts as no edit. P4 now states the step, so the protocol can rule
>   otherwise.
> - **§8.3:** overlap between sessions is placed on the wall clock: a record's active span is
>   `[wallMs - durMs, wallMs - durMs + activePart)`, and the intersecting span is subtracted from the later-issued
>   session, so per-session totals sum to the union. It is the one place the analysis reads the wall clock, so a
>   session with a clock anomaly can be misplaced. *Cost if wrong:* P15 item 7 can rule otherwise before the freeze.
> - **§8.3:** a clock anomaly is P15 item 8's one-tick rule over consecutive records of a session, skipping a pair
>   after a tick whose idle time reached the capture cap (ticking stopped there and resumed).
>   `research-tick-health.js` keeps its own 60-second instrument-health rule; the two answer different questions.
>   *Cost if wrong:* a resumed session after a long idle could be flagged; the skip is there to prevent it.
> - **§8.3, a lost record (the build's):** the clock-anomaly rule also skips a pair whose seqs are not consecutive,
>   which the plan's call does not. A lost record's time sits in that step, so the step measures the loss rather than
>   the clock, and loss already reports the lost record. *Cost if wrong:* a clock anomaly next to a lost record goes
>   uncounted.
> - **§8.3, loss:** a session's loss share is counted against `max(final_seq, highest received seq)` rather than
>   `final_seq` alone, and against the highest received seq where the end is unknown (flagged as such, §7.5). An end
>   row naming a lower number than one received would otherwise read as negative loss. *Cost if wrong:* such a
>   session reads as no loss instead of showing the fault in its end row, and no figure reports that fault on its own.
> - **§8.3, §6.5, the analysis parameters:** `server/lib/b1Params.js` gains the four analysis keys as `null`
>   (`IDLE_THRESHOLD_MS`, `IDLE_SENSITIVITY_RANGE_MS`, `LOOKUP_LIMIT_MS` and `LOSS_LIMIT_SHARE`), matching the
>   protocol's `b1-params` block, where they are open (P15 items 2, 3 and 6). The report script reads them as defaults
>   and refuses a run while the threshold or the lookup limit is null; the libraries never read them and take every
>   analysis parameter as an argument. The freeze PR fills the block and the constants together (§6.5 step 5).
>   *Cost if wrong:* none in value; a value still null at the freeze makes the script refuse instead of measuring with
>   an invented one.
> - **§8.4:** presence is emulated in the calibration and everything else is real. Every page reads visible and
>   focused in headless Chromium whatever the test does (measured: a background tab, a second context and a minimised
>   window all report visible), so no real away or blur can be produced in CI. An init script makes
>   `document.visibilityState` and `document.hasFocus()` controllable per page and dispatches `blur`,
>   `visibilitychange` and `focus` in a browser's order; the client's handlers, timer, transport, the server, the
>   research file and the analysis run unchanged. *Cost if wrong:* a defect in how a real browser orders those events
>   would not show; the handlers read the live properties, so the emulation exercises the same code path.
> - **§8.4, killed tab:** the table says the killed session's `final_seq` arrives with the next session request, but
>   the 2026-11-29 amendment sends only entries a page marked ended at `pagehide`. The case asserts the amended
>   behaviour: the killed session counts as end unknown and the other session is unaffected. *Cost if wrong:* none;
>   the table's row was superseded by the amendment.
> - **§8.4, outage:** the research file is made unavailable by renaming it away and back. The session and tick paths
>   read the handle only while it is still at its path (`peekHandle` with `stillAtPath`), so a rename reads as
>   unavailable and renaming back restores it. No switch is added to the server. *Cost if wrong:* an outage that
>   closes the handle differently (a corrupt file) is not exercised.
> - **§8.4, seed and consent:** the seed adds editors and assignments only. Each case's editor consents or declines
>   through `POST /api/research/consent` with `{decision, textVersion: 'b1-calibration'}`, which also mints the key
>   the real way, instead of the seed inserting a consent row. One consenting editor serves one case, so cases cannot
>   overlap each other and the withdrawal case deletes only its own rows. *Cost if wrong:* none; this is closer to
>   production than a seeded row.
> - **§8.4, modal case:** it runs on the free-running page clock. A native dialog blocks the page, and a clock cannot
>   be advanced while one is open (measured: `fastForward` does not return), so the clock resumes while the dialog is
>   held and the truth is its real length. *Cost if wrong:* the recorded length carries scheduling noise, so the case
>   checks it against a range that the harness's own timings bound, not an exact value.
> - **§8.4, pass bound (the build's):** "within one tick" is read strictly, under 5000 ms. The computed values match
>   the truths exactly, and an inclusive bound could never fail a mutant off by exactly one tick. *Cost if wrong:* a
>   value off by exactly one tick fails, which §8.4 calls a failure anyway.
> - **§8.4, page clock (the build's):** the page clock runs while the segment editor loads and is paused about 2 s
>   after the session begins, and each truth is measured from the client's own start. Pausing before load stops the
>   editor's own `setTimeout` polling, so no unit opens. *Cost if wrong:* none, provided no truth is computed from
>   the rows it checks; each is a constant of the case's schedule.
> - **§8.4, killed tab (the build's):** the case uses a browser crash (CDP `Page.crash`), because Playwright's
>   `page.close()` fires `pagehide`, which marks the entry ended and sends an end row. *Cost if wrong:* none.
> - **§8.4, withdrawal (a reading, not a departure):** the table's "no rows remain" means the immediate deletion of
>   the interval's data rows: events, ticks, session ends, sessions and loss rows. The key row is removed later by
>   `research-withdrawal.js`, which [USER] runs (the G1.1+G1.2 spec's §5.15 and PR 4's decision 14). The case asserts
>   the first step, and that the key row still exists, which pins the designed two-step deletion.
> - **§8.6, the expected values (a reading, not a departure; [USER] ruled it on 2026-12-01):** §8.6 compares each
>   stretch with the stopwatch's but does not say what a computed stretch should equal. The runbook,
>   [`docs/research/b1-stopwatch-check.md`](../../research/b1-stopwatch-check.md), fixes that before the run in its
>   Pass section: the stopwatch length plus `T`, the idle tail the instrument counts after a stretch's last act, on
>   every stretch except the last, which ends at the close; and plus `L`, the lead-in, where the session's start
>   counts. [USER] ruled that this +T/+L mapping fills in §8.6 rather
>   than departing from it. The runbook's rule that a run breaking its idle and pause limits is reported and not
>   compared is the condition under which those values hold, so this bullet counts it as part of the same reading
>   (Claude's call; the ruling named the mapping).

> **✏️ AMENDED 2026-12-01 (register §C272): a tick without `idleMs` has no active part.** §8.3's formula needs an idle
> time. The ingest admits a tick without one, though the real client always sends it, and PR 3 counted such a tick as
> fully active. Now none of its time counts, and each session's `flags.idleUnknownTicks` (printed by the report script)
> says how many it had. The protocol proposes this as P15 item 22, so [USER] rules it at freeze step 4, and the
> calibration asserts the count is 0 for the real client. *Cost if wrong:* a tick sent without its idle time loses up to
> one tick of real activity, and the count shows how many such ticks there were.

> **✏️ AMENDED 2026-12-01, later (register §C272): overlap between sessions is counted once per instant; overlap
> inside one session is not netted.** The 2026-11-30 bullet on overlap said per-session totals sum to the union. Two
> records of one session can overlap each other on the wall clock, after a backward clock jump or by a millisecond of
> rounding between the two clocks the client reads (the calibration's data holds one such pair, of 1 ms). Before
> this, each such record netted its own overlap with the earlier sessions, so the same instant could be netted twice
> and `flags.overlapMs` counted it twice. Now each instant of an earlier session comes off a session once. The two
> records' overlap with each other is not netted: their durations come from the page's own clock, and P15 item 8
> flags a jump and never excludes for it. So per-session totals sum to the union except for such within-session
> overlap. P15 item 7 now says so, so [USER] rules it at freeze step 4. *Cost if wrong:* netting would be the other
> reading; it removes up to a clock jump's length of real time, and rounding's milliseconds.

> **✏️ AMENDED 2026-12-01, third (register §C272): a bare `[[lb]]` or `[[rb]]` is malformed, and pairing lists the
> base segments the final text lacks.** The PR 3 bullet on malformed markers counts a `literal` marker with a body; a
> bare one (`[[lb]]`, no colon) became `[` without a count. Only the empty-body form is the escape: that is what
> `tools/lib/exercise-html.js` emits, and its own parser refuses a bare `[[lb]]` as a stray `[[`. So the bare form now
> stays literal text and is counted, like `[[i]]`. Over the study book's 68,343 English, MT and Fable segments no
> normalisation result changes (the malformed total stays 2). Pairing keyed every final occurrence and dropped a base
> occurrence the final text lacked without a trace; `pairForDistance` now returns the pairs with that list beside
> them, keyed by id and occurrence, so a complete duplicate-id unit lists nothing. What a lost segment does to a
> figure stays the analysis's call. P4 says both. *Cost if wrong:* none in value on that corpus; in an editor's text a
> bare `[[lb]]` counts as six characters instead of one.

> **✏️ AMENDED 2026-12-01, fourth (register §C272): from a linked worktree the throwaway guard also protects the
> main checkout, and a checkout inside the temporary directory stays refused.** §8.4's guard protected the checkout
> its own file sits in. From a linked git worktree, a TMPDIR inside the main checkout therefore passed the main
> checkout's own research file, which lies outside the worktree. The guard now also protects the main checkout of its
> repository, read from the worktree's `.git` file and its git directory's `commondir`, and a `.git` file it cannot
> follow refuses every path. The stopwatch runbook runs from a worktree, so this is where the change applies. A
> checkout inside the temporary directory is still refused: a path cannot tell it from a TMPDIR set to an ancestor
> such as `$HOME`, which would pass files beside the checkout. The refusal now names the remedy, a TMPDIR outside the
> checkout. *Cost if wrong:* a checkout under the temporary directory cannot run the calibration until TMPDIR is
> moved, as the message says; relaxing the rule is [USER]'s call.

> **✏️ AMENDED 2026-12-01, fifth (register §C272): the stopwatch starts at the consent line, so the lead-in is measured,
> not estimated.** The ruled §8.6 reading above (+T on every stretch but the last, +L where the session's start counts)
> stands as written. Only the runbook's procedure changed, as Claude's fix of a §C272 item, not as a new ruling: the
> stopwatch now starts when the consent line appears rather than at the first act. The client starts the session,
> counts the page's start as activity and shows the line in one step, so the first stretch starts at the line
> (measured: within 0.2 s), and the lead-in falls inside the first stretch's measured length instead of being an eye
> estimate added to it. The same day, the runbook's steps 2 to 5 and the calibration project were measured to change
> nothing under the real `books/` tree, a unit's first serve included. *Cost if wrong:* a reaction delay at the line
> counts against the per-boundary allowance, as at any other mark.

---

## 1. Intent

The contract's B1 package promises two figures:
- the extent of change from MT to the approved text, at character and word level, for every newly reviewed unit;
- the editors' active post-editing time per 100 characters, measured systematically from implementation onwards.

Both are reported only in aggregate and never used to compare editors.

G1.1 and G1.2 built the record of *what* editors did: served versions, edits, acceptances and the event log. This
project adds the rest of B1:

- **When and for how long (G1.3).** Nothing measures time today.
- **How it will be analysed, fixed before any data exists (G1.5).** A method chosen after seeing the data weakens
  every claim built on it, and the project is also a research evaluation meant for publication (CLAUDE.md § Purpose).
- **Proof that the instruments read the right values (G1.6).** A count can be right while the values are wrong (the
  sentinel rule in CLAUDE.md). A tick table that fills nicely and computes the wrong active time is the failure this
  catches.

What an editor does before measurement is switched on can never be measured later. So all three must be on
production **before the first unit opens**. The plan's calendar puts pilot units in December, and pilot units count
in the population (§4.1: "the pilot reads instrument health only … and its units stay in the population").

## 2. [USER]'s decisions (the brainstorm, 2026-11-28; the builder check, 2026-11-29)

| # | Decision |
|---|---|
| B-1 | **Ticks run on the segment editor and on the book glossary page**, where head editors decide terms (the 2026-11-28 record). The book glossary page has a *term decision* mode of its own. Term-decision **events** are not logged; they stay with B3, as G1.2 deferred them. |
| B-2 | **The protocol is frozen as a commit in this repository, and the same file is registered on OSF.** OSF gives an independent timestamp and a citable DOI. |
| B-3 | **Draft first, freeze last.** The draft lands first and steers the builds. It is frozen after the scripted calibration passes and before any consented editor's first row. |
| B-4 | **§C255: the derived dataset is an encrypted file in [USER]'s own storage, off the server.** Its 31 December 2030 deletion is a dated step in the protocol, with a calendar reminder. No code change. |
| B-5 | **[USER]'s stopwatch check runs on a local server** at production's exact commit, with a throwaway database and one real unit's text. Production and real units are not touched. |
| B-6 | **Consenting editors see a quiet, static line** saying their active time is recorded. [USER] approves the Icelandic wording in the PR. No pause switch. |
| B-7 | **One design, three pull requests in order:** the protocol draft, then the ticks, then calibration. |
| B-8 | *(2026-11-29)* **Head editors in the study book hold an assignment row for the chapters they own.** G1.13's gate stops waving them through in the study book and checks their consent decision and licence clause, as for any editor. It is a G1.13 change in a PR of its own, **PR 0**, merged before the ticks (§5A). |
| B-9 | *(2026-11-29)* **Tick traffic stays out of both request logs.** The server's request log skips it, and [USER] turns nginx's access log off for the same paths. The consent text now with the data protection officer does not change (§7.14). |
| B-10 | *(2026-11-29)* **PR 2 adds a minimal consent page:** it shows the editor's own decision and has a withdraw button, over the consent routes that already exist. The consent form stays with G1.4. [USER] approves its Icelandic copy in the PR (§7.15). |

[USER] also accepted, in the same conversation, the tick design of §7, the protocol's layout of §6, and the
calibration and distance library of §8. Where this document goes beyond what was shown there, it says so under
§14 (Claude's calls). B-8 to B-10 answer the three builder-check questions that were [USER]'s (§15).

## 3. Goals, non-goals, anti-goals

**Goals**
- A frozen, publicly registered protocol that fixes every analysis choice before the first consented row, with the
  open SD6 values ruled by [USER].
- Ticks from every consenting editor on both pages, with a server-set mode, measurable loss and no dependence on the
  computer's clock.
- Every chapter owner, head editors included, holds an assignment row, so the modes and the unit openings work for
  all of them (B-8).
- The events G1.2 writes carry the same session id as the ticks, so acts and time from one sitting can be joined.
- A distance library and an active-time computation, each proved against known truth by value.
- A mechanical gate: no consent text can be listed while the protocol is not frozen.

**Non-goals**
- **The aggregate reports themselves** (the analysis line, run at the end). This project builds the parts G1.6 must
  calibrate: the distance library and the active-time computation. The reports, their cell-floor suppression and the
  derived-dataset builder come later, under the protocol.
- **B2's change categories.** They join the protocol as a dated amendment before any B2 data exists (§6.6).
- **Term-decision events** (B3), and events from any other surface G1.2 left out.
- **The consent text, its review by the data protection officer, and the consent form** (G1.4). PR 2's page only
  shows an editor's decision and lets them withdraw (B-10, §7.15). See §11.
- **Changing the editing task.** Apart from the consent line (B-6) and the consent page (B-10), nothing editors see
  or do changes. Head editors' rows (B-8) change who is recorded as a chapter's owner, not what anyone may edit.

**Anti-goals: it fails even if it works, if**
- a tick write, an outage of the research file or a slow ingest ever delays or fails an editor's action;
- any route, page or health check exposes a tick, a duration, an activity time or a per-person figure (SD7; the
  served-version design §5.22);
- the server's request log, its error log or either of nginx's logs records research-route traffic, which would show
  who takes part and when they worked, and would outlive a withdrawal (B-9);
- a decliner's or an undecided editor's ticks reach the research file;
- an editor's withdrawal fails, or leaves tick rows behind, because the new tables were left out of a deletion list;
- active time depends on the computer's wall clock;
- a consent text is listed while the protocol is still a draft;
- capture can be switched on in production by anything other than listing an approved consent text.

## 4. Constraints, measured on `main` (`5ebba60c3`)

- **Capture is inert until [USER] lists a consent text.** `APPROVED_CONSENT_TEXTS` in
  `server/lib/researchConsentText.js` is empty. The only way round it is `_setTestApprovedTexts`, an in-process test
  seam. The E2E suite runs a spawned server, so today no E2E spec captures anything (§8.4 needs a way in).
- **`/api/health` is unauthenticated, and its research check reports only `ok` and `reason`, never a count.** The
  comment at the top of `server/lib/researchDbHealth.js` says why: a count would tell the world that someone
  consented. This corrects what Claude proposed in the brainstorm (a tick-loss rate in `/api/health`); see §7.11.
- **Head editors cannot hold an assignment row today.** `assignmentRefusal` (`server/services/assignmentGate.js`)
  answers `bypass-role` for an admin and for a head editor of the book, before its consent and licence checks.
  `chapterHolders` and the opening predicate (`server/services/moduleOpenings.js`) read only
  `user_chapter_assignments`. So without a change, a head editor's own units would read `unassigned`, would never
  record an opening, and their owners would never be checked for consent or licence. B-8 changes it (§5A).
- **Every request is logged with its path and time.** `server/middleware/requestTiming.js` logs method, path,
  status and duration to the service journal (no user), and `server/middleware/errorHandler.js` logs the path of an
  unhandled error. nginx's access log and error log add the IP address. Only consenting editors would send ticks,
  so these logs would show who takes part and when. B-9 keeps research traffic out of them (§7.14).
- **Foreign keys are enforced** (CLAUDE.md § Tech Stack), and `server/services/researchDeletion.js` deletes from
  each research table by name. A new table that references `editor_keys` and is left off those lists makes the
  withdrawal throw.
- **The research schema is not a migration.** Its steps live in `server/lib/researchSchema.js` (`STEPS`, gated by
  `PRAGMA user_version`, currently version 2) and must never go in `server/migrations/`.
- **better-sqlite3 is installed only in `server/node_modules`,** so anything that reads a database lives in `server/`
  (CLAUDE.md § Tech Stack). `server/` is AGPL-3.0.
- **No Claude Code session reads research data** (CLAUDE.md § Purpose). The rule binds once a consent text is
  listed and is followed before that. Claude writes and tests analysis code on synthetic data. [USER] runs it on real
  data. Aggregate counts over everyone are allowed.
- **No CSRF middleware exists.** The `SameSite=Lax` cookie is the control (CLAUDE.md § Auth), and a same-origin
  `sendBeacon` POST carries it.
- **`express.json` accepts 1 MB with `inflate: false`** (`server/index.js`). Browsers cap a beacon at about 64 KB.
- **Native modals block timers.** `propagateSegment` asks `confirm()` after its preview, and `reviewEdit` asks
  `prompt()` for a rejection or discussion note (`server/public/js/segment-editor.js`). While either is open, no
  interval fires. The plan's *propagation preview* mode is that `confirm()`.
- **Four synthetic `input` dispatches** in `segment-editor.js` (today at lines 1441, 2417, 5165, 5234; re-derive)
  fire untrusted events. The click behind each one is the trusted activity (§4.1 of the plan).
- **Static JS is served with no cache-busting** (`server/index.js:173`). A page loaded before a deploy runs the old
  script until it is reloaded.
- **The repository is public.** The protocol is public by design. It names no grant or fund (CLAUDE.md § public
  repository).
- **The editing task must not change after the first unit opens** (register, 2026-11-28 entries). PR 2 adds the
  consent line and the consent page, so it must be deployed before then.

## 5. Approaches

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen, B-7)** | **One design, three PRs in order:** the protocol draft; the ticks; calibration | Each PR can be reviewed on its own, and PR 2 can be deployed and checked before PR 3 lands. The three share one set of definitions (modes, session id, normalisation), which one document holds once. |
| 2 | One design, one PR | One review and one deploy. The diff would be several thousand lines across the database, client, server and test layers, and a fault anywhere would hold up the ticks, which have the December deadline. |
| 3 | One design per item | The items share too many definitions. Three documents would restate each other and drift apart, the failure CLAUDE.md § One source of truth exists to prevent. |

**After the builder check, B-8 adds a fourth PR, PR 0** (§5A). It changes G1.13's gate rather than adding to B1, so
it stays its own small PR. It is independent of PR 1 and must merge before PR 2, whose mode tests assume it.

## 5A. PR 0 — head editors hold an owner row in the study book (G1.13; B-8)

**What changes.** In `assignmentRefusal` (`server/services/assignmentGate.js`), a head editor of a **study** book no
longer gets `bypass-role`. They go on to the checks every editor gets: a consent decision on record, a licence
clause, and the book served from the Fable layer. Admins keep `bypass-role` in every book, and head editors keep it
in every book that is not a study book.

**What does not change: what anyone may edit.** Checked on `main`:
- `requireRole`'s chapter check (`server/middleware/requireRole.js`) and `canWriteChapter`
  (`server/services/userService.js`) both let a head editor of the book through from the sign-in token before
  `hasChapterAccess` runs. So a row cannot narrow a head editor's access to other chapters, although
  `hasChapterAccess` alone would.
- `setChapterAssignee` keeps one holder per chapter, so a head editor taking a chapter replaces its previous holder,
  as for anyone.

**What it fixes:**
- `chapterHolders` names a head editor as the owner of their own chapters, so §7.6's `editing` and `review` modes
  work for them;
- the opening predicate (`moduleOpenings.js`) opens a head editor's own unit at their first serve, as for any owner.
  Their serves in units they do not own still open nothing;
- a head editor is checked for a consent decision and a licence clause before being given a chapter. This closes the
  gap for **owners** only. A head editor who owns nothing is not checked, and nothing opens on their serve.

**The assignments page needs no new control.** `getEditorsForBook` already lists head editors and admins, and
`server/routes/admin.js` attaches the gate's verdict to each, so head editors become assignable once the gate allows
it. The builder checks that the page's client shows a head-editor holder correctly.

**The refusal message changes.** `bypass-role`'s text says admins and head editors need no assignment, which stops
being true of head editors in the study book. Its wording changes, or the reason splits in two (left to the
builder). Any new Icelandic text goes to [USER] in the PR.

**The model check changes, not just passes.** In `server/verification/assign-gate/`:
- `AssignGate.cfg` checks `RowsCreatedOnlyForEditors`, and `check.sh` pairs the `bypass-role` reason with it as a
  mutant. B-8 breaks it on purpose.
- `OnlyEditorsHoldRows` and `OnlyEditorsOpen` are **known findings**, which `check.sh` expects to fail: a role change
  after an assignment breaks them, because the gate checks only a row's creation. B-8 does not fix them, but changes
  what they mean, since a head editor holding a row or opening a unit becomes intended.
- So the model's role rule, those three properties, `check.sh`'s pairs and known-finding loop, and
  `replay-findings.js` are restated: rows may be created for an `editor`, or for a `head` in the study book, and the
  known findings become "only owners hold rows" and "only owners open units", still expected to fail on a role
  change. `verify-assign-gate` passes on the result.
- The rule came from the G1.1 + G1.2 design's §8. This design amends it for the study book; that design's frozen text
  is not edited.

**Unchanged rules that now reach head editors too:** licence removal already refuses while the user holds a chapter,
and the retention scope (`server/lib/editorialRetentionScope.js`) strips assignment rows whatever the holder's role.

**Other readers of the table**, directly or through `userService`:
- direct: `server/scripts/read-research-preconditions.js` (its G-1d section lists the study book's rows, so head
  editors' rows appear there), `licenceClauses.js`, `segment-editor.js` (the opening) and `userService.js`;
- through `getBookAssignments`: the progress dashboard (`server/routes/status.js`), which then shows a head editor's
  chapters as assigned, and the assignments page;
- through `chapterHolders`: today only `userService` itself, when an assignment replaces or removes a holder. §7.6's
  mode lookup becomes its second caller.
- **The sign-off rule does not read ownership.** Today's check refuses an approval by the edit's own author
  (`SELF_APPROVAL` in `segmentEditorService.js`), so B-8 does not change its answer. If the 2026-11-28 rule ("a head
  editor who is not its owner") is later built on ownership, it will read these rows.

The builder re-derives the list by searching for `user_chapter_assignments`, `chapterHolders` and
`getBookAssignments`, and confirms that none depends on the holder's role.

**Admins and SD6.** If [USER]'s account is an admin, it stays unassignable. If SD6 makes [USER] a participant who
owns units (§6.4), that needs a further gate change.

**Deadline:** merged and deployed before any head editor is given a chapter of the study book, and so before the
first unit opens.

## 6. PR 1 — the protocol draft (documents only)

### 6.1 Files

- `docs/research/README.md`: what the folder holds, and its one rule: **a frozen file is never edited**; changes are
  new, dated amendment files that cite the frozen file's sha256.
- `docs/research/b1-measurement-protocol.md`, opening with a `Status: DRAFT — not frozen` banner. English, written
  for reviewers and the published report.

### 6.2 What the protocol fixes

Each section is the plan's §4.1 list, brought up to date with the decisions made since. The builder writes the
prose from these sources and cites them.

| § | Section | Content, and where it comes from |
|---|---|---|
| P1 | Purpose | The two contract figures; aggregate only; never comparing editors; never used to check anyone's hours, pay or workload (§4.1). |
| P2 | Population | The units (the plan's 134 newly reviewed chemistry units; the builder confirms the count from the freeze manifest), their segment classes, and *complete* per class under D12. Pilot units are in the population. ch01–ch02 are captured and reported as their own stratum. |
| P3 | Text layers | **Pure:** the MT API output as received; `HAND REPAIR`s and re-requests are documented steps, reported separately. **Served:** Fable's edit of the frozen MT (2026-11-24 record), fixed by the freeze tag `freeze-efnafraedi-2e-2026-11-25`. **Final:** the editors' approved text at an end-of-editing tag. |
| P4 | Distance | The normalisation (§8.1), character and word tokenisation, the `[[MATH:n]]` token, Unicode NFC. Outputs: the contract's per-unit pure → final figure over every segment of any origin, with n complete of 134; and the research decomposition pure → served, served → final, pure → final, by origin and segment type, hand effort from the last whole-text assist, each unit at its first completion, B3 changes after completion reported separately. The second, independent implementation is the check. |
| P5 | Time | The tick (§7.4); the active-time rule with its idle threshold (§8.3); the four modes plus `unassigned` (§7.6); lookup time as its own component; modal intervals; overlapping tabs; the estimand and how it is aggregated. Primary metric per 100 English source characters, with per source word and per 100 Icelandic characters as secondary measures. Term-decision time is reported as its own component (B-1). What is not captured: time on any other page, including the shared terminology page `/terminology`, where chemistry's terms are not decided (the 2026-11-28 record puts that in the book glossary). |
| P6 | Character counting | Which segments enter the denominator, how markers and `[[MATH:n]]` count. |
| P7 | Assists | The event log's three vocabularies (served-version design §5.10): write path, item type, acceptance origin. Assists are labelled by type and reported as their own category. |
| P8 | Data quality | A loss-rate limit per session (from sequence gaps, against the session's final sequence number where it is known, §7.5); sessions whose end is unknown, counted and reported, never dropped; time lost while the research file was unavailable, reported as outage windows rather than per session; clock anomalies (wall-clock steps that disagree with the monotonic durations); overlapping sessions of one editor; what is excluded and how it is reported. |
| P9 | Strata and exclusions | ch01–ch02; [USER]'s own edits, as a declared stratum or excluded (SD6); calibration data is never in the population. |
| P10 | The cell rule | Only all-editor pools, or breakdowns along dimensions every editor contributes to. Each cell holds units from **at least three editors** (SD6 as ruled 2026-11-26). Never by chapter, chapter group or calendar period. Never complementary cells. |
| P11 | The intervention calendar | Each change to the editing tool reaches every editor at once and is dated. Figures by period are descriptive only. Each unit's sequence number within its editor is a learning covariate. |
| P12 | No re-extraction | No re-extraction of chemistry between the freeze and the end of editing, except as a dated protocol event with an old → new id map applied to every B1 table. |
| P13 | The derived dataset (§C255, B-4) | See §6.3. |
| P14 | Amendments | Dated, reasoned, appended as new files; never edited in place. |
| P15 | Values open for [USER] | See §6.4. |

**A machine-readable parameter block.** The protocol carries one fenced block (` ```b1-params `) holding every
numeric value the code also uses (§7.12). A test in PR 2 parses it and asserts that the code's constants equal it.
The protocol stays the frozen record and the code constant stays the enforceable value; the test keeps them from
drifting apart. *(Claude's call.)*

### 6.3 The derived dataset (§C255, as [USER] decided it, B-4)

- **What it holds:** aggregate tables only, each cell at the three-editor floor, with nothing about an individual
  editor. Not de-identified per-unit rows. The protocol lists the tables, which are the published figures plus the
  finer aggregates needed to check them.
- **Who makes it, and when:** [USER], after the last planned publication and before the raw rows' deletion on
  31 December 2029 (the G1.15(b) date). It is built from `research.db`, so no Claude session makes or reads it. A
  session may write and test the builder script on synthetic data only, and that script belongs to the analysis
  line, not this project.
- **Where it lives:** an encrypted file in [USER]'s own storage, off the server. Never in `research.db`, never in
  `research-exports/`, never in either backup tier.
- **Its server record:** one `research_derived_datasets` row with its absolute path and sha256, as built. The
  retention script's guard refuses `--write` while no such row names a path outside everything that run deletes
  (`server/scripts/research-retention.js`, decision 12). The guard checks the path's form, not that the file exists,
  so an off-server path works.
- **Its deletion:** a dated step in the protocol: on 31 December 2030 [USER] deletes the file and every copy,
  records the deletion in the register, and leaves the server row as the record that the set existed. [USER] sets a
  calendar reminder at freeze time. No code tracks the date (B-4).

### 6.4 The SD6 values the draft marks for [USER]

The draft carries each as **`[RULING NEEDED]`** with the plan's recommendation. None blocks PR 2 or PR 3, which
take them as parameters.

| Value | The plan's recommendation (SD6 row) | Where the ruled value goes |
|---|---|---|
| The estimand's exact form | Total active time over total characters, or a per-unit rate; the plan leaves it open. Reading time counts | P5, and the analysis line |
| The idle threshold and its sensitivity range | "Fixed before any data"; no number given | `b1-params`; the active-time computation (§8.3). The capture cap must be at least the top of the range (§7.12) |
| The lookup limit | "Pre-registered"; no number given | `b1-params`; §8.3 |
| Whether [USER] is a participant | A declared stratum or excluded | P9, and `editor_keys.stratum` (served-version design §5.16). If [USER] is to own units, see §5A's last paragraph |

The other SD6 items are already ruled: the cell floor of three (2026-11-26), the deletion dates (31 Dec 2029 and
31 Dec 2030), and that review-mode and lookup time are reported separately.

**Values with no source, which the draft proposes** *(Claude's call, from the builder check)*. No plan, decision or
ruling fixes these. The draft marks each **`[PROPOSED]`**, distinct from `[RULING NEEDED]`, with its reasoning. They
are on this list so that freeze step 4 (§6.5) rules them with the SD6 values; none is frozen unread. All of them are
applied at analysis, so none changes what PR 2 captures.

| Value | The draft's proposal | Where it goes |
|---|---|---|
| Which characters enter the denominator | English source characters of every segment in the unit, after §8.1's normalisation; a `[[MATH:n]]` counts as one character, and a marker counts only its kept inner text | P6 |
| The loss limit | A session above a stated loss share is excluded from the time figures, and the excluded share is reported. The builder proposes the share with its reasoning | P8, `b1-params` |
| Overlap | Two sessions of one editor key whose tick intervals intersect. The intersecting span is counted once | P8; §8.3 |
| Clock anomalies | Flagged and reported, never a reason to exclude, because no duration comes from the wall clock | P8; §8.3 |
| How a modal record counts | In its mode, up to the idle threshold (§8.3) | P5; §8.3 |
| The marker classes | §8.1's table: keep inner text, one token, or drop, for each marker type | P4, P6 |
| The stopwatch allowance for reaction time | Stated per stretch boundary; the builder proposes it with the runbook | §8.6 |

### 6.5 The freeze (after PR 3; B-3)

In order:
1. The scripted calibration (§8.4) passes on `main`.
2. [USER]'s stopwatch check (§8.6) passes, and its result is recorded in the register.
3. **The log exemption is confirmed on production** by §7.14's check, and the result is recorded in the register.
   The §6.7 gate cannot see nginx, so this step is the only thing that holds it.
4. [USER] rules the §6.4 values: the SD6 values and the proposed ones.
5. **The freeze PR:** fills the values in; changes the banner to `Status: FROZEN <date>`; updates `b1-params` and the
   code constants together; sets `FROZEN_PROTOCOL_SHA256` (§6.7) to the file's sha256.
6. After merge, a tag `b1-protocol-v1` on the merge commit.
7. [USER] registers the identical file on OSF, quoting the tag and the sha256.
8. A registration record, `docs/research/b1-protocol-registration.md`: OSF's DOI, the date, the tag, the sha256. It
   is a new file, so the frozen protocol is not touched.

### 6.6 B2's categories, later

§4.1 has the protocol also fix B2's change categories and validation design. B2 is not designed. They join as
`docs/research/b1-amendment-01-b2-categories.md`, dated and reasoned, before any B2 data exists. The same
registration steps apply.

### 6.7 The gate: no consent text while the protocol is a draft *(Claude's call)*

A test in PR 1 fails when `APPROVED_CONSENT_TEXTS` is non-empty unless:
- the protocol file's banner reads `Status: FROZEN`; and
- its sha256 equals `FROZEN_PROTOCOL_SHA256` in `server/lib/b1Protocol.js`.

Today the list is empty, so the test passes. On the day [USER] lists a text, it goes red unless the freeze has
landed. The test also keeps the frozen file from being edited afterwards. This turns B-3's ordering into a check
that runs in CI, rather than a rule someone has to remember.

## 7. PR 2 — the ticks

### 7.1 How it fits together

```
page load (segment editor / book glossary)
  └─ POST /api/research/session {page, book, prevSessions?} ──► capture? (member, study book, live consent, research file up)
        ├─ {capture:false} → nothing ticks, no line shown; ask again every SESSION_RETRY_MS while visible
        └─ {capture:true, sessionId, tickMs, idleCapMs} → consent line shown, ticking starts
              every tickMs while visible + focused + idle ≤ cap: push a tick
              every tickMs: POST /api/research/ticks {sessionId, ticks:[…]}   (queue kept on failure)
              native modal: wrap it, push a 'modal' record with its duration
              each tick: update this session's highest seq in localStorage (keyed by session id)
              pagehide: sendBeacon the queue (+ a final partial tick + finalSeq)
              save/accept/review/propagate bodies carry sessionId → events' session_id
  server: session → editor key, consent still live → stamp mode + server time → research_ticks
  logs:   nothing under /api/research/ reaches the server's request or error log, or either nginx log (§7.14)
```

### 7.2 The session

**`POST /api/research/session`**, `requireAuth`, body `{page: 'segment-editor' | 'book-glossary', book}`.

- Answers `{capture: true, sessionId, tickMs, idleCapMs}` only when all of these hold:
  - the caller has a `users` row (visitors never: CLAUDE.md § Auth);
  - `book` is a study book (`isStudyBook`, `server/lib/researchScope.js`);
  - the caller has a live consented interval, by the same gate `researchLog.record` uses;
  - the research file is available.
- Otherwise it answers `{capture: false}`, with no reason given.
- The session id is 128 random bits as hex. It is stored in `research_sessions` (§7.9) against the caller's editor
  key, minting the key as `writeEvent` does if minting at consent failed.
- **The tick parameters come from the server** (`tickMs`, `idleCapMs`), so the browser holds no copy of the
  constants. *(Claude's call.)*
- **A session is bound to its page and its book.** If the page switches book, the client asks for a new session.
  Ticks naming another book are dropped.
- **It never fails the page.** An error answers `{capture: false}`.
- **While capture is off, the client asks again every `SESSION_RETRY_MS`** (5 minutes) while the page is visible.
  So a session refused during an outage of the research file, or before a consent given in another tab, starts
  without a reload. *(Claude's call, from the builder check.)* The answer still gives no reason, so a decliner's page
  and an outage look the same to the browser.
- **The body may carry `prevSessions: [{sessionId, finalSeq}, …]`,** the earlier sessions this browser still holds
  in local storage (§7.3), at most `PREV_SESSIONS_MAX`. For each one that belongs to the caller's current key and has
  no `final_seq` yet, the server records it. This is how a session whose last beacon was lost, or whose tab was
  killed, still gets a known end. *(Claude's call.)*

### 7.3 The client script

**`server/public/js/activity-ticks.js`**, loaded by `segment-editor.html` and `book-glossary.html`, exposing one
global:

| Function | What it does |
|---|---|
| `ActivityTicks.start({page, book, getContext})` | Asks for a session; if capture is on, shows the consent line and starts ticking. `getContext()` returns `{chapter, moduleId, segmentId, occurrence}` on the segment editor (the active segment: the open panel, else the row holding the cursor) and `{}` on the book glossary page |
| `ActivityTicks.modal(purpose, fn)` | Runs a native `confirm`/`prompt`/`alert` and pushes one `modal` record with its duration from `performance.now()`. `purpose` is `propagation`, `review-note` or `other` |
| `ActivityTicks.sessionId()` | The current session id, or `null`, for request bodies (§7.7) |

**Rules:**
- **Ticking:** every `tickMs` while `document.visibilityState === 'visible'` and `document.hasFocus()`, whether or
  not anything happened, until the time since the last activity exceeds `idleCapMs`. It resumes at the next
  activity.
- **Activity** is a trusted (`event.isTrusted`) `keydown`, `mousedown`, `wheel`, `scroll`, `input` or `touchstart`,
  heard in the capture phase on `document`. Synthetic events are ignored; the click behind them counts.
- **Time comes only from `performance.now()`.** A tick's `durMs` is the time since the previous tick, or since the
  page regained visibility and focus, capped at `tickMs`. Time spent away never becomes a duration. `Date.now()` is
  recorded beside it (`wallMs`) only to detect clock anomalies.
- **Away and return:** on `visibilitychange` to hidden, or on `blur`, the script notes the moment and the active
  segment. The first tick after it returns carries `awayMs` and `sameSegment`.
- **Transport:**
  - ticks are queued, and every `tickMs` the queue is POSTed; a failed POST keeps the queue;
  - the queue holds at most `QUEUE_MAX` records, dropping the oldest beyond that; the sequence gap records the loss;
  - on `pagehide`, the queue and a final partial tick go by `navigator.sendBeacon` as `application/json` blobs, each
    kept under `BEACON_MAX_BYTES`. The last blob carries `finalSeq`, the highest sequence number the session issued;
  - with every tick, the script writes the session's highest sequence number to `localStorage` under a key holding
    the session id. One key per session means two open pages (B-1) cannot overwrite each other, and a tab that is
    killed without a `pagehide` still leaves its last value. The next session request from that browser sends the
    other sessions' entries as `prevSessions` (§7.2), and removes each one the server has acknowledged.
- **Answers:**
  - `204`: carry on;
  - `{capture: false}`: stop ticking, empty the queue, hide the line (the editor withdrew, or the interval ended);
  - `401`: stop.
- **It never throws into the page.** Every handler is guarded, and a failure stops ticking quietly.

### 7.4 What a tick holds

| Field | Set by | Meaning |
|---|---|---|
| `seq` | client | 1, 2, … per session, shared by ticks and modal records. A gap is a loss |
| `kind` | client | `tick` or `modal` |
| `durMs` | client | from `performance.now()`, capped at `tickMs` (a tick) or the modal's whole length (a modal) |
| `idleMs` | client | time since the last activity, from `performance.now()` (ticks only) |
| `acts` | client | activities since the previous tick |
| `awayMs`, `sameSegment` | client | on the first tick after a return; otherwise null |
| `modal` | client | the modal's purpose (modal records only) |
| `chapter`, `moduleId`, `segmentId`, `occurrence` | client | from `getContext()`; null on the book glossary page |
| `wallMs` | client | `Date.now()`, for anomaly detection only |
| `mode` | **server** | §7.6 |
| `serverTimeMs` | **server** | at the write |

### 7.5 The ingest

**`POST /api/research/ticks`**, `requireAuth`, body `{sessionId, ticks: […], finalSeq?}`.

1. Look up the session. It must exist, belong to the caller's current editor key, and its page and book fix the
   context. Otherwise answer `{capture: false}`.
2. Check that the interval behind that key is still live, by the same gate `researchLog.record` uses. If not, write
   nothing and answer `{capture: false}`.
3. Validate each record: types, ranges, `seq ≥ 1`, `durMs` within `[0, max]`, at most `INGEST_MAX` records. Drop an
   invalid record; its sequence number then reads as a loss.
4. Stamp `mode` (§7.6) and `serverTimeMs`.
5. Write the batch in one immediate transaction, skipping any `(session_id, seq)` already stored. Find duplicates
   with a SELECT before the insert, as `writeEvent` does. Never use `INSERT OR IGNORE`: it would also hide a CHECK
   or NOT NULL failure. A body with `finalSeq` sets `research_sessions.final_seq` in the same transaction, if it is
   not yet set.
6. Answer `204`, even when the write failed. **A failed write logs nothing.** A line would put a time on a consenting
   editor's activity in the journal, which B-9 keeps out. The lost sequence numbers are the loss record, and outages
   of the research file are recorded by the outage monitor below, which runs whoever has consented. Ticks write no
   `research_capture_losses` row, because that table's columns (module, event type) do not fit a book-glossary
   tick. *(Claude's calls; the first changes this design's 2026-11-28 version, which had a warning line.)*

**What the loss record can and cannot see** *(from the builder check)*:
- a dropped or failed batch: a sequence gap;
- a lost tail: the gap up to `final_seq`, from the beacon or from a later session's `prevSessions` (§7.2);
- a session whose end never arrives (the beacon lost and no later session from that browser): counted as *end
  unknown* and reported (P8), never dropped from the denominator;
- a session refused while the research file was unavailable: no row at all. The retry (§7.2) shortens it, and P8
  reports such time as outage windows, not as a per-session rate.

**The outage monitor** *(Claude's call.)*. Nothing polls `/api/health`, so
its research check keeps no history. An outage window needs a start and an end recorded by something other than a
consenting editor's request, or the record would itself show when someone was working. So PR 2 adds an in-process
timer (unreferenced, every `OUTAGE_CHECK_MS`, 5 minutes) that runs the research check (`researchDbHealth`) and logs
only **changes** of state: one line when the research file becomes unavailable, with the check's reason, and one when
it is available again; plus the state at boot. The lines name no one and carry no count, so a session may read them
filtered (CLAUDE.md § Purpose). P8 takes outage windows from them, to the nearest 5 minutes.

Opened with the research handle's short busy timeout (`BUSY_TIMEOUT_MS`), so a tick write never stalls the event loop
(served-version design §5.1).

### 7.6 The mode, set by the server

| Page | Condition | `mode` |
|---|---|---|
| book glossary | — | `term-decision` |
| segment editor | a `modal` record with purpose `propagation` | `propagation` |
| segment editor | the caller holds the chapter (`chapterHolders` in `server/services/userService.js`) | `editing` |
| segment editor | someone else holds it | `review` |
| segment editor | no one holds it, or the lookup failed | `unassigned` |

- Ownership is a fact in `user_chapter_assignments`, and a client claim about it could not be checked, so the server
  sets the mode. After PR 0 (§5A) head editors hold rows for the chapters they own, so their own units read
  `editing`.
- **A head editor working in someone else's unit is in `review` mode, even when editing there.** Head editors may
  edit anywhere in their book. The protocol states this.
- The lookup is cached per batch, by (book, chapter).

### 7.7 Events gain the session id

- The bodies of save, MT acceptance, review (approve, reject, discuss), unit approval and propagation add
  `sessionId: ActivityTicks.sessionId()`.
- `researchLog` stamps it into `research_events.session_id` when it names a session belonging to the actor's key,
  and leaves the column NULL otherwise. It never refuses an act over it.
- `saveRetry.js` is shared with the Pass 2 editor, so the field stays optional (served-version design §5.18).

### 7.8 The consent line (B-6)

- Shown only when the session answer has `capture: true`, on both pages, in a fixed, unobtrusive place: the segment
  editor's status area beside the save status, and the book glossary page's footer.
- **The text** lives in `server/public/js/ui-strings.js` as `UI.research.captureLine`. Proposed:
  *"Virkur tími er skráður vegna rannsóknar."* [USER] approves the wording in the PR.
- **Static:** no counter, no time, no animation. It is hidden when an ingest answers `{capture: false}`.
- **Its link:** the consent page, `/research` (B-10, §7.15).

### 7.9 The tables (research schema step 3)

`RESEARCH_SCHEMA_VERSION` 2 → 3, one new entry in `STEPS`:

```sql
CREATE TABLE IF NOT EXISTS research_sessions (
  session_id TEXT PRIMARY KEY CHECK (length(session_id) = 32 AND session_id NOT GLOB '*[^0-9a-f]*'),
  editor_key TEXT NOT NULL REFERENCES editor_keys (editor_key),
  page TEXT NOT NULL CHECK (page IN ('segment-editor', 'book-glossary')),
  book TEXT NOT NULL,
  issued_ms INTEGER NOT NULL,
  final_seq INTEGER CHECK (final_seq IS NULL OR final_seq >= 0)
);
CREATE TABLE IF NOT EXISTS research_ticks (
  session_id TEXT NOT NULL REFERENCES research_sessions (session_id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  editor_key TEXT NOT NULL REFERENCES editor_keys (editor_key),
  kind TEXT NOT NULL CHECK (kind IN ('tick', 'modal')),
  mode TEXT NOT NULL CHECK (mode IN ('editing', 'review', 'term-decision', 'propagation', 'unassigned')),
  book TEXT NOT NULL,
  chapter INTEGER, module_id TEXT, segment_id TEXT, occurrence INTEGER,
  dur_ms INTEGER NOT NULL CHECK (dur_ms >= 0),
  idle_ms INTEGER, acts INTEGER, away_ms INTEGER,
  same_segment INTEGER CHECK (same_segment IS NULL OR same_segment IN (0, 1)),
  modal TEXT CHECK (modal IS NULL OR modal IN ('propagation', 'review-note', 'other')),
  wall_ms INTEGER NOT NULL,
  server_time_ms INTEGER NOT NULL,
  PRIMARY KEY (session_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_research_ticks_key ON research_ticks (editor_key);
CREATE INDEX IF NOT EXISTS idx_research_sessions_key ON research_sessions (editor_key);
```

`editor_key` is repeated on each tick so that deletion by key is one statement. A test runs the step on a fresh file
and again on the result, as for steps 1 and 2.

### 7.10 Withdrawal, retention and the byte scan

- Every deletion that removes a key's rows also removes its `research_ticks` and then its `research_sessions`,
  before `editor_keys`:
  - the withdrawal (`researchDeletion`);
  - the retention purge (`research-retention.js` and the steps it calls);
  - any restore or export path that enumerates research tables.
- The leftover-bytes scan covers both tables.
- **The builder re-derives the list** by searching every file that names `research_events` or `editor_keys`. This
  paragraph's list is not to be trusted.
- **The `verify-research-withdrawal` model check is run** before the change is trusted, and its model is extended if
  it enumerates tables.

### 7.11 Monitoring (corrected from the brainstorm)

- **`/api/health` does not change.** In the brainstorm Claude proposed a whole-team tick-loss rate there. The
  endpoint is unauthenticated, and `researchDbHealth.js` is built to report a reason and never a count, because any
  figure about ticks would tell the world that someone consented. The design keeps that rule.
- **Instead, `server/scripts/research-tick-health.js`,** read-only, whole-team only:
  - for a date window, the share of sequence numbers received against the spans the sessions claim;
  - the share of `unassigned` ticks, the share of modal time, and the count of clock anomalies;
  - the share of sessions whose end is unknown (§7.5).
- It prints no per-session or per-editor line, no time of day and no active time.
- **It has a floor of three editors** *(Claude's call, from the builder check)*. A whole-team figure over one or two
  editors is a figure about them. So it refuses to print when fewer than three editor keys have ticks in the window,
  and says only that. The three is P10's cell floor. No constant holds it in the code today, so `CELL_FLOOR` in
  `b1Params.js` becomes its owner (§7.12), and the later reports read the same constant. Above the floor, an
  aggregate over everyone may be run by a session (CLAUDE.md § Purpose).
- **During the pilot,** with one or two editors, [USER] runs it with `--below-floor` and reads the output alone. A
  session never passes that flag, and gets back only what [USER] chooses to report.
- It uses `process.exitCode` only.

### 7.12 Constants (enforceable values)

**`server/lib/b1Params.js`**, each pinned by a test:

| Constant | Value | Note |
|---|---|---|
| `TICK_MS` | 5000 | §4.1 of the plan |
| `TICK_IDLE_CAP_MS` | 30 minutes, **provisional** | must be ≥ the top of the SD6 sensitivity range; a test asserts it once the range is in `b1-params` |
| `QUEUE_MAX` | 720 (one hour of ticks) | Claude's call |
| `BEACON_MAX_BYTES` | 60 000 | under the browsers' 64 KB beacon cap |
| `INGEST_MAX` | 1000 records per request | Claude's call |
| `SESSION_RETRY_MS` | 5 minutes | Claude's call (§7.2) |
| `PREV_SESSIONS_MAX` | 20 entries per session request | Claude's call (§7.2) |
| `OUTAGE_CHECK_MS` | 5 minutes | Claude's call (§7.5's outage monitor) |
| `CELL_FLOOR` | 3 editors | ruled 2026-11-26 (SD6); its first owner in the code (§7.11) |

The test of §6.2 asserts that these equal the protocol's `b1-params` block.

### 7.13 Deploy

- Before the first unit opens, because the consent line and the consent page are changes to the task. PR 0 is
  deployed first.
- No editorial migration. The research schema step runs at boot through `ensureResearchSchema`.
- Nothing is captured until a consent text is listed, which the §6.7 gate holds back until the freeze.
- Old pages (no cache-busting) send no session id and do not tick until reloaded. That is harmless before any
  consent exists.
- **[USER] changes nginx before PR 2 is deployed** (§7.14), so no tick request is ever written to nginx's logs. The
  check there is run after the deploy and recorded before the freeze.

### 7.14 Keeping research traffic out of the logs (B-9)

**The server.** `createRequestTimer` (`server/middleware/requestTiming.js`) skips every path under
`/api/research/`: no line at entry, at close or from the in-flight watchdog. `server/middleware/errorHandler.js`
does the same for the path of an unhandled error under that prefix: it logs the error with the path left out. That
covers a body that fails to parse before any route sees it, which the builder confirms by test.
- **The prefix, not the two tick routes** *(Claude's call)*. The consent page (§7.15) drives
  `POST /api/research/consent/withdraw`, and that path at a time says that someone had consented. A prefix also
  covers any research route added later, which a list of paths would miss: a guard should name the safe shape, not
  the dangerous cases.
- **A test pins it,** with a control: a research path writes no line, and another path in the same run still does.
- **What it costs:** no duration, slow-request warning or in-flight trace for research routes. They are small and
  synchronous, and the research handle's busy timeout bounds them (§7.5).
- The session route is called by every member on both pages, so its lines would not reveal consent on their own. It
  is under the prefix anyway.
- **The research routes' own failure lines name no act** *(Claude's call)*. Today `server/routes/research.js` logs,
  for example, "Consent withdrawal not recorded" with an error code: no path, but a time and an act, which says that
  someone tried to withdraw. Every route under the prefix logs a failure with one shared message and the error code
  only. The session route shares that message and every member calls it, so such a line says nothing about
  consent. A path-keyed count cannot see these lines, so the test pins the message.

**nginx ([USER]).** Production's site configuration gets the same exemption, for **both** of nginx's logs:
- **the access log** writes the IP address and request line of every request;
- **the error log** writes the IP address and request line when the upstream fails, for example during a deploy's
  restart, while a consenting editor's page sends a tick every 5 seconds. So it is routine, not rare.

`access_log … if=` cannot reach the error log; only a `location` can carry its own `error_log`. **And the form
matters:** a `location` holding only the log lines has no proxy settings, so it answers 404. §7.2 makes a failed
session silent, so capture would then never start, and nothing would show it. So the proxy settings move into a
snippet that both locations include, and nothing is repeated:

```nginx
location / {
    include snippets/ritstjori-proxy.conf;        # the existing proxy lines, moved here unchanged
}
location ^~ /api/research/ {
    include snippets/ritstjori-proxy.conf;
    access_log off;
    error_log /dev/null;                           # nginx has no "error_log off"; that would name a file "off"
}
```

The builder reads production's site configuration (a configuration read names no one), writes the exact lines into
the PR description for [USER], and states the one residual: an error nginx logs before it has chosen a location, such
as a malformed request line, still goes to the server-level error log. Ordinary traffic does not produce one.
What it costs: nginx records no upstream failure on a research route. The same failure on any other route is still
logged, so a deploy's restart stays visible.

**Order and check:**
- **Order:** [USER] changes nginx before PR 2 is deployed. The `location` then already covers the existing consent
  routes, and no tick request ever reaches either nginx log.
- **Control:** an unauthenticated `GET /api/research/consent` through nginx still gets Express's `401`, so the
  location proxies. It works before PR 2 too; after PR 2, an unauthenticated `POST /api/research/ticks` must also get
  `401`.
- **The configuration:** `sudo nginx -T` shows both log lines inside the `location ^~ /api/research/` block.
- **Counts, covering only lines written after the reload:** note the access log's line count at the reload; later, a
  count of the lines after that offset containing `/api/research/` reads 0. A count of journal lines since the
  deploy containing `/api/research/` reads 0, while the same count for `/api/health` reads more than 0. Counts of
  matching lines are allowed under CLAUDE.md § Purpose; reading the lines is not.
- The result goes in the register. It is freeze step 3 (§6.5).

### 7.15 The consent page (B-10)

- **Where:** `/research`, a views route with `requirePageAuth()`, served from `server/views/research.html` with
  `server/public/js/research-consent.js`. Its own address, so that G1.4's consent form can later land on the same
  page and the link never changes. *(Claude's call.)*
- **It reads and withdraws; it records no consent.** It calls `GET /api/research/consent` and
  `POST /api/research/consent/withdraw`, the two routes that exist. Recording a decision stays with G1.4's form. The
  comment at the top of `server/routes/research.js` ("There is no page") is updated.
- **The states it shows**, from the GET's answer (`state`, `decidedTextVersion`, `currentTextVersion`):
  - **a visitor** (403, `visitor: true`): the server's message;
  - **no text published** (`currentTextVersion` null): there is nothing to decide yet. This is the state it ships
    in, until a text is listed;
  - **undecided**, **declined** or **withdrawn**: the state, and that the consent form comes with G1.4;
  - **consented**: the state, the text version, and the withdraw button;
  - **a read failure**: the server's `readFailed` message.
- **Withdrawal deletes at once** (`researchDeletion.deleteIntervalRowsNow`). So the button opens an in-page
  confirmation, not a native `confirm()`, whose text says that the recorded data is deleted immediately and cannot
  be restored. After the POST the page shows the new state from its answer.
- **The strings** live in `server/public/js/ui-strings.js` under `UI.research.consentPage`: the title; one line per
  state; the withdraw button; the confirmation text with its confirm and cancel buttons; the line shown after a
  withdrawal. [USER] approves every one in the PR.
- **Linked from** the consent line (§7.8) and from the profile page, so it can be reached when no ticking page is
  open. It is not added to the main navigation; G1.4 decides that. *(Claude's call.)*
- **Tested** by an E2E spec over each state, and by the calibration's withdrawal case (§8.4), which is driven through
  this page.

## 8. PR 3 — the distance library, active time and calibration

### 8.1 Normalisation

`server/lib/b1Distance.js` exports `normaliseForDistance(storedText, enContent)`. The steps are a recommendation the
protocol fixes (P4):

1. **The editor view:** `acceptanceService.editorViewOf(enContent, storedText)`, the same normalisation as MT
   acceptance (`tools/lib/mt-normalize.cjs` beneath it).
2. **Unicode NFC.**
3. **Markers:** one table classifies every bracket marker type as *keep inner text*, *one token* or *drop*. Each
   `[[MATH:n]]` becomes one token. The test that pins the table is **anchored on the corpus**: every type the
   extractor emits into `02-for-mt` must be classified, as CLAUDE.md requires of marker enumerations. A list-vs-list
   test is not enough.
4. **Characters:** Unicode code points (so þ, ð, æ and an NFC-composed á are one each). Each MATH token maps to one
   private-use code point, unique per `n`.
5. **Words:** maximal runs of letters, digits and combining marks, with internal hyphens and apostrophes, plus each
   MATH token. Punctuation is not a word.

### 8.2 Two independent edit distances

- **A:** Wagner–Fischer, two-row dynamic programming over token arrays.
- **B:** Hyyrö's block-based bit-parallel algorithm over integer token ids. It is a different algorithm and a
  different code path.
- `distance(a, b, {level: 'char' | 'word'})` returns A's value and throws if B disagrees. The analysis line can then
  never report a value the two implementations disagree on.
- Tested on hand-computed cases (§8.5), on random pairs, and on real layer pairs from the repository (pure MT
  against the Fable layer). Those are committed MT layers, not research data.

### 8.3 Active time

`server/lib/b1ActiveTime.js`, pure functions over tick rows, taking `{idleThresholdMs, lookupLimitMs, tickMs}` as
parameters, because the protocol applies the threshold at analysis and in both directions across its range.

- **A tick's active part:** the tick covers `(t − durMs, t]`, and the last activity was at `t − idleMs`. Its active
  part is the portion of its interval within `idleThresholdMs` after that activity:
  `clamp(idleThresholdMs − (idleMs − durMs), 0, durMs)`.
- **A modal record** counts in its mode, **up to `idleThresholdMs`** (reading a confirm box is work, but an alert
  left open over lunch is not). The record keeps the modal's whole length, so the cap is applied at analysis and the
  protocol can rule otherwise. *(Claude's call, from the builder check; this design's 2026-11-28 version counted
  it in full.)*
- **Lookup time:** an `awayMs` up to `lookupLimitMs` that returns to the same segment is its own component, never
  added to active time.
- **Data quality:**
  - **overlapping sessions:** two sessions of one key whose tick intervals intersect. Within one browser this
    cannot happen, because a tab ticks only while it has focus; it takes two browsers or devices. The intersecting
    span is counted once, and the overlap is flagged;
  - **clock anomalies** are a `wallMs` step that disagrees with the summed `durMs` by more than one tick. They are
    flagged and never excluded, because no duration comes from the wall clock;
  - **loss** is the sequence-gap share per session, against `final_seq` where it is known. Sessions with an unknown
    end are counted and reported as their own figure (§7.5).
- **Output:** per session, per mode, the totals, the components and the flags. Nothing per editor is printed by any
  script in this PR.

### 8.4 The scripted calibration

**`server/e2e/b1-calibration.spec.js`**, run as its own Playwright project with its own database paths.

- **How capture is switched on in a test.** A test-only entry, `server/e2e/calibration-server.js`, requires
  `server/lib/researchConsentText.js`, calls `_setTestApprovedTexts([...])` with a fixed calibration text, then
  requires `server/index.js`. That works because `index.js` listens as it loads and the override is module state.
  - The production entry point gains **no switch at all**: no environment variable or flag can turn capture on in
    production, which is the last anti-goal of §3. *(Claude's call.)*
  - **The seam guard exempts exactly this one file.** `server/__tests__/researchConsentText.test.js` walks `server/`
    skipping only `node_modules`, `.venv` and `__tests__`, so `server/e2e/` is scanned and this file would fail it.
    The test gains an allowlist naming `server/e2e/calibration-server.js` alone, not the `e2e` directory.
    *(Claude's call.)*
  - **The entry refuses to start except on a throwaway database,** checked by its safe shape: `SESSIONS_DB_PATH`
    must be set and must resolve inside `os.tmpdir()`. Anything else refuses, including an unset variable (which
    resolves to production's file through `resolveDbPath()`) and an explicit path to production's file. The research
    file is derived from it (`server/lib/researchDbPath.js`), so it follows. A red-first test covers the unset case,
    the default path and a path outside the temporary directory. This guard is what holds §3's last anti-goal.
    *(Claude's call.)*
  - The seed inserts an assigned chemistry editor with a consent row naming the calibration text, as
    `server/e2e/seed-fixture.js` already does for the assign gate.
- **The clock:** Playwright's controllable clock (`page.clock`, Playwright 1.65, already used in
  `server/e2e/book-glossary.spec.js`).
- **Cases, each with a known true active time,** on both pages and covering every mode:

| Case | Truth |
|---|---|
| An active stretch: typing every few seconds for N ticks | N × 5 s |
| An idle stretch: no activity past the threshold | only the part within the threshold |
| A hidden tab, then a return | no time while hidden; `awayMs` = the hidden length |
| A blur to another window and back to the same segment | a lookup component, not active time |
| A second tab in the same browser on the same unit | the tab without focus sends no ticks; no overlap and no double time |
| Two browser contexts active at once (two devices) | an overlap flag; the intersecting span counted once |
| A system-clock jump (`setSystemTime`) during an active stretch | unchanged active time; one clock anomaly |
| A propagation `confirm()` held open | one `modal` record, mode `propagation`, its full length recorded; counted up to the idle threshold |
| `pagehide` mid-tick | the beacon arrives; no sequence gap; `final_seq` set |
| A beacon blocked at `pagehide`, then the page reopened | the new session's `prevSessions` sets the old session's `final_seq`; the lost tail reads as loss |
| Two pages ticking at once (segment editor and book glossary), one tab killed | each session keeps its own local-storage entry; the killed one's `final_seq` arrives with the next session request |
| The research file unavailable at page load, then back | `capture: false`, then a session within `SESSION_RETRY_MS` (the clock advanced) |
| A consent withdrawn mid-session, through the consent page (§7.15) | the next ingest answers `capture: false`; ticking stops; the line hides; no rows remain, checked in the file |
| A decliner | `capture: false`; no session row; no tick row |
| Research traffic in the logs | the server's log stream captured during the run holds no line naming `/api/research/` (§7.14) |

- **Pass:** each computed active time within **one tick (5 s)** of the truth, compared by value. A row count is
  never the evidence.
- The spec reads the throwaway research file directly. It holds synthetic data, which the no-AI-reads rule does not
  cover. It runs in CI's E2E job.

### 8.5 Hand-computed distance cases

Unit tests with the expected distances worked out by hand, at both levels:
- one substitution, insertion and deletion;
- a word swap;
- Icelandic letters (þ, ð, æ, ö, and á composed against decomposed);
- a `[[MATH:n]]` moved or changed;
- a marker-only change;
- a duplicate-id unit (G1.12's first-copy pairing);
- a segment re-served after its text changed, so the base differs from the original pure text.

### 8.6 The stopwatch check (B-5)

A runbook, `docs/research/b1-stopwatch-check.md`, for [USER] with Claude:
1. Make a worktree at the commit production names in `pipeline-output/.deployed-commit`, with both `node_modules`
   trees (the memory note on worktree floors).
2. Point `SESSIONS_DB_PATH` at a throwaway path, and start `calibration-server.js`.
3. Seed [USER] as the assigned editor of one real chemistry chapter, consenting to the calibration text.
4. [USER] opens a real unit from the tree and works 15–20 minutes, noting active and idle stretches on a stopwatch.
5. `server/scripts/b1-calibration-report.js --research <throwaway file>` prints the computed stretches.
6. Claude compares the two (allowed: a throwaway file, not production data).

**Pass:** every stretch within one tick, plus a stated allowance for human reaction time. The allowance is one of
§6.4's proposed values, so [USER] rules it before the freeze, and the protocol records it. Nothing touches
production or any real unit. The throwaway path lies inside the temporary directory, as the entry requires (§8.4).

## 9. Order of work and gates

1. **PR 0** (§5A): head editors hold owner rows in the study book. `verify-assign-gate` passes on the restated
   model. **Deployed before any head editor is given a chapter.** Independent of PR 1.
2. **PR 1:** the protocol draft, `docs/research/`, and the §6.7 gate test.
3. **PR 2:** ticks, session (with retry and `prevSessions`), ingest, outage monitor, consent line, consent page,
   the log exemption, schema step 3, deletion coverage, tick-health script, session id on events. The withdrawal
   model check passes. **Deployed before the first unit opens,** after [USER]'s nginx change, and §7.14's check is
   run.
4. **PR 3:** distance library, active-time computation, calibration spec, calibration report script, stopwatch
   runbook.
5. The stopwatch check, then [USER]'s rulings on §6.4's values.
6. **The freeze PR,** the tag, and the OSF registration (§6.5).
7. Only then can a consent text be listed. The §6.7 gate enforces it.

## 10. Testing and verification

- Red-first tests for the gate (§6.7), the parameter-block agreement (§6.2), the schema step, the session and ingest
  conditions, the mode table, the deletion coverage, the log exemption with its control (§7.14), the calibration
  entry's database guard (§8.4), and PR 0's gate change (a head editor of the study book assignable once consent and
  licence are recorded; an admin still refused; a head editor of another book still refused).
- The `verify-assign-gate` skill after PR 0, on the restated model (§5A).
- **Every regression test is run against the broken code first** (memory: `c81-execution-lessons`).
- **Mutation testing follows CLAUDE.md's rule:** copy the file to a golden copy first, restore from it, and `cmp`
  after every round.
- The `verify-research-withdrawal` skill after PR 2.
- Calibration (§8.4) and the hand cases (§8.5) compare values, never counts.
- The full gate before each PR: `npm test`, `npm run lint`, `npm run format:check`, and server E2E (`CI=1`). `npm
  test` alone is not the CI gate.

## 11. Interfaces with other items

- **G1.4 (consent):** the served-version design's consent list (§6, item 1) already names ticks "once G1.3 ships",
  and B-9 keeps tick traffic out of the logs, so the draft with the data protection officer needs no change. The
  draft (item 18) promises withdrawal "in the tool or by telling [USER]"; PR 2's page (§7.15) is the tool's half.
  The consent form, which records a decision, stays with G1.4 and can land on the same page.
- **G1.13 (assignments):** modes and openings depend on chapter assignments. PR 0 (§5A) changes G1.13's gate so that
  head editors in the study book hold rows for the chapters they own. Before chapters are assigned, ticks read
  `unassigned`.
- **G1.22 (editor guide):** the guide must mention the line and what is recorded. It is already behind G1.21 and
  §C262 (`docs/editor-guide/README.is.md`'s Ctrl+Enter row). A separate, small task.
- **The analysis line:** the aggregate reports, the cell-floor suppression and the derived-dataset builder come
  later and use this project's library and computation.
- **B2:** its categories come as a protocol amendment (§6.6).
- **B3:** term-decision events.
- **SD7:** nothing here adds a per-person view.

## 12. Risks

| Risk | Mitigation |
|---|---|
| Browsers differ on focus and visibility (an iPad, a second monitor) | The pilot's instrument health (§7.11) reads loss and anomaly shares before counted editing scales up |
| A modal site is missed and its time is lost | The builder enumerates every native modal on both pages by search. A test asserts that the page scripts call `confirm`/`prompt`/`alert` only through `ActivityTicks.modal` |
| The December deadline | PR 2 is the one that must deploy before the first unit, and it is independent of PR 3. PR 3 must pass before the freeze, which gates consent |
| Fine timelines are sensitive | No route reads them, no figure is per person, health shows no count, and the no-AI-reads rule covers them |
| The consent line changes behaviour | It is static and quiet. The protocol's intervention calendar dates it as present from the first unit |
| The nginx exemption is written as a bare `location` and answers 404, so capture silently never starts | The shared proxy snippet (§7.14), and the check's control: an unauthenticated research request must still reach Express's `401` |
| A head editor is given a chapter before PR 0 deploys | The gate refuses it (`bypass-role`), so no row and no opening can exist early |

## 13. Left to the builder

- Where exactly the line sits on each page, within "unobtrusive and static".
- Test file names and fixtures.
- The exact validation ranges for tick fields.
- How `getContext()` finds the active segment from the editor's existing state.
- The tick-health script's date-window flags.
- Whether `b1-calibration-report.js` and `research-tick-health.js` share a reader module.
- Whether `bypass-role` splits into two reasons or only its message changes (§5A).
- The consent page's layout, within the states of §7.15.
- The exact nginx lines, within §7.14's snippet form, from production's existing site configuration.
- How the calibration spec makes the research file unavailable, and how it captures the server's log stream.

## 14. Claude's calls, for [USER] to check

**What is captured, and what is logged.** These cannot be redone once the first unit opens, so they come first.
1. **B-9 reaches nginx's error log too.** On an upstream failure, such as a deploy's restart, it writes the IP
   address and request line. Only a `location` can carry its own `error_log`, so the proxy settings move into a
   snippet both locations include. One residual is stated: an error nginx logs before it has chosen a location
   (§7.14).
2. **Losses with no sequence gap** *(builder check)*: the client retries a refused session every 5 minutes; each
   session's highest sequence number is kept in local storage, per session and per tick, so its end (`final_seq`)
   arrives by the last beacon or with the next session request; sessions whose end never arrives are counted, not
   dropped; an in-process monitor logs research-file outages as windows (§7.2, §7.3, §7.5).
3. **No ticks on the shared terminology page `/terminology`** *(builder check)*: deliberate. Chemistry's terms are
   decided in the book glossary (the 2026-11-28 record), which B-1 covers. The protocol states that time elsewhere
   is not captured (P5).
4. **The log exemption covers the whole `/api/research/` prefix,** not only the two tick routes, so the withdraw
   route is covered too. The error handler follows the same rule, and the research routes' own failure lines share
   one message that names no act (§7.14).
5. **A failed tick write logs nothing,** where this design's 2026-11-28 version had a warning line (§7.5).
6. **The consent page is its own address, `/research`,** linked from the consent line and the profile page, with an
   in-page confirmation before a withdrawal (§7.15).
7. **The tick parameters reach the browser from the server's session answer** (§7.2), so there is one copy of them.
8. **No `research_capture_losses` rows for ticks;** sequence gaps and `final_seq` are the loss record (§7.5).
9. **A head editor working in someone else's unit counts as `review`** (§7.6).

**Checks and guards.**
10. **`/api/health` stays unchanged,** correcting the brainstorm. A whole-team script reads tick health instead. It
    prints nothing below three editors, and during the pilot [USER] runs it alone. `CELL_FLOOR` becomes the code's
    owner of the three (§7.11, §7.12; builder check).
11. **A gate test ties consent listing to the frozen protocol** (§6.7), and **a parameter block ties code constants
    to the protocol** (§6.2).
12. **Calibration switches capture on through a test-only entry file,** never through an environment variable. The
    seam guard exempts that one file, and the entry starts only on a database inside the temporary directory (§8.4;
    builder check).

**How it is analysed.** These are applied at analysis, so the freeze can still change them.
13. **A modal record counts up to the idle threshold,** where this design's 2026-11-28 version counted it in full;
    its whole length is kept (§8.3; builder check).
14. **The values no source fixes are proposed in the draft** and ruled with SD6 at freeze step 4 (§6.4; builder
    check).
15. **The capture cap is provisionally 30 minutes** until SD6's range is ruled (§7.12).
16. **The word and character definitions of §8.1** are a recommendation the protocol fixes.
17. **Both distance implementations are in-house,** and they must agree on every pair (§8.2).

## 15. The builder check (2026-11-28) and [USER]'s answers (2026-11-29)

A fresh reviewer read this design as its builder and returned eight questions and one item it could settle itself.
Claude checked the two largest against the code before sorting them.

| Builder's question | Went to | Outcome |
|---|---|---|
| How is a head editor's ownership of a chapter recorded? (The gate refuses them a row.) | [USER] | **B-8:** head editors in the study book hold rows; PR 0 (§5A) |
| Tick requests every 5 s land in the request log and nginx's access log | [USER] | **B-9:** kept out of both; §7.14 |
| Where does the consent line link? No consent page exists | [USER] | **B-10:** a minimal page; §7.15 |
| Losses that leave no sequence gap | Claude | §14 call 2 |
| Modal time counted in full with no cap | Claude | §14 call 13 |
| Protocol values with no source | Claude | §14 call 14; §6.4's proposed values |
| May a session run tick health with one or two editors? | Claude | §14 call 10: a floor of three |
| No ticks on `/terminology` | Claude | §14 call 3 |
| *(self-settled)* The calibration entry and the seam guard | Claude | §14 call 12 |

What the code showed for the first two:
- **Ownership.** `assignmentRefusal` answers `bypass-role` to a head editor of the book, and the opening predicate
  reads only assignment rows, so a head editor's own unit could never record an opening.
- **Logs.** The request log carries method, path, status and duration and no user. The path and time alone, beside
  nginx's IP, would show who takes part.

Writing B-8 to B-10 in, and a second review of the result, brought more changes, recorded where they apply:
- **the error handler** needs the log rule too (§7.14);
- **nginx's error log** writes the IP address and request line on an upstream failure, so the exemption covers it
  too, which needs a `location` with the proxy settings in a shared snippet, since a bare `location` would answer 404
  (§7.14);
- **the research routes' own failure lines** named the act, so they share one message (§7.14);
- **outage windows** needed a recorder that no editor's request triggers: the outage monitor (§7.5);
- **freeze step 3** confirms the log exemption on production, since the §6.7 gate cannot see nginx (§6.5);
- **the assign-gate model's known findings** change meaning under B-8, and the indirect readers of ownership were
  checked: the sign-off rule reads the edit's author, not the owner (§5A).

# B1 measurement: the frozen protocol (G1.5), active-time ticks (G1.3) and calibration by value (G1.6) — design

**Status:** proposed 2026-11-28, for [USER]'s approval. Branch `docs/b1-measurement-design`.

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

## 2. [USER]'s decisions in this design's brainstorm (2026-11-28)

| # | Decision |
|---|---|
| B-1 | **Ticks run on the segment editor and on the book glossary page**, where head editors decide terms (the 2026-11-28 record). The book glossary page has a *term decision* mode of its own. Term-decision **events** are not logged; they stay with B3, as G1.2 deferred them. |
| B-2 | **The protocol is frozen as a commit in this repository, and the same file is registered on OSF.** OSF gives an independent timestamp and a citable DOI. |
| B-3 | **Draft first, freeze last.** The draft lands first and steers the builds. It is frozen after the scripted calibration passes and before any consented editor's first row. |
| B-4 | **§C255: the derived dataset is an encrypted file in [USER]'s own storage, off the server.** Its 31 December 2030 deletion is a dated step in the protocol, with a calendar reminder. No code change. |
| B-5 | **[USER]'s stopwatch check runs on a local server** at production's exact commit, with a throwaway database and one real unit's text. Production and real units are not touched. |
| B-6 | **Consenting editors see a quiet, static line** saying their active time is recorded. [USER] approves the Icelandic wording in the PR. No pause switch. |
| B-7 | **One design, three pull requests in order:** the protocol draft, then the ticks, then calibration. |

[USER] also accepted, in the same conversation, the tick design of §7, the protocol's layout of §6, and the
calibration and distance library of §8. Where this document goes beyond what was shown there, it says so under
§14 (Claude's calls).

## 3. Goals, non-goals, anti-goals

**Goals**
- A frozen, publicly registered protocol that fixes every analysis choice before the first consented row, with the
  open SD6 values ruled by [USER].
- Ticks from every consenting editor on both pages, with a server-set mode, measurable loss and no dependence on the
  computer's clock.
- The events G1.2 writes carry the same session id as the ticks, so acts and time from one sitting can be joined.
- A distance library and an active-time computation, each proved against known truth by value.
- A mechanical gate: no consent text can be listed while the protocol is not frozen.

**Non-goals**
- **The aggregate reports themselves** (the analysis line, run at the end). This project builds the parts G1.6 must
  calibrate: the distance library and the active-time computation. The reports, their cell-floor suppression and the
  derived-dataset builder come later, under the protocol.
- **B2's change categories.** They join the protocol as a dated amendment before any B2 data exists (§6.6).
- **Term-decision events** (B3), and events from any other surface G1.2 left out.
- **The consent text, its review by the data protection officer, and a consent page in the tool** (G1.4). See §11.
- **Changing the editing task.** Apart from the consent line (B-6), nothing editors see or do changes.

**Anti-goals: it fails even if it works, if**
- a tick write, an outage of the research file or a slow ingest ever delays or fails an editor's action;
- any route, page or health check exposes a tick, a duration, an activity time or a per-person figure (SD7; the
  served-version design §5.22);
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
  consent line, so it must be deployed before then.

## 5. Approaches

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen, B-7)** | **One design, three PRs in order:** the protocol draft; the ticks; calibration | Each PR can be reviewed on its own, and PR 2 can be deployed and checked before PR 3 lands. The three share one set of definitions (modes, session id, normalisation), which one document holds once. |
| 2 | One design, one PR | One review and one deploy. The diff would be several thousand lines across the database, client, server and test layers, and a fault anywhere would hold up the ticks, which have the December deadline. |
| 3 | One design per item | The items share too many definitions. Three documents would restate each other and drift apart, the failure CLAUDE.md § One source of truth exists to prevent. |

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
| P5 | Time | The tick (§7.4); the active-time rule with its idle threshold (§8.3); the four modes plus `unassigned` (§7.6); lookup time as its own component; modal intervals; overlapping tabs; the estimand and how it is aggregated. Primary metric per 100 English source characters, with per source word and per 100 Icelandic characters as secondary measures. Term-decision time is reported as its own component (B-1). |
| P6 | Character counting | Which segments enter the denominator, how markers and `[[MATH:n]]` count. |
| P7 | Assists | The event log's three vocabularies (served-version design §5.10): write path, item type, acceptance origin. Assists are labelled by type and reported as their own category. |
| P8 | Data quality | A loss-rate limit per session (from sequence gaps); clock anomalies (wall-clock steps that disagree with the monotonic durations); overlapping tabs; what is excluded and how it is reported. |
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
| Whether [USER] is a participant | A declared stratum or excluded | P9, and `editor_keys.stratum` (served-version design §5.16) |

The other SD6 items are already ruled: the cell floor of three (2026-11-26), the deletion dates (31 Dec 2029 and
31 Dec 2030), and that review-mode and lookup time are reported separately.

### 6.5 The freeze (after PR 3; B-3)

In order:
1. The scripted calibration (§8.4) passes on `main`.
2. [USER]'s stopwatch check (§8.6) passes, and its result is recorded in the register.
3. [USER] rules the §6.4 values.
4. **The freeze PR:** fills the values in; changes the banner to `Status: FROZEN <date>`; updates `b1-params` and the
   code constants together; sets `FROZEN_PROTOCOL_SHA256` (§6.7) to the file's sha256.
5. After merge, a tag `b1-protocol-v1` on the merge commit.
6. [USER] registers the identical file on OSF, quoting the tag and the sha256.
7. A registration record, `docs/research/b1-protocol-registration.md`: OSF's DOI, the date, the tag, the sha256. It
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
  └─ POST /api/research/session {page, book} ──► capture? (member, study book, live consent, research file up)
        ├─ {capture:false} → nothing ticks, no line shown
        └─ {capture:true, sessionId, tickMs, idleCapMs} → consent line shown, ticking starts
              every tickMs while visible + focused + idle ≤ cap: push a tick
              every tickMs: POST /api/research/ticks {sessionId, ticks:[…]}   (queue kept on failure)
              native modal: wrap it, push a 'modal' record with its duration
              pagehide: sendBeacon the queue (+ a final partial tick)
              save/accept/review/propagate bodies carry sessionId → events' session_id
  server: session → editor key, consent still live → stamp mode + server time → research_ticks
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
    kept under `BEACON_MAX_BYTES`.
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

**`POST /api/research/ticks`**, `requireAuth`, body `{sessionId, ticks: […]}`.

1. Look up the session. It must exist, belong to the caller's current editor key, and its page and book fix the
   context. Otherwise answer `{capture: false}`.
2. Check that the interval behind that key is still live, by the same gate `researchLog.record` uses. If not, write
   nothing and answer `{capture: false}`.
3. Validate each record: types, ranges, `seq ≥ 1`, `durMs` within `[0, max]`, at most `INGEST_MAX` records. Drop an
   invalid record; its sequence number then reads as a loss.
4. Stamp `mode` (§7.6) and `serverTimeMs`.
5. Write the batch in one immediate transaction, skipping any `(session_id, seq)` already stored. Find duplicates
   with a SELECT before the insert, as `writeEvent` does. Never use `INSERT OR IGNORE`: it would also hide a CHECK
   or NOT NULL failure.
6. Answer `204`, even when the write failed. A failed write logs one warning line naming no person. The lost
   sequence numbers are the loss record: ticks write no `research_capture_losses` row, because that table's columns
   (module, event type) do not fit a book-glossary tick. *(Claude's call.)*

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
  sets the mode.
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
- **Its link:** see §15, question 1. The tool has no consent page yet.

### 7.9 The tables (research schema step 3)

`RESEARCH_SCHEMA_VERSION` 2 → 3, one new entry in `STEPS`:

```sql
CREATE TABLE IF NOT EXISTS research_sessions (
  session_id TEXT PRIMARY KEY CHECK (length(session_id) = 32 AND session_id NOT GLOB '*[^0-9a-f]*'),
  editor_key TEXT NOT NULL REFERENCES editor_keys (editor_key),
  page TEXT NOT NULL CHECK (page IN ('segment-editor', 'book-glossary')),
  book TEXT NOT NULL,
  issued_ms INTEGER NOT NULL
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
  - the share of `unassigned` ticks, the share of modal time, and the count of clock anomalies.
- It prints no per-session or per-editor line, no time of day and no active time. Under CLAUDE.md § Purpose an
  aggregate over everyone may be run by a session. During the pilot it is how instrument health is read.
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

The test of §6.2 asserts that these equal the protocol's `b1-params` block.

### 7.13 Deploy

- Before the first unit opens, because the consent line is a change to the task.
- No editorial migration. The research schema step runs at boot through `ensureResearchSchema`.
- Nothing is captured until a consent text is listed, which the §6.7 gate holds back until the freeze.
- Old pages (no cache-busting) send no session id and do not tick until reloaded. That is harmless before any
  consent exists.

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
- **A modal record** counts in full, in its mode (reading a confirm box is work).
- **Lookup time:** an `awayMs` up to `lookupLimitMs` that returns to the same segment is its own component, never
  added to active time.
- **Data quality:**
  - **overlapping sessions** of one key (time ranges intersecting) are flagged, and the protocol decides the
    exclusion;
  - **clock anomalies** are a `wallMs` step that disagrees with the summed `durMs` by more than one tick;
  - **loss** is the sequence-gap share per session.
- **Output:** per session, per mode, the totals, the components and the flags. Nothing per editor is printed by any
  script in this PR.

### 8.4 The scripted calibration

**`server/e2e/b1-calibration.spec.js`**, run as its own Playwright project with its own database paths.

- **How capture is switched on in a test.** A test-only entry, `server/e2e/calibration-server.js`, requires
  `server/lib/researchConsentText.js`, calls `_setTestApprovedTexts([...])` with a fixed calibration text, then
  requires `server/index.js`. That works because `index.js` listens as it loads and the override is module state.
  - The production entry point gains **no switch at all**: no environment variable or flag can turn capture on in
    production, which is the last anti-goal of §3. *(Claude's call.)*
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
| A second tab on the same unit | an overlap flag |
| A system-clock jump (`setSystemTime`) during an active stretch | unchanged active time; one clock anomaly |
| A propagation `confirm()` held open | one `modal` record, mode `propagation`, its full length |
| `pagehide` mid-tick | the beacon arrives; no sequence gap |
| A consent withdrawn mid-session | the next ingest answers `capture: false`; ticking stops; the line hides; no rows remain |
| A decliner | `capture: false`; no session row; no tick row |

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

**Pass:** every stretch within one tick, plus a stated allowance for human reaction time. The protocol records that
allowance. Nothing touches production or any real unit.

## 9. Order of work and gates

1. **PR 1:** the protocol draft, `docs/research/`, and the §6.7 gate test.
2. **PR 2:** ticks, session, ingest, consent line, schema step 3, deletion coverage, tick-health script, session id
   on events. The withdrawal model check passes. **Deployed before the first unit opens.**
3. **PR 3:** distance library, active-time computation, calibration spec, calibration report script, stopwatch
   runbook.
4. The stopwatch check, then [USER]'s SD6 rulings.
5. **The freeze PR,** the tag, and the OSF registration (§6.5).
6. Only then can a consent text be listed. The §6.7 gate enforces it.

## 10. Testing and verification

- Red-first tests for the gate (§6.7), the parameter-block agreement (§6.2), the schema step, the session and ingest
  conditions, the mode table and the deletion coverage.
- **Every regression test is run against the broken code first** (memory: `c81-execution-lessons`).
- **Mutation testing follows CLAUDE.md's rule:** copy the file to a golden copy first, restore from it, and `cmp`
  after every round.
- The `verify-research-withdrawal` skill after PR 2.
- Calibration (§8.4) and the hand cases (§8.5) compare values, never counts.
- The full gate before each PR: `npm test`, `npm run lint`, `npm run format:check`, and server E2E (`CI=1`). `npm
  test` alone is not the CI gate.

## 11. Interfaces with other items

- **G1.4 (consent):** the served-version design's consent list (§6, item 1) already names ticks "once G1.3 ships",
  so the draft with the data protection officer needs no change. **The tool has no consent page:** only
  `/api/research/consent` exists. The design's §5.14 leaves "in the tool or on paper" to G1.4. This touches the
  consent line's link (§15, question 1).
- **G1.13 (assignments):** modes depend on chapter assignments. Before chapters are assigned, ticks read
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

## 13. Left to the builder

- Where exactly the line sits on each page, within "unobtrusive and static".
- Test file names and fixtures.
- The exact validation ranges for tick fields.
- How `getContext()` finds the active segment from the editor's existing state.
- The tick-health script's date-window flags.
- Whether `b1-calibration-report.js` and `research-tick-health.js` share a reader module.

## 14. Claude's calls, for [USER] to check

1. **The tick parameters reach the browser from the server's session answer** (§7.2), so there is one copy of them.
2. **No `research_capture_losses` rows for ticks;** sequence gaps are the loss record (§7.5).
3. **`/api/health` stays unchanged,** correcting the brainstorm. A whole-team script reads tick health instead
   (§7.11).
4. **A head editor working in someone else's unit counts as `review`** (§7.6).
5. **A gate test ties consent listing to the frozen protocol** (§6.7), and **a parameter block ties code constants
   to the protocol** (§6.2).
6. **Calibration switches capture on through a test-only entry file,** never through an environment variable (§8.4).
7. **Modal records count in full** in their mode (§8.3).
8. **The capture cap is provisionally 30 minutes** until SD6's range is ruled (§7.12).
9. **The word and character definitions of §8.1** are a recommendation the protocol fixes.
10. **Both distance implementations are in-house,** and they must agree on every pair (§8.2).

## 15. Questions for [USER]

*(Filled in after the builder check.)*

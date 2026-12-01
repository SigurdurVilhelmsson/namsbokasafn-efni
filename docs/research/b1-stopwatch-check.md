# B1 stopwatch check (runbook)

For [USER] with Claude. It is the design's §8.6 and freeze step 2 (§6.5): [USER] works in the real segment editor
with a stopwatch, and the computed active time is compared with the stopwatch's. It checks the instrument against a
human's clock, which the scripted calibration (§8.4) cannot.

**Nothing here touches production, a real unit or research data.** Everything runs on a throwaway database inside the
temporary directory, and the calibration server refuses to start anywhere else. The editor is one of the calibration
seed's synthetic users (provider id 93001), who holds chapter 1 of the chemistry book in that throwaway database only.
The segment editor is opened but nothing is saved, so nothing is written to `books/`.

## Pass

Every stretch within **one tick (5 s) plus the allowance** of its expected value, compared by value. The allowance
is **2 s per stretch boundary** (`[PROPOSED]`, P15 item 11 in `docs/research/b1-measurement-protocol.md`): the time to
see the stopwatch and press it at a change of activity. A stretch has two boundaries, so it passes within
5 s + 2 × 2 s = **9 s**. [USER] rules the allowance before the freeze. A stretch off by more is a finding about the
instrument, and the numbers go to [USER]; neither the stopwatch values, the expected values nor the tolerance is
adjusted afterwards.

**The expected value is not the stopwatch's active length, and it is fixed here, before the run.** The instrument
counts present time up to the idle threshold after the last act (`T`, the `--idle-threshold-ms` of step 7, in
seconds), so a computed stretch carries the idle tail up to `T` after its last act. And the client counts the page's
start as its first activity, so the first stretch starts when the session begins, not at the first act. From the
stopwatch marks of step 6 (`m0 = 0` at the first act, then one mark at each change):

- **the first stretch:** (its idle mark − 0) + `L` + `T`, where `L` is the lead-in noted in step 6 (seconds from the
  consent line appearing to the first act);
- **every stretch after it except the last:** (its idle mark − its active mark) + `T`;
- **the last stretch,** which ends when the tab is closed: (the close mark − its active mark), with nothing added,
  because the session ends at the close, before the threshold runs out. If the run has only one stretch, add `L`
  to it.

This holds only for the run step 6 describes: every idle period longer than `T` + 30 s, so each active stretch is
one computed stretch (a shorter pause joins the stretches either side of it into one), and no pause inside an active
stretch longer than `T` / 2. The instrument also rounds a stretch's start back to the start of the tick its first act
falls in, so a stretch after the first can read up to one tick long: that is what the one-tick tolerance absorbs.
`L` is estimated by eye, so its error counts against the allowance; keep it to a few seconds.

## Steps

Verified means Claude ran the command through the point shown on 2026-11-30 (headless Chromium, the real server and
the real report script). Display means a step that needs [USER]'s screen and hands.

1. **A worktree at the deployed commit, with both `node_modules` trees.** Read the commit production names, read-only:
   the `upstream` field of `pipeline-output/.deployed-commit` in the server's checkout. Then, from the repository:

   ```bash
   git fetch origin
   git worktree add .worktrees/b1-stopwatch <upstream-sha>
   cd .worktrees/b1-stopwatch && npm ci && (cd server && npm ci)
   ```

   Not run (it needs the production commit and a network install). The check needs the PR 3 code on that commit:
   `server/e2e/calibration-*.js` and `server/scripts/b1-calibration-report.js`. If the deployed commit predates them,
   use the first commit that holds them and say so in the register.

2. **A throwaway directory, and the variables.** Run the rest from `server/` of that worktree, in one shell:

   ```bash
   cd server
   export B1=$(mktemp -d)                      # inside os.tmpdir(); the entry refuses any other place
   export SESSIONS_DB_PATH="$B1/sessions.db"   # absolute, no symlink
   export JWT_SECRET=test-secret-for-e2e-not-production
   export RATE_LIMIT_MAX=10000000 PORT=3458
   ```

   Verified. `JWT_SECRET` must be that exact value: the sign-in in step 5 signs with the E2E helper's secret.

3. **Seed, and start the calibration server.**

   ```bash
   node e2e/seed-fixture.js && node e2e/calibration-seed.js
   node e2e/calibration-server.js > "$B1/server.log" 2>&1 &
   B1_PID=$!                                   # the server's pid, for step 9
   curl -s localhost:3458/api/health | head -c 80
   ```

   Verified: the server answers on 3458. Leave it running. The research file is `$B1/research.db`, derived from
   `SESSIONS_DB_PATH`.

4. **Consent to the calibration text,** through the real route, which also mints the editor's key. The id is the
   string `'93001'`, as production's token carries it. Until §C273 was fixed (2026-12-01) the session route refused a
   numeric id and answered `{"capture":false}` with HTTP 200, so a numeric id captured nothing while every status read
   as success. Every research route now reads a whole number as its string, but this runbook keeps production's shape.

   ```bash
   TOKEN=$(node -e "console.log(require('./e2e/helpers/auth').getTestToken('editor', '93001'))")
   curl -s -X POST localhost:3458/api/research/consent -H "Authorization: Bearer $TOKEN" \
     -H 'content-type: application/json' -d '{"decision":"consented","textVersion":"b1-calibration"}'
   ```

   Verified: the answer is `{"state":"consented", …}`.

5. **Sign in a headed browser as that editor.** There is no dev login route; the server accepts the JWT as the
   `auth_token` cookie. Write it into a Playwright storage-state file and open the browser from it. The id is the
   string `'93001'` here too (step 4 says why):

   ```bash
   node -e "
   const t = require('./e2e/helpers/auth').getTestToken('editor', '93001');
   require('fs').writeFileSync(process.env.B1 + '/state.json', JSON.stringify({ cookies: [{ name: 'auth_token',
     value: t, domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Lax', expires: -1 }],
     origins: [] }));"
   npx playwright open --load-storage="$B1/state.json" \
     'http://localhost:3458/editor?book=efnafraedi-2e&chapter=1&module=m68664'
   ```

   Verified up to the display, by the answer's body and the research file, not by a status: the same storage state
   in headless Chromium loads the unit signed in, the session answer reads `"capture":true`, the consent line is
   shown, a ticks POST is answered 204, and the research file then holds tick rows for that session. On 2026-11-30 a
   token whose id was the number 93001 got `{"capture":false}` with HTTP 200 on the same server; since §C273's fix it
   is read as the string and is the same caller. `playwright open` itself needs [USER]'s screen. Use `localhost`, never `127.0.0.1`: the cookie's domain is `localhost`.

6. **Confirm capture, then work 15 to 20 minutes in that one unit, with a stopwatch.** Display.
   - **Before the stopwatch starts:** the consent line, _Virkur tími er skráður vegna rannsóknar._, must be visible
     in the editor card, under the save bar (`#research-capture-line`). The client shows it only while a session
     captures. If it is not there, do not start: nothing is being recorded. Stop and check step 5's token.
   - **Act at once:** make the first act (a click into a segment's pane) within a few seconds of the line appearing,
     start the stopwatch at that act, and note the lead-in `L`, the seconds from the line appearing to that act, as
     best you can. The Pass section adds `L` to the first stretch.
   - **The run:** alternate real work (typing in a segment's pane without saving, reading, choosing) with real idle
     periods (hands off, window still focused). At every change between active and idle press the stopwatch and
     write down the elapsed time and which it changed to: an idle mark at the last act before going idle, an active
     mark at the first act after it. Make every idle period longer than the threshold under test plus 30 s (90 s or
     more for 60 s), and at least two of them; inside an active stretch, never pause your input for longer than half
     the threshold (30 s for 60 s). Do not switch windows or tabs, and do not save an edit: those are other modes,
     covered by the scripted calibration.
   - **About a minute in,** Claude runs step 7 once. It must print a `session` line with at least one stretch; if
     it prints no session, the run is capturing nothing and stops.
   - **The end:** finish on an active stretch, then close the tab and press the stopwatch at the close: that is the
     last stretch's close mark.

7. **Print what the instrument computed.** The idle threshold and lookup limit are not ruled yet (P15 items 2 and 3),
   so both flags are required; pass the threshold under test, and a lookup limit the same size:

   ```bash
   node scripts/b1-calibration-report.js --research "$B1/research.db" \
     --idle-threshold-ms 60000 --lookup-limit-ms 60000
   ```

   Verified: it refuses without the two flags (exit 2) and, given them, prints its header and the parameters it was
   given; after step 5's headless stand-in it printed that session, its end and one active stretch. The stretches it
   prints for a real session are what step 8 compares. Add `--json` for the machine form.

8. **Claude compares the stretches** against the stopwatch notes, by value, in a throwaway file (for example in
   `$B1`), allowed because it holds synthetic data. For each stretch: the stopwatch's active length, the expected
   value by the Pass section's rule (with `L` and `T` written out), the computed one, the difference from the
   expected value, and pass or fail against 9 s. Claude reports every stretch, the failures first. A run that did not
   keep step 6's idle and pause limits is reported as such, not compared.

9. **Clean up.** Stop the server (`kill "$B1_PID"`, the pid step 3 saved), then `rm -rf "$B1"`. The result goes to
   the register, where freeze step 2 reads it: the commit, the idle threshold used, `L`, the per-stretch table and the
   verdict.

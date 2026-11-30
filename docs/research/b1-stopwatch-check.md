# B1 stopwatch check (runbook)

For [USER] with Claude. It is the design's §8.6 and freeze step 2 (§6.5): [USER] works in the real segment editor
with a stopwatch, and the computed active time is compared with the stopwatch's. It checks the instrument against a
human's clock, which the scripted calibration (§8.4) cannot.

**Nothing here touches production, a real unit or research data.** Everything runs on a throwaway database inside the
temporary directory, and the calibration server refuses to start anywhere else. The editor is one of the calibration
seed's synthetic users (provider id 93001), who holds chapter 1 of the chemistry book in that throwaway database only.
The segment editor is opened but nothing is saved, so nothing is written to `books/`.

## Pass

Every stretch within **one tick (5 s) plus the allowance** of the stopwatch's value, compared by value. The allowance
is **2 s per stretch boundary** (`[PROPOSED]`, P15 item 11 in `docs/research/b1-measurement-protocol.md`): the time to
see the stopwatch and press it at a change of activity. A stretch has two boundaries, so it passes within
5 s + 2 × 2 s = **9 s**. [USER] rules the allowance before the freeze. A stretch off by more is a finding about the
instrument, and the numbers go to [USER]; neither the stopwatch values nor the tolerance is adjusted afterwards.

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
   curl -s localhost:3458/api/health | head -c 80
   ```

   Verified: the server answers on 3458. Leave it running. The research file is `$B1/research.db`, derived from
   `SESSIONS_DB_PATH`.

4. **Consent to the calibration text,** through the real route, which also mints the editor's key:

   ```bash
   TOKEN=$(node -e "console.log(require('./e2e/helpers/auth').getTestToken('editor', 93001))")
   curl -s -X POST localhost:3458/api/research/consent -H "Authorization: Bearer $TOKEN" \
     -H 'content-type: application/json' -d '{"decision":"consented","textVersion":"b1-calibration"}'
   ```

   Verified: the answer is `{"state":"consented", …}`.

5. **Sign in a headed browser as that editor.** There is no dev login route; the server accepts the JWT as the
   `auth_token` cookie. Write it into a Playwright storage-state file and open the browser from it:

   ```bash
   node -e "
   const t = require('./e2e/helpers/auth').getTestToken('editor', 93001);
   require('fs').writeFileSync(process.env.B1 + '/state.json', JSON.stringify({ cookies: [{ name: 'auth_token',
     value: t, domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Lax', expires: -1 }],
     origins: [] }));"
   npx playwright open --load-storage="$B1/state.json" \
     'http://localhost:3458/editor?book=efnafraedi-2e&chapter=1&module=m68664'
   ```

   Verified up to the display: the same storage state in headless Chromium loads the unit signed in (the cookie is
   accepted; without it the page redirects) and posts `/api/research/session` with a 200. `playwright open` itself
   needs [USER]'s screen. Use `localhost`, never `127.0.0.1`: the cookie's domain is `localhost`.

6. **Work 15 to 20 minutes in that one unit, with a stopwatch.** Display. Alternate real work (typing in a segment's
   pane without saving, reading, choosing) with real idle stretches (hands off, window still focused). Start the
   stopwatch at the first act. At every change between active and idle press it and write down the elapsed time and
   which it changed to. Keep at least two idle stretches longer than the idle threshold under test. Do not switch
   windows or tabs, and do not save an edit: those are other modes, covered by the scripted calibration. Close the tab
   (or leave the page) at the end.

7. **Print what the instrument computed.** The idle threshold and lookup limit are not ruled yet (P15 items 2 and 3),
   so both flags are required; pass the threshold under test, and a lookup limit the same size:

   ```bash
   node scripts/b1-calibration-report.js --research "$B1/research.db" \
     --idle-threshold-ms 60000 --lookup-limit-ms 60000
   ```

   Verified on an empty research file: it refuses without the two flags (exit 2) and, given them, prints its header
   and the parameters it was given. The stretches it prints for a real session are what step 8 compares. Add `--json`
   for the machine form.

8. **Claude compares the stretches** against the stopwatch notes, by value, in a throwaway file (for example in
   `$B1`), allowed because it holds synthetic data. For each stretch: the stopwatch's active length, the computed
   one, the difference, and pass or fail against 9 s. Claude reports every stretch, the failures first.

9. **Clean up.** Stop the server (`kill %1`), then `rm -rf "$B1"`. The result goes to the register, where freeze step 2
   reads it: the commit, the idle threshold used, the per-stretch table and the verdict.

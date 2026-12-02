// Bounded exhaustive check of scripts/deploy.sh's stash -> pull -> pop (steps 2-4) with REAL git.
//
// Promise (deploy.sh header; CLAUDE.md "deploy.yml no longer hard-resets prod": deploy.sh "stashes and
// re-applies local editorial changes instead of discarding them"): every uncommitted change on prod, and
// every file the live server writes while the deploy runs, is back in the working tree (or committed)
// when the deploy's git steps finish; no conflict marker is committed; the repo is not left mid-operation.
//
// How: for every scenario below, build a throwaway origin (bare) + a dev clone + a "prod" clone under
// the OS temp dir, make prod's local changes, push a dev commit, then run the VERBATIM text of
// deploy.sh from "# 2. Stash" up to "# 5. Install" in a bash process inside the prod clone, with one
// line, `inject <boundary>`, inserted between its steps (B0 before step 2, B1 before step 3, B2 before
// step 4, B3 after). An injection stands for another process acting between two of deploy's commands:
// the running server rewriting a file (only while the stand-in service is running: deploy.sh stops and
// starts the service through `stop_service`/`start_service`, defined above its step 2 and replaced here by
// stubs), a git-backup cron holding .git/index.lock (only if it can take the writers' lock that
// git-backup.sh takes first, register §C254 D1; else it waits for the deploy, and the tick after the run
// stands for it), or a foreign git process holding .git/index.lock (one that takes no lock). Then one cron tick
// (the real scripts/git-backup.sh, run inside the clone), then a second,
// undisturbed run of the same steps (the next deploy). Each scenario's outcome is one row; the rows are
// pinned in expected.json, so any change in git behaviour or in deploy.sh shows up as a changed row.
//
// Never touches the repository it lives in: every git command runs in a temp clone whose toplevel and
// origin are asserted first, with GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE removed and global/system git
// config disabled.
//
// Usage: node scripts/verification/deploy-stash/check.mjs [--deploy <path to deploy.sh>] [--print]
//   --deploy  the script to extract steps 2-4 from (default: this repo's scripts/deploy.sh); mutate.mjs
//             passes temp copies here, so the real file is never edited
//   --print   print every row as JSON (for reviewing a deliberate re-pin) instead of comparing
//   --findings  also list the scenarios under each finding label (labels come from the measured outcome)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};
const DEPLOY = path.resolve(flag('--deploy') ?? path.join(repo, 'scripts/deploy.sh'));
const PRINT = argv.includes('--print');
const FINDINGS = argv.includes('--findings'); // also list the rows under each label
const LABEL_ORDER = [
  'failed, changes left in the stash (D1, D4)',
  'D2 pop refused',
  'D3 pop left conflict markers',
  'D5 rebase stopped half-way',
  'refused: a rebase was already in progress (nothing moved)',
  'failed, every change back in the tree',
  'restored',
  'UNCLASSIFIED (add a rule)',
];
process.exitCode = 1; // a verdict must be reached to clear this

// ── the code under test ──────────────────────────────────────────────────────────────────────
// Step headings by NUMBER, so rewording a heading does not break the extraction.
const START = '# 2. ';
const B1_AT = '# 3. ';
const B2_AT = '# 4. ';
const END = '# 5. ';
function extractSteps(text) {
  const lines = text.split('\n');
  const at = (m) => {
    const hits = lines.flatMap((l, i) => (l.startsWith(m) ? [i] : []));
    if (hits.length !== 1) throw new Error(`deploy.sh: marker "${m}" found ${hits.length} times`);
    return hits[0];
  };
  const [s, b1, b2, e] = [START, B1_AT, B2_AT, END].map(at);
  if (!(s < b1 && b1 < b2 && b2 < e)) throw new Error('deploy.sh: step markers out of order');
  const body = [
    'inject B0',
    ...lines.slice(s, b1),
    'inject B1',
    ...lines.slice(b1, b2),
    'inject B2',
    ...lines.slice(b2, e),
    'inject B3',
  ].join('\n');
  // A command named inside a message (`echo "… sudo systemctl start …"`) does not run; anything else does.
  const run = lines.slice(s, e).filter((l) => !/^\s*(#|echo\b)/.test(l));
  if (/\b(sudo|npm|systemctl)\b/.test(run.join('\n'))) {
    throw new Error(
      'deploy.sh: steps 2-4 now run sudo/npm/systemctl; review before running them here'
    );
  }
  return body;
}
const STEPS = extractSteps(fs.readFileSync(DEPLOY, 'utf8'));
const SET_LINE = 'set -euo pipefail';
if (!fs.readFileSync(DEPLOY, 'utf8').split('\n').includes(SET_LINE)) {
  throw new Error(`deploy.sh no longer has "${SET_LINE}"; the harness assumes it`);
}

// ── a clean git environment ─────────────────────────────────────────────────────────────────
const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)));
function envFor(home) {
  return {
    ...baseEnv,
    HOME: home,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 't',
    GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 't',
    GIT_COMMITTER_EMAIL: 't@example.invalid',
    GIT_TERMINAL_PROMPT: '0',
  };
}
function sh(cmd, args, cwd, env, allowFail = false) {
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8' });
  if (!allowFail && r.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} (in ${cwd}) failed: ${r.stderr || r.stdout}`);
  }
  return r;
}

// The writers' lock deploy.sh and git-backup.sh share (register §C254 D1), relative to the repo root.
const WRITERS_LOCK = 'pipeline-output/.deploy-backup.lock';

// ── fixture ─────────────────────────────────────────────────────────────────────────────────
const G = 'books/b/03-faithful-translation/ch01/m1-segments.is.md'; // an editor's applied text
const F = 'books/b/05-publication/faithful/chapters/01/1-1.html'; // a page the server renders
const T = 'books/b/translation-errors.json'; // a merge=ours manifest (.gitattributes)
const U = 'books/b/README.md'; // something only dev touches
const N = 'books/b/05-publication/faithful/chapters/01/1-2.html'; // a page new on prod (untracked)
const CONTENT = {
  G: { base: 'faithful v0\n', local: 'faithful EDITOR\n' },
  F: {
    base: 'page v0\n',
    local: 'page PROD-RENDER\n',
    server: 'page PROD-RENDER-2\n',
    dev: 'page DEV\n',
    prodCommit: 'page PROD-COMMIT\n',
    resolved: 'page RESOLVED-BY-HAND\n',
  },
  T: { base: '{"v":0}\n', local: '{"v":"prod"}\n', dev: '{"v":"dev"}\n' },
  N: { prod: 'new page PROD\n', dev: 'new page DEV\n' },
};

function write(dir, rel, text) {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
}

// ── scenarios ───────────────────────────────────────────────────────────────────────────────
// origin: what the dev side pushed (or why the pull cannot happen)
const ORIGINS = ['clean', 'same-file', 'manifest', 'adds-path', 'diverged', 'unreachable'];
const SCENARIOS = [];
for (const origin of ORIGINS) {
  for (const serverWrite of ['none', 'B1', 'B2']) {
    for (const untracked of [false, true])
      SCENARIOS.push({ origin, serverWrite, untracked, lock: 'none' });
  }
  for (const lock of ['B0', 'B1', 'B2'])
    SCENARIOS.push({ origin, serverWrite: 'none', untracked: false, lock });
}
// A foreign git process (an operator's `git status`, say: anything that takes no writers' lock) holding the
// index lock briefly at B1 or B2. Only the pop's retry can ride it out (register §C254 D2). Origin 'clean' only.
for (const lock of ['B1-foreign', 'B2-foreign'])
  SCENARIOS.push({ origin: 'clean', serverWrite: 'none', untracked: false, lock });
// 'mid-rebase': prod is ALREADY mid-rebase when the deploy starts (an operator resolving the old script's
// stopped rebase by hand: the clash resolved and staged, not continued), with an uncommitted edit beside it.
// One row, no injections: the question is only what the deploy does to that state.
SCENARIOS.push({ origin: 'mid-rebase', serverWrite: 'none', untracked: false, lock: 'none' });
const keyOf = (s) =>
  `${s.origin}|write:${s.serverWrite}|untracked:${s.untracked ? 'yes' : 'no'}|lock:${s.lock}`;

function runScenario(s) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-stash-'));
  const env = envFor(root);
  const origin = path.join(root, 'origin.git');
  const dev = path.join(root, 'dev');
  const prod = path.join(root, 'prod');
  try {
    sh('git', ['init', '-q', '--bare', '-b', 'main', origin], root, env);
    sh('git', ['clone', '-q', origin, dev], root, env);
    fs.copyFileSync(path.join(repo, '.gitattributes'), path.join(dev, '.gitattributes'));
    write(dev, '.gitignore', 'pipeline-output/\n');
    for (const rel of ['scripts/record-deployed-commit.sh', 'scripts/git-backup.sh']) {
      write(dev, rel, fs.readFileSync(path.join(repo, rel), 'utf8'));
    }
    write(dev, G, CONTENT.G.base);
    write(dev, F, CONTENT.F.base);
    write(dev, T, CONTENT.T.base);
    write(dev, U, 'readme v0\n');
    sh('git', ['add', '-A'], dev, env);
    sh('git', ['commit', '-qm', 'seed'], dev, env);
    sh('git', ['push', '-q', 'origin', 'main'], dev, env);
    sh('git', ['clone', '-q', origin, prod], root, env);
    fs.mkdirSync(path.join(prod, 'pipeline-output'));

    // prod's own unpushed commit (a cron commit whose push failed), only for 'diverged'
    if (s.origin === 'diverged' || s.origin === 'mid-rebase') {
      write(prod, F, CONTENT.F.prodCommit);
      sh('git', ['commit', '-qam', 'auto-backup: unpushed'], prod, env);
    }
    // the dev side's push
    if (s.origin === 'same-file' || s.origin === 'diverged' || s.origin === 'mid-rebase')
      write(dev, F, CONTENT.F.dev);
    else if (s.origin === 'manifest') write(dev, T, CONTENT.T.dev);
    else if (s.origin === 'adds-path') write(dev, N, CONTENT.N.dev);
    else write(dev, U, 'readme v1\n');
    sh('git', ['add', '-A'], dev, env);
    sh('git', ['commit', '-qm', 'dev change'], dev, env);
    sh('git', ['push', '-q', 'origin', 'main'], dev, env);

    // mid-rebase: prod rebases onto dev's push by hand, stops on the clash, resolves it and stages it
    if (s.origin === 'mid-rebase') {
      sh('git', ['fetch', '-q', 'origin'], prod, env);
      if (sh('git', ['rebase', 'origin/main'], prod, env, true).status === 0) {
        throw new Error('mid-rebase fixture: the rebase was expected to stop on a conflict');
      }
      write(prod, F, CONTENT.F.resolved);
      sh('git', ['add', F], prod, env);
    }

    // prod's uncommitted changes (the page too, except mid-rebase, where it holds the staged resolution)
    write(prod, G, CONTENT.G.local);
    if (s.origin !== 'mid-rebase') write(prod, F, CONTENT.F.local);
    write(prod, T, CONTENT.T.local);
    if (s.untracked) write(prod, N, CONTENT.N.prod);

    if (s.origin === 'unreachable')
      sh('git', ['remote', 'set-url', 'origin', path.join(root, 'gone.git')], prod, env);

    // safety: we are in the temp clone, and its origin is inside the temp root
    const top = sh('git', ['rev-parse', '--show-toplevel'], prod, env).stdout.trim();
    const url = sh('git', ['remote', 'get-url', 'origin'], prod, env).stdout.trim();
    if (fs.realpathSync(top) !== fs.realpathSync(prod) || !url.startsWith(root)) {
      throw new Error(`safety: refusing to run outside the temp clone (${top}, ${url})`);
    }

    const injLog = path.join(root, 'injected.log');
    const service = path.join(root, 'service.state');
    const holder = path.join(root, 'holder'); // .ready / .release / .done, for the one lock holder
    fs.writeFileSync(service, 'running\n');
    const [lockAt, lockKind] = s.lock.split('-'); // 'B1' + undefined (a cron) or 'B1' + 'foreign'
    // the service, as deploy.sh drives it (its real stop_service/start_service run sudo systemctl)
    const serviceStubs = [
      `stop_service() { echo stopped > '${service}'; }`,
      `start_service() { echo running > '${service}'; }`,
    ].join('\n');
    const preamble = [
      SET_LINE,
      serviceStubs,
      // Another process holds .git/index.lock from this boundary until the next one (or about a second, if no
      // boundary comes: a deploy waiting for the writers' lock reaches none). A cron takes the writers' lock
      // first, as git-backup.sh does, and when the deploy holds it the cron waits: nothing happens here.
      `hold_index_lock() {`,
      `  ( if [ "$2" = cron ]; then exec 8>'${WRITERS_LOCK}'`,
      `      if ! flock -n 8; then echo "lock@$1:waits-for-deploy" >> '${injLog}'; touch '${holder}.ready' '${holder}.done'; exit 0; fi`,
      `    fi`,
      `    : > .git/index.lock; echo "lock@$1" >> '${injLog}'; touch '${holder}.ready'`,
      `    for _ in $(seq 1 100); do [ -e '${holder}.release' ] && break; sleep 0.01; done`,
      `    rm -f .git/index.lock; touch '${holder}.done' ) 9>&- &`,
      `  while [ ! -e '${holder}.ready' ]; do sleep 0.01; done`,
      `}`,
      `release_index_lock() {`,
      `  [ -e '${holder}.ready' ] || return 0`,
      `  touch '${holder}.release'; while [ ! -e '${holder}.done' ]; do sleep 0.01; done`,
      `}`,
      `inject() {`,
      `  release_index_lock`,
      `  if [ "$1" = "${s.serverWrite}" ]; then`,
      `    if [ "$(cat '${service}')" = running ]; then printf '%s\\n' '${CONTENT.F.server.trimEnd()}' > '${F}'; echo "write@$1" >> '${injLog}'`,
      `    else echo "write@$1:service-stopped" >> '${injLog}'; fi`,
      `  fi`,
      `  if [ "$1" = "${lockAt}" ]; then hold_index_lock "$1" ${lockKind === 'foreign' ? 'foreign' : 'cron'}; fi`,
      `  return 0`,
      `}`,
    ].join('\n');
    const script = path.join(root, 'steps.sh');
    fs.writeFileSync(script, `${preamble}\n${STEPS}\n`);
    const first = sh('bash', [script], prod, env, true);
    // the lock holder lets go if the run ended before the next boundary
    if (fs.existsSync(`${holder}.ready`)) {
      fs.writeFileSync(`${holder}.release`, '');
      const until = Date.now() + 10000;
      while (!fs.existsSync(`${holder}.done`)) {
        if (Date.now() > until) throw new Error('the index-lock holder never finished');
        spawnSync('sleep', ['0.02']);
      }
    }
    fs.rmSync(path.join(prod, '.git/index.lock'), { force: true });

    const injected = fs.existsSync(injLog)
      ? fs.readFileSync(injLog, 'utf8').trim().split('\n')
      : [];
    cronTick(prod, env);
    const after = observe(s, prod, origin, env, first, injected, service);

    // the next deploy, undisturbed (origin reachable again). A first run that got through steps 2-4 went on to
    // steps 5-7, which restart the service; otherwise the service is as that run left it.
    if (s.origin === 'unreachable') sh('git', ['remote', 'set-url', 'origin', origin], prod, env);
    if (first.status === 0) fs.writeFileSync(service, 'running\n');
    fs.writeFileSync(script, `${SET_LINE}\n${serviceStubs}\ninject() { return 0; }\n${STEPS}\n`);
    const second = sh('bash', [script], prod, env, true);
    // Same expected content as the first observation: the page prod should hold is what the server last
    // wrote, whichever run is being judged. (`injected` decides that; it is not re-injected.)
    const next = observe(s, prod, origin, env, second, injected, service, false);
    return { after, next };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

// One cron tick: the REAL scripts/git-backup.sh, committed into the clone with the seed, run from the
// clone (it finds its project root from its own location). Its glossary-export step finds no
// exporter here, logs a warning and carries on, as the git-backup tests rely on too. It refuses to
// commit a conflicted tree (register §C254 D3).
function cronTick(prod, env) {
  sh('bash', [path.join(prod, 'scripts/git-backup.sh')], prod, env, true);
}

const MARKER_LINE = '^(<<<<<<<|>>>>>>>)( |$)';

function observe(s, prod, origin, env, run, injected, service, reportInjected = true) {
  const git = (...a) => sh('git', a, prod, env, true);
  const tree = (rel) => {
    try {
      return fs.readFileSync(path.join(prod, rel), 'utf8');
    } catch {
      return null;
    }
  };
  const stashes = git('stash', 'list').stdout.split('\n').filter(Boolean).length;
  // Where the wanted bytes survive outside the working tree, or 'gone'.
  const elsewhere = (rel, want) => {
    if (git('show', `HEAD:${rel}`).stdout === want) return 'head';
    // A stopped rebase detaches HEAD and leaves the branch at its pre-rebase tip: a change the cron
    // committed there is on `main` but not in HEAD or the tree.
    if (git('show', `refs/heads/main:${rel}`).stdout === want) return 'branch';
    for (let i = 0; i < stashes; i++) {
      if (git('show', `stash@{${i}}:${rel}`).stdout === want) return 'stash';
      if (git('show', `stash@{${i}}^3:${rel}`).stdout === want) return 'stash';
    }
    return 'gone';
  };
  const where = (rel, want) => {
    const t = tree(rel);
    if (t === want) return 'tree';
    // Markers in the tree say nothing about whether the change survives: keep looking, and record
    // both facts (`conflict+stash`, `conflict+branch`, … or `conflict+gone`).
    if (t !== null && t.includes('<<<<<<<')) return `conflict+${elsewhere(rel, want)}`;
    return elsewhere(rel, want);
  };
  const wantF =
    s.origin === 'mid-rebase'
      ? CONTENT.F.resolved
      : s.serverWrite !== 'none' && injected.includes(`write@${s.serverWrite}`)
        ? CONTENT.F.server
        : CONTENT.F.local;
  const out = {
    G: where(G, CONTENT.G.local),
    F: where(F, wantF),
    T: where(T, CONTENT.T.local),
  };
  if (s.untracked) out.N = where(N, CONTENT.N.prod);
  const markers = (gitArgs) => sh('git', gitArgs, prod, env, true).stdout.trim() !== '';
  const gitDir = path.join(prod, '.git');
  return {
    ...out,
    exit: run.status,
    // step 4's pop failed and said so (before §C254 D2 a warning, after it an error that stops the deploy)
    warned: /WARNING: Merge conflict|re-applying the local changes failed \(step 4\)/.test(
      run.stdout
    ),
    stashes,
    // A real marker LINE, in content only: the committed scripts (git-backup.sh) mention the marker
    // text in their own code, which a bare '<<<<<<<' search would count.
    markersInHead: markers(['grep', '-l', '-E', MARKER_LINE, 'HEAD', '--', 'books/']),
    markersOnOrigin:
      sh(
        'git',
        ['--git-dir', origin, 'grep', '-l', '-E', MARKER_LINE, 'main', '--', 'books/'],
        prod,
        env,
        true
      ).stdout.trim() !== '',
    midOperation: ['rebase-merge', 'rebase-apply', 'MERGE_HEAD'].some((p) =>
      fs.existsSync(path.join(gitDir, p))
    ),
    injected: reportInjected ? injected.join(',') : '',
    // the stand-in service after the steps: a run that got through steps 2-4 leaves it to step 6's restart
    service: fs.readFileSync(service, 'utf8').trim(),
    // §C254 D2: the command the run printed to put its stash back ('pop', or 'drop' after resolving a conflicted
    // pop), with a stash ref that exists; 'bad-ref' if the named ref does not; 'none' if it printed none
    restoreHint: restoreHint(run.stdout, git),
  };
}

function restoreHint(stdout, git) {
  const m = stdout.match(/git stash (pop|drop) (stash@\{\d+\})/);
  if (!m) return 'none';
  return git('rev-parse', '--verify', '-q', m[2]).status === 0 ? m[1] : 'bad-ref';
}

// ── run ─────────────────────────────────────────────────────────────────────────────────────
const gitVersion = sh('git', ['--version'], repo, baseEnv).stdout.trim();
const rows = {};
for (const s of SCENARIOS) rows[keyOf(s)] = runScenario(s);

if (PRINT) {
  console.log(JSON.stringify({ gitVersion, rows }, null, 2));
  process.exitCode = 0;
} else {
  const expectedPath = path.join(here, 'expected.json');
  const expected = JSON.parse(fs.readFileSync(expectedPath, 'utf8'));
  let changed = 0;
  for (const [k, got] of Object.entries(rows)) {
    const want = expected.rows[k];
    if (JSON.stringify(want) !== JSON.stringify(got)) {
      changed++;
      console.log(
        `CHANGED ${k}\n  expected ${JSON.stringify(want)}\n  got      ${JSON.stringify(got)}`
      );
    }
  }
  for (const k of Object.keys(expected.rows))
    if (!(k in rows)) {
      changed++;
      console.log(`MISSING ${k}`);
    }
  console.log(
    `${gitVersion} (pinned with ${expected.gitVersion}); ${Object.keys(rows).length} scenarios`
  );
  // Each row's finding, derived from its measured first-run outcome (never from its scenario name):
  // the skill's row lists come from this output.
  const byLabel = {};
  for (const [k, r] of Object.entries(rows)) (byLabel[label(r.after)] ??= []).push(k);
  for (const l of LABEL_ORDER.filter((x) => byLabel[x])) {
    console.log(`  ${l}: ${byLabel[l].length}`);
    if (FINDINGS) for (const k of byLabel[l]) console.log(`      ${k}`);
  }
  const lost = Object.entries(rows).filter(([, r]) =>
    [r.after, r.next].some((o) =>
      ['G', 'F', 'N'].some((f) => typeof o[f] === 'string' && o[f].endsWith('gone'))
    )
  );
  console.log(
    `rows where an applied text or a page is gone from every place looked at: ${lost.length}`
  );
  for (const [k] of lost) console.log(`      ${k}`);
  if (changed) console.log(`\nFAIL: ${changed} row(s) differ from expected.json`);
  else console.log('\nOK: every scenario matches its pinned outcome');
  process.exitCode = changed ? 1 : 0;
}

// The label of a first-run outcome. Order matters: the first rule that holds names the row.
function label(a) {
  const locs = ['G', 'F', 'T', 'N'].filter((k) => k in a).map((k) => a[k]);
  // deploy.sh refuses a checkout that is already mid-rebase, before it stashes or fetches anything
  if (
    a.midOperation &&
    a.exit !== 0 &&
    a.stashes === 0 &&
    locs.every((l) => l === 'tree' || l === 'head')
  )
    return 'refused: a rebase was already in progress (nothing moved)';
  if (a.midOperation) return 'D5 rebase stopped half-way';
  if (a.warned && locs.some((l) => l.startsWith('conflict'))) return 'D3 pop left conflict markers';
  if (a.warned) return 'D2 pop refused';
  // Since the §C254 D4/D5 fix (fetch first, an EXIT trap that aborts a rebase and pops the stash) a
  // failed run either puts everything back or, when the trap's pop cannot apply (a server write or a
  // held lock on a stashed file), leaves the stash: the outcome, not the exit code, tells them apart.
  if (a.exit !== 0 && a.stashes > 0) return 'failed, changes left in the stash (D1, D4)';
  if (a.exit !== 0) return 'failed, every change back in the tree';
  // exit 0, no warning: everything back, except a merge=ours manifest the driver dropped by design
  if (['G', 'F', 'N'].filter((k) => k in a).every((k) => a[k] === 'tree' || a[k] === 'head')) {
    return 'restored';
  }
  return 'UNCLASSIFIED (add a rule)';
}

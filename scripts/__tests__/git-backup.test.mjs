import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  copyFileSync,
  rmSync,
  existsSync,
  statSync,
  utimesSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const REAL_SCRIPT = path.join(REPO, 'scripts', 'git-backup.sh');

// git-backup.sh derives PROJECT_ROOT from its own location and cd's there,
// so each test copies the REAL script into <fixture>/scripts/ and runs the
// copy — the fixture IS the project root. (backup-db.test.mjs precedent for
// spawning repo bash scripts; this variant adds the copy step.)

let work; // fixture project root
let bare; // bare origin

function git(args, cwd = work) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

function runBackup(expectFailure = false, extraEnv = {}) {
  const script = path.join(work, 'scripts', 'git-backup.sh');
  try {
    const stdout = execFileSync('bash', [script], {
      cwd: work,
      encoding: 'utf8',
      env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', ...extraEnv },
    });
    return { status: 0, stdout };
  } catch (err) {
    if (!expectFailure) throw err;
    return { status: err.status, stdout: String(err.stdout || '') };
  }
}

function readLog() {
  const p = path.join(work, 'pipeline-output', 'backup.log');
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

function readStatus() {
  return JSON.parse(readFileSync(path.join(work, 'pipeline-output', 'backup-status.json'), 'utf8'));
}

function heartbeatPath() {
  return path.join(work, 'pipeline-output', '.last-content-backup');
}

// One committed file per pathspec family (matching the production shape) so
// every glob in the script matches. Individual tests then dirty/remove
// families to build their scenario.
const FIXTURE_FILES = {
  'books/prufubok/03-faithful-translation/ch01/m00001-segments.is.md': 'faithful\n',
  'books/prufubok/03-translated/faithful/ch01/m00001.cnxml': '<doc/>\n',
  'books/prufubok/04-localized-content/ch01/m00001-segments.is.md': 'localized\n',
  'books/prufubok/04-localization/notes.md': 'wip\n',
  'books/prufubok/05-publication/faithful/ch01/m00001.html': '<p>html</p>\n',
  'books/prufubok/chapters/ch01/status.json': '{"chapter":1}\n',
  'books/prufubok/translation-errors.json': '[]\n',
  'books/prufubok/residue-report.faithful.json': '[]\n',
  'books/prufubok/02-mt-output/ch01/m00001-segments.locked': 'locked\n',
  'books/prufubok/glossary/glossary-unified.json': '{"terms":[]}\n',
  'books/prufubok/tm/prufubok-2026-01-01.tmx': '<tmx version="1.4"/>\n',
  'books/prufubok/figure-text/CNX_Prufa_01.is.json': '{"version":1,"blocks":{}}\n',
};

beforeEach(() => {
  work = mkdtempSync(path.join(tmpdir(), 'gitbackup-'));
  bare = mkdtempSync(path.join(tmpdir(), 'gitbackup-origin-'));

  execFileSync('git', ['init', '--bare', '--initial-branch=main'], { cwd: bare });
  execFileSync('git', ['init', '--initial-branch=main'], { cwd: work });
  git(['config', 'user.email', 'prufa@example.is']);
  git(['config', 'user.name', 'Prufa']);
  git(['remote', 'add', 'origin', bare]);

  for (const [rel, content] of Object.entries(FIXTURE_FILES)) {
    const abs = path.join(work, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  mkdirSync(path.join(work, 'scripts'), { recursive: true });
  copyFileSync(REAL_SCRIPT, path.join(work, 'scripts', 'git-backup.sh'));
  // Create .gitignore to exclude pipeline-output/
  writeFileSync(path.join(work, '.gitignore'), 'pipeline-output/\n');
  git(['add', '-A']);
  git(['commit', '-m', 'fixture']);
  git(['push', '-u', 'origin', 'main']);
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
  rmSync(bare, { recursive: true, force: true });
});

describe('git-backup.sh per-pattern staging (campaign item 4b)', () => {
  it('happy path: dirty files across pathspecs are committed and pushed, status success', () => {
    writeFileSync(
      path.join(work, 'books/prufubok/03-faithful-translation/ch01/m00001-segments.is.md'),
      'faithful v2\n'
    );
    writeFileSync(
      path.join(work, 'books/prufubok/chapters/ch01/status.json'),
      '{"chapter":1,"x":2}\n'
    );

    runBackup();

    expect(readStatus().status).toBe('success');
    expect(git(['log', '-1', '--format=%s'])).toMatch(/^auto-backup: /);
    // pushed: bare origin's main equals local main
    const localHead = git(['rev-parse', 'main']).trim();
    const remoteHead = execFileSync('git', ['rev-parse', 'main'], {
      cwd: bare,
      encoding: 'utf8',
    }).trim();
    expect(remoteHead).toBe(localHead);
  });

  it('THE REGRESSION PIN: one empty glob no longer blocks the other eight', () => {
    // Remove every .locked marker (committed state: the glob now matches nothing)
    git(['rm', '-q', 'books/prufubok/02-mt-output/ch01/m00001-segments.locked']);
    git(['commit', '-q', '-m', 'remove locked markers']);
    git(['push', '-q', 'origin', 'main']);

    // Dirty a DIFFERENT family
    writeFileSync(
      path.join(work, 'books/prufubok/05-publication/faithful/ch01/m00001.html'),
      '<p>html v2</p>\n'
    );

    runBackup();

    // Pre-fix: the unmatched .locked glob 128'd the whole git add → status
    // no_changes and the html edit never left the working tree. Post-fix:
    expect(readStatus().status).toBe('success');
    expect(git(['log', '-1', '--format=%s'])).toMatch(/^auto-backup: /);
    expect(git(['status', '--porcelain'])).toBe('');
    expect(readLog()).toMatch(
      /WARN: pathspec matched nothing \(skipped\): books\/\*\/02-mt-output\/\*\/\*-segments\.locked/
    );
  });

  it('C3: a newly generated TMX reaches the REMOTE, not just the local commit', () => {
    // The TM is the last human-verified asset with no off-box copy: two real
    // TMX files sat untracked on production from June 2026 because no pathspec
    // staged books/*/tm/. Assert against the bare origin — a local commit that
    // never pushes is exactly the failure this is about.
    writeFileSync(path.join(work, 'books/prufubok/tm/prufubok-2026-06-16.tmx'), '<tmx>new</tmx>\n');

    runBackup();

    expect(readStatus().status).toBe('success');
    expect(
      execFileSync('git', ['show', 'main:books/prufubok/tm/prufubok-2026-06-16.tmx'], {
        cwd: bare,
        encoding: 'utf8',
      })
    ).toBe('<tmx>new</tmx>\n');
  });

  it('§C140 ㊲: a figure-text sidecar rewritten on prod reaches the REMOTE', () => {
    // Every figure-review transition on prod (approve, flag, explicit
    // mt-preview) rewrites the figure's sidecar via applyApprovedFigureEdits,
    // and the design makes that sidecar COMMITTED content. Without this
    // pathspec the rewrite stays on prod's disk, and the next committed change
    // to the same sidecar wedges deploy.sh's stash-pop.
    // ⚠️ `success` is the load-bearing assertion, not exit 0: without the
    // pathspec nothing is staged, the run takes the `no_changes` branch and
    // still exits 0.
    const rel = 'books/prufubok/figure-text/CNX_Prufa_01.is.json';
    const approved = '{"version":1,"state":"approved","blocks":{"k":"vatn"}}\n';
    writeFileSync(path.join(work, rel), approved);

    runBackup();

    expect(readStatus().status).toBe('success');
    expect(execFileSync('git', ['show', `main:${rel}`], { cwd: bare, encoding: 'utf8' })).toBe(
      approved
    );
  });

  it('C3 guard: a gitignored dir matching a pathspec does not fail the whole run', () => {
    // The E2E fixture book is COMMITTED while its test-written output dirs are
    // gitignored (.gitignore "E2E fixture book" block), so those dirs match
    // these globs on any box that has run E2E. Naming an ignored path
    // explicitly makes `git add` exit 1 even though it stages everything else —
    // which would log ERROR, abort the run and skip the C11(b) heartbeat.
    // Deliberately ignore a dir matching a PRE-EXISTING pathspec, not the tm one
    // this commit adds — otherwise the test passes vacuously whenever the tm
    // pathspec is absent, and pins nothing. 05-publication is the real shape:
    // it is one of the four fixture output dirs already in that ignore block.
    writeFileSync(
      path.join(work, '.gitignore'),
      'pipeline-output/\nbooks/__e2e-fixture__/05-publication/\n'
    );
    mkdirSync(path.join(work, 'books/__e2e-fixture__/05-publication/faithful/ch01'), {
      recursive: true,
    });
    writeFileSync(
      path.join(work, 'books/__e2e-fixture__/05-publication/faithful/ch01/m00001.html'),
      '<p>test output</p>\n'
    );
    git(['add', '.gitignore']);
    git(['commit', '-q', '-m', 'ignore fixture outputs']);

    // Dirty a real, non-ignored path so the run has something to commit.
    writeFileSync(
      path.join(work, 'books/prufubok/chapters/ch01/status.json'),
      '{"chapter":1,"x":9}\n'
    );

    runBackup();

    expect(readStatus().status).toBe('success');
    expect(readLog()).not.toMatch(/ERROR: git add failed/);
    expect(readLog()).toMatch(
      /INFO: skipped gitignored path: books\/__e2e-fixture__\/05-publication\//
    );
    expect(existsSync(heartbeatPath())).toBe(true);
  });

  it('nothing dirty: status no_changes, exit 0', () => {
    runBackup();
    expect(readStatus().status).toBe('no_changes');
  });

  it('real git add failure (index.lock): ERROR logged, status error, exit 1, nothing committed', () => {
    writeFileSync(path.join(work, 'books/prufubok/translation-errors.json'), '["dirty"]\n');
    writeFileSync(path.join(work, '.git', 'index.lock'), '');

    const headBefore = git(['rev-parse', 'HEAD']).trim();
    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(readStatus().status).toBe('error');
    expect(readLog()).toMatch(/ERROR: git add failed for pathspec: /);
    expect(git(['rev-parse', 'HEAD']).trim()).toBe(headBefore);
    expect(existsSync(heartbeatPath())).toBe(false);
  });
});

describe('git-backup.sh content-backup heartbeat (register C11(b))', () => {
  it('writes the heartbeat after a successful push', () => {
    writeFileSync(
      path.join(work, 'books/prufubok/chapters/ch01/status.json'),
      '{"chapter":1,"x":3}\n'
    );

    runBackup();

    expect(readStatus().status).toBe('success');
    expect(existsSync(heartbeatPath())).toBe(true);
    expect(readFileSync(heartbeatPath(), 'utf8')).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/m
    );
  });

  it('writes the heartbeat when there was nothing to commit', () => {
    // THE FALSE-ALARM GUARD. A quiet weekend is a HEALTHY cron, not a dead
    // one. If the heartbeat tracked commits rather than healthy runs,
    // /api/health would declare the content backup broken every time the
    // editors took two days off — and the alarm would be ignored thereafter.
    runBackup();

    expect(readStatus().status).toBe('no_changes');
    expect(existsSync(heartbeatPath())).toBe(true);
  });

  it('leaves an existing heartbeat UNTOUCHED when the push fails', () => {
    // Pre-create with an old mtime. Without this the assertion would pass
    // trivially, because on a failing run the file never existed at all.
    mkdirSync(path.join(work, 'pipeline-output'), { recursive: true });
    writeFileSync(heartbeatPath(), '2020-01-01T00:00:00Z\n');
    const old = new Date('2020-01-01T00:00:00Z');
    utimesSync(heartbeatPath(), old, old);
    const beforeMs = statSync(heartbeatPath()).mtimeMs;

    // Unreachable remote: the push fails, and so does the diagnostic fetch,
    // which also exercises the "counts omitted" fallback.
    git(['remote', 'set-url', 'origin', path.join(work, 'no-such-remote')]);
    writeFileSync(
      path.join(work, 'books/prufubok/chapters/ch01/status.json'),
      '{"chapter":1,"x":4}\n'
    );

    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(readStatus().status).toBe('error');
    expect(readStatus().message).toBe('git push failed');
    expect(statSync(heartbeatPath()).mtimeMs).toBe(beforeMs);
  });

  it('reports ahead/behind when the push is rejected as non-fast-forward', () => {
    // Diverge the remote behind this checkout's back, exactly as a dev
    // pushing to main would. The cron never fetches before pushing (see the
    // script's comment for why a rebase there would be worse), so this is a
    // live failure mode, not a hypothetical one.
    const other = mkdtempSync(path.join(tmpdir(), 'gitbackup-other-'));
    execFileSync('git', ['clone', '--quiet', bare, other]);
    execFileSync('git', ['config', 'user.email', 'annar@example.is'], { cwd: other });
    execFileSync('git', ['config', 'user.name', 'Annar'], { cwd: other });
    writeFileSync(path.join(other, 'other.txt'), 'from elsewhere\n');
    execFileSync('git', ['add', '-A'], { cwd: other });
    execFileSync('git', ['commit', '--quiet', '-m', 'other side'], { cwd: other });
    execFileSync('git', ['push', '--quiet', 'origin', 'main'], { cwd: other });
    rmSync(other, { recursive: true, force: true });

    writeFileSync(
      path.join(work, 'books/prufubok/chapters/ch01/status.json'),
      '{"chapter":1,"x":5}\n'
    );

    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(readStatus().message).toMatch(/local ahead 1, behind 1/);
    expect(readLog()).toMatch(/ERROR: git push failed \(local ahead 1, behind 1\)/);
  });

  it('does NOT clear the alarm on a quiet run while a prior push is still unpushed', () => {
    // THE FALSE-CLEAR PIN. Content changes are far sparser than the 2-hourly
    // cron, so most runs take the nothing-to-commit path. Without the
    // unpushed-backlog check, the sequence below refreshes the heartbeat two
    // hours after a rejected push — before the 6 h threshold can ever fire —
    // and /api/health reports the content backup healthy while reviewed
    // translations sit only on production's disk. That non-fast-forward case
    // is the register's primary detection target, not a corner case.

    // 1. Diverge the remote, so this run's push is rejected and a local
    //    auto-backup commit is left stranded.
    const other = mkdtempSync(path.join(tmpdir(), 'gitbackup-other-'));
    execFileSync('git', ['clone', '--quiet', bare, other]);
    execFileSync('git', ['config', 'user.email', 'annar@example.is'], { cwd: other });
    execFileSync('git', ['config', 'user.name', 'Annar'], { cwd: other });
    writeFileSync(path.join(other, 'other.txt'), 'from elsewhere\n');
    execFileSync('git', ['add', '-A'], { cwd: other });
    execFileSync('git', ['commit', '--quiet', '-m', 'other side'], { cwd: other });
    execFileSync('git', ['push', '--quiet', 'origin', 'main'], { cwd: other });
    rmSync(other, { recursive: true, force: true });

    writeFileSync(
      path.join(work, 'books/prufubok/chapters/ch01/status.json'),
      '{"chapter":1,"x":6}\n'
    );
    expect(runBackup(true).status).toBe(1);
    expect(existsSync(heartbeatPath())).toBe(false);

    // 2. The next cycle: nothing new to commit, but the stranded commit is
    //    still unpushed. Since §C283 the quiet run pushes its backlog, and git
    //    refuses it here because the remote has diverged (not a fast-forward).
    //    This must NOT read as healthy, and the message must show that the
    //    push was TRIED and refused, not that the script declined to try.
    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(existsSync(heartbeatPath())).toBe(false);
    expect(readStatus().status).toBe('error');
    expect(readStatus().message).toMatch(
      /^unpushed backlog: 1 commit\(s\); git push failed \(local ahead 1, behind 1\)$/
    );
    expect(readLog()).toMatch(/ERROR: unpushed backlog: 1 commit/);
  });

  it('treats an undeterminable backlog as unhealthy, not as healthy', () => {
    // If refs/remotes/origin/main is missing, the backlog count cannot be
    // computed. The design's thesis is that absence is the alarm, so an
    // indeterminate signal must fail loud rather than silently pass — the
    // opposite choice would reintroduce the false-clear through the one path
    // where the script cannot see what it is asserting.
    git(['update-ref', '-d', 'refs/remotes/origin/main']);

    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(existsSync(heartbeatPath())).toBe(false);
    expect(readStatus().status).toBe('error');
    expect(readStatus().message).toMatch(/could not determine/i);
  });

  it('does NOT write the heartbeat when the commit itself fails', () => {
    // A failing pre-commit hook is a deterministic way to make `git commit`
    // fail *after* staging succeeds — isolates the commit-failure branch
    // from the add-failure branch above (which never reaches `git commit`
    // at all).
    writeFileSync(path.join(work, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\nexit 1\n', {
      mode: 0o755,
    });
    writeFileSync(path.join(work, 'books/prufubok/translation-errors.json'), '["dirty"]\n');

    const headBefore = git(['rev-parse', 'HEAD']).trim();
    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(readStatus().status).toBe('error');
    expect(readLog()).toMatch(/ERROR: git commit failed/);
    expect(git(['rev-parse', 'HEAD']).trim()).toBe(headBefore);
    expect(existsSync(heartbeatPath())).toBe(false);
  });

  it('does NOT write the heartbeat when PROJECT_ROOT is not a git repository', () => {
    rmSync(path.join(work, '.git'), { recursive: true, force: true });

    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(readStatus().status).toBe('error');
    expect(readLog()).toMatch(/ERROR: Not a git repository/);
    expect(existsSync(heartbeatPath())).toBe(false);
  });
});

describe('git-backup.sh pushes a stranded backlog on a quiet run, fast-forward only (register §C283)', () => {
  // [USER] ruled 2026-12-04: "yes, the quiet run should push its backlog when
  // it's a fast-forward." The case it is for: a dev push to main rejects a
  // content tick's push; a deploy's `git pull --rebase` then puts the stranded
  // commit back on top of origin/main; the next tick has nothing new to commit.

  // A second clone pushes to main, as a dev push would. The cron never fetches
  // before pushing, so this checkout does not see it until a push is refused.
  function pushFromElsewhere() {
    const other = mkdtempSync(path.join(tmpdir(), 'gitbackup-other-'));
    execFileSync('git', ['clone', '--quiet', bare, other]);
    execFileSync('git', ['config', 'user.email', 'annar@example.is'], { cwd: other });
    execFileSync('git', ['config', 'user.name', 'Annar'], { cwd: other });
    writeFileSync(path.join(other, 'other.txt'), 'from elsewhere\n');
    execFileSync('git', ['add', '-A'], { cwd: other });
    execFileSync('git', ['commit', '--quiet', '-m', 'other side'], { cwd: other });
    execFileSync('git', ['push', '--quiet', 'origin', 'main'], { cwd: other });
    rmSync(other, { recursive: true, force: true });
  }

  function dirtyContent(x) {
    writeFileSync(
      path.join(work, 'books/prufubok/chapters/ch01/status.json'),
      `{"chapter":1,"x":${x}}\n`
    );
  }

  function remoteMainSubject() {
    return execFileSync('git', ['log', '-1', '--format=%s', 'main'], {
      cwd: bare,
      encoding: 'utf8',
    }).trim();
  }

  function remoteMain() {
    return execFileSync('git', ['rev-parse', 'main'], { cwd: bare, encoding: 'utf8' }).trim();
  }

  // A content tick whose push is refused, then a deploy's rebase. Leaves one
  // stranded commit that is now a fast-forward of origin/main.
  function strandThenRebase() {
    pushFromElsewhere();
    dirtyContent(7);
    expect(runBackup(true).status).toBe(1);
    git(['pull', '--rebase', '--quiet', 'origin', 'main']);
    expect(git(['rev-list', '--count', 'origin/main..HEAD']).trim()).toBe('1');
  }

  it('after a deploy rebase, a quiet run pushes the stranded commit and reports success', () => {
    strandThenRebase();
    const headBefore = git(['rev-parse', 'HEAD']).trim();

    const result = runBackup();

    expect(result.status).toBe(0);
    expect(readStatus().status).toBe('success');
    expect(readStatus().message).toMatch(/^Pushed backlog of 1 commit\(s\): [0-9a-f]+$/);
    expect(existsSync(heartbeatPath())).toBe(true);
    // The push came from the quiet path: no new commit was made.
    expect(git(['rev-parse', 'HEAD']).trim()).toBe(headBefore);
    expect(remoteMain()).toBe(headBefore);
  });

  it('after the backlog push, the next quiet run reads no_changes (origin/main moved with the push)', () => {
    strandThenRebase();
    runBackup();

    const result = runBackup();

    expect(result.status).toBe(0);
    expect(readStatus().status).toBe('no_changes');
  });

  it('a backlog left by an unreachable remote stays an error while it is down, then is pushed once it is back', () => {
    const url = git(['remote', 'get-url', 'origin']).trim();
    git(['remote', 'set-url', 'origin', path.join(work, 'no-such-remote')]);
    dirtyContent(8);
    expect(runBackup(true).status).toBe(1);

    // Still down: the quiet run's push fails, and an old heartbeat stays as it was.
    writeFileSync(heartbeatPath(), '2020-01-01T00:00:00Z\n');
    const old = new Date('2020-01-01T00:00:00Z');
    utimesSync(heartbeatPath(), old, old);
    const beforeMs = statSync(heartbeatPath()).mtimeMs;

    const down = runBackup(true);

    expect(down.status).toBe(1);
    expect(readStatus().message).toBe('unpushed backlog: 1 commit(s); git push failed');
    expect(statSync(heartbeatPath()).mtimeMs).toBe(beforeMs);

    // Back: the same quiet run now pushes it.
    git(['remote', 'set-url', 'origin', url]);
    const head = git(['rev-parse', 'HEAD']).trim();

    const up = runBackup();

    expect(up.status).toBe(0);
    expect(readStatus().status).toBe('success');
    expect(remoteMain()).toBe(head);
  });

  it('a quiet run never FORCES its push, even where git config would (a + push refspec)', () => {
    // Measured 2026-12-04: with this config a bare `git push origin main`
    // overwrites a diverged remote. The script must not rely on GitHub's settings.
    pushFromElsewhere();
    dirtyContent(9);
    expect(runBackup(true).status).toBe(1);
    git(['config', 'remote.origin.push', '+refs/heads/main:refs/heads/main']);

    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(remoteMainSubject()).toBe('other side');
  });

  it('a content push never FORCES either, even where git config would (a + push refspec)', () => {
    git(['config', 'remote.origin.push', '+refs/heads/main:refs/heads/main']);
    pushFromElsewhere();
    dirtyContent(10);

    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(remoteMainSubject()).toBe('other side');
  });

  // The push names refs/heads/main, not HEAD. With HEAD on another branch,
  // git answers "Everything up-to-date" and exits 0 having pushed nothing
  // (measured 2026-12-04), so a push's exit code alone cannot clear the alarm:
  // success requires that the backlog is actually gone.
  it('a quiet run on a checkout that is not on main does not report a push it did not make', () => {
    git(['checkout', '--quiet', '-b', 'side']);
    git(['commit', '--quiet', '--allow-empty', '-m', 'side work']);
    const remoteBefore = remoteMain();

    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(readStatus().status).toBe('error');
    expect(readStatus().message).toMatch(
      /^unpushed backlog: 1 commit\(s\); .*still not on origin\/main/
    );
    expect(existsSync(heartbeatPath())).toBe(false);
    expect(remoteMain()).toBe(remoteBefore);
  });

  it('a content run on a checkout that is not on main does not report a push it did not make', () => {
    git(['checkout', '--quiet', '-b', 'side']);
    dirtyContent(11);
    const remoteBefore = remoteMain();

    const result = runBackup(true);

    expect(result.status).toBe(1);
    expect(readStatus().status).toBe('error');
    expect(readStatus().message).toMatch(/still not on origin\/main/);
    expect(existsSync(heartbeatPath())).toBe(false);
    expect(remoteMain()).toBe(remoteBefore);
  });
});

describe('git-backup.sh glossary export (register C14)', () => {
  it('stages a changed books/*/glossary/ file', () => {
    // Without this pathspec the export writes to production's disk and never
    // reaches the dev checkout where api-translate.js primes MT — which is
    // why wiring the runner alone would have delivered nothing.
    writeFileSync(
      path.join(work, 'books/prufubok/glossary/glossary-unified.json'),
      '{"terms":[{"english":"water","icelandic":"vatn","status":"approved"}]}\n'
    );
    const { status } = runBackup();
    expect(status).toBe(0);
    expect(readStatus().status).toBe('success');
    expect(git(['show', '--stat', '--name-only', 'HEAD'])).toMatch(
      /books\/prufubok\/glossary\/glossary-unified\.json/
    );
  });

  it('a FAILING export does not abort the content backup', () => {
    // The fixture has no server/scripts/export-terminology.js, so node exits
    // non-zero. git-backup.sh is `set -euo pipefail` and its heartbeat is the
    // C11(b) content-backup alarm — a terminology-DB problem must never be
    // able to take that down. Containment is asserted behaviourally here, not
    // as a text pin, because only running it proves the trap actually holds.
    writeFileSync(
      path.join(work, 'books/prufubok/chapters/ch01/status.json'),
      '{"chapter":1,"x":3}\n'
    );
    const { status } = runBackup();
    expect(status).toBe(0);
    expect(readStatus().status).toBe('success');
    expect(existsSync(heartbeatPath())).toBe(true);
    expect(readLog()).toMatch(/WARN: glossary export ERRORED or timed out/);
  });

  it('invokes the exporter before staging, so a fresh export rides the same commit', () => {
    // Stand in a fake exporter that writes the glossary file, proving the
    // call happens BEFORE `git add` rather than after it.
    mkdirSync(path.join(work, 'server', 'scripts'), { recursive: true });
    writeFileSync(
      path.join(work, 'server', 'scripts', 'export-terminology.js'),
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const p = path.join(__dirname, '..', '..', 'books', 'prufubok', 'glossary', 'glossary-unified.json');",
        'fs.writeFileSync(p, JSON.stringify({ terms: [{ english: "acid", icelandic: "syra", status: "approved" }] }) + "\\n");',
      ].join('\n')
    );
    const { status } = runBackup();
    expect(status).toBe(0);
    // ⚠️ Asserting the PATH alone is not enough, and neither is exit 0. The
    // fixture already commits this path in beforeEach, and a run where the
    // export never happened stages nothing, takes the `no_changes` branch,
    // and still exits 0 — so a `--name-only` regex would match either way.
    // These two assertions are what actually separate "ran before staging"
    // from "never ran": `no_changes` never yields status `success`, and only
    // a real export puts the fake's distinguishing value into the commit.
    expect(readStatus().status).toBe('success');
    expect(git(['show', 'HEAD:books/prufubok/glossary/glossary-unified.json'])).toMatch(/syra/);
  });
});

/**
 * Register §C254 D3: after a conflicted `git stash pop` (deploy.sh step 4) the tree holds conflict
 * markers and the index holds unmerged entries; `git add` silently marks them resolved, so the cron
 * used to commit the markers and push them to main. The same holds during a stopped rebase or merge.
 * Each state below is produced by real git, the way it arises on prod.
 */
describe('git-backup.sh refuses to commit a conflicted tree (register §C254 D3)', () => {
  const PAGE = 'books/prufubok/05-publication/faithful/ch01/m00001.html';
  const page = () => path.join(work, PAGE);
  const tryGit = (args) => {
    try {
      git(args);
      return 0;
    } catch (err) {
      return err.status ?? 1;
    }
  };
  /** A dev commit to PAGE, pushed to origin from a second clone. */
  function pushDevPage(content) {
    const other = mkdtempSync(path.join(tmpdir(), 'gitbackup-dev-'));
    execFileSync('git', ['clone', '--quiet', bare, other]);
    execFileSync('git', ['config', 'user.email', 'annar@example.is'], { cwd: other });
    execFileSync('git', ['config', 'user.name', 'Annar'], { cwd: other });
    writeFileSync(path.join(other, PAGE), content);
    execFileSync('git', ['commit', '--quiet', '-am', 'dev page'], { cwd: other });
    execFileSync('git', ['push', '--quiet', 'origin', 'main'], { cwd: other });
    rmSync(other, { recursive: true, force: true });
  }
  const originPage = () =>
    execFileSync('git', ['show', `main:${PAGE}`], { cwd: bare, encoding: 'utf8' });
  /** deploy.sh's stash -> pull -> pop, where dev changed the same page: the pop conflicts. */
  function conflictedPop() {
    writeFileSync(page(), '<p>prod render</p>\n');
    git(['stash', 'push', '-q', '-m', 'deploy-test']);
    pushDevPage('<p>dev render</p>\n');
    git(['pull', '-q', '--rebase', 'origin', 'main']);
    expect(tryGit(['stash', 'pop'])).not.toBe(0);
    expect(readFileSync(page(), 'utf8')).toMatch(/^<<<<<<< /m);
  }
  /** Assert the run refused: error status naming why, nothing committed, nothing pushed. */
  function expectRefused(why) {
    const headBefore = git(['rev-parse', 'HEAD']).trim();
    const originBefore = originPage();
    const result = runBackup(true);
    expect(result.status).toBe(1);
    expect(readStatus().status).toBe('error');
    expect(readStatus().message).toMatch(why);
    expect(git(['rev-parse', 'HEAD']).trim()).toBe(headBefore);
    expect(originPage()).toBe(originBefore);
    expect(originPage()).not.toMatch(/^<<<<<<< /m);
    expect(existsSync(heartbeatPath())).toBe(false);
  }

  it('refuses while the index holds unmerged entries (a conflicted stash pop)', () => {
    conflictedPop();
    expect(git(['ls-files', '-u'])).not.toBe('');
    expectRefused(/unmerged/);
  });

  it('refuses while a rebase is in progress, even with every conflict marked resolved', () => {
    writeFileSync(page(), '<p>prod commit</p>\n');
    git(['commit', '-q', '-am', 'auto-backup: unpushed']);
    pushDevPage('<p>dev render</p>\n');
    expect(tryGit(['pull', '-q', '--rebase', 'origin', 'main'])).not.toBe(0);
    writeFileSync(page(), '<p>resolved</p>\n');
    git(['add', PAGE]); // no unmerged entries left, but the rebase has not finished
    expect(git(['ls-files', '-u'])).toBe('');
    expectRefused(/rebase in progress/);
  });

  it('refuses while a merge is in progress, even with every conflict marked resolved', () => {
    writeFileSync(page(), '<p>prod commit</p>\n');
    git(['commit', '-q', '-am', 'auto-backup: unpushed']);
    pushDevPage('<p>dev render</p>\n');
    git(['fetch', '-q', 'origin']);
    expect(tryGit(['merge', '-q', '--no-edit', 'origin/main'])).not.toBe(0);
    writeFileSync(page(), '<p>resolved</p>\n');
    git(['add', PAGE]);
    expect(git(['ls-files', '-u'])).toBe('');
    expectRefused(/merge in progress/);
  });

  it('refuses a staged file whose added lines are conflict markers (a conflict marked resolved by git add)', () => {
    conflictedPop();
    git(['add', PAGE]); // marks it resolved; the markers are still in the file
    expect(git(['ls-files', '-u'])).toBe('');
    expectRefused(/conflict marker/);
  });

  it('refuses markers early in a LARGE staged diff (grep must read it all, or pipefail fails open)', () => {
    // #792 review: `git diff … | grep -q` under `set -o pipefail` let grep exit on the first match;
    // git diff, still writing, died of SIGPIPE (141), the pipeline read as false, and the markers were
    // committed. It needs a diff bigger than the pipe buffer with the marker BEFORE the bulk: git diff
    // lists paths in order, so the page (05-publication) comes before a large new TMX (tm/).
    conflictedPop();
    git(['add', PAGE]);
    const big = Array.from(
      { length: 30000 },
      (_, i) => `<tu tuid="${i}"><seg>line ${i}</seg></tu>`
    );
    writeFileSync(path.join(work, 'books/prufubok/tm/prufubok-big.tmx'), big.join('\n') + '\n');
    expectRefused(/conflict marker/);
  });

  it('CONTROL: a line of ======= (a Markdown heading underline) still commits', () => {
    writeFileSync(
      path.join(work, 'books/prufubok/03-faithful-translation/ch01/m00001-segments.is.md'),
      'Fyrirsögn\n=======\n\ntexti\n'
    );
    runBackup();
    expect(readStatus().status).toBe('success');
    expect(git(['log', '-1', '--format=%s'])).toMatch(/^auto-backup: /);
  });
});

/**
 * Register §C254 D1: deploy.sh and this cron take one shared lock, so a tick cannot stage, commit or export
 * while a deploy is between its stash and its pop, and a deploy waits for a tick already running. The lock
 * file and its path are shared with deploy.sh and with scripts/verification/deploy-stash/check.mjs.
 */
describe('git-backup.sh takes the writers lock it shares with deploy.sh (register §C254 D1)', () => {
  const lockPath = () => path.join(work, 'pipeline-output', '.deploy-backup.lock');
  const FAITHFUL = 'books/prufubok/03-faithful-translation/ch01/m00001-segments.is.md';
  let holder = null;
  /** Another process (a deploy) holds the lock for `seconds`; returns once it has it. */
  function holdLock(seconds) {
    mkdirSync(path.join(work, 'pipeline-output'), { recursive: true });
    const ready = path.join(work, 'holder.ready');
    holder = spawn('flock', ['-o', lockPath(), '-c', `touch '${ready}'; sleep ${seconds}`], {
      stdio: 'ignore',
      detached: true,
    });
    const until = Date.now() + 5000;
    while (!existsSync(ready)) {
      if (Date.now() > until) throw new Error('the lock holder never started');
      spawnSync('sleep', ['0.02']);
    }
  }
  const lockIsFree = () => spawnSync('flock', ['-n', lockPath(), 'true']).status === 0;
  afterEach(() => {
    if (holder && holder.exitCode === null) {
      try {
        process.kill(-holder.pid, 'SIGKILL');
      } catch {
        /* already gone */
      }
    }
    holder = null;
  });

  it('gives up when a deploy holds the lock past the wait: error, nothing staged, committed or exported', () => {
    writeFileSync(path.join(work, FAITHFUL), 'edited on prod\n');
    holdLock(30);
    const headBefore = git(['rev-parse', 'HEAD']).trim();
    const result = runBackup(true, { WRITERS_LOCK_WAIT_SECONDS: '1' });
    expect(result.status).toBe(1);
    expect(readStatus().status).toBe('error');
    expect(readStatus().message).toMatch(/writers' lock/);
    expect(git(['rev-parse', 'HEAD']).trim()).toBe(headBefore);
    expect(git(['diff', '--cached', '--name-only'])).toBe('');
    expect(existsSync(heartbeatPath())).toBe(false);
    // the lock comes before the glossary export, which writes into the tree too
    expect(readLog()).not.toMatch(/glossary export/);
  });

  it('waits while a deploy holds the lock, then backs up once it is let go', () => {
    writeFileSync(path.join(work, FAITHFUL), 'edited on prod\n');
    holdLock(1);
    const result = runBackup(false, { WRITERS_LOCK_WAIT_SECONDS: '20' });
    expect(result.status).toBe(0);
    expect(readLog()).toMatch(/waiting for the writers' lock/);
    expect(readStatus().status).toBe('success');
    expect(git(['log', '-1', '--format=%s'])).toMatch(/^auto-backup: /);
  });

  it('CONTROL: with the lock free it does not wait', () => {
    writeFileSync(path.join(work, FAITHFUL), 'edited on prod\n');
    runBackup();
    expect(readLog()).not.toMatch(/waiting for the writers' lock/);
    expect(readStatus().status).toBe('success');
  });

  it('holds the lock for the whole tick, and a process the tick leaves behind does not keep it', () => {
    // git can leave a process running after it returns (auto gc after a commit or fetch detaches); one that
    // inherited the lock's fd would hold it, and the next deploy would wait for it. A post-commit hook that
    // leaves a sleep behind stands in for it, and also reports whether the tick held the lock at that point.
    const during = path.join(work, 'lock-during-commit');
    const hook = path.join(work, '.git', 'hooks', 'post-commit');
    writeFileSync(
      hook,
      `#!/bin/sh\nif flock -n '${lockPath()}' true; then echo free > '${during}'; else echo held > '${during}'; fi\n( sleep 3 ) </dev/null >/dev/null 2>&1 &\n`
    );
    execFileSync('chmod', ['+x', hook]);
    writeFileSync(path.join(work, FAITHFUL), 'edited on prod\n');
    runBackup();
    expect(readStatus().status).toBe('success');
    expect(readFileSync(during, 'utf8').trim()).toBe('held');
    expect(lockIsFree()).toBe(true);
  });
});

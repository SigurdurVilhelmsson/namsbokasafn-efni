/**
 * Replays the assign-gate model (AssignGate.tla) against the real server code, on a throwaway
 * sessions.db. Each step is the model's action, called through the function the model says it
 * stands for. Three paths:
 *   - the known finding OnlyOwnersOpen (a role change to admin after the assignment): must
 *     REPRODUCE, the serve opening the unit; if it does not, the model, not the code, is the first
 *     suspect;
 *   - the closed gap behind EveryRowHolderHasLicence (a licence row removed after the assignment):
 *     must be REFUSED, licenceClauses.removeClause throwing HOLDS_CHAPTERS and keeping the row;
 *   - B-8, the model's witness NoHeadAssigned (B1 measurement design §5A): a head editor of the
 *     book is REFUSED without a consent decision, then ASSIGNED once one is recorded, and their
 *     serve OPENS the unit. It uses chapter 2, because the first path has already opened
 *     chapter 1's unit and an opening is set once per (book, chapter, module).
 * Prints one line per step and a verdict; exits 0 when all three hold, 1 otherwise.
 *
 * Run from the repo root: node server/verification/assign-gate/replay-findings.js
 * Writes only to a temp directory it deletes.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'assign-gate-replay-'));
process.env.SESSIONS_DB_PATH = path.join(work, 'sessions.db');
process.env.NODE_ENV = process.env.NODE_ENV || 'test';

const server = path.resolve(__dirname, '..', '..');
const Database = require(path.join(server, 'node_modules', 'better-sqlite3'));

const BOOK = 'efnafraedi-2e';
const CHAPTER = 1;

const services = () => ({
  userService: require(path.join(server, 'services', 'userService')),
  licenceClauses: require(path.join(server, 'services', 'licenceClauses')),
  moduleOpenings: require(path.join(server, 'services', 'moduleOpenings')),
});

/**
 * The shared start of every path: RecordDecision, RecordLicence, AssignReplacing (the gate passes).
 * @returns {{ userId: number, clauseId: number }}
 */
function assignLicensedEditor(conn, { userService, licenceClauses }, providerId, steps) {
  const userId = Number(
    conn
      .prepare(
        `INSERT INTO users (provider_id, provider_username, display_name, role, created_by)
         VALUES (?, ?, ?, 'editor', 'replay')`
      )
      .run(providerId, `replay-${providerId}`, `Replay ${providerId}`).lastInsertRowid
  );
  // A declined decision is a recorded decision (spec §6.5); planted, as the approved consent text
  // list is empty until G1.4.
  conn
    .prepare(
      `INSERT INTO research_consent (user_id, decision, interval_id, consent_text_version,
         consent_text_sha256, given_at_ms) VALUES (?, 'declined', NULL, 'replay', ?, ?)`
    )
    .run(userId, '0'.repeat(64), Date.now());
  steps.push('RecordDecision: a research_consent row (declined)');
  const { id: clauseId } = licenceClauses.recordClause(conn, {
    userId,
    signedOn: '2026-11-01',
    recordedBy: 'replay-admin',
    nowMs: Date.now(),
  });
  steps.push('RecordLicence: licenceClauses.recordClause');
  userService.setChapterAssignee(userId, BOOK, CHAPTER, 'replay-admin');
  steps.push('AssignReplacing: userService.setChapterAssignee (the gate passed)');
  return { userId, clauseId };
}

function report(name, verdict, steps) {
  console.log(`${name}: ${verdict}`);
  steps.forEach((s, i) => console.log(`  ${i + 1}. ${s}`));
}

/** The known finding: a role change to admin after the assignment, then a serve. True when the unit opened. */
function replayRoleChange() {
  const svc = services();
  const conn = new Database(process.env.SESSIONS_DB_PATH);
  const steps = [];
  try {
    const providerId = '880001';
    const { userId } = assignLicensedEditor(conn, svc, providerId, steps);
    svc.userService.updateUser(userId, { role: 'admin' });
    steps.push('SetRole: userService.updateUser (now an admin)');
    const result = svc.moduleOpenings.openOnServe(conn, {
      book: BOOK,
      chapter: CHAPTER,
      moduleId: 'm68664',
      providerId,
      served: { mintOk: true },
      segments: [],
      edits: [],
    });
    steps.push(`Serve: moduleOpenings.openOnServe -> ${result.status}`);
    const reproduced = result.status === 'opened';
    report(
      'OnlyOwnersOpen (a role change to admin after the assignment)',
      reproduced ? 'REPRODUCED' : 'NOT reproduced',
      steps
    );
    return reproduced;
  } finally {
    conn.close();
  }
}

/** The closed gap: removing the licence row while the editor holds the chapter must be refused. */
function replayLicenceRemoval() {
  const svc = services();
  const conn = new Database(process.env.SESSIONS_DB_PATH);
  const steps = [];
  try {
    const { userId, clauseId } = assignLicensedEditor(conn, svc, '880002', steps);
    let code = null;
    try {
      svc.licenceClauses.removeClause(conn, { userId, rowId: clauseId });
    } catch (err) {
      code = err.code;
    }
    const kept = svc.licenceClauses.hasClause(conn, userId);
    steps.push(
      `RemoveLicence: licenceClauses.removeClause -> ${code || 'no refusal'}; licence row ${kept ? 'kept' : 'gone'}`
    );
    const refused = code === 'HOLDS_CHAPTERS' && kept;
    report(
      'EveryRowHolderHasLicence (a licence row removed after the assignment)',
      refused ? 'REFUSED (closed)' : 'NOT refused: the gap is open again',
      steps
    );
    return refused;
  } finally {
    conn.close();
  }
}

/**
 * B-8: a head editor of the book is gated like an editor. Refused without a consent decision, then
 * assigned once one is recorded, and their serve opens their own unit. True when all three hold.
 */
function replayHeadEditorOwner() {
  const svc = services();
  const conn = new Database(process.env.SESSIONS_DB_PATH);
  const steps = [];
  const chapter = 2;
  const providerId = '880003';
  try {
    const userId = Number(
      conn
        .prepare(
          `INSERT INTO users (provider_id, provider_username, display_name, role, created_by)
           VALUES (?, ?, ?, 'head-editor', 'replay')`
        )
        .run(providerId, `replay-${providerId}`, `Replay ${providerId}`).lastInsertRowid
    );
    svc.userService.assignBookAccess(userId, BOOK, 'head-editor', 'replay-admin');
    steps.push(
      'SetRole: a head-editor users row + userService.assignBookAccess (head editor of the book)'
    );
    // The fixture must be what B-8 is about: a head editor OF THIS BOOK, by the same lookup the
    // gate uses (assignmentGate.js isBypassRole). In the study book a head editor is gated like an
    // editor, so a fixture that is not one would pass every step below and prove nothing.
    const isHeadOfBook =
      conn.prepare('SELECT role FROM users WHERE id = ?').get(userId)?.role === 'head-editor' &&
      !!conn
        .prepare(
          'SELECT 1 FROM user_book_access WHERE user_id = ? AND book_slug = ? AND role_for_book = ?'
        )
        .get(userId, BOOK, 'head-editor');
    if (!isHeadOfBook) {
      report(
        'B-8 (a head editor of the book owns a chapter)',
        'NOT A VALID FIXTURE: the user is not a head editor of the book',
        steps
      );
      return false;
    }
    steps.push('Fixture checked: users.role and user_book_access both say head editor of the book');
    svc.licenceClauses.recordClause(conn, {
      userId,
      signedOn: '2026-11-01',
      recordedBy: 'replay-admin',
      nowMs: Date.now(),
    });
    steps.push('RecordLicence: licenceClauses.recordClause');

    let refusal = null;
    try {
      svc.userService.setChapterAssignee(userId, BOOK, chapter, 'replay-admin');
    } catch (err) {
      refusal = err.code === 'ASSIGNMENT_REFUSED' ? err.reason : `${err.code || err.name}`;
    }
    steps.push(`AssignReplacing before any consent decision -> ${refusal || 'assigned'}`);
    if (refusal !== 'no-consent-decision') {
      report(
        'B-8 (a head editor of the book owns a chapter)',
        `NOT as B-8 says: the first assign answered ${refusal || 'assigned'}`,
        steps
      );
      return false;
    }

    conn
      .prepare(
        `INSERT INTO research_consent (user_id, decision, interval_id, consent_text_version,
           consent_text_sha256, given_at_ms) VALUES (?, 'declined', NULL, 'replay', ?, ?)`
      )
      .run(userId, '0'.repeat(64), Date.now());
    steps.push('RecordDecision: a research_consent row (declined)');
    let assigned = true;
    try {
      svc.userService.setChapterAssignee(userId, BOOK, chapter, 'replay-admin');
    } catch (err) {
      assigned = false;
      steps.push(`AssignReplacing -> ${err.reason || err.code || err.name}`);
    }
    if (!assigned) {
      report(
        'B-8 (a head editor of the book owns a chapter)',
        'NOT as B-8 says: the assign after the decision was refused',
        steps
      );
      return false;
    }
    steps.push('AssignReplacing: userService.setChapterAssignee (the gate passed)');

    const result = svc.moduleOpenings.openOnServe(conn, {
      book: BOOK,
      chapter,
      moduleId: 'm68684',
      providerId,
      served: { mintOk: true },
      segments: [],
      edits: [],
    });
    steps.push(`Serve: moduleOpenings.openOnServe -> ${result.status}`);
    const opened = result.status === 'opened';
    report(
      'B-8 (a head editor of the book owns a chapter)',
      opened
        ? 'REFUSED without a consent decision, then ASSIGNED and OPENED'
        : `NOT as B-8 says: the serve answered ${result.status}`,
      steps
    );
    return opened;
  } finally {
    conn.close();
  }
}

let ok = false;
try {
  const { runAllMigrations } = require(path.join(server, 'services', 'migrationRunner'));
  const migrated = runAllMigrations();
  if (migrated && Array.isArray(migrated.errors) && migrated.errors.length > 0) {
    throw new Error(`migrations failed: ${migrated.errors.length} error(s)`);
  }
  const roleChange = replayRoleChange();
  const licenceRefused = replayLicenceRemoval();
  const headOwner = replayHeadEditorOwner();
  ok = roleChange && licenceRefused && headOwner;
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
process.exitCode = ok ? 0 : 1;

'use strict';
// The B1 calibration's users and assignments (design §8.4), seeded into the calibration server's throwaway
// sessions.db after seed-fixture.js has built its schema. Run by playwright.config.js's 3457 webServer; the spec reads
// the same table from here, so the two cannot disagree. Requiring this file seeds nothing: the work runs only when it
// is the entry.
//
// - One consenting editor per case (call 13), so cases cannot overlap each other (overlap is per editor key) and the
//   withdrawal case deletes only its own rows. Every case's editor holds HELD_CHAPTER, except the two that exist for
//   another mode: `modeReviewer` holds nothing (a non-holder in a held chapter reads `review`, design §7.6) and
//   `modeGlossary` is the head editor the book glossary page needs (its page and its API are head-editor only).
// - No consent rows (call 12): each editor consents or declines through POST /api/research/consent, which also mints
//   the editor key the real way.
// - Fixed provider ids, 93001–93020, never computed from a clock (#857's guard,
//   __tests__/e2eLoginIdsAvoidSeededUsers.test.js). None is seeded or computed by any other file in server/e2e/
//   (checked 2026-11-30), and this database is the calibration server's alone.
// - UNHELD_CHAPTER is a chapter no row holds here: seed-fixture.js holds efnafraedi-2e chapters 2, 4, 5, 6 and 9 in
//   this database too, and this file adds rows for HELD_CHAPTER only.
// - The cases only read units and type into a pane without saving, and nothing reaches the real books/ tree: measured
//   on 2026-12-01 over the whole project, no file or directory under books/ was newer than a stamp taken before the
//   run, a unit's first serve included (it records the opening in the throwaway sessions.db; register §C272).
const Database = require('better-sqlite3');
const { throwawayPathProblem } = require('../lib/throwawayPath');

const CALIBRATION_BOOK = 'efnafraedi-2e';
const HELD_CHAPTER = 1;
const HELD_MODULE = 'm68664';
const UNHELD_CHAPTER = 3;
const UNHELD_MODULE = 'm68702';

/**
 * Each case's editor. `holds` gives them an assignment row for HELD_CHAPTER; `headEditor` gives them the head-editor
 * role and the book-access row behind it. Once a users row exists, services/auth.js currentAccess takes the role and
 * the books from the row, not the token, so the row must say head editor for the glossary page to open.
 */
const CALIBRATION_EDITORS = Object.freeze({
  // Task 6's cases
  active: { providerId: 93001, holds: true },
  idle: { providerId: 93002, holds: true },
  clockJump: { providerId: 93003, holds: true },
  modeHolder: { providerId: 93004, holds: true }, // editing, and unassigned in UNHELD_CHAPTER
  modeReviewer: { providerId: 93005, holds: false }, // review
  modeGlossary: { providerId: 93006, holds: false, headEditor: true }, // term-decision
  decliner: { providerId: 93007, holds: true },
  // The remaining cases of design §8.4's table
  hidden: { providerId: 93008, holds: true },
  blur: { providerId: 93009, holds: true },
  secondTab: { providerId: 93010, holds: true },
  twoDevices: { providerId: 93011, holds: true },
  propagation: { providerId: 93012, holds: true },
  pagehide: { providerId: 93013, holds: true },
  blockedBeacon: { providerId: 93014, holds: true },
  killedTab: { providerId: 93015, holds: true, headEditor: true }, // the segment editor and the glossary page
  outage: { providerId: 93016, holds: true },
  withdrawal: { providerId: 93017, holds: true },
});

/** The role a case's editor signs in with, as its users row has it. */
const roleOf = (editor) => (editor.headEditor ? 'head-editor' : 'editor');

function seed(dbPath) {
  const db = new Database(dbPath);
  try {
    const addUser = db.prepare(
      `INSERT INTO users (provider_id, provider_username, display_name, role, created_by)
       VALUES (?, ?, ?, ?, 'e2e-calibration')`
    );
    const addAssignment = db.prepare(
      `INSERT INTO user_chapter_assignments (user_id, book_slug, chapter, assigned_by)
       VALUES (?, ?, ?, 'e2e-calibration')`
    );
    const addBookAccess = db.prepare(
      `INSERT INTO user_book_access (user_id, book_slug, role_for_book, assigned_by)
       VALUES (?, ?, 'head-editor', 'e2e-calibration')`
    );
    db.transaction(() => {
      for (const [name, editor] of Object.entries(CALIBRATION_EDITORS)) {
        const userId = Number(
          addUser.run(
            String(editor.providerId),
            `e2e-calibration-${name}`,
            `E2E Calibration ${name}`,
            roleOf(editor)
          ).lastInsertRowid
        );
        if (editor.holds) addAssignment.run(userId, CALIBRATION_BOOK, HELD_CHAPTER);
        if (editor.headEditor) addBookAccess.run(userId, CALIBRATION_BOOK);
      }
    })();
  } finally {
    db.close();
  }
}

if (require.main === module) {
  // The same safe shape calibration-server.js requires: never a database outside the temporary directory.
  const problem = throwawayPathProblem(process.env.SESSIONS_DB_PATH);
  if (problem) {
    process.stderr.write(`calibration-seed: refusing: ${problem}\n`);
    process.exitCode = 2;
  } else {
    seed(process.env.SESSIONS_DB_PATH);
  }
}

module.exports = {
  CALIBRATION_BOOK,
  HELD_CHAPTER,
  HELD_MODULE,
  UNHELD_CHAPTER,
  UNHELD_MODULE,
  CALIBRATION_EDITORS,
  roleOf,
};

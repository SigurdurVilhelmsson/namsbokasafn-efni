/**
 * Migration Runner
 *
 * Runs all pending database migrations on server startup.
 * Handles both legacy migrate() pattern (001-007) and modern up(db) pattern (008+).
 * Idempotent: migrations that use CREATE IF NOT EXISTS / ALTER TABLE with
 * duplicate-column detection are safe to re-run.
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const resolveDbPath = require('../lib/dbPath');

const DB_PATH = resolveDbPath();

/**
 * Run all pending migrations.
 * Called automatically on server startup.
 *
 * When this start creates sessions.db, the migrations run TWICE (register §C250): a fresh database's
 * first pass is not the full schema, because some migrations depend on work a LATER one does. 022
 * rebuilds `users` after 006 made its indexes and trigger, and 049 registers books after 032 seeded
 * book_subject_mapping; each waited for a second start. A second pass reaches the fixed point an
 * existing database is already at, so only a new database pays for it, once. The counts are the
 * first pass's; `secondPass` says whether one ran, and its errors are reported too.
 *
 * @returns {{ applied: number, skipped: number, errors: string[], secondPass: boolean }}
 */
function runAllMigrations() {
  // On a fresh checkout the DB doesn't exist yet. Create it (and its
  // directory) so the full schema is built by the migrations below —
  // services connect lazily via getDb() and assume the tables exist.
  const created = !fs.existsSync(DB_PATH);
  if (created) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    new Database(DB_PATH).close();
  }

  const first = runPass();
  // Not after a failed first pass: its errors are what failLoudOnMigrationErrors must report, and a
  // second pass over a half-built schema would only add noise.
  if (!created || first.errors.length) return { ...first, secondPass: false };
  const second = runPass();
  return { ...first, errors: second.errors.map((e) => `second pass: ${e}`), secondPass: true };
}

/**
 * One pass over every migration, in order.
 *
 * @returns {{ applied: number, skipped: number, errors: string[] }}
 */
function runPass() {
  const migrations = [
    require('../migrations/001-add-error-recovery'),
    require('../migrations/002-editor-tables'),
    require('../migrations/003-book-catalogue'),
    require('../migrations/004-terminology'),
    require('../migrations/005-feedback'),
    require('../migrations/006-user-management'),
    require('../migrations/007-chapter-files'),
    require('../migrations/008-segment-editing'),
    require('../migrations/009-segment-edit-apply'),
    require('../migrations/010-chapter-assignments'),
    require('../migrations/011-localization-edits'),
    require('../migrations/012-chapter-assignments'),
    require('../migrations/013-catalogue-subject'),
    require('../migrations/014-source-tracking'),
    require('../migrations/015-rename-book-slugs'),
    require('../migrations/016-cleanup-book-slugs'),
    require('../migrations/017-pipeline-status'),
    require('../migrations/018-chapter-locks'),
    require('../migrations/019-register-new-books'),
    require('../migrations/020-glossary-definitions'),
    require('../migrations/021-drop-dead-tables'),
    require('../migrations/022-provider-auth'),
    require('../migrations/023-merge-contributor-role'),
    require('../migrations/024-fix-discussions-fk'),
    require('../migrations/025-approve-efnafelag-terms'),
    require('../migrations/026-nullable-icelandic'),
    require('../migrations/027-recover-scrambled-terms'),
    require('../migrations/028-idordabanki-id'),
    require('../migrations/029-register-preview-books'),
    require('../migrations/030-remove-legacy-tables'),
    require('../migrations/031-content-versions'),
    require('../migrations/032-terminology-redesign'),
    require('../migrations/033-fix-organic-chemistry-slug'),
    require('../migrations/034-localization-review'),
    require('../migrations/035-enforce-assignments'),
    require('../migrations/036-tm-segments'),
    require('../migrations/037-mined-term-candidates'),
    require('../migrations/038-segment-edit-review-id'),
    require('../migrations/039-segment-edit-exit-path'),
    require('../migrations/040-service-table-ownership'),
    require('../migrations/041-localization-pending-per-editor'),
    require('../migrations/042-content-versions-track'),
    require('../migrations/043-segment-acceptances'),
    require('../migrations/044-remap-empty-subjects'),
    require('../migrations/045-concept-model'),
    require('../migrations/046-seed-domain-priority'),
    require('../migrations/047-reconcile-domain-priority'),
    require('../migrations/048-book-term-preference'),
    require('../migrations/049-register-remaining-books'),
    require('../migrations/050-figure-review'),
    require('../migrations/051-house-style-terms'),
    require('../migrations/052-retire-chapter-generated-files'),
    require('../migrations/053-served-text-versions'),
    require('../migrations/054-module-openings'),
    require('../migrations/055-research-consent-and-switches'),
    require('../migrations/056-research-deletions'),
    require('../migrations/057-suggestion-view'),
    require('../migrations/058-book-glossary-layer'),
    require('../migrations/059-retention-runs'),
    require('../migrations/060-editor-licence-clauses'),
    require('../migrations/061-served-layer-fable'),
    require('../migrations/062-book-glossary-review-status'),
  ];

  let applied = 0;
  let skipped = 0;
  const errors = [];
  let db;

  for (const migration of migrations) {
    if (typeof migration.migrate === 'function') {
      // Legacy pattern (001-007): self-contained with own DB connection.
      // Wrap in try/catch so a throwing legacy migration is collected as an
      // error instead of crashing server boot (parity with the modern path).
      try {
        const result = migration.migrate();
        if (result && result.alreadyApplied) {
          skipped++;
        } else if (result && result.success) {
          applied++;
        } else if (result && !result.success && !result.skipped) {
          errors.push(`${migration.name || 'unknown'}: ${result.error}`);
        }
      } catch (err) {
        if (
          err.message &&
          (err.message.includes('duplicate column') || err.message.includes('already exists'))
        ) {
          skipped++;
        } else {
          errors.push(`${migration.name || 'unknown'}: ${err.message}`);
        }
      }
    } else if (typeof migration.up === 'function') {
      // Modern pattern (008+): expects a DB instance
      try {
        if (!db) {
          db = new Database(DB_PATH);
        }
        migration.up(db);
        applied++;
      } catch (err) {
        if (err.message && err.message.includes('duplicate column')) {
          skipped++;
        } else if (err.message && err.message.includes('already exists')) {
          skipped++;
        } else {
          errors.push(`${migration.name || 'unknown'}: ${err.message}`);
        }
      }
    }
  }

  if (db) {
    db.close();
  }

  return { applied, skipped, errors };
}

/**
 * Fail loud on migration errors: report them and exit non-zero so a broken
 * schema never silently serves. Called by server boot (index.js) and the E2E
 * seed (seed-fixture.js).
 *
 * Fatal in ALL environments by design: migrations are idempotent (their re-run
 * is asserted clean by migrationIdempotency.test.js in CI), so a non-empty
 * `errors` here means a genuinely broken schema, not benign re-run noise.
 *
 * `exit`/`onError` are injectable for testing.
 *
 * @param {{errors: string[]}} result - the return value of runAllMigrations()
 * @param {{exit?: (code: number) => void, onError?: (errors: string[]) => void}} [deps]
 */
function failLoudOnMigrationErrors(result, { exit = process.exit, onError } = {}) {
  if (result && result.errors && result.errors.length > 0) {
    if (onError) onError(result.errors);
    exit(1);
  }
}

module.exports = { runAllMigrations, failLoudOnMigrationErrors };

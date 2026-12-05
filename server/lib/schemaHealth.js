/**
 * schemaHealth — checks.schema in /api/health (G1.1; spec §5.20, §5.8; plan decision 3).
 *
 * A never-throw migration (CLAUDE.md § Tech Stack; 048 and 053 are the shape) that fails warns once
 * and the server starts anyway, while checks.migrations only counts files on disk.
 * A swallowed ALTER would then show only as saves and accepts failing on a missing column (spec
 * §5.8). checkSchema names every table, column and index in EXPECTED_SCHEMA that the database
 * lacks.
 *
 * ⚠️ GROWN PER PR, IN THE SAME COMMIT AS EACH PR'S MIGRATION (index decision 3). A later PR appends
 * its new tables to `tables`; server/index.js's checks.schema block needs no change. The unique
 * index is listed as well, which goes beyond §5.20's tables and columns (approved, spec AMENDED
 * 2026-11-04): without it a re-serve could insert duplicate served versions silently.
 *
 * ⚠️ NAMES ONLY, NEVER COUNTS. /api/health is unauthenticated (spec §5.20 "nothing sensitive"), so
 * the result carries schema names and an error code, and nothing read from a row.
 *
 * How `missing` is built, in this order:
 *   - tables:  an absent table reports `<table>` alone; a present one reports each absent column as
 *              `<table>.<column>`;
 *   - columns: each absent column as `<table>.<column>`, whether or not its table exists;
 *   - indexes: an absent index as `index <name>`;
 *   - layerChecks: a table whose `layer` CHECK (parsed by migration 061's layerValues) lacks a value,
 *              or has no CHECK of that shape, as `<table>.layer CHECK '<value>'`. 061 never throws, so a
 *              refused rebuild shows here (whole-branch review of the Fable layer serving, 2026-11-25);
 * each in the constant's order. Table names are interpolated into a PRAGMA, so they come from the
 * constant (or a test's own argument), never from a request.
 *
 * A name counts as a table only if sqlite_master holds a TABLE of that name. A VIEW of the name
 * answers table_info with its columns and satisfies a migration's CREATE TABLE IF NOT EXISTS, with
 * no table behind it, so it reads as absent here (PR2 review U42).
 */

const { layerValues } = require('../migrations/061-served-layer-fable');

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

/** What the G1.1 migrations (053 onward) must have built. Deeply frozen. */
const EXPECTED_SCHEMA = deepFreeze({
  // A table the migrations create → every column it has.
  tables: {
    served_text_versions: [
      'id',
      'book',
      'chapter',
      'module_id',
      'segment_id',
      'occurrence',
      'en_sha256',
      'is_sha256',
      'layer',
      'en_text',
      'is_text',
    ],
    // PR2 (spec §5.5)
    module_openings: ['book', 'chapter', 'module_id', 'opened_at_ms', 'inflight_count'],
    // PR2 (spec §5.5)
    module_opening_inflight: ['book', 'chapter', 'module_id', 'segment_id', 'occurrence'],
    // PR3 (spec §5.20): tables only, no index (decision 38)
    research_consent: [
      'id',
      'user_id',
      'decision',
      'interval_id',
      'consent_text_version',
      'consent_text_sha256',
      'given_at_ms',
      'withdrawn_at_ms',
      'deletion_done_at_ms',
    ],
    research_capture_losses: [
      'interval_id',
      'book',
      'chapter',
      'module_id',
      'event_type',
      'loss_day',
      'error_class',
      'client_action_id',
    ],
    book_switch_events: ['id', 'book', 'switch_name', 'value', 'switched_at_ms'],
    // PR4 (spec §5.20): tables only, no index
    research_deletions: ['kind', 'interval_id', 'done_at_ms', 'verified'],
    research_derived_datasets: ['path', 'sha256', 'created_day'],
    // G1.23 (spec §7): tables only, no named index
    suggestion_rejections: [
      'id',
      'book',
      'chapter',
      'module_id',
      'segment_id',
      'occurrence',
      'op_id',
      'ruling_id',
      'run_id',
      'rejected_by',
      'rejected_at_ms',
    ],
    suggestion_left_open: [
      'id',
      'book',
      'chapter',
      'module_id',
      'segment_id',
      'occurrence',
      'op_id',
      'ruling_id',
      'run_id',
      'finishing_act',
      'finishing_kind',
      'finishing_id',
      'closed_by',
      'closed_at_ms',
      'shown_at_finish',
    ],
    // c19 (migration 058): the book glossary layer
    book_glossary_exclusion: [
      'id',
      'book_id',
      'english',
      'match_key',
      'concept_id',
      'idordabanki_id',
      'icelandic',
      'reason',
      'source',
      'created_by',
      'created_at',
    ],
    book_glossary_entry: [
      'concept_id',
      'book_id',
      'reason',
      'source',
      'created_by',
      'created_at',
      'updated_by',
      'updated_at',
    ],
    book_glossary_change: [
      'id',
      'book_id',
      'at',
      'by',
      'action',
      'english',
      'before_json',
      'after_json',
      'reason',
      'source',
    ],
    // G1.15(b) (migration 059): one row per finished retention step
    retention_runs: ['kind', 'done_at_ms', 'rows_changed'],
    // G1.13 (migration 060): the licence-clause record, kept permanently
    editor_licence_clauses: ['id', 'user_id', 'signed_on', 'recorded_by', 'recorded_at_ms'],
    // §C295 (migration 062): the append-only record of each layer row's review-status change
    book_glossary_review: [
      'id',
      'book_id',
      'target',
      'target_id',
      'english',
      'concept_id',
      'before',
      'after',
      'at',
      'by',
      'reason',
      'source',
    ],
  },
  // An existing table → the columns the migrations add to it.
  columns: {
    segment_edits: [
      'served_version_id',
      'occurrence',
      'origin',
      'displayed_edit_id',
      'displayed_edit_sha256',
      'accepted_suggestions',
    ],
    segment_acceptances: ['served_version_id', 'occurrence'],
    // §C295 (migration 062): whether a review has confirmed the row
    book_glossary_exclusion: ['review_status'],
    book_glossary_entry: ['review_status'],
  },
  indexes: [
    'idx_served_text_versions_key',
    'idx_book_glossary_entry_book',
    'idx_book_glossary_change_book',
    'idx_book_glossary_review_book',
  ],
  // A table → the values its `layer` CHECK must admit. Migration 061: the Fable layer.
  layerChecks: {
    served_text_versions: ['fable'],
  },
});

/**
 * @param {import('better-sqlite3').Database} db
 * @param {typeof EXPECTED_SCHEMA} [expected]
 * @returns {{ ok: boolean, missing: string[] | null, error?: string }} never throws
 */
function checkSchema(db, expected = EXPECTED_SCHEMA) {
  try {
    // SQLite resolves names case-insensitively, so they are compared lowercased.
    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .pluck()
        .all()
        .map((name) => name.toLowerCase())
    );
    // An absent table, or a name that something other than a table holds, reads as no columns.
    const columnsOf = (table) =>
      tables.has(table.toLowerCase())
        ? new Set(db.pragma(`table_info(${table})`).map((c) => c.name))
        : new Set();
    const missing = [];

    for (const [table, columns] of Object.entries(expected.tables)) {
      const present = columnsOf(table);
      if (present.size === 0) {
        missing.push(table);
        continue;
      }
      for (const column of columns) {
        if (!present.has(column)) missing.push(`${table}.${column}`);
      }
    }

    for (const [table, columns] of Object.entries(expected.columns)) {
      const present = columnsOf(table);
      for (const column of columns) {
        if (!present.has(column)) missing.push(`${table}.${column}`);
      }
    }

    const indexes = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
        .all()
        .map((r) => r.name)
    );
    for (const name of expected.indexes) {
      if (!indexes.has(name)) missing.push(`index ${name}`);
    }

    for (const [table, values] of Object.entries(expected.layerChecks || {})) {
      const row = db
        .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
        .get(table);
      if (!row) continue; // an absent table is already reported above
      const admitted = layerValues(row.sql) || [];
      for (const value of values) {
        if (!admitted.includes(value)) missing.push(`${table}.layer CHECK '${value}'`);
      }
    }

    return { ok: missing.length === 0, missing };
  } catch (err) {
    return { ok: false, missing: null, error: err.code || err.name };
  }
}

module.exports = { EXPECTED_SCHEMA, checkSchema };

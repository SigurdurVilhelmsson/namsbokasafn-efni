// server/lib/researchSchema.js
//
// The schema of research.db (G1.2, spec §5.1, §5.9, §5.10, §5.16).
//
// WHY NOT server/migrations/: migrationRunner runs every migration against sessions.db on every
// server start. The research file is a separate database with its own lifecycle (its own backup,
// its own retention), so its tables must never appear in sessions.db. Its lazy handle calls
// ensureResearchSchema when first opened.
//
// WHY user_version: each step runs only if its version exceeds PRAGMA user_version, and sets
// user_version inside the same transaction as the step, so a step that fails rolls back whole and
// the file stays at its prior version. Everything sits inside one never-throw boundary (cf.
// migration 048): the caller reads { ok } and never needs a try/catch, and a bad file degrades
// research capture instead of wedging the boot.
//
// WHY a newer file is refused: a file written by newer code may hold tables or columns this code
// does not know. Running older steps over it, or writing to it, risks corrupting research data.
//
// Foreign keys are live in this build (SQLITE_DEFAULT_FOREIGN_KEYS=1, CLAUDE.md § Tech Stack), so
// the REFERENCES below are enforced. They are inside this file only: served_version_id and
// editing_id are sessions.db ids, plain integers with no cross-file key.

const RESEARCH_SCHEMA_VERSION = 4;
const HEX64 = (c) => `${c} IS NULL OR (length(${c}) = 64 AND ${c} NOT GLOB '*[^0-9a-f]*')`;

const STEPS = Object.freeze([
  {
    version: 1,
    apply(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS editor_keys (
          interval_id INTEGER NOT NULL UNIQUE,
          editor_key TEXT NOT NULL UNIQUE
            CHECK (length(editor_key) = 32 AND editor_key NOT GLOB '*[^0-9a-f]*'),
          stratum TEXT
        );
        CREATE TABLE IF NOT EXISTS research_events (
          id INTEGER PRIMARY KEY CHECK (id > 0),          -- random 63-bit, never AUTOINCREMENT (spec §5.9)
          key_seq INTEGER NOT NULL CHECK (key_seq >= 1),
          event_type TEXT NOT NULL,
          editor_key TEXT NOT NULL REFERENCES editor_keys (editor_key),
          client_action_id TEXT,
          client_action_time_ms INTEGER,
          server_time_ms INTEGER NOT NULL,
          replayed INTEGER NOT NULL CHECK (replayed IN (0, 1)),
          session_id TEXT,
          book TEXT NOT NULL,
          chapter INTEGER NOT NULL,
          module_id TEXT NOT NULL,
          segment_id TEXT,
          occurrence INTEGER,
          served_version_id INTEGER,                      -- a sessions.db id, plain integer: no cross-file key
          base_is_sha256 TEXT CHECK (${HEX64('base_is_sha256')}),
          editing_kind TEXT,
          editing_id INTEGER,
          editing_content_sha256 TEXT CHECK (${HEX64('editing_content_sha256')}),
          origin TEXT,
          content_json TEXT,
          before_json TEXT,
          detail_json TEXT,
          flag_snapshot_json TEXT NOT NULL,
          server_commit TEXT,
          commit_source TEXT NOT NULL CHECK (commit_source IN ('deploy-file', 'git-head', 'unknown')),
          code_dirty INTEGER CHECK (code_dirty IS NULL OR code_dirty IN (0, 1))
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_research_events_action
          ON research_events (editor_key, client_action_id) WHERE client_action_id IS NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_research_events_key_seq ON research_events (editor_key, key_seq);
        CREATE TABLE IF NOT EXISTS research_event_items (
          event_id INTEGER NOT NULL REFERENCES research_events (id) ON DELETE CASCADE,
          ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
          item_type TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('applied', 'rejected', 'left-open')),
          source TEXT,
          op_id TEXT, occurrence INTEGER, category TEXT, run_id TEXT, group_action_id TEXT,
          ruling_id TEXT, rule_id TEXT,
          client_time_ms INTEGER,
          claim TEXT NOT NULL CHECK (claim IN ('validated', 'unverified', 'mismatch')),
          detail_json TEXT,
          PRIMARY KEY (event_id, ordinal)
        );
      `);
    },
  },
  {
    // Spec ✏️ AMENDED 2026-11-07: researchLog looks up the `propagation` events whose segment (a
    // propagation event's segment is its target) and text hash match a text it is about to store
    // (decision 65), inside a synchronous request, so the lookup must be an index probe, not a scan of
    // the event log. The chapter is in the key because `chapter-metadata` is one module id shared by
    // every chapter. Partial: only propagation events are ever looked up this way, and SQLite uses the
    // index only for a query whose WHERE implies `event_type = 'propagation'` (researchLog writes it as a
    // literal). Redefined in place before PR3 merged (an earlier build indexed editing_id); no file with
    // that index was ever deployed.
    version: 2,
    apply(db) {
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_research_events_propagation_target
          ON research_events (book, chapter, module_id, segment_id, editing_content_sha256)
          WHERE event_type = 'propagation';
      `);
    },
  },
  {
    // B1 PR 2 (spec §7.9): active-time ticks. A session row is written once when a session id is issued;
    // its end is a row of its own in research_session_ends, not a final_seq column set later, because
    // setting a column afterwards is an UPDATE and research rows are append-only (plan call 1). The
    // editor_key is repeated on every tick and end so deletion by key is one statement per table.
    version: 3,
    apply(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS research_sessions (
          session_id TEXT PRIMARY KEY
            CHECK (length(session_id) = 32 AND session_id NOT GLOB '*[^0-9a-f]*'),
          editor_key TEXT NOT NULL REFERENCES editor_keys (editor_key),
          page TEXT NOT NULL CHECK (page IN ('segment-editor', 'book-glossary')),
          book TEXT NOT NULL,
          issued_ms INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS research_session_ends (
          session_id TEXT PRIMARY KEY REFERENCES research_sessions (session_id),
          editor_key TEXT NOT NULL REFERENCES editor_keys (editor_key),
          final_seq INTEGER NOT NULL CHECK (final_seq >= 0),
          recorded_ms INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS research_ticks (
          session_id TEXT NOT NULL REFERENCES research_sessions (session_id),
          seq INTEGER NOT NULL CHECK (seq >= 1),
          editor_key TEXT NOT NULL REFERENCES editor_keys (editor_key),
          kind TEXT NOT NULL CHECK (kind IN ('tick', 'modal')),
          mode TEXT NOT NULL
            CHECK (mode IN ('editing', 'review', 'term-decision', 'propagation', 'unassigned')),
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
        CREATE INDEX IF NOT EXISTS idx_research_session_ends_key ON research_session_ends (editor_key);
      `);
    },
  },
  {
    // §C252 (docs/superpowers/specs/2026-12-03-c252-withdrawal-ledger-design.md §5.1): a name-free copy of each
    // withdrawal, so a sessions.db restore from an older copy cannot bring a withdrawn interval back (server/lib/
    // withdrawalLedger.js re-applies it). The interval id and its start time, because a restore issues ids again and
    // only the pair names one interval; the withdrawal time, which is what a reapply puts back. No user id, no key.
    // Not a research row: retention leaves it (RESEARCH_ROW_TABLES omits it), and it goes with the consent record.
    version: 4,
    apply(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS withdrawal_ledger (
          interval_id INTEGER NOT NULL CHECK (interval_id >= 1),
          interval_started_at_ms INTEGER NOT NULL CHECK (interval_started_at_ms > 0),
          withdrawn_at_ms INTEGER NOT NULL CHECK (withdrawn_at_ms > 0),
          PRIMARY KEY (interval_id, interval_started_at_ms)
        );
      `);
    },
  },
]);

/**
 * Bring a research.db handle up to RESEARCH_SCHEMA_VERSION. Never throws.
 * @param {import('better-sqlite3').Database} db an open handle (this module never opens one)
 * @returns {{ok: true, version: number} | {ok: false, code: string, error: string}}
 */
function ensureResearchSchema(db) {
  try {
    // Number(): on researchDb's handle (defaultSafeIntegers) a pragma reads as a BigInt (measured: 0n).
    const current = Number(db.pragma('user_version', { simple: true }));
    if (current > RESEARCH_SCHEMA_VERSION) {
      return {
        ok: false,
        code: 'SCHEMA_NEWER',
        error: `user_version ${current} is newer than ${RESEARCH_SCHEMA_VERSION}`,
      };
    }
    for (const step of STEPS) {
      if (step.version <= current) continue;
      db.transaction(() => {
        step.apply(db);
        db.pragma(`user_version = ${step.version}`);
      })();
    }
    return { ok: true, version: Number(db.pragma('user_version', { simple: true })) };
  } catch (err) {
    return { ok: false, code: err.code || err.name, error: err.message };
  }
}

module.exports = { RESEARCH_SCHEMA_VERSION, ensureResearchSchema };

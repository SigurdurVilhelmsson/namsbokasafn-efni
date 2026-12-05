/**
 * Migration 062: whether a review has confirmed a book glossary layer row (§C295 slice 1, design
 * docs/superpowers/specs/2026-12-05-c295-reversible-rulings-design.md §5; [USER] 2026-12-05: chemistry's
 * rulings are provisional pending review, and confirming one is a new entry, as a reversal is).
 *
 * review_status on book_glossary_exclusion and book_glossary_entry: 'provisional' (the default, so
 * every existing row reads provisional) or 'confirmed'. The two values are owned by
 * tools/lib/review-status.cjs; they are written out here because a migration's DDL must not move
 * once it has run anywhere, and migration062.test.js checks the CHECK admits exactly the owner's
 * values.
 *
 * book_glossary_review: the append-only record of each status change, written with the column in one
 * transaction by bookGlossaryLayer.setReviewStatus. target/target_id name the row (an exclusion's id,
 * an entry's concept id; both AUTOINCREMENT, so never reused) and english/concept_id say what it was,
 * so a review row still reads after its target is removed.
 *
 * A confirmation is NOT a book_glossary_change row: the export holds on MAX(id) of that table
 * (lastLayerChangeId), and a confirmation changes no exported term; recording it there would also
 * need the action CHECK widened, which in SQLite means rebuilding the table.
 *
 * Writes no row and renumbers nothing; no FOREIGN KEY, as in 058. Each ADD COLUMN is guarded on the
 * table's columns and everything runs in ONE transaction, so a second start changes nothing and a
 * failure leaves the prior state. When 058's tables are absent it applies nothing.
 *
 * Never throws (CLAUDE.md § Tech Stack, migration 048): migrationRunner calls up() on every start,
 * and a throw would stop the server booting. /api/health's checks.schema reports a failure.
 */
const COLUMN =
  "review_status TEXT NOT NULL DEFAULT 'provisional' CHECK (review_status IN ('provisional','confirmed'))";
const TABLES = ['book_glossary_exclusion', 'book_glossary_entry'];

function migrate(db) {
  db.transaction(() => {
    const present = (t) =>
      db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
    const missing = TABLES.filter((t) => !present(t));
    if (missing.length > 0) {
      throw new Error(`migration 058's table(s) ${missing.join(', ')} are absent`);
    }
    for (const t of TABLES) {
      const cols = db.pragma(`table_info("${t}")`).map((c) => c.name);
      if (!cols.includes('review_status')) db.exec(`ALTER TABLE ${t} ADD COLUMN ${COLUMN}`);
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS book_glossary_review (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        book_id INTEGER NOT NULL,
        target TEXT NOT NULL CHECK (target IN ('exclusion','entry')),
        target_id INTEGER NOT NULL,
        english TEXT NOT NULL,
        concept_id INTEGER NOT NULL,
        before TEXT NOT NULL CHECK (before IN ('provisional','confirmed')),
        after TEXT NOT NULL CHECK (after IN ('provisional','confirmed')),
        at TEXT NOT NULL, by TEXT NOT NULL,
        reason TEXT NOT NULL, source TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_book_glossary_review_book ON book_glossary_review(book_id, id);
    `);
  })();
}

module.exports = {
  name: '062-book-glossary-review-status',
  up(db) {
    try {
      migrate(db);
    } catch (err) {
      console.warn(
        `[062] MIGRATION COULD NOT COMPLETE — ${err.code || err.name}: ${err.message}. NOTHING WAS APPLIED: ` +
          'the two review_status columns, the book_glossary_review table and its index are added in one ' +
          'transaction, rolled back on failure. While they are missing, no layer row can be confirmed and ' +
          '/api/health reports checks.schema not ok. It re-attempts on every server start. NOT THROWN ' +
          'ON PURPOSE: throwing here would stop this server starting at all.'
      );
    }
  },
};

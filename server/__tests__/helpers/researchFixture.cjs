// server/__tests__/helpers/researchFixture.cjs
/**
 * Fixtures for the research-capture tests (G1.2 PR3, Task 11; Tasks 12 and 31 reuse them).
 *
 * Require this file only AFTER the test file has set SESSIONS_DB_PATH (in a mkdtemp directory)
 * and JWT_SECRET: userService fixes its database path when it loads, and the flag snapshot loads
 * auth.js, which throws at load without a secret. The research file derives from SESSIONS_DB_PATH
 * (lib/researchDbPath), so nothing here touches pipeline-output/.
 *
 * APPROVED is a test text. Only a test lists it, through researchConsentText._setTestApprovedTexts;
 * this file never calls that seam (Task 4's guard), so the consent gate stays inert until it does.
 *
 * Plain CJS so ESM vitest files can load it via createRequire.
 */
const crypto = require('crypto');
const Database = require('better-sqlite3');
const userService = require('../../services/userService');
const researchConsent = require('../../services/researchConsent');
const servedVersions = require('../../services/servedVersions');
const { resolveResearchDbPath } = require('../../lib/researchDbPath');
const { sha256Text } = require('../../lib/servedText');

const APPROVED = Object.freeze([
  Object.freeze({ version: 'prufa-1', sha256: sha256Text('prufutexti 1') }),
]);

/** @returns {number} the new users.id */
function makeUser(providerId, role = 'editor') {
  return userService.createUser({
    providerId,
    providerUsername: providerId,
    displayName: providerId,
    email: `${providerId}@example.test`,
    role,
  }).id;
}

const decide = (decision) => (userId) =>
  researchConsent.recordDecision({ userId, decision, text: APPROVED[0], nowMs: Date.now() })
    .intervalId;

/** @returns {number} the id of the interval the consent started (or renewed) */
const consent = decide('consented');
/** @returns {null} a decline starts no interval */
const decline = decide('declined');

let fixtureVersion = null;

/** A real served version of m98001:para:a, minted once per test file. @returns {number} its id */
function mintFixtureVersion() {
  if (fixtureVersion === null) {
    fixtureVersion = servedVersions.mintVersions(researchConsent.getSessionsDb(), [
      servedVersions.buildVersionRow({
        book: 'efnafraedi-2e',
        chapter: 1,
        moduleId: 'm98001',
        segmentId: 'm98001:para:a',
        occurrence: 0,
        en: 'EN a',
        is: 'IS a',
        layer: 'mt-output',
      }),
    ])[0];
  }
  return fixtureVersion;
}

/**
 * A consenting editor's save, as an emitter would hand it to record(). It mints the served
 * version itself, so any caller gets one that exists. The default clientActionId is the first
 * case's; every later writing call passes its own.
 */
function saveEvent(over = {}) {
  const servedVersionId = mintFixtureVersion();
  return {
    actorProviderId: 'p-ed1',
    eventType: 'edit-save',
    book: 'efnafraedi-2e',
    chapter: 1,
    moduleId: 'm98001',
    segmentId: 'm98001:para:a',
    occurrence: 0,
    servedVersionId,
    editingKind: 'segment_edit',
    editingId: 41,
    editingContentSha256: sha256Text('IS a breytt'),
    origin: 'editor-save',
    content: { text: 'IS a breytt', note: 'SENTINEL-NOTE frá Jóni', category: 'terminology' },
    before: null,
    detail: { displayed: { editId: null, sha256: null } },
    items: [
      {
        itemType: 'term-insert',
        source: 'termbase',
        clientTimeMs: 1000,
        detail: { term: 'hugtak' },
        claim: 'unverified',
      },
    ],
    clientActionId: 'act-1',
    clientActionTime: 1_700_000_000_000,
    replayed: false,
    sessionId: null,
    ...over,
  };
}

/** A NEW readonly, safe-integer handle on the research file; the caller closes it. */
function readResearch() {
  const db = new Database(resolveResearchDbPath().researchPath, {
    readonly: true,
    fileMustExist: true,
  });
  db.defaultSafeIntegers(true);
  return db;
}

/** @returns {object[]} every loss row, in insertion order */
function losses() {
  return researchConsent
    .getSessionsDb()
    .prepare('SELECT * FROM research_capture_losses ORDER BY rowid')
    .all();
}

/** Another editor's (or the actor's own) editing row, raw (decision 65). @returns {number} its id */
function seedEdit({
  editorId,
  moduleId = 'm98001',
  segmentId,
  text,
  status = 'pending',
  appliedAt = null,
}) {
  const res = researchConsent
    .getSessionsDb()
    .prepare(
      `INSERT INTO segment_edits (book, chapter, module_id, segment_id, original_content,
         edited_content, status, editor_id, editor_username, applied_at)
       VALUES ('efnafraedi-2e', 1, ?, ?, 'IS a', ?, ?, ?, ?, ?)`
    )
    .run(moduleId, segmentId, text, status, editorId, editorId, appliedAt);
  return Number(res.lastInsertRowid);
}

/**
 * Empties every research table, children before parents: the foreign keys are live (CLAUDE.md § Tech Stack), so
 * editor_keys can go only after every row that references it (spec §7.10).
 * @param {import('better-sqlite3').Database} db a write handle on the research file
 */
function wipeResearchRows(db) {
  db.exec(
    `DELETE FROM research_ticks; DELETE FROM research_session_ends; DELETE FROM research_sessions;
     DELETE FROM research_event_items; DELETE FROM research_events; DELETE FROM editor_keys;`
  );
}

/** A fixed 32-hex session id for a tag, so one key's sessions never collide with another's. */
const sessionIdFor = (tag) => crypto.createHash('sha256').update(tag).digest('hex').slice(0, 32);

/**
 * Plants two tick sessions under `key` by SQL, foreign keys on (so the key row must exist): two tick records each,
 * and an end for the first session. Each record's segment_id is SENTINEL-TICK-<tag>-<session>-<seq>, so a byte check
 * can aim at tick-table content rather than at the key, which editor_keys and the events also hold.
 * @returns {{ sessionIds: string[], sentinels: string[] }}
 */
function plantTicks(key, tag) {
  const db = new Database(resolveResearchDbPath().researchPath, { timeout: 1000 });
  const sessionIds = [1, 2].map((n) => sessionIdFor(`${tag}-${n}`));
  const sentinels = [];
  try {
    const session = db.prepare(
      `INSERT INTO research_sessions (session_id, editor_key, page, book, issued_ms)
       VALUES (?, ?, 'segment-editor', 'efnafraedi-2e', 1700000000000)`
    );
    const tick = db.prepare(
      `INSERT INTO research_ticks (session_id, seq, editor_key, kind, mode, book, chapter, module_id, segment_id,
         dur_ms, wall_ms, server_time_ms)
       VALUES (?, ?, ?, 'tick', 'editing', 'efnafraedi-2e', 1, 'm98001', ?, 1000, ?, 1700000000500)`
    );
    db.transaction(() => {
      sessionIds.forEach((sid, i) => {
        session.run(sid, key);
        for (const seq of [1, 2]) {
          const sentinel = `SENTINEL-TICK-${tag}-${i + 1}-${seq}`;
          sentinels.push(sentinel);
          tick.run(sid, seq, key, sentinel, 1700000000000 + seq);
        }
      });
      db.prepare(
        `INSERT INTO research_session_ends (session_id, editor_key, final_seq, recorded_ms)
         VALUES (?, ?, 2, 1700000000900)`
      ).run(sessionIds[0], key);
    })();
  } finally {
    db.close();
  }
  return { sessionIds, sentinels };
}

/** @returns {{ sessions: object[], ends: object[], ticks: object[] }} the key's tick-side rows, ordered */
function tickRows(key) {
  const db = readResearch();
  try {
    return {
      sessions: db
        .prepare('SELECT * FROM research_sessions WHERE editor_key = ? ORDER BY session_id')
        .all(key),
      ends: db
        .prepare('SELECT * FROM research_session_ends WHERE editor_key = ? ORDER BY session_id')
        .all(key),
      ticks: db
        .prepare('SELECT * FROM research_ticks WHERE editor_key = ? ORDER BY session_id, seq')
        .all(key),
    };
  } finally {
    db.close();
  }
}

/** The shape plantTicks leaves for one key, as counts: a control that the rows exist before a deletion. */
const PLANTED_COUNTS = Object.freeze({ sessions: 2, ends: 1, ticks: 4 });
const countsOf = (rows) => ({
  sessions: rows.sessions.length,
  ends: rows.ends.length,
  ticks: rows.ticks.length,
});
const NO_TICK_ROWS = Object.freeze({ sessions: [], ends: [], ticks: [] });

/**
 * Tables of the research file that hold no research rows, each with the decision that keeps it out of
 * researchTables(). A table a later schema step adds lands in researchTables() unless it is named here, so leaving a
 * table out of the deletion lists is always a written decision, never an omission.
 */
const NOT_RESEARCH_ROW_TABLES = Object.freeze({
  withdrawal_ledger:
    'a copy of a consent fact, not research data (§C252 design §5.8): withdrawal and retention leave it, and ' +
    'research-withdrawal.js empties it once CONSENT_RECORDS takes effect',
});

/**
 * Every table the research file holds research rows in, read from sqlite_master (not a hand-written list), so a
 * table a later schema step adds is in it unless NOT_RESEARCH_ROW_TABLES names it. The deletion code keeps its own
 * hand-written lists; a test built on this one is what checks them against the schema.
 * @returns {string[]} table names, sorted
 */
function researchTables() {
  const db = readResearch();
  try {
    return db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .pluck()
      .all()
      .filter((t) => !Object.hasOwn(NOT_RESEARCH_ROW_TABLES, t));
  } finally {
    db.close();
  }
}

/**
 * The rows of every research table that belong to `key`: by the table's own editor_key column, or, for
 * research_event_items, which has none, by its event's. A table with neither throws, so a table added later must be
 * given an owner here before a deletion test can pass.
 * @returns {Record<string, object[]>} table name to its rows for the key, ordered by rowid
 */
function rowsOfKey(key) {
  const db = readResearch();
  try {
    const out = {};
    for (const table of researchTables()) {
      const cols = db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .map((c) => c.name);
      if (cols.includes('editor_key')) {
        out[table] = db
          .prepare(`SELECT * FROM ${table} WHERE editor_key = ? ORDER BY rowid`)
          .all(key);
      } else if (table === 'research_event_items') {
        out[table] = db
          .prepare(
            `SELECT * FROM research_event_items WHERE event_id IN
               (SELECT id FROM research_events WHERE editor_key = ?) ORDER BY rowid`
          )
          .all(key);
      } else {
        throw new Error(`rowsOfKey: no owner known for research table ${table}`);
      }
    }
    return out;
  } finally {
    db.close();
  }
}

/** @returns {Record<string, number>} every research table's total row count */
function researchTableCounts() {
  const db = readResearch();
  try {
    return Object.fromEntries(
      researchTables().map((t) => [
        t,
        Number(db.prepare(`SELECT COUNT(*) FROM ${t}`).pluck().get()),
      ])
    );
  } finally {
    db.close();
  }
}

module.exports = {
  APPROVED,
  makeUser,
  consent,
  decline,
  mintFixtureVersion,
  saveEvent,
  readResearch,
  losses,
  seedEdit,
  wipeResearchRows,
  plantTicks,
  tickRows,
  countsOf,
  PLANTED_COUNTS,
  NO_TICK_ROWS,
  researchTables,
  rowsOfKey,
  researchTableCounts,
  NOT_RESEARCH_ROW_TABLES,
};

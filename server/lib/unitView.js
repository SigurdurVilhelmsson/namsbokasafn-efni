/**
 * unitView — the row data of one unit, from one place (G1.21; spec §5, §6).
 *
 * The unit GET (`GET /:book/:chapter/:moduleId`) builds its rows here, for the whole unit. A write
 * action builds the rows it touched here (`buildUnitView`), so its response can update those rows
 * in place instead of the client reloading the unit.
 *
 * TWO PARTS, BECAUSE OF THE OPENING. The GET records a study unit's opening (`openOnServe`) and
 * then emits `module-opened`; between that commit and the response only steps that cannot throw
 * may run, so a serve that answers 500 never leaves an opening behind. So the GET calls
 * `buildUnitRows` (database reads, which can throw) BEFORE the opening, and
 * `buildUnitSuggestions` (which never throws, and needs the opening) after it. `buildUnitView`
 * is the two in a row, for callers that record no opening.
 *
 * NO SERVE STEP RUNS HERE: no `recordServe` (no served version is minted), no `openOnServe` (no
 * opening is recorded), no `module-opened` event, no Fable flags. Those belong to a serve, and an
 * action is not one. Suggestions still need each segment's `occurrence` and `baseSha256`; without
 * the GET's served segments the builder parses the unit read-only and runs the pure
 * `annotateServed`, discarding the rows it returns.
 *
 * The edit, stats, acceptance and other-pending code is the GET's own, moved here unchanged apart
 * from two additions: the filter to the covered ids, and each edit's `approvable` flag.
 */
const segmentParser = require('../services/segmentParser');
const segmentEditor = require('../services/segmentEditorService');
const acceptanceService = require('../services/acceptanceService');
const servedVersions = require('../services/servedVersions');
const suggestionView = require('../services/suggestionView');
const { isHeadEditorForBook, ROLES } = require('../middleware/requireRole');
const { isEditorWritableBook } = require('./editorScope');
const { refusesSelfApproval, isSameAuthor } = require('./reviewPolicy');
const { sha256Text } = require('./servedText');
const { isNewer } = require('./editRecency');
const log = require('./logger');

/**
 * Whether `viewer` may approve `edit` (spec §6): it is pending, the viewer is a head editor of the
 * book (or an admin), the book is open to editors (admins write to any book), and the book's
 * self-approval rule does not refuse the viewer as the edit's author. The approve routes refuse on
 * these predicates too, so the flag never offers a ✓ the route would refuse for who the viewer is;
 * they also refuse on what the flag does not check: text that changed after the viewer saw it
 * (REVIEW_TEXT_CHANGED) and an edit that a newer approved edit outranks (SUPERSEDED_BY_NEWER).
 *
 * @param {{ status: string, editor_id: string|number }} edit a segment_edits row
 * @param {{ id: string|number, role: string, books?: string[] }} viewer req.user
 * @param {string} book
 * @returns {boolean}
 */
function isApprovable(edit, viewer, book) {
  return (
    edit.status === 'pending' &&
    isHeadEditorForBook(viewer, book) &&
    (viewer.role === ROLES.ADMIN || isEditorWritableBook(book)) &&
    !(refusesSelfApproval(book) && isSameAuthor(edit.editor_id, viewer.id))
  );
}

/** The covered ids as a Set, or null for the whole unit; throws on anything else. */
function coveredIds(segmentIds) {
  if (segmentIds !== null && !Array.isArray(segmentIds)) {
    throw new TypeError('unitView: segmentIds must be an array of ids, or null for the unit');
  }
  return segmentIds === null ? null : new Set(segmentIds);
}

/**
 * The row data that comes from the database: edits, acceptances, stats and other editors' pending
 * segments. The unit GET calls it before the opening's commit (see the header).
 *
 * `segmentIds: null` is the whole unit: `edits` then holds every segment id the module's edit rows
 * carry, a segment the module no longer serves included, as the GET has always sent them. An array
 * covers those ids only, and a covered id absent from `edits` or `acceptances` has none. `stats`
 * and `otherPendingSegments` are always the whole unit's.
 *
 * `editRows` is the module's edit rows as the caller already read them
 * (`segmentEditor.getModuleEdits(book, moduleId)`, unfiltered); omitted, they are read here.
 *
 * Throws on a damaged database.
 *
 * @param {{ book: string, chapter: number|string, moduleId: string, segmentIds: string[]|null,
 *   viewer: object, editRows?: object[] }} input
 * @returns {{ edits: Object<string, object[]>, acceptances: Object<string, object>, stats: object,
 *   otherPendingSegments: string[] }}
 */
function buildUnitRows({ book, chapter, moduleId, segmentIds, viewer, editRows }) {
  const chapterNum = Number(chapter);
  const covered = coveredIds(segmentIds);
  const inScope = (id) => covered === null || covered.has(id);

  // Build edit lookup by segmentId for quick access. The pane pre-fills
  // from edits[0] ("latestEdit"), so each segment's array is ordered by the
  // canonical recency comparator (same rule preview/apply pick winners
  // with) — newest first, id breaking a same-second tie. Without the id
  // tiebreak a same-second tie could pre-fill the losing edit while
  // preview/apply publish the winner. NOTE: unlike buildEffectiveSegments,
  // no status filter here — every status must still reach edits[0] (the
  // frontend branches on rejected/discuss/superseded to show reopen/re-edit
  // affordances).
  const editsBySegment = {};
  for (const edit of editRows || segmentEditor.getModuleEdits(book, moduleId)) {
    if (!inScope(edit.segment_id)) continue;
    if (!editsBySegment[edit.segment_id]) {
      editsBySegment[edit.segment_id] = [];
    }
    // contentSha256 (spec §5.4 step 6): the hash of the row's text, computed here and never
    // stored. The client echoes it as displayedEditSha256 when it saves over this row.
    // approvable (G1.21 spec §6): drawn from the server, never inferred from the role.
    editsBySegment[edit.segment_id].push({
      ...edit,
      contentSha256: sha256Text(edit.edited_content),
      approvable: isApprovable(edit, viewer, book),
    });
  }
  for (const segId of Object.keys(editsBySegment)) {
    editsBySegment[segId].sort((a, b) => (isNewer(a, b) ? -1 : isNewer(b, a) ? 1 : 0));
  }

  // Get stats — this chapter's rows (they gate the submit button, §C209)
  const stats = segmentEditor.getModuleStats(book, moduleId, chapterNum);

  // Active MT acceptances keyed by segmentId (item 20b)
  const acceptances = {};
  for (const a of acceptanceService.getModuleAcceptances(book, moduleId)) {
    if (inScope(a.segment_id)) acceptances[a.segment_id] = a;
  }

  // Identify segments with pending edits from OTHER editors (cross-editor awareness)
  const currentUserId = viewer?.id;
  const otherEdits = segmentEditor
    .getModuleEdits(book, moduleId, 'pending')
    .filter((e) => String(e.editor_id) !== String(currentUserId));
  const otherPendingSegments = [...new Set(otherEdits.map((e) => e.segment_id))];

  return { edits: editsBySegment, acceptances, stats, otherPendingSegments };
}

/**
 * G1.23 (spec §5.4 step 5, index decision 7): the offered term-suggestion groups per covered
 * segment, from the served segments (carrying `occurrence` and `baseSha256`) and `editsBySegment`
 * as `buildUnitRows` built it. Only a segment with a group or a tag gets an entry.
 *
 * NEVER THROWS: the unit GET runs it after the opening's commit. offeredForModule already catches
 * everything; anything else that fails here also gives no suggestions, as offeredForModule does.
 * Returns no time.
 *
 * @param {import('better-sqlite3').Database} conn sessions.db
 * @param {{ book: string, chapter: number|string, moduleId: string, segmentIds: string[]|null,
 *   segments: object[], editsBySegment: Object<string, object[]> }} input
 * @returns {Object<string, { groups: object[], tagged: object[] }>}
 */
function buildUnitSuggestions(
  conn,
  { book, chapter, moduleId, segmentIds, segments, editsBySegment }
) {
  try {
    const covered = coveredIds(segmentIds);
    const offered = suggestionView.offeredForModule(conn, {
      book,
      chapter: Number(chapter),
      moduleId,
      segments: covered === null ? segments : segments.filter((s) => covered.has(s.segmentId)),
      editsBySegment,
    });
    const suggestions = {};
    for (const [segId, o] of offered) suggestions[segId] = o;
    return suggestions;
  } catch (err) {
    log.warn(
      { book, chapter, moduleId, reason: (err && (err.code || err.name)) || 'error' },
      'unit suggestions failed; no suggestions for these segments'
    );
    return {};
  }
}

/**
 * The rows of one unit, or of the segments an action touched: `buildUnitRows` then
 * `buildUnitSuggestions`, for a caller that records no opening (an action's response). A covered
 * id absent from `edits`, `acceptances` or `suggestions` has none.
 *
 * `segments` is served segments already carrying `occurrence` and `baseSha256`; omitted, the unit
 * is parsed read-only and annotated here. Occurrences are counted over the whole unit, then the
 * covered ids are kept.
 *
 * Throws what the loader throws (an unknown module, FABLE_LAYER_MISSING) and on a damaged database.
 *
 * @param {import('better-sqlite3').Database} conn sessions.db (the suggestion view reads on it)
 * @param {{ book: string, chapter: number|string, moduleId: string, segmentIds: string[]|null,
 *   viewer: object, segments?: object[] }} input
 * @returns {{ book: string, chapter: number, moduleId: string, segmentIds: string[]|null,
 *   edits: Object<string, object[]>, acceptances: Object<string, object>,
 *   suggestions: Object<string, { groups: object[], tagged: object[] }>, stats: object,
 *   otherPendingSegments: string[] }}
 */
function buildUnitView(conn, { book, chapter, moduleId, segmentIds, viewer, segments }) {
  const covered = coveredIds(segmentIds);
  const chapterNum = Number(chapter);

  let served = segments;
  if (!served) {
    const data = segmentParser.loadModuleForEditing(book, chapterNum, moduleId);
    servedVersions.annotateServed(data, { book, chapter: chapterNum, moduleId });
    served = data.segments;
  }

  const rows = buildUnitRows({ book, chapter: chapterNum, moduleId, segmentIds, viewer });
  const suggestions = buildUnitSuggestions(conn, {
    book,
    chapter: chapterNum,
    moduleId,
    segmentIds,
    segments: served,
    editsBySegment: rows.edits,
  });

  return {
    book,
    chapter: chapterNum,
    moduleId,
    segmentIds: covered === null ? null : [...covered],
    edits: rows.edits,
    acceptances: rows.acceptances,
    suggestions,
    stats: rows.stats,
    otherPendingSegments: rows.otherPendingSegments,
  };
}

module.exports = { buildUnitView, buildUnitRows, buildUnitSuggestions, isApprovable };

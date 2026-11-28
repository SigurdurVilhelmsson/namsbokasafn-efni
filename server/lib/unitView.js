/**
 * unitView — the row data of one unit, from one place (G1.21; spec §5, §6).
 *
 * The unit GET (`GET /:book/:chapter/:moduleId`) builds its rows here, for the whole unit, after
 * its serve steps. A write action builds the rows it touched here, so its response can update
 * those rows in place instead of the client reloading the unit.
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

/**
 * Whether `viewer` may approve `edit` (spec §6): it is pending, the viewer is a head editor of the
 * book (or an admin), the book is open to editors (admins write to any book), and the book's
 * self-approval rule does not refuse the viewer as the edit's author. The approve route refuses on
 * the same predicates, so the flag and the refusal cannot disagree.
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

/**
 * The rows of one unit, or of the segments an action touched.
 *
 * `segmentIds: null` is the whole unit: `edits` then holds every segment id the module's edit rows
 * carry, a segment the module no longer serves included, as the GET has always sent them. An array
 * covers those ids only, and a covered id absent from `edits`, `acceptances` or `suggestions` has
 * none. `stats` and `otherPendingSegments` are always the whole unit's.
 *
 * `segments` is the GET's served segments (already carrying `occurrence` and `baseSha256`); omitted,
 * the unit is parsed read-only and annotated here. Occurrences are counted over the whole unit,
 * then the covered ids are kept.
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
  if (segmentIds !== null && !Array.isArray(segmentIds)) {
    throw new TypeError('buildUnitView: segmentIds must be an array of ids, or null for the unit');
  }
  const chapterNum = Number(chapter);
  const covered = segmentIds === null ? null : new Set(segmentIds);
  const inScope = (id) => covered === null || covered.has(id);

  let served = segments;
  if (!served) {
    const data = segmentParser.loadModuleForEditing(book, chapterNum, moduleId);
    servedVersions.annotateServed(data, { book, chapter: chapterNum, moduleId });
    served = data.segments;
  }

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
  for (const edit of segmentEditor.getModuleEdits(book, moduleId)) {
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

  // G1.23 (spec §5.4 step 5, index decision 7): the offered term-suggestion groups per segment,
  // from the served segments and the edit rows above. Only a segment with a group or a tag gets an
  // entry. offeredForModule never throws and returns no time.
  const offered = suggestionView.offeredForModule(conn, {
    book,
    chapter: chapterNum,
    moduleId,
    segments: covered === null ? served : served.filter((s) => covered.has(s.segmentId)),
    editsBySegment,
  });
  const suggestions = {};
  for (const [segId, o] of offered) suggestions[segId] = o;

  return {
    book,
    chapter: chapterNum,
    moduleId,
    segmentIds: covered === null ? null : [...covered],
    edits: editsBySegment,
    acceptances,
    suggestions,
    stats,
    otherPendingSegments,
  };
}

module.exports = { buildUnitView, isApprovable };

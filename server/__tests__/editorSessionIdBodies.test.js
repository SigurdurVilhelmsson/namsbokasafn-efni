// server/__tests__/editorSessionIdBodies.test.js — the two pages and the tick client (B1 spec §7.3, §7.7, §7.8; plan Task 13)
/**
 * 1. A source pin: the bodies of the save, the MT acceptance, the review actions (approve, reject, discuss), the
 *    unit approval and the propagation carry the tick session id (§7.7), through one helper. A planted mutant shows
 *    the pin names an unwrapped site.
 * 2. The helper's value rule (segmentSaveState.withSessionId): the key is absent unless the page has a tick client
 *    that names a session. saveRetry.js is shared with the Pass 2 editor, which loads no tick client, so the field
 *    stays optional there (served-version design §5.18).
 * 3. The segment editor's tick context (segmentSaveState.tickContext): the row attributes the page writes, read back
 *    by the page's own reader, assembled as activity-ticks.js assembles a record, pass the real
 *    researchTicks.validateRecord, which drops a WHOLE record whose field has the wrong type.
 * 4. The wiring: where each page starts ticking, where the segment editor stops (leaving the unit, changing book),
 *    and the order the scripts load in.
 *
 * The behaviour in a browser (the line, the ticks, a save's body, the beacon at pagehide) is
 * server/e2e/activity-ticks.spec.js.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Never let anything here open a real handle under pipeline-output/ (as activityTicks.test.js).
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'editor-session-id-'));
process.env.SESSIONS_DB_PATH = path.join(tmpRoot, 'sessions.db');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-editor-session-id';

const researchTicks = require('../services/researchTicks');
const { B1_PARAMS } = require('../lib/b1Params');
const S = require('../public/js/segment-save-state');

const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (...p) => fs.readFileSync(path.join(serverDir, ...p), 'utf8');
const editorSrc = read('public', 'js', 'segment-editor.js');
const glossarySrc = read('public', 'js', 'book-glossary.js');

const SESSION = '0123456789abcdef0123456789abcdef';

/** The text from `function name(` to the next top-level `function next(`. */
function fnBody(src, name, next) {
  const start = src.indexOf(`function ${name}(`);
  const end = src.indexOf(`function ${next}(`, start);
  if (start < 0 || end <= start) throw new Error(`fnBody: ${name} … ${next} not found`);
  return src.slice(start, end);
}

/** Whitespace removed, and the trailing commas prettier adds before a closing bracket. */
const squash = (s) => s.replace(/\s+/g, '').replace(/,([}\])])/g, '$1');

/**
 * The five acts of §7.7, each by the function that sends it, the function after it in the file, and the endpoint
 * its URL names. The review actions share reviewEdit's one request (`/edit/${editId}/${action}`).
 */
const ACTS = [
  { act: 'save', fn: 'saveEdit', next: 'latestEditIdForSegment', url: '/edit`' },
  { act: 'MT acceptance', fn: 'acceptSegment', next: 'acceptSegmentAndAdvance', url: '/accept`' },
  {
    act: 'review (approve, reject, discuss)',
    fn: 'reviewEdit',
    next: 'findEditById',
    url: '/edit/${editId}/${action}`',
  },
  {
    act: 'unit approval',
    fn: 'approveShownEdits',
    next: 'cursorToNextApprovable',
    url: '/approve-edits`',
  },
  { act: 'propagation', fn: 'propagateSegment', next: 'reviewEdit', url: '/propagate`' },
];

/**
 * The acts whose request body is not wrapped in withTickSession. Each act's function must name its endpoint and
 * send at least one body; every `body: JSON.stringify(` in it must be `body: JSON.stringify(withTickSession(`.
 */
function unwrappedActs(src) {
  return ACTS.filter(({ fn, next, url }) => {
    const body = fnBody(src, fn, next);
    if (!body.includes(url)) return true;
    const flat = squash(body);
    const sent = flat.split('body:JSON.stringify(').length - 1;
    const wrapped = flat.split('body:JSON.stringify(withTickSession(').length - 1;
    return sent === 0 || wrapped !== sent;
  }).map(({ act }) => act);
}

describe('the acts of §7.7 send the tick session id', () => {
  it('every act body goes through withTickSession', () => {
    expect(unwrappedActs(editorSrc)).toEqual([]);
  });

  it('control: an act sent without it is named', () => {
    const mutant = editorSrc.replace(
      'withTickSession({ segmentId, editedContent, category: category || undefined })',
      '({ segmentId, editedContent, category: category || undefined })'
    );
    expect(mutant).not.toBe(editorSrc); // the anchor exists
    expect(unwrappedActs(mutant)).toEqual(['propagation']);
  });

  it('withTickSession hands the body to segmentSaveState.withSessionId with the page tick client', () => {
    const helper = squash(fnBody(editorSrc, 'withTickSession', 'tickContext'));
    expect(helper).toContain('returnsegmentSaveState.withSessionId(body,window.ActivityTicks);');
    // A cached segment-save-state.js without the helper sends the body as it is, never a TypeError into the act.
    expect(helper).toContain("if(typeofsegmentSaveState.withSessionId!=='function')returnbody;");
  });

  it('the unit approval still builds exactly { items } (ruling P14) before the id is added', () => {
    const send = fnBody(editorSrc, 'approveShownEdits', 'cursorToNextApprovable');
    expect(send).toContain(
      'const requestBody = unitRows.unitApprovalBody(items, reviewedEditSha256For);'
    );
    expect(squash(send)).toContain('body:JSON.stringify(withTickSession(requestBody))');
  });
});

describe('segmentSaveState.withSessionId: the key only when a tick session is named (§7.7)', () => {
  const body = { segmentId: 's1', editedContent: 'x' };
  const ticks = (value) => ({ sessionId: () => value });

  it('adds the id the tick client names', () => {
    expect(S.withSessionId(body, ticks(SESSION))).toEqual({ ...body, sessionId: SESSION });
  });

  it('leaves the body as it is on a page with no tick client (the Pass 2 editor)', () => {
    expect(Object.keys(S.withSessionId(body, undefined))).toEqual(['segmentId', 'editedContent']);
  });

  it('leaves the key out while no session is capturing', () => {
    expect('sessionId' in S.withSessionId(body, ticks(null))).toBe(false);
  });

  it('leaves the key out for an empty or non-string id', () => {
    expect('sessionId' in S.withSessionId(body, ticks(''))).toBe(false);
    expect('sessionId' in S.withSessionId(body, ticks(42))).toBe(false);
  });

  it('never throws into the act: a throwing tick client leaves the body as it is', () => {
    const throwing = {
      sessionId() {
        throw new Error('x');
      },
    };
    expect(S.withSessionId(body, throwing)).toEqual(body);
  });

  it("never changes the caller's object", () => {
    const own = { items: [] };
    S.withSessionId(own, ticks(SESSION));
    expect(Object.keys(own)).toEqual(['items']);
  });
});

describe("the segment editor's tick context passes researchTicks.validateRecord (§7.3, §7.4)", () => {
  const ctx = { page: 'segment-editor', tickMs: B1_PARAMS.TICK_MS };

  /** A row as the page draws it (rowDataAttributes) and reads it (readRowValues). */
  function rowOf(seg) {
    const attrs = S.rowDataAttributes(seg, null, 0);
    return S.readRowValues({ getAttribute: (n) => (n in attrs ? attrs[n] : null) });
  }

  /** A tick record as activity-ticks.js assembles one (its enqueue, with its context() null mapping). */
  function record(c) {
    const field = (v) => (v === undefined || v === null || v === '' ? null : v);
    return {
      seq: 1,
      kind: 'tick',
      durMs: B1_PARAMS.TICK_MS,
      idleMs: 0,
      acts: 1,
      awayMs: null,
      sameSegment: null,
      modal: null,
      chapter: field(c.chapter),
      moduleId: field(c.moduleId),
      segmentId: field(c.segmentId),
      occurrence: field(c.occurrence),
      wallMs: 1764400000000,
    };
  }

  const SEG = { segmentId: 'm68664:para:fs-idm1', is: 'Texti', occurrence: 2 };

  const CASES = [
    [
      'a unit open, a row with an occurrence',
      { unitOpen: true, chapter: 3, moduleId: 'm68664', row: rowOf(SEG) },
    ],
    [
      'a unit open, a row with no occurrence',
      {
        unitOpen: true,
        chapter: 3,
        moduleId: 'm68664',
        row: rowOf({ ...SEG, occurrence: undefined }),
      },
    ],
    [
      'an appendix unit (chapter -1)',
      { unitOpen: true, chapter: -1, moduleId: 'm68664', row: rowOf(SEG) },
    ],
    [
      'a unit open, no pane and no cursor',
      { unitOpen: true, chapter: 3, moduleId: 'm68664', row: null },
    ],
    [
      'no unit open (after Back)',
      { unitOpen: false, chapter: 3, moduleId: 'm68664', row: rowOf(SEG) },
    ],
  ];

  it.each(CASES)('%s', (_, input) => {
    const r = record(S.tickContext(input));
    expect(researchTicks.validateRecord(r, ctx), JSON.stringify(r)).not.toBeNull();
  });

  it('carries the values, typed as the validator wants them', () => {
    expect(
      S.tickContext({ unitOpen: true, chapter: 3, moduleId: 'm68664', row: rowOf(SEG) })
    ).toEqual({ chapter: 3, moduleId: 'm68664', segmentId: SEG.segmentId, occurrence: 2 });
  });

  it('is all null while no unit is open: currentModuleId outlives leaveModule', () => {
    expect(
      S.tickContext({ unitOpen: false, chapter: 3, moduleId: 'm68664', row: rowOf(SEG) })
    ).toEqual({ chapter: null, moduleId: null, segmentId: null, occurrence: null });
  });

  it('sends a value of the wrong type as null, not as itself', () => {
    expect(
      S.tickContext({
        unitOpen: true,
        chapter: '3',
        moduleId: 7,
        row: { segmentId: '', occurrence: '2' },
      })
    ).toEqual({ chapter: null, moduleId: null, segmentId: null, occurrence: null });
  });

  it('control: the validator does drop a record whose chapter is a string', () => {
    const good = record(S.tickContext(CASES[0][1]));
    expect(researchTicks.validateRecord(good, ctx)).not.toBeNull();
    expect(researchTicks.validateRecord({ ...good, chapter: '3' }, ctx)).toBeNull();
  });
});

describe('the wiring (§7.3, §7.8)', () => {
  it('the segment editor starts ticking when a unit loads, with its own context', () => {
    const load = fnBody(editorSrc, 'loadModule', 'loadTermData');
    expect(load).toContain('startTicks();');
    const start = squash(fnBody(editorSrc, 'startTicks', 'withTickSession'));
    expect(start).toContain(
      "window.ActivityTicks.start({page:'segment-editor',book:currentBook,getContext:tickContext});"
    );
  });

  /**
   * The segment editor's sites that must end the tick session (§7.2, §7.8), as the names
   * of those that do not. leaveModule's text runs to the Back button's banner, so a call in the Back handler (which
   * calls leaveModule) does not count for it; the book change is the bookSelect change handler, up to the chapter
   * one. leaveModule must stop first: the final partial tick reads tickContext, which names nothing once the panes
   * are closed and moduleData is null. The book change stops only on a real switch, compared before currentBook
   * takes the new value: bookSelector.js re-dispatches `change`, with the value kept, whenever it repopulates.
   */
  function stopSitesMissing(src) {
    const slice = (from, to) => {
      const start = src.indexOf(from);
      const end = src.indexOf(to, start);
      if (start < 0 || end <= start) throw new Error(`slice: ${from} … ${to} not found`);
      return src.slice(start, end);
    };
    const leave = slice('function leaveModule(', '// BACK BUTTON');
    const bookChange = slice(
      "bookSelect.addEventListener('change'",
      "chapterSelect.addEventListener('change'"
    );
    const missing = [];
    const at = leave.indexOf('stopTicks();');
    if (at < 0) missing.push('leaveModule');
    else if (
      at > leave.indexOf("querySelectorAll('.edit-panel.active')") ||
      at > leave.indexOf('moduleData = null;')
    ) {
      missing.push('leaveModule, first');
    }
    if (!bookChange.includes('stopTicks();')) missing.push('book change');
    else if (
      !squash(bookChange).includes(
        'if(bookSelect.value!==currentBook)stopTicks();currentBook=bookSelect.value;'
      )
    ) {
      missing.push('book change, on a switch');
    }
    return missing;
  }

  it('the segment editor ends its session when it leaves the unit and when the book changes (§7.2, §7.8)', () => {
    expect(stopSitesMissing(editorSrc)).toEqual([]);
    const stop = squash(fnBody(editorSrc, 'stopTicks', 'withTickSession'));
    // Guarded: a page without the tick client, or a cached one older than stop(), does nothing.
    expect(stop).toContain(
      "if(!window.ActivityTicks||typeofwindow.ActivityTicks.stop!=='function')return;window.ActivityTicks.stop();"
    );
  });

  it('control: the stop pin names a site that does not stop, or stops after the unit is gone', () => {
    const leaveCall = /(function leaveModule\(\) \{[\s\S]*?)\n\s*stopTicks\(\);/;
    expect(editorSrc).toMatch(leaveCall);
    const noLeave = editorSrc.replace(leaveCall, '$1');
    expect(stopSitesMissing(noLeave)).toEqual(['leaveModule']);
    const late = noLeave.replace(
      '    moduleData = null;\n',
      '    moduleData = null;\n    stopTicks();\n'
    );
    expect(late).not.toBe(noLeave);
    expect(stopSitesMissing(late)).toEqual(['leaveModule, first']);
    const bookCall = 'if (bookSelect.value !== currentBook) stopTicks();';
    expect(editorSrc.split(bookCall)).toHaveLength(2);
    expect(stopSitesMissing(editorSrc.replace(bookCall, ''))).toEqual(['book change']);
    expect(stopSitesMissing(editorSrc.replace(bookCall, 'stopTicks();'))).toEqual([
      'book change, on a switch',
    ]);
  });

  it('the context is the open pane, else the cursor row, and nothing while no unit is open', () => {
    const c = squash(fnBody(editorSrc, 'tickContext', 'loadModule'));
    expect(c).toContain('.edit-panel.active');
    expect(c).toContain('tr.kbd-cursor');
    expect(c).toContain('unitOpen:!!moduleData');
    expect(c).toContain('segmentSaveState.tickContext(');
  });

  it('the book glossary page starts ticking for the selected book, again on a switch', () => {
    const select = squash(fnBody(glossarySrc, 'selectBook', 'renderHistory'));
    expect(select).toContain(
      "window.ActivityTicks.start({page:'book-glossary',book,getContext:()=>({})});"
    );
  });

  // The placeholder (value '') can be chosen again after a book: the page then shows no book, so the session for the
  // old one ends (§7.2), guarded as the segment editor's stopTicks is.
  const GLOSSARY_STOP =
    "if(window.ActivityTicks&&book){window.ActivityTicks.start({page:'book-glossary',book,getContext:()=>({})});}" +
    "elseif(window.ActivityTicks&&typeofwindow.ActivityTicks.stop==='function'){window.ActivityTicks.stop();}";
  const glossaryStops = (src) =>
    squash(fnBody(src, 'selectBook', 'renderHistory')).includes(GLOSSARY_STOP);

  it('the book glossary page ends its session when the placeholder is chosen', () => {
    expect(glossaryStops(glossarySrc)).toBe(true);
  });

  it('control: the stop pin names a page whose placeholder leaves the session running', () => {
    const branch =
      /\s*\} else if \(window\.ActivityTicks && typeof window\.ActivityTicks\.stop === 'function'\) \{\n\s*window\.ActivityTicks\.stop\(\);\n(\s*)\}/;
    expect(glossarySrc).toMatch(branch);
    expect(glossaryStops(glossarySrc.replace(branch, '\n$1}'))).toBe(false);
  });

  const scripts = (html) => [...html.matchAll(/<script src="\/js\/([^"]+)"/g)].map((m) => m[1]);

  it.each([
    ['segment-editor.html', 'segment-editor.js'],
    ['book-glossary.html', 'book-glossary.js'],
  ])('%s loads ui-strings.js, then activity-ticks.js, then %s', (view, page) => {
    const order = scripts(read('views', view));
    const at = (f) => order.indexOf(f);
    expect(at('ui-strings.js')).toBeGreaterThan(-1);
    expect(at('activity-ticks.js')).toBeGreaterThan(at('ui-strings.js'));
    expect(at(page)).toBeGreaterThan(at('activity-ticks.js'));
  });

  it('each page has one hidden consent line, in its place (§7.8)', () => {
    const editor = read('views', 'segment-editor.html');
    expect(editor.match(/id="research-capture-line"/g)).toHaveLength(1);
    expect(editor).toMatch(
      /id="save-status-bar"[\s\S]*?<\/div>\s*(?:<!--[\s\S]*?-->\s*)?<span id="research-capture-line" class="research-capture-line" hidden><\/span>/
    );
    const glossary = read('views', 'book-glossary.html');
    expect(glossary.match(/id="research-capture-line"/g)).toHaveLength(1);
    expect(glossary).toMatch(
      /<footer[^>]*>\s*<span id="research-capture-line" class="research-capture-line" hidden><\/span>\s*<\/footer>/
    );
  });
});

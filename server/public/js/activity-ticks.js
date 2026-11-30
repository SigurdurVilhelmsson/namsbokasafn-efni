/**
 * activity-ticks.js — the B1 tick client (spec §7.3, §7.4, §7.8; plan Task 11, calls 3–5).
 *
 * One global, `window.ActivityTicks`:
 *   start({ page, book, getContext })  Ask for a tick session for this page and book; when capture is on, show the
 *                                      consent line and tick. Again with the same page and book: keeps the session
 *                                      and takes the new getContext. With another page or book: ends the session
 *                                      (beacon with finalSeq) and asks for a new one. Only where the consent line
 *                                      can be shown (§7.8, B-6): with no #research-capture-line on the page, or no
 *                                      non-empty UI.research.captureLine, it asks for no session, ends one running
 *                                      as stop() does, and ticks nothing. The same check guards every later session
 *                                      request (a retry, a back-forward-cache restore) and every capture answer, and
 *                                      every tick: a line gone, detached or hidden while capturing ends the session
 *                                      as stop() does, except that the span since the last tick is not recorded.
 *   modal(purpose, fn)                 Run a native dialog (`fn`) and return its value; while capturing, push a
 *                                      partial tick for the present time before it, then one `modal` record with its
 *                                      duration. `purpose` is `propagation`, `review-note` or `other` (anything else
 *                                      is sent as `other`). Its close counts as activity, adding no act.
 *   sessionId()                        The current session id, or null, for request bodies (§7.7).
 *   stop()                             End the session as a book switch does (beacon with finalSeq, entry marked
 *                                      ended), hide the line, cancel a pending session request, and ask for nothing
 *                                      until the next start(): the page has left what it ticked for (§7.2, §7.8).
 *                                      With no session it changes nothing; a stopped client (a 401) stays stopped.
 *
 * getContext() returns { chapter, moduleId, segmentId, occurrence } on the segment editor and {} on the book glossary
 * page. The server drops a WHOLE record if a field has the wrong type (researchTicks.validateRecord), so chapter and
 * occurrence must be integers and moduleId and segmentId non-empty strings. An absent or empty field is sent as null.
 *
 * States: idle → requesting → capturing, or waiting (asking again every retryMs while visible; before any answer
 * has given retryMs, at the 1st, 2nd, 4th, 8th, … activity after the failure or at a return to visible), or stopped (a 401). A capturing session ends at
 * pagehide or a book switch, at stop() (back to idle), at an ingest's { capture: false } (back to waiting) and at a
 * 401 (stopped). A back-forward-cache restore asks for a new session, unless stop() came first.
 *
 * - Every limit comes from the session answer (plan call 3); the script keeps no copy of a constant.
 * - Time comes only from performance.now(); Date.now() is recorded beside it (wallMs) to detect clock anomalies.
 *   Durations are whole milliseconds, because the server drops a record with a fractional one.
 * - Present time is recorded up to the moment presence stops: an away, a dialog's opening and pagehide each push a
 *   partial tick for the span since the last tick. Time away never becomes a duration: an away no event announced,
 *   noticed only by the tick timer, pushes no partial tick, and that span goes unrecorded.
 * - Local storage holds one entry per session: `research-ticks:<sessionId>` → { seq, startMs, ended }. Only entries
 *   their own page marked ended are sent as prevSessions. An unmarked entry may belong to a page still open in
 *   another tab (spec ✏️ AMENDED 2026-11-29).
 * - It never throws into the page and never delays an editor's action: every handler is guarded, the activity
 *   listeners are passive and only count (or schedule a waiting page's next session request on a timer), and an
 *   unexpected failure stops ticking quietly.
 */
(function (root) {
  'use strict';

  const SESSION_URL = '/api/research/session';
  const TICKS_URL = '/api/research/ticks';
  const ENTRY_PREFIX = 'research-ticks:';
  const LINE_ID = 'research-capture-line';
  const CONSENT_PAGE = '/research';
  const ACTIVITY_EVENTS = ['keydown', 'mousedown', 'wheel', 'scroll', 'input', 'touchstart'];
  const MODAL_PURPOSES = ['propagation', 'review-note', 'other'];
  const LIMIT_KEYS = [
    'tickMs',
    'idleCapMs',
    'retryMs',
    'queueMax',
    'beaconMaxBytes',
    'prevSessionsMax',
  ];

  let args = null; // { page, book, getContext } from the last start()
  let state = 'idle';
  let token = 0; // changes whenever the session does: a late answer carrying an old token is not used
  let limits = null; // the last capture answer's limits
  let retryMs = null; // the last retryMs any answer gave
  let session = null;
  let tickTimer = null;
  let retryTimer = null;
  let retryWhenVisible = false;
  let retryAtActivity = false;
  let failStreak = 0; // session requests that failed in a row, since the last answer
  let activityNeeded = 1; // qualifying activity events the next retry waits for: 1, 2, 4, 8, …
  let activitySeen = 0;
  let listening = false;

  const now = () => performance.now();
  const isVisible = () => document.visibilityState === 'visible';
  const isPresent = () => isVisible() && document.hasFocus();
  const isPositive = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;
  const capturing = () => session !== null && state === 'capturing';

  // ─── Local storage: one entry per session (§7.3) ──────────────────────────────────────────

  function storage() {
    try {
      return localStorage; // reading the global itself throws where storage is blocked
    } catch {
      return null;
    }
  }

  /** Written whole from memory each time, since another tab's tidy-up may have removed it. */
  function writeEntry(s, ended) {
    try {
      storage().setItem(
        ENTRY_PREFIX + s.id,
        JSON.stringify({ seq: s.seq, startMs: s.startMs, ended })
      );
    } catch {
      // storage unavailable: the beacon is then the only record of the end
    }
  }

  function removeEntry(id) {
    try {
      storage().removeItem(ENTRY_PREFIX + id);
    } catch {
      // nothing to remove from
    }
  }

  /** Every entry, oldest first by startMs; an unreadable one sorts first. Keys are collected before any is read. */
  function readEntries() {
    const entries = [];
    try {
      const store = storage();
      const keys = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (typeof key === 'string' && key.indexOf(ENTRY_PREFIX) === 0) keys.push(key);
      }
      for (const key of keys) {
        let value = null;
        try {
          value = JSON.parse(store.getItem(key));
        } catch {
          value = null;
        }
        const readable = value !== null && typeof value === 'object';
        entries.push({
          id: key.slice(ENTRY_PREFIX.length),
          seq: readable ? value.seq : undefined,
          startMs:
            readable && typeof value.startMs === 'number' && Number.isFinite(value.startMs)
              ? value.startMs
              : -Infinity,
          ended: readable && value.ended === true,
        });
      }
    } catch {
      return [];
    }
    return entries.sort((a, b) => (a.startMs === b.startMs ? 0 : a.startMs < b.startMs ? -1 : 1));
  }

  /** The entries their own page ended, oldest first, as the session request's prevSessions (§7.2). */
  function prevSessions() {
    const ended = readEntries()
      .filter((e) => e.ended && Number.isSafeInteger(e.seq) && e.seq >= 0)
      .map((e) => ({ sessionId: e.id, finalSeq: e.seq }));
    return limits ? ended.slice(0, limits.prevSessionsMax) : ended;
  }

  /** After a capture answer: remove the acknowledged entries, then keep at most `max` others, the newest. */
  function tidyEntries(ownId, ack, max) {
    for (const id of ack) if (typeof id === 'string') removeEntry(id);
    const others = readEntries().filter((e) => e.id !== ownId);
    for (const e of others.slice(0, Math.max(0, others.length - max))) removeEntry(e.id);
  }

  // ─── The consent line (§7.8) ──────────────────────────────────────────────────────────────

  /** The line's text, UI.research.captureLine from ui-strings.js, or '' when it is missing. */
  function lineText() {
    return typeof UI !== 'undefined' &&
      UI &&
      UI.research &&
      typeof UI.research.captureLine === 'string'
      ? UI.research.captureLine
      : '';
  }

  /** Whether the page can show the line: its element exists and its text is not empty. No line, no capture (B-6). */
  function canShowLine() {
    return Boolean(document.getElementById(LINE_ID)) && lineText().trim() !== '';
  }

  /**
   * While capturing: whether the line is still on the page, connected and not hidden. The client hides it only in
   * teardown, so a line that fails this was taken away by something else. getElementById finds only an element in
   * the document; isConnected is checked as well, in case a reference outlives its element.
   */
  function lineStillShown() {
    const line = document.getElementById(LINE_ID);
    return canShowLine() && line.isConnected !== false && line.hidden !== true;
  }

  function showLine() {
    const line = document.getElementById(LINE_ID);
    if (!line) return;
    const text = lineText();
    const link = document.createElement('a');
    link.href = CONSENT_PAGE;
    // No referer: a GET /research carrying the segment editor's URL would land in the access log and show that
    // capture was on for that editor. Set here rather than relying on the server's Referrer-Policy default.
    link.rel = 'noreferrer';
    link.textContent = text;
    line.textContent = '';
    line.appendChild(link);
    line.hidden = false;
  }

  function hideLine() {
    const line = document.getElementById(LINE_ID);
    if (line) line.hidden = true;
  }

  // ─── Requests ─────────────────────────────────────────────────────────────────────────────

  /** POST a JSON body. Resolves to the response, or null on a network failure; never rejects or throws. */
  function post(url, body) {
    try {
      return Promise.resolve(
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(body),
        })
      ).then(
        (res) => res || null,
        () => null
      );
    } catch {
      return Promise.resolve(null);
    }
  }

  /** A response's JSON body, or null. Never called on a 204, which has none. */
  function readJson(res) {
    try {
      return Promise.resolve(res.json()).then(
        (body) => body,
        () => null
      );
    } catch {
      return Promise.resolve(null);
    }
  }

  // ─── The session (§7.2) ───────────────────────────────────────────────────────────────────

  /**
   * A capture answer the client can use. One with `capture: true` and a malformed limit is treated as a refusal, and
   * that is left so: the answer's limits are B1_PARAMS constants, pinned by value in researchTicksSession.test.js and
   * by b1Params' protocol gate. A malformed limit needs a server defect those tests catch, and tick-health's
   * endUnknownShare would show the sessions it leaves open.
   */
  function isCaptureAnswer(answer) {
    return (
      answer !== null &&
      typeof answer === 'object' &&
      answer.capture === true &&
      typeof answer.sessionId === 'string' &&
      answer.sessionId !== '' &&
      LIMIT_KEYS.every((k) => isPositive(answer[k]))
    );
  }

  /**
   * Ask for a session. Only where the consent line can be shown (§7.8, B-6), checked here and not only in start():
   * a retry and a back-forward-cache restore ask without passing start() again. Where it cannot, ask for nothing and
   * go idle as stop() does, until the next start().
   */
  function requestSession() {
    if (!canShowLine()) {
      stop();
      return;
    }
    clearRetry();
    state = 'requesting';
    token += 1;
    const mine = token;
    post(SESSION_URL, { page: args.page, book: args.book, prevSessions: prevSessions() })
      .then((res) => onSessionResponse(mine, res))
      .catch(() => {
        if (mine === token) halt();
      });
  }

  function onSessionResponse(mine, res) {
    if (mine === token && res && res.status === 401) {
      state = 'stopped';
      return undefined;
    }
    const read = res && res.ok ? readJson(res) : Promise.resolve(null);
    return read.then((answer) => {
      if (mine !== token) return endUnused(answer);
      failStreak = answer && typeof answer === 'object' ? 0 : failStreak + 1; // any answer resets the backoff
      if (answer && isPositive(answer.retryMs)) retryMs = answer.retryMs;
      if (isCaptureAnswer(answer)) return begin(answer);
      return waitAndRetry();
    });
  }

  /** A capture answer that came after the page moved on: its session is ended at once, with nothing sent. */
  function endUnused(answer) {
    if (!answer || answer.capture !== true || typeof answer.sessionId !== 'string') return;
    if (answer.sessionId === '') return;
    writeEntry({ id: answer.sessionId, seq: 0, startMs: Date.now() }, true);
    if (Array.isArray(answer.ack)) for (const id of answer.ack) removeEntry(id);
  }

  /**
   * Ask again every retryMs while visible. With no retryMs known yet (every answer so far failed: a rejected fetch,
   * a non-2xx other than 401, an unparseable body), ask at the 1st, 2nd, 4th, 8th, … qualifying activity
   * event after the failure (the count doubles with each failed retry and any answer resets it) or at the next return to
   * visible, whichever comes first: one request per burst, none while one is in flight, so a failing server is asked
   * ever more rarely and the page needs no time constant of its own (plan call 3; plan Task 11, the first-session retry).
   */
  function waitAndRetry() {
    clearRetry();
    state = 'waiting';
    if (!isPositive(retryMs)) {
      retryWhenVisible = true;
      retryAtActivity = true;
      activitySeen = 0;
      activityNeeded = 2 ** Math.min(Math.max(failStreak - 1, 0), 30);
      return;
    }
    retryTimer = setTimeout(
      guarded(() => {
        retryTimer = null;
        if (state !== 'waiting') return;
        if (isVisible()) requestSession();
        else retryWhenVisible = true;
      }),
      retryMs
    );
  }

  function clearRetry() {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
    retryWhenVisible = false;
    retryAtActivity = false;
  }

  /**
   * The activity that retries a failed session request. The request goes from a timer, so the listener does no work
   * that could delay the page (§7.5); clearing the flags spends them, so a burst of events asks once.
   */
  function retryAfterActivity() {
    if (state !== 'waiting' || !isVisible()) return;
    clearRetry();
    retryTimer = setTimeout(
      guarded(() => {
        retryTimer = null;
        if (state !== 'waiting') return;
        if (isVisible()) requestSession();
        else waitAndRetry();
      }),
      0
    );
  }

  /**
   * Begin capturing with a capture answer: the one place a session starts, whether the answer came for start(), a
   * retry or a back-forward-cache restore. The line may have gone while the request was in flight, and with no line
   * nothing is captured (§7.8, B-6): the answer is then ended unused and the client goes idle as stop() does.
   */
  function begin(answer) {
    if (!canShowLine()) {
      endUnused(answer);
      stop();
      return;
    }
    limits = {};
    for (const k of LIMIT_KEYS) limits[k] = answer[k];
    const t = now();
    session = {
      id: answer.sessionId,
      startMs: Date.now(),
      seq: 0,
      queue: [],
      lastTickAt: t,
      lastActivityAt: t, // the page's start counts as the first activity
      acts: 0,
      away: null,
      pendingReturn: null,
      sending: false,
    };
    state = 'capturing';
    writeEntry(session, false);
    tidyEntries(session.id, Array.isArray(answer.ack) ? answer.ack : [], limits.prevSessionsMax);
    // A page that starts hidden or unfocused is away from the start; `initial` marks that its return is no
    // interruption (noteReturn). It is per session, so a session begun mid-use while the page is unfocused (a retry
    // after { capture: false }, a book switch, a start() after stop()) also drops its first awayMs; that is accepted.
    if (!isPresent()) session.away = { at: t, segment: currentSegment(), initial: true };
    showLine();
    tickTimer = setInterval(onInterval, limits.tickMs);
  }

  /** Stop the session: timers, queue and line. `markEnded` records its end in local storage first. */
  function teardown(markEnded) {
    const s = session;
    session = null;
    token += 1;
    if (markEnded && s) writeEntry(s, true);
    if (tickTimer !== null) clearInterval(tickTimer);
    tickTimer = null;
    clearRetry();
    hideLine();
  }

  /** An unexpected failure stops ticking quietly (§7.3). */
  function halt() {
    try {
      teardown(true);
    } catch {
      session = null;
    }
    state = 'stopped';
  }

  function guarded(fn) {
    return function guardedHandler(event) {
      try {
        fn(event);
      } catch {
        halt();
      }
    };
  }

  // ─── Records (§7.4) ───────────────────────────────────────────────────────────────────────

  const contextField = (v) => (v === undefined || v === null || v === '' ? null : v);

  function context() {
    try {
      const c = args && typeof args.getContext === 'function' ? args.getContext() : null;
      if (c === null || typeof c !== 'object') {
        return { chapter: null, moduleId: null, segmentId: null, occurrence: null };
      }
      return {
        chapter: contextField(c.chapter),
        moduleId: contextField(c.moduleId),
        segmentId: contextField(c.segmentId),
        occurrence: contextField(c.occurrence),
      };
    } catch {
      return { chapter: null, moduleId: null, segmentId: null, occurrence: null };
    }
  }

  const currentSegment = () => context().segmentId;

  function enqueue(kind, fields) {
    const s = session;
    s.seq += 1;
    const ctx = context();
    s.queue.push({
      seq: s.seq,
      kind,
      durMs: fields.durMs,
      idleMs: fields.idleMs,
      acts: fields.acts,
      awayMs: fields.awayMs,
      sameSegment: fields.sameSegment,
      modal: fields.modal,
      chapter: ctx.chapter,
      moduleId: ctx.moduleId,
      segmentId: ctx.segmentId,
      occurrence: ctx.occurrence,
      wallMs: Date.now(),
    });
    // Beyond queueMax the oldest go; the gap in seq is the loss record.
    while (s.queue.length > limits.queueMax) s.queue.shift();
    writeEntry(s, false);
  }

  /** A tick ending at `t`: its duration since the last tick (or return, dialog, or resumed activity), capped at tickMs. */
  function pushTick(t) {
    const s = session;
    const back = s.pendingReturn;
    enqueue('tick', {
      durMs: Math.min(Math.max(0, Math.round(t - s.lastTickAt)), limits.tickMs),
      idleMs: Math.max(0, Math.round(t - s.lastActivityAt)),
      acts: s.acts,
      awayMs: back ? back.awayMs : null,
      sameSegment: back ? back.sameSegment : null,
      modal: null,
    });
    s.acts = 0;
    s.lastTickAt = t;
    s.pendingReturn = null;
  }

  /**
   * Presence stops at `t`: at an away, as a dialog opens, or at pagehide (§7.3). The present time since the last
   * tick becomes a partial tick, under a regular tick's rules (not idle beyond idleCapMs, capped at tickMs), and the
   * baseline moves to `t`, so no time is counted twice. "Present" is the session's own state, not isPresent(): when
   * a blur or visibilitychange handler runs, the document already reports the page unfocused or hidden. Nothing is
   * pushed while away, because that time is the away's, and its span was closed as the page left.
   */
  function pushPartialTick(t) {
    const s = session;
    if (s.away) return;
    if (t > s.lastTickAt && t - s.lastActivityAt <= limits.idleCapMs) pushTick(t);
  }

  // ─── Away and return (§7.3) ───────────────────────────────────────────────────────────────

  /** The page left: close the present span with a partial tick, then note the moment and the segment, once. */
  function noteAway(t) {
    const s = session;
    if (!s || s.away) return;
    pushPartialTick(t);
    s.away = { at: t, segment: currentSegment() };
  }

  /** The first tick after a return carries the time away (summed, if the page left twice between ticks). */
  function noteReturn(t) {
    const s = session;
    if (s.away.initial) {
      // The first return of a page that started hidden or unfocused carries no awayMs and no sameSegment: time
      // before first use is not an interruption (design §7.3, AMENDED 2026-11-30). Active time is unaffected.
      s.away = null;
      s.lastTickAt = t;
      return;
    }
    const before = s.pendingReturn;
    const from = before ? before.from : s.away.segment;
    const segment = currentSegment();
    s.pendingReturn = {
      from,
      awayMs: (before ? before.awayMs : 0) + Math.max(0, Math.round(t - s.away.at)),
      sameSegment: from === null || segment === null ? null : from === segment,
    };
    s.away = null;
    s.lastTickAt = t; // time away never becomes a duration
  }

  // ─── Handlers ─────────────────────────────────────────────────────────────────────────────

  const onInterval = guarded(() => {
    if (!capturing()) return;
    // No consent line, no capture (§7.8, B-6), enforced here too: a line gone, detached or hidden while capturing
    // ends the session as stop() does, and nothing more is captured until the next start(). But with no final
    // partial tick: the line may have gone at any moment since the last tick, and time when capture should not
    // happen is never recorded (design §7.3, §7.8, AMENDED 2026-11-30). Queued ticks and finalSeq still go.
    if (!lineStillShown()) {
      endAndIdle(false);
      return;
    }
    const s = session;
    const t = now();
    if (s.away && isPresent()) noteReturn(t); // a return the browser announced with no event
    // An away it announced with none (no blur, no visibilitychange) is noticed here, so it gets awayMs and
    // sameSegment; stamped up to tickMs late, its awayMs is short by at most that (design §7.3, AMENDED 2026-11-30).
    // No partial tick: when in the span since the last tick the page left is unknown, and time away never becomes a
    // duration. That span is never pushed later either (noteReturn moves the baseline), so up to tickMs of present
    // time before such an away goes unrecorded, the safe direction. Its acts go with it, so a tick's acts counts only
    // events inside its own interval (design §7.3, AMENDED 2026-11-30).
    if (!s.away && !isPresent()) {
      s.away = { at: t, segment: currentSegment() };
      s.acts = 0;
    }
    if (!s.away && isPresent() && t - s.lastActivityAt <= limits.idleCapMs) pushTick(t);
    send();
  });

  /**
   * Activity only counts, or schedules a waiting page's session request: no work that could delay the page.
   * Synthetic events are not activity.
   */
  function onActivity(event) {
    try {
      if (!event || event.isTrusted !== true) return;
      if (retryAtActivity) {
        activitySeen += 1;
        if (activitySeen >= activityNeeded) retryAfterActivity();
        return;
      }
      if (!capturing()) return;
      const s = session;
      const t = now();
      // Idle beyond the cap: ticking resumes at this activity, so the gap is not counted.
      if (t - s.lastActivityAt > limits.idleCapMs && t > s.lastTickAt) s.lastTickAt = t;
      s.lastActivityAt = t;
      s.acts += 1;
    } catch {
      halt();
    }
  }

  const onVisibility = guarded(() => {
    if (isVisible()) {
      if (state === 'waiting' && retryWhenVisible) {
        retryWhenVisible = false;
        requestSession();
      } else if (capturing() && session.away && document.hasFocus()) {
        noteReturn(now());
      }
    } else if (capturing()) {
      noteAway(now());
    }
  });

  /**
   * A blur around a native dialog (design §7.3, AMENDED 2026-11-30): unmeasured in Firefox/Safari (Chromium 159
   * fires no blur around a native dialog). If they do fire one, durations are not double-counted, and the sign in
   * the data depends on when the blur is delivered, since recordModal runs synchronously as the dialog returns:
   * - delivered before the dialog blocks the page: the dialog's time also appears as the next tick's awayMs, so a
   *   modal record is followed by a tick whose awayMs ≈ that modal's durMs;
   * - queued and delivered only after the dialog closes: the away starts after the modal record, so a modal record
   *   is followed by a tick with a small, non-null awayMs.
   */
  const onBlur = guarded(() => {
    if (capturing()) noteAway(now());
  });

  const onFocus = guarded(() => {
    if (capturing() && session.away && isVisible()) noteReturn(now());
  });

  const onPageHide = guarded(() => {
    endSession();
    state = 'ended';
  });

  // A restore from the back-forward cache: the old session was ended at pagehide (spec ✏️ AMENDED 2026-11-29).
  const onPageShow = guarded((event) => {
    if (event && event.persisted === true && args && state === 'ended') requestSession();
  });

  function listen() {
    if (listening) return;
    listening = true;
    for (const type of ACTIVITY_EVENTS) {
      document.addEventListener(type, onActivity, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', onVisibility);
    root.addEventListener('blur', onBlur);
    root.addEventListener('focus', onFocus);
    root.addEventListener('pagehide', onPageHide);
    root.addEventListener('pageshow', onPageShow);
  }

  // ─── Transport (§7.3) ─────────────────────────────────────────────────────────────────────

  /**
   * POST the queue. One POST at a time. Only a 204 acknowledges, and it removes only what the POST carried; a JSON
   * { capture: false } or a 401 stops; anything else (a rejected fetch, a non-2xx, a 2xx with an unparseable body or
   * any other JSON) is a failure, and the queue stays for the next POST. A resend is harmless: the server skips a
   * seq it already holds.
   */
  function send() {
    const s = session;
    // A POST that never settles leaves `sending` set, and is left so: an unsettled POST only delays. The queue is
    // kept, the pagehide beacon ignores `sending`, nginx's proxy timeout settles a hung upstream, and anything beyond
    // queueMax is a recorded seq gap. Aborting it would need a timeout; derive it from tickMs (no new constant).
    if (!s || s.sending || s.queue.length === 0) return;
    s.sending = true;
    const mine = token;
    const batch = s.queue.slice();
    const top = batch[batch.length - 1].seq;
    post(TICKS_URL, { sessionId: s.id, ticks: batch })
      .then((res) => {
        s.sending = false;
        if (mine !== token || !res) return undefined;
        if (res.status === 401) {
          teardown(true);
          state = 'stopped';
          return undefined;
        }
        if (res.status === 204) return acknowledge(s, top); // the only acknowledgement
        if (!res.ok) return undefined; // 429, 5xx: the queue stays
        return readJson(res).then((answer) => {
          if (mine !== token) return;
          if (answer && answer.capture === false) {
            // Withdrawn, or consent could not be confirmed: stop, empty the queue, hide the line, ask again.
            teardown(true);
            waitAndRetry();
          }
          // Any other body is no acknowledgement: the queue stays.
        });
      })
      .catch(() => {
        if (mine === token) halt();
      });
  }

  function acknowledge(s, top) {
    s.queue = s.queue.filter((r) => r.seq > top);
  }

  /** A string's length in UTF-8 bytes, as a beacon's size is measured. */
  function utf8Bytes(text) {
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c < 0x80) bytes += 1;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
        const next = text.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          bytes += 4;
          i += 1;
        } else bytes += 3;
      } else bytes += 3;
    }
    return bytes;
  }

  /**
   * The beacon bodies for a queue, each at most `maxBytes` once serialised; there is always at least one, even for
   * an empty queue. A record too large for any body is left out (a loss). Every body carries finalSeq (design §7.3,
   * AMENDED 2026-11-30): browsers cap the keepalive bodies in flight from one document at 64 KiB in total, so with
   * bodies near beaconMaxBytes the second is refused while the first is sending, and a finalSeq on the last body
   * alone was the one most likely lost. The server records the end once.
   */
  function beaconBodies(id, records, finalSeq, maxBytes) {
    const overhead = utf8Bytes(JSON.stringify({ sessionId: id, ticks: [], finalSeq }));
    const chunks = [];
    let chunk = [];
    let size = overhead;
    for (const record of records) {
      const bytes = utf8Bytes(JSON.stringify(record)) + 1; // and its comma
      if (overhead + bytes > maxBytes) continue;
      if (size + bytes > maxBytes && chunk.length > 0) {
        chunks.push(chunk);
        chunk = [];
        size = overhead;
      }
      chunk.push(record);
      size += bytes;
    }
    chunks.push(chunk);
    return chunks.map((ticks) => ({ sessionId: id, ticks, finalSeq }));
  }

  /**
   * End a capturing session: a final partial tick (none if the page is away: that span was closed as it left), the
   * entry marked ended, then the queue by sendBeacon. The entry comes first, so a refused beacon still leaves the
   * end for the next session request to send. With `recordSpan` false there is no final partial tick: the span since
   * the last tick is not recorded (the tick timer's line-gone path, where capture may already have been barred).
   */
  function endSession(recordSpan = true) {
    const s = session;
    if (capturing()) {
      if (recordSpan) pushPartialTick(now());
      writeEntry(s, true);
      for (const body of beaconBodies(s.id, s.queue, s.seq, limits.beaconMaxBytes)) {
        try {
          navigator.sendBeacon(
            TICKS_URL,
            new Blob([JSON.stringify(body)], { type: 'application/json' })
          );
        } catch {
          // refused: the ended entry is the fallback
        }
      }
    }
    teardown(false);
  }

  // ─── The interface ────────────────────────────────────────────────────────────────────────

  function start(options) {
    try {
      const o = options || {};
      if (typeof o.page !== 'string' || o.page === '') return;
      if (typeof o.book !== 'string' || o.book === '') return;
      // The line tells a consenting editor that time is recorded (§7.8, B-6): where it cannot be shown, nothing is
      // captured. A session already running ends as at stop(), so nothing ticks.
      if (!canShowLine()) {
        stop();
        return;
      }
      const getContext = typeof o.getContext === 'function' ? o.getContext : () => ({});
      listen();
      if (args && state !== 'idle') {
        if (args.page === o.page && args.book === o.book) {
          args.getContext = getContext; // the same session, a new context source
          return;
        }
        endSession(); // a session is bound to its page and book (§7.2)
      }
      args = { page: o.page, book: o.book, getContext };
      requestSession();
    } catch {
      halt();
    }
  }

  /**
   * The page has left what it was ticking for: the segment editor's unit, or its book (§7.2, §7.8). The session ends
   * as at a book switch (endSession: a partial tick, the entry marked ended, the queue by beacon with finalSeq), which
   * also hides the line, cancels a pending retry and ends unused a session answer still on its way. Back to idle
   * with no page or book, so nothing asks again (a back-forward-cache restore included) until the next start(),
   * which asks for a new session even for the same page and book. With no session, or capture off, nothing is sent.
   * A client a 401 or an unexpected failure stopped stays stopped (§7.3): that state is already torn down, and
   * returning it to idle would let the next start() ask again.
   */
  function stop() {
    endAndIdle(true);
  }

  /** stop()'s work. `recordSpan` false ends the session with no final partial tick (endSession). */
  function endAndIdle(recordSpan) {
    try {
      if (state === 'stopped') return;
      endSession(recordSpan);
      args = null;
      state = 'idle';
    } catch {
      halt();
    }
  }

  function recordModal(purpose, startedAt) {
    try {
      if (!capturing()) return;
      const t = now();
      enqueue('modal', {
        durMs: Math.max(0, Math.round(t - startedAt)),
        idleMs: null,
        acts: null,
        awayMs: null,
        sameSegment: null,
        modal: MODAL_PURPOSES.indexOf(purpose) >= 0 ? purpose : 'other',
      });
      session.lastTickAt = t; // plan call 4: the dialog's time is not counted again in the next tick
      // The close is the editor's own act, though a native dialog's clicks and keys never reach the page: it counts
      // as activity, with no act (design §7.3, AMENDED 2026-11-30). Otherwise the ticks after a dialog report idleMs
      // too high by its length, and after one longer than idleCapMs ticking waits for the next keystroke.
      session.lastActivityAt = t;
    } catch {
      halt();
    }
  }

  function modal(purpose, fn) {
    let startedAt = null;
    try {
      if (capturing()) {
        startedAt = now();
        pushPartialTick(startedAt); // the present time before the dialog (§7.3)
      }
    } catch {
      startedAt = null;
      halt();
    }
    try {
      return fn();
    } finally {
      if (startedAt !== null) recordModal(purpose, startedAt);
    }
  }

  function sessionId() {
    try {
      return capturing() ? session.id : null;
    } catch {
      return null;
    }
  }

  root.ActivityTicks = { start, modal, sessionId, stop };
})(window);

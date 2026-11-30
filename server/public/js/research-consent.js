/**
 * The consent page at /research (B1 spec §7.15).
 *
 * It reads the editor's consent state (GET /api/research/consent) and lets a consenting editor withdraw
 * (POST /api/research/consent/withdraw). It records no consent: G1.4's form comes later, on this same page.
 *
 * Withdrawal deletes the editor's research data at once, so the button opens an in-page confirmation, never a native
 * confirm(). Every string comes from UI.research.consentPage (ui-strings.js), except the visitor and failure lines,
 * which are the server's own messages.
 */
(function () {
  'use strict';

  const T = UI.research.consentPage;

  // The key prefix of the tick client's local-storage entries: activity-ticks.js's ENTRY_PREFIX. This page does not
  // load that script, so it keeps a copy; activityTicks.test.js pins the two as equal.
  const TICK_ENTRY_PREFIX = 'research-ticks:';

  // The title, from the strings, before layout.js reads data-title on DOMContentLoaded.
  const main = document.querySelector('main.page-content');
  main.dataset.title = T.title;
  document.title = `${T.title} - Námsbókasafn`;

  const els = {
    notice: document.getElementById('research-notice'),
    state: document.getElementById('research-state'),
    formLater: document.getElementById('research-form-later'),
    error: document.getElementById('research-error'),
    withdraw: document.getElementById('research-withdraw'),
    confirm: document.getElementById('research-confirm'),
    confirmText: document.getElementById('research-confirm-text'),
    confirmYes: document.getElementById('research-confirm-yes'),
    confirmNo: document.getElementById('research-confirm-no'),
  };

  els.withdraw.textContent = T.withdrawButton;
  els.confirmText.textContent = T.confirmText;
  els.confirmYes.textContent = T.confirmYes;
  els.confirmNo.textContent = T.confirmNo;
  els.formLater.textContent = T.formLater;

  /** Show one state's line, keyed on `data-state` so a test can tell which state drew it. */
  function showLine(key, text) {
    els.state.dataset.state = key;
    els.state.textContent = text;
  }

  /**
   * Draw the state the server answered: `{ state, decidedTextVersion, currentTextVersion }`.
   * A consenting editor always sees the withdraw button, even with no text listed, so a live interval can always be
   * ended here (the withdraw route needs no listed text).
   */
  function render(answer) {
    els.withdraw.hidden = true;
    els.formLater.hidden = true;
    els.confirm.hidden = true;
    if (answer.state === 'consented') {
      showLine('consented', T.consented(answer.decidedTextVersion));
      els.withdraw.hidden = false;
    } else if (answer.currentTextVersion == null) {
      showLine('no-text', T.noText);
    } else if (['undecided', 'declined', 'withdrawn'].includes(answer.state)) {
      showLine(answer.state, T[answer.state]);
      els.formLater.hidden = false;
    } else {
      showLine('read-failed', UI.common.error);
    }
  }

  /** The server's own message: a visitor's is in `message`, a failure's in `error`. */
  function serverMessage(body) {
    return (body && (body.message || body.error)) || UI.common.error;
  }

  /**
   * Remove every tick-client entry this browser holds (design §7.15, §7.3, AMENDED 2026-11-30): the consent text's
   * "everything recorded is deleted" covers them, and each holds the time a capture began. Keys are collected before
   * any is removed, since removing shifts the indexes. Never throws: blocked storage holds nothing to remove.
   *
   * Called after a successful withdrawal, and whenever this page reads a state that is not consented. The tick client
   * removes an entry only on a capture answer, which an editor who is not consenting never gets: a tab still ticking
   * at a withdrawal rewrites its own entry (marked ended) at its next POST, and a withdrawal made in another browser
   * clears nothing here. Such an entry stays in this browser until this page next reads a state that is not
   * consented, or until a capture answer after a new consent acknowledges it.
   */
  function clearTickEntries() {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (typeof key === 'string' && key.indexOf(TICK_ENTRY_PREFIX) === 0) keys.push(key);
      }
      for (const key of keys) localStorage.removeItem(key);
    } catch {
      // storage unavailable: nothing to clear
    }
  }

  async function readJson(res) {
    try {
      return await res.json();
    } catch {
      return null;
    }
  }

  async function load() {
    showLine('loading', UI.common.loading);
    let res;
    try {
      res = await fetch('/api/research/consent', { credentials: 'same-origin' });
    } catch {
      showLine('read-failed', UI.common.error);
      return;
    }
    if (res.status === 401) {
      window.location.href = '/login?redirect=' + encodeURIComponent('/research');
      return;
    }
    const body = await readJson(res);
    if (res.status === 403 && body && body.visitor) {
      showLine('visitor', serverMessage(body));
      return;
    }
    if (!res.ok || !body) {
      showLine('read-failed', serverMessage(body));
      return;
    }
    // A state read that is not consented: no capture answer will acknowledge this browser's entries, so they go
    // (clearTickEntries). Only the three such states; any other answer is drawn as a failed read and clears nothing.
    if (['undecided', 'declined', 'withdrawn'].includes(body.state)) clearTickEntries();
    render(body);
  }

  els.withdraw.addEventListener('click', () => {
    els.error.hidden = true;
    els.withdraw.hidden = true;
    els.confirm.hidden = false;
    els.confirmNo.focus();
  });

  els.confirmNo.addEventListener('click', () => {
    els.confirm.hidden = true;
    els.withdraw.hidden = false;
    els.withdraw.focus();
  });

  els.confirmYes.addEventListener('click', async () => {
    els.confirmYes.disabled = true;
    els.confirmNo.disabled = true;
    let res = null;
    let body = null;
    try {
      res = await fetch('/api/research/consent/withdraw', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
      });
      body = await readJson(res);
    } catch {
      res = null;
    }
    els.confirmYes.disabled = false;
    els.confirmNo.disabled = false;
    // Any 2xx withdrew, whether or not its body is readable.
    if (res && res.ok) clearTickEntries();
    if (res && res.ok && !body) {
      // It withdrew, but the answer cannot say what the state now is: read it again, so the page shows the truth
      // (withdrawn, or still consented with the button), with no error and no claim of deletion.
      els.confirm.hidden = true;
      load();
      return;
    }
    if (res && res.ok && body) {
      els.notice.textContent = T.afterWithdrawal;
      els.notice.hidden = false;
      render(body);
      return;
    }
    // Nothing is claimed deleted: the consenting state stays, with the button to try again.
    els.error.textContent = serverMessage(body);
    els.error.hidden = false;
    els.confirm.hidden = true;
    els.withdraw.hidden = false;
  });

  load();
})();

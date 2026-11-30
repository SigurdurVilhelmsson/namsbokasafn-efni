// @ts-check
/**
 * Emulated presence for the B1 calibration (call 9).
 *
 * WHY. Headless Chromium reports every page visible and focused: a background tab, a page in a second context and a
 * CDP-minimised window all read `visibilityState === 'visible'` and `document.hasFocus() === true`, and no blur, focus
 * or visibilitychange fires on bringToFront (measured 2026-11-30, Playwright 1.65.1). So no real away can be produced.
 * The tick client (public/js/activity-ticks.js) reads both properties live and its visibilitychange, blur and focus
 * handlers do not check isTrusted (only activity does), so a page-side shim drives the client's own handlers. Only
 * presence is emulated: the handlers, the timer, the transport, the server and the research file run unchanged.
 *
 * HOW. An init script, so it is in place before any page script reads either property, on every document the page
 * loads (each starts in the state given, present by default). It defines `visibilityState` and `hidden` on the
 * document and replaces `document.hasFocus`. A hidden document never has focus, as in a browser: `focused` is kept
 * false while hidden, whatever the caller passed, so on a return `hasFocus()` reads false during `visibilitychange`
 * and true only once `focus` fires. Events are dispatched in a browser's order: leaving focus fires `blur` (window)
 * before `visibilitychange` (document); returning fires `visibilitychange` before `focus`. Each state is set before
 * its event is dispatched, so a handler reads the new state.
 */

/**
 * Make the page's presence controllable. Call before the page's first navigation.
 * @param {import('@playwright/test').Page} page
 * @param {{ visible: boolean, focused: boolean }} [initial] the state every document starts in (present by default)
 */
async function installPresence(page, initial = { visible: true, focused: true }) {
  if (typeof initial.visible !== 'boolean' || typeof initial.focused !== 'boolean') {
    throw new TypeError('installPresence: visible and focused must both be booleans');
  }
  await page.addInitScript((start) => {
    const state = { visible: start.visible, focused: start.visible && start.focused };
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (state.visible ? 'visible' : 'hidden'),
    });
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => !state.visible,
    });
    document.hasFocus = () => state.visible && state.focused;
    Object.defineProperty(window, '__b1Presence', {
      configurable: false,
      value: Object.freeze({
        set(visible, focused) {
          const wasFocused = state.visible && state.focused;
          const nowFocused = visible && focused;
          if (wasFocused && !nowFocused) {
            state.focused = focused;
            if (!visible) state.focused = false;
            window.dispatchEvent(new Event('blur'));
          }
          if (state.visible && !visible) {
            state.visible = false;
            document.dispatchEvent(new Event('visibilitychange'));
          }
          if (!state.visible && visible) {
            state.visible = true;
            document.dispatchEvent(new Event('visibilitychange'));
          }
          state.focused = visible && focused; // a hidden document never has focus
          if (!wasFocused && nowFocused) window.dispatchEvent(new Event('focus'));
        },
        get: () => ({ visible: state.visible, focused: state.focused }),
      }),
    });
  }, initial);
}

/**
 * Set the page's presence, dispatching the events a browser would.
 * @param {import('@playwright/test').Page} page
 * @param {{ visible: boolean, focused: boolean }} presence
 */
async function setPresence(page, { visible, focused }) {
  if (typeof visible !== 'boolean' || typeof focused !== 'boolean') {
    throw new TypeError('setPresence: visible and focused must both be booleans');
  }
  await page.evaluate(([v, f]) => {
    // @ts-ignore: defined by installPresence's init script
    if (!window.__b1Presence) throw new Error('setPresence: installPresence was not called');
    // @ts-ignore
    window.__b1Presence.set(v, f);
  }, /** @type {[boolean, boolean]} */ ([visible, focused]));
}

module.exports = { installPresence, setPresence };

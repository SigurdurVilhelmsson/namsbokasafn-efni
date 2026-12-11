// @ts-check
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');
const { pickPastReservedBlock } = require('./helpers/segments');

/**
 * §C218: each person's unsaved text in the browser is kept for them alone. Two people share one computer (one
 * browser context), switching with loginAs:
 *
 * - a segment draft A typed is not offered to B on the same unit, and is offered to A again (the control);
 * - a save of A's that failed and was queued is not sent while B is signed in, and is sent, as A's, once A is back
 *   (the control).
 *
 * Writes one real edit, in the queue test's control, as its own person A, on its own row (helpers/segments.js's
 * 'drafts-per-person' claim, past MTA-R3's reserved block). The draft test writes nothing to the server.
 *
 * The person ids (30000-31999) and usernames are this spec's own: the segment editor tells people apart by username,
 * so the two differ in both. The id ranges were checked against every other spec's on 2026-12-11.
 */
const UI = new Function(
  `${fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'ui-strings.js'), 'utf8')}; return UI;`
)();

const BOOK = '__e2e-fixture__';
const CHAPTER = '1';
const MODULE = 'm68664';
const MODULE_URL = `/api/segment-editor/${BOOK}/${CHAPTER}/${MODULE}`;

const RUN_ID = Date.now();
const PERSON_A = { id: 30000 + (RUN_ID % 1000), username: `e2e-drafts-a-${RUN_ID}` };
const PERSON_B = { id: 31000 + (RUN_ID % 1000), username: `e2e-drafts-b-${RUN_ID}` };

/** @param {import('@playwright/test').Page} page @param {{id: number, username: string}} person */
const signIn = (page, person) =>
  loginAs(page, 'admin', person.id, { username: person.username, name: person.username });

/** @param {import('@playwright/test').Page} page @param {string} segmentId */
const rowOf = (page, segmentId) =>
  page.locator(`#segments-body tr[data-segment-id="${segmentId}"]`);

/** Both background loads (loadTermData, loadRepetitions); each re-renders the table. */
const backgroundLoads = (page) =>
  Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`${MODULE_URL}/terms`)),
    page.waitForResponse((r) => r.url().endsWith(`${MODULE_URL}/repetitions`)),
  ]);

/**
 * Open the unit by deep link, so a reload reopens it. Returns once both background loads have answered: a restore
 * prompt, when there is one, comes before them (restoreDraft runs inside loadModule, before loadTermData).
 * @param {import('@playwright/test').Page} page
 * @param {'goto'|'reload'} how
 */
async function openUnit(page, how) {
  const background = backgroundLoads(page);
  if (how === 'goto') await page.goto(`/editor?book=${BOOK}&chapter=${CHAPTER}&module=${MODULE}`);
  else await page.reload();
  await expect(page.locator('#segments-body tr').first()).toBeVisible({ timeout: 10000 });
  await background;
}

/** This spec's row, with `suffix` appended to its text (screened for the save route's backstop). */
async function claimedRow(page, suffix) {
  const res = await page.request.get(MODULE_URL);
  expect(res.ok()).toBe(true);
  return pickPastReservedBlock((await res.json()).segments, 'drafts-per-person', { suffix });
}

/** The page's per-person key namespace for `ns`, once it knows who is signed in. */
const scopeOf = (page, ns) =>
  page.evaluate(async (n) => {
    await window.userStorage.ready();
    return window.userStorage.scope(n);
  }, ns);

/** Every seg-draft key, of anyone, whose value holds `text`. */
const draftKeysHolding = (page, text) =>
  page.evaluate(
    (t) =>
      Object.keys(localStorage).filter(
        (k) => k.startsWith('seg-draft:') && (localStorage.getItem(k) || '').includes(t)
      ),
    text
  );

/** Whether any textarea's value, or the page's text, holds `text`: a restored draft lives in a textarea's value. */
const onPage = (page, text) =>
  page.evaluate(
    (t) =>
      [...document.querySelectorAll('textarea')].some((ta) => ta.value.includes(t)) ||
      document.body.innerText.includes(t),
    text
  );

/** The queue item stored under `key` whose body holds `text`, or null. */
const queuedHolding = (page, key, text) =>
  page.evaluate(
    ({ k, t }) => {
      let list;
      try {
        list = JSON.parse(localStorage.getItem(k) || '[]');
      } catch {
        return null;
      }
      if (!Array.isArray(list)) return null;
      return (
        list.find(
          (item) =>
            item &&
            item.options &&
            typeof item.options.body === 'string' &&
            item.options.body.includes(t)
        ) || null
      );
    },
    { k: key, t: text }
  );

/**
 * Settle every dialog: leaving a pane with unsaved text asks (beforeunload) and a failed save alerts, both accepted;
 * the restore question is accepted; a background re-render's closePanels is declined, so a restored pane stays.
 * Returns the list of `type:message` the page asked, in order.
 */
function answerDialogs(page) {
  const asked = [];
  page.on('dialog', (d) => {
    asked.push(`${d.type()}:${d.message()}`);
    (d.message() === UI.confirm.closePanels ? d.dismiss() : d.accept()).catch(() => {});
  });
  return asked;
}

test.describe('§C218: unsaved text stays with the person who typed it', () => {
  test('a draft is offered only to the person who typed it', async ({ page }) => {
    test.setTimeout(90000);
    const asked = answerDialogs(page);
    const sentinel = `[drafts-per-person-${RUN_ID}-draft]`;

    // A types into the row and leaves the text unsaved; the draft timer stores it.
    await signIn(page, PERSON_A);
    const picked = await claimedRow(page, ` ${sentinel}`);
    await openUnit(page, 'goto');
    const row = rowOf(page, picked.segmentId);
    await expect(async () => {
      await row.locator('button.btn-edit').click({ timeout: 1000 });
      await row.locator('textarea').fill(picked.editedContent, { timeout: 1000 });
    }).toPass({ timeout: 10000 });
    await row.locator('textarea').dispatchEvent('input');
    const scopeA = await scopeOf(page, 'seg-draft:');
    expect(scopeA).toBe(`seg-draft:u=${PERSON_A.id}:`); // the page knows A
    await expect.poll(() => draftKeysHolding(page, sentinel), { timeout: 15000 }).toHaveLength(1);
    const [keyA] = await draftKeysHolding(page, sentinel);
    // Soft, so that on code that writes the bare key the run still reaches B's arm below.
    expect.soft(keyA.startsWith(scopeA), keyA).toBe(true);

    // B, on the same computer, opens the same unit.
    await signIn(page, PERSON_B);
    const beforeB = asked.length;
    await openUnit(page, 'reload');
    expect(await scopeOf(page, 'seg-draft:')).toBe(`seg-draft:u=${PERSON_B.id}:`); // the page knows B
    const askedB = asked.slice(beforeB).filter((m) => !m.startsWith('beforeunload:'));
    expect(askedB).toEqual([]); // no restore prompt, and nothing else asked
    expect(await onPage(page, sentinel)).toBe(false);
    // The draft is still there, under A's key: B's page neither offered it nor removed it.
    expect(await draftKeysHolding(page, sentinel)).toEqual([keyA]);

    // Control: A comes back, and is offered the draft.
    await signIn(page, PERSON_A);
    const beforeA = asked.length;
    await openUnit(page, 'reload');
    expect(asked.slice(beforeA)).toContain(`confirm:${UI.confirm.draftRecovery(1)}`);
    await expect(rowOf(page, picked.segmentId).locator('textarea')).toHaveValue(
      picked.editedContent
    );
  });

  test("A's failed save is not sent under B's sign-in", async ({ page }) => {
    test.setTimeout(120000);
    answerDialogs(page);
    const sentinel = `[drafts-per-person-${RUN_ID}-queue]`;

    await signIn(page, PERSON_A);
    const picked = await claimedRow(page, ` ${sentinel}`);
    await openUnit(page, 'goto');

    // The save route. The first POST (A's live save) answers 500, so saveRetry queues it for A. Every later one is
    // HELD, never answered, until B's page has loaded: A's own replay then neither succeeds nor fails, so its attempt
    // count cannot advance to MAX_ATTEMPTS (3), where the item would be parked and this test would pass vacuously.
    // Once released, a request goes to the real server, so a wrong replay would land and be seen.
    /** @type {{phase: string, body: string}[]} */
    const posts = [];
    /** @type {import('@playwright/test').Route[]} */
    const held = [];
    let phase = 'A';
    let released = false;
    await page.route(`**${MODULE_URL}/edit`, (route) => {
      const request = route.request();
      if (request.method() !== 'POST') return route.continue();
      posts.push({ phase, body: request.postData() || '' });
      if (posts.length === 1) {
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'stub' }),
        });
      }
      if (!released) {
        held.push(route); // never answered: its page is gone by the time anything is released
        return undefined;
      }
      return route.continue();
    });

    const row = rowOf(page, picked.segmentId);
    await expect(async () => {
      await row.locator('button.btn-edit').click({ timeout: 1000 });
      await row.locator('textarea').fill(picked.editedContent, { timeout: 1000 });
    }).toPass({ timeout: 10000 });
    await row.getByRole('button', { name: 'Vista', exact: true }).click();

    // A's own tab replays it (its owner check passed): the replay is the held request.
    await expect.poll(() => held.length, { timeout: 10000 }).toBe(1);
    expect(posts.map((p) => p.body.includes(sentinel))).toEqual([true, true]);
    // Just before the switch: A's queue holds the text, with attempts left, so A's return below can replay it.
    const queueKeyA = await scopeOf(page, 'saveRetryQueue:');
    expect(queueKeyA).toBe(`saveRetryQueue:u=${PERSON_A.id}:`);
    const itemA = await queuedHolding(page, queueKeyA, sentinel);
    expect(itemA).not.toBeNull();
    expect(itemA.attempts).toBeLessThan(3);

    // B signs in on the same computer and the page reloads, which ends A's page and its timers. Still held.
    phase = 'B';
    await signIn(page, PERSON_B);
    await openUnit(page, 'reload');
    const queueKeyB = await scopeOf(page, 'saveRetryQueue:');
    expect(queueKeyB).toBe(`saveRetryQueue:u=${PERSON_B.id}:`); // the page knows B
    released = true;
    // Past saveRetry's whole backoff (1 s + 2 s + 4 s).
    await page.waitForTimeout(8000);
    expect(posts.filter((p) => p.phase === 'B' && p.body.includes(sentinel))).toEqual([]);
    expect(await queuedHolding(page, queueKeyA, sentinel)).not.toBeNull(); // still A's, still queued
    expect(await queuedHolding(page, queueKeyB, sentinel)).toBeNull();

    // Control: A comes back, and the replay is sent, as A's, and lands.
    phase = 'A again';
    await signIn(page, PERSON_A);
    const replay = page.waitForResponse(
      (r) =>
        r.request().method() === 'POST' &&
        r.url().endsWith(`${MODULE_URL}/edit`) &&
        (r.request().postData() || '').includes(sentinel),
      { timeout: 30000 }
    );
    await openUnit(page, 'reload');
    const answer = await replay;
    expect(answer.status()).toBe(200);
    expect(JSON.parse(answer.request().postData() || '{}').replayed).toBe(true);
    const data = await (await page.request.get(MODULE_URL)).json();
    const landed = (data.edits[picked.segmentId] || []).filter((e) =>
      (e.edited_content || '').includes(sentinel)
    );
    expect(landed.map((e) => e.editor_username)).toEqual([PERSON_A.username]);
  });
});

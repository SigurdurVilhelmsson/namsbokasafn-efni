// @ts-check
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');

/**
 * B1 PR 2 (spec §7.15; plan Task 14): the consent page at /research. It reads the editor's consent state and lets a
 * consenting editor withdraw; it records no consent (G1.4's form comes later).
 *
 * The E2E server lists no consent text, so the one state it can answer for a member is "no text listed"; every other
 * state is a stubbed GET. The visitor and read-failure states show the server's own message, so those stubs carry a
 * sentinel the page cannot have made up, in the body shape the route sends (a visitor's text in `message`, a failure's
 * in `error`). Every other expected string is read from the page's own UI object, never repeated here.
 *
 * Withdrawal deletes the editor's research data at once, so its confirmation is in-page: any native dialog fails the
 * test. READ-ONLY: the withdraw POST is always a stub.
 */
const MEMBER_ID = 91401; // seed-fixture.js: provider_id '91401', a member with no consent decision, owned by this spec
const CONSENT = '**/api/research/consent';
const WITHDRAW = '**/api/research/consent/withdraw';
const VERSION = 'v-t14-stub';
const SENTINEL = 't14 server message sentinel';

/** The page's own consent-page strings (the one function, `consented`, is called in the page where it is needed). */
const strings = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      Object.entries(UI.research.consentPage).filter(([, v]) => typeof v === 'string')
    )
  );

/** Answer the consent GET with `status` and `body` for this page. */
async function stubConsent(page, status, body) {
  await page.route(CONSENT, (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  );
}

/** Answer the withdraw POST with `status` and `body`; resolves to the requests it received. */
async function stubWithdraw(page, status, body) {
  const posts = [];
  await page.route(WITHDRAW, async (route) => {
    posts.push({ method: route.request().method(), url: route.request().url() });
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return posts;
}

const stateLine = (page, state) => page.locator(`#research-state[data-state="${state}"]`);

async function openPage(page) {
  const res = await page.goto('/research');
  expect(res && res.status()).toBe(200);
}

let dialogs = [];

test.describe('The consent page (/research)', () => {
  test.beforeEach(async ({ page }) => {
    dialogs = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(`${dialog.type()}: ${dialog.message()}`);
      await dialog.dismiss();
    });
    await loginAs(page, 'editor', MEMBER_ID);
  });

  test.afterEach(() => {
    expect(dialogs, 'the consent page opens no native dialog').toEqual([]);
  });

  test('a member with no consent text listed sees that nothing is recorded, and no withdraw button', async ({
    page,
  }) => {
    await openPage(page);
    const s = await strings(page);
    await expect(stateLine(page, 'no-text')).toHaveText(s.noText);
    await expect(page.locator('#topbar-title')).toHaveText(s.title);
    await expect(page.locator('#research-withdraw')).toBeHidden();
    await expect(page.locator('#research-form-later')).toBeHidden();
  });

  test("a visitor sees the server's own message", async ({ page }) => {
    await stubConsent(page, 403, { error: 'Visitor', message: SENTINEL, visitor: true });
    await openPage(page);
    await expect(stateLine(page, 'visitor')).toHaveText(SENTINEL);
    await expect(page.locator('#research-withdraw')).toBeHidden();
    await expect(page.locator('#research-form-later')).toBeHidden();
  });

  for (const state of ['undecided', 'declined', 'withdrawn']) {
    test(`${state}: the state's line and that the form comes later, with no withdraw button`, async ({
      page,
    }) => {
      await stubConsent(page, 200, {
        state,
        decidedTextVersion: state === 'undecided' ? null : VERSION,
        currentTextVersion: VERSION,
      });
      await openPage(page);
      const s = await strings(page);
      await expect(stateLine(page, state)).toHaveText(s[state]);
      await expect(page.locator('#research-form-later')).toHaveText(s.formLater);
      await expect(page.locator('#research-withdraw')).toBeHidden();
    });
  }

  test("a read failure shows the server's own message", async ({ page }) => {
    await stubConsent(page, 500, { error: SENTINEL });
    await openPage(page);
    await expect(stateLine(page, 'read-failed')).toHaveText(SENTINEL);
    await expect(page.locator('#research-withdraw')).toBeHidden();
    await expect(page.locator('#research-form-later')).toBeHidden();
  });

  test('a read that fails on the network shows the read-failed line, and no withdraw button', async ({
    page,
  }) => {
    await page.route(CONSENT, (route) => route.abort());
    await openPage(page);
    const error = await page.evaluate(() => UI.common.error);
    await expect(stateLine(page, 'read-failed')).toHaveText(error);
    await expect(page.locator('#research-withdraw')).toBeHidden();
    await expect(page.locator('#research-form-later')).toBeHidden();
  });

  // An OK answer whose state the page does not know is drawn as a failed read (research-consent.js render()).
  test('an OK answer with an unknown state shows the read-failed line, and no withdraw button', async ({
    page,
  }) => {
    await stubConsent(page, 200, {
      state: 'bogus',
      decidedTextVersion: null,
      currentTextVersion: VERSION,
    });
    await openPage(page);
    const error = await page.evaluate(() => UI.common.error);
    await expect(stateLine(page, 'read-failed')).toHaveText(error);
    await expect(page.locator('#research-withdraw')).toBeHidden();
    await expect(page.locator('#research-form-later')).toBeHidden();
  });

  test('consented: the version and the button; cancel sends nothing, confirm withdraws and shows the new state', async ({
    page,
  }) => {
    await stubConsent(page, 200, {
      state: 'consented',
      decidedTextVersion: VERSION,
      currentTextVersion: VERSION,
    });
    const posts = await stubWithdraw(page, 200, {
      state: 'withdrawn',
      decidedTextVersion: VERSION,
      currentTextVersion: VERSION,
    });
    await openPage(page);
    const s = await strings(page);
    const consentedLine = await page.evaluate((v) => UI.research.consentPage.consented(v), VERSION);
    const button = page.locator('#research-withdraw');
    const confirm = page.locator('#research-confirm');

    await expect(stateLine(page, 'consented')).toHaveText(consentedLine);
    await expect(button).toHaveText(s.withdrawButton);
    await expect(confirm).toBeHidden();
    await expect(page.locator('#research-form-later')).toBeHidden();

    // The button opens the in-page confirmation; cancel hides it and sends nothing.
    await button.click();
    await expect(page.locator('#research-confirm-text')).toHaveText(s.confirmText);
    await expect(page.locator('#research-confirm-yes')).toHaveText(s.confirmYes);
    await expect(page.locator('#research-confirm-no')).toHaveText(s.confirmNo);
    await page.locator('#research-confirm-no').click();
    await expect(confirm).toBeHidden();
    await expect(button).toBeVisible();
    expect(posts).toEqual([]);

    // Confirm withdraws, then shows the line after a withdrawal and the state the POST answered.
    await button.click();
    await page.locator('#research-confirm-yes').click();
    await expect(page.locator('#research-notice')).toHaveText(s.afterWithdrawal);
    await expect(stateLine(page, 'withdrawn')).toHaveText(s.withdrawn);
    await expect(page.locator('#research-form-later')).toHaveText(s.formLater);
    await expect(button).toBeHidden();
    await expect(confirm).toBeHidden();
    expect(posts.map((p) => [p.method, new URL(p.url).pathname])).toEqual([
      ['POST', '/api/research/consent/withdraw'],
    ]);
  });

  // Design §7.15, §7.3 (AMENDED 2026-11-30): the consent text's "everything recorded is deleted" covers the tick
  // client's own entries in this browser, so a successful withdrawal clears every `research-ticks:` key, and only those.
  test('a successful withdrawal clears every research-ticks: entry in this browser and no other key', async ({
    page,
  }) => {
    await stubConsent(page, 200, {
      state: 'consented',
      decidedTextVersion: VERSION,
      currentTextVersion: VERSION,
    });
    await stubWithdraw(page, 200, {
      state: 'withdrawn',
      decidedTextVersion: VERSION,
      currentTextVersion: VERSION,
    });
    await openPage(page);
    const s = await strings(page);
    await page.evaluate(() => {
      localStorage.setItem(
        'research-ticks:0123456789abcdef0123456789abcdef',
        JSON.stringify({ seq: 4, startMs: 1764504000000, ended: true })
      );
      localStorage.setItem(
        'research-ticks:fedcba9876543210fedcba9876543210',
        JSON.stringify({ seq: 0, startMs: 1764504100000, ended: false })
      );
      localStorage.setItem('research-ticks', 'not an entry: no colon');
      localStorage.setItem('e2e-unrelated-key', 'kept');
    });
    const keys = () =>
      page.evaluate(() =>
        Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      );
    // Control: the entries are there before the withdrawal.
    expect((await keys()).filter((k) => k.startsWith('research-ticks:'))).toHaveLength(2);

    await page.locator('#research-withdraw').click();
    await page.locator('#research-confirm-yes').click();
    await expect(page.locator('#research-notice')).toHaveText(s.afterWithdrawal);
    const after = await keys();
    expect(after.filter((k) => k.startsWith('research-ticks:'))).toEqual([]);
    expect(after).toEqual(expect.arrayContaining(['research-ticks', 'e2e-unrelated-key']));
  });

  test('a 2xx withdrawal whose body cannot be read still clears the research-ticks: entries: it withdrew', async ({
    page,
  }) => {
    await stubConsent(page, 200, {
      state: 'consented',
      decidedTextVersion: VERSION,
      currentTextVersion: VERSION,
    });
    const posts = [];
    await page.route(WITHDRAW, async (route) => {
      posts.push(route.request().method());
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"state":' });
    });
    await openPage(page);
    const ENTRY = 'research-ticks:0123456789abcdef0123456789abcdef';
    await page.evaluate((k) => localStorage.setItem(k, '{"seq":1,"ended":true}'), ENTRY);
    expect(await page.evaluate((k) => localStorage.getItem(k), ENTRY)).not.toBeNull(); // control

    await page.locator('#research-withdraw').click();
    await page.locator('#research-confirm-yes').click();
    await expect.poll(() => posts.length).toBe(1);
    await expect
      .poll(() => page.evaluate((k) => localStorage.getItem(k), ENTRY), { timeout: 5000 })
      .toBeNull();
  });

  // Entries are otherwise removed only by a capture answer, which an editor who is not consenting never gets: a tab
  // still ticking at a withdrawal rewrites its own entry, and a withdrawal made in another browser clears nothing
  // here. So the page clears them whenever it reads a state that is not consented, and never on a failed read.
  const TICK_ENTRY = 'research-ticks:0123456789abcdef0123456789abcdef';
  /** Seed one entry and one unrelated key before the page's own script reads the state. */
  const seedBeforeLoad = (page) =>
    page.addInitScript((k) => {
      localStorage.setItem(k, '{"seq":3,"startMs":1764504000000,"ended":true}');
      localStorage.setItem('e2e-unrelated-key', 'kept');
    }, TICK_ENTRY);
  const stored = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

  for (const state of ['withdrawn', 'undecided', 'declined']) {
    test(`reading the state ${state} clears the research-ticks: entries and no other key`, async ({
      page,
    }) => {
      await seedBeforeLoad(page);
      await stubConsent(page, 200, {
        state,
        decidedTextVersion: state === 'undecided' ? null : VERSION,
        currentTextVersion: VERSION,
      });
      await openPage(page);
      const s = await strings(page);
      await expect(stateLine(page, state)).toHaveText(s[state]);
      expect(await stored(page, TICK_ENTRY)).toBeNull();
      expect(await stored(page, 'e2e-unrelated-key')).toBe('kept');
    });
  }

  test('reading the state consented keeps the research-ticks: entries', async ({ page }) => {
    await seedBeforeLoad(page);
    await stubConsent(page, 200, {
      state: 'consented',
      decidedTextVersion: VERSION,
      currentTextVersion: VERSION,
    });
    await openPage(page);
    const consentedLine = await page.evaluate((v) => UI.research.consentPage.consented(v), VERSION);
    await expect(stateLine(page, 'consented')).toHaveText(consentedLine);
    expect(await stored(page, TICK_ENTRY)).not.toBeNull();
  });

  test('a failed read of the state keeps the research-ticks: entries', async ({ page }) => {
    await seedBeforeLoad(page);
    await stubConsent(page, 500, { error: SENTINEL });
    await openPage(page);
    await expect(stateLine(page, 'read-failed')).toHaveText(SENTINEL);
    expect(await stored(page, TICK_ENTRY)).not.toBeNull();
  });

  // A live interval can always be ended here: the withdraw route needs no listed text, so consented outranks
  // "no text listed" (research-consent.js render()).
  test('consented with no text listed still shows the version and the withdraw button', async ({
    page,
  }) => {
    await stubConsent(page, 200, {
      state: 'consented',
      decidedTextVersion: VERSION,
      currentTextVersion: null,
    });
    await openPage(page);
    const consentedLine = await page.evaluate((v) => UI.research.consentPage.consented(v), VERSION);
    await expect(stateLine(page, 'consented')).toHaveText(consentedLine);
    await expect(page.locator('#research-withdraw')).toBeVisible();
  });

  // A 2xx withdrew, but an unreadable answer cannot say what the state now is: the page reads it again and shows
  // the truth, with no error and no claim of deletion.
  test('a 2xx withdrawal whose body cannot be read re-reads the state: withdrawn, with no error', async ({
    page,
  }) => {
    const reads = [];
    await page.route(CONSENT, (route) => {
      reads.push(route.request().method());
      const state = reads.length === 1 ? 'consented' : 'withdrawn';
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ state, decidedTextVersion: VERSION, currentTextVersion: VERSION }),
      });
    });
    await page.route(WITHDRAW, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"state":' })
    );
    await openPage(page);
    const s = await strings(page);
    const consentedLine = await page.evaluate((v) => UI.research.consentPage.consented(v), VERSION);
    await expect(stateLine(page, 'consented')).toHaveText(consentedLine);

    await page.locator('#research-withdraw').click();
    await page.locator('#research-confirm-yes').click();
    await expect(stateLine(page, 'withdrawn')).toHaveText(s.withdrawn);
    expect(reads).toEqual(['GET', 'GET']);
    await expect(page.locator('#research-error')).toBeHidden();
    await expect(page.locator('#research-notice')).toBeHidden();
    await expect(page.locator('#research-confirm')).toBeHidden();
    await expect(page.locator('#research-withdraw')).toBeHidden();
  });

  // The double failure: the withdrawal answered 2xx with an unreadable body, and the re-read fails too. The page
  // cannot say what the state now is, so it says the read failed, with no button and no open confirmation: nothing
  // can send the withdrawal a second time.
  test('a 2xx withdrawal with an unreadable body whose re-read fails shows the read-failed line, and no way to resend', async ({
    page,
  }) => {
    const reads = [];
    await page.route(CONSENT, (route) => {
      reads.push(route.request().method());
      return reads.length === 1
        ? route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              state: 'consented',
              decidedTextVersion: VERSION,
              currentTextVersion: VERSION,
            }),
          })
        : route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: SENTINEL }),
          });
    });
    const posts = [];
    await page.route(WITHDRAW, (route) => {
      posts.push(route.request().method());
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"state":' });
    });
    await openPage(page);
    const consentedLine = await page.evaluate((v) => UI.research.consentPage.consented(v), VERSION);
    await expect(stateLine(page, 'consented')).toHaveText(consentedLine);

    await page.locator('#research-withdraw').click();
    await page.locator('#research-confirm-yes').click();
    await expect(stateLine(page, 'read-failed')).toHaveText(SENTINEL);
    expect(reads).toEqual(['GET', 'GET']);
    expect(posts).toEqual(['POST']);
    await expect(page.locator('#research-withdraw')).toBeHidden();
    await expect(page.locator('#research-confirm')).toBeHidden();
    await expect(page.locator('#research-error')).toBeHidden();
    await expect(page.locator('#research-notice')).toBeHidden();
  });

  test("a failed withdrawal shows the server's message and claims no deletion", async ({
    page,
  }) => {
    await stubConsent(page, 200, {
      state: 'consented',
      decidedTextVersion: VERSION,
      currentTextVersion: VERSION,
    });
    const posts = await stubWithdraw(page, 500, { error: SENTINEL });
    await openPage(page);
    const consentedLine = await page.evaluate((v) => UI.research.consentPage.consented(v), VERSION);
    await expect(stateLine(page, 'consented')).toHaveText(consentedLine);
    const ENTRY = 'research-ticks:0123456789abcdef0123456789abcdef';
    await page.evaluate((k) => localStorage.setItem(k, '{"seq":1,"ended":true}'), ENTRY);

    await page.locator('#research-withdraw').click();
    await page.locator('#research-confirm-yes').click();
    await expect(page.locator('#research-error')).toHaveText(SENTINEL);
    expect(posts).toHaveLength(1);
    // Nothing was deleted, so the browser's own entries stay too.
    expect(await page.evaluate((k) => localStorage.getItem(k), ENTRY)).not.toBeNull();
    await expect(page.locator('#research-notice')).toBeHidden();
    await expect(stateLine(page, 'consented')).toHaveText(consentedLine);
    await expect(page.locator('#research-withdraw')).toBeVisible();
    await expect(page.locator('#research-confirm')).toBeHidden();
  });

  test('the profile page links to /research', async ({ page }) => {
    await page.goto('/profile');
    const s = await strings(page);
    const link = page.locator('a#profile-research-link');
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', '/research');
    await expect(link).toHaveText(s.title);
  });
});

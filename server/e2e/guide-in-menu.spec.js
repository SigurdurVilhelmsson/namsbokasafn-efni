// @ts-check
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');

/**
 * §C307 IR-23: "Leiðbeiningar" in the menu opens the editor guide's page in Ritstjóri ([USER] 2026-12-27; until then
 * the file on GitHub), in a new tab, so the page the reader works on stays as it is. READ-ONLY.
 */
/** @param {import('@playwright/test').Page} page */
const link = (page) => page.locator('#app-sidebar').getByRole('link', { name: 'Leiðbeiningar' });

for (const role of /** @type {const} */ (['viewer', 'editor', 'head-editor', 'admin'])) {
  test(`${role}: the menu has it`, async ({ page }) => {
    await loginAs(page, role);
    await page.goto('/profile');
    await expect(link(page)).toBeVisible();
    await expect(link(page)).toHaveAttribute('href', '/guide');
    await expect(link(page)).not.toHaveClass(/active/); // control for the test below
  });
}

test('it opens beside the page, never in its place, and with our menu', async ({
  page,
  context,
}) => {
  await loginAs(page, 'editor');
  await page.goto('/');
  const [opened] = await Promise.all([context.waitForEvent('page'), link(page).click()]);
  await opened.waitForLoadState();
  expect(new URL(opened.url()).pathname).toBe('/guide');
  expect(new URL(opened.url()).host).toBe(new URL(page.url()).host);
  expect(await opened.evaluate(() => window.opener)).toBeNull();
  await expect(link(opened)).toBeVisible();
  await expect(link(opened)).toHaveClass(/active/);
  await expect(opened.locator('#topbar-title')).toHaveText('Leiðbeiningar');
  expect(new URL(page.url()).pathname).toBe('/');
});

test('someone signed out does not see it on the feedback page, which has the same menu', async ({
  page,
}) => {
  const answered = page.waitForResponse((r) => r.url().includes('/api/auth/'));
  await page.goto('/feedback');
  await answered;
  await expect(page.locator('#app-sidebar a[href="/feedback"]')).toBeVisible(); // control: the menu is drawn
  await expect(page.locator('#app-sidebar a[href="/login"]')).toBeVisible(); // control: signed out
  await expect(page.locator('#app-sidebar a[href="/guide"]')).toHaveCount(1); // control: it is there, hidden
  await expect(page.locator('#app-sidebar a[href="/guide"]')).toBeHidden();
});

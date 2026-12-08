// @ts-check
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');

/**
 * The term popup, end to end (§C305 slice 2). A highlighted term's popup opens through the segment editor's one
 * delegated click dispatcher, which hands `showTermPopup` its id as a NUMBER: a string id would be silently
 * refused (the handler compares ids with ===) and the popup would never open.
 *
 * seed-fixture.js plants the two concepts used here ('toys' and 'ancestors', both in m68664's opening paragraph);
 * the Icelandic strings below are duplicated from there on purpose, so a disagreement fails loudly.
 */
test.describe('Term popup', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'admin');
  });

  test('opens on a highlighted term, switches to a second term, and closes', async ({ page }) => {
    await page.goto('/editor');
    await page.waitForLoadState('networkidle');
    await page.locator('#book-select').selectOption('efnafraedi-2e');
    const chapterSelect = page.locator('#chapter-select');
    await expect
      .poll(() => chapterSelect.locator('option').count(), { timeout: 10000 })
      .toBeGreaterThan(1);
    await chapterSelect.selectOption('1');
    await page.locator('.module-card[data-module-id="m68664"]').click();

    const popup = page.locator('#term-popup');
    const toys = page.locator('.term-highlight', { hasText: /^toys$/ }).first();
    await expect(toys).toBeVisible({ timeout: 15000 });
    await toys.click();
    await expect(popup).toHaveClass(/active/);
    await expect(page.locator('#term-popup-en')).toHaveText('toys');
    await expect(page.locator('#term-popup-body')).toContainText('leikföng-e2e-seed');

    // A second highlighted term while the popup is open: the popup shows it and stays open.
    const ancestors = page.locator('.term-highlight', { hasText: /^ancestors$/ }).first();
    await ancestors.click();
    await expect(popup).toHaveClass(/active/);
    await expect(page.locator('#term-popup-en')).toHaveText('ancestors');
    await expect(page.locator('#term-popup-body')).toContainText('forfeður-e2e-seed');

    await page.locator('.term-popup-close').click();
    await expect(popup).not.toHaveClass(/active/);
  });
});

// @ts-check
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');

/**
 * §C305 slice 1: the chapter card, the chapter-detail header and the Kafli tab
 * show one chapter status. The row they read is planted by seed-fixture.js.
 */
test.describe('Books: one chapter status in three places', () => {
  test('card, header and Kafli tab show the same word', async ({ page }) => {
    await loginAs(page, 'admin');
    await page.goto('/library');

    await page.locator('.book-card', { hasText: 'Efnafræði 2e' }).click();
    const card = page.locator('.chapter-card', { hasText: 'E2E status chapter' });
    const cardBadge = card.locator('.chapter-card-badge, .stage-pill');
    await expect(cardBadge.first()).toBeVisible();
    const T = ((await cardBadge.first().textContent()) || '').trim();
    expect(['Klárt', 'Í vinnslu', 'Ekki byrjað']).toContain(T);

    await card.click();
    await expect(page.locator('#chapter-detail-badge')).toHaveText(T);

    await page.locator('.library-tab[data-view="chapter"]').click();
    await page.locator('#cv-book-select').selectOption('efnafraedi-2e');
    await expect(page.locator('#cv-chapter-select option[value="1"]')).toHaveCount(1);
    await page.locator('#cv-chapter-select').selectOption('1');
    await page.locator('#cv-load-btn').click();
    await expect(page.locator('#cv-chapter-status')).toHaveText(T);
  });
});

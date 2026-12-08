// @ts-check
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');

/**
 * §C305 slice 1: the chapter card, the chapter-detail header and the Kafli tab show one chapter status,
 * by one rule. The rows they read are planted by seed-fixture.js: chapter 21 of efnafraedi-2e has MT
 * pipeline progress and no faithful files, so the rule reads "Í vinnslu" through the pipeline fallback,
 * where the old header rule read "Ekki hafið". Chapter 20 has no book_chapters row.
 */
const WORD = 'Í vinnslu';

async function openCard(page) {
  await loginAs(page, 'admin');
  await page.goto('/library');
  await page.locator('.book-card', { hasText: 'Efnafræði 2e' }).click();
  const card = page.locator('.chapter-card', { hasText: 'E2E status chapter' });
  const pill = card.locator('.stage-pill');
  await expect(pill).toHaveClass(/in-progress/);
  await expect(pill).toHaveText(WORD);
  return card;
}

test.describe('Books: one chapter status in three places', () => {
  test('header shows the card status', async ({ page }) => {
    const card = await openCard(page);
    await card.click();
    await expect(page.locator('#chapter-detail-badge')).toHaveText(WORD);
  });

  test('Kafli tab shows the card status', async ({ page }) => {
    await openCard(page);
    await page.goto('/library?view=chapter&book=efnafraedi-2e&chapter=21');
    await expect(page.locator('#cv-chapter-status')).toHaveText(WORD);
  });

  test('Kafli tab paints nothing for a chapter without a row', async ({ page }) => {
    await loginAs(page, 'admin');
    await page.goto('/library?view=chapter&book=efnafraedi-2e&chapter=20');
    // It starts as "Hleður...", so an empty value means the null paint ran.
    await expect(page.locator('#cv-chapter-status')).toHaveText('');
  });
});

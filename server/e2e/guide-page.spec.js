// @ts-check
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');

/**
 * §C307 IR-23: the editor guide as a page of Ritstjóri, as a browser shows it. What the page holds is
 * server/__tests__/guidePage.test.js's. READ-ONLY.
 */

/** Where the title bar ends and an element begins, in the window. @param {import('@playwright/test').Page} page */
const places = (page, /** @type {string} */ id) =>
  page.evaluate((id) => {
    const bar = /** @type {Element} */ (document.querySelector('.topbar')).getBoundingClientRect();
    const el = /** @type {Element} */ (document.getElementById(id)).getBoundingClientRect();
    return { bar: bar.bottom, top: el.top, height: window.innerHeight };
  }, id);

/** The heading stands below the title bar, in the upper half of the window. */
async function expectInView(
  /** @type {import('@playwright/test').Page} */ page,
  /** @type {string} */ id
) {
  await expect
    .poll(async () => {
      const { bar, top, height } = await places(page, id);
      return top >= bar && top < height / 2;
    })
    .toBe(true);
}

test.beforeEach(async ({ page }) => {
  await loginAs(page, 'editor');
});

test('an address with a heading in it opens at that heading', async ({ page }) => {
  await page.goto('/guide#sniðmerki');
  await expect(page.locator('#app-sidebar')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sniðmerki' })).toBeInViewport();
  await expectInView(page, 'sniðmerki');
  await page.waitForLoadState('networkidle'); // the pictures above it have loaded, and it has not moved
  await expectInView(page, 'sniðmerki');
});

test('the table of contents leads to each part, and stays beside the text', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/guide');
  const contents = page.getByRole('navigation', { name: 'Efnisyfirlit' });
  await contents.getByRole('link', { name: 'Sniðmerki' }).click();
  await expectInView(page, 'sniðmerki');
  await expect(contents.getByRole('link', { name: '1. Til að byrja' })).toBeInViewport();
  await contents.getByRole('link', { name: 'Flýtileiðbeiningar' }).click();
  await expect(page.getByRole('heading', { name: 'Flýtileiðbeiningar' })).toBeInViewport();
});

test('every picture is shown', async ({ page }) => {
  await page.goto('/guide');
  const pictures = page.locator('.guide-text img');
  expect(await pictures.count()).toBeGreaterThan(0);
  for (const picture of await pictures.all()) {
    await picture.scrollIntoViewIfNeeded();
    const said = [await picture.getAttribute('width'), await picture.getAttribute('height')];
    await expect
      .poll(() =>
        picture.evaluate((/** @type {HTMLImageElement} */ i) => [i.naturalWidth, i.naturalHeight])
      )
      .toEqual(said.map(Number));
  }
});

test('the pictures are served alone, not the folder above them', async ({ page }) => {
  const status = async (/** @type {string} */ url) => (await page.request.get(url)).status();
  expect(await status('/guide/screenshots/02-home.png')).toBe(200); // control
  expect(await status('/guide/README.md')).toBe(404);
  expect(await status('/guide/screenshots/..%2FREADME.md')).not.toBe(200);
});

test('the pictures do not spend the budget an editor’s saves use', async ({ page }) => {
  // Everyone behind a school's address shares one budget, and a page view asks for every picture (middleware/rateLimits.js).
  const counted = async (/** @type {string} */ url) => {
    const res = await page.request.get(url);
    expect(res.status(), url).toBe(200);
    return 'ratelimit-remaining' in res.headers();
  };
  expect(await counted('/guide')).toBe(true); // control: a counted answer says so
  expect(await counted('/guide/screenshots/02-home.png')).toBe(false);
});

test('the headings start one level below the menu’s site name, and none is skipped', async ({
  page,
}) => {
  await page.goto('/guide');
  await expect(page.locator('#app-sidebar')).toBeVisible();
  await expect(page.getByRole('main')).toHaveCount(1);
  const levels = await page
    .locator('h1, h2, h3, h4, h5, h6')
    .evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
  expect(levels.slice(0, 2)).toEqual([1, 2]);
  expect(levels.filter((l) => l === 1)).toHaveLength(1);
  expect(levels.filter((l, i) => i > 0 && l > levels[i - 1] + 1)).toEqual([]);
});

for (const width of [1280, 1100, 1024, 768, 390]) {
  test(`at ${width} px nothing is wider than the page`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/guide');
    await expect(page.locator('.topbar')).toBeVisible();
    const {
      page: whole,
      text,
      column,
    } = await page.evaluate(() => {
      const box = (/** @type {string} */ s) =>
        /** @type {Element} */ (document.querySelector(s)).getBoundingClientRect();
      return {
        page: document.documentElement.scrollWidth,
        text: box('.guide-text').width,
        column: box('.guide').width,
      };
    });
    expect(whole).toBeLessThanOrEqual(width);
    expect(text).toBeLessThanOrEqual(column);
    expect(text).toBeGreaterThan(300);
  });
}

test('the line that shows the workflow is read whole, without scrolling it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/guide');
  const box = page.locator('.guide-text pre');
  await expect(box).toHaveCount(1);
  expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test('a phone gets the chapters above the text, without their sections', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/guide');
  const contents = page.getByRole('navigation', { name: 'Efnisyfirlit' });
  await expect(contents.getByRole('link', { name: '1. Til að byrja' })).toBeVisible();
  await expect(contents.getByRole('link', { name: 'Sniðmerki' })).toBeHidden();
  await contents.getByRole('link', { name: '5. Orðasafn' }).click();
  await expectInView(page, '5-orðasafn');
});

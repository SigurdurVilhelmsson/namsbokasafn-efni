// @ts-check
const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers/auth');

/**
 * Register §C267, [USER]'s ruling of 2026-11-29 (option A): the segment editor does not show the term QA
 * issues (the module's "hugtakavandamál" chip, the "Hugtakavandamál" filter and the per-segment list)
 * until the QA population is defined. Measured first on the served chemistry text: 1.12 issues per
 * segment, 44.7% of segments flagged, and at least a third of the missing and tie flags on correct text.
 *
 * READ-ONLY. GET /terms is stubbed with two matches and two issues, so every absence below is paired with
 * a control showing the issue data reached the page (the "hugtök" chip counts the stubbed matches). The
 * real route is asked separately: the issues are still computed, only their display is off.
 */
const BOOK = '__e2e-fixture__';
const CHAPTER = '1';
const MODULE = 'm68664';
const MODULE_URL = `/api/segment-editor/${BOOK}/${CHAPTER}/${MODULE}`;

const match = (english) => ({
  headwordId: 1,
  english,
  icelandic: 'próforð',
  subjects: ['chemistry'],
  status: 'approved',
  isPrimary: true,
  isFallback: false,
  isTied: false,
  position: 0,
  translations: [
    { id: 1, icelandic: 'próforð', subjects: ['chemistry'], status: 'approved', isPrimary: true },
  ],
});

test('the term issue flags are not shown, though the issues reach the page', async ({ page }) => {
  await loginAs(page, 'admin');
  const moduleRes = await page.request.get(MODULE_URL);
  expect(moduleRes.ok()).toBe(true);
  const segs = (await moduleRes.json()).segments.filter((s) => s.hasTranslation).slice(0, 2);
  expect(segs).toHaveLength(2);

  const termMatches = {
    [segs[0].segmentId]: {
      matches: [match('zzterm-one')],
      issues: [
        {
          type: 'missing',
          english: 'zzterm-one',
          expected: 'próforð',
          message: '„zzterm-one“ → „próforð“ fannst ekki',
        },
      ],
    },
    [segs[1].segmentId]: {
      matches: [match('zzterm-two')],
      issues: [
        {
          type: 'alternative',
          english: 'zzterm-two',
          expected: 'próforð',
          used: 'annað',
          message: '„zzterm-two“ → „próforð“ (notað: „annað“)',
        },
      ],
    },
  };
  await page.route(`**${MODULE_URL}/terms`, (route) =>
    route.fulfill({ json: { moduleId: MODULE, termMatches } })
  );

  const terms = page.waitForResponse((r) => r.url().endsWith(`${MODULE_URL}/terms`));
  await page.goto(`/editor?book=${BOOK}&chapter=${CHAPTER}&module=${MODULE}`);
  await expect(page.locator('#segments-body tr').first()).toBeVisible({ timeout: 15000 });
  await terms;

  // Control: the stubbed term data reached the page.
  await expect(page.locator('#stats-bar .stat-chip.terms')).toContainText('2');

  // The three surfaces of the ruling.
  await expect(page.locator('#stats-bar .stat-chip.term-issues')).toHaveCount(0);
  await expect(page.locator('#filter-type option[value="term-issues"]')).toHaveCount(0);
  await expect(page.locator('#filter-type option[value="pending"]')).toHaveCount(1); // control
  await expect(
    page.locator('#segments-body .term-issue.missing, #segments-body .term-issue.alternative')
  ).toHaveCount(0);
});

test('the issues are still computed: GET /terms carries them', async ({ page }) => {
  await loginAs(page, 'admin');
  const res = await page.request.get(`${MODULE_URL}/terms`);
  expect(res.ok()).toBe(true);
  const { termMatches } = await res.json();
  const entries = Object.values(termMatches);
  expect(entries.length).toBeGreaterThan(0);
  for (const e of entries) expect(Array.isArray(e.issues)).toBe(true);
});

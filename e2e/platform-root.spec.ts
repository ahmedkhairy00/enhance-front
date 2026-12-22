import { expect, test } from '@playwright/test';

/**
 * The platform's own front page is not a workspace site, and nothing about the address may make it look like one.
 *
 * The page carries its own header, and every section link in it is a fragment: #desk, #offer, #limits. A fragment
 * used to count as "not the root", so clicking a section link put a workspace's header above the landing page's own
 * one - two headers stacked, the upper one carrying a brokerage's nav. A query parameter did the same once and was
 * fixed in its own commit; these hold both suffixes at once, so neither comes back when the check changes again.
 */

const WORKSPACE_HEADER = 'app-root > nx-header';
const LANDING_HEADER = 'app-platform-home header.top';

/** The page is server-rendered, so give hydration its beat before deciding which header the client drew. */
async function settled(page: import('@playwright/test').Page): Promise<void> {
  await expect(page.locator(LANDING_HEADER)).toBeVisible();
  await page.waitForTimeout(800);
}

test('the root draws the landing header and no workspace header', async ({ page }) => {
  await page.goto('/');
  await settled(page);
  await expect(page.locator(WORKSPACE_HEADER)).toHaveCount(0);
});

test('a section link leaves the landing with its own header only', async ({ page }, testInfo) => {
  // Below 1000px the landing's own nav is display:none, so there is no section link to click on a phone; the
  // direct-load case below holds the same invariant at both widths.
  test.skip(testInfo.project.name !== 'desk-1440', 'the landing nav is hidden below 1000px');
  await page.goto('/');
  await settled(page);
  await page.locator('header.top a', { hasText: 'The desk' }).first().click();
  await expect(page).toHaveURL(/#desk$/);
  await settled(page);
  await expect(page.locator(WORKSPACE_HEADER)).toHaveCount(0);
});

test('a direct load of a section address is still the platform page', async ({ page }) => {
  await page.goto('/#desk');
  await settled(page);
  await expect(page.locator(WORKSPACE_HEADER)).toHaveCount(0);
});

test('a tracking parameter is still the platform page', async ({ page }) => {
  await page.goto('/?utm_source=newsletter&utm_medium=email');
  await settled(page);
  await expect(page.locator(WORKSPACE_HEADER)).toHaveCount(0);
});

test('a workspace site keeps its own header', async ({ page }) => {
  // The rule above must not be read as "no header anywhere": a workspace's site still draws its own.
  await page.goto('/s/harness-live');
  await expect(page.locator(WORKSPACE_HEADER)).toBeVisible();
  await expect(page.locator(LANDING_HEADER)).toHaveCount(0);
});

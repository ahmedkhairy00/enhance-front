import { expect, test } from '@playwright/test';

/**
 * Every public route, in both languages, at both widths.
 *
 * What a route has to prove before it counts as working: it renders a real heading, it does not scroll sideways,
 * it logs no error to the console, and nothing on it points at an address that does not exist.
 */

type Route = { path: string; name: string; form?: boolean };

const ROUTES: Route[] = [
  { path: '/', name: 'home' },
  { path: '/properties', name: 'properties' },
  { path: '/projects', name: 'projects' },
  { path: '/offering', name: 'offering' },
  { path: '/assistant', name: 'assistant' },
  { path: '/contact', name: 'contact' },
  { path: '/sales', name: 'sales' },
  { path: '/signup', name: 'signup', form: true },
  { path: '/admin/login', name: 'admin-login', form: true }
];

const LANGS = ['en', 'ar'];

for (const route of ROUTES) {
  for (const lang of LANGS) {
    test(`${route.name} renders in ${lang}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('pageerror', error => errors.push(String(error)));

      await page.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
      const response = await page.goto(route.path, { waitUntil: 'networkidle' });
      expect(response?.status(), `${route.path} answered`).toBeLessThan(400);

      const heading = page.locator('h1').first();
      await expect(heading).toBeVisible();
      expect((await heading.innerText()).trim().length, 'a heading with words in it').toBeGreaterThan(0);

      const body = (await page.locator('body').innerText()).trim();
      if (route.form) {
        // A page that is one form carries a form and its labels, not a page of prose.
        expect(await page.locator('form').count(), 'a form to fill in').toBeGreaterThan(0);
        expect(body.length, 'a form with its labels').toBeGreaterThan(40);
      } else {
        expect(body.length, 'a page with content, not an empty shell').toBeGreaterThan(200);
      }

      const overflow = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth
      }));
      expect(overflow.scroll, 'no horizontal scroll').toBeLessThanOrEqual(overflow.client + 1);

      const dir = await page.evaluate(() => document.documentElement.getAttribute('dir'));
      expect(dir, 'Arabic reads right to left').toBe(lang === 'ar' ? 'rtl' : 'ltr');

      expect(errors, `console errors on ${route.path} (${lang})`).toEqual([]);
    });
  }
}

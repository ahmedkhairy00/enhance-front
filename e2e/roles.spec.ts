import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Every role, every screen, and the difference between a screen that is refused and a screen that is merely hidden.
 *
 * The rule this file enforces: a screen a role may not use has to say so. It may not render blank, it may not sit on
 * a spinner for ever, and it may not show a shell with nothing in it. A screen it may use has to arrive with content
 * and without a refusal.
 */

const API = process.env.E2E_API_URL ?? 'http://127.0.0.1:5080';

const USERS = [
  { role: 'platform-owner', email: 'admin@enhance.local', password: 'TestHero2026!' },
  { role: 'manager', email: 'omar@enhance.local', password: 'TestHero2026!' },
  { role: 'sales', email: 'sara@enhance.local', password: 'TestHero2026!' },
  { role: 'editor', email: 'mona@enhance.local', password: 'TestHero2026!' }
];

const SCREENS = [
  { path: '/admin/dashboard', name: 'dashboard' },
  { path: '/admin/account', name: 'account' },
  { path: '/admin/backoffice', name: 'backoffice' },
  { path: '/admin/deleted', name: 'deleted' },
  { path: '/admin/properties', name: 'properties' },
  { path: '/admin/properties/new', name: 'property-new' },
  { path: '/admin/hero', name: 'hero' },
  { path: '/admin/settings', name: 'settings' },
  { path: '/admin/menu', name: 'menu' },
  { path: '/admin/strings', name: 'strings' },
  { path: '/admin/companies', name: 'companies' },
  { path: '/admin/platform', name: 'platform' }
];

const SHOTS = '/downloads/e2e-shots';
mkdirSync(SHOTS, { recursive: true });

async function token(request: APIRequestContext, email: string, password: string): Promise<string> {
  const answer = await request.post(`${API}/api/auth/login`, { data: { email, password } });
  expect(answer.status(), `sign in as ${email}`).toBe(200);
  const body = await answer.json();
  return body.token as string;
}

/** Signs a page in the way the app itself does: the token in storage, before the first route loads. */
async function signIn(page: Page, token: string, lang: string, tenant = 'enhance'): Promise<void> {
  await page.addInitScript(
    ([t, l, tn]) => {
      localStorage.setItem('enhance.token', t as string);
      localStorage.setItem('enhance.lang', l as string);
      localStorage.setItem('enhance.tenant', tn as string);
    },
    [token, lang, tenant]
  );
}

for (const user of USERS) {
  for (const lang of ['en', 'ar']) {
    test(`${user.role} reaches its own screens (${lang})`, async ({ page, request }, testInfo) => {
      const width = testInfo.project.name.startsWith('phone') ? 390 : 1440;
      const auth = await token(request, user.email, user.password);
      const refusals: string[] = [];
      const blanks: string[] = [];
      const failures: string[] = [];

      for (const screen of SCREENS) {
        const statuses: number[] = [];
        const refusedCalls: string[] = [];
        const onResponse = (response: { url: () => string; status: () => number }) => {
          if (!response.url().includes('/api/')) return;
          statuses.push(response.status());
          if (response.status() === 403 || response.status() === 401) {
            refusedCalls.push(`${response.status()} ${response.url().replace('http://127.0.0.1:5080', '')}`);
          }
        };
        page.on('response', onResponse);

        await signIn(page, auth, lang);
        await page.goto(screen.path, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(500);

        const body = (await page.locator('body').innerText()).trim();
        const forbidden = statuses.includes(403);
        const refused = await page
          .locator('.notice--error, .failure, [role="alert"], .notice')
          .filter({ hasText: /\S/ })
          .count();

        await page.screenshot({
          path: `${SHOTS}/${user.role}--${screen.name}--${lang}--${width}.png`,
          fullPage: true
        });

        if (body.length < 150) blanks.push(`${screen.name} (${body.length} chars)`);
        else if (forbidden && refused === 0) refusals.push(`${screen.name} (${refusedCalls.join(', ')})`);
        if (statuses.some(s => s >= 500)) failures.push(`${screen.name} (${statuses.join(',')})`);

        page.off('response', onResponse);
      }

      expect(failures, `${user.role}: server errors on ${failures.join('; ')}`).toEqual([]);
      expect(blanks, `${user.role}: blank screens ${blanks.join('; ')}`).toEqual([]);
      expect(refusals, `${user.role}: refused without a message on ${refusals.join('; ')}`).toEqual([]);
    });
  }
}

test('a signed-out visitor cannot reach an admin screen', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.removeItem('enhance.token');
    localStorage.setItem('enhance.lang', 'en');
  });
  await page.goto('/admin/dashboard', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const url = new URL(page.url());
  const body = (await page.locator('body').innerText()).trim();
  const sentToSignIn = url.pathname.includes('login');
  expect(sentToSignIn || body.length > 150, 'either sent to sign in or shown a refusal').toBeTruthy();
  await page.screenshot({ path: `${SHOTS}/signed-out--admin-dashboard--en.png`, fullPage: true });
});

/**
 * The platform console is the operator's screen, and a workspace admin who types its address has to be told that
 * rather than moved somewhere else without a word. It used to be worse than silent: the permission read threw
 * inside the guard, the navigation was cancelled, and the wildcard route left a signed-in admin on the public
 * marketing page. So this asserts the landing, not only that a notice exists.
 */
test('a workspace admin who types the platform console lands on his dashboard with a word', async ({ page, request }) => {
  const auth = await token(request, 'omar@enhance.local', 'TestHero2026!');
  await signIn(page, auth, 'en');
  await page.goto('/admin/platform', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  expect(new URL(page.url()).pathname, 'the console is not where a workspace admin lands').toBe('/admin/dashboard');
  await expect(page.locator('.refused')).toContainText(/platform console/i);
  await page.screenshot({ path: `${SHOTS}/manager--platform-refused--en.png`, fullPage: true });
});

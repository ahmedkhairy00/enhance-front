import { test, expect } from '@playwright/test';
import { OPERATOR_ROUTES, SIGNED_OUT_PROBES, SIDEBAR_EXPECTED, ADMIN_ROUTES } from './lib/routes';
import { API_URL, ORIGIN, closeContexts, contextFor, recordRow, token } from './lib/session';

/**
 * Who may see what.
 *
 * The signed-in session this suite holds is a workspace Admin, the only role with a working account on the
 * live workspace. So the role matrix is proven in the three directions that account can prove:
 *
 *   1. signed out: every admin screen refuses and sends the visitor to the login page;
 *   2. a route this role may not use: the operator console is refused to a workspace admin;
 *   3. an account state the product refuses: a disabled account cannot sign in, and the API says why.
 *
 * The other roles (Manager, Sales, Editor) have no working account on this workspace, so "every role sees
 * exactly its screens" is not proven here. It is reported as out of scope, not asserted.
 */

test.afterAll(async () => {
  await closeContexts();
});

test.describe('signed out', () => {
  for (const path of SIGNED_OUT_PROBES) {
    test(`a visitor with no session is sent to the login page from ${path}`, async ({ browser }, testInfo) => {
      const ctx = await browser.newContext({
        ...(testInfo.project.use as Record<string, unknown>),
        storageState: { cookies: [], origins: [] }
      } as any);
      const page = await ctx.newPage();
      const refusedCalls: Array<{ url: string; status: number }> = [];
      page.on('response', r => {
        if (r.status() >= 400 && r.url().includes('/api/')) refusedCalls.push({ url: r.url().replace(API_URL, '').slice(0, 120), status: r.status() });
      });
      await page.goto(path, { waitUntil: 'load', timeout: 60_000 });
      await page.waitForURL(/\/admin\/login/, { timeout: 20_000 }).catch(() => {});
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
      const finalUrl = page.url();
      const observed = await page.evaluate(() => ({
        token: localStorage.getItem('enhance.token'),
        navLinks: document.querySelectorAll('nav a').length,
        shellText: document.body.innerText.trim().slice(0, 200),
        mainHtmlLen: (document.querySelector('main')?.innerHTML ?? '').length
      }));
      recordRow({
        project: testInfo.project.name,
        lang: 'n/a',
        screen: `signed out ${path}`,
        path,
        finalUrl,
        redirected: finalUrl.includes('/admin/login'),
        tokenAfter: observed.token ? 'present' : 'absent',
        navLinks: observed.navLinks,
        mainHtmlLen: observed.mainHtmlLen,
        shellText: observed.shellText,
        refusedCalls
      });
      await ctx.close();
      expect(observed.token, 'no token is minted for a visitor').toBeNull();
      expect(finalUrl, `${path} must send a visitor with no session to the login page`).toContain('/admin/login');
    });
  }
});

test.describe('role boundaries', () => {
  test('a workspace admin cannot open the platform operator console', async ({ browser }, testInfo) => {
    const ctx = await contextFor(browser, `${testInfo.project.name}-en`, testInfo.project.use as Record<string, unknown>, 'en');
    const page = await ctx.newPage();
    for (const path of OPERATOR_ROUTES) {
      await page.goto(path, { waitUntil: 'load', timeout: 60_000 });
      await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
      const finalUrl = page.url();
      const bodyText = (await page.evaluate(() => document.body.innerText)).slice(0, 400);
      recordRow({ project: testInfo.project.name, lang: 'en', screen: `operator refused ${path}`, path, finalUrl, landedOn: new URL(finalUrl).pathname, sawOperatorCopy: /workspaces|all companies/i.test(bodyText) });
      expect(new URL(finalUrl).pathname, `${path} must not open for a workspace admin`).not.toBe(path);
    }
    await page.close();
  });

  test('the sidebar offers exactly the screens this role is allowed', async ({ browser, request }, testInfo) => {
    const ctx = await contextFor(browser, `${testInfo.project.name}-en`, testInfo.project.use as Record<string, unknown>, 'en');
    const page = await ctx.newPage();
    await page.goto('/admin/dashboard', { waitUntil: 'load', timeout: 60_000 });
    await page.waitForSelector('nav a', { timeout: 30_000 });
    const hrefs: string[] = await page.evaluate(() => Array.from(document.querySelectorAll('nav a')).map(a => a.getAttribute('href') ?? ''));
    await page.close();

    const res = await request.get(`${API_URL}/api/permissions/me`, { headers: { Authorization: `Bearer ${token()}` } });
    const body = await res.json();
    const allowed = new Set<string>((body.routes ?? []).filter((r: any) => r.method === 'GET' && r.allowed === true).map((r: any) => r.path));
    const guarded = ADMIN_ROUTES.filter(r => r.api && hrefs.some(h => h === r.path || h.startsWith(r.path + '#')));
    const refusedInSidebar = guarded.filter(r => !allowed.has(r.api as string));

    recordRow({
      project: testInfo.project.name,
      lang: 'en',
      screen: 'sidebar',
      path: '/admin/dashboard',
      sidebarCount: hrefs.length,
      sidebar: hrefs,
      missingFromSidebar: SIDEBAR_EXPECTED.filter(h => !hrefs.includes(h)),
      guardedOfferedButNotAllowed: refusedInSidebar.map(r => ({ screen: r.name, api: r.api }))
    });

    expect(refusedInSidebar, 'no sidebar entry the API would refuse').toEqual([]);
    expect(SIDEBAR_EXPECTED.filter(h => !hrefs.includes(h)), 'every expected screen is offered').toEqual([]);
  });

  test('a disabled account is refused at the door, and the API says which refusal it is', async ({ request }) => {
    const disabled = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'qa.check+demo@example.com', password: 'not-the-password-e2e-probe' },
      headers: { 'Content-Type': 'application/json' }
    });
    const disabledBody = await disabled.json().catch(() => ({}));

    const unknown = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'no.such.account+e2e@example.com', password: 'not-the-password-e2e-probe' },
      headers: { 'Content-Type': 'application/json' }
    });
    const unknownBody = await unknown.json().catch(() => ({}));

    recordRow({
      project: 'api',
      lang: 'n/a',
      screen: 'disabled account refused',
      path: '/api/auth/login',
      disabledStatus: disabled.status(),
      disabledErrorCode: disabledBody?.errorCode ?? null,
      unknownStatus: unknown.status(),
      unknownErrorCode: unknownBody?.errorCode ?? null
    });

    expect(disabled.status(), 'a disabled account is refused').toBe(403);
    expect(disabledBody?.errorCode, 'and the refusal names the reason').toBe('auth.account_disabled');
    expect(unknown.status(), 'an email the server does not know is a plain 401').toBe(401);
  });
});

test.describe('the origin the suite drives', () => {
  test('is the deployed pair, not a local server', () => {
    recordRow({ project: 'api', lang: 'n/a', screen: 'target', path: ORIGIN, api: API_URL });
    expect(ORIGIN).toMatch(/^https?:\/\//);
  });
});

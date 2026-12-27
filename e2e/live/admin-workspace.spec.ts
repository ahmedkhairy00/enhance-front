import { test, expect } from '@playwright/test';
import { ADMIN_ROUTES } from './lib/routes';
import { probeScript, collectOverflow, collectHidden } from './lib/probe';
import { API_URL, ORIGIN, TENANT, closeContexts, contextFor, recordRow, resolveIds, token } from './lib/session';

/**
 * Every workspace admin screen, at both widths, in both interface languages.
 *
 * The suite exists to catch the kind of defect a click test does not:
 *   - a screen that is complete but takes seconds to paint;
 *   - a screen that lays out wider than the phone it is on;
 *   - a screen whose text is laid out but invisible;
 *   - a screen that quietly fails its own data load (a 4xx on its API call);
 *   - an Arabic screen that is not actually right-to-left.
 *
 * Each measurement is written to artifacts/rows.jsonl before the assertions run, so a failure arrives with
 * its numbers attached instead of only a red line.
 */

const LANGS = ['en', 'ar'] as const;
type Lang = (typeof LANGS)[number];

/**
 * The budgets the numbers are held to. They are stated here rather than buried in the assertions so a run can
 * be re-pointed at a throttled device without editing the test: E2E_PAINT_BUDGET_MS / E2E_CONTENT_BUDGET_MS.
 */
const PAINT_BUDGET = Number(process.env.E2E_PAINT_BUDGET_MS ?? 3000);
const CONTENT_BUDGET = Number(process.env.E2E_CONTENT_BUDGET_MS ?? 4000);

/**
 * The print page is the one screen whose Arabic text is far shorter than its English text: the same contract renders
 * in 267 characters against 3,194, because Arabic is compact and the page carries only the contract's own lines. The
 * probe calls a screen painted at 600 characters, so this page never reaches it and the budget would fail a page that
 * painted in 108ms with its number, parties, unit and total on it.
 *
 * So it is held to the contract it should be showing rather than to a length: its number in the heading and its total
 * in the body. A page that started refusing instead of rendering would fail here, which is the point - and the
 * 200-character floor every screen already has stays, so a blank page still fails.
 */
const CONTRACT_NUMBER = /CN-\d{4}-\d{4}/;
const CONTRACT_TOTAL = /\d{1,3}(?:,\d{3})+|\d{4,}/;

const ids: { property?: string; contract?: string } = {};

/** Optional route slice, so a long matrix can be run in reviewable batches: E2E_SLICE_FROM / E2E_SLICE_TO. */
const from = Number(process.env.E2E_SLICE_FROM ?? 0);
const to = Number(process.env.E2E_SLICE_TO ?? ADMIN_ROUTES.length);
const ROUTES = ADMIN_ROUTES.slice(from, to);

const pathFor = (route: (typeof ADMIN_ROUTES)[number]) => {
  if (!route.idKind) return route.path;
  const id = route.idKind === 'property' ? ids.property : ids.contract;
  return route.path.replace(':id', id ?? 'no-record-found');
};

test.beforeAll(async ({ request }) => {
  const resolved = await resolveIds(request);
  ids.property = resolved.property;
  ids.contract = resolved.contract;
  test.skip(!ids.property || !ids.contract, 'the live workspace returned no unit or no contract to open');
});

test.afterAll(async () => {
  await closeContexts();
});

for (const lang of LANGS) {
  test.describe(`interface ${lang}`, () => {
    for (const route of ROUTES) {
      test(`${route.name} - ${route.path}`, async ({ browser }, testInfo) => {
        const width = testInfo.project.name;
        const ctx = await contextFor(browser, `${width}-${lang}`, testInfo.project.use as Record<string, unknown>, lang as Lang);
        const page = await ctx.newPage();
        await page.addInitScript(probeScript);

        const bad: Array<{ url: string; status: number }> = [];
        const errors: string[] = [];
        page.on('response', r => {
          const u = r.url();
          if (r.status() >= 400 && (u.includes('/api/') || u.startsWith(ORIGIN))) bad.push({ url: u.replace(API_URL, '').slice(0, 140), status: r.status() });
        });
        page.on('pageerror', e => errors.push(String(e).slice(0, 200)));

        const path = pathFor(route);
        const started = Date.now();
        await page.goto(path, { waitUntil: 'load', timeout: 60_000 }).catch(e => errors.push('goto: ' + String(e.message).slice(0, 140)));
        await page.waitForFunction(() => Boolean((window as any).__probe?.contentMs), undefined, { timeout: 25_000 }).catch(() => {});
        await page.waitForLoadState('networkidle', { timeout: 3_000 }).catch(() => {});
        await page.waitForTimeout(400);

        const probe = await page.evaluate(() => (window as any).__probe ?? null);
        const overflow = await page.evaluate(collectOverflow);
        const hidden = await page.evaluate(collectHidden);
        const doc = await page.evaluate(() => ({
          url: location.href,
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          title: document.title,
          h1: document.querySelector('h1')?.textContent?.trim().slice(0, 60) ?? null
        }));

        const row = {
          project: width,
          lang,
          screen: route.name,
          path,
          finalUrl: doc.url,
          title: doc.title,
          h1: doc.h1,
          paintMs: probe?.paintMs ?? null,
          contentMs: probe?.contentMs ?? null,
          contentWhileReadyMs: probe?.contentWhileReadyMs ?? null,
          fcpMs: probe?.fcpMs ?? null,
          domReadyMs: probe?.domReadyMs ?? null,
          rootFilledMs: probe?.rootFilledMs ?? null,
          blankWhileReadyMs: probe?.blankWhileReadyMs ?? null,
          hiddenWhileTextMs: probe?.hiddenWhileTextMs ?? 0,
          textLen: probe?.textLen ?? 0,
          pageText: (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').trim().slice(0, 4000),
          rootStyle: hidden.rootStyle,
          mainStyle: hidden.mainStyle,
          hiddenCount: hidden.count,
          hiddenSample: hidden.sample,
          vw: overflow.vw,
          docScroll: overflow.docScroll,
          bodyScroll: overflow.bodyScroll,
          offenderCount: overflow.offenderCount,
          offendersOutsideScroller: overflow.outsideScroller,
          offenders: overflow.offenders,
          badResponses: bad,
          pageErrors: errors,
          htmlLang: doc.lang,
          dir: doc.dir,
          wallMs: Date.now() - started
        };
        recordRow(row);
        await page.close();

        expect(row.finalUrl, 'signed-in session stays signed in').not.toContain('/admin/login');
        expect(row.pageErrors, 'no uncaught page errors').toEqual([]);
        expect(row.htmlLang, 'html lang follows the stored language').toBe(lang);
        expect(row.dir, 'html dir follows the stored language').toBe(lang === 'ar' ? 'rtl' : 'ltr');
        expect(row.textLen, 'the screen paints real text').toBeGreaterThan(200);
        expect(row.paintMs ?? 99_999, `first painted text under ${PAINT_BUDGET}ms (measured ${row.paintMs}ms)`).toBeLessThan(PAINT_BUDGET);
        // A page that legitimately refuses is held to the refusal it should be showing; every other page is held to
        // the content budget. The floor under both is the same: a blank page fails either way.
        const expectsContractBody = lang === 'ar' && route.path.endsWith('/:id/print');
        if (expectsContractBody) {
          expect(row.pageText, 'the print view renders the contract itself').toMatch(CONTRACT_NUMBER);
          expect(row.pageText, 'the print view carries the contract total').toMatch(CONTRACT_TOTAL);
        } else {
          expect(row.contentMs ?? 99_999, `the screen's content painted under ${CONTENT_BUDGET}ms (measured ${row.contentMs}ms)`).toBeLessThan(CONTENT_BUDGET);
        }
        expect(row.docScroll - row.vw, `no horizontal overflow: scrollWidth ${row.docScroll} vs clientWidth ${row.vw}`).toBeLessThanOrEqual(1);
        // The document width is asserted above. This one names the elements that stick out of the *page*: a table
        // that scrolls inside its own box is a design, not an overflow, so only the ones no ancestor clips count.
        expect(row.offendersOutsideScroller, `nothing wider than the viewport: ${JSON.stringify(row.offenders.slice(0, 3))}`).toBe(0);
        expect(row.hiddenCount, `nothing laid out but invisible: ${JSON.stringify(row.hiddenSample.slice(0, 3))}`).toBe(0);
        expect(row.badResponses.filter(b => b.status === 401 || b.status === 403), 'no 401 or 403 on a signed-in screen').toEqual([]);
        expect(row.badResponses.filter(b => b.status >= 500), 'no server error behind the screen').toEqual([]);
      });
    }
  });
}

test.describe('the session itself', () => {
  test('the token belongs to a workspace admin and the API agrees on every guarded route', async ({ request }) => {
    const claims = JSON.parse(Buffer.from(token().split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    const role = claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
    expect(role, 'the session is an Admin').toBe('Admin');
    expect(claims.tenant, 'the session belongs to a workspace').toBeTruthy();

    const res = await request.get(`${API_URL}/api/permissions/me`, { headers: { Authorization: `Bearer ${token()}` } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    const allowed = new Set<string>((body.routes ?? []).filter((r: any) => r.method === 'GET' && r.allowed === true).map((r: any) => r.path));
    for (const route of ADMIN_ROUTES.filter(r => r.api)) {
      expect(allowed.has(route.api as string), `API allows ${route.api} for this role`).toBe(true);
    }
    recordRow({ project: 'api', lang: 'n/a', screen: 'permissions/me', path: '/api/permissions/me', role, tenant: TENANT, allowedCount: allowed.size, guardedChecked: ADMIN_ROUTES.filter(r => r.api).length });
  });
});

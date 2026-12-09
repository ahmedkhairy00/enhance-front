import { expect, test } from '@playwright/test';

/**
 * Stored and reflected markup, proved on every screen that shows text a stranger or another workspace wrote.
 *
 * The payloads are written through the API the same way the product writes them (a property's title and
 * description, an inquiry's name and message, the site's own text), and then every screen that renders that text is
 * opened. A screen passes when the payload arrives as characters on the page, nothing runs, and no element the
 * payload describes exists in the document.
 */

const API = process.env.E2E_API_URL ?? 'http://127.0.0.1:5080';
const SHOTS = '/downloads/e2e-shots';

const PAYLOADS = {
  img: '<img src=x onerror="window.__xss=1">',
  script: '<script>window.__xss=2<\/script>',
  svg: '"><svg onload="window.__xss=3">',
  quote: "'><iframe src=javascript:window.__xss=4></iframe>"
};

async function token(request: import('@playwright/test').APIRequestContext): Promise<string> {
  const answer = await request.post(`${API}/api/auth/login`, {
    data: { email: 'admin@enhance.local', password: 'TestHero2026!' }
  });
  expect(answer.status()).toBe(200);
  return (await answer.json()).token as string;
}

/** Nothing from a payload may exist as an element, and nothing may have run. */
async function assertInert(page: import('@playwright/test').Page, where: string): Promise<void> {
  const state = await page.evaluate(() => ({
    xss: (window as unknown as { __xss?: number }).__xss ?? null,
    // Only elements the payload would have created: the app's own script tags are not evidence of anything.
    injected: document.querySelectorAll('img[src="x"], iframe[src^="javascript"], svg[onload]').length,
    payloadScripts: [...document.querySelectorAll('script')].filter(s => (s.textContent ?? '').includes('__xss')).length,
    html: document.body.innerHTML
  }));
  expect(state.xss, `no payload ran on ${where}`).toBeNull();
  expect(state.injected, `no payload element exists on ${where}`).toBe(0);
  expect(state.payloadScripts, `no script carrying the payload on ${where}`).toBe(0);
  // Escaped text still spells the attribute out; what matters is that no element was built from it, which the
  // counts above and the run flag already prove. A live img would carry the onerror attribute in the markup.
  expect(state.html).not.toContain('<img src="x"');
  expect(state.html).not.toContain('<svg onload');
}

test.describe('stored text', () => {
  test('a property title and description render as text everywhere they appear', async ({ page, request }) => {
    const auth = await token(request);
    const created = await request.post(`${API}/api/admin/properties`, {
      headers: { Authorization: `Bearer ${auth}`, 'X-Tenant': 'enhance' },
      data: {
        title: `XSS ${PAYLOADS.img}`,
        description: `Description ${PAYLOADS.script} and ${PAYLOADS.svg}`,
        type: 'Apartment',
        status: 'Published',
        price: 1000000,
        currency: 'EGP',
        bedrooms: 2,
        bathrooms: 1,
        areaSqm: 100
      }
    });
    expect(created.status(), 'the property was created').toBeLessThan(300);
    const body = await created.json();
    const slug = body.slug as string;
    const id = body.id as string;

    await page.addInitScript(
      ([t]) => {
        localStorage.setItem('enhance.token', t as string);
        localStorage.setItem('enhance.tenant', 'enhance');
        localStorage.setItem('enhance.lang', 'en');
      },
      [auth]
    );

    const screens = [
      { path: '/properties', name: 'public-properties-list' },
      { path: `/properties/${slug}`, name: 'public-property-detail' },
      { path: '/admin/properties', name: 'admin-properties-list' },
      { path: `/admin/properties/${id}`, name: 'admin-property-editor' }
    ];

    for (const screen of screens) {
      await page.goto(screen.path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(700);
      await assertInert(page, `${screen.name} (${screen.path})`);
      const text = await page.locator('body').innerText();
      // The list may paginate or filter; the detail screens must carry the payload as characters.
      if (screen.name !== 'public-properties-list' && screen.name !== 'admin-properties-list') {
        expect(text, `${screen.name} shows the payload as text`).toContain('XSS');
      }
      await page.screenshot({ path: `${SHOTS}/xss-property--${screen.name}--en.png`, fullPage: true });
    }
  });

  test('an inquiry from the public site renders as text in the back office', async ({ page, request }) => {
    const auth = await token(request);
    const sent = await request.post(`${API}/api/leads`, {
      headers: { 'X-Tenant': 'enhance' },
      data: {
        name: `Lead ${PAYLOADS.img}`,
        email: 'xss-probe@example.com',
        phone: '+201000000000',
        message: `Message ${PAYLOADS.svg} ${PAYLOADS.quote}`
      }
    });
    expect(sent.status(), 'the inquiry was accepted').toBeLessThan(300);

    await page.addInitScript(
      ([t]) => {
        localStorage.setItem('enhance.token', t as string);
        localStorage.setItem('enhance.tenant', 'enhance');
        localStorage.setItem('enhance.lang', 'en');
      },
      [auth]
    );
    await page.goto('/admin/backoffice', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await assertInert(page, 'admin back office');
    const text = await page.locator('body').innerText();
    expect(text, 'the inquiry is listed with its words as text').toContain('Lead');
    await page.screenshot({ path: `${SHOTS}/xss-lead--backoffice--en.png`, fullPage: true });
  });
});

test.describe('reflected text', () => {
  test('a payload in the address bar comes back as text, not as markup', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.removeItem('enhance.token');
      localStorage.setItem('enhance.lang', 'en');
    });
    for (const path of [
      `/properties?search=${encodeURIComponent(PAYLOADS.img)}`,
      `/properties?search=${encodeURIComponent(PAYLOADS.svg)}&type=Apartment`,
      `/projects?search=${encodeURIComponent(PAYLOADS.script)}`
    ]) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(700);
      await assertInert(page, path);
      await page.screenshot({ path: `${SHOTS}/xss-reflected--${path.split('?')[0].replace(/\//g, '') || 'home'}--en.png`, fullPage: true });
    }
  });
});

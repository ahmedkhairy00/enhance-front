// Step 16, third flow: create a unit through the real form and confirm it by reading the API. Also a probe of whether
// the fields are reachable by their labels, which is what a screen reader and a test both need.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const call = async (path, { method = 'GET', token, slug, body } = {}) => {
  const r = await fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(slug ? { host: `${slug}.runasp.net` } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json };
};
const login = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json;
const token = login.token, slug = 'harness-live';
const title = `UI unit ${Math.random().toString(36).slice(2, 7)}`;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
const page = await context.newPage();
await page.goto(`${FRONT}/admin/properties/new`, { waitUntil: 'networkidle' });

const probes = {};
for (const [key, re] of Object.entries({ title: /title/i, price: /price/i, city: /city/i, district: /district/i,
  area: /area/i, bedrooms: /bedroom/i, bathrooms: /bathroom/i })) {
  probes[key] = await page.getByLabel(re).count();
}
console.log('fields reachable by label:', JSON.stringify(probes));
if (!probes.title) {
  console.log('NO LABEL: the form fields are not associated with their labels, so neither a screen reader nor a test can find them by name');
  await browser.close(); process.exit(3);
}
await page.getByLabel(/title/i).first().fill(title);
await page.getByLabel(/price/i).first().fill('1234567');
await page.getByLabel(/city/i).first().fill('Cairo');
await page.getByLabel(/district/i).first().fill('New Cairo');
await page.getByLabel(/area/i).first().fill('150');
await page.getByLabel(/bedroom/i).first().fill('3');
await page.getByLabel(/bathroom/i).first().fill('2');
await page.getByRole('button', { name: /create the unit/i }).click();
await page.waitForTimeout(2000);
const list = await call('/api/admin/properties?pageSize=100', { token, slug });
const found = (list.json?.items ?? []).find((row) => row.title === title);
console.log('created through the form:', found ? `yes, ${found.id}` : 'NO - the API does not hold it');
await page.screenshot({ path: 'runs/click-create-unit.png' });
await browser.close();
process.exit(found ? 0 : 1);

// Step 9, the browser half: a real file through the real control on the unit screen, and what the gallery does with it.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const SLUG = 'harness-live';
const VILLA = 'd83b2cfa-93d0-44cc-a953-c86b743dcf3d';
const call = async (p, { token } = {}) => {
  const r = await fetch(`${API}${p}`, { headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(token ? {} : { 'x-tenant': SLUG }) } });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json };
};
const token = (await call('/api/auth/login', {}).status) === 0 ? null : (await (await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tenant': SLUG }, body: JSON.stringify({ email: 'harness-live@example.com', password: 'Harness-Pass1' }) })).json()).token;
const before = (await call(`/api/admin/media?propertyId=${VILLA}&pageSize=60`, { token })).json;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(([t]) => { localStorage.setItem('enhance.token', t); localStorage.setItem('enhance.lang', 'en'); }, [token]);
const page = await ctx.newPage();
const failed = [];
page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url().replace(API, '')}`); });
await page.goto(`${FRONT}/admin/properties/${VILLA}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const input = page.locator('#photo-files');
console.log('the upload control is on the screen:', await input.count());
await input.setInputFiles('/downloads/good.png');
await page.waitForTimeout(6000);
const after = (await call(`/api/admin/media?propertyId=${VILLA}&pageSize=60`, { token })).json;
const grew = (after.total ?? 0) - (before.total ?? 0);
const shown = await page.locator('img[src*="/media/"]').count();
await page.screenshot({ path: 'runs/upload-unit-gallery.png' });
console.log(`media rows for the unit: ${before.total} -> ${after.total} (${grew >= 1 ? 'a row was written' : 'NOTHING WRITTEN'})`);
console.log('images drawn from /media on the screen:', shown);
console.log('failed requests during the upload:', failed.length ? failed.join('; ') : 'none');
await browser.close();
process.exit(grew >= 1 && shown >= 1 && failed.length === 0 ? 0 : 1);

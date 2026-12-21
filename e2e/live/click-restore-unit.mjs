// Step 16, second flow: restore a deleted unit through the Deleted records screen, and confirm the effect by reading
// the API - never by the screen. Setup through the API, action through the UI, verification through the API.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const call = async (path, { method = 'GET', token, slug, body } = {}) => {
  const r = await fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(slug ? { host: `${slug}.runasp.net` } : {}) },
    ...(method === 'GET' || method === 'HEAD' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json };
};
const login = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json;
const token = login.token, slug = 'harness-live';
const list = await call('/api/admin/properties?pageSize=50', { token, slug });
const unit = list.json.items[0];
if (!unit) { console.log('no unit to work with'); process.exit(2); }
await call(`/api/admin/properties/${unit.id}`, { method: 'DELETE', token, slug });
const afterDelete = await call(`/api/admin/properties/${unit.id}`, { token, slug });
console.log('setup: deleted', unit.title, '-> read', afterDelete.status);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
const page = await context.newPage();
page.on('dialog', async (d) => { console.log('dialog:', d.message().slice(0, 80)); await d.accept(); });
await page.goto(`${FRONT}/admin/deleted`, { waitUntil: 'networkidle' });
const restore = page.getByRole('button', { name: /restore/i }).first();
const found = await restore.count();
console.log('restore control found:', found);
if (!found) {
  await page.screenshot({ path: 'runs/click-restore-nocontrol.png' });
  await browser.close(); process.exit(3);
}
await restore.click();
await page.waitForTimeout(1200);
const confirm = page.getByRole('button', { name: /restore/i }).nth(1);
if (await confirm.count()) { await confirm.click(); await page.waitForTimeout(1200); console.log('clicked a second restore control'); }
const after = await call(`/api/admin/properties/${unit.id}`, { token, slug });
const bin = await call('/api/admin/deleted', { token, slug });
console.log('after restore: read', after.status, '| still in bin:', (bin.json ?? []).some((r) => r.id === unit.id));
await page.screenshot({ path: 'runs/click-restore.png' });
await browser.close();
process.exit(after.status === 200 ? 0 : 1);

// Step 16, first flow: one writing control clicked in the real screen, and its effect confirmed by reading the API
// afterwards - never by the screen changing. Delete a unit from the properties list, then read it back.
import { chromium } from 'playwright';
const FRONT = 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const call = async (path, { method = 'GET', token, slug, body } = {}) => {
  const r = await fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(slug ? { host: `${slug}.runasp.net` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json };
};
const login = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json;
const token = login.token, slug = 'harness-live';
const list = await call('/api/admin/properties?pageSize=50', { token, slug });
const unit = list.json.items[0];
console.log('before:', unit.id, unit.title, 'deleted?', list.status);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
const page = await context.newPage();
const dialogs = [];
page.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });
await page.goto(`${FRONT}/admin/properties`, { waitUntil: 'networkidle' });
const control = page.getByRole('button', { name: `Delete ${unit.title}` }).first();
const found = await control.count();
if (!found) { console.log('NO CONTROL MATCHED: no button named "Delete ' + unit.title + '"'); await browser.close(); process.exit(2); }
await control.click();
await page.waitForTimeout(400);
// A writing control can be two steps: this one opens a confirmation the person must read. The second control is part
// of the same write, so the flow clicks it and the inventory has to record both.
const confirm = page.getByRole('button', { name: 'Delete the unit' }).first();
const confirmFound = await confirm.count();
if (confirmFound) await confirm.click();
await page.waitForTimeout(1200);
const after = await call(`/api/admin/properties/${unit.id}`, { token, slug });
const bin = await call('/api/admin/deleted', { token, slug });
const inBin = (bin.json ?? []).some((r) => r.id === unit.id);
console.log('confirm control found:', confirmFound, '| dialogs:', JSON.stringify(dialogs));
console.log('after read:', after.status, '| in bin:', inBin);
await page.screenshot({ path: 'runs/click-delete.png' });
await browser.close();
process.exit(after.status === 404 && inBin ? 0 : 1);

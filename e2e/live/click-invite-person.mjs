// Step 16, fourth flow: invite a person from the back office and confirm it in the API by address.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const call = async (path, { method = 'GET', token, slug, body } = {}) => {
  const r = await fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(slug ? { host: `${slug}.runasp.net` } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json };
};
const login = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json;
const token = login.token, slug = 'harness-live';
const email = `invited-${Math.random().toString(36).slice(2, 7)}@example.com`;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
const page = await context.newPage();
await page.goto(`${FRONT}/admin/backoffice`, { waitUntil: 'networkidle' });
const before = await call('/api/admin/users?pageSize=100', { token, slug });
console.log('people before:', before.json.total);

const probes = {};
for (const [k, re] of Object.entries({ email: /e-?mail/i, name: /full name|name/i, password: /password/i })) {
  probes[k] = await page.getByLabel(re).count();
}
console.log('field labels found:', JSON.stringify(probes));
if (!probes.email) { console.log('NO EMAIL FIELD by label'); await browser.close(); process.exit(3); }
await page.getByLabel(/e-?mail/i).first().fill(email);
await page.getByLabel(/full name|name/i).first().fill('Invited Person');
if (probes.password) await page.getByLabel(/password/i).first().fill('Harness-Pass1');
const role = page.getByLabel(/role/i).first();
if (await role.count()) { try { await role.selectOption({ label: /sales/i }); } catch { try { await role.selectOption('Sales'); } catch {} } }
await page.getByRole('button', { name: /add the person/i }).click();
await page.waitForTimeout(2000);
const after = await call('/api/admin/users?pageSize=100', { token, slug });
const found = (after.json?.items ?? []).find((u) => u.email === email);
console.log('people after:', after.json.total, '| invited person in the API:', found ? `${found.id} role=${(found.roles || []).join(',')}` : 'NO');
await page.screenshot({ path: 'runs/click-invite.png' });
await browser.close();
process.exit(found ? 0 : 1);

// Step 16, fifth flow: change an enquiry's status on the board and confirm it in the API by id.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const call = async (path, { method = 'GET', token, slug, body } = {}) => {
  const r = await fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    // An anonymous call cannot name its workspace by host name on the live host: the front proxy answers an unknown
    // hostname before the app sees it, and the app then falls back to the default workspace - which is somebody else's.
    // X-Tenant is what the app reads for a caller who is not signed in.
    ...(slug ? (token ? { host: `${slug}.runasp.net` } : { 'x-tenant': slug }) : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json };
};
const login = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json;
const token = login.token, slug = 'harness-live';

// Its own enquiry, so the row the flow changes is nobody else's.
const address = `board-${Math.random().toString(36).slice(2, 7)}@example.com`;
const posted = await call('/api/leads', { method: 'POST', slug, body: { name: 'Board Visitor', email: address, message: 'Is it available?' } });
console.log('enquiry POST:', posted.status, JSON.stringify(posted.json).slice(0, 160));
const leads = await call('/api/admin/leads?pageSize=100', { token, slug });
const lead = (leads.json.items ?? []).find((row) => row.email === address);
if (!lead) { console.log('the enquiry was not created'); process.exit(2); }
console.log('before:', lead.id, lead.status);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
const page = await context.newPage();
await page.goto(`${FRONT}/admin/backoffice#leads`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);

// The status control for this row, whatever the board calls it: a select, or a button naming the next status.
const row = page.locator('tr, li, article, .row').filter({ hasText: address }).first();
const rowCount = await row.count();
console.log('row found for the enquiry:', rowCount);
const selects = await row.locator('select').count();
const buttons = await row.locator('button').count();
console.log('selects in the row:', selects, '| buttons in the row:', buttons);
if (selects) {
  // The status control is a select whose option values are the product's own; read them and choose by the word a person
  // reads, not by a value this script guessed.
  for (let i = 0; i < selects; i++) {
    const options = await row.locator('select').nth(i).locator('option').evaluateAll((nodes) => nodes.map((n) => ({ value: n.value, text: n.textContent.trim() })));
    const target = options.find((o) => /contact/i.test(o.text));
    if (target) { await row.locator('select').nth(i).selectOption(target.value); console.log('status select', i, 'chose', target.text); break; }
    if (i === selects - 1) console.log('no status option in any select; options were', JSON.stringify(options.map((o) => o.text)));
  }
} else if (buttons) {
  const labels = await row.locator('button').allInnerTexts();
  console.log('row buttons:', JSON.stringify(labels.map((l) => l.trim()).filter(Boolean).slice(0, 8)));
  const target = row.locator('button').filter({ hasText: /contacted|contact/i }).first();
  if (await target.count()) await target.click(); else { console.log('NO STATUS CONTROL in the row'); await page.screenshot({ path: 'runs/click-lead-status.png' }); await browser.close(); process.exit(3); }
}
await page.waitForTimeout(1500);
const after = await call(`/api/admin/leads?pageSize=100`, { token, slug });
const now = (after.json.items ?? []).find((r) => r.id === lead.id);
console.log('after:', now?.status);
await page.screenshot({ path: 'runs/click-lead-status.png' });
await browser.close();
process.exit(now && now.status === 'contacted' ? 0 : 1);

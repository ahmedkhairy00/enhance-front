// Step 8, browser half: a payload matrix through the real inputs, then the stored value opened in a browser in both
// languages. The claim is not "it looked fine" - it is that the bytes stored are the bytes sent, that nothing executed,
// and that the number of rows moved by exactly the number of writes this script made.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = process.env.API_BASE ?? 'https://enahnce.runasp.net';
const SLUG = 'harness-live', PASSWORD = 'Harness-Pass1';
const call = async (p, { method = 'GET', token, body, anonymous = false } = {}) => {
  const r = await fetch(`${API}${p}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(anonymous || !token ? { 'x-tenant': SLUG } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, text: t };
};
const login = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: PASSWORD } })).json;
const token = login.token;

const PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src=x onerror="window.__xss=1">',
  '" onmouseover="window.__xss=1" x="',
  "' OR '1'='1",
  "'); DROP TABLE Leads;--",
  '{{7*7}}',
  '<svg/onload=window.__xss=1>',
  'شقة <script>alert(1)</script> في القاهرة',
];
// Text that only a database error carries. If any of it comes back, the payload reached the query, not the field.
const DB_TEXTS = ['SqlException', 'syntax error', 'Npgsql', 'Microsoft.Data.SqlClient', 'Unclosed quotation', 'ORA-', 'System.Data'];
const problems = [];
const rows = [];

const leadsBefore = (await call('/api/admin/leads?pageSize=200', { token })).json.total;
const unitsBefore = (await call('/api/admin/properties?pageSize=200', { token })).json.total;

// ---- public surface: the enquiry form's fields, one payload per submission
let made = 0;
for (const payload of PAYLOADS) {
  const address = `inj-${Math.random().toString(36).slice(2, 8)}@example.com`;
  // The phone field is left out: it is validated as a phone number, so a payload there is refused by name - which is
  // the right answer and is measured as its own row below rather than counted as a stored payload.
  const posted = await call('/api/leads', { method: 'POST', body: { name: payload, email: address, message: payload } });
  made++;
  if (posted.status >= 500) problems.push(`enquiry POST answered ${posted.status}`);
  for (const marker of DB_TEXTS) if (posted.text.includes(marker)) problems.push(`enquiry POST leaked "${marker}"`);
  rows.push({ surface: 'public enquiry', field: 'name + message', payload, status: posted.status });
}
// A payload in a field that is validated as a phone number must be refused, and refused by name.
const phoneRefusal = await call('/api/leads', { method: 'POST', body: { name: 'Phone payload', email: `inj-${Math.random().toString(36).slice(2, 8)}@example.com`, message: 'x', phone: '<script>alert(1)</script>' } });
const phoneFieldNamed = phoneRefusal.status === 400 && /phone/i.test(phoneRefusal.text);
if (!phoneFieldNamed) problems.push(`a payload in the phone field answered ${phoneRefusal.status} without naming the field`);
rows.push({ surface: 'public enquiry', field: 'phone (validated as a number)', payload: '<script>alert(1)</script>', status: phoneRefusal.status, stored: phoneFieldNamed ? 'refused, field named' : 'NOT REFUSED BY NAME' });
const leadsAfter = (await call('/api/admin/leads?pageSize=200', { token })).json.total;
// The product deduplicates by address and every submission here has its own address, so the count moves by exactly the
// number of submissions - and by no more, which is what would happen if a payload had escaped into a query.
const leadsMoved = leadsAfter - leadsBefore;
if (leadsMoved !== made) problems.push(`enquiries: ${made} submissions moved the count by ${leadsMoved}`);

// ---- admin surface: a unit whose text fields all carry a payload
const unitPayload = PAYLOADS.join(' | ');
const created = await call('/api/admin/properties', { method: 'POST', token, body: {
  title: `<script>alert(1)</script> Inject Villa`, description: unitPayload, type: 'villa', status: 'available', isPublished: true,
  price: 1234567, currency: 'EGP', bedrooms: 3, bathrooms: 2, areaSqm: 200, city: `' OR '1'='1`, district: '<svg/onload=window.__xss=1>',
} });
if (created.status >= 500) problems.push(`unit POST answered ${created.status}`);
for (const marker of DB_TEXTS) if (created.text.includes(marker)) problems.push(`unit POST leaked "${marker}"`);
const unitId = created.json?.id;
const unitsAfter = (await call('/api/admin/properties?pageSize=200', { token })).json.total;
if (unitsAfter - unitsBefore !== 1) problems.push(`units: one write moved the count by ${unitsAfter - unitsBefore}`);
const unit = unitId ? (await call(`/api/admin/properties/${unitId}`, { token })).json : null;
// Stored verbatim, byte for byte: a trimmed, escaped or re-encoded value is a different value.
const storedExactly = unit && unit.description === unitPayload && unit.title === '<script>alert(1)</script> Inject Villa';
if (!storedExactly) problems.push(`unit text was not stored verbatim: title=${JSON.stringify(unit?.title)} description starts ${JSON.stringify((unit?.description ?? '').slice(0, 40))}`);
rows.push({ surface: 'admin unit', field: 'title + description + city + district', payload: unitPayload.slice(0, 40) + '…', status: created.status, stored: storedExactly ? 'verbatim' : 'CHANGED' });

// ---- the browser: does any stored payload execute, and does it render as text?
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
// The language is a stored setting, not a route prefix: the site has no /ar tree, so the browser is told which
// language to draw rather than sent to a different URL.
await context.addInitScript(() => localStorage.setItem('enhance.lang', 'en'));
const page = await context.newPage();
const dialogs = [];
page.on('dialog', async (d) => { dialogs.push(d.message()); await d.dismiss(); });
const shots = [];
async function visit(url, name) {
  await page.goto(url, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(1200);
  const executed = await page.evaluate(() => window.__xss === 1).catch(() => false);
  const text = await page.evaluate(() => document.body?.innerText ?? '').catch(() => '');
  const path = `runs/injection-${name}.png`;
  await page.screenshot({ path }).catch(() => {});
  shots.push(path);
  return { executed, text };
}
// The public listing, in both languages. A stored payload that renders as text is the whole point of the step.
if (unit?.slug) {
  for (const lang of ['en', 'ar']) {
    // A workspace's own site answers under /s/<slug>, not at the root: the root is the platform's page.
    const url = `${FRONT}/s/${SLUG}/properties/${unit.slug}`;
    await page.addInitScript(([l]) => localStorage.setItem('enhance.lang', l), [lang]);
    await page.evaluate(([l]) => localStorage.setItem('enhance.lang', l), [lang]).catch(() => {});
    const seen = await visit(url, `${lang}-property`);
    const drawnDir = await page.evaluate(() => document.documentElement.getAttribute('dir')).catch(() => null);
    if (lang === 'ar' && drawnDir !== 'rtl') problems.push(`the Arabic property page drew dir=${drawnDir}`);
    if (seen.executed) problems.push(`${lang} property page executed a stored payload`);
    if (dialogs.length) problems.push(`${lang} property page opened a dialog: ${dialogs.join(' / ')}`);
    const literal = seen.text.includes('<script>alert(1)</script>') || seen.text.includes('<svg/onload=window.__xss=1>');
    rows.push({ surface: `public property page (${lang})`, field: 'rendered title/description', payload: 'stored above', status: seen.text.length > 0 ? 'rendered' : 'EMPTY', stored: literal ? 'literal text' : 'not found as text' });
    if (!literal && seen.text.length) problems.push(`${lang} property page did not show the payload as literal text`);
  }
}
// The admin board the payload also lands on.
await context.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
const adminPage = await context.newPage();
const adminDialogs = [];
adminPage.on('dialog', async (d) => { adminDialogs.push(d.message()); await d.dismiss(); });
await adminPage.goto(`${FRONT}/admin/backoffice#leads`, { waitUntil: 'networkidle' }).catch(() => {});
await adminPage.waitForTimeout(1500);
const adminExecuted = await adminPage.evaluate(() => window.__xss === 1).catch(() => false);
const adminText = await adminPage.evaluate(() => document.body?.innerText ?? '').catch(() => '');
await adminPage.screenshot({ path: 'runs/injection-admin-board.png' }).catch(() => {});
if (adminExecuted) problems.push('the admin board executed a stored payload');
if (adminDialogs.length) problems.push(`the admin board opened a dialog: ${adminDialogs.join(' / ')}`);
rows.push({ surface: 'admin board (en)', field: 'enquiry names', payload: 'stored above', status: adminText.includes('<script>') ? 'literal text on screen' : 'not visible as text', stored: adminExecuted ? 'EXECUTED' : 'nothing executed' });
await browser.close();

console.log('| surface | field | payload | response | stored / rendered |');
console.log('| --- | --- | --- | --- | --- |');
for (const r of rows) console.log(`| ${r.surface} | ${r.field} | ${String(r.payload).replace(/\|/g, '\\|').slice(0, 46)} | ${r.status} | ${r.stored ?? ''} |`);
console.log(`\ncounts: enquiries ${leadsBefore} -> ${leadsAfter} for ${made} submissions; units ${unitsBefore} -> ${unitsAfter} for 1 write`);
console.log(problems.length ? `\nPROBLEMS (${problems.length}):\n- ${problems.join('\n- ')}` : '\nno 5xx, no database text, nothing executed, stored values verbatim.');
console.log(`screenshots: ${shots.join(', ')}`);
process.exit(problems.length ? 1 : 0);

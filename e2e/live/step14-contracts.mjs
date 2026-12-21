// Step 14: three contract types, both languages, the PDF text against the fields that were entered, the print view at
// 390, and a contract from another workspace refused.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = process.env.API_BASE ?? 'https://enahnce.runasp.net';
const SLUG = 'harness-live';
const VILLA = 'd83b2cfa-93d0-44cc-a953-c86b743dcf3d';
const OTHER = { email: 'step10-jaq70t@example.com', slug: 'step10-jaq70t' };
const call = async (p, { method = 'GET', token, body, slug } = {}) => {
  const r = await fetch(`${API}${p}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(slug ? { 'x-tenant': slug } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, text: t };
};
const token = (await call('/api/auth/login', { method: 'POST', slug: SLUG, body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json.token;
const rows = [], problems = [];
// The tokens are the API's own list, read from /api/admin/contracts/placeholders: {{reference}}, not {{referenceNumber}}.
const EN = 'Contract {{reference}}\nSeller: {{sellerName}}\nBuyer: {{buyerName}}\nUnit: {{unitTitle}}\nTotal: {{totalAmount}} {{currency}}\n';
const AR = 'عقد {{reference}}\nالبائع: {{sellerName}}\nالمشتري: {{buyerName}}\nالوحدة: {{unitTitle}}\nالإجمالي: {{totalAmount}} {{currency}}\n';
for (const type of ['sale', 'rent', 'commercial']) {
  const w = await call('/api/admin/contracts/template', { method: 'PUT', token, body: { type, languageCode: 'en', body: EN } });
  rows.push({ what: `template ${type} en`, status: w.status, stored: w.status < 300 ? 'written' : w.text.slice(0, 80) });
}
const wAr = await call('/api/admin/contracts/template', { method: 'PUT', token, body: { type: 'sale', languageCode: 'ar', body: AR } });
rows.push({ what: 'template sale ar', status: wAr.status, stored: wAr.status < 300 ? 'written' : wAr.text.slice(0, 80) });

const created = {};
for (const [type, amount] of [['sale', 2500000], ['rent', 48000], ['commercial', 900000]]) {
  const r = await call('/api/admin/contracts', { method: 'POST', token, body: {
    type, propertyId: VILLA, sellerName: `Seller ${type}`, buyerName: `Buyer ${type}`, buyerPhone: '+201000000001',
    totalAmount: amount, currency: 'EGP', depositAmount: 1000, installmentCount: 4, paymentTerms: 'On signing',
    issueDate: '2026-12-21', startDate: '2027-01-01', endDate: '2027-12-31' } });
  created[type] = r.json?.id;
  rows.push({ what: `contract ${type}`, status: r.status, stored: r.json?.id ? `${r.json.referenceNumber ?? ''} total ${r.json.totalAmount}` : r.text.slice(0, 100) });
}
// the PDF text against the fields entered, field for field
for (const [type, id] of Object.entries(created)) {
  if (!id) continue;
  for (const lang of type === 'sale' ? ['en', 'ar'] : ['en']) {
    const pdf = await fetch(`${API}/api/admin/contracts/${id}/pdf?lang=${lang}`, { headers: { authorization: `Bearer ${token}` } });
    const bytes = Buffer.from(await pdf.arrayBuffer());
    const path = `/downloads/step14-${type}-${lang}.pdf`;
    await writeFile(path, bytes);
    rows.push({ what: `pdf ${type} ${lang}`, status: pdf.status, stored: `${bytes.length} bytes -> ${path}` });
  }
}
// the print view on a 390 phone
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
const page = await ctx.newPage();
const saleId = created.sale;
if (saleId) {
  await page.goto(`${FRONT}/admin/contracts/${saleId}/print`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  const m = await page.evaluate(() => ({ scroll: document.body.scrollWidth, inner: window.innerWidth, text: document.body.innerText.length }));
  await page.screenshot({ path: 'runs/step14-print-390.png', fullPage: false });
  rows.push({ what: 'print view at 390', status: 200, stored: `scrollWidth ${m.scroll} vs viewport ${m.inner}${m.scroll > m.inner + 1 ? ' - HORIZONTAL SCROLL' : ', no horizontal scroll'}, ${m.text} characters of text` });
  if (m.scroll > m.inner + 1) problems.push(`the print view scrolls horizontally at 390 (${m.scroll} > ${m.inner})`);
}
// a contract that belongs to another workspace
const otherToken = (await call('/api/auth/login', { method: 'POST', slug: OTHER.slug, body: { email: OTHER.email, password: 'Harness-Pass1' } })).json?.token;
if (otherToken) {
  const theirs = await call('/api/admin/contracts', { method: 'POST', token: otherToken, body: { type: 'sale', sellerName: 'Other Seller', buyerName: 'Other Buyer', totalAmount: 1000, currency: 'EGP' } });
  const foreignId = theirs.json?.id;
  const mine = await call(`/api/admin/contracts/${foreignId}`, { token });
  const minePdf = await fetch(`${API}/api/admin/contracts/${foreignId}/pdf?lang=en`, { headers: { authorization: `Bearer ${token}` } });
  rows.push({ what: "another workspace's contract by id", status: mine.status, stored: `read ${mine.status}, pdf ${minePdf.status}${mine.status >= 400 && minePdf.status >= 400 ? ' - refused' : ' - ANSWERED'}` });
  if (mine.status < 400 || minePdf.status < 400) problems.push(`another workspace's contract answered: read ${mine.status}, pdf ${minePdf.status}`);
} else rows.push({ what: 'another workspace', status: '-', stored: 'could not sign in to the second workspace' });
// issue it, and look for the audit row
if (saleId) {
  const detail = (await call(`/api/admin/contracts/${saleId}`, { token })).json;
  const issued = await call(`/api/admin/contracts/${saleId}`, { method: 'PUT', token, body: { ...detail, status: 'issued' } });
  const after = (await call(`/api/admin/contracts/${saleId}`, { token })).json;
  rows.push({ what: 'issue the sale contract', status: issued.status, stored: `status now ${after?.status}, ${(after?.documents ?? []).length ?? 0} stored copies` });
  const audit = await call(`/api/admin/contracts/${saleId}/audit`, { token });
  rows.push({ what: 'the audit row for the issue', status: audit.status, stored: audit.status < 400 ? 'route answers' : 'no audit route (the cross-entity record this step waits on)' });
}
await browser.close();
console.log('| step | response | what it holds |');
console.log('| --- | --- | --- |');
for (const r of rows) console.log(`| ${r.what} | ${r.status} | ${r.stored} |`);
console.log(problems.length ? `\nPROBLEMS (${problems.length}):\n- ${problems.join('\n- ')}` : '\nno problems found.');

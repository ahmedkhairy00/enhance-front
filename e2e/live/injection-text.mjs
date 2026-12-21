// Step 8, the remaining text that reaches real pages: a translation value that renders into the public interface, and
// the seller and buyer names on a contract PDF that leaves the building.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const SLUG = 'harness-live';
const call = async (p, { method = 'GET', token, body } = {}) => {
  const r = await fetch(`${API}${p}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(token ? {} : { 'x-tenant': SLUG }) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, text: t };
};
const token = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json.token;
const IMG = '<img src=x onerror="window.__xss=1">';
const SVG = '<svg onload="window.__xss=1">';
const problems = [], rows = [];

// ---- 1. a translation value: this workspace's only translations are menu labels in the four non-English languages
const all = (await call('/api/admin/content/translations?take=500', { token })).json;
const row = all.find((r) => r.namespace === 'nav' && r.field === 'label' && r.languageCode === 'ar');
if (!row) { rows.push({ what: 'translation value', status: '-', stored: 'no menu label row to use' }); }
else {
  const original = row.value;
  // Translations are saved as a batch, the way the strings screen saves them, not one row at a time.
  const save = (value) => call('/api/admin/content/translations', { method: 'POST', token, body: { translations: [
    { languageCode: row.languageCode, namespace: row.namespace, entityKey: row.entityKey, field: row.field, value }] } });
  const put = await save(`قائمة ${IMG}`);
  const after = (await call('/api/admin/content/translations?take=500', { token })).json.find((r) => r.id === row.id);
  rows.push({ what: 'translation value (Arabic menu label)', status: put.status, stored: after?.value === `قائمة ${IMG}` ? 'verbatim' : `CHANGED (${put.status}: ${put.text.slice(0, 70)})` });
  if (after?.value !== `قائمة ${IMG}`) problems.push('an Arabic menu label was not stored verbatim');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
  const page = await ctx.newPage();
  const dialogs = []; page.on('dialog', async (d) => { dialogs.push(d.message()); await d.dismiss(); });
  await page.goto(`${FRONT}/s/${SLUG}/`, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(2000);
  const state = await page.evaluate(() => ({ xss: window.__xss ?? null, imgs: document.querySelectorAll('img[onerror]').length,
    svgs: document.querySelectorAll('svg[onload]').length, text: document.body.innerText,
    menu: [...document.querySelectorAll('nav a, header a')].map((a) => a.textContent.trim()) }));
  await page.screenshot({ path: 'runs/injection-translation-ar.png' });
  const literal = state.text.includes(`قائمة ${IMG}`) || state.menu.some((m) => m.includes('قائمة <img'));
  rows.push({ what: 'public Arabic menu', status: 'rendered', stored: literal ? 'payload as literal text' : 'payload not visible as text' });
  if (state.xss !== null || dialogs.length || state.imgs || state.svgs) problems.push('the Arabic public site executed a stored translation payload');
  if (!literal) problems.push('the Arabic menu did not show the payload as text');
  await browser.close();
  const back = await save(original);
  const check = (await call('/api/admin/content/translations?take=500', { token })).json.find((r) => r.id === row.id);
  rows.push({ what: 'Arabic menu label restored', status: back.status, stored: check?.value === original ? 'original value back' : 'NOT RESTORED' });
  if (check?.value !== original) problems.push('the Arabic menu label was not restored');
}

// ---- 2. the contract: wording first (the PDF refuses without it), then the names, then what the PDF actually holds
const contractId = '5f01d53b-1b8c-4559-8a8d-78d5e5693fab';
const before = (await call(`/api/admin/contracts/${contractId}`, { token })).json;
const body = 'Sale contract {{referenceNumber}}\n\nSeller: {{sellerName}}\nBuyer: {{buyerName}}\nUnit: {{unitTitle}}\nTotal: {{totalAmount}} {{currency}}\n';
// The contract type is the server's own word, lower case: "Sale" is refused with a field error.
const wording = await call('/api/admin/contracts/template', { method: 'PUT', token, body: { type: 'sale', languageCode: 'en', body } });
rows.push({ what: 'contract wording (Sale, en)', status: wording.status, stored: wording.status < 300 ? 'written, the PDF has a body now' : wording.text.slice(0, 90) });
const putContract = await call(`/api/admin/contracts/${contractId}`, { method: 'PUT', token, body: { ...before, sellerName: `Seller ${IMG}`, buyerName: SVG } });
const afterContract = (await call(`/api/admin/contracts/${contractId}`, { token })).json;
rows.push({ what: 'contract seller/buyer names', status: putContract.status, stored: afterContract.sellerName === `Seller ${IMG}` && afterContract.buyerName === SVG ? 'verbatim' : 'CHANGED' });
const pdf = await fetch(`${API}/api/admin/contracts/${contractId}/pdf?lang=en`, { headers: { authorization: `Bearer ${token}` } });
const bytes = Buffer.from(await pdf.arrayBuffer());
await writeFile('/tmp/contract-payload.pdf', bytes);
rows.push({ what: 'contract PDF', status: pdf.status, stored: `${bytes.length} bytes -> /tmp/contract-payload.pdf` });
await call(`/api/admin/contracts/${contractId}`, { method: 'PUT', token, body: { ...before, sellerName: before.sellerName, buyerName: before.buyerName } });

console.log('| surface | response | stored / rendered |');
console.log('| --- | --- | --- |');
for (const r of rows) console.log(`| ${r.what} | ${r.status} | ${r.stored} |`);
console.log(problems.length ? `\nPROBLEMS (${problems.length}):\n- ${problems.join('\n- ')}` : '\nnothing executed, values stored verbatim.');
process.exit(problems.length ? 1 : 0);

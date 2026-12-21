// Step 10, the browser half: a workspace made from the public page, then what it can and cannot see, then the two
// refusals the row names - a deactivated person and a record that comes back.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const stamp = Math.random().toString(36).slice(2, 8);
const admin = { companyName: `Step10 ${stamp}`, fullName: 'Step Ten', email: `step10-${stamp}@example.com`, password: 'Harness-Pass1' };
const rows = [], problems = [];
const api = async (p, { method = 'GET', token, body, slug } = {}) => {
  const r = await fetch(`${API}${p}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(!token && slug ? { 'x-tenant': slug } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, text: t };
};
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const failed = []; page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url().split('/api')[1] ?? r.url()}`); });

// 1. the public door, through the form a company actually uses
await page.goto(`${FRONT}/signup`, { waitUntil: 'networkidle' });
// The form's own ids, not a label guess: the page also carries a footer newsletter address, and a loose label query
// fills the wrong box.
await page.locator('#signup-company-input').fill(admin.companyName);
await page.locator('#signup-name-input').fill(admin.fullName);
await page.locator('#signup-email-input').fill(admin.email);
await page.locator('#signup-password-input').fill(admin.password);
await page.getByRole('button', { name: /create workspace/i }).first().click();
await page.waitForTimeout(6000);
const landed = new URL(page.url()).pathname;
const token = await page.evaluate(() => localStorage.getItem('enhance.token'));
const slug = await page.evaluate(() => localStorage.getItem('enhance.tenant'));
rows.push({ what: 'signup through the public form', status: landed, stored: token ? `landed at ${landed}, session issued, tenant ${slug ?? '(none stored)'}` : 'NO SESSION' });
if (!token) problems.push(`signup did not produce a session (landed at ${landed}); page said: ${(await page.evaluate(() => document.body.innerText)).slice(0, 200)}`);
await page.screenshot({ path: 'runs/step10-new-workspace.png' });

if (token) {
  // 2. its own empty catalogue, and not another workspace's rows
  const mine = await api('/api/admin/properties?pageSize=50', { token });
  const overview = await api('/api/admin/overview', { token });
  rows.push({ what: 'the new workspace catalogue', status: mine.status, stored: `${mine.json?.total ?? '?'} units (this workspace created none)` });
  if ((mine.json?.total ?? 0) !== 0) problems.push(`a brand new workspace lists ${mine.json?.total} units`);
  rows.push({ what: 'its own figures', status: overview.status, stored: JSON.stringify({ properties: overview.json?.properties, users: overview.json?.users, leads: overview.json?.leads }) });
  // another workspace's record by id must not answer for it
  const foreign = await api('/api/admin/properties/d83b2cfa-93d0-44cc-a953-c86b743dcf3d', { token });
  rows.push({ what: "another workspace's unit by id", status: foreign.status, stored: foreign.status === 404 || foreign.status === 403 ? 'refused, as it should be' : `ANSWERED ${foreign.status}` });
  if (foreign.status < 400) problems.push('a new workspace read another workspace\'s unit by id');

  // 3. a person added, then deactivated, and the documented refusal
  const personEmail = `step10-person-${stamp}@example.com`;
  const added = await api('/api/admin/users', { method: 'POST', token, body: { fullName: 'Step Ten Person', email: personEmail, password: 'Harness-Pass1', role: 'Manager' } });
  const people = await api('/api/admin/users?pageSize=50', { token });
  const person = (people.json?.items ?? []).find((p) => p.email === personEmail);
  rows.push({ what: 'a manager added', status: added.status, stored: person ? `id ${person.id}` : 'not in the list' });
  if (person) {
    // Switching a person off is a PATCH on their active flag, which is what the People screen calls.
    const off = await api(`/api/admin/users/${person.id}/active`, { method: 'PATCH', token, body: { isActive: false } });
    const after = (await api('/api/admin/users?pageSize=50', { token })).json?.items?.find((p) => p.id === person.id);
    rows.push({ what: 'that manager deactivated', status: off.status, stored: after ? `active=${after.isActive ?? after.active}` : 'gone from the list' });
    if (off.status >= 300) problems.push(`deactivating a person answered ${off.status}: ${off.text.slice(0, 120)}`);
  }
  const owner = (people.json?.items ?? []).find((p) => /Step Ten$/.test(p.fullName ?? ''));
  if (owner) {
    const self = await api(`/api/admin/users/${owner.id}/active`, { method: 'PATCH', token, body: { isActive: false } });
    rows.push({ what: 'the workspace owner deactivated', status: self.status, stored: self.status === 400 || self.status === 403 ? `refused: ${self.text.slice(0, 90)}` : `ANSWERED ${self.status}` });
    if (self.status < 400) problems.push('the workspace owner could deactivate themselves');
  }

  // 4. a record deleted and restored
  const unit = await api('/api/admin/properties', { method: 'POST', token, body: { title: `Step10 unit ${stamp}`, description: 'made and removed by step 10', type: 'villa', status: 'draft', price: 1000, currency: 'EGP', bedrooms: 1, bathrooms: 1, areaSqm: 10, city: 'Cairo', district: 'New Cairo' } });
  const unitId = unit.json?.id;
  const del = await api(`/api/admin/properties/${unitId}`, { method: 'DELETE', token });
  const gone = await api(`/api/admin/properties/${unitId}`, { token });
  const deletedList = await api('/api/admin/deleted', { token });
  const records = Array.isArray(deletedList.json) ? deletedList.json : (deletedList.json?.items ?? []);
  // The list carries the kind the restore route wants, so it is read from the record rather than guessed.
  const record = records.find((r) => r.id === unitId || r.entityId === unitId);
  const restore = record
    ? await api(`/api/admin/deleted/${record.kind}/${record.id}/restore`, { method: 'POST', token, body: {} })
    : { status: '-', text: 'our record was not in the deleted list' };
  const back = await api(`/api/admin/properties/${unitId}`, { token });
  rows.push({ what: 'a unit deleted', status: del.status, stored: `read after delete -> ${gone.status}` });
  rows.push({ what: 'the deleted list', status: deletedList.status, stored: `${records.length} rows, ours present: ${Boolean(record)}${record ? `, kind ${record.kind}` : ''}` });
  rows.push({ what: 'that unit restored', status: restore.status, stored: `read after restore -> ${back.status}` });
  if (gone.status !== 404) problems.push(`a deleted unit still reads back ${gone.status}`);
  if (back.status !== 200) problems.push(`a restored unit reads back ${back.status} (restore answered ${restore.status})`);
}
console.log('| step | response | what it holds |');
console.log('| --- | --- | --- |');
for (const r of rows) console.log(`| ${r.what} | ${r.status} | ${r.stored} |`);
console.log('failed requests on the signup page:', failed.length ? failed.slice(0, 4).join('; ') : 'none');
console.log(problems.length ? `\nPROBLEMS (${problems.length}):\n- ${problems.join('\n- ')}` : '\nall green.');
console.log(`INVENTORY: workspace "${admin.companyName}" (admin ${admin.email}), disposable.`);
await browser.close();
process.exit(problems.length ? 1 : 0);

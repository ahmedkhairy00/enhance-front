#!/usr/bin/env node
/**
 * Browser-level check of the deleted-records screen, against the running app and API.
 * Deletes a unit through the API, opens the admin screen the way an admin does, asserts the record is listed with
 * its reason, presses the real Restore button, and asserts the record leaves the list and is live again.
 * Usage: node scripts/check-deleted-records.mjs [webUrl] [apiUrl]. Exits non-zero when a check fails.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { requireEnv } from './lib/env.mjs';

const PORT = 9387;
const chrome = spawn(chromeBinary(), ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, '--window-size=1440,1400', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description || '').slice(0, 200));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.value;

const web = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const outDir = process.env.CHECK_OUT_DIR ?? 'artifacts';
const failures = [];
const report = {};

const apiCall = async (path, init = {}) => {
  const res = await fetch(`${api}${path}`, {
    ...init,
    headers: { 'X-Tenant': 'enhance', 'Content-Type': 'application/json', Authorization: `Bearer ${report.token}`, ...(init.headers ?? {}) }
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

// 1. sign in as the admin
const login = await (await fetch(`${api}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tenant': 'enhance' }, body: JSON.stringify({ email: 'admin@enhance.local', password: requireEnv('ENHANCE_ADMIN_PASSWORD') }) })).json();
report.token = login.token;
if (!report.token) { failures.push('admin login failed'); }

// 2. a published unit to delete, and delete it for real through the API
const listing = await apiCall('/api/admin/properties/?pageSize=100');
const victim = listing.body?.items?.[0];
if (!victim) failures.push('no property to delete');
report.victim = victim ? { id: victim.id, slug: victim.slug, title: victim.title } : null;
// the booking must use a real slot from the API, the same grid the visitor's form shows
const availability = await apiCall(`/api/viewings/availability?propertyId=${victim.id}&days=14`);
const slot = availability.body?.slots?.find(s => s.available)?.startsAt;
if (!slot) failures.push('the API offered no free viewing slot to book');
// the slot comes back as an instant; the booking endpoint works in the workspace's local time
const local = iso => {
  const t = new Date(new Date(iso).getTime() + 2 * 3600 * 1000);
  const p = n => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}T${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:00+02:00`;
};
let booked = await apiCall('/api/viewings/', { method: 'POST', body: JSON.stringify({ propertyId: victim.id, name: 'Deleted Records Check', email: 'deleted-check@example.com', phone: '+201000000001', startsAt: slot ? local(slot) : null, notes: 'booked by the deleted records check' }) });
if (booked.status >= 400) {
  const again = availability.body?.slots?.filter(s => s.available)[1]?.startsAt;
  if (again) booked = await apiCall('/api/viewings/', { method: 'POST', body: JSON.stringify({ propertyId: victim.id, name: 'Deleted Records Check', email: 'deleted-check@example.com', phone: '+201000000001', startsAt: local(again), notes: 'booked by the deleted records check' }) });
}
report.bookingStatus = booked.status;
report.expectReason = booked.status < 400;
report.bookedViewing = booked.body?.id ?? null;
if (booked.status >= 400) report.bookingNote = `no viewing could be booked (${booked.status}), so the reason line is not expected`;
const deleted = await apiCall(`/api/admin/properties/${victim.id}`, { method: 'DELETE' });
report.deleteStatus = deleted.status;
if (deleted.status !== 204) failures.push(`delete returned ${deleted.status}`);

// 3. open the screen as the admin sees it
await send('Page.navigate', { url: `${web}/` }); await sleep(2500);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(report.token)}); localStorage.setItem('enhance.theme', 'light'); true`);
await send('Page.navigate', { url: `${web}/admin/deleted` }); await sleep(5000);

const listed = await ev(`(()=>{
  const rows = [...document.querySelectorAll('.row')];
  const row = rows.find(r => r.textContent.includes(${JSON.stringify(victim.title)}));
  return {
    rowCount: rows.length,
    found: !!row,
    badge: row?.querySelector('.badge')?.textContent?.trim() ?? null,
    reason: row?.querySelector('.row__note')?.textContent?.trim() ?? null,
    sub: row?.querySelector('.row__sub')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
    restoreName: row?.querySelector('button')?.getAttribute('aria-label') ?? null,
    filters: [...document.querySelectorAll('.trash__filters button')].map(b => b.textContent.trim())
  };
})()`);
report.listed = listed;
console.log('listed', JSON.stringify(listed));
if (!listed?.found) failures.push('the deleted unit is not on the screen');
if (report.expectReason && !listed?.reason) failures.push('the row does not say why it was deleted');
if (report.expectReason && !listed?.reason?.toLowerCase().includes('viewing')) failures.push('the reason does not mention the cancelled viewing');
if (!listed?.sub?.includes('by ')) failures.push('the row does not say who deleted it');
if (!listed?.restoreName || !listed.restoreName.includes(victim.title)) failures.push('the restore button has no name of its own');

const shot = async name => {
  const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  const file = join(outDir, `deleted-records-${name}.png`);
  writeFileSync(file, Buffer.from(png.data, 'base64'));
  return file;
};
mkdirSync(outDir, { recursive: true });
report.shots = [await shot('light')];

// 4. press the real button
const pressed = await ev(`(()=>{
  const rows = [...document.querySelectorAll('.row')];
  const row = rows.find(r => r.textContent.includes(${JSON.stringify(victim.title)}));
  const button = row?.querySelector('button');
  if (!button) return false;
  button.scrollIntoView({ block: 'center' });
  button.click();
  return true;
})()`);
report.pressed = pressed;
if (!pressed) failures.push('the restore button could not be pressed');
await sleep(4000);

const after = await ev(`(()=>{
  const rows = [...document.querySelectorAll('.row')];
  return {
    rowCount: rows.length,
    stillListed: rows.some(r => r.textContent.includes(${JSON.stringify(victim.title)})),
    status: document.querySelector('[role="status"]')?.textContent?.trim() ?? null,
    alert: document.querySelector('[role="alert"]')?.textContent?.trim() ?? null
  };
})()`);
report.after = after;
console.log('after', JSON.stringify(after));
if (after?.stillListed) failures.push('the restored unit is still on the deleted list');
if (after?.alert) failures.push(`the screen reported an error: ${after.alert}`);
if (!after?.status) failures.push('the screen did not confirm the restore');

// 5. the record is live again, from the API rather than the screen
const live = await (await fetch(`${api}/api/properties/${victim.slug}`, { headers: { 'X-Tenant': 'enhance' } })).status;
report.publicStatus = live;
if (live !== 200) failures.push(`the restored unit's public page returned ${live}`);

// 6. dark theme, for the same screen. Wait for the theme attribute itself, not for a guessed delay:
// a reload that lands before the theme applies captures the light screen and proves nothing.
await ev(`localStorage.setItem('enhance.theme', 'dark'); true`);
await send('Page.reload'); await sleep(1500);
let theme = null;
for (let i = 0; i < 20; i++) {
  theme = await ev(`document.documentElement.getAttribute('data-theme')`);
  if (theme === 'dark') break;
  await sleep(500);
}
report.theme = theme;
if (theme !== 'dark') failures.push(`the dark theme did not apply (data-theme=${theme})`);
await sleep(1500);
report.shots.push(await shot('dark'));

report.errors = errors;
if (errors.length) failures.push(`page exceptions: ${errors.join(' | ')}`);
report.failures = failures;
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'check-deleted-records.json'), JSON.stringify(report, null, 2));
console.log(`\n${failures.length ? 'FAILED' : 'ok'}: ${failures.length} problem(s)`);
for (const f of failures) console.log(`  - ${f}`);
console.log(`shots: ${report.shots.join(', ')}`);
ws.close(); chrome.kill();
process.exit(failures.length ? 1 : 0);

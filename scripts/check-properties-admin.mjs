#!/usr/bin/env node
/**
 * Browser-level check of the properties screen in the back office, against the running app and API.
 * It signs in as the admin, reads the list, creates a unit through the real form, uploads a photograph through the
 * real media pipeline, saves an edit, deletes the unit through the confirmation, and proves the record is waiting in
 * Deleted records and comes back from there. Screenshots are taken at desktop and at 390 in Arabic, which is the
 * width and the direction the owner actually uses.
 *
 * Usage: node scripts/check-properties-admin.mjs [webUrl] [apiUrl]. Exits non-zero when a check fails.
 * Screenshots land in artifacts/admin-properties/.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { requireEnv } from './lib/env.mjs';

const web = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const email = process.env.ENHANCE_ADMIN_EMAIL ?? 'admin@enhance.local';
const password = requireEnv('ENHANCE_ADMIN_PASSWORD');
const tenant = process.env.ENHANCE_TENANT ?? 'enhance';
const outDir = process.env.CHECK_OUT_DIR ?? 'artifacts/admin-properties';
const PORT = 9391;
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ': ' + detail : ''}`);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

mkdirSync(outDir, { recursive: true });

// ---------- API session, for the facts the screen should be showing ----------
const session = await (await fetch(`${api}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Tenant': tenant },
  body: JSON.stringify({ email, password })
})).json();
if (!session.token) { console.error('admin login failed'); process.exit(1); }
const auth = { 'Content-Type': 'application/json', 'X-Tenant': tenant, Authorization: `Bearer ${session.token}` };
const apiGet = async path => { const r = await fetch(api + path, { headers: auth }); return { status: r.status, body: await r.json().catch(() => null) }; };

// A previous run can leave its own test unit behind if it crashed; clear those first so the catalogue
// under the screenshots is the owner's own.
let before = await apiGet('/api/admin/properties?pageSize=100');
for (const item of before.body?.items ?? []) {
  if (item.title.startsWith('Test Unit (delete me)') || item.title.startsWith('New Cairo Villa')) {
    await fetch(`${api}/api/admin/properties/${item.id}`, { method: 'DELETE', headers: auth });
  }
}
before = await apiGet('/api/admin/properties?pageSize=100');
check('the list API answers', before.status === 200, `status ${before.status}`);
const seeded = before.body?.items ?? [];
check('the seeded catalogue is still there', seeded.length >= 8, `${seeded.length} units`);

// ---------- browser ----------
// Its own profile, so a run never inherits a language, a theme or a session from the run before it.
const profileDir = mkdtempSync(join(tmpdir(), 'enhance-check-properties-'));
const chrome = spawn(chromeBinary(), ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`, '--window-size=1440,1200', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pending = new Map();
const errors = [];
// Every request the page makes, so a failure can be named by the request that failed instead of by whatever
// banner happens to be on screen.
const net = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Network.requestWillBeSent') net.set(m.params.requestId, { method: m.params.request.method, url: m.params.request.url, status: null, error: null });
  if (m.method === 'Network.responseReceived') { const entry = net.get(m.params.requestId); if (entry) entry.status = m.params.response.status; }
  if (m.method === 'Network.loadingFailed') { const entry = net.get(m.params.requestId); if (entry) entry.error = m.params.errorText; }
  if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 300));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
await send('Page.enable');
await send('Runtime.enable');
await send('DOM.enable');
await send('Network.enable');
const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;

const waitFor = async (expression, label, timeout = 15000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const value = await ev(expression);
    if (value) return value;
    await sleep(250);
  }
  check(label, false, `timed out after ${timeout}ms`);
  return null;
};

// Preflights are not the request under test: an OPTIONS 204 is not the panel's list, nor the upload.
const settledRequests = pattern => [...net.values()].filter(entry => entry.method !== 'OPTIONS' && pattern.test(entry.url) && (entry.status !== null || entry.error));
const waitForSettled = async (pattern, label, timeout = 15000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const hits = settledRequests(pattern);
    if (hits.length) return hits[hits.length - 1];
    await sleep(250);
  }
  if (label) check(label, false, `no settled request matching ${pattern} in ${timeout}ms`);
  return null;
};

const shot = async name => {
  const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  const file = join(outDir, `${name}.png`);
  writeFileSync(file, Buffer.from(png.data, 'base64'));
  console.log(`shot ${file}`);
  return file;
};

const viewport = async (width, height, mobile) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
};

const fill = (selector, value) => ev(`(()=>{
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false;
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);

const choose = (selector, value) => ev(`(()=>{
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false;
  el.value = ${JSON.stringify(value)};
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);

const press = label => ev(`(()=>{
  const button = [...document.querySelectorAll('button, a')].find(b => b.textContent.trim() === ${JSON.stringify(label)});
  if (!button) return false;
  button.scrollIntoView({ block: 'center' });
  button.click();
  return true;
})()`);

// ---------- sign in and open the list, desktop, dark ----------
await send('Page.navigate', { url: `${web}/` });
await sleep(2000);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(session.token)}); localStorage.setItem('enhance.lang', 'en'); localStorage.setItem('enhance.theme', 'dark'); true`);
await send('Page.navigate', { url: `${web}/admin/properties` });
await waitFor(`!!document.querySelector('table.tbl tbody tr')`, 'the properties list renders rows');

const listState = await ev(`(()=>{
  const rows = [...document.querySelectorAll('table.tbl tbody tr')];
  const headers = [...document.querySelectorAll('table.tbl thead th')].map(th => th.textContent.trim()).filter(Boolean);
  const nav = [...document.querySelectorAll('.rail__link')].map(a => a.textContent.trim());
  return {
    rowCount: rows.length,
    headers,
    first: rows[0] ? {
      title: rows[0].querySelector('.unit__title')?.textContent?.trim() ?? null,
      cells: [...rows[0].querySelectorAll('td')].map(td => td.textContent.replace(/\\s+/g, ' ').trim()),
      hasThumb: !!rows[0].querySelector('img.unit__thumb')
    } : null,
    navHasProperties: nav.includes('Properties'),
    count: document.querySelector('.count')?.textContent?.replace(/\\s+/g, ' ').trim() ?? null
  };
})()`);
console.log('list', JSON.stringify(listState));
check('the sidebar offers Properties', listState?.navHasProperties);
check('the list shows every unit', listState?.rowCount === seeded.length, `${listState?.rowCount} rows for ${seeded.length} units`);
for (const header of ['Unit', 'Project', 'Price', 'Status', 'Published']) {
  check(`the list has a ${header} column`, listState?.headers?.includes(header));
}
check('a row carries its cover photograph', listState?.first?.hasThumb);
check('a row carries the price with its currency', (listState?.first?.cells ?? []).some(cell => /EGP|AED|USD|EUR|SAR|GBP/.test(cell)));
const listShot = await shot('01-list-desktop-en');

// ---------- search and filters, on the screen ----------
await fill('input[type="search"]', seeded[0].title.split(' ')[0]);
await sleep(600);
const searched = await ev(`document.querySelectorAll('table.tbl tbody tr').length`);
check('search narrows the list', searched >= 1 && searched < listState.rowCount, `${searched} rows`);
await fill('input[type="search"]', '');
await sleep(400);
await choose('#filter-status', 'sold');
await sleep(600);
const byStatus = await ev(`(()=>{
  const rows = [...document.querySelectorAll('table.tbl tbody tr')];
  return { count: rows.length, allSold: rows.every(r => r.textContent.includes('Sold')) };
})()`);
check('the status filter keeps only that status', byStatus.count > 0 && byStatus.allSold, JSON.stringify(byStatus));
await choose('#filter-status', '');
await sleep(400);

// ---------- create a unit through the real form ----------
const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
const title = `New Cairo Villa ${stamp}`;
await press('Add a unit');
await waitFor(`location.pathname === '/admin/properties/new'`, 'the create screen opens');
await waitFor(`!!document.querySelector('#title-input')`, 'the create form renders');

await fill('#title-input', title);
await fill('#description-input', 'A four-bedroom villa with a private garden, created by the properties check.');
await choose('#type', 'Villa');
await choose('#status', 'available');
await fill('#price-input', '12500000');
await choose('#currency', 'EGP');
await fill('#bedrooms-input', '4');
await fill('#bathrooms-input', '3');
await fill('#areaSqm-input', '320');
await fill('#parkingSpaces-input', '2');
await fill('#floor-input', '0');
await fill('#city-input', 'New Cairo');
await fill('#district-input', 'Fifth Settlement');
await fill('#address-input', 'Street 90, building 12');
await fill('#latitude-input', '30.0281');
await fill('#longitude-input', '31.4913');
const projectId = seeded.find(item => item.projectId)?.projectId ?? null;
if (projectId) await choose('#projectId', projectId);
await ev(`document.querySelector('#isPublished').click(); true`);
await ev(`(()=>{ const button = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Add a feature'); button?.click(); return true; })()`);
await sleep(300);
await ev(`(()=>{ const input = document.querySelector('.features__input'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Private garden'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
await sleep(300);
const createShot = await shot('02-create-desktop-en');

await ev(`document.querySelector('button[type="submit"]').click(); true`);
const created = await waitFor(`(()=>{ const m = location.pathname.match(/^\\/admin\\/properties\\/([0-9a-f-]{36})$/); return m ? m[1] : null; })()`, 'the create form saves and opens the unit');
check('the create form saves the unit', !!created, created ?? 'no id in the URL');
if (!created) {
  const why = await ev(`(()=>({
    url: location.pathname,
    banner: document.querySelector('.notice, .error')?.textContent?.replace(/\\s+/g, ' ').trim() ?? null,
    invalid: [...document.querySelectorAll('[aria-invalid="true"]')].map(el => el.id || el.getAttribute('aria-label') || el.tagName),
    fields: [...document.querySelectorAll('.field__error')].map(e => e.textContent.trim())
  }))()`);
  console.log('create failed because', JSON.stringify(why));
}
await sleep(1500);

const saved = created ? await apiGet(`/api/admin/properties/${created}`) : { status: 0, body: null };
const unit = saved.body;
check('the API has the new unit', saved.status === 200 && unit?.title === title, `${saved.status} ${unit?.title}`);
check('the price reached the API', Number(unit?.price) === 12500000, String(unit?.price));
check('the layout reached the API', unit?.bedrooms === 4 && unit?.bathrooms === 3, `${unit?.bedrooms}/${unit?.bathrooms}`);
check('the area reached the API', Number(unit?.areaSqm) === 320, String(unit?.areaSqm));
check('the location reached the API', unit?.city === 'New Cairo' && unit?.district === 'Fifth Settlement', `${unit?.city}/${unit?.district}`);
check('the project reached the API', projectId ? unit?.projectId === projectId : true, String(unit?.projectId));
check('the feature reached the API', (unit?.features ?? []).includes('Private garden'), JSON.stringify(unit?.features));
check('the unit is published as asked', unit?.isPublished === true, String(unit?.isPublished));

// ---------- a photograph through the real upload pipeline ----------
// An absolute path: the protocol sets the input from the browser's own working directory otherwise.
const imagePath = resolve(outDir, 'upload.png');
writeFileSync(imagePath, png(1200, 800));
const documentNode = await send('DOM.getDocument', { depth: -1 });
if (!created) console.log('create failed, the upload step is skipped');
const input = await send('DOM.querySelector', { nodeId: documentNode.root.nodeId, selector: '#photo-files' });
if (!created) { /* nothing to attach a photograph to */ }
else if (!input?.nodeId) check('the photograph field exists', false);
else {
  // The panel loads its own list first. If that load fails, say so, rather than letting the next step inherit it
  // and report the failure as an upload.
  const listRequest = await waitForSettled(/\/api\/admin\/media\?/, 'the media panel asks for its list');
  check('the media panel loads its list before a file is offered', listRequest?.status === 200,
    listRequest ? String(listRequest.status ?? listRequest.error) : 'no list request');
  await send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [imagePath] });
  // Setting the files through the protocol fires a real change event, and the screen clears the input as it starts,
  // so the input itself cannot be read afterwards. What is observable, and what the assertion belongs on, is the
  // uploader opening a session. If the event did not reach it, one synthetic change is the person's equivalent.
  let session = await waitForSettled(/\/api\/admin\/uploads$/, 'the uploader opens a session', 8000);
  if (!session) {
    await ev(`document.querySelector('#photo-files')?.dispatchEvent(new Event('change', { bubbles: true })); true`);
    session = await waitForSettled(/\/api\/admin\/uploads$/, null, 8000);
  }
  check('the uploader opens a session when the file is offered', session?.status === 200,
    session ? String(session.status ?? session.error) : 'no session request');
  const uploaded = await waitFor(`document.querySelectorAll('.media__card').length > 0`, 'the photograph uploads and appears', 30000);
  check('the photograph uploads and appears', !!uploaded);
  if (!uploaded) {
    const uploadRequests = settledRequests(/\/api\/admin\/uploads/);
    const failedRequests = [...net.values()].filter(entry => entry.error || (entry.status !== null && entry.status >= 400));
    const state = await ev(`(()=>({
      cards: document.querySelectorAll('.media__card').length,
      inputFiles: document.querySelector('#photo-files')?.files?.length ?? -1
    }))()`);
    console.log('upload requests made', JSON.stringify(uploadRequests));
    console.log('failed requests', JSON.stringify(failedRequests));
    console.log('page state', JSON.stringify(state));
    if (!uploadRequests.length) console.log('no upload request was made at all, so the uploader never started; this check cannot name the reason from here');
  }
  const mediaState = await ev(`(()=>{
    const cards = [...document.querySelectorAll('.media__card')];
    return { count: cards.length, cover: !!document.querySelector('.media__cover'), image: cards[0]?.querySelector('img')?.src ?? null };
  })()`);
  check('the first photograph becomes the cover', mediaState?.cover);
  check('the photograph renders from the API host', (mediaState?.image ?? '').startsWith(api), mediaState?.image ?? 'none');
  const mediaApi = created ? await apiGet(`/api/admin/media?propertyId=${created}&pageSize=60`) : { body: null };
  check('the media pipeline stored the file', (mediaApi.body?.items ?? []).length === 1, `${(mediaApi.body?.items ?? []).length} asset(s)`);
}
await sleep(800);
const editShot = await shot('03-edit-desktop-en');

// ---------- an edit saves ----------
await fill('#title-input', `${title} (edited)`);
await fill('#price-input', '13000000');
await ev(`document.querySelector('button[type="submit"]').click(); true`);
await sleep(2500);
const edited = created ? await apiGet(`/api/admin/properties/${created}`) : { body: null };
check('the edit reaches the API', edited.body?.title === `${title} (edited)` && Number(edited.body?.price) === 13000000,
  `${edited.body?.title} / ${edited.body?.price}`);
const savedBanner = await ev(`document.querySelector('form ~ .notice, .notice')?.textContent?.trim() ?? null`);
check('the screen says the change was saved', (savedBanner ?? '').includes('Saved'), savedBanner ?? 'nothing');

// ---------- 390, Arabic ----------
await viewport(390, 844, true);
await ev(`localStorage.setItem('enhance.lang', 'ar'); true`);
await send('Page.navigate', { url: `${web}/admin/properties` });
await waitFor(`document.documentElement.getAttribute('dir') === 'rtl'`, 'the page turns right to left');
await waitFor(`!!document.querySelector('table.tbl tbody tr')`, 'the list renders at 390 in Arabic');
const arabicList = await ev(`(()=>{
  const rows = [...document.querySelectorAll('table.tbl tbody tr')];
  const first = rows[0];
  const cell = first?.querySelector('td[data-label]');
  const style = cell ? getComputedStyle(cell, '::before') : null;
  return {
    dir: document.documentElement.getAttribute('dir'),
    lang: document.documentElement.getAttribute('lang'),
    rowCount: rows.length,
    heading: document.querySelector('h1')?.textContent?.trim() ?? null,
    labelsRendered: style ? style.content : null,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
})()`);
console.log('arabic list', JSON.stringify(arabicList));
check('Arabic is right to left', arabicList?.dir === 'rtl' && arabicList?.lang === 'ar');
check('the Arabic heading is translated', arabicList?.heading === 'العقارات', arabicList?.heading);
check('the cards carry their Arabic labels at 390', (arabicList?.labelsRendered ?? '').includes('الوحدة'), arabicList?.labelsRendered);
check('nothing overflows sideways at 390', arabicList?.overflow === 0, `${arabicList?.overflow}px`);
const listArShot = await shot('04-list-390-ar');

await press('إضافة وحدة');
await waitFor(`location.pathname === '/admin/properties/new'`, 'the Arabic create screen opens');
await waitFor(`!!document.querySelector('#title-input')`, 'the Arabic create form renders');
await fill('#title-input', 'فيلا التجربة');
await fill('#description-input', 'وحدة تجريبية للتأكد من الشاشة.');
await fill('#price-input', '9500000');
await fill('#areaSqm-input', '240');
await fill('#bedrooms-input', '3');
await fill('#bathrooms-input', '2');
await fill('#city-input', 'الجيزة');
await fill('#district-input', 'الشيخ زايد');
await sleep(600);
const createArState = await ev(`(()=>({
  dir: document.documentElement.getAttribute('dir'),
  heading: document.querySelector('h1')?.textContent?.trim() ?? null,
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  labels: [...document.querySelectorAll('.field__label, .pick > span')].slice(0, 4).map(l => l.textContent.trim())
}))()`);
check('the Arabic create form is translated', createArState?.heading === 'إضافة وحدة', createArState?.heading);
check('the Arabic create form does not overflow', createArState?.overflow === 0, `${createArState?.overflow}px`);
console.log('create ar', JSON.stringify(createArState));
const createArShot = await shot('05-create-390-ar');

await send('Page.navigate', { url: `${web}/admin/properties/${created}` });
await waitFor(`!!document.querySelector('#title-input') && document.querySelector('#title-input').value !== ''`, 'the Arabic edit screen renders');
await sleep(1200);
const editArState = await ev(`(()=>({
  dir: document.documentElement.getAttribute('dir'),
  heading: document.querySelector('h1')?.textContent?.trim() ?? null,
  title: document.querySelector('#title-input')?.value ?? null,
  price: document.querySelector('#price-input')?.value ?? null,
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
}))()`);
console.log('edit ar', JSON.stringify(editArState));
check('the edit screen is filled from the API', editArState?.title === `${title} (edited)`, editArState?.title);
check('the edit screen does not overflow in Arabic at 390', editArState?.overflow === 0, `${editArState?.overflow}px`);
const editArShot = await shot('06-edit-390-ar');

// ---------- delete, and the way back ----------
await viewport(1440, 1200, false);
await ev(`localStorage.setItem('enhance.lang', 'en'); true`);
await send('Page.navigate', { url: `${web}/admin/properties` });
await waitFor(`!!document.querySelector('table.tbl tbody tr')`, 'the list renders for the delete');
await sleep(800);
const asked = await ev(`(()=>{
  const row = [...document.querySelectorAll('table.tbl tbody tr')].find(r => r.textContent.includes(${JSON.stringify(title)}));
  const button = row ? [...row.querySelectorAll('button')].find(b => b.textContent.trim() === 'حذف' || b.textContent.trim() === 'Delete') : null;
  if (!button) return false;
  button.scrollIntoView({ block: 'center' });
  button.click();
  return true;
})()`);
check('the delete button opens a confirmation', !!asked);
const dialog = await waitFor(`(()=>{ const d = document.querySelector('[role="dialog"]'); return d ? { title: d.querySelector('.dialog__title')?.textContent?.trim(), body: d.querySelector('.dialog__body')?.textContent?.replace(/\\s+/g,' ').trim(), buttons: [...d.querySelectorAll('button')].map(b => b.textContent.trim()), focused: document.activeElement?.textContent?.trim() } : null; })()`, 'the confirmation dialog shows');
console.log('dialog', JSON.stringify(dialog));
check('the confirmation says what happens to the record', (dialog?.body ?? '').includes('Deleted records'), dialog?.body?.slice(0, 80));
// Focus, read where it actually is: the dialog's own control, or a named element outside it. Reading
// document.body said "the confirmation starts on the safe button" only because the whole page was its text.
const focusedIn = await ev(`(()=>{const d=document.querySelector('[role="dialog"]');const a=document.activeElement;if(!d||!a)return null;return d.contains(a)?a.textContent.trim():'focus outside the dialog: '+a.tagName;})()`);
check('the confirmation starts on the safe button', focusedIn === (dialog?.buttons ?? [])[0], focusedIn ?? 'none');
const dialogShot = await shot('07-delete-confirm-desktop-en');

await ev(`(()=>{ const d = document.querySelector('[role="dialog"]'); const button = [...d.querySelectorAll('button')].find(b => b.classList.contains('dialog__danger')); button.click(); return true; })()`);
await waitFor(`!document.querySelector('[role="dialog"]')`, 'the confirmation closes');
await sleep(2000);
const afterDelete = created ? await apiGet(`/api/admin/properties/${created}`) : { status: 0 };
check('the unit is gone from the admin read', afterDelete.status === 404, `status ${afterDelete.status}`);
const trash = await apiGet('/api/admin/deleted');
const listed = (trash.body ?? []).some(record => record.kind === 'property' && record.id === created);
check('the unit is waiting in Deleted records', listed);
const notice = await ev(`document.querySelector('.notice')?.textContent?.replace(/\\s+/g, ' ').trim() ?? null`);
check('the list says where the unit went', (notice ?? '').includes('Deleted records'), notice ?? 'nothing');

// put the catalogue back the way it was found: restore, then remove the check's own unit for good
const restored = await fetch(`${api}/api/admin/deleted/property/${created}/restore`, { method: 'POST', headers: auth });
check('the record restores from Deleted records', restored.status === 200, `status ${restored.status}`);
const restoredUnit = await apiGet(`/api/admin/properties/${created}`);
check('the restored unit is readable again', restoredUnit.status === 200 && restoredUnit.body?.title === `${title} (edited)`, `${restoredUnit.status}`);
for (const asset of (await apiGet(`/api/admin/media?propertyId=${created}&pageSize=60`)).body?.items ?? []) {
  await fetch(`${api}/api/admin/media/${asset.id}`, { method: 'DELETE', headers: auth });
}
await fetch(`${api}/api/admin/properties/${created}`, { method: 'DELETE', headers: auth });

// the seeded catalogue is untouched
const after = await apiGet('/api/admin/properties?pageSize=100');
const seededNow = (after.body?.items ?? []).filter(item => !item.title.startsWith('New Cairo Villa'));
check('the seeded catalogue is unchanged', seededNow.length === seeded.length
  && seededNow.every(item => seeded.some(original => original.id === item.id && original.title === item.title && original.price === item.price)),
  `${seededNow.length} of ${seeded.length}`);

if (errors.length) failures.push(`page exceptions: ${errors.slice(0, 3).join(' | ')}`);
const report = { failures, shots: [listShot, createShot, editShot, listArShot, createArShot, editArShot, dialogShot], errors };
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(`\n${failures.length ? 'FAILED' : 'ok'}: ${failures.length} problem(s)`);
for (const failure of failures) console.log(`  - ${failure}`);
ws.close();
chrome.kill();
try { rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome can still hold a file in the temp profile; a leftover temp dir is not worth failing a run over. */ }
process.exit(failures.length ? 1 : 0);

/** A plain PNG of one flat colour, so the media pipeline gets a real image without a fixture file. */
function png(width, height) {
  const crcTable = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc = buffer => {
    let c = 0xffffffff;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const i = row + 1 + x * 3;
      raw[i] = 24 + Math.floor((x / width) * 60);
      raw[i + 1] = 20 + Math.floor((y / height) * 30);
      raw[i + 2] = 16;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

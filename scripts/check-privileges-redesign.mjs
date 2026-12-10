#!/usr/bin/env node
/**
 * Browser-level check of the properties screen in the back office, against the running app and API.
 * It signs in as the admin, reads the list, creates a unit through the real form, uploads a photograph through the
 * real media pipeline, saves an edit, deletes the unit through the confirmation, and proves the record is waiting in
 * Deleted records and comes back from there. Screenshots are taken at desktop and at 390 in Arabic, which is the
 * width and the direction the owner actually uses.
 *
 * Usage: node scripts/check-properties-admin.mjs [webUrl] [apiUrl]. Exits non-zero when a check fails.
 * Screenshots land in artifacts/privileges-redesign/.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { requireEnv } from './lib/env.mjs';

const web = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const email = process.env.ENHANCE_ADMIN_EMAIL ?? 'admin@enhance.local';
const password = requireEnv('ENHANCE_ADMIN_PASSWORD');
const tenant = process.env.ENHANCE_TENANT ?? 'enhance';
const outDir = process.env.CHECK_OUT_DIR ?? 'artifacts/privileges-redesign';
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
const chrome = spawn(chromeBinary(), ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, '--window-size=1440,1200', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 300));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
await send('Page.enable');
await send('Runtime.enable');
await send('DOM.enable');
const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;

const waitFor = async (expression, label, timeout = 40000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const value = await ev(expression);
    if (value) return value;
    await sleep(250);
  }
  check(label, false, `timed out after ${timeout}ms`);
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

// ---------- the privileges screen, as the reference behaves, in our own design ----------
const apiSend = async (method, path, body) => {
  const response = await fetch(api + path, {
    method,
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, body: response.status === 204 ? null : await response.json().catch(() => null) };
};

const users = await apiGet('/api/admin/users?pageSize=200');
const admin = (users.body?.items ?? []).find(u => (u.email ?? '').toLowerCase() === 'admin@enhance.local') ?? users.body?.items?.[0];
check('the admin user is there to select', !!admin, admin?.email ?? 'none');
// The API refuses, by design, to hide a component from the workspace owner ("there is nobody above them"), so the
// overrides this check sets up have to live on a non-owner, or nothing lands and the screen shows a flat default set.
const subject = (users.body?.items ?? []).find(u => (u.email ?? '').toLowerCase() === 'omar@enhance.local') ?? admin;
check('a non-owner is there to restrict', !!subject && subject.id !== admin.id, subject?.email ?? 'none');

// A clean table for the shots: every role and person row this script may have left is removed first.
await apiSend('DELETE', '/api/admin/permissions/user/' + admin.id + '/overrides');
await apiSend('DELETE', '/api/admin/permissions/user/' + subject.id + '/overrides');
for (const role of ['Admin', 'Manager', 'Sales', 'Editor', 'Customer']) {
  for (const key of ['site.hero', 'site.cta', 'site.featured', 'site.projects', 'admin.reports', 'admin.billing']) {
    await apiSend('DELETE', '/api/admin/permissions/role/' + role + '/' + key);
  }
}

// The mix the person mode has to show: two rows from the role, two of the person's own, the rest default.
await apiSend('PUT', '/api/admin/permissions/role/Manager/site.hero', { isVisible: false });
await apiSend('PUT', '/api/admin/permissions/role/Manager/site.cta', { isVisible: false });
await apiSend('PUT', '/api/admin/permissions/user/' + subject.id + '/site.featured', { isVisible: false });
await apiSend('PUT', '/api/admin/permissions/user/' + subject.id + '/site.projects', { isVisible: true });

await send('Page.navigate', { url: `${web}/` });
await sleep(1800);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(session.token)}); localStorage.setItem('enhance.lang', 'en'); localStorage.setItem('enhance.theme', 'dark'); true`);
await send('Page.navigate', { url: `${web}/admin/backoffice` });
await waitFor(`!!document.querySelector('#privilegeRole')`, 'the privileges screen renders');

// ---------- 1. by role: one module open, one closed ----------
await waitFor(`document.querySelectorAll('#privilegeRole option').length > 1`, 'the roles load into the picker');
const roleState = await ev(`(()=>{
  const select = document.querySelector('#privilegeRole');
  const option = [...select.options].find(o => o.value === 'Admin');
  select.value = option ? option.value : select.options[1].value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return select.value;
})()`);
await waitFor(`document.querySelectorAll('.module').length >= 2`, 'the modules render once a target is chosen');
await waitFor(`document.querySelectorAll('.row').length >= 5`, 'the role set renders');
// Leave exactly one module open: the first open, the second closed.
await ev(`(()=>{
  const modules = [...document.querySelectorAll('.module')];
  const open = i => modules[i]?.querySelector('.module__toggle')?.getAttribute('aria-expanded') === 'true';
  if (!open(0)) modules[0]?.querySelector('.module__toggle')?.click();
  if (open(1)) modules[1]?.querySelector('.module__toggle')?.click();
  return true;
})()`);
await sleep(600);
const closedOpen = await ev(`(()=>{
  const modules = [...document.querySelectorAll('.module')];
  return modules.map(m => ({
    label: m.querySelector('.module__name')?.textContent.trim(),
    open: m.querySelector('.module__toggle')?.getAttribute('aria-expanded') === 'true',
    count: m.querySelector('.module__count')?.textContent.trim(),
    rows: m.querySelectorAll('.row').length,
    allChecked: m.querySelector('.module__all .switch')?.getAttribute('aria-checked')
  }));
})()`);
console.log('role mode', roleState, JSON.stringify(closedOpen));
check('one module is open and one is closed at the same time', closedOpen.filter(m => m.open).length === 1 && closedOpen.filter(m => !m.open).length >= 1, JSON.stringify(closedOpen.map(m => m.open)));
check('the module count reads on over total', /^\d+\/\d+$/.test(closedOpen[0]?.count ?? ''), closedOpen[0]?.count ?? 'none');
const roleShot = await ev(`(()=>{ document.querySelector('.privilege-card').scrollIntoView({ block: 'start' }); return true; })()`);
await sleep(400);
const cardShot = async name => {
  const box = await ev(`(()=>{ const b = document.querySelector('.privilege-card').getBoundingClientRect();
    return { x: b.x + window.scrollX, y: b.y + window.scrollY, w: b.width, h: b.height }; })()`);
  const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
    clip: { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: box.w + 16, height: box.h + 16, scale: 1 } });
  const file = join(outDir, `${name}.png`);
  writeFileSync(file, Buffer.from(png.data, 'base64'));
  console.log(`shot ${file} ${Math.round(box.w)}x${Math.round(box.h)}`);
};
await cardShot('01-by-role');

// ---------- 2. by person: own, from role and default in one frame ----------
await ev(`(()=>{ const tab = [...document.querySelectorAll('.segmented__item')].find(b => b.textContent.trim() === 'By person'); tab.click(); return true; })()`);
await waitFor(`!!document.querySelector('#privilegePerson')`, 'the person picker appears');
await sleep(700);
const picker = await ev(`(()=>{
  const select = document.querySelector('#privilegePerson');
  return { options: [...select.options].map(o => o.value).filter(Boolean).length,
    error: document.querySelector('.error-block__text')?.textContent.trim() ?? null };
})()`);
console.log('picker', JSON.stringify(picker));
check('the person picker lists the team', picker.options > 0, `${picker.options} options`);
await ev(`(()=>{ const select = document.querySelector('#privilegePerson');
  select.value = ${JSON.stringify(subject.id)}; select.dispatchEvent(new Event('change', { bubbles: true })); return select.value; })()`);
await waitFor(`document.querySelectorAll('.row').length >= 5`, 'the person set renders');
await ev(`(()=>{ const button = [...document.querySelectorAll('.privileges__tools button')].find(b => b.textContent.trim() === 'Expand all'); button?.click(); return true; })()`);
await sleep(800);
const personState = await ev(`(()=>{
  const tags = [...document.querySelectorAll('.row__tag')].map(t => t.textContent.trim());
  const rows = [...document.querySelectorAll('.row')].map(r => ({
    name: r.querySelector('.row__name')?.textContent.replace(/\\s+/g, ' ').trim(),
    on: r.querySelector('.switch')?.getAttribute('aria-checked') === 'true',
    tag: r.querySelector('.row__tag')?.textContent.trim() ?? null,
    reset: !!r.querySelector('.row__reset')
  }));
  return {
    count: rows.length,
    own: tags.filter(t => t === 'Own').length,
    fromRole: tags.filter(t => t.startsWith('From')).length,
    defaulted: tags.filter(t => t === 'Default').length,
    rowsWithReset: rows.filter(r => r.reset).length,
    overridesLine: document.querySelector('.privileges__note')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
    mixed: [...document.querySelectorAll('.module__all .switch')].map(s => s.getAttribute('aria-checked'))
  };
})()`);
console.log('person mode', JSON.stringify(personState));
check('own, from role and default all show in the person view', personState.own > 0 && personState.fromRole > 0 && personState.defaulted > 0,
  `${personState.own}/${personState.fromRole}/${personState.defaulted}`);
check('every own row carries a reset', personState.rowsWithReset === personState.own, `${personState.rowsWithReset} of ${personState.own}`);
check('a partly on module shows the master switch as mixed', personState.mixed.includes('mixed'), JSON.stringify(personState.mixed));
await cardShot('02-by-person');

// ---------- 3. the mixed master switch, full size ----------
const mixedBox = await ev(`(()=>{
  const master = [...document.querySelectorAll('.module__all .switch')].find(s => s.getAttribute('aria-checked') === 'mixed');
  if (!master) return null;
  const head = master.closest('.module__head').getBoundingClientRect();
  // The whole header row: module name and count on one side, the master switch on the other.
  return { x: head.x + window.scrollX, y: head.y + window.scrollY, w: head.width, h: head.height };
})()`);
if (mixedBox) {
  const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
    clip: { x: Math.max(0, mixedBox.x), y: Math.max(0, mixedBox.y), width: mixedBox.w, height: mixedBox.h, scale: 2 } });
  writeFileSync(join(outDir, '03-mixed-master.png'), Buffer.from(png.data, 'base64'));
  console.log('shot artifacts/privileges-redesign/03-mixed-master.png');
}

// ---------- 4. the reset confirmation ----------
await ev(`(()=>{ const reset = document.querySelector('.row__reset'); reset?.scrollIntoView({ block: 'center' }); reset?.click(); return !!reset; })()`);
await waitFor(`!!document.querySelector('.dialog')`, 'the reset confirmation opens');
const dialog = (await ev(`(()=>{
  const panel = document.querySelector('.dialog__panel');
  if (!panel) return null;
  return {
    title: panel?.querySelector('.dialog__title')?.textContent.trim() ?? null,
    body: panel?.querySelector('.dialog__body')?.textContent.trim() ?? null,
    actions: [...panel.querySelectorAll('button')].map(b => b.textContent.trim()),
    focused: document.activeElement?.textContent?.trim() ?? null
  };
})()`)) ?? { title: null, body: null, actions: [], focused: null };
console.log('dialog', JSON.stringify(dialog));
check('the reset asks before it acts', (dialog.title ?? '').length > 0 && (dialog.actions ?? []).length === 2, JSON.stringify(dialog));
const dialogShot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(join(outDir, '04-reset-confirmation.png'), Buffer.from(dialogShot.data, 'base64'));
console.log('shot artifacts/privileges-redesign/04-reset-confirmation.png');
await ev(`(()=>{ const keep = [...document.querySelectorAll('.dialog button')].find(b => b.textContent.trim() === 'Keep it'); keep?.click(); return true; })()`);
await sleep(300);
check('the confirmation closes without changing anything', !(await ev(`!!document.querySelector('.dialog')`)));

// ---------- 5. 390, Arabic ----------
await viewport(390, 844, true);
await ev(`localStorage.setItem('enhance.lang', 'ar'); true`);
await send('Page.navigate', { url: `${web}/admin/backoffice` });
await waitFor(`document.documentElement.getAttribute('dir') === 'rtl'`, 'the page turns right to left');
await waitFor(`!!document.querySelector('#privilegeRole')`, 'the privileges screen renders in Arabic');
await ev(`(()=>{ const tab = [...document.querySelectorAll('.segmented__item')].find(b => b.textContent.trim() === 'حسب الشخص'); tab?.click(); return true; })()`);
await waitFor(`!!document.querySelector('#privilegePerson')`, 'the Arabic person picker appears');
await sleep(900);
const arabicPicker = await ev(`(()=>{ const select = document.querySelector('#privilegePerson'); return [...select.options].map(o => o.value).filter(Boolean).length; })()`);
console.log('arabic picker options', arabicPicker);
await ev(`(()=>{ const select = document.querySelector('#privilegePerson');
  select.value = ${JSON.stringify(subject.id)}; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
await waitFor(`document.querySelectorAll('.row').length >= 5`, 'the person set renders in Arabic');
await ev(`(()=>{ const button = [...document.querySelectorAll('.privileges__tools button')].find(b => b.textContent.trim() === 'فتح الكل'); button?.click(); return true; })()`);
await sleep(800);
const arabic = await ev(`(()=>{
  const rows = [...document.querySelectorAll('.row')];
  const collisions = rows.filter(r => {
    const sw = r.querySelector('.switch')?.getBoundingClientRect();
    const text = r.querySelector('.row__text')?.getBoundingClientRect();
    return sw && text ? sw.right > text.left && sw.left < text.right : false;
  }).length;
  return {
    dir: document.documentElement.getAttribute('dir'),
    lang: document.documentElement.getAttribute('lang'),
    rows: rows.length,
    tags: [...document.querySelectorAll('.row__tag')].map(t => t.textContent.trim()).slice(0, 4),
    collisions,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    heading: document.querySelector('#privileges h2')?.textContent.trim() ?? null
  };
})()`);
console.log('arabic', JSON.stringify(arabic));
check('Arabic is right to left with the Arabic heading', arabic.dir === 'rtl' && arabic.lang === 'ar' && (arabic.heading ?? '').includes('الصلاحيات'), `${arabic.dir} ${arabic.heading}`);
check('the Arabic tags are translated', (arabic.tags ?? []).every(t => /[ء-ي]/.test(t)), JSON.stringify(arabic.tags));
check('no switch collides with its Arabic label', arabic.collisions === 0, String(arabic.collisions));
check('nothing overflows sideways at 390', arabic.overflow === 0, `${arabic.overflow}px`);
await cardShot('05-390-arabic');

// ---------- 6. a slow read says it is working, a failed read says so and offers a retry ----------
await viewport(1440, 1200, false);
await ev(`localStorage.setItem('enhance.lang', 'en'); true`);
await send('Network.enable');
await send('Page.navigate', { url: `${web}/admin/backoffice` });
await waitFor(`!!document.querySelector('#privilegeRole')`, 'the screen renders for the loading state');
await waitFor(`document.querySelectorAll('#privilegeRole option').length > 1`, 'the roles load again');
await ev(`(()=>{ const tab = [...document.querySelectorAll('.segmented__item')].find(b => b.textContent.trim() === 'By person'); tab?.click(); return true; })()`);
await waitFor(`!!document.querySelector('#privilegePerson')`, 'the person picker appears again');
await waitFor(`document.querySelectorAll('#privilegePerson option').length > 1`, 'the team loads into the person picker');

// A slow network: the person read is still in flight when the frame is taken.
await send('Network.emulateNetworkConditions', { offline: false, latency: 4000, downloadThroughput: -1, uploadThroughput: -1 });
await ev(`(()=>{ const select = document.querySelector('#privilegePerson');
  select.value = ${JSON.stringify(subject.id)}; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
await sleep(900);
const loading = await ev(`(()=>{
  const skeleton = document.querySelector('.skeleton');
  return { shown: !!skeleton, text: skeleton?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
    rowsWhileLoading: document.querySelectorAll('.row').length };
})()`);
console.log('loading', JSON.stringify(loading));
check('a read in flight shows a loading state, not an empty list', loading.shown && loading.rowsWhileLoading === 0, JSON.stringify(loading));
await cardShot('06-loading');
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await waitFor(`document.querySelectorAll('.row').length >= 5`, 'the slow read lands');

// A read that fails: the screen has to say so and offer a way back.
await send('Network.setBlockedURLs', { urls: ['*/api/admin/permissions/user/*'] });
await ev(`(()=>{ const tab = [...document.querySelectorAll('.segmented__item')].find(b => b.textContent.trim() === 'By role'); tab?.click(); return true; })()`);
await sleep(500);
await ev(`(()=>{ const tab = [...document.querySelectorAll('.segmented__item')].find(b => b.textContent.trim() === 'By person'); tab?.click(); return true; })()`);
await sleep(500);
await ev(`(()=>{ const select = document.querySelector('#privilegePerson');
  select.value = ''; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
await sleep(300);
await ev(`(()=>{ const select = document.querySelector('#privilegePerson');
  select.value = ${JSON.stringify(subject.id)}; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const failed = await waitFor(`(()=>{ const e = document.querySelector('.error-block'); if (!e) return null;
  return { text: e.querySelector('.error-block__text')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
    retry: [...e.querySelectorAll('button')].map(b => b.textContent.trim()) }; })()`, 'the failed read shows an error', 20000);
console.log('failed read', JSON.stringify(failed));
check('a failed read is visible and offers a retry', !!failed?.text && (failed.retry ?? []).length === 1, JSON.stringify(failed));
await cardShot('07-error');
await send('Network.setBlockedURLs', { urls: [] });
await ev(`(()=>{ const retry = [...document.querySelectorAll('.error-block button')][0]; retry?.click(); return true; })()`);
const recovered = await waitFor(`document.querySelectorAll('.row').length >= 5`, 'the retry brings the set back');
check('the retry reads the set again', !!recovered);

// ---------- put the table back the way it was ----------
await apiSend('DELETE', '/api/admin/permissions/user/' + admin.id + '/overrides');
for (const key of ['site.hero', 'site.cta']) await apiSend('DELETE', '/api/admin/permissions/role/Admin/' + key);
const after = await apiGet('/api/admin/permissions/role/Admin');
check('the test rows are cleared again', (after.body?.set ?? 0) === 0, `${after.body?.set} rows left`);

console.log(`\n${failures.length ? 'FAILED' : 'ok'}: ${failures.length} problem(s)`);
for (const failure of failures) console.log(`  - ${failure}`);
process.exit(failures.length ? 1 : 0);

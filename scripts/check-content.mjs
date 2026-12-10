#!/usr/bin/env node
/**
 * The page-text editor, end to end in a real browser: pick a page, change a section title, an image
 * address and a row inside a section, and read each one back from the admin API to prove the server
 * took it. Then add a row and delete it with the two click guard. Everything it changes is put back
 * before it exits, so the seeded copy survives a run.
 *
 * Usage: node scripts/check-content.mjs [webUrl] [apiUrl]. Exits non-zero on failure.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { requireEnv } from './lib/env.mjs';

const webUrl = process.argv[2] ?? 'http://localhost:4200';
const apiUrl = process.argv[3] ?? 'http://localhost:5080';
const email = process.env.ENHANCE_ADMIN_EMAIL ?? 'admin@enhance.local';
const password = requireEnv('ENHANCE_ADMIN_PASSWORD');
const tenant = process.env.ENHANCE_TENANT ?? 'enhance';
const PORT = 9393;
const failures = [];
const check = (name, ok, detail = '') => { if (!ok) failures.push(`${name}${detail ? ': ' + detail : ''}`); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const session = await fetch(`${apiUrl}/api/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tenant': tenant },
  body: JSON.stringify({ email, password })
}).then(r => r.json());
if (!session.token) { console.error('login failed'); process.exit(1); }
const auth = { 'Content-Type': 'application/json', 'X-Tenant': tenant, Authorization: `Bearer ${session.token}` };
const api = path => fetch(apiUrl + path, { headers: auth }).then(r => r.json());
const put = (path, body) => fetch(apiUrl + path, { method: 'PUT', headers: auth, body: JSON.stringify(body) });
const del = path => fetch(apiUrl + path, { method: 'DELETE', headers: auth });

const pages = await api('/api/admin/content/pages');
const page = pages.find(p => p.sections > 0);
if (!page) { console.error('no page with sections to edit'); process.exit(1); }
const original = await api(`/api/admin/content/pages/${page.slug}`);
const section = original.sections[0];
const withItems = original.sections.find(s => s.items.length > 0) ?? section;
const item = withItems.items[0] ?? null;

const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',`--remote-debugging-port=${PORT}`,'--window-size=1440,2400','about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const typeInto = async (selector, text) => {
  await ev(`(() => { const el = document.querySelector('${selector}'); el.scrollIntoView({ block: 'center' }); el.focus(); el.select(); })()`);
  await sleep(250);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
  await sleep(120);
  for (const ch of text) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
    await sleep(12);
  }
  await sleep(250);
};
// Finds the button inside the card that owns the given field.
const clickNear = async (fieldSelector, label) =>
  ev(`(() => { const el = document.querySelector('${fieldSelector}'); if (!el) return 'no field'; const card = el.closest('.section-item') ?? el.closest('.section-edit'); const button = [...card.querySelectorAll('nx-button button')].find(b => new RegExp('${label}', 'i').test(b.textContent.trim())); if (!button) return 'no button'; button.click(); return 'clicked'; })()`);

const panel = `document.querySelector('#content-page').closest('section.panel')`;
const stamp = new Date().toISOString().slice(11, 19);
let addedItemId = null;

try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 2400, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: webUrl + '/' }); await sleep(2500);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(session.token)})`);
  // The page-text editor lives in the back office, not on the dashboard: it moved there when the dashboard was
  // rebuilt, and this check kept loading /admin and finding no panel, which failed every assertion below it.
  await send('Page.navigate', { url: webUrl + '/admin/backoffice' }); await sleep(10000);

  check('page text panel present', await ev(`!!${panel}`));
  const options = await ev(`document.querySelectorAll('#content-page option').length`);
  check('pages offered in the picker', options > 1, `${options} options`);

  await ev(`(() => { const s = document.querySelector('#content-page'); s.value = ${JSON.stringify(page.slug)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(3000);
  const cards = await ev(`document.querySelectorAll('.section-edit').length`);
  check('sections listed', cards === original.sections.length, `${cards} cards for ${original.sections.length} sections`);

  // nx-field renders the id it is given on the inner control with an -input suffix, so the field the screen shows is
  // #section-<id>-title-input. The plain id never existed in the DOM, and every assertion below it failed on that.
  const titleSelector = `#section-${section.id}-title-input`;
  const newTitle = 'Checked title ' + stamp;
  await typeInto(titleSelector, newTitle);
  console.log('save section:', await clickNear(titleSelector, '^save section$'));
  await sleep(2500);
  let reloaded = await api(`/api/admin/content/pages/${page.slug}`);
  check('section title saved', reloaded.sections.find(s => s.id === section.id)?.title === newTitle, reloaded.sections.find(s => s.id === section.id)?.title);

  const imageSelector = `#section-${section.id}-image-input`;
  const newImage = '/media/check/image-' + stamp + '.webp';
  await typeInto(imageSelector, newImage);
  console.log('save section again:', await clickNear(titleSelector, '^save section$'));
  await sleep(2500);
  reloaded = await api(`/api/admin/content/pages/${page.slug}`);
  check('section image address saved', reloaded.sections.find(s => s.id === section.id)?.imageUrl === newImage, reloaded.sections.find(s => s.id === section.id)?.imageUrl);

  if (item) {
    const itemSelector = `#item-${item.id}-title-input`;
    const newItemTitle = 'Checked row ' + stamp;
    await typeInto(itemSelector, newItemTitle);
    console.log('save row:', await clickNear(itemSelector, '^save row$'));
    await sleep(2500);
    reloaded = await api(`/api/admin/content/pages/${page.slug}`);
    const savedItem = reloaded.sections.find(s => s.id === withItems.id)?.items.find(i => i.id === item.id);
    check('row title saved', savedItem?.title === newItemTitle, savedItem?.title);
  } else {
    check('row title saved', true, 'no rows to edit on this page');
  }

  const before = await ev(`document.querySelectorAll('.section-item').length`);
  console.log('add row:', await clickNear(titleSelector, 'add row'));
  await sleep(3000);
  const afterAdd = await ev(`document.querySelectorAll('.section-item').length`);
  check('a row can be added', afterAdd === before + 1, `${before} -> ${afterAdd}`);
  const withNewRow = await api(`/api/admin/content/pages/${page.slug}`);
  const knownIds = new Set(original.sections.flatMap(s => s.items).map(i => i.id));
  addedItemId = withNewRow.sections.flatMap(s => s.items).map(i => i.id).find(x => !knownIds.has(x)) ?? null;

  if (addedItemId) {
    const rowSelector = `#item-${addedItemId}-title-input`;
    console.log('delete row (first click):', await clickNear(rowSelector, '^delete row$'));
    await sleep(700);
    check('one click does not delete a row', await ev(`document.querySelectorAll('.section-item').length === ${afterAdd}`));
    console.log('delete row (second click):', await clickNear(rowSelector, '^confirm delete$'));
    await sleep(3000);
    const left = await ev(`document.querySelectorAll('.section-item').length`);
    check('second click deletes the row', left === before, `${left} left`);
    addedItemId = null;
  }
} finally {
  await put(`/api/admin/content/sections/${section.id}`, { language: 'en', title: section.title, imageUrl: section.imageUrl ?? '' });
  if (item) await put(`/api/admin/content/sections/${withItems.id}/items/${item.id}`, { language: 'en', title: item.title });
  if (addedItemId) await del(`/api/admin/content/sections/${section.id}/items/${addedItemId}`);
  const restored = await api(`/api/admin/content/pages/${page.slug}`);
  const restoredSection = restored.sections.find(s => s.id === section.id);
  check('seeded copy restored', restoredSection?.title === section.title && (restoredSection?.imageUrl ?? '') === (section.imageUrl ?? ''), restoredSection?.title);
  chrome.kill('SIGKILL');
}

if (failures.length) { console.error(`\n${failures.length} failed:\n- ${failures.join('\n- ')}`); process.exit(1); }
console.log('\npage text editor: ok');

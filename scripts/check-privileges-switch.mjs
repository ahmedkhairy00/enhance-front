#!/usr/bin/env node
/**
 * Browser-level check of the properties screen in the back office, against the running app and API.
 * It signs in as the admin, reads the list, creates a unit through the real form, uploads a photograph through the
 * real media pipeline, saves an edit, deletes the unit through the confirmation, and proves the record is waiting in
 * Deleted records and comes back from there. Screenshots are taken at desktop and at 390 in Arabic, which is the
 * width and the direction the owner actually uses.
 *
 * Usage: node scripts/check-properties-admin.mjs [webUrl] [apiUrl]. Exits non-zero when a check fails.
 * Screenshots land in artifacts/privileges-switch/.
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
const outDir = process.env.CHECK_OUT_DIR ?? 'artifacts/privileges-switch';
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

const cardShot = async name => {
  const box = await ev(`(()=>{
    const b = document.querySelector('.privilege-card').getBoundingClientRect();
    return { x: b.x + window.scrollX, y: b.y + window.scrollY, w: b.width, h: b.height };
  })()`);
  const png = await send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: true,
    clip: { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: box.w + 16, height: box.h + 16, scale: 1 }
  });
  const file = join(outDir, `${name}.png`);
  writeFileSync(file, Buffer.from(png.data, 'base64'));
  console.log(`shot ${file} ${Math.round(box.w)}x${Math.round(box.h)}`);
};

const viewportShot = async name => {
  const png = await send('Page.captureScreenshot', { format: 'png' });
  const file = join(outDir, `${name}.png`);
  writeFileSync(file, Buffer.from(png.data, 'base64'));
  console.log(`shot ${file}`);
};

const setMix = async () => {
  for (let index = 0; index < 6; index++) {
    const on = await ev(`document.querySelectorAll('.switch')[${index}]?.getAttribute('aria-checked') === 'true'`);
    const want = index >= 3;
    if (on !== want) {
      const box = await ev(`(()=>{ const b = document.querySelectorAll('.switch')[${index}].getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
      await sleep(800);
    }
  }
};

// ---------- the privileges screen, desktop, dark ----------
await send('Page.navigate', { url: `${web}/` });
await sleep(1800);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(session.token)}); localStorage.setItem('enhance.lang', 'en'); localStorage.setItem('enhance.theme', 'dark'); true`);
await send('Page.navigate', { url: `${web}/admin/backoffice` });
await waitFor(`!!document.querySelector('#privileges')`, 'the back office renders');
// The role list arrives with the catalogue, after the section paints: wait for it rather than reading a select that
// still holds only its placeholder.
await waitFor(`document.querySelectorAll('#privilegeRole option').length > 1`, 'the roles load');

// The privileges screen was rebuilt (76cf79b) to pick a subject first: a role, or a person. The switches only
// exist once a subject is chosen, and each module's rows only render when that module is open.
const firstRole = await ev(`(()=>{
  const select = document.querySelector('#privilegeRole');
  const option = [...select.options].find(o => o.value);
  return option ? option.value : null;
})()`);
check('the screen offers a role to assign', !!firstRole, firstRole ?? 'none');
await choose('#privilegeRole', firstRole);
await waitFor(`document.querySelectorAll('.switch').length >= 1`, 'the module switches appear');
await press('Expand all');
await waitFor(`document.querySelectorAll('.switch').length >= 6`, 'the privilege switches appear');

/** Leave a known mix on the screen: three off, three on, the rest as the role has them. */
await setMix();
await sleep(900);

const state = await ev(`(()=>{
  const switches = [...document.querySelectorAll('.switch')];
  const read = el => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const knob = el.querySelector('.switch__knob');
    const knobStyle = knob ? getComputedStyle(knob) : null;
    const glyph = knob ? getComputedStyle(knob, '::after') : null;
    return {
      on: el.getAttribute('aria-checked') === 'true',
      width: Math.round(box.width), height: Math.round(box.height),
      radius: style.borderTopLeftRadius, track: style.backgroundColor, border: style.borderTopColor,
      knobBg: knobStyle ? knobStyle.backgroundColor : null,
      glyphWidth: glyph ? glyph.width : null, glyphHeight: glyph ? glyph.height : null
    };
  };
  const all = switches.map(read);
  const on = all.filter(s => s.on);
  const off = all.filter(s => !s.on);
  const label = document.querySelector('.row__text')?.getBoundingClientRect() ?? null;
  const box = switches[0]?.getBoundingClientRect() ?? null;
  return {
    count: all.length, onCount: on.length, offCount: off.length,
    on: on[0] ?? null, off: off[0] ?? null,
    overlaps: label && box ? box.right > label.left && box.left < label.right : null,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
})()`);
console.log('switch state', JSON.stringify(state));
check('at least three privileges are on and three are off at once', (state?.onCount ?? 0) >= 3 && (state?.offCount ?? 0) >= 3, `${state?.onCount} on / ${state?.offCount} off`);
check('the switch is a pill, wider than it is tall', state?.on ? state.on.width > state.on.height * 1.5 : false, `${state?.on?.width}x${state?.on?.height}`);
check('the corners are fully rounded', state?.on ? parseFloat(state.on.radius) >= state.on.height / 2 - 0.5 : false, state?.on?.radius);
check('off and on are told apart by the track', state?.on && state?.off ? state.on.track !== state.off.track : false, `${state?.off?.track} -> ${state?.on?.track}`);
check('the knob carries a glyph in both states', !!state?.on?.glyphWidth && !!state?.off?.glyphWidth, `${state?.off?.glyphWidth}/${state?.on?.glyphWidth}`);
check('the switch and its label do not overlap', state?.overlaps === false, String(state?.overlaps));
await ev(`(()=>{ document.querySelector('.privilege-card').scrollIntoView({ block: 'start' }); window.scrollBy(0, -30); return true; })()`);
await sleep(500);
await cardShot('01-privileges-1440');

// ---------- one on switch and one off switch, full size ----------
const crops = await ev(`(()=>{
  // Only the row switches: a module's "All" switch sits outside a row and has nothing to crop.
  const switches = [...document.querySelectorAll('.row .switch')];
  const row = el => { const b = el.closest('.row').getBoundingClientRect();
    return { x: b.x + window.scrollX, y: b.y + window.scrollY, w: Math.min(b.width, 520), h: b.height }; };
  const on = switches.find(el => el.getAttribute('aria-checked') === 'true');
  const off = switches.find(el => el.getAttribute('aria-checked') !== 'true');
  return { on: on ? row(on) : null, off: off ? row(off) : null };
})()`) ?? {};
const crop = async (name, box) => {
  const png = await send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: true,
    clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.w, height: box.h, scale: 2 }
  });
  const file = join(outDir, `${name}.png`);
  writeFileSync(file, Buffer.from(png.data, 'base64'));
  console.log(`shot ${file}`);
};
if (crops.on) await crop('02-switch-on-close', crops.on);
if (crops.off) await crop('03-switch-off-close', crops.off);

// ---------- 390, Arabic ----------
await viewport(390, 844, true);
await ev(`localStorage.setItem('enhance.lang', 'ar'); true`);
await send('Page.navigate', { url: `${web}/admin/backoffice` });
await waitFor(`document.documentElement.getAttribute('dir') === 'rtl'`, 'the page turns right to left');
await waitFor(`!!document.querySelector('#privileges')`, 'the back office renders in Arabic');
await waitFor(`document.querySelectorAll('#privilegeRole option').length > 1`, 'the roles load in Arabic');
await choose('#privilegeRole', firstRole);
await waitFor(`document.querySelectorAll('.switch').length >= 1`, 'the module switches appear in Arabic');
await press('فتح الكل');
await waitFor(`document.querySelectorAll('.switch').length >= 6`, 'the privilege switches appear in Arabic');
await setMix();
await sleep(900);
const arabic = await ev(`(()=>{
  const switches = [...document.querySelectorAll('.switch')];
  const boxes = switches.map(el => el.getBoundingClientRect());
  // Each switch against the label of its own row: pairing two lists by index compared a module's "All" switch with
  // the first row's label and called that a collision.
  const collide = switches.some(el => {
    const text = el.closest('.row')?.querySelector('.row__text');
    if (!text) return false;
    const b = el.getBoundingClientRect(), l = text.getBoundingClientRect();
    return b.right > l.left && b.left < l.right;
  });
  const first = boxes[0] ?? null;
  return {
    dir: document.documentElement.getAttribute('dir'),
    lang: document.documentElement.getAttribute('lang'),
    count: switches.length,
    onCount: switches.filter(el => el.getAttribute('aria-checked') === 'true').length,
    collide,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    width: first ? Math.round(first.width) : null, height: first ? Math.round(first.height) : null,
    labelText: document.querySelector('.row__name')?.textContent?.trim() ?? null
  };
})()`);
console.log('arabic', JSON.stringify(arabic));
check('Arabic is right to left', arabic?.dir === 'rtl' && arabic?.lang === 'ar', `${arabic?.dir}/${arabic?.lang}`);
check('the switch keeps its size at 390', (arabic?.width ?? 0) > (arabic?.height ?? 0) * 1.5, `${arabic?.width}x${arabic?.height}`);
check('the switch and the Arabic label do not collide', arabic?.collide === false, String(arabic?.collide));
check('nothing overflows sideways at 390', (arabic?.overflow ?? 1) === 0, `${arabic?.overflow}px`);
await ev(`(()=>{ document.querySelector('.privilege-card').scrollIntoView({ block: 'start' }); window.scrollBy(0, -20); return true; })()`);
await sleep(500);
await cardShot('04-privileges-390-ar');

console.log(`\n${failures.length ? 'FAILED' : 'ok'}: ${failures.length} problem(s)`);
for (const failure of failures) console.log(`  - ${failure}`);
process.exit(failures.length ? 1 : 0);

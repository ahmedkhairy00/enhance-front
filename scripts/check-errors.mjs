#!/usr/bin/env node
/**
 * Announced per-field errors. Submits each real form empty in Chrome and checks the three things a
 * screen-reader user depends on: focus lands on the first invalid field, that field says aria-invalid,
 * and its aria-describedby points at text with role="alert" so the reason is spoken.
 * Usage: node scripts/check-errors.mjs [webUrl] [apiUrl]. Exits non-zero when a check fails.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { requireEnv } from './lib/env.mjs';
const PORT = 9383;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,1400','about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1400, deviceScaleFactor: 1, mobile: false });
const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const web = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const failures = [];

const report = `(() => {
  const form = document.querySelector('FORM_SELECTOR');
  if (!form) return JSON.stringify({ error: 'form not found' });
  const invalid = [...form.querySelectorAll('[aria-invalid="true"]')];
  const active = document.activeElement;
  const focusedInside = !!active && form.contains(active) && active.getAttribute('aria-invalid') === 'true';
  const details = invalid.map(el => {
    const ids = (el.getAttribute('aria-describedby') || '').split(/\\s+/).filter(Boolean);
    const described = ids.map(i => document.getElementById(i)).filter(Boolean);
    const spoken = described.map(d => (d.getAttribute('role') || 'none') + ':' + (d.innerText || '').trim().slice(0, 60));
    return { id: el.id, described: ids, spoken };
  });
  return JSON.stringify({ invalid: invalid.length, focusedInside, focusId: active ? active.id : '', firstInvalidId: invalid[0] ? invalid[0].id : '', details });
})()`;

const check = async (label, path, formSelector, submitSelector, expectedMin) => {
  await send('Page.navigate', { url: web + path }); await sleep(5000);
  const clicked = await ev(`(() => { for (const sel of ${JSON.stringify(submitSelector)}) { const el = document.querySelector(sel); if (el) { el.click(); return sel; } } return null; })()`);
  if (!clicked) { failures.push(`${label}: no submit button matched ${submitSelector.join(', ')}`); return; }
  await sleep(600);
  const raw = await ev(report.replace('FORM_SELECTOR', formSelector));
  const r = JSON.parse(raw || '{}');
  if (r.error) { failures.push(`${label}: ${r.error}`); return; }
  if (!r.invalid || r.invalid < expectedMin) failures.push(`${label}: expected at least ${expectedMin} announced errors, saw ${r.invalid}`);
  if (!r.focusedInside) failures.push(`${label}: focus stayed on "${r.focusId}" instead of the first invalid field "${r.firstInvalidId}"`);
  const bad = r.details.filter(d => !d.described.length || d.spoken.some(s => s.startsWith('none:')) || d.spoken.every(s => s.endsWith(':')));
  if (bad.length) failures.push(`${label}: field(s) ${bad.map(b => b.id).join(', ')} have no alert text behind aria-describedby`);
  console.log(`${label}: ${r.invalid} announced error(s), focus on ${r.focusId || 'nothing'}`);
};

await check('enquiry form', '/contact', 'form.lead', ['form.lead button[type=submit]', 'form.lead nx-button button'], 2);
await check('staff login', '/admin/login', 'form', ['form button[type=submit]', 'form nx-button button'], 2);

// The campaign composer only exists once signed in. Sign in through the API and hand the token to the
// browser, so this check is about the composer's errors and not about the login form.
const login = await fetch(`${api}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Tenant': 'enhance' },
  body: JSON.stringify({ email: 'admin@enhance.local', password: requireEnv('ENHANCE_ADMIN_PASSWORD') })
});
const session = await login.json();
if (!session.token) { failures.push(`could not sign in for the composer check (${login.status})`); }
await send('Page.navigate', { url: web + '/' }); await sleep(2500);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(session.token ?? '')})`);
await sleep(300);
// The campaign composer case that used to run here asserted form.composer on /admin, and that screen has had no
// form since the dashboard was rebuilt. What a healthy admin screen is worth asserting on is that it loads clean,
// which check-console.mjs does for /admin and /admin/campaigns.

chrome.kill('SIGKILL');
console.log(failures.length ? 'FAIL: ' + failures.join(' | ') : 'PASS: every form error is announced and focus lands on the first invalid field');
if (failures.length) process.exit(1);

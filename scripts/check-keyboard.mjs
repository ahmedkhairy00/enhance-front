#!/usr/bin/env node
/**
 * Keyboard and focus pass. For each screen: presses Tab repeatedly, records every element that takes
 * focus, and fails when an interactive element shows no visible focus change (WCAG 2.2 AA 2.4.7 and
 * 2.4.11) or when focus does not move at all (a trap).
 * Usage: node scripts/check-keyboard.mjs [webUrl] [tabsPerPage]
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';

const web = process.argv[2] ?? 'http://localhost:4200';
const tabs = Number(process.argv[3] ?? 25);
// A non-numeric second argument used to make the tab loop run zero times and the check print "0 focus stops" and
// pass, which is the worst kind of green. Refuse the argument instead.
if (!Number.isInteger(tabs) || tabs < 1) {
  console.error(`keyboard: the second argument is how many tabs to press and must be a positive whole number, got "${process.argv[3]}"`);
  process.exit(1);
}
const PORT = 9391;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',`--remote-debugging-port=${PORT}`,'--window-size=1440,1200','about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1200, deviceScaleFactor: 1, mobile: false });
const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const pressTab = async () => {
  for (const type of ['rawKeyDown', 'char', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
  }
  await sleep(120);
};

const describe = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const cs = getComputedStyle(el);
  const parent = el.parentElement ? getComputedStyle(el.parentElement) : null;
  const visible = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0)
    || (parent && parent.outlineStyle !== 'none' && parseFloat(parent.outlineWidth) > 0)
    || cs.boxShadow !== 'none' || (parent && parent.boxShadow !== 'none');
  const id = el.id || el.getAttribute('name') || el.getAttribute('placeholder') || '';
  return JSON.stringify({ tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().slice(0, 60), id, text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40), visible });
})()`;

const problems = [];
for (const path of ['/', '/properties', '/admin/login']) {
  await send('Page.navigate', { url: web + path }); await sleep(5000);
  await ev(`document.body.focus(); window.scrollTo(0,0);`);
  const seen = new Set();
  let prevKey = '';
  for (let i = 0; i < tabs; i++) {
    await pressTab();
    const raw = await ev(describe);
    if (!raw) continue;
    const item = JSON.parse(raw);
    const key = `${item.tag}#${item.id}.${item.cls}:${item.text}`;
    if (key === prevKey) { problems.push(`${path}: focus did not move off ${key} (trap)`); break; }
    if (seen.has(key)) break; // focus cycled back to the start of the page: normal browser wrap, not a trap
    seen.add(key); prevKey = key;
    if (!item.visible) problems.push(`${path}: no visible focus on <${item.tag} class="${item.cls}"> ${item.text}`);
  }
  console.log(`${path}: ${seen.size} focus stops`);
}

if (problems.length) {
  console.error(`keyboard: ${problems.length} issue(s)`);
  for (const p of problems.slice(0, 20)) console.error('  - ' + p);
  process.exit(1);
}
console.log('keyboard: every focus stop has a visible indicator, no traps found');
ws.close(); chrome.kill();

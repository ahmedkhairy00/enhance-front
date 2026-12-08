#!/usr/bin/env node
/**
 * The assistant, end to end in a real browser: answer the four questions, take the nearest option,
 * fill the enquiry form and submit it, then assert the request that left the browser carried the
 * project and the whole conversation. This is the path a visitor takes, so it is the one that has to
 * be seen working, not just the API behind it.
 *
 * Typing is done with real key events on purpose: setting .value and dispatching a synthetic input
 * event races the re-render and can report a form that looks filled but is empty in the model.
 *
 * Usage: node scripts/check-assistant.mjs [webUrl] [apiUrl]. Exits non-zero on failure.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
const PORT = 9385;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,1600','about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map(); const posts = [];
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Network.requestWillBeSent' && m.params.request.url.includes('/api/leads') && m.params.request.postData) posts.push(m.params.request.postData); });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1600, deviceScaleFactor: 1, mobile: false });
const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const web = process.argv[2] ?? 'http://localhost:4200';
const failures = [];

const clickChip = async text => {
  const hit = await ev(`(() => { const c = [...document.querySelectorAll('.chip')].find(x => x.innerText.includes(${JSON.stringify(text)})); if (!c) return null; c.click(); return c.innerText; })()`);
  if (!hit) failures.push(`no chip matching "${text}"`);
  return hit;
};
const typeInto = async (fieldId, text) => {
  const box = await ev(`(() => { const el = document.getElementById(${JSON.stringify(fieldId)}); if (!el) return null; const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`);
  if (!box) { failures.push(`field ${fieldId} not on the page`); return; }
  const { x, y } = JSON.parse(box);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(150);
  for (const ch of text) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
    await sleep(20);
  }
};

await send('Page.navigate', { url: web + '/assistant' }); await sleep(7000);
if (!(await ev(`!!document.querySelector('.ask__title')`))) failures.push('the assistant page did not render');
await clickChip('Sheikh Zayed'); await sleep(1200);
await typeInto('ask-budget', '12000000'); await sleep(300);
await ev(`document.querySelector('.ask__form nx-button button')?.click()`); await sleep(1000);
await clickChip('3 '); await sleep(900);
await clickChip('Ready'); await sleep(4000);

const results = await ev(`document.querySelector('.ask__results')?.innerText.replace(/\\n+/g, ' ') ?? ''`);
if (!/above your budget|below your budget|available right now/i.test(results)) failures.push('no match answer was shown: ' + results.slice(0, 120));
const tookNearest = await ev(`(() => { const b = [...document.querySelectorAll('nx-button button')].find(x => x.innerText.toLowerCase().includes('ask about')); if (!b) return false; b.click(); return true; })()`);
if (!tookNearest) failures.push('no "ask about" button after the answer');
await sleep(2000);

await typeInto('lead-name', 'Mona Sameh');
await typeInto('lead-email', 'mona.sameh@example.com');
await ev(`(document.querySelector('form.lead button[type=submit]') || document.querySelector('form.lead nx-button button'))?.click()`);
await sleep(4500);

const status = await ev(`document.querySelector('.lead__success, .lead__error')?.innerText ?? 'none'`);
const payload = posts.length ? posts[posts.length - 1] : '';
let body = {};
try { body = JSON.parse(payload); } catch { failures.push('the enquiry request carried no JSON body'); }
if (!/thank you/i.test(status)) failures.push('the visitor saw no confirmation, status was: ' + status);
if (body.name !== 'Mona Sameh') failures.push('the typed name did not reach the request');
if (!body.projectId) failures.push('the enquiry did not carry the project the visitor chose');
const transcript = body.assistantContext?.transcript ?? [];
if (transcript.length < 4) failures.push(`the conversation was not attached to the lead (${transcript.length} rows)`);
if (body.assistantContext?.budget !== 12000000) failures.push('the budget was not attached to the lead');

console.log('match answer:', results.slice(0, 140));
console.log('lead sent:', JSON.stringify({ name: body.name, projectId: body.projectId, budget: body.assistantContext?.budget, transcript: transcript.length }));
chrome.kill('SIGKILL');
console.log(failures.length ? 'FAIL: ' + failures.join(' | ') : 'PASS: the assistant runs end to end and the lead carries its project and conversation');
if (failures.length) process.exit(1);

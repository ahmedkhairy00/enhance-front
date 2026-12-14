#!/usr/bin/env node
/**
 * The media screen, end to end in a real browser: pick a project, upload two files through the
 * file input, see the thumbnails render, promote one asset to cover, and delete with the two click
 * guard. Files go in through the browser, not through fetch, because the upload path is the part
 * that broke before: the old panel attached every file to whichever property came back first.
 *
 * The check cleans up after itself, so it can run against a real project without leaving files.
 *
 * Usage: node scripts/check-media.mjs [webUrl] [apiUrl]. Exits non-zero on failure.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requireEnv } from './lib/env.mjs';

const webUrl = process.argv[2] ?? 'http://localhost:4200';
const apiUrl = process.argv[3] ?? 'http://localhost:5080';
const email = process.env.ENHANCE_ADMIN_EMAIL ?? 'admin@enhance.local';
const password = requireEnv('ENHANCE_ADMIN_PASSWORD');
const tenant = process.env.ENHANCE_TENANT ?? 'enhance';
const PORT = 9391;
const failures = [];
const check = (name, ok, detail = '') => { if (!ok) failures.push(`${name}${detail ? ': ' + detail : ''}`); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`); };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAVElEQVR4nO3PQQ3AIADAQEiQgzCs4HoieFyW9BS0c587/mzpgFcNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oH9v0AduvH1jAAAAAAElFTkSuQmCC', 'base64');
const dir = mkdtempSync(join(tmpdir(), 'enhance-media-'));
const fileA = join(dir, 'check-a.png');
const fileB = join(dir, 'check-b.png');
writeFileSync(fileA, png);
writeFileSync(fileB, png);

const session = await fetch(`${apiUrl}/api/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tenant': tenant },
  body: JSON.stringify({ email, password })
}).then(r => r.json());
if (!session.token) { console.error('login failed'); process.exit(1); }
const api = path => fetch(apiUrl + path, { headers: { 'X-Tenant': tenant, Authorization: `Bearer ${session.token}` } }).then(r => r.json());

const projects = await api('/api/admin/projects');
const project = (Array.isArray(projects) ? projects : projects.items ?? [])[0];
if (!project) { console.error('no project to attach media to'); process.exit(1); }
const before = (await api(`/api/admin/media?projectId=${project.id}`)).total;

const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',`--remote-debugging-port=${PORT}`,'--window-size=1440,2400','about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;

try {
  await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 2400, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: webUrl + '/' }); await sleep(2500);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(session.token)}); localStorage.setItem('enhance.lang', 'en'); true`);
  // The media panel lives in the back office, not on the dashboard: /admin now redirects to /admin/dashboard.
  await send('Page.navigate', { url: webUrl + '/admin/backoffice' }); await sleep(10000);

  const panel = `document.querySelector('#media-target').closest('section.panel')`;
  check('media panel present', await ev(`!!${panel}`));
  await ev(`(() => { const s = document.querySelector('#media-target'); s.value = ${JSON.stringify(project.id)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(2500);
  // The project keeps whatever it already carried, so every count below is relative to what was there first.
  const cardsBefore = await ev(`document.querySelectorAll('.media-card').length`);
  const idsBefore = new Set(((await api(`/api/admin/media?projectId=${project.id}`)).items ?? []).map(m => m.id));

  const doc = await send('DOM.getDocument', { depth: -1 });
  const node = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#media-file' });
  check('file input found', !!node?.nodeId);
  await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [fileA] });
  await sleep(9000);
  await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [fileB] });
  await sleep(9000);

  const cards = await ev(`document.querySelectorAll('.media-card').length`);
  check('two uploads appear as cards', cards === cardsBefore + 2, `saw ${cardsBefore} before, ${cards} after`);
  await ev(`${panel}.scrollIntoView({ block: 'start' })`);
  await sleep(2500);
  // Match by identity, not by position: the two new assets are the ones the API did not have before, and each card
  // carries its asset id in the thumbnail address. Reading "the last two cards" found a failed asset left in the
  // project from an earlier run and called a good upload broken.
  const after = (await api(`/api/admin/media?projectId=${project.id}`)).items ?? [];
  const mine = after.filter(m => !idsBefore.has(m.id));
  check('both uploads are stored as assets', mine.length === 2, `${mine.length} new asset(s)`);
  check('both stored assets are ready', mine.every(m => m.status === 'ready'), mine.map(m => m.status).join(','));
  const ids = mine.map(m => m.id);
  let widths = '';
  for (let i = 0; i < 20; i++) {
    widths = await ev(`(${JSON.stringify(ids)}).map(id => document.querySelector('.media-card__image[src*="' + id + '"]')?.naturalWidth ?? -1).join(',')`);
    if (widths.split(',').every(w => Number(w) > 0)) break;
    await sleep(700);
  }
  check('thumbnails render', widths.split(',').every(w => Number(w) > 0), `widths ${widths} for the two new assets`);

  await ev(`(() => { const second = [...document.querySelectorAll('.media-card')][${cardsBefore + 1}]; [...second.querySelectorAll('nx-button button')].find(b => /make cover/i.test(b.textContent))?.click(); })()`);
  await sleep(3500);
  const covers = (await api(`/api/admin/media?projectId=${project.id}`)).items.filter(m => m.isCover).length;
  check('cover is set on the server', covers === 1, `${covers} covers`);
  check('cover badge shows in the grid', await ev(`document.querySelectorAll('.media-card nx-badge').length === 1`));
  check('the cover card offers no make-cover button', await ev(`(()=>{const badge=document.querySelector('.media-card nx-badge');const card=badge?.closest('.media-card');return !!card && ![...card.querySelectorAll('nx-button button')].some(b=>/make cover/i.test(b.textContent));})()`));

  // Delete one of the two assets this run uploaded, addressed by its id, so a card left in the project cannot decide
  // the result.
  const cardOf = id => `document.querySelector('.media-card:has(.media-card__image[src*="' + ${JSON.stringify(id)} + '"])')`;
  const victim = ids[1];
  await ev(`(()=>{const card=${cardOf(victim)}; const b=[...card.querySelectorAll('nx-button button')].find(x=>/^delete$/i.test(x.textContent.trim())); b?.click(); return !!b;})()`);
  await sleep(600);
  const afterFirst = await ev(`document.querySelectorAll('.media-card').length`);
  check('one click does not delete', afterFirst === cards, `cards went ${cards} -> ${afterFirst}`);
  check('first click asks to confirm', await ev(`(()=>{const card=${cardOf(victim)}; return !!card && /confirm delete/i.test(card.innerText);})()`));
  await ev(`(()=>{const card=${cardOf(victim)}; const b=[...card.querySelectorAll('nx-button button')].find(x=>/confirm delete/i.test(x.textContent)); b?.click(); return !!b;})()`);
  await sleep(3500);
  const afterSecond = await ev(`document.querySelectorAll('.media-card').length`);
  check('second click deletes', afterSecond === cards - 1, `cards went ${cards} -> ${afterSecond}`);

  // A video stored as sent has no poster frame, so the grid has to show the video element itself.
  if (process.env.ENHANCE_VIDEO_FILE) {
    const beforeVideo = await ev(`document.querySelectorAll('.media-card').length`);
    await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [process.env.ENHANCE_VIDEO_FILE] });
    await sleep(12000);
    const cardsNow = await ev(`document.querySelectorAll('.media-card').length`);
    check('video upload appears as a card', cardsNow === beforeVideo + 1, `cards went ${beforeVideo} -> ${cardsNow}`);
    const video = await ev(`(() => { const v = [...document.querySelectorAll('.media-card video')][0]; return v ? { ready: v.readyState, width: v.videoWidth, src: v.getAttribute('src') } : null; })()`);
    check('video card shows the video itself', !!video && video.ready >= 1 && video.width > 0, JSON.stringify(video));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(process.env.ENHANCE_VIDEO_SHOT ?? join(dir, 'media-video.png'), Buffer.from(shot.data, 'base64'));
  }
} finally {
  const items = (await api(`/api/admin/media?projectId=${project.id}`)).items;
  for (const item of items.slice(0, Math.max(0, items.length - before))) {
    await fetch(`${apiUrl}/api/admin/media/${item.id}`, { method: 'DELETE', headers: { 'X-Tenant': tenant, Authorization: `Bearer ${session.token}` } });
  }
  const left = (await api(`/api/admin/media?projectId=${project.id}`)).total;
  check('cleanup leaves the project as found', left === before, `${left} left, ${before} before`);
  chrome.kill('SIGKILL');
}

if (failures.length) { console.error(`\n${failures.length} failed:\n- ${failures.join('\n- ')}`); process.exit(1); }
console.log('\nmedia screen: ok');

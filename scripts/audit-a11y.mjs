#!/usr/bin/env node
/**
 * Runs axe-core (WCAG 2.2 A/AA rules) against the real screens in both themes, through Chrome.
 * Usage: node scripts/audit-a11y.mjs [baseUrl] [apiUrl]
 * Writes artifacts/a11y-audit.json (or $CHECK_OUT_DIR/a11y-audit.json) and prints a summary.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { join } from 'node:path';
import { requireEnv } from './lib/env.mjs';

const base = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const PORT = 9351;
const axeSource = fs.readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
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

const adminPassword = requireEnv('ENHANCE_ADMIN_PASSWORD');

const login = async (email) => {
  await send('Page.navigate', { url: `${base}/admin/login` }); await sleep(2500);
  const stored = await ev(`(async()=>{const r=await fetch('${api}/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'${email}',password:'${adminPassword}'})});const d=await r.json();if(!d.token)return 'no-token';localStorage.setItem('enhance.token',d.token);return 'token-stored';})()`);
  await sleep(500);
  return stored;
};

const audit = async (path, theme, label) => {
  await ev(`localStorage.setItem('enhance.theme','${theme}')`);
  await send('Page.navigate', { url: `${base}${path}` }); await sleep(4000);
  const nameless = await ev(`JSON.stringify([...document.querySelectorAll('button')].filter(b=>!(b.innerText||'').trim() && !b.getAttribute('aria-label')).map(b=>b.outerHTML.slice(0,240)))`);
  if (nameless && nameless !== '[]') console.log(`  buttons with no text on ${label} (${theme}): ${nameless}`);
  await ev(axeSource);
  const result = await ev(`(async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});return JSON.stringify({violations:r.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.length,targets:v.nodes.slice(0,3).map(n=>n.target.join(' ')),summary:v.nodes[0]?.failureSummary}))});})()`);
  const parsed = JSON.parse(result || '{"violations":[]}');
  console.log(`\n== ${label} (${theme}) ${path}: ${parsed.violations.length} violation type(s)`);
  for (const v of parsed.violations) console.log(`  - ${v.id} [${v.impact}] x${v.nodes} ${v.help} :: ${v.targets[0] ?? ''}`);
  return { label, theme, path, violations: parsed.violations };
};

const report = [];
for (const theme of ['light', 'dark']) {
  await send('Page.navigate', { url: `${base}/` }); await sleep(3000);
  report.push(await audit('/', theme, 'home'));
  report.push(await audit('/properties', theme, 'properties'));
  report.push(await audit('/admin/login', theme, 'admin login'));
}
const ok = await login('admin@enhance.local');
console.log('admin login for dashboard:', ok);
report.push(await audit('/sales', 'light', 'sales desk'));
report.push(await audit('/sales', 'dark', 'sales desk'));
report.push(await audit('/admin', 'light', 'admin dashboard'));
report.push(await audit('/admin', 'dark', 'admin dashboard'));
report.push(await audit('/admin/deleted', 'light', 'deleted records'));
report.push(await audit('/admin/deleted', 'dark', 'deleted records'));
const outDir = process.env.CHECK_OUT_DIR ?? 'artifacts';
fs.mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, 'a11y-audit.json');
fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
console.log(`\nsaved ${outFile}`);
ws.close(); chrome.kill();

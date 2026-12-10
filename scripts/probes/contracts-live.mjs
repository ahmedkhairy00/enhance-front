import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ar-EG' });
const p = await c.newPage();
await p.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
const bad = [];
p.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace('http://localhost:5080', '')); });
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2200);
for (const path of ['/admin/contracts', '/admin/contract-template']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1600);
  const t = await p.evaluate(() => { const m = document.querySelector('.shell__main') || document.body; const c = m.cloneNode(true); c.querySelectorAll('nav').forEach(n => n.remove()); return c.innerText; });
  console.log(path, '|', t.replace(/\s+/g, ' ').slice(0, 220));
  await p.screenshot({ path: `/downloads/contracts/${path.split('/').pop()}--ar--live.png` });
}
console.log('http errors:', JSON.stringify(bad.slice(0, 6)));
await b.close();

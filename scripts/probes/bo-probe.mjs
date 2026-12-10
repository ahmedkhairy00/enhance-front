import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2200);
await p.goto('http://127.0.0.1:4200/admin/backoffice', { waitUntil: 'networkidle' });
await p.waitForTimeout(2000);
console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('table')].map((t, i) => ({
  i, heads: [...t.querySelectorAll('th')].map(th => th.textContent.trim()).slice(0, 8), rows: t.querySelectorAll('tbody tr').length,
  box: (() => { const r = t.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) }; })(),
}))), null, 1));
await b.close();

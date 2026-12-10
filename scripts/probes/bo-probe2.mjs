import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1200 }, locale: 'en' });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2200);
await p.goto('http://127.0.0.1:4200/admin/backoffice', { waitUntil: 'networkidle' });
await p.waitForTimeout(2200);
console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('table')].map((t,i)=> ({
  i, th: [...t.querySelectorAll('th')].map(x=>x.textContent.trim()),
  rows: t.querySelectorAll('tbody tr').length,
  firstRow: [...(t.querySelector('tbody tr')?.querySelectorAll('td')||[])].map(x=>x.textContent.trim().slice(0,18)),
})).filter(t => t.th.length === 6)), null, 1));
await b.close();

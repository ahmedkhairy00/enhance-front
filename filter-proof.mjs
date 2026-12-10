import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const calls = [];
p.on('request', r => { const u = r.url(); if (u.includes('/api/properties?')) calls.push(u.split('/api/properties?')[1]); });
const state = () => p.evaluate(() => ({
  url: location.pathname + location.search,
  cards: document.querySelectorAll('a[href*="/properties/"]').length,
  found: (document.querySelector('.results')?.textContent || '').trim(),
  q: document.querySelector('input#q')?.value ?? document.querySelector('.filters input')?.value,
  type: document.querySelector('select[name=type]')?.value,
  beds: document.querySelector('select[name=beds]')?.value,
  price: document.querySelector('select[name=price]')?.value,
}));
const cases = ['/properties', '/properties?type=Villa', '/properties?q=villa', '/properties?q=villa&beds=3', '/properties?price=1000000-3000000', '/properties?price=10000000-', '/properties?page=2'];
for (const path of cases) {
  calls.length = 0;
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1400);
  console.log(path.padEnd(40), JSON.stringify(await state()), 'api:', JSON.stringify(calls.slice(-1)));
}
// typing updates the address bar
await p.goto('http://127.0.0.1:4200/properties', { waitUntil: 'networkidle' });
await p.waitForTimeout(1200);
await p.locator('input').first().fill('villa');
await p.waitForTimeout(1800);
console.log('typing villa'.padEnd(40), JSON.stringify(await state()));
// choosing a type from the select
await p.locator('select[name=type]').selectOption('Villa');
await p.waitForTimeout(1800);
console.log('then select Villa'.padEnd(40), JSON.stringify(await state()));
await b.close();

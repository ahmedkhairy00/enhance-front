import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const calls = [];
p.on('request', r => { const u = r.url(); if (u.includes('/api/properties?')) calls.push(u.split('/api/properties?')[1]); });
await p.goto('http://127.0.0.1:4200/s/enhance', { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
await p.locator('.strip input[name=q]').fill('villa');
await p.locator('.strip select[name=type]').selectOption('Villa');
await p.locator('.strip select[name=price]').selectOption('10000000-');
await p.locator('.strip button[type=submit], .strip__submit button').first().click();
await p.waitForTimeout(2500);
console.log('after strip submit', JSON.stringify(await p.evaluate(() => ({
  url: location.pathname + location.search,
  cards: document.querySelectorAll('a[href*="/properties/"]').length,
  found: (document.querySelector('.results')?.textContent || '').trim(),
  type: document.querySelector('select[name=type]')?.value,
  price: document.querySelector('select[name=price]')?.value,
  q: document.querySelector('.filters input')?.value,
}))));
console.log('api', JSON.stringify(calls.slice(-2)));
await b.close();

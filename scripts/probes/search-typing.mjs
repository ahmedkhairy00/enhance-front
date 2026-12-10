import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const reqs = [];
p.on('request', r => { if (r.url().includes('/api/properties?')) reqs.push(r.url().replace('http://127.0.0.1:5080','')); });
await p.goto('http://127.0.0.1:4200/properties', { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
const before = await p.evaluate(() => document.querySelectorAll('a[href*="/properties/"]').length);
const input = p.locator('input#q, nx-field#q input, input').first();
await input.fill('villa');
await p.waitForTimeout(2500);
const after = await p.evaluate(() => ({
  cards: document.querySelectorAll('a[href*="/properties/"]').length,
  url: location.href,
  total: (document.body.innerText.match(/(\d+)\s+(homes|properties|results)/i) || [])[0] || null,
}));
console.log('cards before', before, 'after typing villa', JSON.stringify(after));
console.log('api calls', JSON.stringify(reqs.slice(-4)));
await b.close();

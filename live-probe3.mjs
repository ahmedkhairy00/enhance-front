import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
const p = await c.newPage();
const api = [];
p.on('response', r => { const u = r.url(); if (u.includes('/api/')) api.push(r.status() + ' ' + u.replace('https://enahnce.runasp.net','')); });
await p.goto('https://enhance-front.vercel.app/s/enhance', { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(() => ({
  statsItems: document.querySelectorAll('.stats__item').length,
  countsBand: document.querySelectorAll('.counts-band').length,
  heroText: document.querySelector('h1')?.textContent?.trim(),
  offering: [...document.querySelectorAll('.offering__items li')].map(x => x.textContent.trim()).slice(0,6),
})), null, 1));
console.log(api.slice(0, 14).join('\n'));
await b.close();

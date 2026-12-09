import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ar' });
const p = await c.newPage();
await p.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
await p.goto('http://127.0.0.1:4200/', { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(() => {
  const el = document.querySelector('.hero nx-eyebrow, nx-eyebrow');
  return { html: el?.outerHTML?.slice(0, 300), heroFirst: document.querySelector('.hero')?.innerHTML.slice(0, 400) };
}), null, 1));
await b.close();

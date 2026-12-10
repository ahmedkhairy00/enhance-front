import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
const p = await c.newPage();
await p.goto('https://enhance-front.vercel.app/', { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(() => ({
  bundle: [...document.querySelectorAll('script[src]')].map(s => s.src.split('/').pop()).join(','),
  h1: document.querySelector('h1')?.textContent?.trim().slice(0, 60),
}))));
await b.close();

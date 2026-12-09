import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
const p = await c.newPage();
await p.addInitScript(() => localStorage.setItem('enhance.lang', 'en'));
await p.goto('https://enhance-front.vercel.app/s/enhance', { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(4000);
console.log(JSON.stringify(await p.evaluate(() => ({
  url: location.href,
  h1: document.querySelector('h1')?.textContent?.trim(),
  statsItems: document.querySelectorAll('.stats__item').length,
  countsBand: document.querySelectorAll('.counts-band').length,
  countsValues: [...document.querySelectorAll('.counts-band__value, .stats__value')].map(x => x.textContent.trim()),
  sections: [...document.querySelectorAll('main section')].map(s => s.className).slice(0, 14),
  bodyLen: document.body.innerText.length,
}))));
await p.screenshot({ path: '/downloads/root/live-after-ce8afb3-1440.png', fullPage: true });
await b.close();

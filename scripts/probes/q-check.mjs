import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const p = await c.newPage();
for (const url of ['http://127.0.0.1:4200/', 'http://127.0.0.1:4200/?utm_source=x']) {
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  console.log(url, JSON.stringify(await p.evaluate(() => ({ headers: document.querySelectorAll('header').length, trial: /free trial/i.test(document.body.textContent||''), newsletter: /newsletter/i.test(document.body.textContent||''), h1: document.querySelector('h1')?.textContent?.trim().slice(0,40) }))));
}
await p.goto('http://127.0.0.1:4200/?utm_source=x', { waitUntil: 'networkidle' });
await p.waitForTimeout(1200);
await p.screenshot({ path: '/downloads/root/root-query-1440.png', fullPage: true });
await b.close();

import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
for (const path of ['/properties', '/properties?q=zzzznothing', '/properties?q=villa']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  console.log(path.padEnd(28), JSON.stringify(await p.evaluate(() => ({
    cards: document.querySelectorAll('a[href*="/properties/"]').length,
    body: document.body.innerText.replace(/\s+/g,' ').slice(0, 120),
  }))));
}
await b.close();

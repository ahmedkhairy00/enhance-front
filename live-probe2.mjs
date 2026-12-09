import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const p = await c.newPage();
await p.goto('https://enhance-front.vercel.app/s/enhance', { waitUntil: 'networkidle', timeout: 45000 });
await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(() => ({
  sections: [...document.querySelectorAll('section')].map(s => s.id || s.className).slice(0, 14),
  statsBand: document.querySelector('section.stats')?.innerText?.slice(0, 80) ?? null,
  countsBand: !!document.querySelector('.counts-band'),
  langs: /Languages/i.test(document.body.innerText),
})), null, 1));
await p.screenshot({ path: '/downloads/root/live-buyer-1440.png', fullPage: true });
await b.close();

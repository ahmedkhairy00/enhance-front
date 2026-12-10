import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (let i = 0; i < 6; i++) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await c.newPage();
  await p.goto('https://enhance-front.vercel.app/s/enhance', { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(1600);
  const info = await p.evaluate(() => ({
    nav: [...document.querySelectorAll('header nav a')].map(a => a.textContent.trim()),
    counters: [...document.querySelectorAll('.stats__value, .counts-band__value')].map(x => x.textContent.trim()),
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  }));
  console.log('try', i, JSON.stringify(info));
  await c.close();
  if (!info.nav.includes('What we offer')) break;
  await new Promise(r => setTimeout(r, 15000));
}
await b.close();

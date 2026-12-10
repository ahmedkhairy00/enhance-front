import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (let i = 0; i < 3; i++) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US' });
  const p = await c.newPage();
  await p.goto('https://enhance-front.vercel.app/?cb=' + Date.now(), { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(1500);
  const info = await p.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim().slice(0, 45), search: !!document.querySelector('input[type=search]'), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  console.log('try', i, JSON.stringify(info));
  if (i === 2) await p.screenshot({ path: '/downloads/root/live-en-1440.png', fullPage: true });
  await c.close();
}
await b.close();

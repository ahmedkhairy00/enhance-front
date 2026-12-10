import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (let i = 0; i < 6; i++) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await c.newPage();
  await p.goto('https://enhance-front.vercel.app/?utm_source=proof', { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(1500);
  const info = await p.evaluate(() => ({ headers: document.querySelectorAll('header').length, trial: /free trial/i.test(document.body.textContent||''), h1: document.querySelector('h1')?.textContent?.trim().slice(0,42), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  console.log('try', i, JSON.stringify(info));
  if (info.headers === 1 && !info.trial) { await p.screenshot({ path: '/downloads/root/live-final-1440.png', fullPage: true }); await c.close(); break; }
  await c.close();
  await new Promise(r => setTimeout(r, 15000));
}
await b.close();

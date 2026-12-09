import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [port, tag] of [[4300, 'before'], [4200, 'after']]) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US' });
  const p = await c.newPage();
  await p.goto(`http://127.0.0.1:${port}/s/enhance`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1800);
  const read = await p.evaluate(() => {
    const h = document.querySelector('header');
    return {
      nav: [...document.querySelectorAll('header a, header button')].map(a => a.textContent.trim()).filter(Boolean),
      trial: /trial/i.test(h?.textContent || ''),
      h1: document.querySelector('h1')?.textContent?.trim().slice(0, 50),
    };
  });
  console.log(tag, port, JSON.stringify(read));
  await p.screenshot({ path: `/downloads/root/site-header--${tag}.png`, clip: { x: 0, y: 0, width: 1440, height: 96 } });
  await p.screenshot({ path: `/downloads/root/site-full--${tag}.png` });
  await c.close();
}
await b.close();

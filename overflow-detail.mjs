import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const paths = ['/properties/sunstone-park-villa','/properties/xss-probe-villa','/projects/xss-probe-project'];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 900 }, locale: 'en' });
const p = await c.newPage();
for (const path of paths) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  const r = await p.evaluate(() => {
    const wide = [...document.querySelectorAll('*')].filter(e => e.scrollWidth > document.documentElement.clientWidth + 1).slice(0, 4).map(e => e.tagName.toLowerCase() + '.' + (e.className || '').toString().split(' ')[0] + ' sw=' + e.scrollWidth);
    return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, wide, h1: document.querySelector('h1')?.textContent?.trim().slice(0, 40) };
  });
  console.log(path.padEnd(34), JSON.stringify(r));
}
await b.close();

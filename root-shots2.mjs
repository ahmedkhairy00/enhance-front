import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [w, name] of [[1440, '1440'], [390, '390']]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: 'en-US' });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:4200/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1400);
  const info = await p.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim(), cards: getComputedStyle(document.querySelector('.cards')).gridTemplateColumns, scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  console.log('root', name, JSON.stringify(info));
  await p.screenshot({ path: `/downloads/root/root2-en-${name}.png`, fullPage: true });
  await c.close();
}
// the workspace site still answers at its own address
const c2 = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US' });
const p2 = await c2.newPage();
await p2.goto('http://127.0.0.1:4200/s/enhance', { waitUntil: 'networkidle' });
await p2.waitForTimeout(1600);
console.log('site /s/enhance', JSON.stringify(await p2.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim().slice(0, 60), header: !!document.querySelector('header .brand, header') , nav: [...document.querySelectorAll('header a')].slice(0, 5).map(a => a.textContent.trim()) }))));
await p2.screenshot({ path: '/downloads/root/site-enhance-1440.png' });
await b.close();

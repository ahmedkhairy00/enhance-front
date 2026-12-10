import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const out = [];
for (const [lang, w] of [['en', 1440], ['en', 390], ['ar', 1440], ['ar', 390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('https://enhance-front.vercel.app/', { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(2000);
  const info = await p.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent?.trim(),
    eyebrow: document.querySelector('.eyebrow')?.textContent?.trim(),
    dir: document.documentElement.dir,
    search: !!document.querySelector('nx-search-strip, input[type=search]'),
    scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    btns: [...document.querySelectorAll('.hero__actions a, .hero__actions button')].map(x => x.textContent.trim()),
  }));
  console.log(lang, w, JSON.stringify(info));
  await p.screenshot({ path: `/downloads/root/live--${lang}--${w}.png`, fullPage: w === 1440 });
  await c.close();
}
const c2 = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const p2 = await c2.newPage();
await p2.goto('https://enhance-front.vercel.app/s/enhance', { waitUntil: 'networkidle', timeout: 45000 });
await p2.waitForTimeout(2000);
console.log('live /s/enhance', JSON.stringify(await p2.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim().slice(0,40), trial: /trial/i.test(document.querySelector('header')?.textContent||'') }))));
await b.close();

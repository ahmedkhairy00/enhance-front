import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['ar', 1440], ['de', 1440], ['ar', 390], ['de', 390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1600);
  const info = await p.evaluate(() => ({
    dir: document.documentElement.dir || getComputedStyle(document.body).direction,
    h1: document.querySelector('h1')?.textContent?.trim(),
    eyebrow: document.querySelector('nx-eyebrow, .eyebrow')?.textContent?.trim(),
    card1: document.querySelector('.card__title')?.textContent?.trim(),
    day1: document.querySelector('.day__when')?.textContent?.trim(),
    gate1: document.querySelector('.gate__list li')?.textContent?.trim(),
    scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
  }));
  console.log(lang, w, JSON.stringify(info));
  await p.screenshot({ path: `/downloads/root/copy5-root--${lang}--${w}.png`, fullPage: true });
  await c.close();
}
// the workspace site at its own address: header must not offer a trial
const c2 = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US' });
const p2 = await c2.newPage();
await p2.goto('http://127.0.0.1:4200/s/enhance', { waitUntil: 'networkidle' });
await p2.waitForTimeout(1800);
console.log('site /s/enhance', JSON.stringify(await p2.evaluate(() => ({
  h1: document.querySelector('h1')?.textContent?.trim().slice(0, 70),
  nav: [...document.querySelectorAll('header a, header button')].map(a => a.textContent.trim()).filter(Boolean).slice(0, 8),
  trial: /trial|تجربة/i.test(document.querySelector('header')?.textContent || ''),
  scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
}))));
await p2.screenshot({ path: '/downloads/root/site-enhance-3.png' });
await b.close();

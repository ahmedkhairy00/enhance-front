import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['en', 1440], ['ar', 1440], ['en', 390], ['ar', 390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/s/enhance', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2000);
  console.log(lang, w, JSON.stringify(await p.evaluate(() => ({
    eyebrow: document.querySelector('.eyebrow')?.textContent?.trim(),
    h1: document.querySelector('h1')?.textContent?.trim().slice(0, 60),
    nav: [...document.querySelectorAll('header nav a')].map(a => a.textContent.trim()),
    counters: [...document.querySelectorAll('.counts-band__value, .stats__value')].map(x => x.textContent.trim()),
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  }))));
  if (w === 1440) await p.screenshot({ path: `/downloads/root/buyer-${lang}-1440.png`, fullPage: true });
  await c.close();
}
await b.close();

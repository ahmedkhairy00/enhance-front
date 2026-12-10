import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const rows = [];
for (const [lang, w] of [['en',1440],['ar',1440],['en',390],['ar',390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2200);
  const r = await p.evaluate(() => ({
    dir: document.documentElement.dir,
    h1: document.querySelector('h1')?.textContent?.trim().slice(0, 70),
    slides: document.querySelectorAll('[class*=slide]').length,
    active: document.querySelector('[class*=slide][class*=active], [class*=is-active]')?.className?.slice(0, 40),
    langPicker: document.querySelectorAll('select, [class*=lang]').length,
    priceText: (document.body.innerText.match(/[\d,\.]+\s*(EGP|ج\.م|جنيه)/) || [])[0] || null,
    priceBlock: (document.querySelector('[class*=price]')?.textContent || '').replace(/\s+/g,' ').slice(0, 120),
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  }));
  rows.push({ lang, w, ...r, ok: r.sw <= r.cw });
  if (w === 1440) await p.screenshot({ path: `/downloads/root/platform-home-${lang}-1440.png`, fullPage: true });
  if (w === 390) await p.screenshot({ path: `/downloads/root/platform-home-${lang}-390.png`, fullPage: true });
  await c.close();
}
for (const r of rows) console.log(JSON.stringify(r));
console.log('ALL OK', rows.every(r => r.ok));
await b.close();

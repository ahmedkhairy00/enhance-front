import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['en', 1440], ['ar', 390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 900 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  const calls = [];
  p.on('request', r => { const u = r.url(); if (u.includes('/api/properties?')) calls.push(u.split('/api/properties?')[1]); });
  await p.goto('https://enhance-front.vercel.app/s/enhance/properties?type=Villa&q=villa&price=10000000-', { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => ({
    url: location.pathname + location.search,
    type: document.querySelector('select[name=type]')?.value,
    price: document.querySelector('select[name=price]')?.value,
    q: document.querySelector('.filters input')?.value,
    found: (document.querySelector('.results')?.textContent || '').trim(),
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
    bundle: [...document.querySelectorAll('script[src]')].map(s => s.src.split('/').pop()).join(','),
  }));
  console.log(JSON.stringify({ lang, w, ...r, api: calls.slice(-1) }));
  await p.screenshot({ path: `/downloads/root/live-filter-${lang}-${w}.png`, fullPage: true });
  await c.close();
}
await b.close();

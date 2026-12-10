import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['ar', 390], ['en', 1440]]) {
  const c = await b.newContext({ viewport: { width: w, height: 900 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('https://enhance-front.vercel.app/s/enhance', { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => {
    const fl = [...document.querySelectorAll('footer nav a')].map(a => a.getAttribute('href'));
    return { h1: document.querySelector('h1')?.textContent?.trim(),
      footerOffering: fl.some(h => h && h.endsWith('/offering')),
      band: [...document.querySelectorAll('.counts-band__value, .stats__value')].map(x => x.textContent.trim()),
      sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
  });
  console.log(lang, w, JSON.stringify(r));
  await p.screenshot({ path: `/downloads/root/live-4b58076-${lang}-${w}.png`, fullPage: true });
  await c.close();
}
await b.close();

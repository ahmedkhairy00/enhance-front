import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['en',1440],['ar',1440],['en',390],['ar',390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 900 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  const height = await p.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 600) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(220); }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => {
    const hidden = [...document.querySelectorAll('[class*=reveal], [data-reveal]')].filter(e => {
      const s = getComputedStyle(e);
      return s.opacity === '0' || s.visibility === 'hidden';
    });
    return {
      revealNodes: document.querySelectorAll('[class*=reveal], [data-reveal]').length,
      stillHidden: hidden.length,
      textLen: document.body.innerText.length,
      hasPrice: /1,500|١٬٥٠٠|1.500/.test(document.body.innerText),
      sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
    };
  });
  console.log(JSON.stringify({ lang, w, ...r }));
  if (w === 1440) await p.screenshot({ path: `/downloads/root/platform-home-${lang}-1440-scrolled.png`, fullPage: true });
  await c.close();
}
await b.close();

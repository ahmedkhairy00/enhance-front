import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['en',1440],['ar',1440],['ar',390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 900 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('https://enhance-front.vercel.app/', { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(2200);
  const h = await p.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < h; y += 700) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(200); }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => ({
    bundle: [...document.querySelectorAll('script[src]')].map(s => s.src.split('/').pop()).pop(),
    dir: document.documentElement.dir,
    h1: document.querySelector('h1')?.textContent?.trim().slice(0, 60),
    imgs: [...document.querySelectorAll('.hero__img')].map(i => i.className.includes('is-active') ? 'active' : '-').join(''),
    counter: (document.querySelector('[class*=hero] [class*=count]')?.textContent || '').trim().slice(0, 12),
    price: (document.body.innerText.match(/[\d,\.]+\s*(EGP|جنيه)/) || [])[0] || null,
    hidden: [...document.querySelectorAll('[class*=reveal]')].filter(e => getComputedStyle(e).opacity === '0').length,
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  }));
  console.log(JSON.stringify({ lang, w, ...r }));
  if (w === 1440) await p.screenshot({ path: `/downloads/root/live-platform-${lang}-${w}.png`, fullPage: true });
  await c.close();
}
await b.close();

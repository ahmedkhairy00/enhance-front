import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const widths = [320,360,390,430,768,1024,1280,1440,1920];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const rows = [];
for (const lang of ['en','ar']) {
  for (const w of widths) {
    const c = await b.newContext({ viewport: { width: w, height: 900 }, locale: lang });
    const p = await c.newPage();
    await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
    await p.goto('http://127.0.0.1:4200/s/enhance', { waitUntil: 'networkidle' });
    await p.waitForTimeout(1000);
    const r = await p.evaluate(() => {
      const cols = [...document.querySelectorAll('footer nav')];
      const links = cols.flatMap(n => [...n.querySelectorAll('a')].map(a => a.getAttribute('href') + ' ' + a.textContent.trim()));
      return {
        sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
        footerLinks: links,
        offeringInFooter: links.some(l => l.startsWith('/offering')),
        band: [...document.querySelectorAll('.counts-band__value')].map(x => x.textContent.trim()),
      };
    });
    rows.push({ lang, w, ...r, ok: r.sw <= r.cw && !r.offeringInFooter });
    if (w === 1440 || w === 390) await p.screenshot({ path: `/downloads/root/footer-${lang}-${w}.png`, fullPage: true });
    await c.close();
  }
}
for (const r of rows) console.log(r.lang, r.w, 'sw/cw', r.sw + '/' + r.cw, 'offering', r.offeringInFooter, 'band', JSON.stringify(r.band), 'ok', r.ok);
console.log('ALL OK', rows.every(r => r.ok), 'links', JSON.stringify(rows[0].footerLinks));
await b.close();

import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['de', 'fr', 'es', 'ar']) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2200);
  await p.goto('http://127.0.0.1:4200/admin/contract-template', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1700);
  const hits = await p.evaluate(() => {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.textContent.trim();
      if (/[A-Za-z]/.test(t)) { const el = n.parentElement; out.push({ t: t.slice(0, 50), code: el?.tagName === 'CODE' || !!el?.closest('code'), em: el?.tagName === 'EM' }); }
    }
    return out;
  });
  const allowed = h => h.code || h.em || ['Ahmed Khairy', 'English', 'ENGLISH', 'PDF'].includes(h.t);
  const leaks = hits.filter(h => !allowed(h));
  console.log(lang, 'latin nodes', hits.length, '| leaks', leaks.length, JSON.stringify(leaks.slice(0, 5)));
  await p.screenshot({ path: `/downloads/contracts/template--${lang}--keys.png` });
  await p.goto('http://127.0.0.1:4200/admin/contracts', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  const clip = await p.evaluate(() => { const i = document.querySelector('input[type=search]'); if (!i) return null; const r = i.getBoundingClientRect(); return { w: Math.round(r.width), ph: i.placeholder, clipped: i.scrollWidth > i.clientWidth + 1 }; });
  console.log('  search field', JSON.stringify(clip));
  await p.screenshot({ path: `/downloads/contracts/list--${lang}--keys.png` });
  await c.close();
}
await b.close();

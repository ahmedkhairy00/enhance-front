import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ar-EG' });
const p = await c.newPage();
await p.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2200);
await p.goto('http://127.0.0.1:4200/admin/contract-template', { waitUntil: 'networkidle' });
await p.waitForTimeout(1800);
const hits = await p.evaluate(() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const t = n.textContent.trim();
    if (/[A-Za-z]/.test(t)) {
      const el = n.parentElement;
      out.push({ text: t.slice(0, 60), tag: el?.tagName, code: el?.tagName === 'CODE' || !!el?.closest('code'), em: el?.tagName === 'EM' });
    }
  }
  return out;
});
const allowed = h => h.code || h.em || h.text === 'Ahmed Khairy' || h.text === 'English' || h.text === 'ENGLISH' || h.text === 'PDF';
const leaks = hits.filter(h => !allowed(h));
console.log('latin nodes:', hits.length, '| leaks:', leaks.length);
console.log(JSON.stringify(leaks, null, 1));
await p.screenshot({ path: '/downloads/contracts/contract-template--ar--fixed.png' });
await b.close();

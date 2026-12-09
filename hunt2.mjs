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
await p.goto('http://127.0.0.1:4200/admin/backoffice', { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
const hits = await p.evaluate(() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const t = n.textContent.trim();
    if (/\b(PlatformOwner|SuperAdmin|Admin|Manager|Sales|Editor|Customer)\b/.test(t)) {
      const el = n.parentElement;
      out.push({ text: t.slice(0, 60), tag: el?.tagName, cls: (el?.className || '').toString().slice(0, 40), section: el?.closest('section')?.id || el?.closest('[id]')?.id || '' });
    }
  }
  return out.slice(0, 15);
});
console.log(JSON.stringify(hits, null, 1));
await b.close();

import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const BASE = 'http://127.0.0.1:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ar-EG' });
const page = await context.newPage();
await page.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
await page.goto(BASE + '/admin/login', { waitUntil: 'networkidle' });
await page.locator('input[type=email]').fill('admin@enhance.local');
await page.locator('input[type=password]').fill('TestHero2026!');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(2500);
for (const path of ['/admin/dashboard', '/admin/backoffice', '/admin/properties']) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const hits = await page.evaluate(() => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walk.nextNode())) {
      const text = n.textContent.trim();
      if (/\b(Admin|Manager|Sales|Editor|Customer|PlatformOwner)\b/.test(text) && text.length < 80) {
        const el = n.parentElement;
        out.push({ text, tag: el?.tagName, cls: el?.className?.toString().slice(0, 40) });
      }
    }
    return out.slice(0, 12);
  });
  console.log(path, JSON.stringify(hits, null, 0));
}
await browser.close();

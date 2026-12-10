import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const BASE = 'http://127.0.0.1:4200';
const screens = ['/admin/dashboard', '/admin/backoffice', '/admin/deleted', '/admin/properties', '/admin/properties/new',
  '/admin/hero', '/admin/settings', '/admin/menu', '/admin/strings', '/admin/companies', '/admin/platform', '/admin/account'];
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['en', 'ar']) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: lang === 'ar' ? 'ar-EG' : 'en-US' });
  const page = await context.newPage();
  await page.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + '/admin/login', { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill('admin@enhance.local');
  await page.locator('input[type=password]').fill('TestHero2026!');
  await page.locator('button[type=submit]').click();
  await page.waitForTimeout(2500);
  for (const path of screens) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1400);
    const rail = await page.locator('.rail__role').first().textContent().catch(() => null);
    const hits = await page.evaluate(() => {
      const out = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walk.nextNode())) {
        const text = n.textContent.trim();
        if (/\b(PlatformOwner|SuperAdmin|Admin|Manager|Sales|Editor|Customer)\b/.test(text) && text.length < 120) {
          out.push(text.slice(0, 70));
        }
      }
      return out.slice(0, 10);
    });
    console.log(`${lang} ${path} | rail=${JSON.stringify(rail)} | hits=${JSON.stringify(hits)}`);
    if (['/admin/dashboard', '/admin/platform', '/admin/backoffice', '/admin/properties'].includes(path)) {
      await page.screenshot({ path: `/downloads/role-shots/${path.split('/').pop()}--${lang}--1440.png` });
    }
  }
  console.log(`${lang} console errors: ${errors.length} ${JSON.stringify(errors.slice(0, 3))}`);
  await context.close();
}
await browser.close();

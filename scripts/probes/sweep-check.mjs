import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const BASE = 'http://127.0.0.1:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const screens = ['/admin/dashboard', '/admin/backoffice', '/admin/platform', '/admin/account', '/admin/properties', '/admin/companies'];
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
    await page.waitForTimeout(1200);
    const body = await page.locator('body').innerText();
    const rail = await page.locator('.rail__role').first().textContent().catch(() => null);
    const leaks = ['PlatformOwner', 'SuperAdmin', 'Admin', 'Manager'].filter(r => body.includes(r));
    console.log(`${lang} ${path} | rail=${JSON.stringify(rail)} | mentions=${JSON.stringify(leaks)} | errors=${errors.length}`);
    if (path === '/admin/platform' || path === '/admin/dashboard') {
      await page.screenshot({ path: `/downloads/role-shots/${path.split('/').pop()}--${lang}--1440.png` });
    }
  }
  await context.close();
}
await browser.close();

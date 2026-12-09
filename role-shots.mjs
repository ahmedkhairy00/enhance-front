import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const BASE = 'http://127.0.0.1:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['en', 'ar']) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: lang === 'ar' ? 'ar-EG' : 'en-US' });
  const page = await context.newPage();
  await page.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + '/admin/login', { waitUntil: 'networkidle' });
  await page.fill('#login-email-input', 'admin@enhance.local').catch(async () => {
    await page.locator('input[type=email]').fill('admin@enhance.local');
  });
  await page.locator('input[type=password]').fill('TestHero2026!');
  await page.locator('button[type=submit]').click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `/downloads/role-shots/backoffice--${lang}--1440.png` });
  const rail = await page.locator('.rail__role').first().textContent().catch(() => null);
  const table = await page.locator('table tbody tr').allTextContents().catch(() => []);
  const options = await page.locator('#privilegeRole option, #privilegeRoleFilter option').allTextContents().catch(() => []);
  console.log(lang, '| rail role:', JSON.stringify(rail), '| errors:', errors.length);
  console.log('  rows:', table.map(t => t.replace(/\s+/g, ' ').trim()).slice(0, 5));
  console.log('  role options:', options.slice(0, 8));
  await context.close();
}
await browser.close();

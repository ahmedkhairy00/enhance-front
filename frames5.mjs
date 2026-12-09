import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const BASE = 'http://127.0.0.1:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
import { mkdirSync } from 'node:fs';
mkdirSync('/downloads/copy5', { recursive: true });
for (const lang of ['en', 'ar', 'es', 'fr', 'de']) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: lang === 'ar' ? 'ar-EG' : lang });
  const page = await context.newPage();
  await page.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  for (const path of ['/', '/offering']) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    const name = path === '/' ? 'home' : 'offering';
    await page.screenshot({ path: `/downloads/copy5/${name}--${lang}.png`, fullPage: true });
    const title = await page.title();
    const h1 = await page.locator('h1').first().textContent().catch(() => '');
    console.log(lang, name, '| title:', title, '| h1:', (h1 || '').trim().slice(0, 60));
  }
  await context.close();
}
// Arabic back office: the sidebar tag
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ar-EG' });
const p = await ctx.newPage();
await p.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
await p.goto(BASE + '/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2500);
for (const path of ['/admin/backoffice', '/admin/dashboard']) {
  await p.goto(BASE + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  const rail = p.locator('.rail').first();
  await rail.screenshot({ path: `/downloads/role-shots/rail-ar--${path.split('/').pop()}.png` });
  await p.screenshot({ path: `/downloads/role-shots/ar--${path.split('/').pop()}--1440.png` });
  console.log('ar rail', path, '|', await p.locator('.rail__role').first().textContent());
}
await browser.close();

import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const BASE = 'http://127.0.0.1:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ar-EG' });
const p = await ctx.newPage();
await p.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
const errors = [];
p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
await p.goto(BASE + '/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2500);
for (const path of ['/admin/contracts', '/admin/contract-template', '/admin/backoffice']) {
  await p.goto(BASE + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  const rail = await p.locator('.rail__role').first().textContent().catch(() => null);
  const body = await p.locator('body').innerText();
  const leaks = ['PlatformOwner', 'SuperAdmin', 'Admin', 'Manager'].filter(r => new RegExp('\\b' + r + '\\b').test(body));
  const hasAside = await p.locator('aside').count();
  await p.screenshot({ path: `/downloads/contracts/${path.split('/').pop()}--ar--1440.png`, fullPage: false });
  if (await p.locator('aside').count()) await p.locator('aside').first().screenshot({ path: `/downloads/contracts/rail--${path.split('/').pop()}--ar.png` });
  console.log(path, '| rail:', JSON.stringify(rail), '| latin role words:', JSON.stringify(leaks), '| aside:', hasAside, '| body:', body.replace(/\s+/g, ' ').slice(0, 160));
}
// the print view: its own route, outside the back-office frame
await p.goto(BASE + '/admin/contracts/11111111-1111-1111-1111-111111111111/print', { waitUntil: 'networkidle' });
await p.waitForTimeout(1800);
const info = await p.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang, asides: document.querySelectorAll('aside').length, scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 200) }));
console.log('print route:', JSON.stringify(info));
await p.screenshot({ path: '/downloads/contracts/print--ar--1440.png', fullPage: true });
console.log('console errors:', errors.length, JSON.stringify(errors.slice(0, 4)));
await browser.close();

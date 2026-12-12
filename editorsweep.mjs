import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
const page = await ctx.newPage();
await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
await page.waitForSelector('#email-input');
await page.fill('#email-input', 'mona@enhance.local');
await page.fill('#password-input', 'Enhance2026!');
await page.click('button[type=submit]');
await page.waitForURL(u => !String(u).includes('/login'), { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(2500);
console.log('editor landed on', page.url());
const nav = await page.$$eval('#admin-nav a', as => as.map(a => a.textContent.trim()));
console.log('editor nav', JSON.stringify(nav));
const links = await page.$$eval('#admin-nav a[href]', as => [...new Set(as.map(a => new URL(a.href).pathname))].filter(p => p.startsWith('/admin')));
const fails = [];
for (const link of links) {
  await page.goto(base + link, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);
  const m = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth, tables: [...document.querySelectorAll('table')].map(t => t.scrollWidth - t.clientWidth).filter(d => d > 1).length }));
  if (m.over > 1 || m.tables) fails.push({ link, ...m });
}
console.log('editor failures at 390:', JSON.stringify(fails));
await browser.close();

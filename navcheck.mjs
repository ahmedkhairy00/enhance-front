import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, password, label] of [['sales.local@enhance.local','Local2026!x','sales'],['manager.local@enhance.local','Local2026!m','manager']]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.waitForSelector('#email-input');
  await page.fill('#email-input', email);
  await page.fill('#password-input', password);
  await page.click('button[type=submit]');
  await page.waitForURL(u => !String(u).includes('/login'));
  await page.waitForTimeout(1800);
  const nav = await page.$$eval('#admin-nav a', as => as.map(a => a.textContent.trim()));
  console.log(label, JSON.stringify(nav));
  await ctx.close();
}
await browser.close();

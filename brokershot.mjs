import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
async function signIn(email, password, width = 1440) {
  const ctx = await browser.newContext({ viewport: { width, height: 1100 } });
  const page = await ctx.newPage();
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.waitForSelector('#email-input');
  await page.fill('#email-input', email);
  await page.fill('#password-input', password);
  await page.click('button[type=submit]');
  await page.waitForURL(u => !String(u).includes('/login'));
  await page.waitForTimeout(1000);
  return { ctx, page };
}
const { ctx, page } = await signIn('sales.local@enhance.local', 'Local2026!x');
await page.goto(base + '/sales', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
const heads = await page.$$eval('h2', h => h.map(x => x.textContent.trim()));
console.log('sections', JSON.stringify(heads));
const enquiry = await page.evaluate(() => {
  const h = [...document.querySelectorAll('h2')].find(x => x.textContent.trim() === 'Enquiries');
  if (!h) return null;
  const rows = [...h.parentElement.querySelectorAll('li.row')].map(li => li.textContent.replace(/\s+/g, ' ').trim());
  return { rows, pickers: h.parentElement.querySelectorAll('select').length };
});
console.log('enquiries', JSON.stringify(enquiry));
console.log('page scrollWidth', await page.evaluate(() => document.documentElement.scrollWidth));
await page.screenshot({ path: '/downloads/broker-enquiries-1440.png', fullPage: true });
await ctx.close();

const p = await signIn('sales.local@enhance.local', 'Local2026!x', 390);
await p.page.goto(base + '/sales', { waitUntil: 'networkidle' });
await p.page.waitForTimeout(2500);
console.log('390 scrollWidth', await p.page.evaluate(() => document.documentElement.scrollWidth));
const box = await p.page.evaluate(() => { const h = [...document.querySelectorAll('h2')].find(x => x.textContent.trim() === 'Enquiries'); const r = h.parentElement.getBoundingClientRect(); return { y: r.y + window.scrollY, h: r.height }; });
await p.page.screenshot({ path: '/downloads/broker-enquiries-390.png', fullPage: true, clip: { x: 0, y: box.y, width: 390, height: box.h } });
await p.ctx.close();
await browser.close();

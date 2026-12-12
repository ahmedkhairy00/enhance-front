import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
async function signIn(email, password, width = 1440) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.waitForSelector('#email-input');
  await page.fill('#email-input', email);
  await page.fill('#password-input', password);
  await page.click('button[type=submit]');
  await page.waitForURL(u => !String(u).includes('/login'));
  await page.waitForTimeout(1200);
  return { ctx, page };
}
const { ctx, page } = await signIn('manager.local@enhance.local', 'Local2026!m');
await page.goto(base + '/admin/backoffice', { waitUntil: 'networkidle' });
await page.waitForSelector('#leads table select.assign');
// change one row so the frame shows a picker holding a person other than the seeded one
const tr = page.locator('#leads table tbody tr', { hasText: 'Hana Samir' }).first();
const opt = await page.evaluate(() => {
  const t = [...document.querySelectorAll('#leads table tbody tr')].find(x => x.textContent.includes('Hana Samir'));
  const sel = t.querySelector('select.assign');
  return [...sel.options].find(o => o.textContent.trim() === 'Omar Fahmy').value;
});
const [resp] = await Promise.all([page.waitForResponse(r => r.url().includes('/owner') && r.request().method() === 'PUT'), tr.locator('select.assign').selectOption(opt)]);
console.log('PUT', resp.status());
await page.waitForTimeout(500);
const styles = await page.evaluate(() => {
  const sel = document.querySelector('#leads table select.assign');
  const cs = getComputedStyle(sel);
  return { bg: cs.backgroundColor, color: cs.color, border: cs.borderTopColor, font: cs.fontSize, h: sel.getBoundingClientRect().height };
});
console.log('computed', JSON.stringify(styles));
await page.locator('#leads').screenshot({ path: '/downloads/assign-manager-styled-1440.png' });
console.log('1440 scrollWidth', await page.evaluate(() => document.documentElement.scrollWidth));
await ctx.close();

const p = await signIn('manager.local@enhance.local', 'Local2026!m', 390);
await p.page.goto(base + '/admin/backoffice', { waitUntil: 'networkidle' });
await p.page.waitForSelector('#leads table select.assign');
console.log('390 scrollWidth', await p.page.evaluate(() => document.documentElement.scrollWidth));
await p.page.locator('#leads').screenshot({ path: '/downloads/assign-manager-styled-390.png' });
await p.ctx.close();
await browser.close();

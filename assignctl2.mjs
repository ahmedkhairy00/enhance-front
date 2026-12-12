import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
async function signIn(email, password) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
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
const rows = p => p.$$eval('#leads table tbody tr', trs => trs.map(tr => {
  const name = tr.querySelector('td:nth-child(1)')?.textContent.trim().split('\n')[0];
  const sel = tr.querySelector('select.assign');
  return { name, owner: sel ? sel.selectedOptions[0]?.textContent.trim() : tr.querySelector('td:nth-child(2)')?.textContent.trim() };
}));

const { ctx, page } = await signIn('manager.local@enhance.local', 'Local2026!m');
await page.goto(base + '/admin/backoffice', { waitUntil: 'networkidle' });
await page.waitForSelector('#leads table select.assign');
console.log('before', JSON.stringify(await rows(page)));
// assign Tarek Nabil to Sales Local
const target = await page.evaluate(() => {
  const tr = [...document.querySelectorAll('#leads table tbody tr')].find(t => t.textContent.includes('Tarek Nabil'));
  const sel = tr.querySelector('select.assign');
  const opt = [...sel.options].find(o => o.textContent.trim() === 'Sales Local');
  return { leadName: 'Tarek Nabil', option: opt.value };
});
const tr = page.locator('#leads table tbody tr', { hasText: 'Tarek Nabil' }).first();
const [resp] = await Promise.all([
  page.waitForResponse(r => r.url().includes('/owner') && r.request().method() === 'PUT'),
  tr.locator('select.assign').selectOption(target.option),
]);
console.log('PUT', resp.status(), 'row now', JSON.stringify(await tr.locator('select.assign').inputValue()));
await page.waitForTimeout(600);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('#leads table select.assign');
console.log('after reload', JSON.stringify(await rows(page)));
await page.locator('#leads').screenshot({ path: '/downloads/assign-manager-1440.png' });
await ctx.close();

const s = await signIn('sales.local@enhance.local', 'Local2026!x');
await s.page.goto(base + '/sales', { waitUntil: 'networkidle' });
await s.page.waitForTimeout(2500);
console.log('sales desk url', s.page.url(), 'pickers', (await s.page.$$('select.assign')).length, 'selects', (await s.page.$$('select')).length);
await s.page.screenshot({ path: '/downloads/assign-sales-1440.png', fullPage: false });
await s.ctx.close();
await browser.close();

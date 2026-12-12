import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });

async function signIn(email, password) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.waitForSelector('#email-input', { timeout: 15000 });
  await page.fill('#email-input', email);
  await page.fill('#password-input', password);
  await page.click('button[type=submit]');
  await page.waitForURL(u => !String(u).includes('/login'), { timeout: 20000 });
  await page.waitForTimeout(1500);
  return { ctx, page };
}

const { ctx, page } = await signIn('manager.local@enhance.local', 'Local2026!m');
await page.goto(base + '/admin/backoffice', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
console.log('url', page.url(), 'h2s', JSON.stringify(await page.$$eval('h2', h => h.map(x => x.textContent.trim()).slice(0, 12))));
await page.waitForSelector('#leads table tbody tr', { timeout: 20000 });
const selects = await page.$$('#leads table select.assign');
console.log('manager pickers:', selects.length);
const first = selects[0];
const options = await first.$$eval('option', os => os.map(o => ({ v: o.value, t: o.textContent.trim() })));
const before = await first.inputValue();
console.log('before', JSON.stringify(before), 'options', JSON.stringify(options));
const target = options.find(o => o.v && o.v !== before);
const [resp] = await Promise.all([
  page.waitForResponse(r => r.url().includes('/owner') && r.request().method() === 'PUT', { timeout: 20000 }),
  first.selectOption(target.v),
]);
console.log('PUT', resp.status(), 'to', target.t);
await page.waitForTimeout(1000);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('#leads table select.assign', { timeout: 20000 });
const after = await page.$eval('#leads table select.assign', el => el.value);
console.log('after reload', after, after === target.v ? 'PERSISTED' : 'NOT PERSISTED');
const box = await page.$eval('#leads', el => { const r = el.getBoundingClientRect(); return { x: 0, y: Math.max(0, r.y + window.scrollY), width: 1440, height: Math.min(760, r.height) }; });
await page.screenshot({ path: '/downloads/assign-manager-1440.png', clip: box, fullPage: true });
await ctx.close();

const s = await signIn('sales.local@enhance.local', 'Local2026!x');
await s.page.goto(base + '/admin/backoffice', { waitUntil: 'networkidle' });
await s.page.waitForTimeout(3500);
console.log('sales url', s.page.url(), 'pickers', (await s.page.$$('select.assign')).length);
console.log('sales owner cells', JSON.stringify(await s.page.$$eval('#leads table tbody tr td:nth-child(2)', t => t.slice(0, 3).map(x => x.textContent.trim()))));
await s.ctx.close();
await browser.close();

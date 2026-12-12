import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const stamp = Date.now().toString().slice(-6);
const visitor = { name: `E2E Visitor ${stamp}`, email: `e2e.${stamp}@example.com`, phone: '+201124861015', message: 'Interested in a villa, please call after six.' };

// 1. the public enquiry, exactly as the website sends it
const submitted = await fetch('http://localhost:5080/api/leads', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tenant': 'enhance' }, body: JSON.stringify(visitor),
});
console.log('public enquiry', submitted.status, (await submitted.text()).slice(0, 120));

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
  await page.waitForTimeout(1000);
  return { ctx, page };
}

// 2. the manager sees it and hands it over from the row
const m = await signIn('manager.local@enhance.local', 'Local2026!m');
await m.page.goto(base + '/admin/backoffice', { waitUntil: 'networkidle' });
await m.page.waitForSelector('#leads table select.assign');
const row = m.page.locator('#leads table tbody tr', { hasText: visitor.name }).first();
console.log('manager sees the enquiry:', await row.count() > 0);
const salesId = await m.page.evaluate(() => {
  const sel = document.querySelector('#leads table select.assign');
  return [...sel.options].find(o => o.textContent.trim() === 'Sales Local').value;
});
const [resp] = await Promise.all([
  m.page.waitForResponse(r => r.url().includes('/owner') && r.request().method() === 'PUT'),
  row.locator('select.assign').selectOption(salesId),
]);
console.log('assign', resp.status());
await m.ctx.close();

// 3. the broker's desk shows it, with the next step and no picker
const s = await signIn('sales.local@enhance.local', 'Local2026!x', 390);
await s.page.goto(base + '/sales', { waitUntil: 'networkidle' });
await s.page.waitForTimeout(2500);
const desk = await s.page.evaluate(name => {
  const hit = [...document.querySelectorAll('li.row')].map(li => li.textContent.replace(/\s+/g, ' ').trim()).filter(t => t.includes(name));
  return { rows: hit, pickers: document.querySelectorAll('select.assign').length, scrollWidth: document.documentElement.scrollWidth };
}, visitor.name);
console.log('broker desk', JSON.stringify(desk));
const block = await s.page.evaluate(() => { const h = [...document.querySelectorAll('h2')].find(x => x.textContent.trim() === 'Enquiries'); const r = h.parentElement.getBoundingClientRect(); return { y: r.y + window.scrollY, h: Math.min(600, r.height) }; });
await s.page.screenshot({ path: '/downloads/e2e-broker-enquiry-390.png', fullPage: true, clip: { x: 0, y: block.y, width: 390, height: Math.max(260, block.h) } });
await s.ctx.close();
await browser.close();

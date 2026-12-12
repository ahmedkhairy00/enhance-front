import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';

const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });

async function login(email, password) {
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', password);
  await page.click('button[type=submit]');
  await page.waitForURL('**/admin/dashboard', { timeout: 20000 });
  await page.waitForTimeout(2500);
}

await login('admin@enhance.local', 'Enhance2026!');
await page.goto(base + '/admin/backoffice#leads', { waitUntil: 'networkidle' });
await page.waitForTimeout(4000);
const selects = page.locator('#leads select');
console.log('picker count:', await selects.count());
// the row for Tarek Nabil
const row = page.locator('#leads tbody tr', { hasText: 'Tarek Nabil' }).first();
const sel = row.locator('select');
console.log('row has select:', await sel.count());
await sel.selectOption({ label: 'Sara Mansour' });
await page.waitForTimeout(3000);
const notice = await page.locator('#leads [role=status], #leads [role=alert]').allInnerTexts();
console.log('notice:', JSON.stringify(notice));
const ownerCell = await row.locator('td').nth(1).innerText();
console.log('owner cell now:', ownerCell);
const values = await page.locator('#leads tbody tr').evaluateAll(rows => rows.map(r => {
  const s = r.querySelector('select');
  return (r.querySelector('td')?.innerText || '').split('\n')[0] + ' -> ' + (s ? s.options[s.selectedIndex]?.text : 'no picker');
}));
console.log('pickers:', JSON.stringify(values));
await page.locator('#leads').screenshot({ path: '/tmp/ef/assign-admin.png' });
console.log('shot1 ok');

// the broker's side
await page.evaluate(() => { const b=[...document.querySelectorAll('button')].find(x=>/sign out/i.test(x.textContent)); if(b) b.click(); });
await page.waitForTimeout(2500);
await login('sara@enhance.local', 'Enhance2026!');
const kpi = await page.locator('body').innerText();
const m = kpi.replace(/\s+/g, ' ').match(/Today at a glance.{0,200}/);
console.log('broker dash:', m ? m[0] : 'none');
await page.screenshot({ path: '/tmp/ef/assign-broker.png' });
console.log('shot2 ok');
await browser.close();

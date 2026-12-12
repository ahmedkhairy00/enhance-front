import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
await page.waitForSelector('#email-input');
await page.fill('#email-input', 'manager.local@enhance.local');
await page.fill('#password-input', 'Local2026!m');
await page.click('button[type=submit]');
await page.waitForURL(u => !String(u).includes('/login'));
await page.goto(base + '/admin/backoffice', { waitUntil: 'networkidle' });
await page.waitForSelector('#leads table select.assign');
const info = await page.evaluate(() => {
  const sels = [...document.querySelectorAll('#leads table select.assign')];
  const shape = sels.map(s => ({
    selected: s.selectedOptions[0]?.textContent.trim(),
    selectedDisabled: s.selectedOptions[0]?.disabled,
    options: [...s.options].map(o => `${o.textContent.trim()}${o.disabled ? '(disabled)' : ''}`),
  }));
  const cs = getComputedStyle(sels[0]);
  return { count: sels.length, first: shape[0], second: shape[1], bg: cs.backgroundColor, color: cs.color, h: sels[0].getBoundingClientRect().height };
});
console.log(JSON.stringify(info, null, 1));
// assign the unassigned one to a team member
const firstSel = page.locator('#leads table select.assign').first();
const target = await page.evaluate(() => {
  const s = document.querySelector('#leads table select.assign');
  return [...s.options].find(o => !o.disabled && o.value)?.value;
});
const [resp] = await Promise.all([page.waitForResponse(r => r.url().includes('/owner') && r.request().method() === 'PUT'), firstSel.selectOption(target)]);
console.log('assign', resp.status());
await page.waitForTimeout(1200);
console.log('notice', JSON.stringify(await page.$$eval('.muted-on-dark[role=status]', els => els.map(e => e.textContent.trim()).slice(0, 2))));
await page.locator('#leads').screenshot({ path: '/downloads/picker-final-1440.png' });
await browser.close();

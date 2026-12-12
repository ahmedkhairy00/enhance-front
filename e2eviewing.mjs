import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const api = 'http://localhost:5080';
const H = { 'Content-Type': 'application/json', 'X-Tenant': 'enhance' };
const props = await (await fetch(`${api}/api/properties?pageSize=5`, { headers: { 'X-Tenant': 'enhance' } })).json();
const property = props.items.find(p => p.slug === 'marigold-walk-apartment') ?? props.items[0];
const avail = await (await fetch(`${api}/api/viewings/availability?propertyId=${property.id}&days=14`, { headers: { 'X-Tenant': 'enhance' } })).json();
const stamp = Date.now().toString().slice(-5);
const name = `E2E Viewer ${stamp}`;
let booking = null;
for (const slot of avail.slots.slice(0, 25)) {
  const res = await fetch(`${api}/api/viewings`, { method: 'POST', headers: H, body: JSON.stringify({
    propertyId: property.id, startsAt: slot.startsAt, name, email: `viewer.${stamp}@example.com`, phone: '+201124861015' }) });
  if (res.status === 409) continue;
  booking = await res.json();
  console.log('booked', res.status, booking.id, 'status', booking.status, 'at', slot.startsAt);
  break;
}
if (!booking) { console.log('no slot accepted'); process.exit(1); }

const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
await page.waitForSelector('#email-input');
await page.fill('#email-input', 'sara@enhance.local');
await page.fill('#password-input', 'Enhance2026!');
await page.click('button[type=submit]');
await page.waitForURL(u => !String(u).includes('/login'));
await page.goto(base + '/sales', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
const rowText = await page.$$eval('li.row', (ls, n) => ls.map(l => l.textContent.replace(/\s+/g, ' ').trim()).filter(t => t.includes(n)), name);
console.log('desk shows the booking:', JSON.stringify(rowText));
const row = page.locator('li.row', { hasText: name }).first();
const confirm = row.getByRole('button', { name: /confirm/i });
if (await confirm.count()) {
  const [resp] = await Promise.all([page.waitForResponse(r => r.url().includes('/status') && r.request().method() === 'PATCH'), confirm.first().click()]);
  console.log('confirm answered', resp.status());
  await page.waitForTimeout(1800);
  const after = await page.$$eval('li.row', (ls, n) => ls.map(l => l.textContent.replace(/\s+/g, ' ').trim()).filter(t => t.includes(n)), name);
  console.log('after confirm:', JSON.stringify(after));
} else {
  console.log('no confirm button; the booking reads', JSON.stringify(rowText));
}
const block = await page.evaluate(() => { const h = [...document.querySelectorAll('h2')].find(x => x.textContent.trim().startsWith('Today')); const r = h.parentElement.getBoundingClientRect(); return { y: Math.max(0, r.y + window.scrollY), h: Math.min(700, r.height) }; });
await page.screenshot({ path: '/downloads/e2e-viewing-390.png', fullPage: true, clip: { x: 0, y: block.y, width: 390, height: Math.max(300, block.h) } });
await browser.close();

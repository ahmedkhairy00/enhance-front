import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const width of [390, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.waitForSelector('#email-input');
  await page.fill('#email-input', 'manager.local@enhance.local');
  await page.fill('#password-input', 'Local2026!m');
  await page.click('button[type=submit]');
  await page.waitForURL(u => !String(u).includes('/login'));
  await page.goto(base + '/admin/backoffice', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2600);
  const m = await page.evaluate(() => {
    const vw = window.innerWidth;
    const wraps = [...document.querySelectorAll('.table-wrap')].map(w => w.scrollWidth - w.clientWidth);
    const cards = [...document.querySelectorAll('table.table--cards tbody tr')];
    const first = cards[0];
    const labels = first ? [...first.querySelectorAll('.table__cell-label')].map(s => s.textContent) : [];
    const heads = [...document.querySelectorAll('table.table--cards thead')].map(h => getComputedStyle(h).position);
    return { page: document.documentElement.scrollWidth - vw, wraps, cards: cards.length, labels: labels.slice(0, 6), heads };
  });
  console.log(width, JSON.stringify(m));
  const target = await page.evaluate(() => {
    const h = [...document.querySelectorAll('h2')].find(x => x.textContent.trim() === 'Enquiries');
    return h ? { y: h.getBoundingClientRect().y + window.scrollY, h: Math.min(900, h.parentElement.getBoundingClientRect().height) } : null;
  });
  if (target) await page.screenshot({ path: `/downloads/table-cards-${width}.png`, fullPage: true, clip: { x: 0, y: target.y, width, height: Math.max(300, target.h) } });
  await ctx.close();
}
await browser.close();

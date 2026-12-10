import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [w, name] of [[1440, '1440'], [390, '390']]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: 'en-US' });
  const p = await c.newPage();
  const errors = [];
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 100)); });
  await p.goto('http://127.0.0.1:4200/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  const info = await p.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim(), scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, height: document.documentElement.scrollHeight }));
  console.log(name, JSON.stringify(info), 'errors', errors.length);
  await p.screenshot({ path: `/downloads/root/root-en-${name}.png`, fullPage: true });
  await c.close();
}
await b.close();

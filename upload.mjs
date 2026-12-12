import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';

const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const log = [];
page.on('console', m => { if (m.type() === 'error') log.push('console: ' + m.text()); });
page.on('pageerror', e => log.push('pageerror: ' + e.message));

await page.goto('http://localhost:4200/admin/login', { waitUntil: 'networkidle' });
await page.fill('input[type=email], input[name=email]', 'admin@enhance.local');
await page.fill('input[type=password]', 'Enhance2026!');
await page.click('button[type=submit]');
await page.waitForTimeout(2500);
await page.goto('http://localhost:4200/admin/campaigns', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
console.log('url', page.url());

let inputs = await page.locator('nx-media-upload input[type=file]').count();
console.log('uploaders on page', inputs);
if (inputs === 0) {
  const add = page.getByRole('button', { name: /image|صورة/i }).first();
  await add.click();
  await page.waitForTimeout(1200);
  inputs = await page.locator('nx-media-upload input[type=file]').count();
  console.log('after add, uploaders', inputs);
}

const first = page.locator('nx-media-upload input[type=file]').first();
await first.setInputFiles('/tmp/ef/testpic.png');
await page.waitForSelector('[role=dialog]', { timeout: 8000 });
await page.waitForTimeout(800);
await page.screenshot({ path: '/tmp/ef/up-editor.png' });

await page.getByRole('button', { name: /Turn right|تدوير/i }).first().click();
await page.waitForTimeout(400);
await page.locator('.editor__size select').selectOption('1200');
await page.waitForTimeout(600);
await page.screenshot({ path: '/tmp/ef/up-editor-rotated.png' });

await page.getByRole('button', { name: /Upload this|ارفع/i }).first().click();
await page.waitForTimeout(6000);
await page.screenshot({ path: '/tmp/ef/up-after.png' });

const all = await page.locator('input[placeholder="https://"]').evaluateAll(els => els.map(e => e.value).filter(Boolean));
console.log('filled addresses', JSON.stringify(all));
const errs = await page.locator('[role=alert]').allTextContents();
console.log('alerts', JSON.stringify(errs));
console.log('log', JSON.stringify(log.slice(0, 6)));
await browser.close();

import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
await page.goto('http://localhost:4200/admin/login', { waitUntil: 'networkidle' });
await page.fill('input[type=email], input[name=email]', 'admin@enhance.local');
await page.fill('input[type=password]', 'Enhance2026!');
await page.click('button[type=submit]');
await page.waitForTimeout(2500);
await page.goto('http://localhost:4200/sales', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
console.log('url', page.url());
const up = page.locator('nx-media-upload input[type=file]');
console.log('uploaders', await up.count());
if (await up.count()) {
  await up.first().setInputFiles('/downloads/marina1.webp');
  await page.waitForSelector('[role=dialog]', { timeout: 8000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/ef/avatar-editor.png' });
  await page.getByRole('button', { name: /Upload this/i }).first().click();
  await page.waitForTimeout(5000);
  const err = await page.locator('[role=alert]').allTextContents();
  console.log('alerts', JSON.stringify(err));
  const avatarSrc = await page.locator('nx-avatar img, .desk__photo img').first().getAttribute('src').catch(() => null);
  console.log('avatar src', avatarSrc);
  await page.screenshot({ path: '/tmp/ef/avatar-after.png' });
}
await browser.close();

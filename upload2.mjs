import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';

const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://localhost:4200/admin/login', { waitUntil: 'networkidle' });
await page.fill('input[type=email], input[name=email]', 'admin@enhance.local');
await page.fill('input[type=password]', 'Enhance2026!');
await page.click('button[type=submit]');
await page.waitForTimeout(2500);
await page.goto('http://localhost:4200/admin/campaigns', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

const first = page.locator('nx-media-upload input[type=file]').first();
await first.setInputFiles('/tmp/ef/testpic.png');
await page.waitForSelector('[role=dialog]');
await page.waitForTimeout(700);
await page.getByRole('button', { name: /Turn right/i }).first().click();
await page.waitForTimeout(500);
await page.locator('.editor__size select').selectOption('1200');
await page.waitForTimeout(700);
const dlg = page.locator('[role=dialog]');
await dlg.screenshot({ path: '/tmp/ef/up2-editor-rotated.png' });
console.log('buttons visible', await page.getByRole('button', { name: /Upload this/i }).first().isVisible());
const box = await page.getByRole('button', { name: /Upload this/i }).first().boundingBox();
console.log('upload button box', JSON.stringify(box));
await page.getByRole('button', { name: /Upload this/i }).first().click();
await page.waitForTimeout(6000);
// scroll the block's picture address into view
const addrField = page.locator('.field input[placeholder="https://"]').first();
await addrField.scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
console.log('address', await addrField.inputValue());
const section = page.locator('nx-media-upload').first();
await section.scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
const holder = page.locator('.block').first();
await holder.screenshot({ path: '/tmp/ef/up2-block.png' }).catch(async () => { await page.screenshot({ path: '/tmp/ef/up2-block.png' }); });
await browser.close();

import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { chromeBinary } from './scripts/lib/chrome.mjs';

const BASE = 'http://127.0.0.1:4200';
const OUT = '/downloads/copy-shots';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const results = [];

async function open(lang, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, locale: lang === 'ar' ? 'ar-EG' : 'en-US' });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  return { context, page, errors };
}

const shots = [
  { path: '/', name: 'landing', widths: [1440, 390] },
  { path: '/offering', name: 'offering', widths: [1440, 390] }
];

for (const shot of shots) {
  for (const lang of ['en', 'ar']) {
    for (const width of shot.widths) {
      const { context, page, errors } = await open(lang, width, 900);
      await page.goto(BASE + shot.path, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      const file = `${OUT}/${shot.name}--${lang}--${width}.png`;
      await page.screenshot({ path: file, fullPage: width === 1440 });
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        dir: document.documentElement.dir,
        lang: document.documentElement.lang
      }));
      results.push({ shot: shot.name, lang, width, file, overflow, errors: errors.slice(0, 3) });
      await context.close();
    }
  }
}

// The overflow gate: nine widths, both languages, both pages, measured in the live DOM.
const gate = [];
for (const lang of ['en', 'ar']) {
  const { context, page } = await open(lang, 1440, 900);
  for (const path of ['/', '/offering']) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(250);
      const m = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth
      }));
      gate.push({ lang, path, width, ...m, ok: m.scrollWidth <= m.clientWidth });
    }
  }
  await context.close();
}

await browser.close();

for (const r of results) {
  const hash = createHash('sha256').update(readFileSync(r.file)).digest('hex').slice(0, 16);
  console.log(`${r.shot} ${r.lang} ${r.width}: dir=${r.overflow.dir} lang=${r.overflow.lang} sw=${r.overflow.scrollWidth} cw=${r.overflow.clientWidth} hash=${hash} errors=${r.errors.length} ${r.errors[0] ?? ''}`);
}
const bad = gate.filter(g => !g.ok);
console.log(`gate: ${gate.length} measurements, ${bad.length} with horizontal scroll`);
for (const b of bad) console.log('  OVERFLOW', b.lang, b.path, b.width, b.scrollWidth, b.clientWidth);

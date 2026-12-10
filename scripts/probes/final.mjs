import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const root = '/tmp/ef/dist/web/browser';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const file = join(root, path);
  try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }); res.end(body); }
  catch { try { const body = await readFile(join(root, 'index.html')); res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(body); } catch { res.writeHead(404); res.end('no'); } }
}).listen(4325);

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });

// 1. the picker reads the page's own language, and switching it works both ways
for (const start of ['ar', 'en']) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), start);
  await p.goto('http://127.0.0.1:4325/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  const before = await p.evaluate(() => ({ sel: document.querySelector('.lang').value, shown: document.querySelector('.lang').selectedOptions[0]?.textContent, dir: document.documentElement.dir }));
  await p.selectOption('.lang', start === 'ar' ? 'en' : 'ar');
  await p.waitForTimeout(900);
  const after = await p.evaluate(() => ({ sel: document.querySelector('.lang').value, dir: document.documentElement.dir, h1: document.querySelector('h1')?.textContent?.trim().slice(0, 40) }));
  console.log('lang start', start, JSON.stringify(before), '->', JSON.stringify(after));
  await c.close();
}

// 2. the phone chip and the whole page, both languages
for (const lang of ['en', 'ar']) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: lang === 'ar' ? 'ar-EG' : 'en-US' });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4325/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 400) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(70); }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(600);
  console.log('phone', lang, JSON.stringify(await p.evaluate(() => {
    const chip = document.querySelector('.chip')?.getBoundingClientRect();
    const cell = document.querySelector('.chip')?.parentElement?.getBoundingClientRect();
    return { chipW: Math.round(chip?.width ?? 0), cellW: Math.round(cell?.width ?? 0), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
  })));
  await p.screenshot({ path: `/downloads/landing/final-390-${lang}.png`, fullPage: true });
  await c.close();
}

// 3. 1024 and 1440, full page, for the record
for (const [w, h, name] of [[1440, 900, '1440'], [1024, 800, '1024']]) {
  const c = await b.newContext({ viewport: { width: w, height: h } });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:4325/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 400) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(70); }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(600);
  await p.screenshot({ path: `/downloads/landing/final-${name}-en.png`, fullPage: true });
  await c.close();
}

await b.close();
server.close();

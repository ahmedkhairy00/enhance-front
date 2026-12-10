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
}).listen(4324);

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });
const tag = process.argv[2] ?? 'v2';

for (const [w, h, name] of [[1440, 900, '1440'], [1024, 800, '1024'], [390, 844, '390']]) {
  for (const lang of ['en', 'ar']) {
    const c = await b.newContext({ viewport: { width: w, height: h }, locale: lang === 'ar' ? 'ar-EG' : 'en-US' });
    const p = await c.newPage();
    await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
    const errors = [];
    p.on('pageerror', e => errors.push(String(e).slice(0, 150)));
    await p.goto('http://127.0.0.1:4324/', { waitUntil: 'networkidle', timeout: 30000 }).catch(e => errors.push('nav ' + e.message));
    await p.waitForTimeout(1100);
    const H = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H; y += 400) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(80); }
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForTimeout(700);
    const info = await p.evaluate(() => {
      const rows = [...document.querySelectorAll('.desk__table tbody tr')].map(r => Math.round(r.getBoundingClientRect().height));
      const hero = document.querySelector('.hero')?.getBoundingClientRect().height;
      const head = document.querySelector('.top')?.getBoundingClientRect().height;
      return {
        heroH: Math.round(hero ?? 0), headH: Math.round(head ?? 0), viewH: window.innerHeight,
        rows, rowSpread: rows.length ? Math.max(...rows) - Math.min(...rows) : -1,
        sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
        benefits: document.querySelectorAll('.benefit').length,
        cols: getComputedStyle(document.querySelector('.benefits')).gridTemplateColumns.split(' ').length
      };
    });
    console.log(name, lang, JSON.stringify(info), errors.length ? 'ERR ' + JSON.stringify(errors.slice(0, 2)) : '');
    await p.screenshot({ path: `/downloads/landing/${tag}-${name}-${lang}.png`, fullPage: true });
    await c.close();
  }
}
await b.close();
server.close();

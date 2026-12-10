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
}).listen(4326);

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });


const p = await b.newPage({ viewport:{width:1024,height:800} });
await p.goto('http://localhost:4326/', {waitUntil:'networkidle'});
await p.waitForTimeout(600);
const r = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('.benefit')];
  return cards.map(c => {
    const t = c.querySelector('.benefit__title'), bd = c.querySelector('.benefit__body');
    return { title: (t?.textContent||'').trim().slice(0,26), titleH: Math.round(t.getBoundingClientRect().height), bodyTop: Math.round(bd.getBoundingClientRect().top), cardTop: Math.round(c.getBoundingClientRect().top) };
  });
});
console.log(JSON.stringify(r,null,0));
await p.evaluate(()=>{const h=[...document.querySelectorAll('h2')].find(x=>/What a brokerage/i.test(x.textContent)); h.scrollIntoView({block:'start'});});
await p.waitForTimeout(400);
await p.screenshot({path:'/downloads/landing/v5-1024-benefits.png'});
const q = await b.newPage({ viewport:{width:1440,height:900} });
await q.goto('http://localhost:4326/', {waitUntil:'networkidle'});
await q.waitForTimeout(600);
const r2 = await q.evaluate(() => [...document.querySelectorAll('.benefit')].map(c=>{const t=c.querySelector('.benefit__title'),bd=c.querySelector('.benefit__body');return {t:(t?.textContent||'').trim().slice(0,20),th:Math.round(t.getBoundingClientRect().height),bt:Math.round(bd.getBoundingClientRect().top)};}));
console.log('1440', JSON.stringify(r2));
await b.close();
server.close();

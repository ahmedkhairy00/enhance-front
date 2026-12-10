import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const ROOT = '/tmp/ef/dist/web/browser';
const UP = 'https://enahnce.runasp.net';
const PORT = Number(process.env.PORT || 4331);
const prefix = process.argv[2] || 'after';

const TEAM = [
  { id: 't1', fullName: 'Sara Mansour', jobTitle: 'Senior advisor, West Cairo', avatarUrl: null },
  { id: 't2', fullName: 'Hana Samir', jobTitle: 'Advisor, New Cairo', avatarUrl: null },
  { id: 't3', fullName: 'Youssef Ibrahim', jobTitle: 'Advisor, North Coast', avatarUrl: null },
  { id: 't4', fullName: 'Dina Mostafa', jobTitle: 'Head of viewings', avatarUrl: null },
  { id: 't5', fullName: 'Tarek Nabil', jobTitle: 'Commercial and offices', avatarUrl: null },
  { id: 't6', fullName: 'Mariam Adel', jobTitle: 'Advisor, Sheikh Zayed', avatarUrl: null },
  { id: 't7', fullName: 'Omar Fathy', jobTitle: 'Advisor, Maadi', avatarUrl: null },
  { id: 't8', fullName: 'Nour Hassan', jobTitle: 'Client care', avatarUrl: null }
];


const PHOTO = ['/assets/images/photos/hero-1.jpg','/assets/images/photos/hero-2.jpg','/assets/images/photos/hero-3.jpg'];
const PROP = [
  ['cedar-line-townhouse','Cedar Line Townhouse','Townhouse','New Cairo','Fifth Settlement',24500000,4,3,320],
  ['saltwind-bay-chalet','Saltwind Bay Chalet','Chalet','North Coast','Sidi Heneish',12800000,3,2,180],
  ['north-fern-duplex','North Fern Duplex','Duplex','Sheikh Zayed','Beverly Hills',18900000,4,4,280],
  ['marigold-walk-apartment','Marigold Walk Apartment','Apartment','Maadi','Degla',7400000,2,2,120],
  ['amber-grove-villa','Amber Grove Villa','Villa','6th of October','Dream Land',42000000,5,5,520],
  ['nile-view-penthouse','Nile View Penthouse','Penthouse','Zamalek','Nile Corniche',61000000,4,4,410]
].map((p,i)=>({id:'p'+i,slug:p[0],title:p[1],excerpt:'A ' + p[2].toLowerCase() + ' in ' + p[4] + ', ' + p[3] + '.',type:p[2],status:'Available',price:p[5],currency:'EGP',bedrooms:p[6],bathrooms:p[7],areaSqm:p[8],city:p[3],district:p[4],isFeatured:true,coverUrl:PHOTO[i%3],coverLqip:null,projectName:null,mediaCount:12}));
const PROJECTS = [
  ['cedar-line','Cedar Line','New Cairo','Fifth Settlement'],
  ['saltwind-bay','Saltwind Bay','North Coast','Sidi Heneish'],
  ['north-fern','North Fern','Sheikh Zayed','Beverly Hills']
].map((p,i)=>({id:'j'+i,slug:p[0],name:p[1],description:'A development in ' + p[3] + '.',city:p[2],district:p[3],status:'Selling',completionDate:'2027-06-01',isFeatured:true,coverUrl:'/assets/images/project-'+(i+1)+'.jpg',coverLqip:null,propertyCount:24}));

const types = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon','.txt':'text/plain','.woff':'font/woff' };

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'X-Tenant,Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS'
};

const api = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  const url = new URL(req.url, 'http://x');
  const path = decodeURIComponent(url.pathname);

  if (path.startsWith('/api/')) {
    if (path === '/api/properties' && process.env.REAL !== '1') {
      res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ items: PROP, page: 1, pageSize: PROP.length, total: PROP.length, totalPages: 1 }));
      return;
    }
    if (path === '/api/projects' && process.env.REAL !== '1') {
      res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' });
      res.end(JSON.stringify(PROJECTS));
      return;
    }
    if (path === '/api/content/team') {
      res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' });
      res.end(JSON.stringify(TEAM));
      return;
    }
    try {
      const r = await fetch(UP + path + (url.search || ''), { headers: process.env.REAL === '1' ? {} : { 'X-Tenant': req.headers['x-tenant'] || 'enhance', 'Accept': 'application/json' } });
      const body = await r.text();
      res.writeHead(r.status, { ...CORS, 'Content-Type': r.headers.get('content-type') || 'application/json' });
      res.end(body);
    } catch (e) { res.writeHead(502, CORS); res.end('{}'); }
    return;
  }
  res.writeHead(404, CORS); res.end('{}');
}).listen(5080);

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = decodeURIComponent(url.pathname);
  const file = join(ROOT, path);
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    try { const body = await readFile(join(ROOT, 'index.html')); res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(body); }
    catch { res.writeHead(404); res.end('no'); }
  }
}).listen(PORT);

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });

async function whole(w, h, lang, out) {
  const c = await b.newContext({ viewport: { width: w, height: h } });
  const p = await c.newPage();
  await c.addInitScript((l) => { try { localStorage.setItem('enhance.lang', l); } catch {} }, lang);
  await p.goto(`http://localhost:${PORT}/s/enhance`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  // walk the page so every reveal fires
  const total = await p.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < total; y += Math.round(h * 0.7)) { await p.evaluate((yy) => window.scrollTo({top: yy, behavior: 'instant'}), y); await p.waitForTimeout(140); }
  await p.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}));
  await p.waitForTimeout(600);
  const h2s = await p.evaluate(() => [...document.querySelectorAll('h1,h2')].map(x => x.textContent.trim().replace(/\s+/g, ' ').slice(0, 34)));
  const gaps = await p.evaluate(() => {
    const secs = [...document.querySelectorAll('section')].filter(s => s.offsetHeight > 80);
    return secs.map(s => ({ id: s.id || s.className.split(' ')[0], h: Math.round(s.getBoundingClientRect().height) }));
  });
  console.log(out, JSON.stringify({ h2s, gaps }));
  await p.screenshot({ path: out, fullPage: true });
  await c.close();
}

async function shoot(w, h, lang, out) {
  const c = await b.newContext({ viewport: { width: w, height: h } });
  const p = await c.newPage();
  await c.addInitScript((l) => { try { localStorage.setItem('enhance.lang', l); } catch {} }, lang);
  const net = [];
  p.on('response', r => { if (r.url().includes('/api/content/team') || r.url().includes('5080')) net.push(r.status()+' '+r.url().slice(0,80)); });
  p.on('requestfailed', r => { if (r.url().includes('/api/')) net.push('FAIL '+r.url().slice(0,80)); });
  await p.goto(`http://localhost:${PORT}/s/enhance?lang=${lang}`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  const info = await p.evaluate(() => {
    const sec = document.querySelector('#home-team');
    const rail = document.querySelector('.team-rail');
    const team = document.querySelector('.team');
    const cards = [...document.querySelectorAll('.team__card')];
    const rows = new Set(cards.map(c => Math.round(c.getBoundingClientRect().top)));
    return {
      hasSection: !!sec,
      cards: cards.length,
      rows: rows.size,
      railScrollable: rail ? Math.round(rail.scrollWidth - rail.clientWidth) : null,
      teamW: team ? Math.round(team.getBoundingClientRect().width) : null,
      dir: document.documentElement.dir,
      h2: document.querySelector('#home-team h2')?.textContent?.trim().replace(/\s+/g, ' ') || null,
      overflow: document.documentElement.scrollWidth + '/' + document.documentElement.clientWidth
    };
  });
  console.log(out, JSON.stringify(info), 'net:', JSON.stringify(net.slice(0,6)));
  if (info.hasSection) {
    await p.evaluate(() => { const el = document.querySelector('#home-team'); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: 'instant' }); });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: out });
  }
  await c.close();
}

await whole(1440, 900, 'en', `/downloads/landing/whole-1440-en.png`);
await whole(390, 844, 'en', `/downloads/landing/whole-390-en.png`);
await whole(1440, 900, 'ar', `/downloads/landing/whole-1440-ar.png`);
await whole(390, 844, 'ar', `/downloads/landing/whole-390-ar.png`);
if (prefix === 'skip') process.exit(0);
await shoot(1440, 900, 'en', `/downloads/landing/site-${prefix}-1440-en.png`);
await shoot(390, 844, 'en', `/downloads/landing/site-${prefix}-390-en.png`);
await shoot(1440, 900, 'ar', `/downloads/landing/site-${prefix}-1440-ar.png`);
await shoot(390, 844, 'ar', `/downloads/landing/site-${prefix}-390-ar.png`);
await b.close();
server.close();
api.close();

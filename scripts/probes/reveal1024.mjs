import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const root = '/tmp/ef/dist/web/browser';
const types = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon','.txt':'text/plain' };
const server = createServer(async (req,res)=>{const path=decodeURIComponent((req.url??'/').split('?')[0]);const file=join(root,path);try{const body=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream'});res.end(body);}catch{try{const body=await readFile(join(root,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(body);}catch{res.writeHead(404);res.end('no');}}}).listen(4329);
const b = await chromium.launch({ executablePath:'/usr/bin/google-chrome', args:['--no-sandbox','--disable-gpu'] });

async function run(w,h,out){
  const c = await b.newContext({ viewport:{width:w,height:h}, reducedMotion:'no-preference' });
  const p = await c.newPage();
  await p.goto('http://localhost:4329/', {waitUntil:'networkidle'});
  await p.waitForTimeout(500);
  // walk the whole page so every reveal observer fires, then come back
  const total = await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0;y<total;y+=Math.round(h*0.6)){ await p.evaluate((yy)=>window.scrollTo({top:yy,behavior:'instant'}), y); await p.waitForTimeout(180); }
  await p.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
  await p.waitForTimeout(600);
  await p.evaluate(()=>{const el=document.querySelector('.benefits'); window.scrollTo({top: el.getBoundingClientRect().top+window.scrollY-230, behavior:'instant'});});
  await p.waitForTimeout(1400);
  const st = await p.evaluate(()=>[...document.querySelectorAll('.benefit')].map(el=>{const s=getComputedStyle(el);return {op:s.opacity, tr:s.transform, vis:s.visibility};}));
  console.log(w+'x'+h, JSON.stringify(st));
  const el = await p.$('.benefits');
  const sec = await p.$('#limits');
  const y = await p.evaluate(()=>{const el=document.querySelector('.benefits'); const r=el.getBoundingClientRect(); return Math.round(r.top);});
  console.log('benefits top in viewport', y);
  await p.screenshot({path: out});
  await c.close();
}
await run(1024,800,'/downloads/landing/f5-benefits-1024.png');
await run(1440,900,'/downloads/landing/f5-benefits-1440.png');
await b.close(); server.close();

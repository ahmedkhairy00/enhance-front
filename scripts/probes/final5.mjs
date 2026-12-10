import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const root = '/tmp/ef/dist/web/browser';
const types = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon','.txt':'text/plain' };
const server = createServer(async (req,res)=>{const path=decodeURIComponent((req.url??'/').split('?')[0]);const file=join(root,path);try{const body=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream'});res.end(body);}catch{try{const body=await readFile(join(root,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(body);}catch{res.writeHead(404);res.end('no');}}}).listen(4328);
const b = await chromium.launch({ executablePath:'/usr/bin/google-chrome', args:['--no-sandbox','--disable-gpu'] });

async function shot(w,h,lang,sel,out,pad){
  const c = await b.newContext({ viewport:{width:w,height:h} });
  const p = await c.newPage();
  await p.goto(`http://localhost:4328/?lang=${lang}`, {waitUntil:'networkidle'});
  await p.evaluate((l)=>{localStorage.setItem('lang',l);}, lang);
  await p.goto(`http://localhost:4328/?lang=${lang}`, {waitUntil:'networkidle'});
  await p.waitForTimeout(700);
  const el = await p.$(sel);
  if(!el){ console.log('MISSING', sel); await c.close(); return; }
  await p.evaluate(([s,pad])=>{const e=document.querySelector(s); const y=e.getBoundingClientRect().top+window.scrollY-pad; window.scrollTo({top:y,behavior:'instant'});}, [sel, pad||40]);
  await p.waitForTimeout(900);
  await el.screenshot({path: out});
  const box = await el.boundingBox();
  console.log(out, JSON.stringify(box));
  await c.close();
}

// header at 1440 and 390
await shot(1440,900,'en','.top','/downloads/landing/f5-header-1440.png',0);
// desk table
await shot(1440,900,'en','#desk','/downloads/landing/f5-desk-1440.png',40);
// closing panel
await shot(1440,900,'en','.close','/downloads/landing/f5-close-1440.png',40);
// phone desk cards
await shot(390,844,'en','#desk','/downloads/landing/f5-desk-390.png',40);
// arabic header + hero top
await shot(390,844,'ar','.top','/downloads/landing/f5-header-390-ar.png',0);
await b.close(); server.close();

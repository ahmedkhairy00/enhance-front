import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'X-Tenant,Content-Type,Authorization','Access-Control-Allow-Methods':'GET,OPTIONS'};
const TEAM=Array.from({length:8},(_,i)=>({id:'t'+i,fullName:['Sara Mansour','Hana Samir','Youssef Ibrahim','Dina Mostafa','Tarek Nabil','Mariam Adel','Omar Fathy','Nour Hassan'][i],jobTitle:'Advisor '+(i+1),avatarUrl:null}));
createServer(async(req,res)=>{ if(req.method==='OPTIONS'){res.writeHead(204,CORS);res.end();return;} const u=new URL(req.url,'http://x'); const p=u.pathname;
 if(p==='/api/content/team'){res.writeHead(200,{...CORS,'Content-Type':'application/json'});res.end(JSON.stringify(TEAM));return;}
 if(p.startsWith('/api/')){ try{const r=await fetch('https://enahnce.runasp.net'+p+(u.search||''),{headers:{'X-Tenant':req.headers['x-tenant']||'enhance'}}); const b=await r.text(); res.writeHead(r.status,{...CORS,'Content-Type':'application/json'}); res.end(b);}catch{res.writeHead(502,CORS);res.end('{}');} return;}
 res.writeHead(404,CORS);res.end('{}');}).listen(5080);
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4333);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});

async function open(reduced){
  const c=await b.newContext({viewport:{width:1440,height:900}, reducedMotion: reduced?'reduce':'no-preference'});
  const p=await c.newPage();
  await p.goto('http://localhost:4333/s/enhance',{waitUntil:'networkidle'});
  await p.waitForTimeout(1000);
  await p.evaluate(()=>{const el=document.querySelector('#home-team'); window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-90,behavior:'instant'});});
  await p.waitForTimeout(300);
  return {c,p};
}
const read = (p)=>p.evaluate(()=>{const el=document.querySelector('.team-rail'); return {left:Math.round(Math.abs(el.scrollLeft)), max:Math.round(el.scrollWidth-el.clientWidth)};});

let {c,p}=await open(false);
const a0=await read(p); await p.waitForTimeout(5200); const a1=await read(p); await p.waitForTimeout(5200); const a2=await read(p);
console.log('auto', JSON.stringify({a0,a1,a2}));
// hover holds it
await p.hover('.team__card'); const h0=await read(p); await p.waitForTimeout(5200); const h1=await read(p);
console.log('hover-holds', JSON.stringify({h0,h1}));
// arrows move it by one card
await p.mouse.move(5,5); await p.waitForTimeout(200);
await p.click('.head__rail button:nth-child(2)'); await p.waitForTimeout(900);
console.log('after-arrow', JSON.stringify(await read(p)));
await p.screenshot({path:'/downloads/landing/site-after-1440-en-arrow.png'});
await c.close();

({c,p}=await open(true));
const r0=await read(p); await p.waitForTimeout(6000); const r1=await read(p);
console.log('reduced-motion', JSON.stringify({r0,r1}));
await c.close();
await b.close(); srv.close(); process.exit(0);

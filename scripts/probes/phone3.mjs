import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'X-Tenant,Content-Type,Authorization','Access-Control-Allow-Methods':'GET,OPTIONS'};
const TEAM=['Sara Mansour','Hana Samir','Youssef Ibrahim','Dina Mostafa','Tarek Nabil','Mariam Adel','Omar Fathy','Nour Hassan'].map((n,i)=>({id:'t'+i,fullName:n,jobTitle:'Advisor',avatarUrl:null}));
createServer(async(req,res)=>{ if(req.method==='OPTIONS'){res.writeHead(204,CORS);res.end();return;} const u=new URL(req.url,'http://x'); const p=u.pathname;
 if(p==='/api/content/team'){res.writeHead(200,{...CORS,'Content-Type':'application/json'});res.end(JSON.stringify(TEAM));return;}
 if(p.startsWith('/api/')){ try{const r=await fetch('https://enahnce.runasp.net'+p+(u.search||'')); const b=await r.text(); res.writeHead(r.status,{...CORS,'Content-Type':'application/json'}); res.end(b);}catch{res.writeHead(502,CORS);res.end('{}');} return;}
 res.writeHead(404,CORS);res.end('{}');}).listen(5080);
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4337);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
const c=await b.newContext({viewport:{width:390,height:844}});
const p=await c.newPage();
await p.goto('http://localhost:4337/s/enhance',{waitUntil:'networkidle'});
await p.waitForTimeout(900); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1400);
// walk so reveals fire
const total=await p.evaluate(()=>document.body.scrollHeight);
for(let y=0;y<total;y+=500){await p.evaluate((yy)=>window.scrollTo({top:yy,behavior:'instant'}),y); await p.waitForTimeout(90);}
await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
await p.waitForTimeout(400);
const m=await p.evaluate(()=>{
  const stats=document.querySelector('.stats-band')||document.querySelector('#stats');
  const vision=document.querySelector('.vision-band')||document.querySelector('.vision');
  const card=document.querySelector('#featured .card, #featured nx-property-card');
  return { statsH: stats?Math.round(stats.getBoundingClientRect().height):null,
           visionH: vision?Math.round(vision.getBoundingClientRect().height):null,
           cardH: card?Math.round(card.getBoundingClientRect().height):null,
           overflow: document.documentElement.scrollWidth+'/'+document.documentElement.clientWidth };
});
console.log(JSON.stringify(m));
for (const [sel,out] of [['.stats-band','/downloads/landing/ph-stats.png'],['#vision','/downloads/landing/ph-vision.png'],['#featured','/downloads/landing/ph-featured.png']]) {
  const el = await p.$(sel);
  if (!el) { console.log('missing', sel); continue; }
  await p.evaluate((s)=>{const e=document.querySelector(s); window.scrollTo({top:e.getBoundingClientRect().top+window.scrollY-70,behavior:'instant'});}, sel);
  await p.waitForTimeout(700);
  await el.screenshot({path:out});
}

await b.close(); srv.close(); process.exit(0);

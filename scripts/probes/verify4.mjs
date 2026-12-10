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
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4334);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
for (const [w,h,lang] of [[1440,900,'en'],[390,844,'en'],[1440,900,'ar']]) {
  const c=await b.newContext({viewport:{width:w,height:h}});
  const p=await c.newPage();
  await c.addInitScript((l)=>{try{localStorage.setItem('enhance.lang',l);}catch{}}, lang);
  await p.goto('http://localhost:4334/s/enhance',{waitUntil:'networkidle'});
  await p.waitForTimeout(900); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1200);
  const info=await p.evaluate(()=>{
    const arrows=document.querySelector('#projects .rail__head');
    const rail=document.querySelector('#projects .projects');
    const cards=[...document.querySelectorAll('#featured .card, #featured nx-property-card, #featured a[class*=card]')];
    const price=(()=>{const el=document.querySelector('#featured .card__pricing'); if(!el) return null; const cs=getComputedStyle(el); return {display:cs.display, h:Math.round(el.getBoundingClientRect().height)};})();
    return {
      arrowsHidden: arrows ? (arrows.hidden || getComputedStyle(arrows).display==='none') : 'no-arrows',
      railMax: rail ? Math.round(rail.scrollWidth-rail.clientWidth) : null,
      featuredCards: cards.length,
      price,
      featuredH: Math.round(document.querySelector('#featured').getBoundingClientRect().height)
    };
  });
  console.log(w+'x'+h, lang, JSON.stringify(info));
  if (w===1440 && lang==='en') {
    await p.evaluate(()=>{const el=document.querySelector('#featured'); window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-80,behavior:'instant'});});
    await p.waitForTimeout(900);
    await p.screenshot({path:'/downloads/landing/v-featured-1440-en.png'});
  }
  await c.close();
}
await b.close(); srv.close(); process.exit(0);

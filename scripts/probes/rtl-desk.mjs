import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4340);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
for (const [w,lang] of [[1440,'ar'],[1440,'en'],[390,'ar']]) {
  const c=await b.newContext({viewport:{width:w,height:900}});
  const p=await c.newPage();
  await c.addInitScript((l)=>{try{localStorage.setItem('enhance.lang',l);}catch{}}, lang);
  await p.goto('http://localhost:4340/',{waitUntil:'networkidle'});
  await p.waitForTimeout(700); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(900);
  const info=await p.evaluate(()=>{
    const table=document.querySelector('.desk__table');
    if(!table) return {no:true};
    const ths=[...table.querySelectorAll('thead th')].map(th=>{const r=th.getBoundingClientRect(); return {t:th.textContent.trim(), l:Math.round(r.left), r:Math.round(r.right), w:Math.round(r.width)};});
    // do any header cells overlap?
    let overlap=false;
    for(let i=1;i<ths.length;i++){ if(ths[i].l < ths[i-1].r - 1 && ths[i].r > ths[i-1].l + 1) overlap=true; }
    // do cell texts overflow their cells?
    const over=[...table.querySelectorAll('td, th')].filter(el=>el.scrollWidth > el.clientWidth+1).map(el=>el.textContent.trim().slice(0,18));
    return {dir:document.documentElement.dir, ths, overlap, over, tableW:Math.round(table.getBoundingClientRect().width)};
  });
  console.log(w, lang, JSON.stringify(info));
  if (w===1440 && lang==='ar') {
    await p.evaluate(()=>{const el=document.querySelector('.desk__table'); window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-80,behavior:'instant'});});
    await p.waitForTimeout(600);
    await p.screenshot({path:'/downloads/landing/rtl-desk-ar.png'});
  }
  await c.close();
}
await b.close(); srv.close(); process.exit(0);

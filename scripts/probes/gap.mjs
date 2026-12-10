import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4341);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
for (const [w,lang] of [[1440,'ar'],[1440,'en'],[1024,'ar'],[390,'ar']]) {
  const c=await b.newContext({viewport:{width:w,height:900}});
  const p=await c.newPage();
  await c.addInitScript((l)=>{try{localStorage.setItem('enhance.lang',l);}catch{}}, lang);
  await p.goto('http://localhost:4341/',{waitUntil:'networkidle'});
  await p.waitForTimeout(600); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(800);
  const info=await p.evaluate(()=>{
    const rows=[...document.querySelectorAll('.desk__table tbody tr')];
    if(!rows.length) return {phone:true, tableW: Math.round(document.querySelector('.desk__table').getBoundingClientRect().width)};
    // measure the visual gap between the rendered text of the step cell and its neighbour cells
    const gaps=[];
    for(const tr of rows){
      const tds=[...tr.children];
      const rects=tds.map(td=>{const r=td.getBoundingClientRect(); return {l:r.left,r:r.right};});
      // text bounding boxes
      const txt=tds.map(td=>{const range=document.createRange(); range.selectNodeContents(td); const r=range.getBoundingClientRect(); return {l:Math.round(r.left),r:Math.round(r.right)};});
      for(let i=1;i<tds.length;i++){
        const g = Math.abs(txt[i].l - txt[i-1].r);
        gaps.push(Math.round(g));
      }
    }
    return {minGap: Math.min(...gaps), negative: gaps.filter(g=>g<0).length, sample: gaps.slice(0,10)};
  });
  console.log(w, lang, JSON.stringify(info));
  if (w===1440 && lang==='ar') {
    await p.evaluate(()=>{const el=document.querySelector('.desk__table'); window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-80,behavior:'instant'});});
    await p.waitForTimeout(500);
    await p.screenshot({path:'/downloads/landing/rtl-desk-fixed-ar.png'});
  }
  await c.close();
}
await b.close(); srv.close(); process.exit(0);

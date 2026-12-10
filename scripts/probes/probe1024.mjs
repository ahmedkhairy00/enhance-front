import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4346);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
for (const lang of ['de','en']) {
  const c=await b.newContext({viewport:{width:1024,height:900}});
  const p=await c.newPage();
  await c.addInitScript(l=>{localStorage.setItem('enhance.lang',l)}, lang);
  await p.goto('http://localhost:4346/',{waitUntil:'networkidle'});
  await p.waitForTimeout(300); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{
    const out=[];
    for (const row of Array.from(document.querySelectorAll('tr'))) {
      const cells=Array.from(row.querySelectorAll('th,td')).filter(c=>c.getBoundingClientRect().width>0);
      const info=cells.map(cell=>{
        const range=document.createRange(); range.selectNodeContents(cell);
        const t=range.getBoundingClientRect(); const box=cell.getBoundingClientRect(); const cs=getComputedStyle(cell);
        return {txt:(cell.textContent||'').trim().slice(0,26), tLeft:Math.round(t.left), tRight:Math.round(t.right), w:Math.round(box.width), padL:cs.paddingLeft, padR:cs.paddingRight, ws:cs.whiteSpace, h:Math.round(t.height)};
      });
      for (let i=1;i<info.length;i++){
        const shared=Math.min(...[0])||0;
        const prev=cells[i-1].querySelector?info[i-1]:null;
        const gap=info[i].tLeft-info[i-1].tRight;
        if (gap<2) out.push({row:row.rowIndex, i, gap:Math.round(gap*10)/10, prev:info[i-1], next:info[i]});
      }
    }
    return out.slice(0,5);
  });
  console.log('==',lang, JSON.stringify(r,null,1).slice(0,1800));
  await c.close();
}
await b.close(); srv.close(); process.exit(0);

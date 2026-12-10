import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4344);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
const c=await b.newContext({viewport:{width:390,height:900}});
const p=await c.newPage();
await c.addInitScript(()=>{try{localStorage.setItem('enhance.lang','fr');}catch{}});
await p.goto('http://localhost:4344/',{waitUntil:'networkidle'});
await p.waitForTimeout(400); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(600);
const r=await p.evaluate(()=>{
  const cw=document.documentElement.clientWidth;
  const out=[];
  for (const el of Array.from(document.querySelectorAll('body *'))) {
    const box=el.getBoundingClientRect();
    if (box.width===0) continue;
    if (box.right > cw+0.5) {
      const cs=getComputedStyle(el);
      out.push({tag:el.tagName.toLowerCase(), cls:(el.className||'').toString().slice(0,60), right:Math.round(box.right), w:Math.round(box.width), txt:(el.textContent||'').trim().slice(0,40), ov:cs.overflowX, ws:cs.whiteSpace});
    }
  }
  return {cw, sw:document.documentElement.scrollWidth, n:out.length, deep: out.slice(0,6), leaf: out.filter(o=>!out.some(x=>x!==o&&x.tag===o.tag&&x.cls===o.cls&&false)).slice(0,6)};
});
console.log(JSON.stringify(r,null,1).slice(0,2600));
await b.close(); srv.close(); process.exit(0);

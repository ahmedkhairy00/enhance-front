import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4343);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
const langs=['en','ar','de','es','fr']; const widths=[1440,1024,768,390];
let bad=0, n=0;
for (const lang of langs) for (const w of widths) {
  const c=await b.newContext({viewport:{width:w,height:900}});
  const p=await c.newPage();
  await c.addInitScript((l)=>{try{localStorage.setItem('enhance.lang',l);}catch{}}, lang);
  await p.goto('http://localhost:4343/',{waitUntil:'networkidle'});
  await p.waitForTimeout(400); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(500);
  const r=await p.evaluate(()=>({sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, dir:document.documentElement.dir}));
  n++; const ok = r.sw<=r.cw;
  if(!ok){ bad++; console.log('OVERFLOW', lang, w, JSON.stringify(r)); }
  await c.close();
}
console.log(`checked ${n}, overflowing ${bad}`);
await b.close(); srv.close(); process.exit(0);

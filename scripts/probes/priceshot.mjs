import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4347);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
for (const lang of ['en','ar']) for (const w of [1440,390]) {
  const c=await b.newContext({viewport:{width:w,height:1000},deviceScaleFactor:1});
  const p=await c.newPage();
  await c.addInitScript(l=>{localStorage.setItem('enhance.lang',l)}, lang);
  await p.goto('http://localhost:4347/',{waitUntil:'networkidle'});
  await p.waitForTimeout(300); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(700);
  const sec=p.locator('#pricing');
  await sec.scrollIntoViewIfNeeded();
  await p.waitForTimeout(700);
  await sec.screenshot({path:`/downloads/landing/price-${lang}-${w}.png`});
  const txt=await sec.innerText();
  console.log(lang,w,'chars',txt.replace(/\s+/g,' ').slice(0,160));
  const fig=await p.evaluate(()=>document.body.innerText.match(/\b\d[\d,]{2,}\b/g)||[]);
  console.log('  numbers on page:', JSON.stringify(fig.slice(0,8)));
  await c.close();
}
await b.close(); srv.close(); process.exit(0);

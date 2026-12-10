import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4342);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
for (const [w,lang] of [[1440,'en'],[390,'en'],[390,'ar']]) {
  const c=await b.newContext({viewport:{width:w,height:900}});
  const p=await c.newPage();
  await c.addInitScript((l)=>{try{localStorage.setItem('enhance.lang',l);}catch{}}, lang);
  await p.goto('http://localhost:4342/',{waitUntil:'networkidle'});
  await p.waitForTimeout(600); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(700);
  const info=await p.evaluate(()=>{
    const a=document.querySelector('.top__signin');
    const r=a?a.getBoundingClientRect():null;
    return { href:a?a.getAttribute('href'):null, text:a?a.textContent.trim():null,
      box: r?{l:Math.round(r.left),t:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)}:null,
      overflow: document.documentElement.scrollWidth+'/'+document.documentElement.clientWidth };
  });
  console.log(w, lang, JSON.stringify(info));
  if (w===1440 && lang==='en') { await p.screenshot({path:'/downloads/landing/platform-header-signin.png', clip:{x:0,y:0,width:1440,height:90}}); }
  if (w===390 && lang==='ar') { await p.screenshot({path:'/downloads/landing/platform-header-signin-ar.png', clip:{x:0,y:0,width:390,height:90}}); }
  await c.close();
}
await b.close(); srv.close(); process.exit(0);

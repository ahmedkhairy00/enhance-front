import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const ROOT='/tmp/ef/dist/web/browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const srv=createServer(async(req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname); try{const b=await readFile(join(ROOT,p)); res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'}); res.end(b);}catch{try{const b=await readFile(join(ROOT,'index.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(b);}catch{res.writeHead(404);res.end('no');}}}).listen(4345);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
const langs=['en','ar','de','es','fr'], widths=[1440,1024,390,360];
let fails=0, rows=[];
for (const lang of langs) for (const w of widths) {
  const c=await b.newContext({viewport:{width:w,height:900}});
  const p=await c.newPage();
  await c.addInitScript(l=>{try{localStorage.setItem('enhance.lang',l);}catch{}}, lang);
  await p.goto('http://localhost:4345/',{waitUntil:'networkidle'});
  await p.waitForTimeout(300); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{
    const cw=document.documentElement.clientWidth;
    const rtl=document.documentElement.getAttribute('dir')==='rtl';

        // A cell's visible text, as the browser actually paints it: text that an element clips with
        // overflow/ellipsis cannot reach the next cell, so it is measured clipped; text that simply spills
        // out is measured where it lands, because that is the collision the gate is looking for.
        const visible = (cell) => {
          let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
          for (const element of [cell, ...Array.from(cell.querySelectorAll('*'))]) {
            const own = Array.from(element.childNodes).some(node => node.nodeType === 3 && (node.textContent ?? '').trim());
            if (!own) continue;
            const range = document.createRange();
            range.selectNodeContents(element);
            const rect = range.getBoundingClientRect();
            if (!rect.width || !rect.height) continue;
            let box = rect;
            const style = getComputedStyle(element);
            if (style.overflowX !== 'visible' || style.textOverflow === 'ellipsis') {
              const clip = element.getBoundingClientRect();
              box = { left: Math.max(rect.left, clip.left), right: Math.min(rect.right, clip.right),
                top: rect.top, bottom: rect.bottom, width: 0, height: rect.height };
            }
            if (box.right - box.left <= 0) continue;
            left = Math.min(left, box.left); right = Math.max(right, box.right);
            top = Math.min(top, box.top); bottom = Math.max(bottom, box.bottom);
          }
          return right > left ? { left, right, top, bottom, width: right - left, height: bottom - top } : null;
        };

    const gaps=[]; let cells=0;
    for (const row of Array.from(document.querySelectorAll('tr'))) {
      const boxes=Array.from(row.querySelectorAll('th, td')).filter(c=>c.getBoundingClientRect().width>0).map(visible).filter(Boolean);
      cells+=boxes.length;
      for (let i=1;i<boxes.length;i++){
        const previous=boxes[i-1], next=boxes[i];
        const shared=Math.min(previous.bottom,next.bottom)-Math.max(previous.top,next.top);
        if (shared < Math.min(previous.height,next.height)*0.5) continue;
        const gap=rtl?previous.left-next.right:next.left-previous.right;
        gaps.push({where:`row ${row.rowIndex} cell ${i}`, gap:Math.round(gap*10)/10});
      }
    }
    const tight=gaps.filter(g=>g.gap<2);
    return {sw:document.documentElement.scrollWidth, cw, rtl, cells, gaps:gaps.length, tight:tight.slice(0,3), minGap: gaps.length?Math.min(...gaps.map(g=>g.gap)):null};
  });
  const overflow = r.sw > r.cw;
  const gate = r.tight.length===0;
  if (overflow||!gate) { fails++; }
  rows.push(`${lang} ${w}: scroll ${r.sw}/${r.cw}${overflow?' OVERFLOW':''} | cells ${r.cells} pairs ${r.gaps} minGap ${r.minGap} ${gate?'ok':'TIGHT '+JSON.stringify(r.tight)}`);
  await c.close();
}
console.log(rows.join('\n'));
console.log('failures:', fails, 'of', langs.length*widths.length);
await b.close(); srv.close(); process.exit(0);

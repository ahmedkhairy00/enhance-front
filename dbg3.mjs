import { chromium } from 'playwright';
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2}); const p=await ctx.newPage();
await p.goto('http://localhost:4200/',{waitUntil:'networkidle'}); await p.waitForTimeout(800);
const r=await p.evaluate(()=>{
  const as=[...document.querySelectorAll('a')].filter(a=>a.querySelector('span.btn'));
  return as.map(a=>{const s=a.querySelector('span.btn');const cs=getComputedStyle(s);const r1=a.getBoundingClientRect();
    return {text:a.textContent.replace(/\s+/g,' ').trim().slice(0,24),href:a.getAttribute('href'),cls:a.className,
      spanClass:s.className, display:cs.display, bg:cs.backgroundColor, w:Math.round(r1.width),h:Math.round(r1.height)};});
});
console.log(JSON.stringify(r,null,1));
await p.screenshot({path:'/downloads/cta-span-fix.png',clip:{x:0,y:0,width:1440,height:560}});
await b.close();

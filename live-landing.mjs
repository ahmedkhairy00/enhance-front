import { chromium } from 'playwright';
const b=await chromium.launch();
for (const lang of ['en','ar']) for (const [w,h] of [[1440,900],[1024,800],[390,844]]) {
  const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1});
  await ctx.addInitScript(l=>localStorage.setItem('enhance.lang',l),lang);
  const p=await ctx.newPage();
  await p.goto('https://enhance-front.vercel.app/',{waitUntil:'networkidle',timeout:45000});
  await p.waitForTimeout(800);
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=700){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,50));}window.scrollTo(0,0);});
  await p.waitForTimeout(300);
  const m=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,dir:document.documentElement.dir,
    h1:document.querySelector('h1')?.textContent?.trim().slice(0,40),
    rows:document.querySelectorAll('table tbody tr').length,
    whatsapp:/whatsapp/i.test(document.body.innerText),
    heroH:Math.round(document.querySelector('header')?.getBoundingClientRect().height||0),
    heroSecH:Math.round(document.querySelector('section')?.getBoundingClientRect().height||0),
    sel:document.querySelector('header select')?.value||null}));
  console.log(lang,w,m.sw>m.cw?'OVERFLOW':'ok',JSON.stringify(m));
  await ctx.close();
}
await b.close();

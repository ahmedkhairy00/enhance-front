import { chromium } from 'playwright';
const W=[320,360,390,430,768,1024,1280,1440,1920];
const b=await chromium.launch();
for (const lang of ['en','ar']) {
  const ctx=await b.newContext({viewport:{width:1440,height:900}});
  const p=await ctx.newPage();
  for (const w of W) {
    await p.setViewportSize({width:w,height:900});
    await p.goto(`http://localhost:4200/${lang}`,{waitUntil:'networkidle'});
    await p.waitForTimeout(500);
    await p.evaluate(async()=>{ for(let y=0;y<document.body.scrollHeight;y+=600){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,60));} window.scrollTo(0,0); });
    await p.waitForTimeout(300);
    const m=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,dir:document.documentElement.dir,sel:document.querySelector('header select')?.value||null}));
    console.log(`${lang} ${w} ${m.sw>m.cw?'OVERFLOW':'ok'} ${JSON.stringify(m)}`);
  }
  await ctx.close();
}
await b.close();

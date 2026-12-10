import { chromium } from 'playwright';
const W=[320,360,390,430,768,1024,1280,1440,1920];
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1440,height:900}});
await ctx.addInitScript(()=>localStorage.setItem('enhance.lang','ar'));
const p=await ctx.newPage();
for (const w of W) {
  await p.setViewportSize({width:w,height:900});
  await p.goto('http://localhost:4200/',{waitUntil:'networkidle'}); await p.waitForTimeout(500);
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=600){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,60));}window.scrollTo(0,0);});
  await p.waitForTimeout(250);
  const m=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,dir:document.documentElement.dir,sel:document.querySelector('header select')?.value||null,h1:document.querySelector('h1')?.textContent?.trim().slice(0,22)}));
  console.log(`ar ${w} ${m.sw>m.cw?'OVERFLOW':'ok'} ${JSON.stringify(m)}`);
}
// round trip: ar -> en -> ar through the select
await p.setViewportSize({width:1440,height:900});
await p.goto('http://localhost:4200/',{waitUntil:'networkidle'});
await p.selectOption('header select','en'); await p.waitForTimeout(700);
const afterEn=await p.evaluate(()=>({dir:document.documentElement.dir,sel:document.querySelector('header select')?.value,h1:document.querySelector('h1')?.textContent?.trim().slice(0,30)}));
await p.selectOption('header select','ar'); await p.waitForTimeout(700);
const afterAr=await p.evaluate(()=>({dir:document.documentElement.dir,sel:document.querySelector('header select')?.value,h1:document.querySelector('h1')?.textContent?.trim().slice(0,30)}));
console.log('roundtrip', JSON.stringify({afterEn,afterAr}));
await b.close();

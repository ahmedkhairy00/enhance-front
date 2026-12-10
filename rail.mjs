import { chromium } from 'playwright';
const b=await chromium.launch();
for (const lang of ['en','ar']) {
  const ctx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
  await ctx.addInitScript(l=>localStorage.setItem('enhance.lang',l),lang);
  const p=await ctx.newPage();
  await p.goto('http://localhost:4200/s/enhance',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  const rail=await p.$('.team-rail, [class*=team]');
  const info=await p.evaluate(()=>{
    const cards=document.querySelectorAll('.team__card');
    const railEl=document.querySelector('.team-rail')||[...document.querySelectorAll('[class*=team]')].find(e=>e.scrollWidth>e.clientWidth);
    return {cards:cards.length, rail: railEl?{cls:railEl.className,sw:railEl.scrollWidth,cw:railEl.clientWidth,left:Math.round(railEl.scrollLeft),dir:getComputedStyle(railEl).direction}:null};
  });
  console.log(lang,'initial',JSON.stringify(info));
  await p.waitForTimeout(5200);
  const after=await p.evaluate(()=>{const r=document.querySelector('.team-rail')||[...document.querySelectorAll('[class*=team]')].find(e=>e.scrollWidth>e.clientWidth);return r?{left:Math.round(r.scrollLeft),sw:r.scrollWidth,cw:r.clientWidth}:null;});
  console.log(lang,'after 5s',JSON.stringify(after));
  if (after && after.sw>after.cw) {
    const box=await (await p.$('.team-rail')).boundingBox();
    await p.mouse.move(box.x+50,box.y+40);
    const l1=await p.evaluate(()=>Math.round((document.querySelector('.team-rail')).scrollLeft));
    await p.waitForTimeout(5200);
    const l2=await p.evaluate(()=>Math.round((document.querySelector('.team-rail')).scrollLeft));
    console.log(lang,'hover hold',l1,'->',l2, l1===l2?'HELD':'MOVED');
    await p.mouse.move(10,10);
  }
  await ctx.close();
}
await b.close();

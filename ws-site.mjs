import { chromium } from 'playwright';
const b=await chromium.launch();
for (const lang of ['en','ar']) for (const [w,h] of [[1440,900],[390,844]]) {
  const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2});
  await ctx.addInitScript(l=>localStorage.setItem('enhance.lang',l),lang);
  const p=await ctx.newPage();
  await p.goto('http://localhost:4200/s/enhance',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{
    const rail=document.querySelector('[class*=advisor]');
    const figs=[...document.querySelectorAll('section')].find(s=>/figure|رقم/i.test(s.className));
    return {sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,dir:document.documentElement.dir,
      h1:document.querySelector('h1')?.textContent?.trim().slice(0,40),
      advisorEls:document.querySelectorAll('[class*=advisor]').length,
      railScroll: rail? {sw:rail.scrollWidth,cw:rail.clientWidth,left:Math.round(rail.scrollLeft)}:null,
      sections:[...document.querySelectorAll('section')].map(s=>({c:(s.className||'').slice(0,24),h:Math.round(s.getBoundingClientRect().height)})).slice(0,10)};
  });
  console.log(lang,w,JSON.stringify(m));
  await p.screenshot({path:`/downloads/ws--${lang}--${w}.png`,fullPage:true});
  await ctx.close();
}
await b.close();

import { chromium } from 'playwright';
const b=await chromium.launch();
for (const lang of ['en','ar']) {
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
  await ctx.addInitScript(l=>localStorage.setItem('enhance.lang',l),lang);
  const p=await ctx.newPage();
  await p.goto('http://localhost:4200/s/enhance',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=500){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,40));}window.scrollTo(0,0);});
  await p.waitForTimeout(400);
  const m=await p.evaluate(()=>{
    const secs=[...document.querySelectorAll('section')];
    const figs=secs.find(s=>s.className.includes('stats-band'));
    const vision=secs.find(s=>s.className.includes('vision'));
    // filter chips: buttons inside the catalogue filter
    const chips=[...document.querySelectorAll('[class*=filter] button, [class*=chip]')];
    const rows={};
    chips.forEach(c=>{const t=Math.round(c.getBoundingClientRect().top); const k=Object.keys(rows).find(k=>Math.abs(k-t)<12); if(k) rows[k]++; else rows[t]=1;});
    return {sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,
      chips:chips.length, chipRows:Object.values(rows), chipRowTops:Object.keys(rows).map(Number),
      figuresH: figs?Math.round(figs.getBoundingClientRect().height):null,
      visionH: vision?Math.round(vision.getBoundingClientRect().height):null,
      visionText: vision?vision.innerText.replace(/\s+/g,' ').slice(0,80):null};
  });
  console.log(lang, JSON.stringify(m));
  await p.screenshot({path:`/downloads/ws390--${lang}.png`,fullPage:true});
  await ctx.close();
}
await b.close();

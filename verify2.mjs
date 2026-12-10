import { chromium } from 'playwright';
const b=await chromium.launch();
// 1. hover hold on the advisors rail at 390 where it overflows
const ctx=await b.newContext({viewport:{width:390,height:844}});
const p=await ctx.newPage();
await p.goto('http://localhost:4200/s/enhance',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
const pos=()=>p.evaluate(()=>Math.round(Math.abs(document.querySelector('.team-rail').scrollLeft)));
const card=await p.$('.team__card');
const box=await card.boundingBox();
console.log('rail start', await pos());
await p.mouse.move(box.x+box.width/2, box.y+box.height/2);
await p.waitForTimeout(300);
const h1=await pos(); await p.waitForTimeout(5200); const h2=await pos();
console.log('hover on card:', h1, '->', h2, h1===h2?'HELD':'MOVED');
await p.mouse.move(5,5); await p.waitForTimeout(5200);
console.log('after leaving:', await pos(), '(should have moved)');
// hover on the rail container itself
const rail=await p.$('.team-rail'); const rb=await rail.boundingBox();
await p.mouse.move(rb.x+rb.width/2, rb.y+10); await p.waitForTimeout(300);
const r1=await pos(); await p.waitForTimeout(5200); const r2=await pos();
console.log('hover on rail:', r1, '->', r2, r1===r2?'HELD':'MOVED');
await ctx.close();
// 2. band heights with box model, both widths
for (const w of [1440,390]) {
  const c2=await b.newContext({viewport:{width:w,height:900}});
  const q=await c2.newPage();
  await q.goto('http://localhost:4200/s/enhance',{waitUntil:'networkidle'}); await q.waitForTimeout(900);
  const t=await q.evaluate(()=>[...document.querySelectorAll('section')].map(s=>{const r=s.getBoundingClientRect();const cs=getComputedStyle(s);const padT=parseFloat(cs.paddingTop),padB=parseFloat(cs.paddingBottom);
    return {cls:(s.className||'').split(' ')[0], outer:Math.round(r.height), padding:Math.round(padT+padB), content:Math.round(r.height-padT-padB), first:(s.querySelector('h2,h3,.type-h2')?.textContent||'').replace(/\s+/g,' ').trim().slice(0,24)};}));
  console.log('w'+w, JSON.stringify(t));
  await c2.close();
}
await b.close();

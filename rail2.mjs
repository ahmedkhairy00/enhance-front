import { chromium } from 'playwright';
const b=await chromium.launch();
for (const [w,h] of [[1440,900],[1024,800],[390,844]]) {
  const ctx=await b.newContext({viewport:{width:w,height:h}});
  const p=await ctx.newPage();
  await p.goto('http://localhost:4200/s/enhance',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  const g=()=>p.evaluate(()=>{const r=document.querySelector('.team-rail');return r?{left:Math.round(Math.abs(r.scrollLeft)),sw:r.scrollWidth,cw:r.clientWidth,cards:document.querySelectorAll('.team__card').length}:null;});
  const a=await g(); await p.waitForTimeout(5200); const c=await g();
  let hold=null;
  if (c && c.sw>c.cw) {
    const box=await (await p.$('.team-rail')).boundingBox();
    await p.mouse.move(box.x+40, box.y+30);
    const h1=(await g()).left; await p.waitForTimeout(5200); const h2=(await g()).left;
    hold=`${h1}->${h2} ${h1===h2?'HELD':'MOVED'}`;
    await p.mouse.move(5,5);
    // arrows
    const btn=await p.$('.team-rail ~ * button, [class*=team] button');
    if (btn) { const b1=(await g()).left; await btn.click(); await p.waitForTimeout(900); const b2=(await g()).left; hold+=` | arrow ${b1}->${b2}`; }
  }
  console.log(w, JSON.stringify(a), '->', JSON.stringify(c), hold?('hold '+hold):'(no overflow, nothing to walk)');
  await ctx.close();
}
await b.close();

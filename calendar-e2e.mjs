import { chromium } from 'playwright';
const b=await chromium.launch();
const routes=[['admin','/admin/appointments'],['sales','/sales']];
const sizes=[[1440,900],[390,844]];
const out=[];
for (const lang of ['en','ar']) {
  for (const [who,route] of routes) {
    for (const [w,h] of sizes) {
      const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2});
      await ctx.addInitScript(l=>{localStorage.setItem('enhance.lang',l);},lang);
      const p=await ctx.newPage();
      const reqs=[];
      p.on('response',r=>{ if(r.url().includes('/api/')) reqs.push(`${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`); });
      await p.goto('http://localhost:4200/');
      const email = who==='admin' ? 'admin@enhance.local' : 'sara@enhance.local';
      await p.evaluate(async(e)=>{
        const r=await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:e,password:'TestHero2026!'})});
        const j=await r.json(); localStorage.setItem('enhance.token',j.token||j.accessToken); localStorage.setItem('enhance.tenant',j.workspace?.slug||'enhance');
      }, email);
      await p.goto('http://localhost:4200'+route,{waitUntil:'networkidle'});
      await p.waitForTimeout(900);
      const m=await p.evaluate(()=>({
        sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,
        h1:document.querySelector('h1')?.textContent?.trim().slice(0,40)||null,
        h2s:[...document.querySelectorAll('h2')].map(e=>e.textContent.trim().slice(0,30)).slice(0,4),
        grid:document.querySelectorAll('[class*=month],[class*=calendar],[class*=agenda],[class*=cell]').length,
        err:(document.body.textContent.match(/could not be loaded|تعذّر[^.]*/)||[''])[0].slice(0,40),
        empty:(document.body.textContent.match(/Nothing is booked|لا يوجد أي حجز/)||[''])[0].slice(0,30),
        txt:document.body.innerText.replace(/\s+/g,' ').slice(0,160)
      }));
      const f=`/downloads/roles/cal--${who}--${lang}--${w}.png`;
      await p.screenshot({path:f,fullPage:true});
      console.log(`${who} ${lang} ${w} ${m.sw>m.cw?'OVERFLOW':'ok'} ${JSON.stringify(m)}`);
      console.log('   api:', [...new Set(reqs)].join(' | ').slice(0,200));
      await ctx.close();
    }
  }
}
await b.close();

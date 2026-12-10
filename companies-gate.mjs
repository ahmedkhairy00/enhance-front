import { chromium } from 'playwright';
const W=[320,360,390,430,768,1024,1280,1440,1920];
const b=await chromium.launch();
for (const lang of ['en','ar']) {
  const ctx=await b.newContext({viewport:{width:1440,height:900}});
  const p=await ctx.newPage();
  await p.goto('http://localhost:4200/');
  const r=await p.evaluate(async(lang)=>{
    const res=await fetch('http://localhost:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:'TestHero2026!'})});
    const j=await res.json(); const t=j.token||j.accessToken;
    localStorage.setItem('enhance.token',t); localStorage.setItem('enhance.lang',lang);
    return !!t;
  },lang);
  if(!r){console.log('login failed');continue;}
  for (const w of W) {
    await p.setViewportSize({width:w,height:900});
    await p.goto('http://localhost:4200/admin/companies',{waitUntil:'networkidle'});
    await p.waitForTimeout(600);
    const m=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,dir:document.documentElement.dir}));
    console.log(`${lang} ${w} ${m.sw>m.cw?'OVERFLOW':'ok'} ${JSON.stringify(m)}`);
  }
  await ctx.close();
}
await b.close();

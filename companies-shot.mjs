import { chromium } from 'playwright';
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}); const p=await ctx.newPage();
await p.goto('http://localhost:4200/');
await p.evaluate(async()=>{const r=await fetch('http://localhost:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:'TestHero2026!'})});const j=await r.json();localStorage.setItem('enhance.token',j.token||j.accessToken);localStorage.setItem('enhance.lang','ar');});
await p.goto('http://localhost:4200/admin/companies',{waitUntil:'networkidle'}); await p.waitForTimeout(700);
await p.screenshot({path:'/downloads/roles/platform-owner--companies--ar--390--fixed.png',fullPage:true});
console.log(await p.evaluate(()=>document.documentElement.scrollWidth+'/'+document.documentElement.clientWidth));
await b.close();

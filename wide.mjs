import { chromium } from 'playwright';
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:320,height:900}}); const p=await ctx.newPage();
await p.goto('http://localhost:4200/');
await p.evaluate(async()=>{const r=await fetch('http://localhost:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:'TestHero2026!'})});const j=await r.json();localStorage.setItem('enhance.token',j.token||j.accessToken);localStorage.setItem('enhance.lang','en');});
await p.goto('http://localhost:4200/admin/companies',{waitUntil:'networkidle'}); await p.waitForTimeout(600);
const out=await p.evaluate(()=>{
  const vw=document.documentElement.clientWidth, res=[];
  document.querySelectorAll('*').forEach(el=>{
    const r=el.getBoundingClientRect();
    if(r.right>vw+1||r.width>vw+1) res.push({tag:el.tagName,cls:(el.className||'').toString().slice(0,60),w:Math.round(r.width),right:Math.round(r.right),txt:(el.textContent||'').trim().slice(0,40)});
  });
  return res.slice(0,12);
});
console.log(JSON.stringify(out,null,1));
await b.close();

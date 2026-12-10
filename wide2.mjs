import { chromium } from 'playwright';
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:320,height:900}}); const p=await ctx.newPage();
await p.goto('http://localhost:4200/');
await p.evaluate(async()=>{const r=await fetch('http://localhost:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:'TestHero2026!'})});const j=await r.json();localStorage.setItem('enhance.token',j.token||j.accessToken);localStorage.setItem('enhance.lang','en');});
await p.goto('http://localhost:4200/admin/companies',{waitUntil:'networkidle'}); await p.waitForTimeout(500);
console.log(JSON.stringify(await p.evaluate(()=>{
  const out=[];
  let el=document.querySelector('header.top');
  while(el && el!==document.documentElement){const cs=getComputedStyle(el);out.push({tag:el.tagName,cls:(el.className||'').toString().slice(0,40),cw:el.clientWidth,sw:el.scrollWidth,width:cs.width,minW:cs.minWidth,pad:cs.paddingInline||cs.paddingLeft+'/'+cs.paddingRight,disp:cs.display});el=el.parentElement;}
  return out;
}),null,1));
await b.close();

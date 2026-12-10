import { chromium } from 'playwright';
const b=await chromium.launch();
for (const lang of ['ar','en']) {
  const ctx=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2});
  await ctx.addInitScript(l=>localStorage.setItem('enhance.lang',l),lang);
  const p=await ctx.newPage();
  await p.goto('http://localhost:4200/');
  await p.evaluate(async()=>{const r=await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:'Enhance2026!'})});const j=await r.json();localStorage.setItem('enhance.token',j.token||j.accessToken);localStorage.setItem('enhance.tenant','enhance');});
  await p.goto('http://localhost:4200/admin/backoffice',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  const info=await p.evaluate(()=>{
    const s=document.querySelector('#leads');
    if(!s) return {found:false};
    s.scrollIntoView();
    const rows=[...s.querySelectorAll('tbody tr')].length;
    const chips=[...s.querySelectorAll('button')].filter(b=>/vip/i.test(b.className+b.textContent+b.getAttribute('aria-label'))).slice(0,2);
    return {found:true,rows,chips:chips.map(c=>({cls:c.className,txt:c.textContent.trim().slice(0,12),aria:c.getAttribute('aria-label'),pressed:c.getAttribute('aria-pressed')})),
      headers:[...s.querySelectorAll('th')].map(t=>t.textContent.trim().slice(0,16))};
  });
  console.log(lang, JSON.stringify(info));
  const el=await p.$('#leads');
  if(el) await el.screenshot({path:`/downloads/vip-leads--${lang}--1440.png`});
  await ctx.close();
}
await b.close();

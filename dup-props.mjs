import { chromium } from 'playwright';
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1440,height:900}}); const p=await ctx.newPage();
const hits=[];
p.on('request',r=>{ if(r.url().includes('/api/admin/properties')) hits.push(r.method()+' '+new URL(r.url()).pathname+new URL(r.url()).search); });
await p.goto('http://localhost:4200/');
await p.evaluate(async()=>{const r=await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:'TestHero2026!'})});const j=await r.json();localStorage.setItem('enhance.token',j.token||j.accessToken);localStorage.setItem('enhance.tenant','enhance');});
await p.goto('http://localhost:4200/admin',{waitUntil:'networkidle'}); await p.waitForTimeout(800);
const strip=await p.evaluate(()=>[...document.querySelectorAll('a,button')].map(e=>({t:e.textContent.replace(/\s+/g,' ').trim().slice(0,30),href:e.getAttribute('href')})).filter(x=>x.href&&x.href.includes('propert')).slice(0,5));
console.log('strip links:', JSON.stringify(strip));
hits.length=0;
// click the first link that goes to properties
const clicked=await p.evaluate(()=>{const a=[...document.querySelectorAll('a')].find(e=>(e.getAttribute('href')||'').includes('properties')); if(a){a.click();return a.getAttribute('href');} return null;});
await p.waitForTimeout(1500);
console.log('clicked:', clicked);
console.log('property requests after click:', hits.length, JSON.stringify(hits));
await p.waitForTimeout(1500);
console.log('after settle:', hits.length, JSON.stringify(hits));
await b.close();

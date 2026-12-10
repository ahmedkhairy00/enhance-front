import { chromium } from 'playwright';
const v=(id,day,name,status)=>({id,propertyId:'p1',propertyTitle:'Nile View Penthouse',propertySlug:'nile-view',name,email:'x@example.com',phone:null,notes:null,
  startsAt:`2026-12-${day}T10:00:00+02:00`,endsAt:`2026-12-${day}T11:00:00+02:00`,durationMinutes:60,status,ownerId:'u2',ownerName:'Sara Mansour',statusReason:null,createdAt:'2026-12-01T09:00:00+02:00',leadId:null});
const payload={timeZone:'Africa/Cairo',from:'2026-12-01',to:'2026-12-31',viewerId:'u1',canSeeEveryone:true,unassigned:1,total:4,
  brokers:[{id:'u2',name:'Sara Mansour',avatarUrl:null,role:'Sales',count:3},{id:'u3',name:'Omar Adel',avatarUrl:null,role:'Manager',count:1}],
  days:[{date:'2026-12-10',appointments:[v('a1','10','Mariam Adel','confirmed'),v('a2','10','Tarek Sami','requested')]},
        {date:'2026-12-14',appointments:[v('a3','14','Hana Fathy','noshow')]},
        {date:'2026-12-22',appointments:[v('a4','22','Youssef Kamal','cancelled')]}]};
const b=await chromium.launch();
for (const lang of ['en','ar']) for (const [w,h] of [[1440,900],[1024,800],[390,844]]) {
  const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2});
  await ctx.addInitScript(l=>localStorage.setItem('enhance.lang',l),lang);
  const p=await ctx.newPage();
  await p.route('**/api/admin/appointments*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload)}));
  await p.goto('http://localhost:4200/');
  await p.evaluate(async()=>{const r=await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:'TestHero2026!'})});const j=await r.json();localStorage.setItem('enhance.token',j.token||j.accessToken);localStorage.setItem('enhance.tenant','enhance');});
  await p.goto('http://localhost:4200/admin/appointments',{waitUntil:'networkidle'}); await p.waitForTimeout(900);
  const m=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,dir:document.documentElement.dir,
    gridCells:document.querySelectorAll('.cal__cell').length, chips:document.querySelectorAll('.cal__chip').length, more:document.querySelectorAll('.cal__more').length,
    month:document.querySelector('.cal__month')?.textContent?.trim()||null,
    weekdays:[...document.querySelectorAll('.cal__weekday')].map(e=>e.textContent.trim()),
    brokers:[...document.querySelectorAll('[class*=broker]')].map(e=>e.textContent.replace(/\s+/g,' ').trim().slice(0,24)).slice(0,4),
    agenda:document.querySelectorAll('[class*=agenda],[class*=list] [class*=row]').length,
    count:(document.body.innerText.match(/\d+ appointments|\d+ موعد\S*/)||[''])[0]}));
  await p.screenshot({path:`/downloads/roles/cal-stub--${lang}--${w}.png`,fullPage:true});
  console.log(lang,w,m.sw>m.cw?'OVERFLOW':'ok',JSON.stringify(m));
  await ctx.close();
}
await b.close();

import { chromium } from 'playwright';
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1440,height:900}}); const p=await ctx.newPage();
const reqs=[]; p.on('response',r=>{const u=new URL(r.url()); if(u.pathname.startsWith('/api/auth')) reqs.push(`${r.request().method()} ${u.pathname} ${r.status()}`);});
async function attempt(pw){
  await p.goto('http://localhost:4200/admin/login',{waitUntil:'networkidle'});
  await p.evaluate(()=>localStorage.clear());
  await p.goto('http://localhost:4200/admin/login',{waitUntil:'networkidle'});
  await p.fill('#email-input','admin@enhance.local'); await p.fill('#password-input',pw);
  await p.click('button[type=submit]'); await p.waitForTimeout(2500);
  return await p.evaluate(()=>({url:location.pathname, token:!!localStorage.getItem('enhance.token'), alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent.trim().slice(0,70))}));
}
console.log('good password:', JSON.stringify(await attempt('Enhance2026!')));
console.log('bad password :', JSON.stringify(await attempt('Nope12345!')));
console.log('auth requests:', JSON.stringify(reqs));
await b.close();

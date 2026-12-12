import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9521;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return null; return r.result?.value; };
const shot = async f => { const s = await send('Page.captureScreenshot',{format:'png'}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const out = {};
const admin = await login('admin@enhance.local','Enhance2026!');
const omar = await login('omar@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});

// 7. login footer, after
await send('Page.navigate',{url:'http://localhost:4200/admin/login'}); await sleep(2500);
out.loginFooter = await ev(`(()=>{const f=document.querySelector('.forgot'), b=document.querySelector('.back'); const r1=f.getBoundingClientRect(), r2=b.getBoundingClientRect(); return {forgotTop:Math.round(r1.top), forgotBottom:Math.round(r1.bottom), backTop:Math.round(r2.top), sameLine: Math.abs(r1.top-r2.top)<4}})()`);
await shot('/downloads/fix7-login-footer-after.png');

// 5 + 4. tenant admin nav: Workspaces gone, People scrolls
const seed = async (token) => { await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(700); await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`); };
await seed(admin);
await send('Page.navigate',{url:'http://localhost:4200/admin/dashboard'}); await sleep(3500);
out.navAdmin = await ev(`[...document.querySelectorAll('.rail__link')].map(a=>a.textContent.trim())`);
await shot('/downloads/fix5-nav-admin-after.png');
await ev(`[...document.querySelectorAll('.rail__link')].find(a=>a.textContent.trim()==='People')?.click()`); await sleep(2000);
out.scrollPeople = await ev(`(()=>({y:Math.round(window.scrollY), peopleTop:Math.round((document.getElementById('people')?.getBoundingClientRect().top)||-1), hash:location.hash}))()`);
await shot('/downloads/fix4-anchor-people-after.png');
await ev(`[...document.querySelectorAll('.rail__link')].find(a=>a.textContent.trim()==='Plan')?.click()`); await sleep(2000);
out.scrollPlan = await ev(`(()=>({y:Math.round(window.scrollY), planTop:Math.round((document.getElementById('plan')?.getBoundingClientRect().top)||-1)}))()`);

// 6. teams: create a team, then look at the field
await send('Page.navigate',{url:'http://localhost:4200/admin/teams'}); await sleep(3500);
await ev(`(()=>{const el=document.querySelector('#team-name input'); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(el,'Demo team two ' + Date.now()); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('blur')); return true})()`);
await sleep(300);
await ev(`[...document.querySelectorAll('.picker__toggle')][0]?.click()`); await sleep(400);
await ev(`[...document.querySelectorAll('.person')].find(p=>/Omar/.test(p.textContent))?.click()`); await sleep(200);
await ev(`[...document.querySelectorAll('button')].find(b=>/Make the team/.test(b.textContent))?.click()`); await sleep(2600);
out.teamsAfterCreate = await ev(`(()=>({notice:document.querySelector('.notice')?.textContent?.trim(), nameValue:document.querySelector('#team-name input')?.value, error:[...document.querySelectorAll('.field__error')].map(e=>e.textContent.trim()), invalid:document.querySelector('#team-name input')?.getAttribute('aria-invalid')}))()`);
await shot('/downloads/fix6-teams-after-create.png');
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();

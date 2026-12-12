import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9585;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const gets=[]; const puts=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.requestWillBeSent' && /\/api\/(admin|public)\//.test(m.params.request.url)) {
    const u=m.params.request.url.replace('http://localhost:5080','');
    if (m.params.request.method==='GET') gets.push({t:Date.now(), u}); else puts.push({m:m.params.request.method, u, body:(m.params.request.postData||'').slice(0,200)});
  }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,300)}; return r.result?.value; };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
const hdr = {Authorization:'Bearer '+admin,'X-Tenant':'enhance'};
const list = await (await fetch('http://127.0.0.1:5080/api/admin/properties?pageSize=5',{headers:hdr})).json();
const p0 = (list.items||list)[0];
const server = async () => { const j = await (await fetch('http://127.0.0.1:5080/api/admin/properties/'+p0.id,{headers:hdr})).json(); return {status:j.status, projectId:j.projectId, agentId:j.agentId}; };
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(500);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
const out = {unit:{id:p0.id, before: await server()}, probes:[]};
// exact run-1 sequence: change status, then project, then agent, all within a few ms
for (const delay of [0, 1500, 3000]) {
  await sleep(delay ? 0 : 0);
  gets.length=0; puts.length=0;
  await send('Page.navigate',{url:'http://localhost:4200/admin/properties/'+p0.id});
  await sleep(delay === 0 ? 900 : delay + 900);
  const probe = {delay, getsBeforeChange: gets.map(g=>g.u)};
  probe.before = await ev(`(()=>{const s=document.querySelector('#status'); return s?s.value:'no-select'})()`);
  probe.seq = await ev(`(async()=>{
    const s=document.querySelector('#status'); const pr=document.querySelector('#projectId'); const ag=document.querySelector('#agentId');
    if(!s||!pr||!ag) return 'missing';
    const target=[...s.options].map(o=>o.value).find(v=>v!=='${'{'}'}');
    s.value='available'; s.dispatchEvent(new Event('change',{bubbles:true}));
    const snap=[]; snap.push(['after-status', s.value]);
    const pv=[...pr.options].map(o=>o.value).find(v=>v); pr.value=pv; pr.dispatchEvent(new Event('change',{bubbles:true}));
    snap.push(['after-project', s.value]);
    const av=[...ag.options].map(o=>o.value).find(v=>v); ag.value=av; ag.dispatchEvent(new Event('change',{bubbles:true}));
    snap.push(['after-agent', s.value]);
    await new Promise(r=>setTimeout(r,700));
    snap.push(['after-700ms', document.querySelector('#status').value]);
    return {snap, pv, av};
  })()`);
  await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^\\s*save/i.test(x.textContent)); b?.click(); return !!b})()`);
  await sleep(3200);
  probe.puts = puts.map(p=>p.body.slice(0,160));
  probe.server = await server();
  probe.getsDuring = gets.map(g=>g.u);
  out.probes.push(probe);
}
console.log(JSON.stringify(out,null,1).slice(0,5000));
ws.close(); chrome.kill();

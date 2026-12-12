import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9581;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const puts=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.requestWillBeSent' && m.params.request.method==='PUT' && /\/api\/admin\/properties\//.test(m.params.request.url)) {
    let st=null; try { st=JSON.parse(m.params.request.postData).status; } catch {}
    puts.push(st);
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
const serverStatus = async () => (await (await fetch('http://127.0.0.1:5080/api/admin/properties/'+p0.id,{headers:hdr})).json()).status;
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(500);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
const open = async () => { await send('Page.navigate',{url:'http://localhost:4200/admin/properties/'+p0.id}); await sleep(4200); };
const state = () => ev(`(()=>{const s=document.querySelector('#status'); const b=document.querySelector('.banner'); return {dom:s?s.value:null, idx:s?s.selectedIndex:null, banner:b?b.textContent.trim().slice(0,40):null, formStatusUnknown:true}})()`);
const save = async () => { puts.length=0; await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^\\s*save/i.test(x.textContent)); b?.click(); return !!b})()`); await sleep(3200); return {put:puts.slice(), server: await serverStatus()}; };
const changeTo = (v, withInput) => ev(`(()=>{const s=document.querySelector('#status'); s.value=${JSON.stringify(v)}; ${withInput?"s.dispatchEvent(new Event('input',{bubbles:true}));":''} s.dispatchEvent(new Event('change',{bubbles:true})); return s.value})()`);
const out = {unit:{id:p0.id, serverStatus: await serverStatus()}, runs:[]};

await open();
out.initial = await state();
// get a "Saved." banner so that set() clearing it is visible
await save();
out.afterFirstSave = await state();

// A: change only, sample at three moments
for (const [label, value, withInput] of [
  ['A change-only draft->available','available',false],
  ['B input+change available->reserved','reserved',true],
  ['C change-only reserved->sold','sold',false],
  ['D change-only sold->draft','draft',false],
  ['E change-only draft->available (repeat)','available',false],
  ['F change-only available->offplan (repeat)','offplan',false],
]) {
  const row = {label};
  row.dispatch = await changeTo(value, withInput);
  row.t0 = await state();
  await sleep(120);
  row.t120 = await state();
  await sleep(700);
  row.t820 = await state();
  const s = await save();
  row.put = s.put; row.server = s.server;
  out.runs.push(row);
}
// G: change, then wait for a click elsewhere first
await open(); await save();
out.G_before = await state();
await changeTo('available', false);
out.G_t0 = await state();
await ev(`document.body.click()`); await sleep(600);
out.G_afterClick = await state();
out.G_save = await save();
// H: option element set via selectedIndex, like a keyboard pick
await open(); await save();
out.H_before = await state();
await ev(`(()=>{const s=document.querySelector('#status'); s.selectedIndex=[...s.options].findIndex(o=>o.value==='sold'); s.dispatchEvent(new Event('change',{bubbles:true})); return s.selectedIndex})()`);
out.H_t0 = await state();
await sleep(700); out.H_t820 = await state();
out.H_save = await save();
console.log(JSON.stringify(out,null,1).slice(0,6000));
ws.close(); chrome.kill();

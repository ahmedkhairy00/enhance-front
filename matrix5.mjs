import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9593;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const puts=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.requestWillBeSent' && m.params.request.method==='PUT' && /properties/.test(m.params.request.url)) { let st=null; try{st=JSON.parse(m.params.request.postData).status}catch{} puts.push(st); }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,200)}; return r.result?.value; };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
const hdr = {Authorization:'Bearer '+admin,'X-Tenant':'enhance'};
const list = await (await fetch('http://127.0.0.1:5080/api/admin/properties?pageSize=5',{headers:hdr})).json();
const p0 = (list.items||list)[0];
const serverStatus = async () => (await (await fetch('http://127.0.0.1:5080/api/admin/properties/'+p0.id,{headers:hdr})).json()).status;
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(500);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
const key = async (k) => { await send('Input.dispatchKeyEvent',{type:'keyDown', key:k, windowsVirtualKeyCode: k==='ArrowDown'?40:13, nativeVirtualKeyCode: k==='ArrowDown'?40:13}); await send('Input.dispatchKeyEvent',{type:'keyUp', key:k, windowsVirtualKeyCode: k==='ArrowDown'?40:13, nativeVirtualKeyCode: k==='ArrowDown'?40:13}); };
const out = {runs: []};
for (let run=0; run<3; run++) {
  puts.length=0;
  await send('Page.navigate',{url:'http://localhost:4200/admin/properties/'+p0.id}); await sleep(4500);
  const before = await ev(`document.querySelector('#status').value`);
  // real keyboard: focus the select and press ArrowDown once, which the browser turns into a value change + change event
  await ev(`(()=>{const s=document.querySelector('#status'); s.focus(); return document.activeElement===s})()`);
  await key('ArrowDown');
  await sleep(300);
  const afterKey = await ev(`document.querySelector('#status').value`);
  // then project and agent by the same real path
  await ev(`document.querySelector('#projectId').focus()`); await key('ArrowDown'); await sleep(200);
  await ev(`document.querySelector('#agentId').focus()`); await key('ArrowDown'); await sleep(300);
  const domNow = await ev(`(()=>({status:document.querySelector('#status').value, project:document.querySelector('#projectId').value, agent:document.querySelector('#agentId').value}))()`);
  await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^\\s*save/i.test(x.textContent)); b?.click(); return !!b})()`);
  await sleep(3200);
  out.runs.push({run, before, afterKey, domNow, put: puts.slice(), server: await serverStatus()});
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();

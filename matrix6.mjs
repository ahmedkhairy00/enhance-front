import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9601;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const gets=[]; const puts=[]; let t0=0;
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.responseReceived' && /\/api\/admin\/properties\/[0-9a-f-]{36}$/.test(m.params.response.url)) gets.push(Date.now()-t0);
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
// slow the API down so the unit arrives late, the way it does on a real connection
await send('Network.emulateNetworkConditions',{offline:false, latency:2500, downloadThroughput:200000, uploadThroughput:200000, connectionType:'cellular3g'});
const out = {unit:{id:p0.id, server: await serverStatus()}, runs: []};
for (let run=0; run<2; run++) {
  gets.length=0; puts.length=0; t0=Date.now();
  await send('Page.navigate',{url:'http://localhost:4200/admin/properties/'+p0.id});
  // as soon as the status select is on screen, change it, then watch it
  const trace = await ev(`(async()=>{
    const wait=async()=>{for(let i=0;i<600;i++){const s=document.querySelector('#status'); if(s) return s; await new Promise(r=>setTimeout(r,25));} return null;};
    const s=await wait();
    if(!s) return {err:'no select'};
    const log=[]; const read=()=>document.querySelector('#status')?document.querySelector('#status').value:null;
    s.value='available'; s.dispatchEvent(new Event('change',{bubbles:true}));
    log.push({t:0,v:read()});
    let last=read();
    for(let i=0;i<250;i++){
      await new Promise(r=>setTimeout(r,40));
      const v=read();
      if(v!==last){ log.push({t:(i+1)*40,v}); last=v; }
      if(log.length>3) break;
    }
    return {log, final:read()};
  })()`);
  await sleep(200);
  await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/save the unit/i.test(x.textContent)); b?.click(); return !!b})()`);
  await sleep(4000);
  out.runs.push({run, propertyGets: gets.slice(), trace, put: puts.slice(), server: await serverStatus()});
}
await send('Network.emulateNetworkConditions',{offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1, connectionType:'none'});
console.log(JSON.stringify(out,null,1).slice(0,4000));
ws.close(); chrome.kill();

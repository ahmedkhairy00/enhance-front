import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9697;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', async e => { const m=JSON.parse(e.data);
  if (m.method==='Fetch.requestPaused') {
    const { requestId, request } = m.params;
    if (/\/api\/admin\/leads/.test(request.url)) {
      const body = Buffer.from(JSON.stringify({items:[],page:1,pageSize:20,total:0,totalPages:0})).toString('base64');
      await send('Fetch.fulfillRequest',{requestId, responseCode:200, responseHeaders:[{name:'Content-Type',value:'application/json'}], body});
      return;
    }
    await send('Fetch.continueRequest',{requestId}); return;
  }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,250)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1000);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
await send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
await send('Page.navigate',{url:'http://localhost:4200/admin/backoffice#leads'}); await sleep(6000);
const out = {};
out.leads = await ev(`(()=>{const t=document.querySelector('#leads table'); if(!t) return 'no table'; return {rows:t.querySelectorAll('tbody tr').length, text:t.innerText.replace(/\\s+/g,' ').slice(0,220)}})()`);
await ev(`document.getElementById('leads')?.scrollIntoView({block:'start'})`); await sleep(500);
const r = await ev(`(()=>{const s=document.getElementById('leads'); const b=s.getBoundingClientRect(); return {x:0,y:Math.max(0,Math.round(b.y-8)),width:1440,height:Math.min(420,Math.round(b.height)+20)}})()`);
await shot('/downloads/copy-leads-empty.png');
console.log(JSON.stringify(out,null,1).slice(0,1200));
ws.close(); chrome.kill();

import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9685;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,1000','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,300)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1200);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
await send('Page.navigate',{url:'http://localhost:4200/admin/platform/page'}); await sleep(4500);
const pick = async (file) => { const doc = await send('DOM.getDocument',{depth:-1}); const node = await send('DOM.querySelector',{nodeId:doc.root.nodeId, selector:'.pp__import input[type=file]'}); await send('DOM.setFileInputFiles',{files:[file], nodeId:node.nodeId}); await sleep(1500); };
const clipPanel = async () => { await ev(`document.querySelector('.pp__import')?.scrollIntoView({block:'center'})`); await sleep(500); return ev(`(()=>{const p=document.querySelector('.pp__import'); const b=p.getBoundingClientRect(); return {x:Math.max(0,Math.round(b.x-10)), y:Math.max(0,Math.round(b.y+window.scrollY-10)), width:Math.round(b.width+20), height:Math.round(b.height+20)}})()`); };
const out = {};
// 1. put the full approved page back, and confirm it, so the removals are real
await pick('/tmp/approved.json');
out.fullPlan = await ev(`document.querySelector('.pp__import')?.innerText.replace(/\\s+/g,' ').slice(0,300)`);
await ev(`(()=>{const b=[...document.querySelectorAll('.pp__import button')].find(x=>/replace the page/i.test(x.textContent)); b?.click(); return !!b})()`);
await sleep(4000);
out.fullResult = await ev(`document.querySelector('.pp__import')?.innerText.replace(/\\s+/g,' ').slice(-140)`);
// 2. now a file that drops blocks: the warning must name them before anything happens
await pick('/tmp/import-subset.json');
out.subsetPlan = await ev(`document.querySelector('.pp__import')?.innerText.replace(/\\s+/g,' ').slice(-260)`);
await shot('/downloads/import-plan.png', await clipPanel());
// cancel leaves the page alone
await ev(`(()=>{const b=[...document.querySelectorAll('.pp__import button')].find(x=>/cancel/i.test(x.textContent)); b?.click(); return !!b})()`);
await sleep(600);
out.afterCancel = await ev(`document.querySelector('.pp__import')?.innerText.replace(/\\s+/g,' ').slice(-120)`);
out.pageKeys = await ev(`[...document.querySelectorAll('.pp__list button')].map(b=>b.textContent.trim().slice(0,14)).slice(0,8)`);
console.log(JSON.stringify(out,null,1).slice(0,2500));
ws.close(); chrome.kill();

import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9511;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:r.exceptionDetails.text}; return r.result?.value; };
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'https://enhance-front.vercel.app/'}); await sleep(9000);
const data = await ev(`(()=>{
  const out = [];
  const sections = [...document.querySelectorAll('section')];
  sections.forEach((s, i) => {
    const t = s.innerText.replace(/\\n{2,}/g,'\\n').trim();
    out.push({ i, cls: s.className.toString().slice(0,60), text: t.slice(0, 900) });
  });
  const slides = [...document.querySelectorAll('[class*=slide]')].map(x => x.className.toString().slice(0,40) + ' :: ' + x.innerText.replace(/\\s+/g,' ').trim().slice(0,160));
  return { title: document.title, h1: document.querySelector('h1')?.innerText, sections: out, slides: slides.slice(0,12), bodyLen: document.body.innerText.length };
})()`);
const shot = await send('Page.captureScreenshot',{format:'png'});
writeFileSync('/downloads/live-landing-1440.png', Buffer.from(shot.data,'base64'));
console.log(JSON.stringify(data,null,1));
ws.close(); chrome.kill();

import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9395;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,1200','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => (await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true})).result?.value;
const hero = () => ev(`(()=>{const i=document.querySelector('.gallery__hero');return i?{src:i.currentSrc||i.src,w:i.getBoundingClientRect().width,h:i.getBoundingClientRect().height,complete:i.complete,natural:i.naturalWidth}:null})()`);
const visit = async (slug) => { await send('Page.navigate',{url:`https://enhance-front.vercel.app/properties/${slug}`}); await sleep(3800); return hero(); };
for (const slug of ['hacienda-bay-chalet','waterway-apartment']) {
  const a = await visit(slug);
  const b = await visit(slug);
  console.log(slug, 'LOAD1', JSON.stringify(a));
  console.log(slug, 'LOAD2', JSON.stringify(b));
  console.log(slug, 'STABLE', JSON.stringify(a)===JSON.stringify(b));
}
await send('Page.navigate',{url:'https://enhance-front.vercel.app/properties/hacienda-bay-chalet'});
await sleep(4000);
const overflow = await ev(`[document.documentElement.scrollWidth, document.documentElement.clientWidth]`);
console.log('overflow 1440:', JSON.stringify(overflow));
const png = await send('Page.captureScreenshot',{format:'png'});
writeFileSync('/downloads/hacienda-hero-live.png', Buffer.from(png.data,'base64'));
ws.close(); chrome.kill();

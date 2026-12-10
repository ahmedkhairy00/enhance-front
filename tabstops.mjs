import { chromium } from 'playwright';
const b=await chromium.launch();
const p=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
await p.goto('http://localhost:4200/',{waitUntil:'networkidle'}); await p.waitForTimeout(600);
const r=await p.evaluate(()=>{
  const nested=[...document.querySelectorAll('a button, button a, a a')].map(e=>e.outerHTML.slice(0,90));
  const focusables=[...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')];
  const cta=focusables.filter(e=>/Start a free trial|Try free|Talk to us|ابدأ|تحدث/.test(e.textContent||'')).map(e=>e.tagName+':'+(e.textContent||'').replace(/\s+/g,' ').trim().slice(0,22));
  return {nestedCount:nested.length,nested:nested.slice(0,4),ctaStops:cta, total:focusables.length};
});
console.log(JSON.stringify(r,null,1));
// tab through and record the first 12 stops on the hero
await p.keyboard.press('Tab');
const seq=[];
for(let i=0;i<12;i++){ seq.push(await p.evaluate(()=>{const a=document.activeElement;return a.tagName+':'+(a.textContent||'').replace(/\s+/g,' ').trim().slice(0,18);})); await p.keyboard.press('Tab'); }
console.log('tab order:', seq.join(' | '));
await b.close();

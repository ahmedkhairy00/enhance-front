import { chromium } from 'playwright';
const b=await chromium.launch(); const p=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
await p.goto('http://localhost:4200/',{waitUntil:'networkidle'}); await p.waitForTimeout(800);
const r=await p.evaluate(()=>{
  try{
    const a=[...document.querySelectorAll('a')].find(e=>/Talk to us/.test(e.textContent||''));
    if(!a) return {none:true};
    const kid=a.firstElementChild;
    const out={html:a.outerHTML.slice(0,260), kid:kid?kid.tagName:null};
    if(kid){const cs=getComputedStyle(kid);out.kidClass=kid.className;out.display=cs.display;out.pad=cs.paddingInline;out.bg=cs.backgroundColor;out.minH=cs.minHeight;}
    return out;
  }catch(e){return {err:String(e)};}
});
console.log(JSON.stringify(r,null,1));
await b.close();

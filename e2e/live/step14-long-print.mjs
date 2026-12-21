import { chromium } from 'playwright';
const API='https://enahnce.runasp.net', VILLA='d83b2cfa-93d0-44cc-a953-c86b743dcf3d', SLUG='harness-live';
const j=async(p,o={})=>{const r=await fetch(API+p,o);const t=await r.text();let b=null;try{b=JSON.parse(t)}catch{};return{s:r.status,b,t};};
const tok=(await j('/api/auth/login',{method:'POST',headers:{'content-type':'application/json','x-tenant':SLUG},body:JSON.stringify({email:'harness-live@example.com',password:'Harness-Pass1'})})).b.token;
const H={authorization:'Bearer '+tok,'content-type':'application/json'};
// a long body so the printed contract runs to several pages: that is what #175 is about
const clause = 'The parties agree that clause {{reference}} applies and the seller {{sellerName}} warrants the unit {{unitTitle}} is free of encumbrance. ';
const body = 'Contract {{reference}}\n' + Array.from({length: 40}, (_, i) => `${i + 1}. ${clause}`).join('\n');
const tpl=await j('/api/admin/contracts/template',{method:'PUT',headers:H,body:JSON.stringify({type:'sale',languageCode:'en',body})});
console.log('long template ->',tpl.s);
const c=await j('/api/admin/contracts',{method:'POST',headers:H,body:JSON.stringify({type:'sale',propertyId:VILLA,sellerName:'Long Seller',buyerName:'Long Buyer',totalAmount:1000,currency:'EGP'})});
const id=c.b?.id;
const pdf=await fetch(`${API}/api/admin/contracts/${id}/pdf?lang=en`,{headers:{authorization:'Bearer '+tok}});
const bytes=Buffer.from(await pdf.arrayBuffer());
const fs=await import('node:fs/promises'); await fs.writeFile('/downloads/step14-long-en.pdf', bytes);
const pages=(await import('node:child_process')).execSync('pdftotext /downloads/step14-long-en.pdf - | awk \'BEGIN{RS="\\f"} END{print NR}\'').toString().trim();
console.log('long contract',id,'pdf',pdf.status,bytes.length,'bytes, pages',pages);
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844}});
await ctx.addInitScript(([t])=>localStorage.setItem('enhance.token',t),[tok]);
const p=await ctx.newPage();
await p.goto(`https://enhance-front.vercel.app/admin/contracts/${id}/print`,{waitUntil:'networkidle'}); await p.waitForTimeout(2500);
const m=await p.evaluate(()=>({scrollW:document.body.scrollWidth,inner:innerWidth,scrollH:document.documentElement.scrollHeight,
  pageMarks:[...document.querySelectorAll('*')].map(e=>e.textContent||'').join(' ').match(/\b\d+\s*\/\s*\d+\b/)?.[0] ?? null}));
await p.screenshot({path:'runs/step14-print-390-long.png'});
console.log('print at 390 (long):',JSON.stringify(m));
await b.close();

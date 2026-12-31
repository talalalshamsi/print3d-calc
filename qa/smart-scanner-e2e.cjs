// Actual application DOM; synthetic OCR replies, no browser/iPhone emulation.
// Run: JSDOM_PATH=/path/to/jsdom node qa/smart-scanner-e2e.cjs .
const {JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||'jsdom'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=process.argv[2]||'.',errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented: navigation/.test(e.message))errors.push(e.message)});
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script src="([^"]+)"><\/script>/g,(_,src)=>`<script>${fs.readFileSync(path.join(root,src),'utf8')}</script>`);
const dom=new JSDOM(html,{url:'https://talalalshamsi.github.io/print3d-calc/#stock',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.TextEncoder=TextEncoder;w.document.fonts={load:async()=>[]};w.navigator.canShare=()=>false;w.URL.createObjectURL=()=>'blob:fixture';w.URL.revokeObjectURL=()=>{};w.open=()=>{};
 w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get(_,k){return k==='measureText'?s=>({width:String(s).length*10}):()=>{}},set(){return true}});
}});
const w=dom.window,d=w.document,$=id=>d.getElementById(id),q=k=>d.querySelector('#sheetBody [data-o="'+k+'"]'),field=k=>d.querySelector('#sheetBody [name="'+k+'"]');
const stock=()=>JSON.parse(w.localStorage.getItem('p3dcalc_spools_v1')||'[]'),tick=()=>new Promise(r=>setTimeout(r,5));
const open=()=>{$('buyBtn').click();assert.ok(q('scanCamera'))}, close=()=>$('sheetX').click();
const select=(k='spoolGallery')=>{Object.defineProperty(q(k),'files',{value:[new w.File(['fixture'],'label.png',{type:'image/png'})],configurable:true});q(k).dispatchEvent(new w.Event('change'))};
const edit=(k,v)=>{field(k).value=v;field(k).dispatchEvent(new w.Event('input',{bubbles:true}))};
const label='Product Name\nHyper ABS\nColor White\nDiameter 1.75mm\nNW 1.0kg\nPrint Temp 230-270°C\nHyper-ABS5C526500239';
let pending=[], count=0;
w.IncSmartScanner.read=(f,opts)=>new Promise((resolve,reject)=>{pending.push({resolve,reject,opts})});
const next=t=>{pending.shift().resolve({text:t})};
const check=(condition,message)=>{assert.ok(condition,message);console.log('ok -',message);count++};
(async()=>{
 const initial=stock().length;open();select('spoolPhoto');
 check(q('ok').disabled&&stock().length===initial,'camera starts reading automatically; no stock change');
 next(label);await tick();
 check(field('mat').value==='ABS'&&field('color').value==='White'&&field('size').value==='1000','Hyper ABS fills actual stock fields without paste');
 check(/1.75/.test(q('spoolHint').textContent)&&/230–270/.test(q('spoolHint').textContent),'diameter and temperature suggestions displayed');
 check(stock().length===initial,'successful extraction does not save');
 q('ok').click();check(stock().length===initial+1&&stock().at(-1).mat==='ABS','explicit add stores one existing-format spool');
 open();edit('color','Black');edit('price','77');select();next('PLA Red Net Weight 500g 1.75mm');await tick();
 check(field('mat').value==='PLA'&&field('color').value==='Black'&&field('price').value==='77'&&field('size').value==='500','manual edits survive automatic extraction');
 close();open();select();const old=pending.shift();select();check(old.opts.signal.aborted,'re-selection cancels the old scan');next('PLA Red 1kg');await tick();old.resolve({text:label});await tick();check(field('color').value==='Red'&&field('mat').value==='PLA','late previous-image result cannot overwrite current form');
 select();const stale=pending.shift();close();open();stale.resolve({text:label});await tick();check(field('mat').value==='PLA'&&field('color').value==='','closed-sheet scan cannot fill reopened sheet');
 select();pending.shift().reject(new Error('fixture failure'));await tick();check(/تعذّرت القراءة/.test(q('spoolHint').textContent)&&field('size').value==='','failure clears suggestions and allows explicit manual completion');
 q('ok').click();check(stock().length===initial+1,'incomplete scan cannot save defaults');
 edit('mat','PLA');edit('color','Red');edit('size','1000');q('ok').click();check(stock().length===initial+2,'manual completion after failure can save once');
 open();select();next('PLA Red 1kg');await tick();select();next('ABS');await tick();check(field('mat').value==='ABS'&&field('color').value===''&&field('size').value==='','new partial scan does not retain old color/weight');
 q('ok').click();check(stock().length===initial+2,'new partial result cannot create stock');
 close();open();q('spoolText').value='EN-PLA Red 1kg';q('parseSpool').click();check(field('mat').value==='PLA'&&field('color').value==='Red','manual text fallback retained, no clipboard required');
 check(errors.length===0,'no unexpected DOM errors');console.log(count+'/'+count+' checks passed');dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});

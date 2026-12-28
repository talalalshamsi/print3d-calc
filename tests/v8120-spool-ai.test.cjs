// 8.12.0: spool label reading through the Worker (Claude vision).
// Runs the REAL block from app.js (from its comment marker to buySheet) with
// the REAL proDeviceCall, against a fake fetch. No network.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const css=fs.readFileSync(path.join(root,'styles.css'),'utf8');

const start=app.indexOf('/* قراءة ملصق البكرة بالذكاء الاصطناعي');
const end=app.indexOf('function buySheet');
assert.ok(start>0&&end>start,'AI block found');
const block=app.slice(start,end);
const callSrc=app.slice(app.indexOf('async function proDeviceCall('),app.indexOf('async function proDeviceLogin('));
const API='https://incira-orders-api.almazaji-ad.workers.dev';
const TOKEN='pd1.AAAAAAAAAAAAAAAA.'+'B'.repeat(43);
const GOOD={isSpoolLabel:true,material:'ABS',brand:null,product:'Hyper ABS',colorEn:'White',colorAr:'أبيض',netWeightG:1000,diameterMm:1.75,printTempMinC:230,printTempMaxC:270,confidence:{material:'high',color:'high',netWeight:'high',diameter:'high',printTemp:'high'}};
const res=(status,obj)=>({status,ok:status>=200&&status<300,json:async()=>obj});

function harness({token=TOKEN}={}){
  const calls=[];const state={token,ocr:0};
  const ctx={
    console,URL,setTimeout,clearTimeout,AbortController,Date,Math,Promise,JSON,Event:class{constructor(t){this.type=t}},
    WEB_SYNC_API_DEFAULT:API,
    proDeviceToken:()=>state.token,
    setProDeviceToken:v=>{state.token=v},
    spoolPhotoOCR:(file,body,hint)=>{state.ocr++;hint.ocrStarted=true},
  };
  vm.runInNewContext(callSrc+'\n'+block+'\n;this.__x={spoolAIEnabled,spoolAIRead,spoolApplyAI,spoolPhotoRead,spoolColorAr,spoolMatchMat,get spoolAIState(){return spoolAIState}};',ctx);
  const fetchFor=route=>async(url,o={})=>{calls.push({url,method:o.method||'GET',headers:o.headers||{},body:o.body?JSON.parse(o.body):undefined,signal:o.signal,credentials:o.credentials,redirect:o.redirect});return route(url,o)};
  return {x:ctx.__x,calls,state,fetchFor};
}
function form(){
  const els={};const marked=new Set();
  const mk=(k,v)=>{const ev=[];els[k]={value:v,dispatched:ev,dispatchEvent(e){ev.push(e.type)}}};
  mk('mat','PLA');mk('color','');mk('size','1000');mk('price','120');
  let updates=0,priceCalls=0;const touched=new Set();
  return {els,marked,touched,ctx:{g:k=>els[k],upd:()=>{updates++},mark:k=>marked.add(k),list:[{n:'PLA'},{n:'PETG'},{n:'ABS'},{n:'TPU'}],touched,priceAuto:()=>{priceCalls++;return true}},updates:()=>updates,priceCalls:()=>priceCalls};
}

test('status: no device key -> off, no network',async()=>{
  const h=harness({token:''});
  const f=h.fetchFor(()=>res(200,{ok:true,enabled:true}));
  assert.equal(await h.x.spoolAIEnabled(f),false);
  assert.equal(h.calls.length,0);
});
test('status: asks the Worker with the device key, caches 10 minutes',async()=>{
  const h=harness();
  const f=h.fetchFor(()=>res(200,{ok:true,enabled:true}));
  assert.equal(await h.x.spoolAIEnabled(f),true);
  assert.equal(await h.x.spoolAIEnabled(f),true);
  assert.equal(h.calls.length,1);
  assert.equal(h.calls[0].url,API+'/pro/label-read');
  assert.equal(h.calls[0].headers.Authorization,'Bearer '+TOKEN);
  assert.equal(h.calls[0].credentials,'omit');
});
test('status: Worker says off -> off; 401 signs the device out',async()=>{
  let h=harness();
  assert.equal(await h.x.spoolAIEnabled(h.fetchFor(()=>res(200,{ok:true,enabled:false}))),false);
  h=harness();
  assert.equal(await h.x.spoolAIEnabled(h.fetchFor(()=>res(401,{error:'unauthorized'}))),false);
  assert.equal(h.state.token,'');
});
test('read: posts the downscaled base64 once, 45 s timeout, returns fields',async()=>{
  const h=harness();
  const f=h.fetchFor(()=>res(200,{ok:true,fields:GOOD,model:'claude-opus-5-6'}));
  let asked=[];
  const r=await h.x.spoolAIRead({name:'IMG.jpg'},f,async(file,edge=1568,q=0.85)=>{asked.push([edge,q]);return '/9j/AAAA'});
  assert.equal(r.ok,true);assert.equal(r.fields.material,'ABS');
  assert.equal(h.calls.length,1);
  assert.equal(h.calls[0].method,'POST');
  assert.deepEqual(h.calls[0].body,{image:'/9j/AAAA'},'only the image is sent: no file name, no device data');
  assert.deepEqual(asked,[[1568,0.85]]);
  assert.match(callSrc,/timeout=12000/);assert.match(block,/timeout:45000/);
});
test('read: too-big image is shrunk again before sending, refused if still too big',async()=>{
  let h=harness();
  const big='A'.repeat(1400004);
  let sizes=[];
  let r=await h.x.spoolAIRead({},h.fetchFor(()=>res(200,{ok:true,fields:GOOD})),async(file,edge=1568)=>{sizes.push(edge);return edge===1568?big:'/9j/'});
  assert.equal(r.ok,true);assert.deepEqual(sizes,[1568,1024]);
  h=harness();
  r=await h.x.spoolAIRead({},h.fetchFor(()=>res(200,{})),async()=>big);
  assert.deepEqual([r.ok,r.reason,h.calls.length],[false,'too large',0]);
});
test('read: errors map to reasons; 503 marks the feature off',async()=>{
  const cases=[[503,{error:'disabled'},'disabled'],[429,{error:'limit'},'limit'],[502,{error:'credit'},'credit'],[422,{error:'unreadable'},'unreadable'],[500,null,'provider']];
  for(const [st,body,reason] of cases){
    const h=harness();
    const r=await h.x.spoolAIRead({},h.fetchFor(()=>res(st,body)),async()=>'/9j/');
    assert.deepEqual([r.ok,r.reason],[false,reason]);
    if(st===503)assert.equal(h.x.spoolAIState.enabled,false);
  }
  const h=harness();
  const r=await h.x.spoolAIRead({},h.fetchFor(()=>{throw new Error('offline')}),async()=>'/9j/');
  assert.deepEqual([r.ok,r.reason],[false,'connection']);
  const h2=harness();
  const r2=await h2.x.spoolAIRead({},h2.fetchFor(()=>res(200,{})),async()=>{throw new Error('decode')});
  assert.deepEqual([r2.ok,r2.reason,h2.calls.length],[false,'invalid image',0]);
});
test('apply: the label in the photo (Hyper ABS, white, 1 kg) fills and marks the fields',()=>{
  const h=harness();const fm=form();
  const msg=h.x.spoolApplyAI(GOOD,fm.ctx);
  assert.equal(fm.els.mat.value,'ABS');
  assert.equal(fm.els.mat.dispatched.length,0,'no synthetic events (they would count as the owner\'s edits)');
  assert.equal(fm.els.color.value,'أبيض');
  assert.equal(fm.els.size.value,'1000');
  assert.deepEqual([...fm.marked].sort(),['color','mat','price','size'],'suggested price is marked too');
  assert.equal(fm.priceCalls(),1);
  assert.ok(fm.updates()>=1);
  assert.match(msg,/عبّيت: المادة، اللون، الوزن/);
  assert.match(msg,/راجعها قبل الإضافة/);
  assert.match(msg,/Hyper ABS · 1\.75 مم · 230–270°م/);
  assert.doesNotMatch(msg,/انتبه/);
});
test('apply: low confidence is flagged; unknown material is left for the owner',()=>{
  const h=harness();const fm=form();
  const msg=h.x.spoolApplyAI({...GOOD,material:'PEEK',confidence:{...GOOD.confidence,color:'low',netWeight:'medium'}},fm.ctx);
  assert.equal(fm.els.mat.value,'PLA','material untouched');
  assert.ok(!fm.marked.has('mat'));
  assert.match(msg,/«PEEK» مب في قائمة موادك/);
  assert.match(msg,/انتبه: اللون، الوزن مب واضحة/);
});
test('apply: not a label -> nothing changes',()=>{
  const h=harness();const fm=form();
  const msg=h.x.spoolApplyAI({...GOOD,isSpoolLabel:false},fm.ctx);
  assert.deepEqual([fm.els.mat.value,fm.els.color.value,fm.els.size.value,fm.marked.size],['PLA','','1000',0]);
  assert.match(msg,/ما تبين ملصق بكرة/);
});
test('apply: nulls leave fields as they are; bad weight ignored',()=>{
  const h=harness();const fm=form();
  h.x.spoolApplyAI({...GOOD,material:null,colorAr:null,colorEn:null,netWeightG:-3},fm.ctx);
  assert.deepEqual([fm.els.mat.value,fm.els.color.value,fm.els.size.value,fm.marked.size],['PLA','','1000',0]);
});
test('colour and material matching',()=>{
  const h=harness();
  assert.equal(h.x.spoolColorAr({colorAr:null,colorEn:'Silk Gold'}),'ذهبي');
  assert.equal(h.x.spoolColorAr({colorAr:'White',colorEn:'White'}),'أبيض','Latin text in colorAr is not used as Arabic');
  assert.equal(h.x.spoolColorAr({colorAr:null,colorEn:'Galaxy Teal'}),'Galaxy Teal');
  const list=[{n:'PLA'},{n:'PLA+'},{n:'PETG'}];
  assert.equal(h.x.spoolMatchMat('pla+',list).n,'PLA+');
  assert.equal(h.x.spoolMatchMat('PETG',list).n,'PETG');
  assert.equal(h.x.spoolMatchMat('PLA-CF',[{n:'PLA'}]).n,'PLA');
  assert.equal(h.x.spoolMatchMat('ABS',list),null);
});
test('photo flow: off -> on-device OCR; failure -> OCR fallback with reason; success -> no OCR',async()=>{
  let h=harness();let hint={textContent:''};
  await h.x.spoolPhotoRead({},{},hint,form().ctx,h.fetchFor(()=>res(200,{ok:true,enabled:false})));
  assert.equal(h.state.ocr,1);
  assert.equal(h.calls.filter(c=>c.method==='POST').length,0,'no photo leaves the device while off');
  h=harness();hint={textContent:''};
  const f=h.fetchFor((url,o)=>o.method==='POST'?res(502,{error:'credit'}):res(200,{ok:true,enabled:true}));
  // spoolImageB64 needs a browser; this flow only checks the fallback.
  await h.x.spoolPhotoRead({},{},hint,form().ctx,f);
  assert.equal(h.state.ocr,1);
  assert.match(hint.textContent,/أقرأ الصورة على الجهاز بدالها/);
});
test('buySheet: texts say what really happens; nothing is added without the button',()=>{
  const b=app.slice(app.indexOf('function buySheet'),app.indexOf('/* Prefill for «فشلت الطبعة»'));
  assert.ok(!b.includes('يُقرأ من الصورة تلقائيًا'),'old claim removed');
  assert.ok(b.includes('نص الملصق (يتعبّى من الصورة، أو الصقه بنفسك)'));
  assert.ok(b.includes('وأنت تراجعها قبل الإضافة')&&b.includes('Live Text'));
  assert.ok(b.includes('spoolPhotoRead(f,body,hint,{g,upd,mark,list:mats,touched,priceAuto,isCurrent})'));
  const handler=b.slice(b.indexOf('photo.onchange'),b.indexOf("body.querySelector('[data-o=\"parseSpool\"]')"));
  assert.ok(!/spools\.push|saveStock|addLog/.test(handler),'photo handler saves nothing');
  assert.ok(!/spools\.push|saveStock|addLog/.test(block),'AI block saves nothing');
  assert.match(css,/\.in\.aiFilled\{/);
});
// ---- Review fixes (ChatGPT F03-F05, 28 Dec) ----
test('F04: a field the owner edited is never overwritten by a reading',()=>{
  const h=harness();const fm=form();
  fm.els.color.value='أبيض مطفي';fm.touched.add('color');
  fm.els.size.value='750';fm.touched.add('size');
  const msg=h.x.spoolApplyAI(GOOD,fm.ctx);
  assert.equal(fm.els.color.value,'أبيض مطفي');
  assert.equal(fm.els.size.value,'750');
  assert.equal(fm.els.mat.value,'ABS','untouched field still filled');
  assert.ok(!fm.marked.has('color')&&!fm.marked.has('size'));
  assert.match(msg,/خليت اللي عدّلته بنفسك: اللون، الوزن/);
});
test('F04: an answer for an older photo is dropped (AI and OCR paths)',async()=>{
  // AI: the read resolves after a newer photo was picked.
  const h=harness();const fm=form();let current=true;let release;
  const gate=new Promise(r=>release=r);
  const f=h.fetchFor(async(url,o)=>{if(o.method==='POST'){await gate;return res(200,{ok:true,fields:GOOD})}return res(200,{ok:true,enabled:true})});
  const hint={textContent:''};
  // spoolAIRead needs the browser resizer; give the block one through ctx.
  const ctxRun=vmCtx(h);
  const p=ctxRun.spoolPhotoRead({},{},hint,{...fm.ctx,isCurrent:()=>current},f);
  await new Promise(r=>setTimeout(r,5));
  current=false;release();await p;
  assert.deepEqual([fm.els.mat.value,fm.els.color.value,fm.marked.size,h.state.ocr],['PLA','',0,0],'late answer filled nothing');
  assert.equal(hint.textContent,'أقرأ الملصق بالذكاء الاصطناعي…');
  // OCR: the real spoolPhotoOCR drops a late result too.
  const ocrSrc=app.slice(app.indexOf('function spoolPhotoOCR('),app.indexOf('/* قراءة ملصق البكرة بالذكاء الاصطناعي'));
  let done;const ocrDone=new Promise(r=>done=r);
  const textArea={value:''};let clicks=0;
  const c2={spoolOCRRecognize:async()=>{setTimeout(done,0);return 'PLA 1kg Black'}};
  vm.runInNewContext(ocrSrc+';this.run=spoolPhotoOCR;',c2);
  const body={querySelector:s=>s.includes('spoolText')?textArea:{click:()=>clicks++}};
  c2.run({},body,{textContent:''},()=>false);
  await ocrDone;await new Promise(r=>setTimeout(r,5));
  assert.deepEqual([textArea.value,clicks],['',0]);
});
function vmCtx(h){
  // Same block, with a resizer that works in Node.
  const c={console,URL,setTimeout,clearTimeout,AbortController,Date,Math,Promise,JSON,WEB_SYNC_API_DEFAULT:API,proDeviceToken:()=>h.state.token,setProDeviceToken:v=>{h.state.token=v},spoolPhotoOCR:()=>{h.state.ocr++}};
  vm.runInNewContext(callSrc+'\n'+block.replace('async function spoolAIRead(file,fetchImpl,toB64=spoolImageB64){','async function spoolAIRead(file,fetchImpl,toB64=async()=>"/9j/AAAA"){')+';this.spoolPhotoRead=spoolPhotoRead;',c);
  return c;
}
test('F05: suggested price follows material x weight; a typed price is kept (real buySheet code)',()=>{
  const b=app.slice(app.indexOf('function buySheet'),app.indexOf('/* Prefill for «فشلت الطبعة»'));
  const src=b.match(/const priceAuto=\(\)=>\{.*?\};/)[0];
  const run=(fields,touched)=>{
    const g=k=>fields[k];
    const c={g,touched,matByName:n=>({ABS:{n:'ABS',p:120},PLA:{n:'PLA',p:90}})[n],num:(v,d)=>{const x=Number(v);return Number.isFinite(x)&&String(v).trim()!==''?x:d},fmt:(v,dp)=>Number(v).toFixed(dp)};
    vm.runInNewContext(src+';this.r=priceAuto();',c);return c.r;
  };
  // ChatGPT's case: ABS 120 AED/kg, label says 500 g -> 60, not 120 (which saved as 240/kg).
  let f={mat:{value:'ABS'},size:{value:'500'},price:{value:'120'}};
  assert.equal(run(f,new Set()),true);assert.equal(f.price.value,'60');
  // Per-kg reference saved by «إضافة للمخزون» stays 120.
  assert.equal(Number(f.price.value)/(Number(f.size.value)/1000),120);
  f={mat:{value:'ABS'},size:{value:'500'},price:{value:'75'}};
  assert.equal(run(f,new Set(['price'])),false);assert.equal(f.price.value,'75','typed price never replaced');
  // Order of fill (weight first or material first) gives the same price.
  f={mat:{value:'PLA'},size:{value:'250'},price:{value:'0'}};run(f,new Set());assert.equal(f.price.value,'23');
  // Wiring: material change, weight edit, AI fill and text extraction all use it; nothing else writes the price.
  assert.ok(b.includes('g("mat").addEventListener("change",()=>{priceAuto();upd()})'));
  assert.ok(b.includes('g("size").addEventListener("input",()=>{priceAuto();upd()})'));
  assert.ok(b.includes('priceAuto();upd();hint'),'text extraction recomputes the price');
  assert.equal((b.match(/g\("price"\)\.value=(?!=)/g)||[]).length,1,'only priceAuto writes the price');
});
test('text extraction also keeps fields the owner edited',()=>{
  const line=app.split('\n').find(l=>l.includes('parseSpool')&&l.includes('.onclick='));
  const button={};const fields={mat:{value:'PETG'},size:{value:'750'},color:{value:'أحمر'}};
  const body={querySelector:s=>s.includes('parseSpool')?button:{value:'PLA 1kg Black'}};
  let priced=0;
  vm.runInNewContext(line,{body,mats:[{n:'PLA'},{n:'PETG'}],g:k=>fields[k],upd:()=>{},hint:{},touched:new Set(['mat','size','color']),priceAuto:()=>{priced++}});
  button.onclick();
  assert.deepEqual([fields.mat.value,fields.size.value,fields.color.value,priced],['PETG','750','أحمر',1]);
});
test('F03: the line is in the sheet from the start (before any photo or status call); no extra step',()=>{
  const b=app.slice(app.indexOf('function buySheet'),app.indexOf('/* Prefill for «فشلت الطبعة»'));
  assert.match(block,/const SPOOL_AI_NOTE="إذا كانت القراءة بالذكاء الاصطناعي مفعّلة، صورة الملصق تنرسل لـ Claude \(شركة Anthropic\) عن طريق خادمك، وAnthropic ممكن تحتفظ فيها لين 30 يوم\.";/);
  assert.ok(b.includes('<p class="note" data-o="spoolAINote">${esc(SPOOL_AI_NOTE)}</p>'),'rendered in the sheet HTML itself');
  assert.ok(!/data-o="spoolAINote" hidden/.test(b)&&!/aiNote\.hidden/.test(b),'never hidden, never waits for a status call');
  assert.ok(!/confirm\(|ask\(|موافق/.test(block),'no per-photo question');
  assert.ok(!/وما تنحفظ هناك/.test(block),'old wording removed');
});
// F04 round 2: run the REAL buySheet with a fake DOM, close + reopen, pick
// photos, and resolve readings late.
function buyHarness(){
  const sheetSrc=app.slice(app.indexOf('let sheetClose=null;'),app.indexOf('$("sheetX").onclick=closeSheet;'));
  const buySrc=app.slice(app.indexOf('function buySheet'),app.indexOf('/* Prefill for «فشلت الطبعة»'));
  // Minimal elements: inputs by name, data-o nodes, .in boxes.
  function makeBody(){
    const nodes={};let html='';
    const box=()=>({cls:new Set(),classList:{add(c){this._s.add(c)},remove(c){this._s.delete(c)},contains(c){return this._s.has(c)},_s:null}});
    const el=(extra={})=>{const b=box();b.classList._s=b.cls;const l={};return Object.assign({value:'',hidden:false,textContent:'',files:[],_l:l,addEventListener(t,f){(l[t]=l[t]||[]).push(f)},fire(t){(l[t]||[]).forEach(f=>f({type:t}))},closest:()=>b.classList.contains?b:null,_box:b},extra)};
    const body={
      get innerHTML(){return html},
      set innerHTML(v){html=v;for(const k of Object.keys(nodes))delete nodes[k];if(!v)return;
        for(const n of ['mat','color','n','size','price'])nodes['name='+n]=el();
        const m=v.match(/<option selected>([^<]+)</);nodes['name=mat'].value=m?m[1]:'PLA';
        nodes['name=size'].value='1000';nodes['name=n'].value='1';nodes['name=price'].value=(v.match(/name="price"[^>]*value="([^"]*)"/)||[])[1]||'';
        for(const o of ['spoolPhoto','spoolPreview','spoolHint','spoolText','parseSpool','res','ok','spoolAINote'])nodes['o='+o]=el();
        nodes['o=spoolAINote'].textContent=(v.match(/data-o="spoolAINote">([^<]*)</)||[])[1]||'';
        for(const n of ['mat','color','size','price']){const b=nodes['name='+n]._box;nodes['name='+n].closest=()=>b;}
      },
      querySelector(sel){let m=sel.match(/name="([^"]+)"/);if(m)return nodes['name='+m[1]]||null;m=sel.match(/data-o="([^"]+)"/);if(m)return nodes['o='+m[1]]||null;return null},
      querySelectorAll(sel){return sel==='.aiFilled'?Object.values(nodes).filter(n=>n._box.cls.has('aiFilled')).map(n=>n._box):[]},
      isConnected:true,
    };
    return body;
  }
  const body=makeBody();
  const els={sheet:{hidden:true},sheetTitle:{textContent:''},sheetBody:body};
  const readers=[];const reads=[];
  const ctx={
    $:id=>els[id],matchMedia:()=>({matches:false}),
    mats:[{n:'PLA',p:120},{n:'ABS',p:90},{n:'PETG',p:95}],S:{cur:'درهم',emptyG:250},
    esc:v=>String(v),fmt:(v,dp)=>Number(v).toFixed(dp),num:(v,d)=>{const x=Number(v);return Number.isFinite(x)&&String(v).trim()!==''?x:d},
    matSelect:(name,sel)=>`<select name="${name}"><option selected>${sel}</option></select>`,
    SPOOL_AI_NOTE:'NOTE-TEXT',
    FileReader:class{readAsDataURL(f){readers.push(this);this.f=f}},
    spoolPhotoRead:(f,body,hint,c)=>{reads.push({f,c});},
    spools:[],shop:[],addLog(){},writeLS(){},saveStock(){},refreshAll(){},renderParts(){},renderMats(){},toast(){},uid:()=>'id',today:()=>'2026-12-28',
  };
  ctx.matByName=n=>ctx.mats.find(m=>m.n===n);
  vm.runInNewContext(sheetSrc+'\n'+buySrc+';this.buySheet=buySheet;this.closeSheet=closeSheet;',ctx);
  const pick=(name,size=1000)=>{const ph=body.querySelector('[data-o="spoolPhoto"]');ph.files=[{name,size}];ph.onchange();};
  return {ctx,body,readers,reads,pick,f:k=>body.querySelector(`[name="${k}"]`)};
}
test('F04: reply A after close + reopen does not touch the new sheet (his color and price stay)',()=>{
  const h=buyHarness();
  h.ctx.buySheet();h.pick('A.jpg');
  const a=h.reads[0];
  assert.equal(h.body.querySelector('[data-o="spoolAINote"]').textContent,'NOTE-TEXT','note shown at open');
  h.ctx.closeSheet();h.ctx.buySheet();
  h.f('color').value='أحمر';h.f('color').fire('input');h.f('price').value='77';h.f('price').fire('input');
  assert.equal(a.c.isCurrent(),false,'old reading is stale after close + reopen');
  // A stale preview is dropped too.
  h.readers[0].result='data:A';h.readers[0].onload();
  assert.notEqual(h.body.querySelector('[data-o="spoolPreview"]').src,'data:A');
  assert.deepEqual([h.f('color').value,h.f('price').value],['أحمر','77']);
});
test('F04: a newer pick, even one refused as too big, makes the older reading stale',()=>{
  const h=buyHarness();h.ctx.buySheet();
  h.pick('A.jpg');const a=h.reads[0];
  h.pick('B-huge.jpg',25*1024*1024);
  assert.equal(h.reads.length,1,'huge photo not read');
  assert.equal(a.c.isCurrent(),false,'A is stale once B was picked');
  h.readers[0].result='data:A';h.readers[0].onload();
  assert.notEqual(h.body.querySelector('[data-o="spoolPreview"]').src,'data:A','A preview not shown over B');
  h.pick('C.jpg');const c=h.reads[1];
  assert.equal(c.c.isCurrent(),true);
  h.readers[1].result='data:C';h.readers[1].onload();
  assert.equal(h.body.querySelector('[data-o="spoolPreview"]').src,'data:C');
});
test('version pins: 8.12.2 / sw v69',()=>{
  assert.match(app,/const APP_VERSION="8\.12\.2";/);
  assert.match(sw,/const VERSION = "v69";/);
});

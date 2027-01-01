// Execute the actual purchase-sheet callback and Apple Vision return path in a
// small event/DOM harness. OCR responses are synthetic; this is not an iPhone test.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const code=src.slice(src.indexOf('const SPOOL_VISION_SHORTCUT='),src.indexOf('/* Prefill for',src.indexOf('function buySheet(')));
function element(value=''){
  const events={};return {value,hidden:true,disabled:false,open:false,files:[],options:[{value:'PLA'},{value:'ABS'}],classList:{add(){},remove(){}},addEventListener(k,f){(events[k]??=[]).push(f)},emit(k){for(const f of events[k]||[])f()},closest(){return this},prepend(o){this.options.unshift(o)},removeAttribute(){},focus(){},click(){this.onclick?.()}};
}
function setup(){
  const fields=Object.fromEntries(Object.entries({mat:'PLA',color:'',brand:'',n:'1',size:'1000',price:'120'}).map(([k,v])=>[k,element(v)]));
  const controls=Object.fromEntries(['res','ok','spoolText','spoolHint','spoolPreview','spoolProgress','spoolPhoto','spoolGallery','scanCamera','scanGallery','parseSpool','pasteSpool','visionLaunch','spoolTextDetails'].map(k=>[k,element()]));
  const mats=[{n:'PLA',p:120},{n:'ABS',p:90}],spools=[],pending=[],messages=[];let close=()=>{},clipboard=async()=>'',href='https://example.test/#stock';
  const location={get href(){return href},set href(v){href=v},hash:'#stock'};
  const body={querySelector:s=>{const m=s.match(/\[name="(.*?)"\]/);if(m)return fields[m[1]];return controls[s.match(/\[data-o="(.*?)"\]/)[1]]}};
  const ctx={URL:Object.assign(class extends URL {},{createObjectURL:()=> 'blob:fixture',revokeObjectURL(){}}),Date,AbortController,Uint8Array,
    crypto:{getRandomValues:a=>{a.fill(17);return a}},location,history:{replaceState(_a,_b,h){location.hash=h}},
    navigator:{clipboard:{readText:()=>clipboard()}},document:{createElement:()=>({value:'',textContent:''}),addEventListener(){},removeEventListener(){},visibilityState:'visible'},
    storageBlocked:false,IncSpoolLabel:require('../spool-label.js'),IncSmartScanner:{read(_f,opts){return new Promise((resolve,reject)=>pending.push({opts,resolve,reject}))}},
    matByName:n=>mats.find(m=>m.n===n),mats,spools,shop:[],S:{cur:'AED',emptyG:250},K:{mats:'m',shop:'s'},num:(v,d=0)=>v===''?d:(Number.isFinite(+v)?+v:d),fmt:(v,d)=>Number(v).toFixed(d),esc:String,matSelect:()=>'',loadScript:()=>{},sheet:(_title,_html,cb)=>{close=cb(body)},
    uid:()=>String(spools.length+1),today:()=> '2026-12-30',addLog(){},writeLS(){},saveStock(){},closeSheet:()=>close(),refreshAll(){},renderParts(){},renderMats(){},toast:m=>messages.push(m),route(){},$:()=>({hidden:false})};
  vm.createContext(ctx);vm.runInContext(code+';this.openSheet=buySheet;this.pendingVision=()=>spoolVisionPending;',ctx);ctx.openSheet();
  const image=()=>{controls.spoolGallery.files=[{size:1000}];controls.spoolGallery.onchange()};
  const edit=(k,v)=>{fields[k].value=v;fields[k].emit('input')};
  const vision=()=>{controls.visionLaunch.click();return ctx.pendingVision().nonce};
  const ret=(nonce,text)=>ctx.spoolVisionReturn('#vision/'+nonce+'/'+encodeURIComponent(text));
  return {fields,controls,pending,spools,image,edit,vision,ret,close:()=>close(),setClipboard:f=>clipboard=f,ctx};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('direct scanner success keeps manual edits; explicit save once',async()=>{
  const h=setup();h.edit('color','Black');h.image();assert.equal(h.controls.ok.disabled,true);
  assert.equal(h.spools.length,0);h.pending.shift().resolve({text:'PLA Red 500g'});await tick();
  assert.equal(h.fields.mat.value,'PLA');assert.equal(h.fields.color.value,'Black');assert.equal(h.fields.size.value,'500');assert.equal(h.fields.price.value,'60');assert.equal(h.spools.length,0);
  h.controls.ok.click();h.controls.ok.click();assert.equal(h.spools.length,1);assert.equal(h.spools[0].left,500);
});
test('new camera/gallery read invalidates Apple Vision nonce; late return cannot overwrite',async()=>{
  const h=setup(),nonce=h.vision();h.image();assert.equal(h.ctx.pendingVision(),null);
  h.ret(nonce,'ABS White 1kg');h.pending.shift().resolve({text:'PLA Red 1kg'});await tick();
  assert.equal(h.fields.mat.value,'PLA');assert.equal(h.fields.color.value,'Red');assert.equal(h.spools.length,0);
});
test('shortcut aborts pending local recognition; matching return is single-use',async()=>{
  const h=setup();h.image();const previous=h.pending.shift();const nonce=h.vision();assert.equal(previous.opts.signal.aborted,true);
  h.ret(nonce,'ABS White 500g');previous.resolve({text:'PLA Red 1kg'});await tick();
  assert.equal(h.fields.mat.value,'ABS');assert.equal(h.fields.size.value,'500');assert.equal(h.fields.price.value,'45');assert.equal(h.ctx.pendingVision(),null);
  h.ret(nonce,'PLA Red 1kg');assert.equal(h.fields.mat.value,'ABS');assert.equal(h.spools.length,0);
});
test('late clipboard response cannot override newer photo',async()=>{
  const h=setup();let resolve;h.setClipboard(()=>new Promise(r=>resolve=r));h.controls.pasteSpool.click();h.image();
  h.pending.shift().resolve({text:'PLA Red 1000g'});await tick();resolve('ABS White 500g');await tick();
  assert.equal(h.fields.mat.value,'PLA');assert.equal(h.fields.color.value,'Red');assert.equal(h.spools.length,0);
});
test('partial scan clears previous guesses, blocks implicit save and permits explicit correction',async()=>{
  const h=setup();h.image();h.pending.shift().resolve({text:'PLA Red 1kg'});await tick();h.image();h.pending.shift().resolve({text:'ABS'});await tick();
  assert.equal(h.fields.mat.value,'ABS');assert.equal(h.fields.color.value,'');assert.equal(h.fields.size.value,'');h.controls.ok.click();assert.equal(h.spools.length,0);
  h.edit('size','500');h.edit('color','White');h.controls.ok.click();assert.equal(h.spools.length,1);
});
test('closing purchase sheet aborts recognition and invalidates pending vision',async()=>{
  const h=setup();h.image();const p=h.pending.shift();h.close();assert.equal(p.opts.signal.aborted,true);p.resolve({text:'ABS White 1kg'});await tick();assert.equal(h.fields.mat.value,'');assert.equal(h.spools.length,0);
  const v=setup(),nonce=v.vision();v.close();assert.equal(v.ctx.pendingVision(),null);v.ret(nonce,'ABS White 1kg');assert.equal(v.fields.mat.value,'PLA');assert.equal(v.spools.length,0);
});

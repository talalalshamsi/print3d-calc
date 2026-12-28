const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
// Same harness pattern as v84: run the real parseSpool onclick line in a VM.
function parse(t){
 const line=source.split('\n').find(l=>l.includes('parseSpool')&&l.includes('.onclick='));
 assert.ok(line);
 const fields={mat:{value:''},size:{value:'1000'},color:{value:''}};
 const button={},hint={};
 const body={querySelector:s=>s.includes('parseSpool')?button:{value:t}};
 vm.runInNewContext(line,{body,mats:[{n:'PLA'},{n:'PETG'}],g:k=>fields[k],upd:()=>{},hint,touched:new Set(),priceAuto:()=>false});
 button.onclick();
 return {fields,hint:hint.textContent};
}
const EMPTY_HINT='الصورة وحدها ما تكفي — انسخ نص الملصق من الصورة عبر Live Text والصقه هنا أولًا، بعدها اضغط استخراج';
test('empty label text gets the specific Live Text hint, not the generic failure',()=>{
 const r=parse('');
 assert.equal(r.hint,EMPTY_HINT);
 assert.ok(!/لم يتم التعرف/.test(r.hint));
 assert.equal(r.fields.mat.value,'');
});
test('whitespace-only label text gets the specific hint too',()=>{
 assert.equal(parse('   \n ').hint,EMPTY_HINT);
});
test('brand-prefixed material EN-PLA resolves to PLA',()=>{
 const r=parse('EN-PLA Red Net Weight 1000g');
 assert.equal(r.fields.mat.value,'PLA');
 assert.equal(r.fields.size.value,'1000');
 assert.equal(r.fields.color.value,'Red');
 assert.equal(parse('EN-PLA').fields.mat.value,'PLA');
});
test('grams spelled out is accepted as grams',()=>{
 const r=parse('PLA 500grams White');
 assert.equal(r.fields.size.value,'500');
 assert.equal(r.fields.color.value,'White');
 assert.equal(parse('PLA 250 gram').fields.size.value,'250');
});
test('extraction hint reports only what was extracted — no market-price clause',()=>{
 const r=parse('PLA 1kg Black');
 assert.equal(r.hint,'تم اقتراح: المادة، الوزن، اللون');
 assert.ok(!/سوق/.test(r.hint));
 assert.ok(!/سعر الشراء الفعلي/.test(r.hint));
});
test('textarea placeholder reads as an instruction, not as entered data',()=>{
 assert.ok(source.includes('placeholder="الصق نص الملصق هنا (مثال: PLA 1kg Black)"'));
 assert.ok(!source.includes('placeholder="PLA 1kg Black"'));
});
// Group 4: the buySheet save handler must store the entered price as the
// purchase price — including when it equals the material's suggested price.
function saveFlow(){
 const seg=source.slice(source.indexOf('function buySheet'),source.indexOf('function failSheet'));
 const m=seg.match(/body\.querySelector\('\[data-o="ok"\]'\)\.onclick=\(\)=>\{[\s\S]*?\n    \};/);
 assert.ok(m,'buySheet ok handler found');
 const fields={mat:{value:'PLA'},n:{value:'1'},size:{value:'1000'},price:{value:'120'},color:{value:'Black'}};
 const mats=[{n:'PLA',p:120}]; // 120 = the suggested per-kg price, prefilled in the sheet
 const spools=[],toasts=[],btn={};
 const ctx={body:{querySelector:()=>btn},g:k=>fields[k],matByName:n=>mats.find(x=>x.n===n),mats,
  num:(v,d=0)=>{const x=parseFloat(String(v).replace(',','.'));return isFinite(x)?x:d},
  spools,uid:()=>'t1',S:{emptyG:250,cur:'درهم'},today:()=>'2026-12-27',addLog:()=>{},
  fmt:v=>String(v),shop:[],writeLS:()=>{},K:{mats:'m',shop:'s'},
  saveStock:()=>{},closeSheet:()=>{},refreshAll:()=>{},renderParts:()=>{},renderMats:()=>{},
  toast:t=>toasts.push(t)};
 vm.runInNewContext(m[0],ctx);
 btn.onclick();
 return {spools,toasts};
}
test('saving at the suggested price stores it as-is, with no market warning anywhere',()=>{
 const r=parse('PLA 1kg Black'); // the real flow: extract first, then save
 assert.ok(!/سوق/.test(r.hint),r.hint);
 const s=saveFlow();
 assert.equal(s.spools.length,1);
 assert.equal(s.spools[0].price,120);
 assert.equal(s.spools[0].mat,'PLA');
 assert.match(s.toasts[0],/انضافت/);
 assert.ok(!/سوق/.test(s.toasts[0]));
});

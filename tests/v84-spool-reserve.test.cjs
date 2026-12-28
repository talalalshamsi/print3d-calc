const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
// 8.11.8: the parser moved to spool-label.js; run it through the real app wiring.
const H=require('./spool-label-harness.cjs');
function parse(t){const r=H.parse(t);return {fields:r.fields,hint:r.hint}}
test('net weight wins over gross weight',()=>{
 const r=parse('PETG Net weight: 750g Gross weight: 1kg Black');
 assert.equal(r.fields.size.value,'750');assert.equal(r.fields.mat.value,'PETG');assert.equal(r.fields.color.value,'Black');
});
test('ambiguous weights are not applied',()=>{
 const r=parse('PLA 500g 750g');
 assert.equal(r.fields.size.value,'1000');assert.match(r.hint,/الوزن غير واضح/);
});
test('gross-only weight is not applied',()=>{
 const r=parse('PLA Gross weight: 750g');
 assert.equal(r.fields.size.value,'1000');assert.match(r.hint,/الوزن غير واضح/);
});
test('single decimal kg weight is converted',()=>assert.equal(parse('PLA 0,75kg').fields.size.value,'750'));
test('failure reserve uses inverse yield and caps at 90%',()=>{
 const line=source.split('\n').find(l=>l.startsWith('const failBuf='));
 assert.ok(line);
 for(const [fail,expected] of [[0,250],[10,250/0.9],[90,2500],[100,2500]]){
 const result=vm.runInNewContext(line+'\n250*failBuf()', {S:{fail},num:Number});
 assert.ok(Math.abs(result-expected)<1e-8);
 }
});

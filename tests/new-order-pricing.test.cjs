const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const defaults=app.indexOf("const QUOTE_DEFAULTS=");
const block=app.slice(defaults>=0?defaults:app.indexOf("function newDraft()"),app.indexOf("const matMin="));
const compute=app.slice(app.indexOf("function compute("),app.indexOf("/* ============ filament need vs stock"));
assert.ok(block.includes("function newDraft"));
function setup(previous){
  const sandbox={draft:previous,printers:[{id:"p1",name:"Primary",watt:0,price:0,life:1,maint:0},{id:"p2",name:"Secondary",watt:0,price:0,life:1,maint:0}],mats:[{n:"PLA",p:100,d:1.24}],newPart:()=>({name:"",mat:0,w:"",h:"",qty:1}),S:{kwh:0,labRate:0,fail:0,round:0,minOrder:0,q1:0,q2:0,q3:0,rushPct:0,cur:"AED"},num:(v,f=0)=>{const n=parseFloat(v);return Number.isFinite(n)&&n>=0?n:f},daysTo:()=>null,fmt:String};
  vm.createContext(sandbox);vm.runInContext(block+"\n"+compute+"\nthis.fresh=newDraft;this.price=compute;",sandbox);return sandbox;
}
test("fresh order uses the established 20 min / 5 AED / 60% defaults",()=>{
  const s=setup(null),d=s.fresh();assert.equal(d.labMin,"20");assert.equal(d.extra,"5");assert.equal(d.margin,"60");
});
test("new customer order after inventory printing does not inherit zero margin or extras",()=>{
  const prev={printer:"p2",margin:"0",extra:"0",labMin:"99",name:"مخزون",editId:"stock",disc:90,custom:true,noRush:true};
  const s=setup(prev),d=s.fresh();
  assert.equal(d.margin,"60");assert.equal(d.extra,"5");assert.equal(d.labMin,"20");assert.equal(d.printer,"p2");
  assert.equal(d.editId,"");assert.equal(d.name,"");assert.equal(d.disc,undefined);assert.equal(d.custom,undefined);assert.equal(d.noRush,undefined);
  d.parts[0].w="100";d.parts[0].h="1";
  assert.equal(s.price(d).totalCost,15);assert.equal(s.price(d).total,24);
  assert.equal(prev.margin,"0");assert.equal(prev.extra,"0");
});
test("new order does not inherit pricing of an edited or custom-margin order",()=>{
  for(const previous of [{margin:"300",extra:"50",labMin:"90"},{margin:"10",extra:"0",labMin:"0"}]){
    const d=setup(previous).fresh();assert.equal(d.margin,"60");assert.equal(d.extra,"5");assert.equal(d.labMin,"20");
  }
});
test("deleted printer falls back to primary, valid selected printer is retained",()=>{
  assert.equal(setup({printer:"deleted"}).fresh().printer,"p1");
  assert.equal(setup({printer:"p2"}).fresh().printer,"p2");
});
test("a new order does not share parts or carry private draft fields",()=>{
  const last={printer:"p1",parts:[{name:"old"}],phone:"synthetic",paid:"12",due:"2026-12-20"};
  const d=setup(last).fresh();assert.equal(d.parts.length,1);assert.equal(d.parts[0].name,"");assert.equal(d.phone,"");assert.equal(d.paid,"");assert.equal(d.due,"");
});

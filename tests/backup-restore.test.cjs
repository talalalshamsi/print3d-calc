const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const block=app.slice(app.indexOf("/* BEGIN BACKUP SAFETY HELPERS */"),app.indexOf('\n$("reset").onclick='));
assert.ok(block.includes("function applyImportedBackup"));
function setup(){
  const keys=["set","mats","prn","spl","logo","draft","jobs","log","shop","prod","exp","inv","pro","audit"];
  const elements={};
  const values=new Map();
  const storage={failKey:null,getItem:k=>values.has(k)?values.get(k):null,setItem(k,v){if(k===this.failKey){this.failKey=null;throw new Error("simulated quota failure")}values.set(k,v)},removeItem:k=>values.delete(k)};
  const state={S:{emptyG:250,cur:"AED"},mats:[{n:"PLA",d:1.24,p:100}],printers:[{id:"p",name:"Test"}],spools:[{id:"s1",mat:"PLA",left:100}],logo:"",draft:{printer:"p",parts:[]},jobs:[],log:[],shop:[],prods:[],exps:[],invs:[],pro:{users:[],cur:"",tasks:[]},audit:[]};
  const buttons=Object.fromEntries(["save","cancel","apply"].map(x=>[x,{disabled:false,onclick:null}]));
  const events=[];
  const sandbox={isRecord:v=>v!==null&&typeof v==="object"&&!Array.isArray(v),IncOwnerCore:require("../owner-core.js"),allowed:()=>true,PRO:require("../pro.js"),storageBlocked:false,blockStorage(){sandbox.storageBlocked=true;events.push(["blocked"])},...JSON.parse(JSON.stringify(state)),SET_DEF:JSON.parse(JSON.stringify(state.S)),K:Object.fromEntries(keys.map(k=>[k,k])),localStorage:storage,clone:x=>JSON.parse(JSON.stringify(x)),num:(x,def=0)=>Number.isFinite(parseFloat(x))&&parseFloat(x)>=0?parseFloat(x):def,today:()=>"2026-01-01",EXP_CATS:[],migrateJob:()=>{},esc:x=>String(x).replace(/</g,"&lt;"),fillSettings(){},fillTop(){},renderParts(){},recalc(){},refreshAll(){},toast:(x)=>events.push(["toast",x]),closeSheet:()=>events.push(["close"]),sheet:(title,html,mount)=>{events.push(["sheet",title,html]);mount({querySelector(selector){return buttons[selector.match(/data-o="([^"]+)"/)[1]]}})},$:(id)=>elements[id]??(elements[id]={addEventListener(type,fn){this.listener=fn},click(){events.push(["click",id])}})};
  vm.createContext(sandbox);
  vm.runInContext(block+"\nthis.inspect=inspectBackup;this.commit=commitBackupStorage;this.apply=applyImportedBackup;this.capture=captureBackupState;this.inventoryConflict=backupInventoryConflict;",sandbox);
  const map={set:"S",mats:"mats",prn:"printers",spl:"spools",logo:"logo",draft:"draft",jobs:"jobs",log:"log",shop:"shop",prod:"prods",exp:"exps",inv:"invs",pro:"pro",audit:"audit"};
  for(const [k,v] of Object.entries(map))storage.setItem(k,JSON.stringify(state[v]));
  return {sandbox,storage,values,events,buttons,elements,state};
}
const fixture=()=>({app:"print3d-calc",v:6,S:{emptyG:200},mats:[{n:"PLA",d:1.24,p:85}],printers:[{id:"p2",name:"New printer"}],spools:[{id:"s2",mat:"PLA",left:750}],jobs:[{id:"j",R:{total:10},date:"2026-01-01"}],exps:[],invs:[]});
const snap=x=>JSON.stringify(x.sandbox.capture());
const stored=x=>JSON.stringify([...x.values.entries()].sort());
const choose=async(x,data)=>x.elements.impFile.listener({target:{files:[{name:"synthetic.json",text:async()=>JSON.stringify(data)}],value:"x"}});

test("valid current backup describes replacement and merging",()=>{const x=setup();const s=x.sandbox.inspect(fixture());assert.equal(s.version,6);assert.ok(s.replaces.includes("البكرات (1)"));assert.ok(s.merges.includes("الطلبات (1)"))});
test("legacy settings backup remains supported",()=>{const x=setup();assert.ok(x.sandbox.inspect({app:"print3d-calc",v:3,settings:{cur:"AED"}}).replaces.includes("الإعدادات"))});
test("invalid application, future format, null record and empty materials are rejected",()=>{const x=setup();for(const d of [{app:"other"},{app:"print3d-calc",v:8,spools:[]},{app:"print3d-calc",v:6,spools:[null]},{app:"print3d-calc",v:6,mats:[]},{app:"print3d-calc",v:6}])assert.throws(()=>x.sandbox.inspect(d))});
test("choosing a file only previews it; cancelling changes neither state nor storage",async()=>{const x=setup();const a=snap(x),b=stored(x);await choose(x,fixture());assert.equal(x.events[0][0],"sheet");assert.equal(snap(x),a);assert.equal(stored(x),b);x.buttons.cancel.onclick();assert.equal(snap(x),a);assert.equal(stored(x),b)});
test("invalid input does not open preview or change storage",async()=>{const x=setup();const a=snap(x),b=stored(x);await choose(x,{app:"wrong"});assert.equal(x.events[0][0],"toast");assert.equal(snap(x),a);assert.equal(stored(x),b)});
test("confirm replaces intended data and merges jobs; re-import does not duplicate",async()=>{const x=setup();await choose(x,fixture());x.buttons.apply.onclick();assert.equal(x.sandbox.spools[0].id,"s2");assert.equal(x.sandbox.jobs.length,1);assert.equal(x.sandbox.draft.printer,"p2");assert.equal(JSON.parse(x.storage.getItem("spl"))[0].id,"s2");assert.equal(x.sandbox.apply(fixture()),0);assert.equal(x.sandbox.jobs.length,1)});
test("older stock snapshot is rejected when a newer consumed order would survive the merge",async()=>{
  const x=setup(),current={id:"newer-job",name:"Delivered order",st:"done",used:true,ded:[{id:"s1",g:120}],R:{total:60},date:"2026-01-02"};
  x.sandbox.jobs.push(current);x.storage.setItem("jobs",JSON.stringify(x.sandbox.jobs));
  const d=fixture(),a=snap(x),b=stored(x);
  await choose(x,d);
  assert.equal(x.events.at(-1)[0],"toast");
  assert.match(x.events.at(-1)[1],/لا يمكن استعادة مخزون أقدم/);
  assert.equal(snap(x),a);assert.equal(stored(x),b);
  assert.throws(()=>x.sandbox.apply(d),/لا يمكن استعادة مخزون أقدم/);
});
test("matching inventory footprint permits a consistent snapshot restore",()=>{
  const x=setup(),current={id:"same-job",name:"Same order",st:"done",used:true,ded:[{id:"s1",g:20}],R:{total:60},date:"2026-01-02"};
  x.sandbox.jobs.push(current);
  const d=fixture();d.spools=JSON.parse(JSON.stringify(x.sandbox.spools));d.log=[];d.jobs=[JSON.parse(JSON.stringify(current))];
  assert.equal(x.sandbox.inventoryConflict(d),null);
  assert.doesNotThrow(()=>x.sandbox.apply(d));
});
test("matching used order cannot hide an older full spool snapshot",()=>{
  const x=setup(),current={id:"same-job",name:"Delivered",st:"done",used:true,ded:[{id:"s1",g:20}],R:{total:60},date:"2026-01-02"};
  x.sandbox.jobs.push(current);
  const d=fixture();d.jobs=[JSON.parse(JSON.stringify(current))];d.spools=[{id:"s1",mat:"PLA",left:120}];d.log=[];
  assert.equal(x.sandbox.inventoryConflict(d).name,"المخزون الحالي");
  assert.throws(()=>x.sandbox.apply(d),/لا يمكن استعادة مخزون أقدم/);
});
test("legacy backup cannot replace a newer inventory movement log",()=>{
  const x=setup(),current={id:"same-job",name:"Printing",st:"printing",used:true,ded:[{id:"s1",g:20}],R:{total:60},date:"2026-01-02"};
  x.sandbox.jobs.push(current);x.sandbox.log.push({id:"move",type:"use",spool:"s1",g:20,job:"same-job"});
  const d={app:"print3d-calc",v:3,settings:{cur:"AED"},jobs:[JSON.parse(JSON.stringify(current))],log:[]};
  assert.equal(x.sandbox.inventoryConflict(d).name,"سجل المخزون الحالي");
  assert.throws(()=>x.sandbox.apply(d),/لا يمكن استعادة مخزون أقدم/);
});
test("status-only lifecycle progress is safe when stock deductions and snapshots match",()=>{
  const x=setup(),current={id:"same-job",name:"Delivered",st:"done",used:true,ded:[{id:"s1",g:20}],R:{total:60},date:"2026-01-02"};
  x.sandbox.jobs.push(current);
  const saved={...JSON.parse(JSON.stringify(current)),st:"printing"};
  const d=fixture();d.spools=JSON.parse(JSON.stringify(x.sandbox.spools));d.log=[];d.jobs=[saved];
  assert.equal(x.sandbox.inventoryConflict(d),null);
});
test("consumed backup order cannot reference a spool absent from its snapshot",()=>{
  const x=setup(),saved={id:"saved-job",name:"Broken",st:"done",used:true,ded:[{id:"missing",g:20}],R:{total:60},date:"2026-01-02"};
  const d=fixture();d.jobs=[saved];
  assert.equal(x.sandbox.inventoryConflict(d),saved);
  assert.throws(()=>x.sandbox.apply(d),/لا يمكن استعادة مخزون أقدم/);
});
test("failed storage write rolls back every previously changed key and memory",()=>{const x=setup();const a=snap(x),b=stored(x);x.storage.failKey="spl";assert.throws(()=>x.sandbox.apply(fixture()));assert.equal(snap(x),a);assert.equal(stored(x),b)});
test("rendering failure after storage commit restores prior storage and memory",()=>{const x=setup();const a=snap(x),b=stored(x);x.sandbox.refreshAll=()=>{throw new Error("synthetic render fault")};assert.throws(()=>x.sandbox.apply(fixture()));assert.equal(snap(x),a);assert.equal(stored(x),b)});

test("missing spool material identifies the offending row before preview",async()=>{const x=setup();const d=fixture();d.spools.push({id:"invalid"});const a=snap(x),b=stored(x);await choose(x,d);assert.equal(x.events[0][0],"toast");assert.match(x.events[0][1],/مادة البكرة رقم 2/);assert.equal(snap(x),a);assert.equal(stored(x),b);d.spools[1].mat="  ";assert.throws(()=>x.sandbox.inspect(d),/مادة البكرة رقم 2/)});
test("missing spool identifier identifies the offending row and does not mutate data",async()=>{const x=setup();const d=fixture();delete d.spools[0].id;const a=snap(x),b=stored(x);await choose(x,d);assert.equal(x.events[0][0],"toast");assert.match(x.events[0][1],/معرّف البكرة رقم 1/);assert.equal(snap(x),a);assert.equal(stored(x),b)});

test("quota error after confirmation closes preview and preserves old data without false success",async()=>{const x=setup();const a=snap(x),b=stored(x),orig=x.storage.setItem.bind(x.storage);let once=true;x.storage.setItem=(k,v)=>{if(k==="spl"&&once){once=false;const e=new Error("private-storage-key");e.name="QuotaExceededError";throw e}orig(k,v)};await choose(x,fixture());x.buttons.apply.onclick();assert.equal(snap(x),a);assert.equal(stored(x),b);assert.equal(x.sandbox.storageBlocked,false);assert.equal(x.events.at(-2)[0],"close");assert.match(x.events.at(-1)[1],/مساحة التخزين ممتلئة/);assert.doesNotMatch(x.events.at(-1)[1],/private-storage-key|تم الاستيراد/)});
test("unrecoverable rollback uses rescue overlay without promising old data is intact",async()=>{const x=setup();const old=x.storage.getItem("set"),orig=x.storage.setItem.bind(x.storage);x.storage.setItem=(k,v)=>{if(k==="spl"||k==="set"&&v===old)throw Error("persistent write fault");orig(k,v)};await choose(x,fixture());x.buttons.apply.onclick();assert.equal(x.sandbox.storageBlocked,true);assert.ok(x.events.some(e=>e[0]==="blocked"));assert.equal(x.events.at(-1)[0],"close");assert.equal(x.events.some(e=>e[0]==="toast"),false)});
test("generic recoverable error has localized safe feedback",async()=>{const x=setup();const a=snap(x),b=stored(x);x.storage.failKey="spl";await choose(x,fixture());x.buttons.apply.onclick();assert.equal(snap(x),a);assert.equal(stored(x),b);assert.match(x.events.at(-1)[1],/تعذرت استعادة النسخة/);assert.doesNotMatch(x.events.at(-1)[1],/simulated quota failure|تم الاستيراد/)});

test("backup round-trip preserves service invoices, receipts and the linked service order",async()=>{
  const x=setup();
  x.sandbox.isRecord=v=>v!==null&&typeof v==="object"&&!Array.isArray(v); // app-level helper the harness slice does not carry
  const svc={id:"svc1",user:"u1",type:"event",name:"عميل خدمة",phone:"050",due:"2026-12-30",price:200,paid:150,cost:80,status:"confirmed",confirmedAt:1,fields:[{label:"نوع المناسبة",value:"زفاف"}]};
  const d=fixture();
  d.pro={users:[],cur:"u1",tasks:[],serviceDrafts:[svc]};
  d.invs=[
    {id:"d1",kind:"inv",svc:"svc1",svcType:"event",no:"INV-0001",t:"2026-01-01",ts:3,name:"عميل خدمة",phone:"050",lines:[{d:"تنسيق مناسبات",m:"",q:1,amt:200}],adj:[],total:200,vatPct:0,vat:0,sub:200,paid:150,cur:"AED"},
    {id:"d2",kind:"rcp",svc:"svc1",svcType:"event",no:"RCP-0001",t:"2026-01-01",ts:2,name:"عميل خدمة",phone:"050",amt:150,method:"كاش",for:"دفعة",total:200,paid:150,cur:"AED"},
  ];
  const s=x.sandbox.inspect(d);
  assert.ok(s.merges.includes("الفواتير والسندات (2)"));
  await choose(x,d);x.buttons.apply.onclick();
  assert.equal(x.sandbox.invs.length,2);
  assert.equal(x.sandbox.invs.find(v=>v.id==="d1").svc,"svc1");
  assert.equal(x.sandbox.pro.serviceDrafts.length,1);
  assert.equal(x.sandbox.pro.serviceDrafts[0].paid,150);
  // re-importing the same backup must not duplicate documents or the order
  x.sandbox.apply(d);
  assert.equal(x.sandbox.invs.length,2);
  assert.equal(x.sandbox.pro.serviceDrafts.length,1);
});
test("backup with an invalid service draft is rejected before any change",async()=>{
  const x=setup();const a=snap(x),b=stored(x);
  const d=fixture();
  d.pro={users:[],cur:"u1",tasks:[],serviceDrafts:[{id:"bad",user:"u1",type:"event",name:"x",price:100,paid:150,cost:0,fields:[]}]};
  await choose(x,d);
  assert.equal(x.events[0][0],"toast");
  assert.equal(snap(x),a);assert.equal(stored(x),b);
});

test("restore confirmation rechecks permission without writing",async()=>{const x=setup(),a=snap(x),b=stored(x);await choose(x,fixture());x.sandbox.allowed=()=>false;x.buttons.apply.onclick();assert.equal(snap(x),a);assert.equal(stored(x),b)});

test("owner operations backup preserves prefix and rejects a divergent journal before writes",()=>{
 const x=setup(),C=x.sandbox.IncOwnerCore;
 const event=(id,delta)=>({id,type:"stock",ref:"p",name:"QA stock",date:"2027-01-01",note:"Synthetic",delta});
 const a=C.opsAppend(undefined,event("first",8)),b=C.opsAppend(a,event("second",-2)),c=C.opsAppend(a,event("third",-3));
 x.sandbox.pro.ownerOps=b;
 const d=fixture();d.pro={ownerOps:a};assert.ok(x.sandbox.inspect(d).merges.includes("سجل تشغيل الورشة"));x.sandbox.apply(d);assert.equal(x.sandbox.pro.ownerOps.events.length,2);
 d.pro.ownerOps=c;const old=snap(x),storage=stored(x);assert.throws(()=>x.sandbox.inspect(d),/تعارض/);assert.throws(()=>x.sandbox.apply(d),/تعارض/);assert.equal(snap(x),old);assert.equal(stored(x),storage);
});

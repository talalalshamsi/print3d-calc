"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const Pricing=require("../catalog-pricing.js");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const order=fs.readFileSync(path.join(__dirname,"..","order.js"),"utf8");
const section=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return app.slice(i,j)};
const source=[
  section("const MAT_DEF=","/* ============ helpers"),
  section("/* ============ helpers","function blockStorage("),
  section("/* END STORAGE SAFETY */","/* ============ filament need vs stock"),
  section("function waNumber(","function openWA("),
  section("const strip=R=>","function dueChip("),
  section("function setStatus(","function onJobClick("),
  section("function b64enc(","/* END CATALOG PRICING */"),
  section("function pasteSheet(){",'$("pasteOrder").onclick'),
  section("const saveInvs=","function docText("),
  section('$("expJson").onclick=',"function renderLastBk("),
  section("/* BEGIN BACKUP SAFETY HELPERS */",'$("impFile").addEventListener'),
].join("\n");
function setup(values=new Map(),initialize=true){
  const events=[],elements={},downloads=[];
  let fail=null;
  const storage={getItem:k=>values.get(k)??null,setItem(k,v){if(fail&&k===fail.key&&(!fail.value||v===fail.value)){if(!fail.persistent)fail=null;const e=new Error("synthetic full storage");e.name="QuotaExceededError";throw e}values.set(k,v)},removeItem:k=>values.delete(k)};
  let sheetState;
  const element=id=>elements[id]??(elements[id]={value:"",focus(){},addEventListener(){},removeEventListener(){}});
  const s={localStorage:storage,document:{getElementById:element,activeElement:null},CatalogPricing:Pricing,IncProCore:require("../pro.js"),URL,TextEncoder,TextDecoder,atob,btoa,location:{href:"https://example.invalid/"},toast:(msg,action,callback)=>events.push({msg,action,callback}),blockStorage(msg){vm.runInContext("storageBlocked=true",s);events.push({msg,blocked:true})},invSheet(j){events.push({receiptSheet:j.id})},fillTop(){},renderParts(){},recalc(){},renderJobs(){},refreshAll(){},fillSettings(){},renderLastBk(){},renderHome(){},shopAuto:()=>[],EXP_CATS:[],sheet(title,html,mount){const nodes={};sheetState={title,html,node:k=>nodes[k]??(nodes[k]={value:"",focus(){}})};mount({querySelector:sheetState.node});},closeSheet(){sheetState=null},deliver:async(name,type,body)=>{downloads.push({name,type,body});return true}};
  vm.createContext(s);vm.runInContext(source+`\nthis.api={load,saveAll,buildCatalog,pasteSheet,saveJob,setStatus,setJobPaid,jobAction,issueInv,issueRcp,rcpSum,activeInv,applyImportedBackup,captureBackupState,restOf,quoteState,keys:K,blocked:()=>storageBlocked};this.seed=()=>{S={...SET_DEF,shopName:"Synthetic shop",shopWa:"0500000000",cur:"AED",labRate:0,kwh:0,fail:0,vat:5,minOrder:0,rushPct:0};mats=[{n:"PLA",p:120,d:1.24},{n:"PETG",p:100,d:1.27}];printers=[{id:"p",name:"Synthetic",watt:0,price:0,life:1,maint:0}];spools=[{id:"blue",mat:"PLA",color:"Blue",left:1000,size:1000,empty:250},{id:"petg",mat:"PETG",color:"Blue",left:500,size:1000,empty:250}];prods=[{name:"Synthetic charm",mat:"PLA",w:40,h:.5}];draft=newDraft();};`,s);
  const a=s.api;
  if(initialize){s.seed();a.saveAll()}else a.load();
  return {a,s,values,events,downloads,elements,element,storage,fail:(key,persistent=false,value)=>{fail={key,persistent,value}},sheet:()=>sheetState,state:()=>a.captureBackupState(),snapshot:()=>JSON.stringify([...values].sort()),memory:()=>JSON.stringify(a.captureBackupState())};
}
function checkout(catalog,qty){
  const elements={},listeners={},opened=[];
  const element=id=>elements[id]??(elements[id]={value:"",hidden:false,addEventListener(t,f){listeners[id+":"+t]=f},focus(){},classList:{add(){},remove(){}}});
  const s={document:{getElementById:element},location:{hash:"#c="+Buffer.from(JSON.stringify(catalog)).toString("base64url")},CatalogPricing:Pricing,TextDecoder,TextEncoder,atob,btoa,localStorage:{getItem:()=>null,setItem(){}},window:{open:url=>{opened.push(url);return {}}},setTimeout,clearTimeout};
  vm.createContext(s);vm.runInContext(order,s);
  for(let i=0;i<qty;i++){const card={dataset:{i:"0"},querySelector:()=>({}),classList:{toggle(){}}};listeners["prods:click"]({target:{closest:q=>q===".pc"?card:{dataset:{d:"1"}}}})}
  element("cname").value="Synthetic buyer";element("send").onclick();assert.equal(opened.length,1);
  return {message:new URL(opened[0]).searchParams.get("text"),price:element("sum").textContent};
}
function importOrder(x){
  const customer=checkout(x.a.buildCatalog(),3);
  assert.equal(customer.price,"32.00 AED");
  assert.match(customer.message,/#P3D:/);
  x.a.pasteSheet();x.sheet().node('[name="t"]').value=customer.message;x.sheet().node('[data-o="ok"]').onclick();
  assert.equal(x.state().draft.parts[0].qty,3);assert.equal(x.state().draft.parts[0].spool,"blue");
  x.a.saveJob();const j=x.state().jobs[0];assert.equal(j.R.total,32);assert.equal(j.R.w,120);return j;
}
test("customer checkout → local order → material deduction → invoice → receipt → backup and fresh restore",async()=>{
  const x=setup(),j=importOrder(x);
  assert.equal(x.state().spools[0].left,1000);
  x.a.setStatus(j,"printing");assert.equal(x.state().spools[0].left,880);
  x.a.setStatus(j,"done");assert.equal(x.state().spools[0].left,880);
  const invoice=x.a.issueInv(j),receipt=x.a.issueRcp(j,12,"كاش");
  assert.equal(invoice.no,"INV-0001");assert.equal(invoice.total,32);assert.equal(invoice.sub+invoice.vat,32);assert.equal(receipt.no,"RCP-0001");
  assert.equal(j.paid,12);assert.equal(x.a.restOf(j),20);
  await x.element("expJson").onclick();assert.equal(x.downloads.length,1);
  const backup=JSON.parse(x.downloads[0].body),fresh=setup(new Map(),false);
  fresh.a.applyImportedBackup(backup);
  assert.equal(fresh.state().jobs[0].R.total,32);assert.equal(fresh.state().jobs[0].paid,12);assert.equal(fresh.state().spools[0].left,880);assert.equal(fresh.state().invs.length,2);
  fresh.a.applyImportedBackup(backup);assert.equal(fresh.state().jobs.length,1);assert.equal(fresh.state().invs.length,2);assert.equal(fresh.state().spools[0].left,880);
  const reload=setup(fresh.values,false);assert.equal(reload.state().jobs[0].paid,12);assert.equal(reload.state().spools[0].left,880);
});
test("printing transition rolls back orders, stock and movement log together when stock write fails",()=>{
  const x=setup(),j=importOrder(x),before=x.snapshot(),memory=x.memory();
  x.fail(x.a.keys.spl);assert.doesNotThrow(()=>x.a.setStatus(j,"printing"));
  assert.equal(x.snapshot(),before);assert.equal(x.memory(),memory);assert.equal(x.a.blocked(),false);
});
test("receipt and payment are atomic if job write fails after receipt",()=>{
  const x=setup(),j=importOrder(x),before=x.snapshot(),memory=x.memory();
  x.fail(x.a.keys.jobs);assert.throws(()=>x.a.issueRcp(j,12,"كاش"));
  assert.equal(x.snapshot(),before);assert.equal(x.memory(),memory);assert.equal(x.a.blocked(),false);
});
test("receipt synchronizes open order draft so saving it cannot erase received payment",()=>{
  const x=setup(),j=importOrder(x);x.a.issueRcp(j,12,"كاش");
  x.a.saveJob();assert.equal(x.state().jobs[0].paid,12);assert.equal(x.a.rcpSum(x.state().jobs[0]),12);
  const reload=setup(x.values,false);assert.equal(reload.state().jobs[0].paid,12);assert.equal(Number(reload.state().draft.paid),12);
});

for(const key of ["jobs","log"])test("status transition rolls back on "+key+" write failure; retry deducts once",()=>{
  const x=setup(),j=importOrder(x),b=x.snapshot(),m=x.memory();x.fail(x.a.keys[key]);
  x.a.setStatus(j,"printing");assert.equal(x.snapshot(),b);assert.equal(x.memory(),m);assert.match(x.events.at(-1).msg,/ما تغيرت/);
  x.a.setStatus(j,"printing");x.a.setStatus(j,"printing");assert.equal(x.state().spools[0].left,880);assert.equal(x.state().log.filter(l=>l.type==="use").length,1);
});
test("failed reverse status leaves prior stock deduction intact, then retry returns it once",()=>{
  const x=setup(),j=importOrder(x);x.a.setStatus(j,"printing");const b=x.snapshot(),m=x.memory();x.fail(x.a.keys.log);
  x.a.setStatus(j,"new");assert.equal(x.snapshot(),b);assert.equal(x.memory(),m);x.a.setStatus(j,"new");x.a.setStatus(j,"new");assert.equal(x.state().spools[0].left,1000);
});
test("a preferred spool with a different material is never deducted",()=>{
  const x=setup(),j=importOrder(x);j.d.parts[0].spool="petg";x.a.setStatus(j,"printing");
  assert.equal(x.state().spools[0].left,880);assert.equal(x.state().spools[1].left,500);
});
for(const key of ["inv","draft"])test("receipt rollback on "+key+" failure leaves payment and all records untouched",()=>{
  const x=setup(),j=importOrder(x),b=x.snapshot(),m=x.memory();x.fail(x.a.keys[key]);assert.throws(()=>x.a.issueRcp(j,12,"كاش"));assert.equal(x.snapshot(),b);assert.equal(x.memory(),m);assert.equal(x.a.blocked(),false);
  x.a.issueRcp(j,12,"كاش");assert.equal(x.state().invs.length,1);assert.equal(x.state().jobs[0].paid,12);
});
test("invoice creation is rollback-safe and repeat clicks cannot issue a second active invoice",()=>{
  const x=setup(),j=importOrder(x),b=x.snapshot(),m=x.memory();x.fail(x.a.keys.inv);assert.throws(()=>x.a.issueInv(j));assert.equal(x.snapshot(),b);assert.equal(x.memory(),m);
  const first=x.a.issueInv(j),second=x.a.issueInv(j);assert.equal(first.id,second.id);assert.equal(x.state().invs.length,1);
});
test("manual edit cannot reduce the paid amount below confirmed receipts",()=>{
  const x=setup(),j=importOrder(x);x.a.issueRcp(j,12,"كاش");x.state().draft.paid="0";const b=x.snapshot();x.a.saveJob();assert.equal(x.snapshot(),b);assert.equal(x.state().jobs[0].paid,12);assert.match(x.events.at(-1).msg,/سندات القبض/);
});
test("payment shortcut opens receipt form without persisting or changing paid",()=>{
  const x=setup(),j=importOrder(x),b=x.snapshot(),m=x.memory();x.a.jobAction(j,"paid");
  assert.equal(x.snapshot(),b);assert.equal(x.memory(),m);assert.equal(x.events.at(-1).receiptSheet,j.id);
  x.fail(x.a.keys.draft);assert.throws(()=>x.a.issueRcp(j,32,"كاش"));assert.equal(x.snapshot(),b);assert.equal(x.memory(),m);
  x.a.issueRcp(j,32,"كاش");x.a.saveJob();assert.equal(x.state().jobs[0].paid,32);assert.equal(Number(x.state().draft.paid),32);
});
test("direct paid mutation cannot override receipts or increase payment",()=>{
  const x=setup(),j=importOrder(x);x.a.issueRcp(j,12,"كاش");const b=x.snapshot();
  assert.equal(x.a.setJobPaid(j,0),false);assert.equal(x.a.setJobPaid(j,32),false);assert.equal(j.paid,12);assert.equal(x.snapshot(),b);
});
test("receipt rejects overpayment and sub-cent zero amounts without writes",()=>{
  const x=setup(),j=importOrder(x),b=x.snapshot();for(const v of [33,0.001,NaN])assert.throws(()=>x.a.issueRcp(j,v,"كاش"));assert.equal(x.snapshot(),b);
});
test("v8 statuses: one deduction across production, colour waste included, cancel returns stock only when nothing was printed",async()=>{
  const x=setup();
  vm.runInContext('draft.name="Synthetic cycle";draft.parts[0].w="100";draft.parts[0].h="1";draft.purge="5";',x.s);
  x.a.saveJob();let j=x.state().jobs[0];
  assert.equal(j.st,"new");assert.ok(j.hist.length>=1,"creation is logged");
  for(const st of ["await","confirmed","design"]){x.a.setStatus(j,st);assert.equal(x.state().spools[0].left,1000,st+" reserves only")}
  x.a.setStatus(j,"printing");assert.equal(x.state().spools[0].left,895,"100 g part + 5 g colour waste");
  for(const st of ["ready","done","printing","ready"]){x.a.setStatus(j,st);assert.equal(x.state().spools[0].left,895,st+" never deducts twice")}
  x.a.setStatus(j,"cancel");assert.equal(x.state().spools[0].left,895,"cancel after it was ready keeps the used material");
  assert.ok(x.state().jobs[0].hist.length>=9);assert.ok(x.state().audit.length>=9);
  vm.runInContext('draft=newDraft();draft.name="Synthetic cancel";draft.parts[0].w="50";draft.parts[0].h="1";',x.s);
  x.a.saveJob();const k=x.state().jobs[0];assert.equal(k.name,"Synthetic cancel");
  x.a.setStatus(k,"printing");assert.equal(x.state().spools[0].left,845);
  x.a.setStatus(k,"cancel");assert.equal(x.sheet().title,"إلغاء طلب قيد الإنتاج");assert.equal(x.state().jobs[0].st,"printing","nothing changes before the answer");
  x.sheet().node('[data-o="back"]').onclick();
  assert.equal(x.state().jobs[0].st,"cancel");assert.equal(x.state().spools[0].left,895,"not printed: material returned once");
  const backup=x.state();assert.ok(Array.isArray(backup.audit)&&backup.pro&&Array.isArray(backup.pro.users));
  await x.element("expJson").onclick();const file=JSON.parse(x.downloads[0].body);assert.equal(file.v,7);assert.ok(file.audit.length>0);
});
test("v8 roles block destructive actions for staff; owner mode is the default",()=>{
  const x=setup();
  vm.runInContext('draft.name="Synthetic roles";draft.parts[0].w="10";draft.parts[0].h="1";',x.s);x.a.saveJob();
  vm.runInContext('pro.users=[{id:"o",name:"Owner",role:"owner"},{id:"w",name:"Worker",role:"production"}];pro.cur="w";',x.s);
  const j=x.state().jobs[0];
  x.a.jobAction(j,"del");assert.equal(x.state().jobs.length,1,"production role cannot delete");
  x.a.setStatus(j,"done");assert.equal(x.state().jobs[0].st,"new","production role cannot mark delivered");
  x.a.setStatus(j,"printing");assert.equal(x.state().jobs[0].st,"printing");
  assert.ok(x.events.some(e=>/صلاحية/.test(e.msg)));
});

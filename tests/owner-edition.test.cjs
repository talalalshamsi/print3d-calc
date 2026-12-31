"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const C=require("../owner-core.js");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8"),app=read("app.js"),html=read("index.html");
const j=(id,st,paid=0)=>({id,st,paid,R:{cur:"AED",total:100}});
const d=(id,job,amt,t="2027-01-01",cur="AED",voided=false)=>({id,kind:"rcp",job,amt,t,cur,void:voided});
test("confirmed revenue excludes quote, await and cancelled, including cancelled services",()=>{
  assert.deepEqual(["new","await","confirmed","design","printing","ready","done","cancel"].filter(st=>C.committed(j("x",st))),["confirmed","design","printing","ready","done"]);
  assert.equal(C.committedService({status:"confirmed",workflowStage:"cancelled"}),false);
  assert.equal(C.committedService({status:"quoted"}),false);
  assert.equal(C.committedService({status:"confirmed",workflowStage:"deposit"}),true);
});
test("cash follows receipt dates, not order value, ignores void/other currency, keeps cancelled collections",()=>{
  const c=C.cashSnapshot({jobs:[j("a","cancel",30),j("b","confirmed",70),j("c","new",0)],services:[{id:"s",paid:15}],docs:[d("one","a",30),d("two","b",20,"2026-12-31"),d("three","b",10,"2027-01-01","AED",true),d("four","b",999,"2027-01-01","USD"),{id:"five",kind:"rcp",svc:"s",amt:15,cur:"AED",t:"2027-01-02"},d("one","a",30)],stockLog:[{type:"buy",amt:4,cur:"AED",t:"2027-01-01"},{type:"buy",amt:9,t:"2027-01-01"}],expenses:[{amt:2,cur:"AED",t:"2027-01-01"}],currency:"AED",from:"2027-01-01",to:"2027-01-31"});
  assert.deepEqual(c,{receipts:45,purchases:4,expenses:2,net:39,unreceipted:50,overReceipted:0,uncategorized:9,duplicates:1,orphans:0});
});
test("aggregates exact cents and flags orphan/over-receipted without changing data",()=>{
  const input={jobs:[j("a","done",0.1)],docs:[d("1","a",0.2),d("2","missing",0.1)],currency:"AED"};
  const before=JSON.stringify(input),c=C.cashSnapshot(input);
  assert.equal(c.receipts,0.3);assert.equal(c.overReceipted,0.1);assert.equal(c.orphans,1);assert.equal(JSON.stringify(input),before);
});
test("print record deletion refuses any money, production, source link or even voided document",()=>{
  const base=j("a","new");assert.equal(C.canDeletePrint({...base,ded:[]},[],[]),true);
  for(const x of [{paid:1},{st:"done"},{st:"confirmed"},{used:true},{ded:[{g:1}]},{webId:"w"},{printSync:{}}])assert.equal(C.canDeletePrint({...base,...x},[],[]),false);
  assert.equal(C.canDeletePrint(base,[{job:"a",void:true}],[]),false);
  assert.equal(C.canDeletePrint(base,[],[{job:"a",type:"back"}]),false);
});
test("only suppresses the website inbox duplicate, never a separate local order",()=>{
  const records=[{id:"a",webId:"w",status:"web-pending"},{id:"b",webId:"w",status:"confirmed"},{id:"c",status:"web-pending"}];
  assert.deepEqual(C.visibleServices([{webId:"w"}],records).map(r=>r.id),["b","c"]);
});
test("every existing HTML id is unique; finance and customer panels have their own routes",()=>{
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(r=>r[1]);assert.equal(new Set(ids).size,ids.length);
  for(const [view,id] of [["finance","invCard"],["clients","custCard"],["stock","queueCard"],["products","mktCard"]]){
    const section=html.split('id="v-'+view+'"')[1].split("</main>")[0];assert.ok(section.includes('id="'+id+'"'));
  }
  assert.match(html,/owner-core\.js[\s\S]*app\.js/);assert.match(read("sw.js"),/owner-core\.js/);
  assert.match(app,/homeInvGo\.onclick=\(\)=>\{if\(!canFin\("view\.invoices"\)\)return;location\.hash="finance"/);
});
test("role checks prevent production card exposing prices, receipts or edit action",()=>{
 const p=app.slice(app.indexOf("function jobCard(j){"),app.indexOf("function ownerServiceRows(){"));
 const role={production:new Set(),orders:new Set(["view.calc","pay","edit.orders","view.customers"]),owner:new Set(["view.finance","view.calc","pay","edit.orders","view.customers","view.invoices","delete.order"])};let current="production";
 const ctx=vm.createContext({canFin:a=>role[current].has(a),NEXT:{},STATUS:{new:"new"},restOf:()=>57,esc:String,fmt:String,hm:String,ordLabel:()=>"",dueChip:()=>"",shortChip:()=>"",payChip:()=>"PAID-SENSITIVE",invChip:()=>"INVOICE-SENSITIVE",pphOf:()=>29,num:Number,S:{targetPH:0},ICON:{}});
 vm.runInContext(p,ctx);const rec={id:"a",name:"test",phone:"SECRET",st:"new",R:{total:987.65,totalCost:321,items:[],cur:"AED",w:0,h:0}};
 const a=ctx.jobCard(rec);for(const str of ["987.65","SECRET","PAID-SENSITIVE","INVOICE-SENSITIVE",'data-act="open"','data-act="paid"'])assert.ok(!a.includes(str),str);
 current="orders";const b=ctx.jobCard(rec);assert.ok(b.includes("987.65")&&b.includes("PAID-SENSITIVE")&&!b.includes("INVOICE-SENSITIVE")&&!b.includes("ربح"));
 current="owner";assert.ok(ctx.jobCard(rec).includes("INVOICE-SENSITIVE"));
});

const op=(id,type,extra={})=>({id,type,ref:"r",name:"Synthetic",date:"2027-01-01",note:"",...extra});
test("finished stock movements are integer, nonnegative and immutable",()=>{
  const a=C.opsAppend(undefined,op("1","stock",{delta:5,note:"Produced"})),before=JSON.stringify(a);
  const b=C.opsAppend(a,op("2","stock",{delta:-2,note:"Delivered"}));
  assert.equal(C.opsRead(b).stock[0].qty,3);assert.equal(JSON.stringify(a),before);
  for(const more of [{delta:-6,note:"Oversell"},{delta:0,note:"Zero"},{delta:1.2,note:"Fraction"},{delta:1,note:""}])assert.throws(()=>C.opsAppend(a,op("bad","stock",more)));
  assert.throws(()=>C.opsAppend(a,op("1","stock",{delta:2,note:"Duplicate"})));
});
test("supplier update and archival append immutable history; no contact required",()=>{
  const a=C.opsAppend(undefined,op("1","supplier",{contact:"",category:"Packaging",archived:false}));
  const b=C.opsAppend(a,op("2","supplier",{name:"Edited",contact:"Synthetic contact",category:"Parts",archived:true}));
  assert.equal(C.opsRead(b).suppliers[0].name,"Edited");assert.equal(C.opsRead(b).suppliers[0].archived,true);assert.equal(b.events.length,2);assert.equal(a.events[0].name,"Synthetic");
});
test("maintenance reads unknown baseline, supports tenths and rejects meter/date rollback",()=>{
  const m=(id,action,hours,extra={})=>op(id,"maintenance",{action,hours,interval:500,...extra});
  const a=C.opsAppend(undefined,m("1","reading",4382));
  assert.equal(C.opsRead(a).maintenance[0].nextService,null);
  const b=C.opsAppend(a,m("2","service",5000));
  const c=C.opsAppend(b,m("3","reading",5101));
  assert.equal(C.opsRead(c).maintenance[0].nextService,5500);
  assert.throws(()=>C.opsAppend(c,m("4","reading",5000)));
  assert.throws(()=>C.opsAppend(c,m("4","reading",5200,{date:"2026-12-31"})));
  assert.throws(()=>C.opsAppend(c,m("4","reading",5200,{interval:0})));
});
test("operation backup merge is idempotent, never drops newer history or merges divergent histories",()=>{
  const a=C.opsAppend(undefined,op("1","stock",{delta:5,note:"Opening"}));
  const b=C.opsAppend(a,op("2","stock",{delta:-2,note:"Issued"}));
  const c=C.opsAppend(a,op("3","stock",{delta:-4,note:"Different branch"}));
  assert.deepEqual(C.opsMerge(a,b),b);assert.deepEqual(C.opsMerge(b,a),b);assert.deepEqual(C.opsMerge(b,b),b);assert.deepEqual(C.opsMerge(undefined,b),b);
  assert.throws(()=>C.opsMerge(b,c),/تعارض/);assert.throws(()=>C.opsRead(null));assert.throws(()=>C.opsRead({v:2,events:[]}));
  assert.throws(()=>C.opsAppend(a,op("4","stock",{date:"2027-02-30",delta:1,note:"Bad date"})));
});
test("receivables use confirmed orders, delivery date buckets and explicit currency only",()=>{
  const a=(id,st,paid,due,cur="AED")=>({...j(id,st,paid),R:{cur,total:100},due});
  const services=[{id:"s",status:"confirmed",price:200,paid:100,cur:"AED",due:"2027-01-08"},{id:"noCurrency",status:"confirmed",price:77,paid:0,due:"2027-01-08"},{id:"cancel",status:"confirmed",workflowStage:"cancelled",price:999,paid:0,cur:"AED"}];
  const jobs=[a("a","confirmed",45,"2026-12-31"),a("b","done",80,"2027-01-01"),a("c","printing",30,"2027-01-09"),a("d","confirmed",40,"2027-02-30"),a("e","new",0,"2027-01-01"),a("f","confirmed",0,"2027-01-01","USD"),a("a","confirmed",45,"2026-12-31")];
  const input={jobs,services,currency:"AED",today:"2027-01-01"},before=JSON.stringify(input);
  assert.deepEqual(C.receivablesByDelivery(input),{overdue:55,next7:120,later:70,unknown:60,total:305,unclassified:1});assert.equal(JSON.stringify(input),before);
});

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

"use strict";
// V8.12.10 — order numbers WITHOUT «الدفتر الواحد» (Talal, 31 Dec 2026:
// «صلّح»). With the ledger off, a signed-in device asks the Worker's
// /pro/ordno for each confirmed order that has no number, sends only the
// state fields the rule reads, stamps the answer on the live record and
// saves it. With the ledger on it stays quiet (the ledger does it).
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const sw=fs.readFileSync(path.join(__dirname,"../sw.js"),"utf8");
const block=app.slice(app.indexOf("/* BEGIN ORDNO */"),app.indexOf("/* END ORDNO */"));
assert.ok(block.length>1000,"ORDNO block present");

const TOKEN="pd1."+"A".repeat(16)+"."+"b".repeat(43);
const job=(id,extra={})=>({id,name:"زبون "+id,phone:"971500000000",st:"new",paid:20,R:{total:45},d:{parts:[]},hist:[],ded:[],...extra});
const svc=(id,extra={})=>({id,name:"زبون "+id,phone:"971500000000",type:"invite",status:"draft",price:300,paid:0,cost:50,fields:[],...extra});

function load({jobs=[],services=[],token=TOKEN,ledgerOn=false}={}){
  const saves=[];
  const ctx={
    jobs,pro:{serviceDrafts:services},ledger:{on:ledgerOn},storageBlocked:false,
    LEDGER_SAVE_KEYS:{job:()=>["jobs",ctx.jobs],svc:()=>["pro",ctx.pro]},
    persistEntries:entries=>{saves.push(entries.map(e=>[e[0],JSON.parse(JSON.stringify(e[1]))]))},
    refreshAll:()=>{ctx.refreshed=(ctx.refreshed||0)+1},
    proDeviceToken:()=>token,
    calls:[],answer:null,
    proDeviceCall:async(p,o)=>{ctx.calls.push({path:p,...o});return ctx.answer(o.body)},
    setTimeout,clearTimeout,setInterval:()=>0,JSON,Date,Number,Math,Array,Set,
    document:{visibilityState:"visible",addEventListener(){}},window:{addEventListener(){}},
  };
  vm.createContext(ctx);
  vm.runInContext(block+";this.api={ordNoState,ordNoSweep,ordNoEnsure,ordNoPending};",ctx);
  return {ctx,api:ctx.api,saves};
}
// A fake Worker: one shared counter, one number per (kind,id), only for confirmed state.
function server(start=100){
  let n=start;const seen=new Map();
  const confirmed=(k,s)=>k==="svc"?s.status==="confirmed"||s.confirmedAt>0:["confirmed","design","printing","ready","done"].includes(s.st)||(s.st==="cancel"&&(s.startedAt>0||s.doneAt>0||s.ded===true||s.printSync===true));
  return body=>{
    const key=body.kind+"|"+body.id;
    if(!seen.has(key)&&confirmed(body.kind,body.state))seen.set(key,++n);
    return {status:200,ok:true,data:{ok:true,kind:body.kind,id:body.id,ordNo:seen.get(key)||null}};
  };
}

test("only confirmed orders with no number are asked; drafts, quotes, web inbox and new jobs never",()=>{
  const {api}=load({
    jobs:[job("j1",{st:"new"}),job("j2",{st:"await"}),job("j3",{st:"confirmed"}),job("j4",{st:"printing",startedAt:1767225600000}),job("j5",{st:"cancel"}),job("j6",{st:"cancel",ded:[{s:"x",g:5}]}),job("j7",{st:"done",ordNo:101})],
    services:[svc("s1"),svc("s2",{status:"web-pending",webId:"w1"}),svc("s3",{status:"quoted"}),svc("s4",{status:"confirmed",confirmedAt:1767225600000}),svc("s5",{status:"confirmed",ordNo:102})],
  });
  const ids=JSON.parse(JSON.stringify(api.ordNoPending().map(t=>t.kind+":"+t.id).sort()));
  assert.deepEqual(ids,["job:j3","job:j4","job:j6","svc:s4"]);
});

test("what goes up is only the state fields — never name, phone, price or the record",()=>{
  const {api}=load({jobs:[job("j3",{st:"printing",startedAt:1767225600000,printSync:{uid:"x"}})],services:[svc("s4",{status:"confirmed",confirmedAt:1767225600000})]});
  const todo=api.ordNoPending();
  const j=todo.find(t=>t.kind==="job"),s=todo.find(t=>t.kind==="svc");
  assert.deepEqual(JSON.parse(JSON.stringify(Object.keys(j.state).sort())),["ded","doneAt","printSync","st","startedAt"]);
  assert.deepEqual(JSON.parse(JSON.stringify(j.state)),{st:"printing",startedAt:1767225600000,doneAt:0,ded:false,printSync:true});
  assert.deepEqual(JSON.parse(JSON.stringify(s.state)),{status:"confirmed",confirmedAt:1767225600000});
  const wire=JSON.stringify(todo);
  for(const bad of ["زبون","971500000000","300","45","price","phone","name"])assert.ok(!wire.includes(bad),"no "+bad+" on the wire");
});

test("a sweep asks /pro/ordno, stamps the numbers on the live records and saves them once",async()=>{
  const {ctx,api,saves}=load({jobs:[job("j3",{st:"confirmed"}),job("j1")],services:[svc("s4",{status:"confirmed"})]});
  ctx.answer=server();
  const r=await api.ordNoSweep();
  assert.equal(r.stamped,2);
  assert.ok(ctx.calls.every(c=>c.path==="/pro/ordno"&&c.method==="POST"&&c.token===TOKEN));
  assert.equal(ctx.calls.length,2,"the draft job is never asked");
  assert.equal(ctx.pro.serviceDrafts[0].ordNo,101);
  assert.equal(ctx.jobs[0].ordNo,102);
  assert.equal(ctx.jobs[1].ordNo,undefined);
  assert.equal(saves.length,1,"one save for the round");
  const keys=JSON.parse(JSON.stringify(saves[0].map(e=>e[0]).sort()));assert.deepEqual(keys,["jobs","pro"]);
  assert.equal(ctx.refreshed,1);
  const again=await api.ordNoSweep();
  assert.equal(again.stamped,0);assert.equal(ctx.calls.length,2,"numbered orders are not asked again");
});

test("an order confirmed later gets its number on the next sweep; a number is never replaced",async()=>{
  const {ctx,api}=load({services:[svc("s1")]});
  ctx.answer=server();
  await api.ordNoSweep();assert.equal(ctx.calls.length,0);
  ctx.pro.serviceDrafts[0].status="confirmed";ctx.pro.serviceDrafts[0].confirmedAt=1767225700000;
  await api.ordNoSweep();assert.equal(ctx.pro.serviceDrafts[0].ordNo,101);
  ctx.answer=()=>({status:200,ok:true,data:{ok:true,kind:"svc",id:"s1",ordNo:999}});
  delete ctx.pro.serviceDrafts[0].ordNo;ctx.pro.serviceDrafts[0].ordNo=101;
  await api.ordNoSweep();assert.equal(ctx.pro.serviceDrafts[0].ordNo,101);
});

test("ledger on, no device key, or storage stopped: nothing is asked",async()=>{
  for(const opts of [{ledgerOn:true},{token:""}]){
    const {ctx,api}=load({jobs:[job("j3",{st:"confirmed"})],...opts});
    ctx.answer=server();
    const r=await api.ordNoSweep();
    assert.equal(r.stamped,0);assert.equal(ctx.calls.length,0);assert.equal(ctx.jobs[0].ordNo,undefined);
  }
  const {ctx,api}=load({jobs:[job("j3",{st:"confirmed"})]});
  ctx.storageBlocked=true;ctx.answer=server();
  await api.ordNoSweep();assert.equal(ctx.calls.length,0);
});

test("offline or a refused key: nothing is stamped, nothing saved, and the sweep waits before asking again",async()=>{
  const {ctx,api,saves}=load({jobs:[job("j3",{st:"confirmed"}),job("j4",{st:"confirmed"})]});
  ctx.answer=()=>({status:0,ok:false,data:{}});
  await api.ordNoSweep();
  assert.equal(ctx.calls.length,1,"stops at the first failure");
  assert.equal(saves.length,0);assert.equal(ctx.jobs[0].ordNo,undefined);
  ctx.answer=server();
  await api.ordNoSweep();assert.equal(ctx.calls.length,1,"waits a minute before the next try");
});

test("a 'no number' answer is not asked again for the same state; a mismatched answer is ignored",async()=>{
  const {ctx,api}=load({jobs:[job("j3",{st:"confirmed"})]});
  ctx.answer=b=>({status:200,ok:true,data:{ok:true,kind:b.kind,id:b.id,ordNo:null}});
  await api.ordNoSweep();await api.ordNoSweep();
  assert.equal(ctx.calls.length,1);
  const two=load({jobs:[job("j3",{st:"confirmed"})]});
  two.ctx.answer=()=>({status:200,ok:true,data:{ok:true,kind:"job",id:"other",ordNo:150}});
  await two.api.ordNoSweep();assert.equal(two.ctx.jobs[0].ordNo,undefined);
  two.ctx.answer=b=>({status:200,ok:true,data:{ok:true,kind:b.kind,id:b.id,ordNo:50}});
  await two.api.ordNoSweep();assert.equal(two.ctx.jobs[0].ordNo,undefined,"numbers below 101 are refused");
});

test("the ledger turned on during a sweep: the sweep stops and stamps nothing more",async()=>{
  const {ctx,api}=load({jobs:[job("j3",{st:"confirmed"}),job("j4",{st:"confirmed"})]});
  const srv=server();
  ctx.answer=b=>{ctx.ledger.on=true;return srv(b)};
  await api.ordNoSweep();
  assert.equal(ctx.calls.length,1);
  assert.equal(ctx.jobs[0].ordNo,undefined);assert.equal(ctx.jobs[1].ordNo,undefined);
});

test("before a payment text: ordNoEnsure gets the number now and stamps the live record",async()=>{
  const live=svc("s4",{status:"confirmed"});
  const {ctx,api,saves}=load({services:[live]});
  ctx.answer=server(140);
  const n=await api.ordNoEnsure("svc",live);
  assert.equal(n,141);assert.equal(live.ordNo,141);assert.equal(saves.length,1);
  const n2=await api.ordNoEnsure("svc",live);
  assert.equal(n2,0,"already numbered: no ask");assert.equal(ctx.calls.length,1);
  const draft=svc("s9");ctx.pro.serviceDrafts.push(draft);
  assert.equal(await api.ordNoEnsure("svc",draft),0);assert.equal(ctx.calls.length,1,"a draft is never asked");
});

test("wiring: saves trigger a sweep, the app starts it, and the payment button builds at once and refreshes when the number lands",()=>{
  assert.equal((app.match(/if\(typeof ordNoSoon==="function"\)ordNoSoon\(\);/g)||[]).length,2,"writeLS and persistEntries");
  assert.match(app,/ledgerStart\(\);\n  ordNoStart\(\);/);
  assert.ok(app.includes('[data-pay-preview]").onclick=()=>{'),"preview builds immediately, never blocked on the network");
  assert.ok(app.includes('ordNoEnsure("svc",record).then(n=>{if(n>0&&payText.value===builtText)buildPayText()}).catch(()=>{})'),"the number refreshes the preview when it lands");
  assert.match(app,/ref:ordLabel\(record\)\|\|\(record\.webId\|\|record\.id\)/,"offline fallback kept");
});

test("version pins: 8.12.14 / sw v80",()=>{
  assert.match(app,/const APP_VERSION="8\.12\.14";/);
  assert.match(sw,/const VERSION = "v80";/);
});

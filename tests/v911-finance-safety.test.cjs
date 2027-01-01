"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const L=require("../ledger-core.js"),C=require("../owner-core.js"),fs=require("node:fs"),vm=require("node:vm");
const clone=x=>JSON.parse(JSON.stringify(x));
const ex=(amt=25)=>({id:"expense1",title:"PLA",amt,t:"2027-01-01",cur:"درهم"});
const job={id:"j1",name:"test",st:"confirmed",paid:0,R:{total:100,totalCost:20,q:1,w:1,h:1,items:[{q:1}],cur:"درهم"},d:{parts:[]}};
const receipt=(amt=60)=>({id:"r1",no:"RCP-0001",kind:"rcp",job:"j1",amt,total:100,paid:amt,applied:amt,t:"2027-01-01",cur:"درهم"});
const rec=(kind,data,version=1,deleted=false)=>({kind,id:data.id,version,deleted,seq:version,opId:"op000001",...(deleted?{}:{data:clone(data)})});
const device=()=>{const s=L.emptyState(),data={doc:[],exp:[],job:[],aud:[]},cols={get:k=>data[k]??[]};return {s,data,cols,pull:(...rows)=>L.applyPull(s,cols,rows)}};
const cash=d=>{const x=L.finExcluded(d.s);return C.cashSnapshot({jobs:[job],docs:d.data.doc,expenses:d.data.exp,currency:"درهم",excludeDocs:x.doc,excludeExpenses:x.exp})};
function lock(kind,id,canonical,candidate,version=1,open=true){
  return {kind:"finlock",id:kind+":"+id,version,seq:version+10,deleted:false,data:{id:kind+":"+id,kind,target:id,open,canonical,candidate,op:"put",base:1,reason:"conflict"}};
}
test("F03 shared conflict excludes disputed receipt on every device until resolved",()=>{
  const a=device(),b=device(),c=device();const old=rec("doc",receipt(50));
  a.pull(old);b.pull(old);a.pull(rec("doc",receipt(60),2));b.data.doc[0].amt=70;
  const current=rec("doc",receipt(60),2);b.pull(current);
  assert.equal(cash(b).receipts,0,"dirty stale value held while submitted");
  const op=L.diff(b.s,b.cols).ops.find(x=>x.kind==="doc");assert.equal(op.baseVersion,1);
  const hold=lock("doc","r1",current,receipt(70));
  L.applyResult(b.s,b.cols,op,{status:"financial-hold",lock:hold});a.pull(hold);c.pull(current,hold);
  for(const d of [a,b,c]){assert.equal(cash(d).receipts,0);assert.equal(L.diff(d.s,d.cols).ops.filter(x=>x.kind==="doc").length,0)}
  assert.equal(L.dismissConflict(b.s,b.s.conflicts.find(x=>x.shared).id),false);
  assert.equal(L.restoreMine(b.s,b.cols,b.s.conflicts.find(x=>x.shared).id),false);
  const closed=lock("doc","r1",current,receipt(70),2,false);
  for(const d of [a,b,c]){d.pull(closed);assert.equal(cash(d).receipts,60)}
});
test("F04 tombstone vs edit cannot silently resurrect; owner resolution converges",()=>{
  const a=device(),b=device(),c=device();const initial=rec("exp",ex());
  a.pull(initial);b.pull(initial);b.data.exp[0].amt=45;
  const tomb=rec("exp",ex(),2,true);a.pull(tomb);b.pull(tomb);
  const pending=L.diff(b.s,b.cols).ops.find(x=>x.kind==="exp");assert.equal(pending.baseVersion,1);
  const held=lock("exp","expense1",tomb,ex(45));a.pull(held);b.pull(held);c.pull(tomb,held);
  for(const d of [a,b,c]){assert.equal(cash(d).expenses,0);assert.equal(L.diff(d.s,d.cols).ops.filter(x=>x.kind==="exp").length,0)}
  const closed=lock("exp","expense1",tomb,ex(45),2,false);
  for(const d of [a,b,c]){d.pull(closed);assert.equal(d.data.exp.length,0);assert.equal(cash(d).expenses,0)}
});
test("F06 old cursor replay preserves prior version marks and unsticks refused finance",()=>{
  const old=L.loadState({v:2,cursor:150,on:true,ver:{job:{j1:7}},sh:{job:{j1:"h"}},refused:{exp:{expense1:"h"}}});
  assert.equal(old.cursor,0);assert.equal(old.ver.job.j1,7);assert.equal(old.sh.job.j1,"h");assert.equal(old.refused.exp,undefined);
  old.financeNegotiated=true;old.cursor=163;const reload=L.loadState(clone(old));assert.equal(reload.cursor,163);
});
test("F02 preview receipt does not issue or credit locally; synchronized direct call blocked",()=>{
  const source=fs.readFileSync(require.resolve("../app.js"),"utf8");
  const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
  const ctx={ledger:{on:true},jobs:[clone(job)],invs:[],draft:{},storageBlocked:false,num:Number,clone,uid:()=>"r1",today:()=>"2027-01-01",persistEntries:()=>{throw Error("must not persist")}};
  vm.createContext(ctx);
  vm.runInContext(slice("function nextNo(kind)","const jobDocs")+slice("const rcpSum=j=>","function invLines")+slice("function issueRcp(j,amt,method","/* ----- invoices & receipts for service orders"),ctx);
  assert.throws(()=>ctx.issueRcp(ctx.jobs[0],60,"كاش"),/online financial transaction/);
  const draft=ctx.issueRcp(ctx.jobs[0],60,"كاش",true);
  assert.equal(draft.doc.amt,60);assert.equal(draft.order.paid,60);assert.equal(ctx.jobs[0].paid,0);assert.equal(ctx.invs.length,0);
});
test("F07 shared resolution is role-guarded and requires fresh password",()=>{
  const s=fs.readFileSync(require.resolve("../app.js"),"utf8");
  assert.match(s,/async function ledgerResolveMoney\(c,choice\)\{\s*if\(!ledgerIsOwner\(\)/);
  assert.match(s,/\[data-ledger-mine\].*?if\(!ledgerIsOwner\(\)\)return/);
  assert.match(s,/\[data-ledger-ok\].*?if\(!ledgerIsOwner\(\)\)return/);
  assert.match(s,/finance\/resolve"[\s\S]{0,400}password/);
});

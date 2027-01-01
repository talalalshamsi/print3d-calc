"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),F=require("../finance-check.js");
const src={jobs:[{id:"synthetic-job",name:"Private Name",phone:"0500000000",st:"done",date:"2027-01-01",R:{cur:"AED",total:100,totalCost:30},paid:50}],services:[],docs:[{id:"synthetic-rcp",kind:"rcp",job:"synthetic-job",no:"RCP-1",t:"2027-01-01",cur:"AED",total:100,paid:50,amt:50,applied:50}],expenses:[{id:"synthetic-exp",t:"2027-01-01",title:"Secret packaging",amt:15,cur:"AED"}],stockLog:[{id:"synthetic-buy",type:"buy",t:"2027-01-01",cur:"AED",amt:90,g:-100},{id:"x",type:"use",g:10}]};
test("manifest permits only hashes and kind, never names, contacts, amounts or raw identifiers",async()=>{
 const before=JSON.stringify(src),m=await F.manifest(src);
 assert.equal(m.records.length,4);for(const r of m.records){assert.deepEqual(Object.keys(r),["kind","id","digest"]);assert.match(r.id,/^[0-9a-f]{64}$/);assert.match(r.digest,/^[0-9a-f]{64}$/)}
 for(const str of ["Private Name","0500000000","Secret packaging","synthetic-job","RCP-1","AED"])assert.ok(!JSON.stringify(m).includes(str));
 assert.equal(JSON.stringify(src),before);
});
test("unchanged fields normalize cents, order stable, irrelevant personal details not hashed",async()=>{
 const a=await F.manifest(src),b=structuredClone(src);b.jobs[0].name="Another name";b.jobs[0].phone="other";b.jobs[0].paid="50.00";b.expenses[0].title="Other private";assert.deepEqual(await F.manifest(b),a);
});
test("matching IDs with different amounts, status and currency and missing records are detected",async()=>{
 const a=await F.manifest(src),b=structuredClone(src);b.docs[0].void=true;b.jobs[0].paid=40;b.expenses=[];b.services.push({id:"svc",status:"confirmed",cur:"AED",price:200,paid:0});
 const c=F.compare(a,await F.manifest(b));assert.deepEqual(c.total,{same:1,localOnly:1,remoteOnly:1,changed:2});
 assert.equal(c.byKind.receipt.changed,1);assert.equal(c.byKind.print.changed,1);
});
test("other currency, missing versus zero, duplicate IDs and corrupted input are not silently ignored",async()=>{
 const a=await F.manifest(src),b=structuredClone(src);b.jobs[0].R.cur="USD";assert.equal(F.compare(a,await F.manifest(b)).total.changed,1);
 const c=structuredClone(src);delete c.docs[0].applied;c.docs[0].amt=0;assert.equal(F.compare(a,await F.manifest(c)).total.changed,1);
 const d=structuredClone(src);d.jobs.push(d.jobs[0]);await assert.rejects(F.manifest(d));
 const e=structuredClone(src);e.jobs[0].paid="invalid";await assert.rejects(F.manifest(e));
 assert.throws(()=>F.compare(a,{v:1,records:[...a.records,a.records[0]]}));assert.throws(()=>F.compare(a,{v:2,records:[]}));
 await assert.rejects(F.manifest({expenses:Array.from({length:2001},(_,i)=>({id:String(i),amt:1}))}));
});
test("all six categories are compared independently, never netted or summed",async()=>{
 const a=await F.manifest({services:[{id:"s",price:20,paid:0}],docs:[{id:"s",kind:"inv",total:20},{id:"s",kind:"rcp",amt:20}]});assert.equal(a.records.length,3);
 assert.deepEqual(F.compare(a,a).total,{same:3,localOnly:0,remoteOnly:0,changed:0});
});

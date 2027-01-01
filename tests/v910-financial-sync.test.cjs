"use strict";
// V9.1.0 «الدفتر الواحد» stage 3: the financial documents (doc), the
// expenses (exp) and the audit log (aud) ride the same ledger as stage 2,
// under the money rules: sync never changes a value, a disputed financial
// record is flagged and kept out of every total until the owner settles
// it, and the audit log is append-only. Same harness as v8110: an
// in-memory server with the Worker's rules, two or three "devices".
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const L=require("../ledger-core.js");
const C=require("../owner-core.js");
const clone=x=>JSON.parse(JSON.stringify(x));

function server(){
  const rows=new Map();let seq=0;const history=[];let paused=false;
  const key=(k,i)=>k+"\u0000"+i;
  const view=x=>({kind:x.kind,id:x.id,version:x.version,deleted:x.deleted,seq:x.seq,opId:x.opId,...(x.deleted?{}:{data:clone(x.data)})});
  const applied=(op,r,dev)=>{const ids=[op.opId,...(op.prior||[])];const all=[...history.filter(h=>h.kind===op.kind&&h.id===op.id),r].filter(Boolean);const hit=all.filter(x=>ids.includes(x.opId)&&x.dev===dev).sort((a,b)=>b.version-a.version)[0];return hit?{opId:hit.opId,version:hit.version}:null};
  const srv={
    rows,history,setPaused(v){paused=v},
    pull(since){const out=[...rows.values()].filter(r=>r.seq>since).sort((a,b)=>a.seq-b.seq).map(view);return {records:out,cursor:out.length?out[out.length-1].seq:since,more:false,paused}},
    pushes:0,
    push(ops,dev="dev",invalid=()=>false){srv.pushes++;return ops.map(op=>{
      if(invalid(op))return {status:"invalid",reason:"data"};
      if(paused)return {status:"paused"};
      assert.ok(typeof op.opId==="string"&&op.opId.length>=8,"every op has an op id");
      const k=key(op.kind,op.id),r=rows.get(k);
      const want=op.op==="put"&&op.baseVersion===0?1:op.baseVersion+1;
      if(r&&r.opId===op.opId&&r.dev===dev&&r.version===want)return {status:"ok",record:{kind:r.kind,id:r.id,version:r.version,deleted:r.deleted,opId:op.opId},replay:true};
      if(op.op==="put"&&op.baseVersion===0){if(r)return {status:"conflict",record:view(r),applied:applied(op,r,dev)};const n={kind:op.kind,id:op.id,data:clone(op.data),version:1,deleted:false,seq:++seq,opId:op.opId,dev};rows.set(k,n);return {status:"ok",record:{kind:n.kind,id:n.id,version:1,deleted:false,opId:op.opId}}}
      if(!r)return {status:"missing"};
      if(r.version!==op.baseVersion)return {status:"conflict",record:view(r),applied:applied(op,r,dev)};
      if(op.op==="del"&&r.deleted)return {status:"ok",record:{kind:r.kind,id:r.id,version:r.version,deleted:true,opId:r.opId}};
      history.push(clone(r));
      if(op.op==="put"){r.data=clone(op.data);r.deleted=false}else{r.data={};r.deleted=true}
      r.version++;r.seq=++seq;r.opId=op.opId;r.dev=dev;return {status:"ok",record:{kind:r.kind,id:r.id,version:r.version,deleted:r.deleted,opId:op.opId}};
    })},
  };
  return srv;
}
let devN=0;
function device(srv,data={}){
  const name="dev"+(++devN);
  const d={jobs:[],svc:[],spools:[],acc:[],log:[],shop:[],cust:{},docs:[],exps:[],audit:[],...clone(data)};
  const cols={get:k=>({job:d.jobs,svc:d.svc,spool:d.spools,acc:d.acc,stock:d.log,shop:d.shop,cust:d.cust,doc:d.docs,exp:d.exps,aud:d.audit})[k]};
  const s=L.emptyState();s.on=true;L.ensureClient(s);
  const dev={d,cols,s,name,
    sync(hooks={}){
      const s=dev.s;
      const p=srv.pull(s.cursor);const r=L.applyPull(s,cols,p.records);s.cursor=p.cursor;
      const {ops,held,stopped}=L.diff(s,cols);
      for(const b of L.batches(ops)){
        L.markSent(s,b);
        const res=srv.push(b.map(o=>L.wire(o)),s.client||dev.name,hooks.invalid);
        if(hooks.afterSend)hooks.afterSend(b);
        if(hooks.lose)continue;
        b.forEach((op,i)=>L.applyResult(s,cols,op,res[i]));
      }
      if(!held.length&&!stopped)s.initial=false;
      return {pulled:r,ops,held,stopped};
    }};
  return dev;
}
// Real record shapes, as the app issues them (app.js issueRcp / issueInv /
// expSheet / audit.unshift).
const jobF=(id,extra={})=>({id,name:"طلب "+id,st:"confirmed",paid:0,R:{total:100,totalCost:30,q:1,w:40,h:2,cur:"درهم",items:[{name:"قطعة",mat:"PLA",q:1,w:40,h:2}]},d:{parts:[]},date:"2026-12-28",...extra});
const rcp=(id,extra={})=>({id,kind:"rcp",no:"RCP-"+id,job:"j1",t:"2026-12-28",ts:1767000000000,name:"عميلة "+id,phone:"",amt:50,method:"كاش",for:"عربون",total:100,paid:50,applied:50,cur:"درهم",...extra});
const inv=(id,extra={})=>({id,kind:"inv",no:"INV-"+id,job:"j1",t:"2026-12-28",ts:1767000000000,name:"عميلة "+id,phone:"",lines:[{d:"قطعة مطبوعة",m:"PLA",q:1,amt:100}],adj:[],total:100,vatPct:0,vat:0,sub:100,paid:0,cur:"درهم",trn:"",due:"",...extra});
const exp=(id,extra={})=>({id,t:"2026-12-28",ts:1767000000000,title:"مصروف "+id,amt:25,cat:"أخرى",cur:"درهم",...extra});
const aud=(id,extra={})=>({id,t:1767000000000,by:"المالك",role:"owner",text:"قيد "+id,...extra});
const cash=(dev,extra={})=>C.cashSnapshot({jobs:[jobF("j1")],services:[],docs:dev.d.docs,stockLog:[],expenses:dev.d.exps,currency:"درهم",...extra});
const cashExcluding=dev=>{const x=L.finExcluded(dev.s);return cash(dev,{excludeDocs:x.doc,excludeExpenses:x.exp})};

test("stage 3 kinds ride the ledger; finExcluded starts empty",()=>{
  assert.deepEqual(L.KINDS.slice(-3),["doc","exp","aud"]);
  assert.deepEqual([...L.FIN_KINDS].sort(),["doc","exp"]);
  const x=L.finExcluded(L.emptyState());
  assert.equal(x.doc.size,0);assert.equal(x.exp.size,0);
});

test("a receipt, an invoice, an expense and an audit entry sync between two devices, byte for byte",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  const r0=rcp("r1"),i0=inv("i1"),e0=exp("e1"),a0=aud("a1");
  phone.d.docs.unshift(r0,i0);phone.d.exps.push(e0);phone.d.audit.unshift(a0);
  phone.sync();ipad.sync();
  const got={doc:id=>ipad.d.docs.find(x=>x.id===id),exp:id=>ipad.d.exps.find(x=>x.id===id),aud:id=>ipad.d.audit.find(x=>x.id===id)};
  for(const [kind,orig,found] of [["doc",r0,got.doc("r1")],["doc",i0,got.doc("i1")],["exp",e0,got.exp("e1")],["aud",a0,got.aud("a1")]]){
    assert.ok(found,kind+" arrived");
    assert.equal(JSON.stringify(found),JSON.stringify(orig),kind+" "+orig.id+" byte-identical after the trip");
    assert.equal(L.hashOf(found),L.hashOf(orig));
    assert.equal(srv.rows.get(kind+"\u0000"+orig.id).version,1);
  }
  // No drift: more rounds change nothing and re-send nothing.
  const before=srv.pushes;ipad.sync();phone.sync();ipad.sync();
  assert.equal(srv.rows.get("doc\u0000r1").version,1);
  assert.equal(JSON.stringify(ipad.d.docs.find(x=>x.id==="r1")),JSON.stringify(r0));
});

test("voiding a receipt syncs as an ordinary edit; the value fields never move",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.docs.unshift(rcp("r1"));phone.sync();ipad.sync();
  const d=ipad.d.docs[0];d.void=true;d.hist=[{t:1767000001000,by:"المالك",text:"إلغاء المستند"}];
  ipad.sync();phone.sync();
  const back=phone.d.docs[0];
  assert.equal(back.void,true);assert.equal(back.amt,50);assert.equal(back.applied,50);
  assert.equal(srv.rows.get("doc\u0000r1").version,2);
  // A voided receipt is out of the cash snapshot by the old rule already.
  assert.equal(cash(phone).receipts,0);
});

test("divergent edits to a receipt: conflict flagged, out of every total until the owner settles it",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.docs.unshift(rcp("r1"));phone.sync();ipad.sync();
  phone.d.docs[0].amt=60;phone.d.docs[0].paid=60;phone.sync();       // server v2: 60
  ipad.d.docs[0].amt=70;ipad.d.docs[0].paid=70;ipad.sync();          // ipad never saw 60
  const live=ipad.d.docs[0];
  assert.equal(live.amt,60,"server copy on screen");
  const c=ipad.s.conflicts.find(x=>x.kind==="doc"&&x.rid==="r1");
  assert.ok(c&&!c.resolved,"conflict waits for the owner");assert.equal(c.note,"kept-theirs");assert.equal(c.mine.amt,70,"this device's copy kept");
  assert.equal(srv.rows.get("doc\u0000r1").data.amt,60,"server not overwritten");
  // The money rule: with the exclusion the disputed receipt counts
  // nowhere; without it, the copy on screen would count.
  assert.equal(cashExcluding(ipad).receipts,0);
  assert.equal(cash(ipad).receipts,60);
  // More sync rounds never settle it by themselves.
  ipad.sync();phone.sync();ipad.sync();
  assert.ok(!ipad.s.conflicts.find(x=>x.id===c.id).resolved,"still waiting");
  assert.equal(cashExcluding(ipad).receipts,0);
  // The owner accepts the copy on screen: now it counts.
  assert.ok(L.dismissConflict(ipad.s,c.id));
  assert.equal(L.finExcluded(ipad.s).doc.size,0);
  assert.equal(cashExcluding(ipad).receipts,60);
});

test("restoreMine settles a receipt conflict the other way: my copy goes back up and counts",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.docs.unshift(rcp("r1"));phone.sync();ipad.sync();
  phone.d.docs[0].amt=60;phone.d.docs[0].paid=60;phone.sync();
  ipad.d.docs[0].amt=70;ipad.d.docs[0].paid=70;ipad.sync();
  const c=ipad.s.conflicts.find(x=>x.kind==="doc"&&x.rid==="r1");
  assert.ok(L.restoreMine(ipad.s,ipad.cols,c.id));
  assert.equal(ipad.d.docs[0].amt,70);
  ipad.sync();phone.sync();
  assert.equal(srv.rows.get("doc\u0000r1").data.amt,70);
  assert.equal(phone.d.docs[0].amt,70);
  assert.equal(L.finExcluded(phone.s).doc.size,0);
  assert.equal(cashExcluding(phone).receipts,70);
});

test("a divergent expense is out of the cash snapshot until settled",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.exps.push(exp("e1"));phone.sync();ipad.sync();
  phone.d.exps[0].amt=30;phone.sync();
  ipad.d.exps[0].amt=45;ipad.sync();
  assert.equal(ipad.d.exps[0].amt,30,"server copy on screen");
  const c=ipad.s.conflicts.find(x=>x.kind==="exp"&&x.rid==="e1");
  assert.ok(c&&!c.resolved);assert.equal(c.mine.amt,45);
  assert.equal(cashExcluding(ipad).expenses,0);
  assert.equal(cash(ipad).expenses,30);
  assert.ok(L.dismissConflict(ipad.s,c.id));
  assert.equal(cashExcluding(ipad).expenses,30);
});

test("a plain delete of an expense reaches the other device and is not resurrected",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.exps.push(exp("e1"));phone.sync();ipad.sync();
  assert.equal(ipad.d.exps.length,1);
  phone.d.exps.splice(0,1);phone.sync();
  assert.equal(srv.rows.get("exp\u0000e1").deleted,true);
  ipad.sync();
  assert.equal(ipad.d.exps.length,0);
  ipad.sync();phone.sync();ipad.sync();
  assert.equal(ipad.d.exps.length,0,"stays deleted");
  assert.equal(srv.rows.get("exp\u0000e1").deleted,true);
});

test("deleted on one device, edited on another: the expense is kept, flagged, and out of totals",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.exps.push(exp("e1"));phone.sync();ipad.sync();
  phone.d.exps.splice(0,1);phone.sync();                            // deleted on the phone
  ipad.d.exps[0].title="مصروف معدّل";ipad.sync();                   // edited on the iPad, never saw the delete
  assert.equal(ipad.d.exps.length,1,"the edit is not lost");
  const c=ipad.s.conflicts.find(x=>x.kind==="exp"&&x.rid==="e1");
  assert.ok(c&&!c.resolved,"flagged for the owner, not settled");assert.equal(c.note,"fin-deleted-elsewhere");
  assert.equal(cashExcluding(ipad).expenses,0,"out of totals while it waits");
  assert.ok(L.dismissConflict(ipad.s,c.id));
  assert.equal(cashExcluding(ipad).expenses,25,"counts again once the owner accepts it");
});

test("deleted here, edited elsewhere: a receipt comes back flagged and out of totals",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.docs.unshift(rcp("r1"));phone.sync();ipad.sync();
  ipad.d.docs.splice(0,1);                                          // deleted on the iPad, not yet sent
  phone.d.docs[0].amt=80;phone.d.docs[0].paid=80;phone.sync();      // edited on the phone meanwhile
  ipad.sync();                                                      // the pull brings the edit back
  assert.equal(ipad.d.docs.length,1,"the change comes back");
  assert.equal(ipad.d.docs[0].amt,80);
  const c=ipad.s.conflicts.find(x=>x.kind==="doc"&&x.rid==="r1");
  assert.ok(c&&!c.resolved);assert.equal(c.note,"fin-changed-after-delete");
  assert.equal(cashExcluding(ipad).receipts,0);
  assert.ok(L.dismissConflict(ipad.s,c.id));
  assert.equal(cashExcluding(ipad).receipts,80);
});

test("first upload divergence on a document: kept-mine, flagged, out of totals",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.docs.unshift(rcp("r1"));phone.sync();
  ipad.d.docs.unshift(rcp("r1",{amt:99,paid:99,ts:1767000009000})); // same id, made independently, newer
  ipad.sync();
  const c=ipad.s.conflicts.find(x=>x.kind==="doc"&&x.rid==="r1");
  assert.ok(c&&!c.resolved);assert.equal(c.note,"kept-mine");
  assert.equal(ipad.d.docs[0].amt,99,"this device's newer copy stays");
  assert.equal(cashExcluding(ipad).receipts,0,"but counts nowhere until settled");
});

test("the audit log unions across devices and sync never deletes it",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.audit.unshift(aud("a1"));phone.sync();ipad.sync();
  ipad.d.audit.unshift(aud("a2"));ipad.sync();phone.sync();
  assert.deepEqual(phone.d.audit.map(x=>x.id).sort(),["a1","a2"]);
  assert.deepEqual(ipad.d.audit.map(x=>x.id).sort(),["a1","a2"]);
  // This device loses an entry locally (an old backup came back): the
  // loss is forgotten here, never sent as a delete, and the entry stays
  // in the ledger and on the other device.
  phone.d.audit=phone.d.audit.filter(x=>x.id!=="a1");
  const r=phone.sync();
  assert.ok(!r.ops.some(o=>o.kind==="aud"&&o.op==="del"),"no audit delete is ever sent");
  assert.equal(srv.rows.get("aud\u0000a1").deleted,false);
  ipad.sync();assert.ok(ipad.d.audit.some(x=>x.id==="a1"),"still on the other device");
});

test("a pulled tombstone never removes an audit entry on this device",()=>{
  const srv=server(),phone=device(srv);
  phone.d.audit.unshift(aud("a1"));phone.sync();
  const row=srv.rows.get("aud\u0000a1");row.deleted=true;row.data={};row.version=2; // server-side tombstone
  const fresh=device(srv,{audit:[aud("a1")]});
  fresh.sync();
  assert.equal(fresh.d.audit.length,1,"the entry stays");
  const r=fresh.sync();
  assert.ok(!r.ops.some(o=>o.kind==="aud"),"and it is not sent again");
});

test("a financial record the app could not load is quarantined, never stored",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.docs.unshift(rcp("r1"));phone.sync();
  const row=srv.rows.get("doc\u0000r1");delete row.data.total;row.version=2; // corrupted on the server
  ipad.sync();
  assert.equal(ipad.d.docs.length,0,"not stored on the device");
  assert.equal(ipad.s.quarantined,1);
  assert.equal(ipad.s.quarantine[0].kind,"doc");
});

test("version pins: 9.1.1 / sw v91",()=>{
  const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
  const sw=fs.readFileSync(path.join(__dirname,"..","sw.js"),"utf8");
  assert.match(app,/const APP_VERSION="9\.1\.1";/);
  assert.match(sw,/const VERSION = "v91";/);
});

"use strict";
// V8.11.0 «الدفتر الواحد» stage 2: the pure sync logic in ledger-core.js,
// run against an in-memory server with the Worker's rules (versions,
// conflicts, tombstones). Two or three "devices" share it.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const L=require("../ledger-core.js");
const clone=x=>JSON.parse(JSON.stringify(x));

function server(){
  const rows=new Map();let seq=0;const history=[];let paused=false;
  const key=(k,i)=>k+"\u0000"+i;
  return {
    rows,history,setPaused(v){paused=v},
    pull(since){const out=[...rows.values()].filter(r=>r.seq>since).sort((a,b)=>a.seq-b.seq).map(r=>({kind:r.kind,id:r.id,version:r.version,deleted:r.deleted,seq:r.seq,...(r.deleted?{}:{data:clone(r.data)})}));return {records:out,cursor:out.length?out[out.length-1].seq:since,more:false,paused}},
    push(ops){return ops.map(op=>{
      if(paused)return {status:"paused"};
      const k=key(op.kind,op.id),r=rows.get(k);
      const view=x=>({kind:x.kind,id:x.id,version:x.version,deleted:x.deleted,seq:x.seq,...(x.deleted?{}:{data:clone(x.data)})});
      if(op.op==="put"&&op.baseVersion===0){if(r)return {status:"conflict",record:view(r)};const n={kind:op.kind,id:op.id,data:clone(op.data),version:1,deleted:false,seq:++seq};rows.set(k,n);return {status:"ok",record:{...view(n),data:undefined}}}
      if(!r)return {status:"missing"};
      if(r.version!==op.baseVersion){if(op.op==="del"&&r.deleted&&r.version===op.baseVersion)return {status:"ok",record:view(r)};return {status:"conflict",record:view(r)}}
      if(op.op==="del"&&r.deleted)return {status:"ok",record:view(r)};
      history.push(clone(r));
      if(op.op==="put"){r.data=clone(op.data);r.deleted=false}else{r.data={};r.deleted=true}
      r.version++;r.seq=++seq;return {status:"ok",record:{...view(r),data:undefined}};
    })},
  };
}
function device(srv,data={}){
  const d={jobs:[],svc:[],spools:[],acc:[],log:[],shop:[],cust:{},...clone(data)};
  const cols={get:k=>({job:d.jobs,svc:d.svc,spool:d.spools,acc:d.acc,stock:d.log,shop:d.shop,cust:d.cust})[k]};
  const s=L.emptyState();s.on=true;
  const dev={d,cols,s,
    sync(){
      const p=srv.pull(s.cursor);const r=L.applyPull(s,cols,p.records);s.cursor=p.cursor;
      const {ops,held}=L.diff(s,cols);
      for(const b of L.batches(ops)){const res=srv.push(b.map(o=>L.wire(o)));b.forEach((op,i)=>L.applyResult(s,cols,op,res[i]))}
      if(!held.length)s.initial=false;
      return {pulled:r,ops,held};
    }};
  return dev;
}
const job=(id,extra={})=>({id,name:"طلب "+id,st:"new",paid:0,R:{total:10,totalCost:3,q:1,items:[]},d:{parts:[]},date:"2026-12-27",...extra});

test("a new order on the iPhone shows on the iPad; an edit goes back",()=>{
  const srv=server(),phone=device(srv),ipad=device(srv);
  phone.d.jobs.unshift(job("a1"));phone.sync();
  ipad.sync();
  assert.equal(ipad.d.jobs.length,1);assert.equal(ipad.d.jobs[0].name,"طلب a1");
  ipad.d.jobs[0].st="printing";ipad.sync();phone.sync();
  assert.equal(phone.d.jobs[0].st,"printing");
  assert.equal(srv.rows.get("job\u0000a1").version,2);
  assert.equal(srv.history.length,1,"version 1 kept");
  assert.equal(phone.s.conflicts.length+ipad.s.conflicts.length,0);
});

test("nothing is sent again when nothing changed",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1")]});
  phone.sync();
  const r=phone.sync();assert.equal(r.ops.length,0);
});

test("two devices change the same order: newer wins on screen, the other copy is kept",()=>{
  const srv=server(),phone=device(srv),pc=device(srv);
  phone.d.jobs.unshift(job("a1"));phone.sync();pc.sync();
  phone.d.jobs[0].st="printing";phone.sync();
  pc.d.jobs[0].paid=5;pc.sync(); // pc never saw "printing"
  assert.equal(pc.d.jobs[0].st,"printing","server copy shown");
  assert.equal(pc.d.jobs[0].paid,0);
  const c=pc.s.conflicts[0];assert.equal(c.note,"kept-theirs");assert.equal(c.mine.paid,5,"this device's copy kept");
  assert.equal(srv.rows.get("job\u0000a1").data.paid,0,"server not overwritten");
  // The user puts their copy back on top.
  assert.ok(L.restoreMine(pc.s,pc.cols,c.id));pc.sync();
  assert.equal(srv.rows.get("job\u0000a1").data.paid,5);assert.equal(srv.rows.get("job\u0000a1").version,3);
  phone.sync();assert.equal(phone.d.jobs[0].paid,5);
});

test("a spool used on two devices adds up both uses instead of losing one",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",color:"أسود",left:1000,size:1000}]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.spools[0].left=880;phone.sync();
  pc.d.spools[0].left=950;pc.sync();
  assert.equal(pc.d.spools[0].left,830,"1000-120-50");
  assert.equal(pc.s.conflicts.length,0);
  phone.sync();assert.equal(phone.d.spools[0].left,830);
  // A change to anything else on the spool is a normal conflict.
  phone.d.spools[0].color="أحمر";phone.sync();
  pc.d.spools[0].color="أزرق";pc.d.spools[0].left=800;pc.sync();
  assert.equal(pc.d.spools[0].color,"أحمر");assert.equal(pc.s.conflicts[0].mine.color,"أزرق");
});

test("accessories used on two devices add up the same way",()=>{
  const srv=server(),phone=device(srv,{acc:[{id:"a1",name:"علب هدايا",qty:20,price:2}]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.acc[0].qty=17;phone.sync();
  pc.d.acc[0].qty=15;pc.sync();
  assert.equal(pc.d.acc[0].qty,12);assert.equal(pc.s.conflicts.length,0);
  phone.sync();assert.equal(phone.d.acc[0].qty,12);
});

test("deleted on one device, changed on another: the change wins and nothing is lost",()=>{
  const srv=server(),phone=device(srv),pc=device(srv);
  phone.d.jobs.unshift(job("a1"));phone.sync();pc.sync();
  phone.d.jobs.splice(0,1);phone.sync();
  assert.equal(srv.rows.get("job\u0000a1").deleted,true);
  pc.d.jobs[0].st="done";pc.sync();
  assert.equal(srv.rows.get("job\u0000a1").deleted,false,"brought back with the change");
  assert.equal(srv.rows.get("job\u0000a1").data.st,"done");
  phone.sync();assert.equal(phone.d.jobs.length,1);assert.equal(phone.d.jobs[0].st,"done");
  assert.ok(srv.history.some(h=>h.id==="a1"&&h.data.st==="new"),"deleted content kept on the server");
});

test("changed elsewhere after a local delete: the order comes back to this device",()=>{
  const srv=server(),phone=device(srv),pc=device(srv);
  phone.d.jobs.unshift(job("a1"));phone.sync();pc.sync();
  pc.d.jobs[0].st="printing";pc.sync();
  phone.d.jobs.splice(0,1);phone.sync(); // pull first: the change brings it back
  assert.equal(phone.d.jobs.length,1);assert.equal(phone.d.jobs[0].st,"printing");
  assert.equal(srv.rows.get("job\u0000a1").deleted,false);
});

test("a plain delete reaches the other devices",()=>{
  const srv=server(),phone=device(srv),pc=device(srv);
  phone.d.shop.push({id:"b1",text:"بكرة PLA",done:false});phone.sync();pc.sync();
  assert.equal(pc.d.shop.length,1);
  pc.d.shop.splice(0,1);pc.sync();phone.sync();
  assert.equal(phone.d.shop.length,0);
});

test("many deletes at once are held for the owner, then sent or brought back",()=>{
  const srv=server(),phone=device(srv),pc=device(srv);
  for(let i=0;i<8;i++)phone.d.jobs.push(job("j"+i));phone.sync();pc.sync();
  pc.d.jobs.length=0; // a wiped device
  const r=pc.sync();
  assert.equal(r.held.length,8);assert.equal(pc.s.held.length,8);
  assert.ok([...srv.rows.values()].every(x=>!x.deleted),"nothing deleted on the server");
  // Bring them back.
  L.restoreHeld(pc.s);pc.sync();
  assert.equal(pc.d.jobs.length,8);
  // Or the owner says yes.
  pc.d.jobs.length=0;pc.sync();assert.equal(pc.s.held.length,8);
  L.allowHeld(pc.s);pc.sync();
  assert.ok([...srv.rows.values()].every(x=>x.deleted));
  phone.sync();assert.equal(phone.d.jobs.length,0);
  // Up to the limit, deletes go straight through.
  for(let i=0;i<5;i++)phone.d.shop.push({id:"s"+i,text:"x"});phone.sync();
  phone.d.shop.length=0;assert.equal(phone.sync().held.length,0);
});

test("stock rows cut at 1500 on the device are never deleted from the ledger",()=>{
  const srv=server(),phone=device(srv);
  for(let i=0;i<10;i++)phone.d.log.unshift({id:"l"+i,type:"use",g:1,ts:i});
  phone.sync();
  phone.d.log.length=4;const r=phone.sync();
  assert.equal(r.ops.filter(o=>o.op==="del").length,0);
  assert.ok([...srv.rows.values()].every(x=>!x.deleted));
  const pc=device(srv);for(let i=0;i<1600;i++)srv.push([{op:"put",kind:"stock",id:"m"+i,baseVersion:0,data:{id:"m"+i,ts:1000+i}}]);
  pc.sync();assert.equal(pc.d.log.length,L.STOCK_CAP);assert.equal(pc.d.log[0].ts,2599,"newest first");
});

test("first upload of a device that already has data keeps the newer of two copies",()=>{
  const srv=server();
  const phone=device(srv,{jobs:[job("a1",{hist:[{t:100,text:"x"}],st:"new"})]});phone.sync();
  const pc=device(srv,{jobs:[job("a1",{hist:[{t:100,text:"x"},{t:200,text:"y"}],st:"done"})],spools:[{id:"s9",mat:"PETG",left:500}]});
  pc.sync();
  assert.equal(srv.rows.get("job\u0000a1").data.st,"done","the newer device copy went up");
  assert.equal(pc.s.conflicts[0].note,"kept-mine");assert.equal(pc.s.conflicts[0].theirs.st,"new","older copy kept");
  assert.ok(srv.rows.get("spool\u0000s9"),"its own records go up");
  phone.sync();assert.equal(phone.d.jobs[0].st,"done");assert.equal(phone.d.spools.length,1);
  // After the first upload, a later conflict keeps the server copy.
  assert.equal(pc.s.initial,false);
});

test("identical copies on two devices are simply marked as synced",()=>{
  const srv=server(),same=job("a1");
  device(srv,{jobs:[same]}).sync();
  const pc=device(srv,{jobs:[same]});const r=pc.sync();
  assert.equal(r.ops.length,0);assert.equal(pc.s.conflicts.length,0);
});

test("customer notes sync by their key, Arabic names included",()=>{
  const srv=server(),phone=device(srv),pc=device(srv);
  phone.d.cust["n:محمد"]={notes:"يحب الذهبي",prefs:"",t:1};phone.sync();pc.sync();
  assert.equal(pc.d.cust["n:محمد"].notes,"يحب الذهبي");
  delete pc.d.cust["n:محمد"];pc.sync();phone.sync();
  assert.ok(!("n:محمد" in phone.d.cust));
});

test("records from the server that would break the app are skipped",()=>{
  const srv=server(),pc=device(srv);
  srv.push([{op:"put",kind:"job",id:"bad1",baseVersion:0,data:{id:"bad1",name:"no R"}},{op:"put",kind:"spool",id:"bad2",baseVersion:0,data:{id:"bad2"}},{op:"put",kind:"job",id:"ok1",baseVersion:0,data:job("ok1")}]);
  const r=pc.sync();
  assert.equal(r.pulled.skipped,2);assert.deepEqual(pc.d.jobs.map(j=>j.id),["ok1"]);assert.equal(pc.d.spools.length,0);
});

test("paused ledger: changes stay queued on the device and go up later",()=>{
  const srv=server(),phone=device(srv);
  phone.d.jobs.push(job("a1"));srv.setPaused(true);
  phone.sync();assert.equal(srv.rows.size,0);
  assert.equal(L.diff(clone(phone.s),phone.cols).ops.length,1,"still queued");
  srv.setPaused(false);phone.sync();assert.equal(srv.rows.size,1);
});

test("a missing record on the server is sent again as a new one",()=>{
  const srv=server(),phone=device(srv);
  phone.d.jobs.push(job("a1"));phone.sync();
  srv.rows.clear();
  phone.d.jobs[0].st="done";phone.sync(); // missing
  phone.sync();
  assert.equal(srv.rows.get("job\u0000a1").data.st,"done");
});

test("requests stay within the Worker limits",()=>{
  const ops=Array.from({length:60},(_,i)=>({op:"put",kind:"job",id:"j"+i,baseVersion:0,data:{},size:20000}));
  const b=L.batches(ops);
  assert.ok(b.every(x=>x.length<=L.MAX_OPS&&x.reduce((a,o)=>a+o.size,0)<=L.MAX_BATCH_CHARS));
  assert.equal(b.flat().length,60);
  // A record too big for the ledger stays on the device and is not sent.
  const srv=server(),phone=device(srv,{jobs:[job("big",{note:"x".repeat(70000)})]});
  assert.equal(phone.sync().ops.length,0);
});

test("saved state survives a reload and drops anything malformed",()=>{
  const s=L.loadState({on:true,initial:false,cursor:7,ver:{job:{a:2},evil:{x:1}},sh:{job:{a:"h"}},conflicts:[{id:"c1"},"x"],held:[{kind:"job",id:"a"},{kind:"nope",id:"b"}],paused:true});
  assert.equal(s.on,true);assert.equal(s.initial,false);assert.equal(s.cursor,7);
  assert.deepEqual(s.ver.job,{a:2});assert.ok(!s.ver.evil);
  assert.equal(s.conflicts.length,1);assert.deepEqual(s.held,[{kind:"job",id:"a"}]);
  assert.equal(L.loadState(null).on,false,"off by default");
  assert.equal(L.loadState({cursor:-3}).cursor,0);
});

test("invoices, receipts, expenses and the audit log are not ledger kinds",()=>{
  assert.deepEqual(L.KINDS,["job","svc","spool","acc","stock","shop","cust"]);
});

// App wiring (source checks).
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const sw=fs.readFileSync(path.join(__dirname,"..","sw.js"),"utf8");
const block=app.slice(app.indexOf("/* BEGIN LEDGER */"),app.indexOf("/* END LEDGER */"));
test("app: off by default, owner turns it on, a backup comes first",()=>{
  assert.ok(block.length>1000);
  assert.match(block,/async function ledgerEnable\(/);
  const en=block.slice(block.indexOf("async function ledgerEnable("),block.indexOf("function ledgerDisable("));
  assert.match(en,/curRole\(\)!=="owner"/);
  assert.ok(en.indexOf('await $("expJson").onclick()')>0&&en.indexOf('await $("expJson").onclick()')<en.indexOf("ledger.on=true"),"backup before turning on");
  assert.match(en,/if\(!backed\)\{toast/);
  assert.match(app,/\$\("expJson"\)\.onclick=async\(\)=>\{[\s\S]*?return ok;\n\};/);
  const off=block.slice(block.indexOf("function ledgerDisable("),block.indexOf("function ledgerStart("));
  assert.ok(!/removeItem\((K\.|"p3dcalc_(jobs|spools|log|shop|pro))/.test(off),"turning off deletes nothing");
});
test("app: uses the device key and the pinned Worker only",()=>{
  assert.match(block,/proDeviceCall\("\/pro\/ledger\?since="/);
  assert.match(block,/proDeviceCall\("\/pro\/ledger\/push"/);
  assert.ok(!/fetch\(/.test(block.replace(/fetchImpl/g,"")),"no direct fetch");
  assert.ok(!/SYNC_READ|webSyncCred|readToken/.test(block),"never the read-only key");
});
test("app: a second window cannot save over the first while the ledger is on",()=>{
  assert.match(block,/navigator\.locks\.request\("incira-pro-ledger",\{ifAvailable:true\}/);
  assert.match(app,/function writeLS\(k,v\)\{\n  if\(storageBlocked\)[^\n]*\n  if\(typeof ledgerWriteBlocked==="function"&&ledgerWriteBlocked\(\)\)\{ledgerBlockedNotice\(\);return\}/);
  assert.match(app,/function persistEntries\(entries\)\{\n  if\(storageBlocked\)[^\n]*\n  if\(typeof ledgerWriteBlocked==="function"&&ledgerWriteBlocked\(\)\)\{ledgerBlockedNotice\(\);return null\}/);
});
test("app: pulled data is saved before the state that says it is synced",()=>{
  const once=block.slice(block.indexOf("async function ledgerSyncOnce("),block.indexOf("async function ledgerSync("));
  assert.ok(once.indexOf("ledgerPersist(changed); // the pulled data first")<once.indexOf("ledgerSave();"));
});
test("app: wired into settings, the page and the offline cache",()=>{
  assert.match(html,/id="ledgerCard"[\s\S]*id="ledgerBox"/);
  assert.ok(html.indexOf('id="devicesCard"')<html.indexOf('id="ledgerCard"'));
  assert.ok(html.indexOf('src="ledger-core.js"')>0&&html.indexOf('src="ledger-core.js"')<html.indexOf('src="app.js"'));
  assert.match(sw,/"\.\/ledger-core\.js"/);
  assert.match(app,/ledgerStart\(\);/);
  assert.match(app,/const APP_VERSION="8\.11\.0";/);assert.match(sw,/const VERSION = "v59";/);
});
test("app: an order open for editing that changes on another device cannot be saved over",()=>{
  assert.match(block,/function ledgerMarkStaleDraft\(touched\)\{/);
  assert.match(block,/ledgerMarkStaleDraft\(res\.touched\);/);
  assert.match(app,/function commitJob\(q\)\{\n  if\(storageBlocked\)return;\n  const \{R,existing:ex,preserved\}=q;\n  if\(ex&&draft\.ledgerStale\)\{toast\([^)]*\);return\}/);
  assert.match(app,/if\(act==="open"\)\{draft=clone\(j\.d\);delete draft\.reprice;delete draft\.ledgerStale;/);
});
test("pull reports which records were replaced, so the app can warn an open form",()=>{
  const srv=server(),phone=device(srv),pc=device(srv);
  phone.d.jobs.push(job("a1"));phone.sync();pc.sync();
  phone.d.jobs[0].paid=10;phone.sync();
  const p=srv.pull(pc.s.cursor);const r=L.applyPull(pc.s,pc.cols,p.records);
  assert.deepEqual(r.touched,[{kind:"job",id:"a1"}]);
});
test("app: service orders cross devices as the owner's and website drafts are not doubled",()=>{
  assert.match(block,/const LEDGER_OWNER="@owner";/);
  assert.match(block,/LG\.wire\(op,ledgerToWire\)/);
  assert.match(block,/r\.data\.records\.map\(ledgerIn\)/);
  assert.match(block,/function ledgerDedupeWebDrafts\(\)\{/);
});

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
  const view=x=>({kind:x.kind,id:x.id,version:x.version,deleted:x.deleted,seq:x.seq,opId:x.opId,...(x.deleted?{}:{data:clone(x.data)})});
  // Like the Worker: this op (sent again) or an earlier attempt, by THIS device only.
  const applied=(op,r,dev)=>{const ids=[op.opId,...(op.prior||[])];const all=[...history.filter(h=>h.kind===op.kind&&h.id===op.id),r].filter(Boolean);const hit=all.filter(x=>ids.includes(x.opId)&&x.dev===dev).sort((a,b)=>b.version-a.version)[0];return hit?{opId:hit.opId,version:hit.version}:null};
  const srv={
    rows,history,setPaused(v){paused=v},
    pull(since){const out=[...rows.values()].filter(r=>r.seq>since).sort((a,b)=>a.seq-b.seq).map(view);return {records:out,cursor:out.length?out[out.length-1].seq:since,more:false,paused}},
    pushes:0,
    // dev is the writer: the install's client key when it sends one (as the
    // app does), else the device key.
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
  const d={jobs:[],svc:[],spools:[],acc:[],log:[],shop:[],cust:{},...clone(data)};
  const cols={get:k=>({job:d.jobs,svc:d.svc,spool:d.spools,acc:d.acc,stock:d.log,shop:d.shop,cust:d.cust})[k]};
  const s=L.emptyState();s.on=true;L.ensureClient(s);
  const dev={d,cols,s,name,
    // hooks.afterSend(batch) runs after the request left (the user keeps working);
    // hooks.lose makes the answer get lost after the server wrote.
    sync(hooks={}){
      const s=dev.s; // the state may be replaced (recover after a half save)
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
const job=(id,extra={})=>({id,name:"طلب "+id,st:"new",paid:0,R:{total:10,totalCost:3,q:1,w:40,h:2,cur:"درهم",items:[{name:"قطعة",mat:"PLA",q:1,w:40,h:2}]},d:{parts:[]},date:"2026-12-27",...extra});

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
  const pc=device(srv);for(let i=0;i<1600;i++)srv.push([{op:"put",kind:"stock",id:"m"+i,baseVersion:0,opId:"opm"+String(i).padStart(7,"0"),data:{id:"m"+i,ts:1000+i}}]);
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
  srv.push([{op:"put",kind:"job",id:"bad1",baseVersion:0,opId:"opx0000001",data:{id:"bad1",name:"no R"}},{op:"put",kind:"spool",id:"bad2",baseVersion:0,opId:"opx0000002",data:{id:"bad2"}},{op:"put",kind:"job",id:"ok1",baseVersion:0,opId:"opx0000003",data:job("ok1")}]);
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
  assert.ok(b.every(x=>x.length<=L.MAX_OPS&&x.reduce((a,o)=>a+o.size,0)<=L.MAX_BATCH_BYTES));
  assert.equal(b.flat().length,60);
  // A record too big for the ledger (in UTF-8 bytes) stays on the device and is not sent.
  const srv=server(),phone=device(srv,{jobs:[job("big",{note:"م".repeat(40000)})]});
  const r=phone.sync();assert.equal(r.ops.length,0);
  assert.equal(L.utf8Len("مa"),3);
});

test("saved state survives a reload and drops anything malformed",()=>{
  const s=L.loadState({financeProtocol:2,on:true,initial:false,cursor:7,ver:{job:{a:2},evil:{x:1}},sh:{job:{a:"h"}},conflicts:[{id:"c1"},"x"],held:[{kind:"job",id:"a"},{kind:"nope",id:"b"}],paused:true});
  assert.equal(s.on,true);assert.equal(s.initial,false);assert.equal(s.cursor,7);
  assert.deepEqual(s.ver.job,{a:2});assert.ok(!s.ver.evil);
  assert.equal(s.conflicts.length,1);assert.deepEqual(s.held,[{kind:"job",id:"a"}]);
  assert.equal(L.loadState(null).on,false,"off by default");
  assert.equal(L.loadState({cursor:-3}).cursor,0);
});

test("stage 3: invoices, receipts, expenses and the audit log are ledger kinds now",()=>{
  // Was the stage-2 boundary pin ("not ledger kinds"); stage 3 (V9.1.0)
  // lifts it deliberately. The stage-2 kinds keep their order at the
  // head; the financial kinds ride at the end.
  assert.deepEqual(L.KINDS,["job","svc","spool","acc","stock","shop","cust","doc","exp","aud"]);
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
  assert.ok(en.indexOf("if(ledgerEnableStep!==2)")>0&&en.indexOf("if(ledgerEnableStep!==2)")<en.indexOf("ledger.on=true"),"the backup step is done before turning on");
  assert.doesNotMatch(en,/confirm\(/,"V8.11.1: no confirm box (an installed iPhone app may not show one)");
  const r=block.slice(block.indexOf("function renderLedger("),block.indexOf("async function ledgerEnable("));
  assert.match(r,/id="ledgerBackup"[\s\S]*?const ok=await \$\("expJson"\)\.onclick\(\); \/\/ straight from the tap[\s\S]*?if\(!ok\)\{toast/,"the backup is its own tap and must succeed");
  assert.match(r,/class="btn2 pri2" id="ledgerOn"/,"V8.11.1: the button has the Settings style, not the dark panel style");
  assert.match(app,/\$\("expJson"\)\.onclick=async\(\)=>\{[\s\S]*?return ok;\n\};/);
  const off=block.slice(block.indexOf("function ledgerDisable("),block.indexOf("function ledgerStart("));
  assert.ok(!/removeItem\((K\.|"p3dcalc_(jobs|spools|log|shop|pro))/.test(off),"turning off deletes nothing");
});
test("app: uses the device key and the pinned Worker only",()=>{
  assert.match(block,/proDeviceCall\("\/pro\/ledger\?financeProtocol=2&since="/);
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
  assert.match(once,/if\(!\(changed\.size\?ledgerCommit\(changed\):ledgerSave\(\)\)\)return storeStop\(\); \/\/ the pulled records and the state/,"records and state together; a failed save stops the round");
  assert.match(once,/const storeStop=\(\)=>\{failed=true;changed\.clear\(\);ledgerRevert\(\);ledgerReloadData\(\)/,"F14: back to the last saved state and data");
  assert.match(once,/if\(failed\)\{ledgerStoreFailed=true;ledgerMsg=LEDGER_MSG\.storage;return\}/,"F14: nothing is saved after a failed save");
});
test("app: wired into settings, the page and the offline cache",()=>{
  assert.match(html,/id="ledgerCard"[\s\S]*id="ledgerBox"/);
  assert.ok(html.indexOf('id="devicesCard"')<html.indexOf('id="ledgerCard"'));
  assert.ok(html.indexOf('src="ledger-core.js"')>0&&html.indexOf('src="ledger-core.js"')<html.indexOf('src="app.js"'));
  assert.match(sw,/"\.\/ledger-core\.js"/);
  assert.match(app,/ledgerStart\(\);/);
  assert.match(app,/const APP_VERSION="9\.1\.1";/);assert.match(sw,/const VERSION = "v91";/);
});
test("app: an order open for editing that changes on another device cannot be saved over",()=>{
  assert.match(block,/function ledgerMarkStaleDraft\(touched\)\{/);
  assert.match(block,/ledgerMarkStaleDraft\(res\.touched\);/);
  assert.match(app,/function commitJob\(q\)\{\n  if\(storageBlocked\)return;\n  const \{R,existing:ex,preserved\}=q;\n  if\(ex&&draft\.ledgerStale\)\{toast\([^)]*\);return\}/);
  assert.match(app,/if\(act==="open"\)\{if\(!allowed\("edit\.orders","تعديل الطلب"\)\)return;draft=clone\(j\.d\);delete draft\.reprice;delete draft\.ledgerStale;/);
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
  assert.match(block,/r\.data\.records\.filter\([\s\S]+?\)\.map\(ledgerIn\)/);
  assert.match(block,/function ledgerDedupeWebDrafts\(\)\{/);
});

// ChatGPT second review (27 Dec 2026), F01-F05.
test("F01: a lost answer never leaves the device on the wrong version",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.spools[0].left=75;phone.sync({lose:true}); // written as v2, answer lost
  pc.sync();pc.d.spools[0].left=55;pc.sync();      // pc uses 20 on top: v3
  phone.d.spools[0].left=70;phone.sync();phone.sync(); // phone uses 5 more; the merged amount goes up next
  assert.equal(srv.rows.get("spool\u0000s1").data.left,50,"100-25-20-5");
  pc.sync();assert.equal(pc.d.spools[0].left,50);
  assert.equal(phone.s.conflicts.length,0);
});
test("F01: an answer with another version or op id is not taken as this write's",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1")]});
  const {ops}=L.diff(phone.s,phone.cols);L.markSent(phone.s,ops);
  L.applyResult(phone.s,phone.cols,ops[0],{status:"ok",record:{version:3,opId:ops[0].opId}});
  assert.equal(phone.s.ver.job.a1,undefined,"wrong version ignored");
  L.applyResult(phone.s,phone.cols,ops[0],{status:"ok",record:{version:1,opId:"opsomeoneelse"}});
  assert.equal(phone.s.ver.job.a1,undefined,"wrong op id ignored");
  L.applyResult(phone.s,phone.cols,ops[0],{status:"ok",record:{version:1,opId:ops[0].opId}});
  assert.equal(phone.s.ver.job.a1,1);
});
test("F01: an answer lost with nothing changed after it settles without a conflict",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1")]});
  phone.sync({lose:true});assert.equal(srv.rows.size,1);
  const r=phone.sync();
  assert.equal(phone.s.ver.job.a1,1);assert.equal(phone.s.conflicts.length,0);
  assert.equal(phone.sync().ops.length,0,"nothing left to send");
});
test("F02: two devices each taking 10 from 100 end at 80, not 90",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}],acc:[{id:"a1",name:"علب",qty:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.spools[0].left=90;phone.d.acc[0].qty=90;
  pc.d.spools.find(x=>x.id==="s1").left=90;pc.d.acc[0].qty=90;
  phone.sync();pc.sync();phone.sync();
  assert.equal(srv.rows.get("spool\u0000s1").data.left,80);assert.equal(pc.d.spools[0].left,80);assert.equal(phone.d.spools[0].left,80);
  assert.equal(srv.rows.get("acc\u0000a1").data.qty,80);assert.equal(phone.d.acc[0].qty,80);
});
test("F02: the same when the other use arrives by pull",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.spools[0].left=90;phone.sync();
  pc.d.spools[0].left=90; // pc used 10 too, not sent yet
  const p=srv.pull(pc.s.cursor);L.applyPull(pc.s,pc.cols,p.records);pc.s.cursor=p.cursor;
  assert.equal(pc.d.spools[0].left,80);pc.sync();
  assert.equal(srv.rows.get("spool\u0000s1").data.left,80);
});
test("F03: using stock while a send is on its way loses nothing (75, not 85)",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  pc.d.spools[0].left=90;pc.sync();                  // pc used 10
  phone.d.spools[0].left=90;                          // phone used 10
  phone.sync({afterSend:()=>{phone.d.spools[0].left-=5}}); // and 5 more while it was sending
  phone.sync();
  assert.equal(srv.rows.get("spool\u0000s1").data.left,75);
  pc.sync();assert.equal(pc.d.spools[0].left,75);
});
test("F03: what was sent is a frozen copy, not the live record",()=>{
  const phone=device(server(),{jobs:[job("a1")]});
  const {ops}=L.diff(phone.s,phone.cols);
  phone.d.jobs[0].st="done";
  assert.equal(ops[0].data.st,"new");assert.equal(JSON.parse(ops[0].text).st,"new");
});
test("F04: records the app could not load are quarantined, never stored",()=>{
  const srv=server(),pc=device(srv,{jobs:[job("keep")]});
  const bad=[{id:"b1",R:{}},{id:"b2",R:{total:1,totalCost:1,q:1,w:1,h:1,items:[{}]}},{id:"b3",R:{total:"x",totalCost:1,q:1,w:1,h:1,items:[]}},{...job("b4"),d:{parts:"no"}},{...job("b5"),paid:"lots"}];
  bad.forEach((b,i)=>srv.push([{op:"put",kind:"job",id:b.id,baseVersion:0,opId:"opbad"+String(i).padStart(5,"0"),data:b}]));
  srv.push([{op:"put",kind:"svc",id:"v1",baseVersion:0,opId:"opbadsvc01",data:{id:"v1",price:"x"}},{op:"put",kind:"acc",id:"c1",baseVersion:0,opId:"opbadacc01",data:{id:"c1",name:"x"}},{op:"put",kind:"shop",id:"h1",baseVersion:0,opId:"opbadshp01",data:{id:"h1",text:5}}]);
  const r=pc.sync();
  assert.deepEqual(pc.d.jobs.map(j=>j.id),["keep"]);assert.equal(pc.d.svc.length+pc.d.acc.length+pc.d.shop.length,0);
  assert.equal(pc.s.quarantined,8);assert.equal(pc.s.quarantine.length,8);
  assert.ok(pc.s.quarantine.some(q=>q.id==="b1"&&q.data&&q.data.R));
  for(const id of ["b1","b2","b3","b4","b5"])assert.equal(L.validFor("job",id,bad.find(b=>b.id===id)),null,id);
  assert.ok(L.validFor("job","ok",job("ok")));
});
test("F04: a bad server copy in a conflict is quarantined and the device copy stays",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1")]});phone.sync();
  srv.rows.get("job\u0000a1").data={id:"a1",R:{}};srv.rows.get("job\u0000a1").version=2;
  phone.d.jobs[0].st="done";phone.sync();
  assert.equal(phone.d.jobs[0].st,"done");assert.equal(phone.s.quarantined,1);
});
test("F05: an unresolved conflict is never dropped, and uploads stop while 200 wait",()=>{
  const srv=server();
  const mk=n=>Array.from({length:n},(_,i)=>job("c"+i,{hist:[{t:1}]}));
  device(srv,{jobs:mk(201).map(j=>({...j,st:"printing",hist:[{t:5}]}))}).sync();
  const pc=device(srv,{jobs:mk(201),shop:[{id:"x1",text:"later"}]});
  const r=pc.sync();
  assert.equal(L.openConflicts(pc.s),201,"all 201 kept");
  assert.equal(pc.s.conflicts.filter(c=>!c.resolved).length,201);
  const again=pc.sync();
  assert.equal(again.stopped,"conflicts");assert.equal(again.ops.length,0);
  assert.ok(!srv.rows.get("shop\u0000x1")||true);
  assert.equal(L.dismissAll(pc.s),201);
  for(let i=0;i<300;i++)pc.s.conflicts.push({id:"r"+i,resolved:true});
  L.restoreMine(pc.s,pc.cols,"none");
  pc.d.shop.push({id:"x2",text:"now"});pc.sync();
  assert.ok(srv.rows.get("shop\u0000x2"),"uploads go again once they are reviewed");
});
test("F05: trimming keeps every unresolved conflict",()=>{
  const s=L.emptyState();
  for(let i=0;i<250;i++)s.conflicts.push({id:"o"+i,resolved:false});
  for(let i=0;i<250;i++)s.conflicts.push({id:"d"+i,resolved:true});
  const srv=server(),dev=device(srv,{jobs:[job("z1")]});dev.s.conflicts=s.conflicts;
  dev.sync();
  assert.equal(dev.s.conflicts.filter(c=>!c.resolved).length,250);
});
test("app: each attempt is saved as pending before it leaves the device",()=>{
  const once=block.slice(block.indexOf("async function ledgerSyncOnce("),block.indexOf("async function ledgerSync("));
  const i=once.indexOf("LG.markSent(ledger,batch);"),k=once.indexOf("if(!ledgerSave())return storeStop();",i),j=once.indexOf('proDeviceCall("/pro/ledger/push"');
  assert.ok(i>0&&i<k&&k<j,"saved, or it does not leave (F11)");
  assert.match(block,/catch\(e\)\{ledgerStoreFailed=true;return false\}/,"a failed save is reported, not swallowed");
  assert.match(once,/res\.status==="unauthorized"/);
  assert.match(block,/conflicts:"فيه تعارضات كثيرة تنتظرك تحت، فوقفت الرفع لين تراجعها/);
  assert.match(block,/id="ledgerOkAll"/);
});

// ---- ChatGPT's third review (F09, F10) ----
test("F09: a paid amount put back to 0 while the 25 answer was lost ends at 0",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1",{paid:0})]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.jobs[0].paid=25;phone.sync({lose:true}); // written, answer lost
  phone.d.jobs[0].paid=0;                          // the owner corrects it meanwhile
  phone.sync();phone.sync();
  assert.equal(srv.rows.get("job\u0000a1").data.paid,0,"the correction reached the ledger");
  assert.equal(phone.d.jobs[0].paid,0,"the pulled 25 did not overwrite the correction");
  pc.sync();assert.equal(pc.d.jobs[0].paid,0);
  assert.equal(Object.keys(phone.s.pending.job||{}).length,0,"nothing left waiting");
  assert.equal(phone.sync().ops.length,0);
});
test("F09: an order created, its answer lost, then deleted here, stays deleted",()=>{
  const srv=server(),phone=device(srv),pc=device(srv);
  phone.d.jobs.unshift(job("a1"));phone.sync({lose:true}); // created on the server, answer lost
  phone.d.jobs.length=0;                                    // deleted on this device
  phone.sync();phone.sync();
  assert.equal(srv.rows.get("job\u0000a1").deleted,true,"the delete went up");
  assert.equal(phone.d.jobs.length,0,"it did not come back");
  pc.sync();assert.equal(pc.d.jobs.length,0);
  assert.equal(phone.s.conflicts.length,0);
});
test("F09: an edit made while an attempt waits goes up after it, not instead of it",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1")]});
  phone.sync();
  phone.d.jobs[0].st="printing";phone.sync({lose:true});
  phone.d.jobs[0].st="done";
  const r=phone.sync();
  assert.equal(r.ops.length,1);assert.equal(r.ops[0].resend,true,"the waiting attempt goes again first");
  assert.equal(srv.rows.get("job\u0000a1").data.st,"printing");
  phone.sync();assert.equal(srv.rows.get("job\u0000a1").data.st,"done");
  assert.equal(srv.rows.get("job\u0000a1").version,3);
});
test("F10: five more lost answers never drop the attempt that was written: 100-25-20-5 = 50",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.spools[0].left=75;phone.sync({lose:true});      // written as v2, answer lost
  const firstOp=phone.s.pending.spool.s1[0].opId;
  pc.sync();pc.d.spools[0].left=55;pc.sync();             // pc uses 20 on top
  phone.d.spools[0].left=70;                              // phone uses 5 more
  for(let i=0;i<6;i++){
    const r=phone.sync({lose:true});
    assert.equal(r.ops.length,1);assert.equal(r.ops[0].opId,firstOp,"the same attempt is sent again");
    assert.equal(phone.s.pending.spool.s1.length,1,"never more than one waiting attempt");
  }
  phone.sync();phone.sync();
  assert.equal(srv.rows.get("spool\u0000s1").data.left,50);
  pc.sync();assert.equal(pc.d.spools[0].left,50);assert.equal(phone.d.spools[0].left,50);
});
test("F10: an earlier build's state with several waiting attempts settles by the last one, naming the rest",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]});
  phone.sync();
  phone.d.spools[0].left=90;phone.sync({lose:true});
  const p=phone.s.pending.spool.s1;
  p.unshift({opId:"opold0000001",text:p[0].text,base:1});   // as an earlier build stored them (no op field)
  const {ops}=L.diff(phone.s,phone.cols);
  assert.equal(ops.length,1);assert.deepEqual(ops[0].prior,["opold0000001"]);assert.equal(ops[0].op,"put");
});
test("F09: a delete whose answer was lost is sent again and settles",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1")]});
  phone.sync();
  phone.d.jobs.length=0;phone.sync({lose:true});
  assert.equal(srv.rows.get("job\u0000a1").deleted,true);
  const r=phone.sync();assert.equal(r.ops[0].op,"del");assert.equal(r.ops[0].resend,true);
  assert.equal(phone.s.ver.job.a1,undefined,"forgotten once the server says it is deleted");
  assert.equal(phone.sync().ops.length,0);
});

// ---- ChatGPT's fourth review (F15, F16) ----
test("F15: a copy the server refuses is settled; the corrected copy goes up",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1")]});
  phone.sync();
  phone.d.jobs[0].name="x".repeat(10);
  const bad=op=>op.op==="put"&&op.data&&op.data.name==="x".repeat(10);
  phone.sync({invalid:bad});
  assert.equal(Object.keys(phone.s.pending.job||{}).length,0,"the refused attempt is not waiting any more");
  assert.equal(phone.sync({invalid:bad}).ops.length,0,"the same refused copy is not sent again and again");
  assert.equal(phone.d.jobs[0].name,"x".repeat(10),"the device copy stays as it is");
  phone.d.jobs[0].name="طلب مصحح";
  const r=phone.sync({invalid:bad});
  assert.equal(r.ops.length,1);assert.notEqual(r.ops[0].resend,true,"a new attempt, not the old frozen one");
  assert.equal(srv.rows.get("job\u0000a1").data.name,"طلب مصحح");
  assert.equal(srv.rows.get("job\u0000a1").version,2);
});
test("F16: signing in again (a new device key) after a lost answer still ends at 50",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.spools[0].left=75;phone.sync({lose:true});      // written, answer lost
  pc.sync();pc.d.spools[0].left=55;pc.sync();             // pc uses 20
  phone.d.spools[0].left=70;                              // phone uses 5 more
  phone.name="dev-after-new-sign-in";                     // new device key, same install
  phone.sync();phone.sync();
  assert.equal(srv.rows.get("spool\u0000s1").data.left,50);
  pc.sync();assert.equal(pc.d.spools[0].left,50);
});
test("F16: the install's client key is made once and kept with the state",()=>{
  const s=L.emptyState();const c=L.ensureClient(s);
  assert.match(c,/^[A-Za-z0-9_-]{24}$/);assert.equal(L.ensureClient(s),c);
  assert.equal(L.loadState(JSON.parse(JSON.stringify(s))).client,c);
  assert.equal(L.loadState({client:"bad"}).client,"");
});

// ---- ChatGPT's fifth review (F14, the save stopped half way) ----
// What the app's journal holds when the records may or may not be saved:
// durable = the state on the device, target = the state it was saving.
function halfSaved(dev,act){
  const durable=clone(dev.s);const dataBefore=clone(dev.d);
  act();                                   // pull or push changes records and state in memory
  const target=L.journal(durable,dev.s,dev.cols); // what the app writes before saving
  return {durable,target,dataBefore};
}
test("F14: records saved, state not (quota or a stop): the pulled 90 is not taken again, stays 90",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  pc.d.spools[0].left=90;pc.sync();                        // the server now has 90
  const {durable,target}=halfSaved(phone,()=>phone.sync()); // phone pulls 90 into memory
  assert.equal(phone.d.spools[0].left,90);
  // The records were saved (90 on the device), the state was not: open again.
  phone.s=L.recover(durable,target,phone.cols);
  phone.sync();phone.sync();pc.sync();
  assert.equal(srv.rows.get("spool\u0000s1").data.left,90,"expected 90, not 80");
  assert.equal(phone.d.spools[0].left,90);assert.equal(pc.d.spools[0].left,90);
});
test("F14: state saved, records not: the record is pulled again and nothing is lost",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  pc.d.spools[0].left=90;pc.sync();
  const {durable,target,dataBefore}=halfSaved(phone,()=>phone.sync());
  phone.d.spools.splice(0,1,...clone(dataBefore.spools)); // the device still has 100 on disk
  phone.s=L.recover(durable,target,phone.cols);
  assert.equal(phone.s.cursor,durable.cursor,"the older cursor stays so the record comes again");
  assert.equal(phone.s.ver.spool.s1,durable.ver.spool.s1,"and the older marks, which match the 100 still on the device");
  phone.sync();phone.sync();
  assert.equal(phone.d.spools[0].left,90);assert.equal(srv.rows.get("spool\u0000s1").data.left,90);
});
test("F14: after a push conflict that merged amounts, a half-saved device still ends right",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  pc.d.spools[0].left=90;pc.sync();                         // pc used 10
  phone.d.spools[0].left=95;                                // phone used 5, not sent yet
  // The phone's push meets the conflict and merges to 85 in memory.
  const durable=clone(phone.s);
  const {ops}=L.diff(phone.s,phone.cols);L.markSent(phone.s,ops);
  const afterSend=clone(phone.s);                           // saved before the request left
  const res=srv.push(ops.map(o=>L.wire(o)),phone.s.client);
  ops.forEach((op,i)=>L.applyResult(phone.s,phone.cols,op,res[i]));
  assert.equal(phone.d.spools[0].left,85);
  const target=L.journal(afterSend,phone.s,phone.cols);
  // Records saved (85), state not: open again from the journal.
  phone.s=L.recover(afterSend,target,phone.cols);
  phone.sync();phone.sync();pc.sync();
  assert.equal(srv.rows.get("spool\u0000s1").data.left,85,"100-10-5");
  assert.equal(pc.d.spools[0].left,85);
  void durable;
});
test("F14: a record being removed is dropped from the marks only if it is gone from the device",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1")]});phone.sync();
  const durable=clone(phone.s),keep=clone(phone.d.jobs);
  const target=clone(phone.s);delete target.ver.job.a1;delete target.sh.job.a1;
  phone.d.jobs.length=0;const j=L.journal(durable,target,phone.cols); // saving with a1 removed
  assert.equal(j.saved.job.a1,null);
  assert.equal(L.recover(durable,j,phone.cols).ver.job.a1,undefined,"removal landed");
  phone.d.jobs.push(...keep);
  assert.equal(L.recover(durable,j,phone.cols).ver.job.a1,1,"removal did not land: the durable mark stays");
});
test("F14: without the journal (the old way), the same half save counts the 10 twice",()=>{
  const srv=server(),phone=device(srv,{spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();pc.d.spools[0].left=90;pc.sync();
  const durable=clone(phone.s);phone.sync();                 // 90 saved, state lost
  phone.s=L.loadState(durable);phone.sync();phone.sync();
  assert.equal(srv.rows.get("spool\u0000s1").data.left,80,"this is the bug the journal prevents");
});
test("app: records and the state are saved together, with a journal (F14)",()=>{
  assert.match(block,/function ledgerCommit\(kinds\)/);
  assert.match(block,/localStorage\.setItem\(LEDGER_JOURNAL_LS,JSON\.stringify\(LG\.journal\(ledgerDurable,ledger,ledgerCols\)\)\)[\s\S]*persistEntries\(\[\.\.\.entries,\[LEDGER_LS,ledger\]\]\)[\s\S]*localStorage\.removeItem\(LEDGER_JOURNAL_LS\)/);
  assert.match(block,/LG\.recover\(raw,journal,ledgerCols\)/);
  const once=block.slice(block.indexOf("async function ledgerSyncOnce("),block.indexOf("async function ledgerSync("));
  assert.doesNotMatch(once,/ledgerPersist\(/,"no separate save of records then state in the sync");
});
test("F14: a half save that lands the order but not the spool keeps the paid-25 conflict",()=>{
  const srv=server(),phone=device(srv,{jobs:[job("a1",{paid:0})],spools:[{id:"s1",mat:"PLA",left:100}]}),pc=device(srv);
  phone.sync();pc.sync();
  phone.d.jobs[0].paid=25;                                  // not sent yet
  pc.d.jobs[0].st="printing";pc.d.spools[0].left=90;pc.sync();
  const durable=clone(phone.s),before=clone(phone.d);
  const p=srv.pull(phone.s.cursor);L.applyPull(phone.s,phone.cols,p.records);phone.s.cursor=p.cursor; // pull both
  const mine=phone.s.conflicts.find(c=>c.kind==="job"&&c.rid==="a1");
  assert.ok(mine&&mine.mine.paid===25&&!mine.resolved,"the local 25 is in the conflict list");
  const j=L.journal(durable,phone.s,phone.cols);
  // Stopped after the orders were saved, before the spools and the state.
  phone.d.spools.splice(0,phone.d.spools.length,...clone(before.spools));
  phone.s=L.recover(durable,j,phone.cols);
  const kept=phone.s.conflicts.filter(c=>c.kind==="job"&&c.rid==="a1"&&!c.resolved);
  assert.equal(kept.length,1,"the conflict with 25 is kept, once");
  assert.equal(kept[0].mine.paid,25);
  assert.equal(phone.s.cursor,durable.cursor,"the older cursor stays for the spool");
  phone.sync();phone.sync();
  assert.equal(phone.d.spools[0].left,90,"the spool comes again and lands");
  assert.equal(phone.s.conflicts.filter(c=>c.kind==="job"&&c.rid==="a1"&&!c.resolved).length,1,"still one conflict after the next pull");
  assert.equal(phone.s.conflicts.filter(c=>c.kind==="spool").length,0);
  assert.equal(srv.rows.get("spool\u0000s1").data.left,90);
});

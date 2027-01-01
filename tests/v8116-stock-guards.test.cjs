const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const PRO=require(path.join(__dirname,'../pro.js'));
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');

// 8.11.6 stock guards, run against the REAL app.js functions in a VM:
//  (1) entering production with a weightless part warns BEFORE any deduction
//      and names the parts — fill-first keeps the status, continue deducts
//      only the weighted parts (owner rule: warn and propose, never block
//      silently, never pass silently);
//  (2) «فشلت الطبعة» from an order opens the existing failSheet pre-filled
//      with the order's spool + grams + the order itself (same sheet, same
//      handler, same `fail` log — no parallel path).
function slice(from,to){
  const a=source.indexOf(from), b=source.indexOf(to,a);
  assert.ok(a>=0&&b>a,`slice ${from} … ${to}`);
  return source.slice(a,b);
}
const segStatus=slice('function setStatus(','function setJobPaid(');
const segFail=slice('function jobFailPref(','$("buyBtn")');

let captured=null, closedCount=0;
const toasts=[];
function fakeBody(fields={}){
  const btns={};
  return {_btns:btns,querySelector(sel){
    const m=sel.match(/\[data-o="(\w+)"\]/);if(m)return btns[m[1]]||(btns[m[1]]={});
    const n=sel.match(/\[name="(\w+)"\]/);if(n)return fields[n[1]]||(fields[n[1]]={value:""});
    return {};
  }};
}
const ctx={
  PRO,STATUS:PRO.STATUS,NEXT:PRO.NEXT,isOpen:PRO.isOpen,
  storageBlocked:false,jobs:[],spools:[],log:[],audit:[],
  pro:{users:[{id:"u1",name:"Owner",role:"owner"}],cur:"u1"},
  K:{jobs:"jobs",spl:"spl",log:"log",audit:"audit"},
  mats:[{n:"PLA",d:1.24,p:120},{n:"PETG",d:1.27,p:95}],
  uid:()=>"id"+Math.random().toString(36).slice(2,9),
  clone:o=>JSON.parse(JSON.stringify(o)),
  num:(v,d=0)=>{const x=parseFloat(String(v==null?"":v).replace(",","."));return isFinite(x)?x:d},
  esc:s=>String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),
  fmt:(v,d=2)=>Number(v||0).toFixed(d),
  gtxt:g=>g+"g",
  sheet:(title,html,mount)=>{captured={title,html,mount}},
  closeSheet:()=>{closedCount++},
  toast:(...a)=>{toasts.push(a)},
  persistEntries:()=>{},refreshAll:()=>{},renderParts:()=>{},saveStock:()=>{},
  shopAuto:()=>[],activeInv:()=>null,
  addLog:e=>{ctx.log.push({id:"log"+ctx.log.length,t:Date.now(),...e})},
  purgeOf:d=>d&&d.purge!=null&&d.purge!==""?ctx.num(d.purge):0,
  spoolLabel:s=>`${s.mat} ${s.color||""} — باقي ${s.left}g`,
  console,
};
vm.createContext(ctx);
vm.runInContext(segStatus,ctx);
vm.runInContext(segFail,ctx);

const plain=o=>JSON.parse(JSON.stringify(o)); // VM-realm objects fail deepStrictEqual on prototypes alone
const spool=(id,left,color="أبيض")=>({id,mat:"PLA",color,left,size:1000,empty:250,price:120,bought:"2026-12-01"});
const job=(parts,extra={})=>({id:"j1",name:"طلب تجريبي",st:"confirmed",used:false,ded:[],paid:0,
  R:{total:100,cur:"درهم",w:0,h:0},d:{parts,purge:""},hist:[],...extra});
function reset(jobs,spools){ctx.jobs=jobs;ctx.spools=spools;ctx.log=[];ctx.audit=[];captured=null;closedCount=0;toasts.length=0}

test('version pins: 9.0.7 / sw v91',()=>{
  assert.match(source,/const APP_VERSION="9\.0\.7";/);
  assert.match(sw,/const VERSION = "v91";/);
});

test('zero-weight part: warning sheet appears BEFORE any deduction and names the part',()=>{
  const s1=spool("s1",1000);
  const j=job([{name:"غطاء",mat:0,w:100,qty:1,spool:"s1"},{name:"قاعدة",mat:0,w:"",qty:1,spool:"s1"}]);
  reset([j],[s1]);
  ctx.setStatus(j,"printing");
  assert.ok(captured,"a sheet must open");
  assert.match(captured.title,/بلا وزن/);
  assert.match(captured.html,/قاعدة/);
  assert.match(captured.html,/PLA/);
  assert.match(captured.html,/أعبّي الوزن أولًا/);
  assert.match(captured.html,/كمّل — بلا خصم لهالقطع/);
  // nothing moved yet: status, stock, used flag and log all untouched
  assert.equal(j.st,"confirmed");
  assert.equal(s1.left,1000);
  assert.ok(!j.used);
  assert.equal(ctx.log.filter(e=>e.type==="use").length,0);
});

test('zero-weight part: «أعبّي الوزن أولًا» keeps the status and deducts nothing',()=>{
  const s1=spool("s1",1000);
  const j=job([{name:"غطاء",mat:0,w:100,qty:1,spool:"s1"},{name:"",mat:0,w:0,qty:1,spool:"s1"}]);
  reset([j],[s1]);
  ctx.setStatus(j,"printing");
  assert.ok(captured);
  assert.match(captured.html,/قطعة 2/); // unnamed part falls back to its position
  const body=fakeBody();captured.mount(body);
  body._btns.fill.onclick();
  assert.equal(j.st,"confirmed");
  assert.equal(s1.left,1000);
  assert.ok(!j.used);
});

test('zero-weight part: «كمّل» proceeds and deducts only the weighted parts',()=>{
  const s1=spool("s1",1000);
  const j=job([{name:"غطاء",mat:0,w:100,qty:1,spool:"s1"},{name:"قاعدة",mat:0,w:"",qty:1,spool:"s1"}]);
  reset([j],[s1]);
  ctx.setStatus(j,"printing");
  const body=fakeBody();captured.mount(body);
  body._btns.cont.onclick();
  assert.equal(j.st,"printing");
  assert.equal(s1.left,900);
  assert.equal(j.used,true);
  assert.deepEqual(plain(j.ded.map(d=>[d.id,d.g])),[["s1",100]]);
  const use=ctx.log.filter(e=>e.type==="use");
  assert.equal(use.length,1);assert.equal(use[0].g,100);
});

test('all parts weighted: no warning sheet, flow exactly as before',()=>{
  const s1=spool("s1",1000);
  const j=job([{name:"غطاء",mat:0,w:50,qty:2,spool:"s1"}]);
  reset([j],[s1]);
  ctx.setStatus(j,"printing");
  assert.equal(captured,null);
  assert.equal(j.st,"printing");
  assert.equal(s1.left,900);
  assert.equal(j.used,true);
});

test('jobFailPref: a deducted order pre-fills its biggest deducted spool and that spool\'s grams',()=>{
  const j=job([],{used:true,ded:[{id:"s1",g:80,mat:"PLA"},{id:"s2",g:20,mat:"PLA"},{id:"s1",g:5,mat:"PLA",purge:1}]});
  const pf=ctx.jobFailPref(j);
  assert.deepEqual(plain(pf),{spool:"s1",g:85,job:"j1"});
});

test('jobFailPref: an undeducted order pre-fills the calculated grams and the part\'s spool',()=>{
  const j=job([{name:"غطاء",mat:0,w:50,qty:2,spool:"s2"}],{d:{parts:[{name:"غطاء",mat:0,w:50,qty:2,spool:"s2"}],purge:"10"}});
  reset([j],[spool("s1",1000),spool("s2",500)]);
  const pf=ctx.jobFailPref(j);
  assert.deepEqual(plain(pf),{spool:"s2",g:110,job:"j1"});
});

test('fail from an order: sheet pre-filled (spool, grams, order) and saving deducts + logs fail',()=>{
  const s1=spool("s1",1000), s2=spool("s2",500,"أسود");
  const j=job([],{used:true,st:"printing",ded:[{id:"s1",g:80,mat:"PLA"}]});
  reset([j],[s1,s2]);
  ctx.failSheet(ctx.jobFailPref(j));
  assert.ok(captured);
  assert.match(captured.html,/<option value="s1" selected>/);
  assert.match(captured.html,/name="g"[^>]*value="80"/);
  assert.match(captured.html,/<option value="j1" selected>/);
  const fields={sp:{value:"s1"},g:{value:"80"},job:{value:"j1"},note:{value:""}};
  const body=fakeBody(fields);captured.mount(body);
  body._btns.ok.onclick();
  assert.equal(s1.left,920);
  const fail=ctx.log.filter(e=>e.type==="fail");
  assert.equal(fail.length,1);
  assert.equal(fail[0].g,80);assert.equal(fail[0].spool,"s1");assert.equal(fail[0].job,"j1");
});

test('fail from the stock page is unchanged: no pre-fill, manual entry still deducts + logs',()=>{
  const s1=spool("s1",1000), s2=spool("s2",500,"أسود");
  reset([job([])],[s1,s2]);
  ctx.failSheet();
  assert.ok(captured);
  assert.ok(!/ selected/.test(captured.html),"no spool or order pre-selected");
  assert.ok(!/name="g"[^>]*value=/.test(captured.html),"grams field stays empty");
  const fields={sp:{value:"s2"},g:{value:"30"},job:{value:""},note:{value:""}};
  const body=fakeBody(fields);captured.mount(body);
  body._btns.ok.onclick();
  assert.equal(s2.left,470);
  const fail=ctx.log.filter(e=>e.type==="fail");
  assert.equal(fail.length,1);assert.equal(fail[0].g,30);assert.equal(fail[0].job,"");
});

test('failSheet(spoolId) string prefill from the spool sheet still selects only that spool',()=>{
  reset([job([])],[spool("s1",1000),spool("s2",500,"أسود")]);
  ctx.failSheet("s2");
  assert.ok(captured);
  assert.match(captured.html,/<option value="s2" selected>/);
  assert.ok(!/name="g"[^>]*value=/.test(captured.html));
  assert.ok(!/<option value="j1" selected>/.test(captured.html));
});

test('order card + actions wiring (source): fail button only in production states, routed to the pre-filled sheet',()=>{
  assert.match(source,/\(j\.st==="printing"\|\|j\.st==="ready"\)&&canFin\("edit\.stock"\)\?`<button type="button" class="next alt" data-act="fail">فشلت الطبعة<\/button>`/);
  assert.match(source,/if\(act==="fail"&&allowed\("edit\.stock","تسجيل فشل الطبعة"\)\)failSheet\(jobFailPref\(j\)\);/);
  assert.match(source,/if\(a==="fail"\)failSheet\(jobFailPref\(j\)\);/);
  assert.ok(!source.includes("failSheet(sp&&sp.id)"),"the queue's spool-only prefill is replaced by the full order prefill");
  assert.match(source,/if\(move==="use"&&!opts\.zeroOk\)\{/);
});


test('print-linked order cannot pre-fill another debit; manual unrelated failure remains available',()=>{
  const s1=spool("s1",970);
  const j=job([],{used:true,st:"ready",ded:[{id:"s1",g:30,mat:"PLA"}],printSync:{source:"simplyprint",uid:"completed",grams:30}});
  reset([j],[s1]);
  ctx.failSheet(ctx.jobFailPref(j));
  assert.equal(captured,null);assert.equal(s1.left,970);assert.equal(ctx.log.length,0);
  ctx.setStatus(j,"printing");
  assert.equal(j.st,"ready");assert.equal(s1.left,970);
  ctx.failSheet();
  assert.ok(captured);assert.ok(!captured.html.includes('value="j1"'));
  const body=fakeBody({sp:{value:"s1"},g:{value:"5"},job:{value:""},note:{value:"additional waste"}});
  captured.mount(body);body._btns.ok.onclick();
  assert.equal(s1.left,965);assert.equal(ctx.log[0].type,"fail");assert.equal(ctx.log[0].job,"");
});

test('open manual failure sheet cannot debit after a concurrent SimplyPrint completion',()=>{
  const s1=spool("s1",1000),j=job([],{used:true,st:"printing",ded:[{id:"s1",g:30,mat:"PLA"}]});
  reset([j],[s1]);ctx.failSheet(ctx.jobFailPref(j));
  const body=fakeBody({sp:{value:"s1"},g:{value:"30"},job:{value:"j1"},note:{value:""}});captured.mount(body);
  j.st="ready";j.printSync={source:"simplyprint",uid:"completed",grams:30};s1.left=970;
  body._btns.ok.onclick();assert.equal(s1.left,970);assert.equal(ctx.log.length,0);
});

// V8.11.1 — two changes approved by Talal (28 Dec 2026):
//  1) Save-ask: a NEW calculation holding a borrowed idea part («تجربة»)
//     asks «طلب ولا تجربة؟» before it can become an order. «تجربة» writes
//     nothing to jobs; «احفظ كطلب» commits exactly as before, tag included.
//     No idea part → direct save. Editing an existing order → no ask.
//  2) Navigation: «طلب جديد» keeps only the six services. «مسودات الخدمات»
//     gets its own button in the orders tab; «استيراد/مزامنة طلبات الموقع»
//     move into the «وارد الموقع» sheet — same functions, new doors only.
// Synthetic data only.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');

function slice(from,to){
  const s=source.indexOf(from),e=source.indexOf(to,s);
  assert.ok(s>=0&&e>s,'slice '+from);
  return source.slice(s,e);
}
const SLICE_PRICE=slice('/* BEGIN ORDER PRICE SAFETY */','/* END ORDER PRICE SAFETY */');
const SLICE_ORDERS=slice('const strip=','function dueChip');
const SLICE_INBOX=slice('function inboxRows','function openPrintFromWeb');

function makeEl(){
  return {value:'',checked:false,innerHTML:'',textContent:'',hidden:false,disabled:false,
    classList:{add(){},remove(){},contains:()=>false},
    addEventListener(ev,fn){this['on'+ev]=fn},
    querySelector:()=>null,querySelectorAll:()=>[],closest:()=>null};
}
const R=parts=>({total:150,totalCost:60,w:200,h:2,q:1,cur:'درهم',mat:'PLA',items:[],adj:[],
  parts:parts.map(p=>[p.name||'',10]),kwh:0.5,pid:null});
const ideaPart={name:'ستاند كاميرا',w:'200',h:'2',qty:'1',mat:0,src:{t:'idea',n:'ستاند كاميرا',sz:[10,10,10]}};
const plainPart={name:'قطعة عادية',w:'200',h:'2',qty:'1',mat:0};

function setup(draft,jobs=[]){
  const sheets=[],toasts=[],persists=[];
  const body={els:{},
    querySelector(sel){return this.els[sel]??=makeEl()},
    querySelectorAll(){return []},
    addEventListener(ev,fn){this['on'+ev]=fn}};
  const c=vm.createContext({
    draft,jobs,spools:[],log:[],audit:[],storageBlocked:false,
    S:{cur:'درهم'},printers:[{id:'p1'}],purgeOf:()=>0,
    compute:d=>R(d.parts),
    clone:x=>JSON.parse(JSON.stringify(x)),
    num:(v,d)=>{const n=Number(v);return Number.isFinite(n)?n:(d||0)},
    fmt:v=>String(v),esc:String,uid:()=>'job1',today:()=>'2026-12-28',
    K:{jobs:'jobs',draft:'draft',spl:'spl',log:'log',audit:'audit'},
    sheet(t,h,m){sheets.push({title:t,html:h});if(m)m(body)},
    closeSheet(){},toast(m){toasts.push(m)},
    $(id){return null},
    histAdd(){},rcpSum:()=>0,restoreStock(){},useStock(){},stockSignature:()=>'sig',
    persistEntries(entries){persists.push(entries.map(e=>e[0]))},
    fillTop(){},recalc(){},refreshAll(){},
    console:{log(){},error(){},warn(){}},
  });
  vm.runInContext(SLICE_PRICE,c);vm.runInContext(SLICE_ORDERS,c);
  return {c,sheets,toasts,persists,body};
}
const baseDraft=parts=>({name:'عميل تجريبي',phone:'',due:'',paid:0,parts});

test('save-ask: an idea part in a NEW calculation asks before saving; «احفظ كطلب» creates the order with the tag',()=>{
  const {c,sheets,body}=setup(baseDraft([{...ideaPart}]));
  c.saveJob();
  assert.equal(c.jobs.length,0,'nothing is saved before the answer');
  assert.equal(sheets.length,1);
  assert.equal(sheets[0].title,'طلب ولا تجربة؟');
  assert.match(sheets[0].html,/data-ask-order/);
  assert.match(sheets[0].html,/data-ask-trial/);
  // answer «احفظ كطلب» through the sheet body the harness mounted
  body.querySelector('[data-ask-order]').onclick();
  assert.equal(c.jobs.length,1,'the explicit «order» answer creates the order');
  assert.equal(c.jobs[0].d.parts[0].src.t,'idea','the «تجربة» tag travels with the part');
  assert.equal(c.jobs[0].R.total,150);
});
test('save-ask: «خليها تجربة» writes nothing to jobs and keeps the draft as the trial',()=>{
  const {c,persists,toasts,body}=setup(baseDraft([{...ideaPart}]));
  c.saveJob();
  assert.equal(c.jobs.length,0);
  body.querySelector('[data-ask-trial]').onclick();
  assert.equal(c.jobs.length,0,'a trial never enters the orders list');
  assert.ok(!persists.flat().includes('jobs'),'no jobs write was persisted');
  assert.equal(c.draft.parts[0].src.t,'idea','the draft keeps the borrowed part as the trial');
  assert.ok(toasts.some(m=>/بقيت تجربة/.test(m)),'a short confirmation says it stayed a trial');
});

test('save-ask: no idea part → direct save, no question',()=>{
  const {c,sheets}=setup(baseDraft([{...plainPart}]));
  c.saveJob();
  assert.equal(sheets.length,0,'no sheet is shown');
  assert.equal(c.jobs.length,1,'saved directly as before');
});

test('save-ask: editing an existing order updates directly, even with an idea part',()=>{
  const old={...baseDraft([{...ideaPart}]),editId:'j1'};
  const existing={id:'j1',name:'قديم',phone:'',due:'',paid:0,st:'new',used:false,
    d:JSON.parse(JSON.stringify(old)),R:{...R([ideaPart])},hist:[]};
  const draft={...baseDraft([{...ideaPart}]),editId:'j1',name:'اسم محدث'};
  const {c,sheets}=setup(draft,[existing]);
  c.saveJob();
  assert.ok(!sheets.some(s=>s.title==='طلب ولا تجربة؟'),'no ask when editing');
  assert.equal(c.jobs.length,1,'still one order');
  assert.equal(c.jobs[0].name,'اسم محدث','the edit was committed');
});

test('nav: «طلب جديد» sheet holds the six services only — the three buried entries are gone',()=>{
  const smart=slice('function openSmartOrder','$("newOrder").onclick');
  for(const label of ['طباعة ثلاثية الأبعاد','تنسيق مناسبات','دعوات إلكترونية','هدايا وتوزيعات','تصميم خاص','طلب آخر'])
    assert.match(smart,new RegExp(label),'service kept: '+label);
  assert.doesNotMatch(smart,/data-service-drafts|data-web-requests|data-web-sync/);
  assert.doesNotMatch(smart,/مسودات الخدمات|استيراد طلبات الموقع|مزامنة طلبات الموقع/);
});

test('nav: «مسودات الخدمات» has its own button in the orders tab, wired to openServiceDrafts',()=>{
  assert.match(html,/id="svcDraftsBtn"[^>]*>مسودات الخدمات<\/button>/);
  assert.match(source,/\$\("svcDraftsBtn"\)\.onclick=openServiceDrafts;/);
});

test('nav: the website inbox sheet carries import + sync buttons wired to the same functions',()=>{
  const inbox=slice('function openWebInbox','function renderInbox');
  assert.match(inbox,/data-inbox-import/);
  assert.match(inbox,/data-inbox-sync/);
  assert.match(inbox,/openWebRequestImport\(\)/);
  assert.match(inbox,/openWebSync\(\)/);
});

test('nav (behaviour): inbox import/sync buttons open the existing sheets',()=>{
  const calls={imp:0,syn:0};
  const sheets=[];
  const body={addEventListener(ev,fn){this['on'+ev]=fn}};
  const c=vm.createContext({
    pro:{cur:'u1',serviceDrafts:[{id:'d1',webId:'w1',user:'u1',name:'عميلة',phone:'+971501234567',type:'invite',price:0,paid:0,fields:[],status:'web-pending',created:1000}]},
    jobs:[],storageBlocked:false,roleBlocksView:()=>false,
    PRO:require('../pro.js'),
    SVC_TYPES:{invite:'دعوة رقمية'},esc:String,num:v=>Number(v)||0,fmt:v=>String(v),
    webWhatsAppHtml:()=>'',svcRemoveActions:()=>'',ordLabel:r=>r&&Number.isSafeInteger(r.ordNo)&&r.ordNo>=101?'INC-'+r.ordNo:'',
    openWebRequestImport(){calls.imp++},openWebSync(){calls.syn++},
    sheet(t,h,m){sheets.push({title:t,html:h});if(m)m(body)},
    console:{log(){},error(){},warn(){}},
  });
  vm.runInContext(SLICE_INBOX,c);
  c.openWebInbox();
  assert.match(sheets.at(-1).html,/data-inbox-import/);
  assert.match(sheets.at(-1).html,/data-inbox-sync/);
  body.onclick({target:{closest:sel=>sel==='[data-inbox-import]'?{}:null}});
  assert.equal(calls.imp,1,'import button opens the existing import sheet');
  body.onclick({target:{closest:sel=>sel==='[data-inbox-sync]'?{}:null}});
  assert.equal(calls.syn,1,'sync button opens the existing sync sheet');
});

// V8.9.0 — the complete order journey (Talal, 27 Dec 2026): a standalone
// website inbox with quick actions, WhatsApp contact before pricing, and an
// organized services list (stage chips, search, archive). The money and
// delete/cancel rules are the pre-existing ones — these tests prove the new
// surfaces reuse them unchanged. Synthetic data only.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const PRO=require('../pro.js');

function slice(from,to){
  const s=source.indexOf(from),e=source.indexOf(to,s);
  assert.ok(s>=0&&e>s,'slice '+from);
  return source.slice(s,e);
}
const SLICE_A=slice('const SERVICE_FIELDS=','let smartOrderPending');
const SLICE_B=slice('function parseWebRequests','/* END WEB ORDER SYNC */');
const SLICE_C=slice('function inboxRows','function openPrintFromWeb');

function makeEl(){
  return {value:'',checked:false,innerHTML:'',textContent:'',hidden:false,disabled:false,
    classList:{add(){},remove(){},contains:()=>false},
    addEventListener(ev,fn){this['on'+ev]=fn},
    querySelector:()=>null,querySelectorAll:()=>[],closest:()=>null};
}
function setup(drafts=[],docs={}){
  const store=new Map();
  const sheets=[];
  const body={els:{},
    querySelector(sel){return this.els[sel]??=makeEl()},
    querySelectorAll(){return []},
    addEventListener(ev,fn){this['on'+ev]=fn}};
  const c=vm.createContext({
    pro:{cur:'u1',serviceDrafts:drafts,users:[{id:'u1',role:'owner'}],acc:[]},
    jobs:[],storageBlocked:false,roleBlocksView:()=>false,curRole:()=>'owner',
    clone:x=>JSON.parse(JSON.stringify(x)),uid:()=>'x'+Math.random().toString(36).slice(2,8),
    savePro(){},sheet(t,h,m){sheets.push({title:t,html:h});if(m)m(body)},closeSheet(){},
    toast(){},esc:String,PRO,num:v=>Number(v)||0,money:v=>String(v),
    svcDocs:r=>docs[r.id]||[],
    allowed:()=>true,audit:[],writeLS:()=>{},K:{audit:'audit'},
    SVC_TYPES:{invite:'دعوة رقمية',event:'تنسيق مناسبة',print3d:'طباعة ثلاثية الأبعاد'},
    AbortController,setTimeout,clearTimeout,
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
    console:{log(){},error(){},warn(){}},
  });
  vm.runInContext(SLICE_A,c);vm.runInContext(SLICE_B,c);vm.runInContext(SLICE_C,c);
  return {c,sheets,body,store};
}
const web=(over={})=>({id:'d1',webId:'aaaaaaaa-1111-4111-8111-111111111111',user:'u1',name:'عميلة',phone:'+971501234567',type:'invite',price:0,paid:0,fields:[],status:'web-pending',created:1000,...over});

test('intlPhoneDigits accepts full international numbers only',()=>{
  const {c}=setup();
  assert.equal(c.intlPhoneDigits('+971501234567'),'971501234567');
  assert.equal(c.intlPhoneDigits('+96591234567'),'96591234567');
  assert.equal(c.intlPhoneDigits('00971501234567'),'971501234567');
  assert.equal(c.intlPhoneDigits('0501234567'),null);
  assert.equal(c.intlPhoneDigits('501234567'),null);
  assert.equal(c.intlPhoneDigits(''),null);
});

test('pricing sheet offers WhatsApp before saving when the number is complete',()=>{
  const {c,sheets}=setup([web()]);
  c.openWebQuote('d1');
  const html=sheets.at(-1).html;
  assert.match(html,/data-smart-wa="d1"/);
  assert.doesNotMatch(html,/https:\/\/wa\.me/,"a preview is required before WhatsApp opens");
  assert.match(html,/تواصل واتساب/);
  assert.doesNotMatch(html,/رقم ناقص/);
});

test('pricing sheet disables contact as «رقم ناقص» for a legacy local number',()=>{
  const {c,sheets}=setup([web({phone:'0501234567'})]);
  c.openWebQuote('d1');
  const html=sheets.at(-1).html;
  assert.match(html,/رقم ناقص/);
  assert.doesNotMatch(html,/wa\.me/);
});

test('inbox lists web-pending only, newest first, with quick actions and country',()=>{
  const older=web({id:'d1',name:'أولى',created:1000});
  const newer=web({id:'d2',webId:'bbbbbbbb-2222-4222-8222-222222222222',name:'ثانية',created:2000,phone:'0501234567',country:'SA',meta:{country:'SA'}});
  const quoted=web({id:'d3',name:'مسعرة',status:'quoted',created:3000});
  const {c,sheets}=setup([older,newer,quoted]);
  assert.deepEqual(c.inboxRows().map(x=>x.id),['d2','d1']);
  c.openWebInbox();
  const html=sheets.at(-1).html;
  assert.ok(html.indexOf('ثانية')<html.indexOf('أولى'),'newest first');
  assert.match(html,/السعودية/);
  assert.match(html,/data-inbox-quote="d1"/);
  assert.match(html,/data-smart-wa="d1"/,'WhatsApp quick action opens the guarded preview');
  assert.match(html,/رقم ناقص/,'legacy number shows «رقم ناقص» instead of a dead WhatsApp button');
  assert.match(html,/data-svc-del="d1"/,'delete follows the existing rules on the card');
  assert.match(html,/جديد/);
});

test('inbox count follows the rows (badge source)',()=>{
  const {c}=setup([web(),web({id:'d2',webId:'w2',created:2000}),web({id:'d3',status:'quoted'})]);
  assert.equal(c.inboxRows().length,2);
});

test('services list: default view hides web-pending and the archive, keeps quoted and confirmed',()=>{
  const drafts=[
    web(),
    web({id:'d3',name:'مسعرة',status:'quoted',price:100,created:3000}),
    web({id:'d4',name:'مؤكدة',status:'confirmed',price:200,created:4000}),
    web({id:'d5',name:'ملغاة',status:'confirmed',workflowStage:'cancelled',price:50,created:5000}),
    web({id:'d6',name:'مكتملة',status:'confirmed',workflowStage:'complete',price:50,created:6000}),
  ];
  const {c,sheets}=setup(drafts);
  c.openServiceDrafts();
  const html=sheets.at(-1).html;
  assert.doesNotMatch(html,/عميلة/,'web-pending lives in the inbox, not the default list');
  assert.match(html,/مسعرة/);assert.match(html,/مؤكدة/);
  assert.doesNotMatch(html,/ملغاة/,'cancelled sits in the archive');
  assert.doesNotMatch(html,/مكتملة/,'completed sits in the archive');
});

test('services list: the «جديد» chip surfaces web-pending; search finds by phone and reference',()=>{
  const drafts=[web(),web({id:'d2',webId:'bbbbbbbb-2222-4222-8222-222222222222',name:'خالد',phone:'+966512345678',created:2000})];
  const {c,sheets,body}=setup(drafts);
  c.openServiceDrafts();
  body.onclick({target:{closest:sel=>sel==='[data-svc-chip]'?{dataset:{svcChip:'new'}}:null}});
  assert.match(sheets.at(-1).html,/عميلة/);
  // back to all, then search by phone fragment
  body.onclick({target:{closest:sel=>sel==='[data-svc-chip]'?{dataset:{svcChip:'all'}}:null}});
  const searchEl=body.querySelector('[data-svc-search]');searchEl.value='9665';searchEl.oninput();
  const listEl=body.querySelector('[data-svc-list]');
  assert.match(listEl.innerHTML,/خالد/);assert.doesNotMatch(listEl.innerHTML,/عميلة/);
});

test('services list: archive toggle reveals cancelled and completed',()=>{
  const drafts=[web({id:'d5',name:'ملغاة',status:'confirmed',workflowStage:'cancelled',price:50})];
  const {c,body}=setup(drafts);
  c.openServiceDrafts();
  const archEl=body.querySelector('[data-svc-archive]');archEl.checked=true;archEl.onchange();
  assert.match(body.querySelector('[data-svc-list]').innerHTML,/ملغاة/);
});

test('money rules unchanged: paid or documented web orders offer cancel only, never delete',()=>{
  const paid=web({id:'d7',name:'مدفوعة',paid:50});
  const documented=web({id:'d8',name:'موثقة',paid:0});
  const {c,sheets}=setup([paid,documented],{d8:[{id:'inv1'}]});
  assert.equal(c.svcRemovable(paid),'cancel');
  assert.equal(c.svcRemovable(documented),'cancel');
  assert.equal(c.svcRemovable(web()),'delete');
  c.openWebInbox();
  const html=sheets.at(-1).html;
  assert.match(html,/data-svc-cancel="d7"/);assert.doesNotMatch(html,/data-svc-del="d7"/);
  assert.match(html,/data-svc-cancel="d8"/);assert.doesNotMatch(html,/data-svc-del="d8"/);
});

test('deleting from the inbox removes the order and tombstones its reference',()=>{
  const rec=web();
  const {c,body,store}=setup([rec]);
  c.openServiceDelete('d1');
  body.querySelector('[data-svc-del-yes]').onclick();
  assert.equal(c.pro.serviceDrafts.length,0,'order removed');
  assert.ok([...store.values()].join(' ').includes(rec.webId),'the website reference is kept as a tombstone so sync skips it');
});

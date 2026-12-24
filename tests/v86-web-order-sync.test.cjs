// V8.6.0 — automatic website-order sync (incira.ae → INCIRA PRO).
// SECURITY CONTRACT under test (owner refinements, 2026-12-20):
//  - the client is READ-ONLY: it only ever issues GET /admin/inbox and is
//    built for a dedicated read-only credential, never the full admin key;
//  - the credential lives in MEMORY ONLY for the session — never in
//    localStorage, a backup, the shipped bundle, or any log/toast/error;
//  - the endpoint is pinned and a dedicated sync marker plus response scope
//    prevent legacy admin inbox success from being accepted.
// ALL tests run against a LOCAL MOCK implementing that contract (stubbed
// fetch). Synthetic data and synthetic keys only: no production Worker, no
// real credential, no real customer data is ever touched here.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const smokeSource=fs.readFileSync(path.join(__dirname,'../qa/jsdom-smoke.cjs'),'utf8');

test('browser smoke gate expects the shipped application version',()=>{
  const appVersion=source.match(/const APP_VERSION="([^"]+)"/);
  const smokeVersion=smokeSource.match(/\$\("ver"\)\.textContent==="v([^"]+)"/);
  assert.ok(appVersion&&smokeVersion,'application and browser-smoke version assertions exist');
  assert.equal(smokeVersion[1],appVersion[1]);
});

const plain=x=>JSON.parse(JSON.stringify(x));
// Synthetic keys are assembled from fragments at runtime: three distinct
// values, none of which appears as a credential-shaped literal in this file.
const RO=['READ','ONLY','TEST','KEY','9f27'].join('-');
const ADMIN=['FULL','ADMIN','TEST','KEY','55aa'].join('-');
const EXPIRED=['STALE','EXPIRED','TEST','KEY','31bb'].join('-');
const API='https://incira-orders-api.almazaji-ad.workers.dev';
const row=(id,over={})=>({id,name:'عميلة تجريبية '+id,phone:'0500000000',service:'دعوة رقمية',occasion:'مولود',delivery:'2027-01-15',emirate:'العين',quantity:'10',details:'تفاصيل تجريبية',status:'new',...over});

function setup({roleBlocked=false,storageBlocked=false,store=new Map()}={}){
  const start=source.indexOf('function parseWebRequests'),endMark='/* END WEB ORDER SYNC */',end=source.indexOf(endMark,start);
  assert.ok(start>=0&&end>start,'sync slice markers present');
  const flags={failSave:false,failConfig:false};
  const localStorage={
    getItem:k=>store.has(k)?store.get(k):null,
    setItem:(k,v)=>{if(flags.failConfig&&k==='p3dcalc_websync_v1:u1')throw Error('quota');store.set(k,String(v))},
    removeItem:k=>store.delete(k),
  };
  const toasts=[],logs=[];
  let n=0;
  const c=vm.createContext({
    pro:{cur:'u1',serviceDrafts:[],acc:[{id:'a1',qty:5}],users:[{id:'u1',role:'owner'}]},
    storageBlocked,roleBlocksView:()=>roleBlocked,curRole:()=>roleBlocked?'staff':'owner',AbortController,setTimeout,clearTimeout,
    clone:x=>JSON.parse(JSON.stringify(x)),uid:()=>'draft'+(++n),
    savePro(){if(flags.failSave)throw Error('storage')},
    sheet(){},closeSheet(){},toast(...a){toasts.push(a.map(String).join(' '))},refreshAll(){},esc:String,
    console:{log(...a){logs.push(a.map(String).join(' '))},error(...a){logs.push(a.map(String).join(' '))},warn(...a){logs.push(a.map(String).join(' '))}},
    num:(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def},
    localStorage,
  });
  vm.runInContext(source.slice(start,end+endMark.length),c);
  return {c,store,flags,toasts,logs};
}
// The local mock of the FUTURE read-only contract: the inbox answers only
// the dedicated read-only key; an expired key gets a distinct 401 body; any
// write attempt presented with the read-only key is rejected (403) — and
// counted, so tests can prove the client never even tries to write.
function contractFetch(rows,{failJson=false}={}){
  const calls=[];let writeAttempts=0;
  const impl=async(url,opts={})=>{
    calls.push({url,opts});
    const auth=(opts.headers||{}).Authorization||'';
    if(!url.endsWith('/admin/inbox')||(opts.method||'GET')!=='GET'){
      writeAttempts++;
      if(auth==='Bearer '+RO)return {ok:false,status:403,json:async()=>({ok:false,error:'forbidden'})};
      return {ok:true,status:200,json:async()=>({ok:true})};
    }
    if(auth==='Bearer '+EXPIRED)return {ok:false,status:401,json:async()=>({ok:false,error:'expired'})};
    if(auth!=='Bearer '+RO||opts.headers?.['X-INCIRA-SYNC']!=='1')return {ok:false,status:401,json:async()=>({ok:false,error:'unauthorized'})};
    return {ok:true,status:200,json:async()=>{if(failJson)throw new SyntaxError('Unexpected end of JSON input');return {ok:true,scope:'inbox:read',requests:rows,nextCursor:null}}};
  };
  impl.calls=calls;
  Object.defineProperty(impl,'writeAttempts',{get:()=>writeAttempts});
  return impl;
}
const seedRefs=(c,refs=[])=>c.saveWebSyncConfig({api:'',refs,lastSyncAt:0,lastOkAt:0});

test('credential is memory-only: absent from localStorage, pro, backups and every captured output',async()=>{
  const {c,store,toasts,logs}=setup();seedRefs(c);
  c.setWebSyncToken(RO);
  assert.equal(c.webSyncHasToken(),true);
  const f=contractFetch([row('w1')]);
  assert.equal((await c.syncWebOrders(f)).ok,true);
  const dump=[...store.values()].join('\n');
  assert.ok(!dump.includes(RO),'the key must not appear in ANY localStorage value');
  const cfg=JSON.parse(store.get('p3dcalc_websync_v1:u1'));
  assert.ok(!('token' in cfg)&&!('key' in cfg),'the persisted sync config must not carry a credential field');
  assert.ok(!JSON.stringify(c.pro).includes(RO),'the key must not leak into the pro store');
  assert.ok(!JSON.stringify({app:'print3d-calc',v:7,S:{},pro:c.pro,audit:[]}).includes(RO),'the key must not leak into a backup export');
  assert.ok(!toasts.join('\n').includes(RO)&&!logs.join('\n').includes(RO),'the key must not appear in toasts or console/log output');
  c.clearWebSyncToken();
  assert.equal(c.webSyncHasToken(),false,'forgetting the key clears it from memory');
});

test('credential does not survive an app restart; the tombstone refs do',async()=>{
  const store=new Map();
  const a=setup({store});seedRefs(a.c);a.c.setWebSyncToken(RO);
  assert.equal((await a.c.syncWebOrders(contractFetch([row('w1')]))).added,1);
  const b=setup({store}); // fresh vm over the same storage = app reopened
  assert.equal(b.c.webSyncHasToken(),false,'a reopened app holds no credential');
  const f=contractFetch([row('w1')]);
  const res=await b.c.syncWebOrders(f);
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'unconfigured'});
  assert.equal(f.calls.length,0,'no network call happens without a session key');
  b.c.setWebSyncToken(RO);
  const again=await b.c.syncWebOrders(contractFetch([row('w1')]));
  assert.equal(again.added,0,'the persisted tombstone still dedupes after restart');
});

test('bundle scan: no hardcoded credential and no write path ship in any app file',()=>{
  for(const f of ['app.js','pro.js','sw.js','index.html','order.js','catalog-pricing.js','i18n.js','model3d.js']){
    const s=fs.readFileSync(path.join(__dirname,'..',f),'utf8');
    assert.ok(!/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/.test(s),f+' must not contain a literal Bearer credential');
    for(const k of [RO,ADMIN,EXPIRED])assert.ok(!s.includes(k),f+' must not contain a key value');
    assert.ok(!s.includes('/admin/status'),f+' must not reference the write endpoint');
  }
  const start=source.indexOf('/* BEGIN WEB ORDER SYNC */'),end=source.indexOf('/* END WEB ORDER SYNC */');
  const slice=source.slice(start,end);
  assert.ok(!/method:\s*"POST"/.test(slice),'the sync client must be read-only (no POST)');
  // V8.7: the only storage write of the key is the owner's opt-in «remember on this device».
  const writes=slice.match(/localStorage\.setItem\([^)]*token[^)]*\)/ig)||[];
  assert.equal(writes.length,1,'exactly one storage write of the key exists');
  const fn=slice.slice(slice.indexOf('function rememberWebSyncKey'),slice.indexOf('function forgetWebSyncKey'));
  assert.ok(fn.includes(writes[0])&&/if\(on&&webSyncHasToken\(\)\)/.test(fn),'the key is written only inside the opt-in remember function');
});

test('read-only contract: sync succeeds with the read-only key and never attempts a write',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const f=contractFetch([row('w1'),row('w2')]);
  const res=await c.syncWebOrders(f);
  assert.equal(res.ok,true);assert.equal(res.added,2);
  assert.equal(f.writeAttempts,0,'the client must not attempt any write');
  assert.ok(f.calls.every(x=>(x.opts.method||'GET')==='GET'),'every call is a GET');
  // the mock itself enforces the contract: a write with the read-only key is rejected
  const w=await f(API+'/admin/status',{method:'POST',headers:{Authorization:'Bearer '+RO},body:'{}'});
  assert.equal(w.status,403,'the contract rejects writes presented with the read-only key');
});

test('secure fetch wiring: HTTPS inbox GET with the session key as Bearer, no cookies',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const f=contractFetch([row('w1')]);
  await c.syncWebOrders(f);
  const inbox=f.calls.find(x=>x.url.endsWith('/admin/inbox'));
  assert.equal(inbox.url,API+'/admin/inbox');
  assert.equal(inbox.opts.method,'GET');
  assert.equal(inbox.opts.headers.Authorization,'Bearer '+RO);
  assert.equal(inbox.opts.headers['X-INCIRA-SYNC'],'1');
  assert.equal(inbox.opts.credentials,'omit');
  assert.equal(inbox.opts.cache,'no-store');
});

test('endpoint is pinned even when a stored override uses HTTPS',async()=>{
  const {c}=setup();
  c.saveWebSyncConfig({api:'https://orders-mock.example.test',refs:[],lastSyncAt:0,lastOkAt:0});
  assert.equal(c.webSyncApiBase(),API);
  c.setWebSyncToken(RO);
  const f=contractFetch([row('w1')]);
  await c.syncWebOrders(f);
  assert.equal(f.calls[0].url,API+'/admin/inbox');
  c.saveWebSyncConfig({api:'http://insecure.example.test',refs:[],lastSyncAt:0,lastOkAt:0});
  assert.equal(c.webSyncApiBase(),API,'a non-https override is ignored in favour of the default');
  assert.ok(vm.runInContext('WEB_SYNC_API_DEFAULT',c).startsWith('https://'));
});

test('(a) expired key: clear re-entry state, key dropped from memory, nothing changed',async()=>{
  const {c}=setup();seedRefs(c,['old1']);
  const before=JSON.stringify(c.pro),cfgBefore=JSON.stringify(c.webSyncConfig());
  c.setWebSyncToken(EXPIRED);
  const res=await c.syncWebOrders(contractFetch([row('w1')]));
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'expired'});
  assert.equal(c.webSyncHasToken(),false,'an expired key is dropped so the owner must re-enter it');
  assert.equal(JSON.stringify(c.pro),before,'no order data changed');
  assert.equal(JSON.stringify(c.webSyncConfig()),cfgBefore,'watermark/refs did not advance');
  const retry=await c.syncWebOrders(contractFetch([row('w1')]));
  assert.equal(retry.reason,'unconfigured','after expiry the app is back at the re-entry state');
});

test('(b) wrong key: 401 handled gracefully — no partial import, key dropped, state identical',async()=>{
  const {c}=setup();seedRefs(c);
  const before=JSON.stringify(c.pro);
  c.setWebSyncToken(ADMIN); // a full admin key is NOT the read-only credential of this contract
  const f=contractFetch([row('w1'),row('w2')]);
  const res=await c.syncWebOrders(f);
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'unauthorized'});
  assert.equal(c.pro.serviceDrafts.length,0,'nothing was imported');
  assert.equal(JSON.stringify(c.pro),before);
  assert.equal(c.webSyncHasToken(),false);
  assert.equal(f.calls.length,1,'only the rejected inbox call happened');
});

test('(c) connection failure mid-sync: truncated response leaves a consistent store and the retry lands exactly once',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const before=JSON.stringify(c.pro),cfgBefore=JSON.stringify(c.webSyncConfig());
  const broken=contractFetch([row('w1'),row('w2')],{failJson:true});
  const res=await c.syncWebOrders(broken);
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'connection'});
  assert.equal(JSON.stringify(c.pro),before,'a mid-sync failure changes nothing');
  assert.equal(JSON.stringify(c.webSyncConfig()),cfgBefore,'the watermark did not advance');
  assert.equal(c.webSyncHasToken(),true,'a connection failure does not discard the session key');
  const retry=await c.syncWebOrders(contractFetch([row('w1'),row('w2')]));
  assert.equal(retry.added,2,'the resynced batch lands cleanly');
  const third=await c.syncWebOrders(contractFetch([row('w1'),row('w2')]));
  assert.equal(third.added,0,'and never duplicates');
});

test('(c2) offline: a network rejection leaves pro and config byte-identical',async()=>{
  const {c}=setup();seedRefs(c,['old1']);c.setWebSyncToken(RO);
  const before=JSON.stringify(c.pro),cfgBefore=JSON.stringify(c.webSyncConfig());
  const res=await c.syncWebOrders(async()=>{throw new TypeError('Failed to fetch')});
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'connection'});
  assert.equal(JSON.stringify(c.pro),before);
  assert.equal(JSON.stringify(c.webSyncConfig()),cfgBefore);
});

test('(d) repeated sync: the same batch creates each order exactly once',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const f=contractFetch([row('w1'),row('w2')]);
  assert.equal((await c.syncWebOrders(f)).added,2);
  const again=await c.syncWebOrders(f);
  assert.equal(again.added,0);assert.equal(again.skipped,2);
  assert.equal(c.pro.serviceDrafts.length,2);
});

test('(d2) overlapping batches converge to the exact union; a deleted synced draft is not resurrected',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  assert.equal((await c.syncWebOrders(contractFetch([row('w1'),row('w2')]))).added,2);
  assert.equal((await c.syncWebOrders(contractFetch([row('w2'),row('w3')]))).added,1);
  assert.deepEqual(plain(c.pro.serviceDrafts.map(x=>x.webId).sort()),['w1','w2','w3']);
  c.pro.serviceDrafts=c.pro.serviceDrafts.filter(x=>x.webId!=='w1');
  assert.equal((await c.syncWebOrders(contractFetch([row('w1')]))).added,0,'the tombstone blocks resurrection');
});

test('(e) local save failure: atomic rollback, watermark not advanced, retry succeeds cleanly',async()=>{
  const {c,flags}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const cfgBefore=JSON.stringify(c.webSyncConfig());
  flags.failSave=true;
  const res=await c.syncWebOrders(contractFetch([row('w1'),row('w2')]));
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'storage'});
  assert.equal(c.pro.serviceDrafts.length,0,'nothing half-imported');
  assert.equal(JSON.stringify(c.webSyncConfig()),cfgBefore,'refs and lastOkAt did not advance past un-saved orders');
  flags.failSave=false;
  const retry=await c.syncWebOrders(contractFetch([row('w1'),row('w2')]));
  assert.equal(retry.added,2,'the retry lands the whole batch');
  assert.deepEqual(plain(c.webSyncConfig().refs),['w1','w2']);
  assert.ok(c.webSyncConfig().lastOkAt>0);
});

test('(e2) if the tombstone write fails after drafts saved, local webIds still dedupe',async()=>{
  const {c,flags}=setup();seedRefs(c);c.setWebSyncToken(RO);
  flags.failConfig=true;
  const res=await c.syncWebOrders(contractFetch([row('w1')]));
  assert.equal(res.ok,true);assert.equal(res.added,1);
  assert.deepEqual(plain(c.webSyncConfig().refs),[],'the tombstone set could not persist in this run');
  flags.failConfig=false;
  assert.equal((await c.syncWebOrders(contractFetch([row('w1')]))).added,0);
  assert.equal(c.pro.serviceDrafts.length,1);
});

test('happy path: orders land as web-pending drafts in the exact manual-import shape, inventory untouched',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const accBefore=JSON.stringify(c.pro.acc);
  const res=await c.syncWebOrders(contractFetch([row('w1'),row('w2',{service:'تنسيق مناسبة'}),row('w3',{service:'خدمة غير معروفة'})]));
  assert.deepEqual(plain({added:res.added,skipped:res.skipped,invalid:res.invalid,total:res.total}),{added:3,skipped:0,invalid:0,total:3});
  const d=c.pro.serviceDrafts;
  assert.equal(d.length,3);
  assert.deepEqual(plain(d.map(x=>x.type)),['invite','event','other']);
  for(const x of d){
    assert.equal(x.status,'web-pending');
    assert.equal(x.price,0);assert.equal(x.paid,0);
    assert.equal(x.user,'u1');
    assert.equal(x.stockUsage,undefined,'a pending web draft must not carry stock usage');
    assert.equal(x.fulfilledAt,undefined,'a pending web draft must not be fulfilled');
  }
  assert.deepEqual(plain(d[0].fields),[{label:'الخدمة المطلوبة',value:'دعوة رقمية'},{label:'المناسبة',value:'مولود'},{label:'الإمارة',value:'العين'},{label:'الكمية',value:'10'},{label:'التفاصيل',value:'تفاصيل تجريبية'}]);
  assert.equal(d[0].due,'2027-01-15');
  assert.equal(JSON.stringify(c.pro.acc),accBefore,'inventory/accessories must not move before confirmation');
  assert.deepEqual(plain(c.webSyncConfig().refs),['w1','w2','w3']);
  assert.ok(c.webSyncConfig().lastOkAt>0);
});

test('manual import mapping is unchanged: webRequestDraft equals the V8.5.5 literal shape',()=>{
  const {c}=setup();
  const d=c.webRequestDraft(row('wx'),'u9');
  assert.deepEqual(plain({...d,id:'ID',created:0}),{id:'ID',webId:'wx',type:'invite',name:'عميلة تجريبية wx',phone:'0500000000',due:'2027-01-15',price:0,paid:0,fields:[{label:'الخدمة المطلوبة',value:'دعوة رقمية'},{label:'المناسبة',value:'مولود'},{label:'الإمارة',value:'العين'},{label:'الكمية',value:'10'},{label:'التفاصيل',value:'تفاصيل تجريبية'}],status:'web-pending',created:0,user:'u9'});
});

test('permission gate mirrors manual import: blocked roles and blocked storage never reach the network',async()=>{
  for(const opts of [{roleBlocked:true},{storageBlocked:true}]){
    const {c}=setup(opts);seedRefs(c);c.setWebSyncToken(RO);
    const f=contractFetch([row('w1')]);
    const res=await c.syncWebOrders(f);
    assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'permission'});
    assert.equal(f.calls.length,0,'a gated role must not call the network');
    assert.equal(c.canSyncWebOrders(),false);
  }
  const {c}=setup();
  assert.equal(c.canSyncWebOrders(),true,'owner with healthy storage passes the same gate manual import uses');
});

test('unconfigured: without a session key the sync is a no-op and never calls the network',async()=>{
  const {c}=setup();seedRefs(c);
  const f=contractFetch([row('w1')]);
  const res=await c.syncWebOrders(f);
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'unconfigured'});
  assert.equal(f.calls.length,0);
});

test('invalid rows are skipped per-row; sparse rows are normalised, never blocking the batch',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const rows=[row('good'),row('badname',{name:'  '}),row('sparse',{quantity:5,details:undefined}),row('badid',{id:42})];
  const res=await c.syncWebOrders(contractFetch(rows));
  assert.equal(res.ok,true);
  assert.equal(res.added,2);
  assert.equal(res.invalid,2);
  assert.deepEqual(plain(c.pro.serviceDrafts.map(x=>x.webId).sort()),['good','sparse']);
  assert.equal(c.pro.serviceDrafts.find(x=>x.webId==='sparse').fields.find(f=>f.label==='الكمية').value,'');
});

test('owner switch isolates credentials and sync history',async()=>{
 const {c}=setup();c.setWebSyncToken(RO);await c.syncWebOrders(contractFetch([row('w1')]));c.pro.cur='u2';assert.equal(c.webSyncHasToken(),false);assert.deepEqual(plain(c.webSyncConfig().refs),[]);assert.equal((await c.syncWebOrders(contractFetch([]))).reason,'unconfigured');
});
test('redirects are forbidden and request has an abort signal',async()=>{
 const {c}=setup();c.setWebSyncToken(RO);const f=contractFetch([]);await c.syncWebOrders(f);assert.equal(f.calls[0].opts.redirect,'error');assert.ok(f.calls[0].opts.signal);
});

test('legacy admin success without scope is rejected and clears key without importing',async()=>{
  const {c}=setup();seedRefs(c,['existing']);c.setWebSyncToken(ADMIN);
  const before=JSON.stringify(c.pro),cfg=JSON.stringify(c.webSyncConfig());
  const result=await c.syncWebOrders(async()=>({ok:true,status:200,json:async()=>({ok:true,requests:[row('dangerous') ]})}));
  assert.equal(result.reason,'unauthorized');assert.equal(c.webSyncHasToken(),false);
  assert.equal(JSON.stringify(c.pro),before);assert.equal(JSON.stringify(c.webSyncConfig()),cfg);
});

test('all cursor pages are imported atomically and reruns dedupe',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const rows=Array.from({length:200},(_,i)=>row('page1-'+i));
  const calls=[];
  const f=async(url,opts)=>{calls.push(url);assert.equal(opts.headers['X-INCIRA-SYNC'],'1');return {ok:true,status:200,json:async()=>({ok:true,scope:'inbox:read',requests:url.includes('?cursor=')?[row('page2')]:rows,nextCursor:url.includes('?cursor=')?null:'next_page'})}};
  assert.equal((await c.syncWebOrders(f)).added,201);assert.deepEqual(calls,[API+'/admin/inbox',API+'/admin/inbox?cursor=next_page']);assert.equal((await c.syncWebOrders(f)).added,0);
});
test('failed or repeating cursor aborts the full batch without writes or watermark changes',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);const before=JSON.stringify(c.pro),cfg=JSON.stringify(c.webSyncConfig());
  const cycle=async()=>({ok:true,status:200,json:async()=>({ok:true,scope:'inbox:read',requests:[row('not-saved')],nextCursor:'loop'})});
  assert.equal((await c.syncWebOrders(cycle)).reason,'connection');assert.equal(JSON.stringify(c.pro),before);assert.equal(JSON.stringify(c.webSyncConfig()),cfg);
  let n=0;const broken=async()=>{if(++n>1)throw Error('offline');return {ok:true,status:200,json:async()=>({ok:true,scope:'inbox:read',requests:[row('not-saved')],nextCursor:'second'})}};
  assert.equal((await c.syncWebOrders(broken)).reason,'connection');assert.equal(JSON.stringify(c.pro),before);
});

test('F1 scenario: mixed statuses — only rows still new on the server surface as drafts',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const rows=[row('fresh'),row('already-imported',{status:'imported'}),row('axed',{status:'cancelled'}),row('looked-at',{status:'seen'})];
  const res=await c.syncWebOrders(contractFetch(rows));
  assert.equal(res.ok,true);
  assert.equal(res.added,1,'only the still-new row may be imported');
  assert.deepEqual(plain(c.pro.serviceDrafts.map(x=>x.webId)),['fresh']);
  assert.deepEqual(plain(c.webSyncConfig().refs),['fresh'],'tombstones advance only for imported rows');
  const again=await c.syncWebOrders(contractFetch(rows));
  assert.equal(again.added,0,'a rerun stays clean');
});

test('F2 scenario: manual file import writes tombstones, so a locally deleted import cannot resurrect via sync',async()=>{
  const {c}=setup();seedRefs(c);
  const fileBtn={disabled:false,onclick:null},syncBtn={onclick:null};
  const fileInput={files:[{size:1000,text:async()=>JSON.stringify({schema:'incira.web.requests.v1',requests:[row('m1'),row('m2')]})}]};
  const body={querySelector(sel){return sel==='[data-web-file]'?fileInput:sel==='[data-web-import]'?fileBtn:sel==='[data-web-sync-open]'?syncBtn:null},contains:()=>true};
  c.sheet=(title,html,mount)=>mount(body);
  c.openWebRequestImport();
  assert.equal(typeof fileBtn.onclick,'function','the import sheet wires its button');
  await fileBtn.onclick();
  assert.deepEqual(plain(c.pro.serviceDrafts.map(x=>x.webId).sort()),['m1','m2'],'both file rows import as drafts');
  assert.deepEqual(plain([...c.webSyncConfig().refs].sort()),['m1','m2'],'manual import must persist tombstones for its rows');
  c.pro.serviceDrafts=c.pro.serviceDrafts.filter(x=>x.webId!=='m1');
  c.setWebSyncToken(RO);
  const res=await c.syncWebOrders(contractFetch([row('m1')]));
  assert.equal(res.added,0,'the tombstone from the manual import blocks resurrection');
  assert.equal(c.pro.serviceDrafts.length,1);
});

// V8.7 opt-in «تذكّر المفتاح على هذا الجهاز».
test('remember is off by default: nothing stored, a reopened app holds no key',async()=>{
  const store=new Map();const a=setup({store});a.c.setWebSyncToken(RO);
  await a.c.syncWebOrders(contractFetch([row('w1')]));
  assert.ok(![...store.values()].join('\n').includes(RO));
  const b=setup({store});assert.equal(b.c.restoreWebSyncKey(),false);assert.equal(b.c.webSyncHasToken(),false);
});
test('remember on: the key survives a restart only under its own storage key, never in pro, config or a backup',async()=>{
  const store=new Map();const a=setup({store});seedRefs(a.c);a.c.setWebSyncToken(RO);
  assert.equal(a.c.rememberWebSyncKey(true),true);
  const holders=[...store.entries()].filter(([,v])=>String(v).includes(RO)).map(([k])=>k);
  assert.deepEqual(holders,['p3dcalc_websync_remember_v1:u1']);
  assert.equal((await a.c.syncWebOrders(contractFetch([row('w1')]))).added,1);
  assert.ok(!JSON.stringify(a.c.pro).includes(RO)&&!store.get('p3dcalc_websync_v1:u1').includes(RO));
  assert.ok(!JSON.stringify(a.c.collectWebSyncBackup()||{}).includes(RO),'backup section carries refs only');
  const b=setup({store});
  assert.equal(b.c.restoreWebSyncKey(),true,'a reopened app restores the remembered key');
  const f=contractFetch([row('w1'),row('w2')]);const r=await b.c.syncWebOrders(f);
  assert.equal(r.added,1,'auto-sync after restart lands only the new order');
});
test('forget clears the key from memory and from the device',()=>{
  const store=new Map();const a=setup({store});a.c.setWebSyncToken(RO);a.c.rememberWebSyncKey(true);
  a.c.forgetWebSyncKey();
  assert.equal(a.c.webSyncHasToken(),false);assert.equal(store.has('p3dcalc_websync_remember_v1:u1'),false);
});
test('a rejected remembered key is removed from the device too',async()=>{
  const store=new Map();const a=setup({store});a.c.setWebSyncToken(EXPIRED);a.c.rememberWebSyncKey(true);
  const r=await a.c.syncWebOrders(contractFetch([row('w1')]));
  assert.equal(r.reason,'expired');assert.equal(store.has('p3dcalc_websync_remember_v1:u1'),false);
});
test('blocked roles never restore a remembered key',()=>{
  const store=new Map();const a=setup({store});a.c.setWebSyncToken(RO);a.c.rememberWebSyncKey(true);
  const b=setup({store,roleBlocked:true});assert.equal(b.c.restoreWebSyncKey(),false);
});
// V8.7 structured fields (meta) from the orders Worker.
test('meta: price, type, due date and labelled fields arrive without retyping',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  const rows=[
    {...row('m1',{service:'تنسيق مناسبة',delivery:'2027-03-01'}),meta:{v:1,kind:'coordination',package:'coord-2',packageLabel:'الباقة الثانية',price:550,currency:'AED',eventDate:'2027-03-01',emirate:'العين',area:'الجيمي',venueAddress:'قاعة الورد'}},
    {...row('m2',{service:'دعوة رقمية',delivery:''}),meta:{v:1,kind:'digital',package:'video-custom',packageLabel:'تصميم فيديو جديد',price:65,currency:'AED',eventDate:'2027-02-01'}},
    {...row('m3',{service:'طباعة ثلاثية الأبعاد'}),meta:{v:1,kind:'print3d',quantity:24,emirate:'دبي',area:'البرشاء',address:'شارع 1',price:999,currency:'USD'}},
  ];
  assert.equal((await c.syncWebOrders(contractFetch(rows))).added,3);
  const by=id=>c.pro.serviceDrafts.find(d=>d.webId===id);
  assert.equal(by('m1').type,'event');assert.equal(by('m1').price,550);assert.equal(by('m1').due,'2027-03-01');
  assert.ok(by('m1').fields.some(f=>f.label==='عنوان المناسبة'&&f.value==='قاعة الورد'));
  assert.equal(by('m2').type,'invite');assert.equal(by('m2').price,65);assert.equal(by('m2').due,'2027-02-01');
  assert.equal(by('m3').type,'print3d');assert.equal(by('m3').price,0,'a non-AED price is never taken');assert.equal(by('m3').meta.quantity,24);
  for(const d of c.pro.serviceDrafts){assert.equal(d.status,'web-pending');assert.equal(d.paid,0)}
});
test('meta outside the whitelist is ignored; a row without meta keeps the old shape',async()=>{
  const {c}=setup();seedRefs(c);c.setWebSyncToken(RO);
  await c.syncWebOrders(contractFetch([{...row('x1'),meta:{kind:'evil',price:5}},{...row('x2'),meta:{kind:'digital',price:'65',currency:'AED',extra:'<b>'}}]));
  const x1=c.pro.serviceDrafts.find(d=>d.webId==='x1'),x2=c.pro.serviceDrafts.find(d=>d.webId==='x2');
  assert.equal('meta' in x1,false);assert.equal(x1.price,0);
  assert.equal(x2.price,0,'a string price is ignored');assert.equal('extra' in x2.meta,false);
});

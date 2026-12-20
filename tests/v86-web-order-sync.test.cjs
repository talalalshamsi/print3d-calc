// V8.6.0 — automatic website-order sync (incira.ae → INCIRA PRO).
// All tests run against a LOCAL MOCK of the orders API (stubbed fetch).
// Synthetic data only: no production Worker, no real credential, no real
// customer data is ever touched here.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');

const plain=x=>JSON.parse(JSON.stringify(x));
const TOKEN='<redacted>';
const API='https://incira-orders-api.almazaji-ad.workers.dev';
const row=(id,over={})=>({id,name:'عميلة تجريبية '+id,phone:'0500000000',service:'دعوة رقمية',occasion:'مولود',delivery:'2027-01-15',emirate:'العين',quantity:'10',details:'تفاصيل تجريبية',status:'new',...over});

function setup({roleBlocked=false,storageBlocked=false}={}){
  const start=source.indexOf('function parseWebRequests'),endMark='/* END WEB ORDER SYNC */',end=source.indexOf(endMark,start);
  assert.ok(start>=0&&end>start,'sync slice markers present');
  const flags={failSave:false,failConfig:false};
  const store=new Map();
  const localStorage={
    getItem:k=>store.has(k)?store.get(k):null,
    setItem:(k,v)=>{if(flags.failConfig&&k==='p3dcalc_websync_v1')throw Error('quota');store.set(k,String(v))},
    removeItem:k=>store.delete(k),
  };
  let n=0;
  const c=vm.createContext({
    pro:{cur:'u1',serviceDrafts:[],acc:[{id:'a1',qty:5}],users:[{id:'u1',role:'owner'}]},
    storageBlocked,roleBlocksView:()=>roleBlocked,
    clone:x=>JSON.parse(JSON.stringify(x)),uid:()=>'draft'+(++n),
    savePro(){if(flags.failSave)throw Error('storage')},
    sheet(){},closeSheet(){},toast(){},refreshAll(){},esc:String,
    num:(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def},
    localStorage,
  });
  vm.runInContext(source.slice(start,end+endMark.length),c);
  return {c,store,flags};
}
function mockFetch(handler){
  const calls=[];
  const impl=async(url,opts={})=>{calls.push({url,opts});return handler(url,opts,calls)};
  impl.calls=calls;
  return impl;
}
const okInbox=rows=>async url=>url.endsWith('/admin/inbox')?{ok:true,status:200,json:async()=>({ok:true,requests:rows})}:{ok:true,status:200,json:async()=>({ok:true})};
function configure(c,refs=[]){c.saveWebSyncConfig({token:TOKEN,refs,lastSyncAt:0,lastOkAt:0})}

test('config: token lives only in the dedicated localStorage key, never in pro or a backup',()=>{
  const {c,store}=setup();
  configure(c);
  assert.equal(c.webSyncConfig().token,TOKEN);
  assert.ok(store.has('p3dcalc_websync_v1'));
  assert.ok(!JSON.stringify(c.pro).includes(TOKEN),'token must not leak into the pro store');
  const backup={app:'print3d-calc',v:7,S:{},pro:c.pro,audit:[]};
  assert.ok(!JSON.stringify(backup).includes(TOKEN),'token must not leak into a backup export');
  // the dedicated key is not one of the backup/restore storage keys (K)
  const kBlock=source.slice(source.indexOf('const K='),source.indexOf('};',source.indexOf('const K=')));
  assert.ok(!kBlock.includes('websync'),'sync key must stay out of K so backups/recovery never carry it');
});

test('bundle scan: no hardcoded credential ships in any app file',()=>{
  for(const f of ['app.js','pro.js','sw.js','index.html','order.js','catalog-pricing.js','i18n.js','model3d.js']){
    const s=fs.readFileSync(path.join(__dirname,'..',f),'utf8');
    assert.ok(!/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/.test(s),f+' must not contain a literal Bearer credential');
    assert.ok(!s.includes(TOKEN),f+' must not contain a token value');
  }
  const {c}=setup();
  const api=vm.runInContext('WEB_SYNC_API',c); // const bindings live in the vm lexical scope, not on the context object
  assert.ok(api.startsWith('https://'),'sync API must be HTTPS only');
  assert.equal(api,API);
});

test('secure fetch wiring: HTTPS inbox GET with the runtime token as Bearer, no cookies',async()=>{
  const {c}=setup();configure(c);
  const f=mockFetch(okInbox([row('w1')]));
  const res=await c.syncWebOrders(f);
  assert.equal(res.ok,true);
  const inbox=f.calls.find(x=>x.url.endsWith('/admin/inbox'));
  assert.equal(inbox.url,API+'/admin/inbox');
  assert.equal(inbox.opts.method,'GET');
  assert.equal(inbox.opts.headers.Authorization,'Bearer '+TOKEN);
  assert.equal(inbox.opts.credentials,'omit');
  assert.equal(inbox.opts.cache,'no-store');
});

test('happy path: orders land as web-pending drafts in the exact manual-import shape, inventory untouched',async()=>{
  const {c}=setup();configure(c);
  const accBefore=JSON.stringify(c.pro.acc);
  const f=mockFetch(okInbox([row('w1'),row('w2',{service:'تنسيق مناسبة'}),row('w3',{service:'خدمة غير معروفة'})]));
  const res=await c.syncWebOrders(f);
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
  const marks=f.calls.filter(x=>x.url.endsWith('/admin/status'));
  assert.equal(marks.length,3,'each new order is marked imported on the server');
  assert.deepEqual(JSON.parse(marks[0].opts.body),{id:'w1',status:'imported'});
  assert.deepEqual(plain(c.webSyncConfig().refs),['w1','w2','w3']);
  assert.ok(c.webSyncConfig().lastOkAt>0);
});

test('manual import mapping is unchanged: webRequestDraft equals the V8.5.5 literal shape',()=>{
  const {c}=setup();
  const d=c.webRequestDraft(row('wx'), 'u9');
  assert.deepEqual(plain({...d,id:'ID',created:0}),{id:'ID',webId:'wx',type:'invite',name:'عميلة تجريبية wx',phone:'0500000000',due:'2027-01-15',price:0,paid:0,fields:[{label:'الخدمة المطلوبة',value:'دعوة رقمية'},{label:'المناسبة',value:'مولود'},{label:'الإمارة',value:'العين'},{label:'الكمية',value:'10'},{label:'التفاصيل',value:'تفاصيل تجريبية'}],status:'web-pending',created:0,user:'u9'});
});

test('dedupe: syncing the same batch twice creates each order exactly once',async()=>{
  const {c}=setup();configure(c);
  const f=mockFetch(okInbox([row('w1'),row('w2')]));
  assert.equal((await c.syncWebOrders(f)).added,2);
  const again=await c.syncWebOrders(f);
  assert.equal(again.added,0);assert.equal(again.skipped,2);
  assert.equal(c.pro.serviceDrafts.length,2);
});

test('dedupe: overlapping batches converge to the exact union',async()=>{
  const {c}=setup();configure(c);
  assert.equal((await c.syncWebOrders(mockFetch(okInbox([row('w1'),row('w2')])))).added,2);
  const res=await c.syncWebOrders(mockFetch(okInbox([row('w2'),row('w3')])));
  assert.equal(res.added,1);
  assert.deepEqual(plain(c.pro.serviceDrafts.map(x=>x.webId).sort()),['w1','w2','w3']);
});

test('dedupe: a synced draft deleted locally is not resurrected (tombstone refs)',async()=>{
  const {c}=setup();configure(c);
  const f=mockFetch(okInbox([row('w1')]));
  assert.equal((await c.syncWebOrders(f)).added,1);
  c.pro.serviceDrafts=[];
  const res=await c.syncWebOrders(f);
  assert.equal(res.added,0);
  assert.equal(c.pro.serviceDrafts.length,0);
});

test('resume: a storage failure mid-sync persists nothing and the retry lands the batch exactly once',async()=>{
  const {c,flags}=setup();configure(c);
  flags.failSave=true;
  const f=mockFetch(okInbox([row('w1'),row('w2')]));
  const failed=await c.syncWebOrders(f);
  assert.deepEqual(plain({ok:failed.ok,reason:failed.reason}),{ok:false,reason:'storage'});
  assert.equal(c.pro.serviceDrafts.length,0,'a failed batch must not partially land');
  assert.deepEqual(plain(c.webSyncConfig().refs),[],'tombstones advance only after a successful save');
  flags.failSave=false;
  const res=await c.syncWebOrders(mockFetch(okInbox([row('w1'),row('w2')])));
  assert.equal(res.added,2);
  assert.equal(c.pro.serviceDrafts.length,2);
  const third=await c.syncWebOrders(mockFetch(okInbox([row('w1'),row('w2')])));
  assert.equal(third.added,0,'the resumed batch never duplicates');
});

test('resume: if the tombstone write fails after drafts saved, local webIds still dedupe',async()=>{
  const {c,flags}=setup();configure(c);
  flags.failConfig=true; // config writes fail from now on; drafts still save
  const f=mockFetch(okInbox([row('w1')]));
  const res=await c.syncWebOrders(f);
  assert.equal(res.ok,true);assert.equal(res.added,1);
  assert.deepEqual(plain(c.webSyncConfig().refs),[],'the tombstone set could not persist in this run');
  flags.failConfig=false;
  const again=await c.syncWebOrders(f);
  assert.equal(again.added,0,'the draft webId layer dedupes even with an empty tombstone set');
  assert.equal(c.pro.serviceDrafts.length,1);
});

test('resume: server bookkeeping failure never fails the sync and re-sync stays deduped',async()=>{
  const {c}=setup();configure(c);
  const flaky=async url=>url.endsWith('/admin/inbox')?{ok:true,status:200,json:async()=>({ok:true,requests:[row('w1')]})}:{ok:false,status:500,json:async()=>({})};
  const res=await c.syncWebOrders(mockFetch(flaky));
  assert.equal(res.ok,true);assert.equal(res.added,1);
  const again=await c.syncWebOrders(mockFetch(okInbox([row('w1')])));
  assert.equal(again.added,0);
  assert.equal(c.pro.serviceDrafts.length,1);
});

test('offline: a network failure leaves pro and config byte-identical',async()=>{
  const {c}=setup();configure(c,['old1']);
  const before=JSON.stringify(c.pro),cfgBefore=JSON.stringify(c.webSyncConfig());
  const f=mockFetch(async()=>{throw new TypeError('Failed to fetch')});
  const res=await c.syncWebOrders(f);
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'connection'});
  assert.equal(JSON.stringify(c.pro),before);
  assert.equal(JSON.stringify(c.webSyncConfig()),cfgBefore);
});

test('unauthorized: a 401 stops the sync with nothing added and no bookkeeping calls',async()=>{
  const {c}=setup();configure(c);
  const f=mockFetch(async()=>({ok:false,status:401,json:async()=>({ok:false})}));
  const res=await c.syncWebOrders(f);
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'unauthorized'});
  assert.equal(c.pro.serviceDrafts.length,0);
  assert.equal(f.calls.length,1);
});

test('permission gate mirrors manual import: blocked roles and blocked storage never reach the network',async()=>{
  for(const opts of [{roleBlocked:true},{storageBlocked:true}]){
    const {c}=setup(opts);configure(c);
    const f=mockFetch(okInbox([row('w1')]));
    const res=await c.syncWebOrders(f);
    assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'permission'});
    assert.equal(f.calls.length,0,'a gated role must not call the network');
    assert.equal(c.canSyncWebOrders(),false);
  }
  const {c}=setup();
  assert.equal(c.canSyncWebOrders(),true,'owner with healthy storage passes the same gate manual import uses');
});

test('unconfigured: without a token the sync is a no-op and never calls the network',async()=>{
  const {c}=setup();
  const f=mockFetch(okInbox([row('w1')]));
  const res=await c.syncWebOrders(f);
  assert.deepEqual(plain({ok:res.ok,reason:res.reason}),{ok:false,reason:'unconfigured'});
  assert.equal(f.calls.length,0);
});

test('invalid rows are skipped per-row; sparse rows are normalised, never blocking the batch',async()=>{
  const {c}=setup();configure(c);
  const rows=[row('good'),row('badname',{name:'  '}),row('sparse',{quantity:5,details:undefined}),row('badid',{id:42})];
  const res=await c.syncWebOrders(mockFetch(okInbox(rows)));
  assert.equal(res.ok,true);
  assert.equal(res.added,2);
  assert.equal(res.invalid,2);
  assert.deepEqual(plain(c.pro.serviceDrafts.map(x=>x.webId).sort()),['good','sparse']);
  assert.equal(c.pro.serviceDrafts.find(x=>x.webId==='sparse').fields.find(f=>f.label==='الكمية').value,'');
});

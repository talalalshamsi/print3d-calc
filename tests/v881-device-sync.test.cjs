// V8.8.1 (Talal, 26 Dec 2026: «أجهزتي تكفي»): a device signed in through
// «أجهزتي» syncs website orders with its device key, so it needs no
// read-only key. A read key, when present, is still used first and behaves
// as before. Local mock only: synthetic keys, no real Worker or data.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');

const DEVICE='pd1.'+'A'.repeat(16)+'.'+'b'.repeat(43);
const RO=['READ','ONLY','TEST','KEY','9f27'].join('-');
const API='https://incira-orders-api.almazaji-ad.workers.dev';
const row=id=>({id,name:'عميلة '+id,phone:'0500000000',service:'دعوة رقمية',occasion:'مولود',delivery:'2027-01-15',emirate:'العين',quantity:'10',details:'تفاصيل',status:'new'});

function setup({device='',role='owner'}={}){
  const start=source.indexOf('function parseWebRequests'),endMark='/* END WEB ORDER SYNC */',end=source.indexOf(endMark,start);
  assert.ok(start>=0&&end>start);
  const store=new Map();
  // The «أجهزتي» block sits inside this slice of app.js, so the real
  // proDeviceToken reads the device key from its own storage entry.
  const DEV_KEY='p3dcalc_pro_device_v1';
  if(device)store.set(DEV_KEY,device);
  const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
  const toasts=[];let n=0;
  const c=vm.createContext({
    pro:{cur:'u1',serviceDrafts:[],acc:[],users:[{id:'u1',role}]},
    storageBlocked:false,roleBlocksView:()=>false,curRole:()=>role,AbortController,setTimeout,clearTimeout,
    clone:x=>JSON.parse(JSON.stringify(x)),uid:()=>'draft'+(++n),savePro(){},
    sheet(){},closeSheet(){},toast(...a){toasts.push(a.join(' '))},refreshAll(){},esc:String,console,
    num:(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def},
    localStorage,
    WEB_SYNC_API_DEFAULT:API,
  });
  vm.runInContext(source.slice(start,end+endMark.length),c);
  assert.ok(source.slice(start,end).includes('function proDeviceToken'),'device block inside the slice');
  return {c,store,toasts,dev:()=>store.get(DEV_KEY)||''};
}
function serverFetch({deviceOk=true,deviceError='device',rows=[row('w1')]}={}){
  const calls=[];
  const impl=async(url,opts={})=>{
    calls.push({url,opts});
    const auth=(opts.headers||{}).Authorization||'';
    if(!url.startsWith(API+'/admin/inbox')||(opts.method||'GET')!=='GET')return {ok:false,status:403,json:async()=>({error:'forbidden'})};
    if(opts.headers['X-INCIRA-SYNC']!=='1')return {ok:false,status:401,json:async()=>({error:'unauthorized'})};
    if(auth==='Bearer '+RO||(auth==='Bearer '+DEVICE&&deviceOk))return {ok:true,status:200,json:async()=>({ok:true,scope:'inbox:read',requests:rows,nextCursor:null})};
    if(auth==='Bearer '+DEVICE)return {ok:false,status:401,json:async()=>({error:deviceError})};
    return {ok:false,status:401,json:async()=>({error:'unauthorized'})};
  };
  impl.calls=calls;return impl;
}

test('a signed-in device syncs with its device key and no read key',async()=>{
  const {c,dev}=setup({device:DEVICE});const f=serverFetch();
  assert.equal(c.restoreWebSyncKey(),true);
  const r=await c.syncWebOrders(f);
  assert.equal(r.ok,true);assert.equal(r.added,1);
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].opts.headers.Authorization,'Bearer '+DEVICE);
  assert.equal(f.calls[0].opts.headers['X-INCIRA-SYNC'],'1');
  assert.equal(f.calls[0].opts.method,'GET');
  assert.equal(f.calls[0].opts.credentials,'omit');
  assert.equal(c.pro.serviceDrafts.length,1);
  assert.equal(dev(),DEVICE,'device key kept');
});

test('a read key, when present, is still used first',async()=>{
  const {c}=setup({device:DEVICE});const f=serverFetch();
  c.setWebSyncToken(RO);
  const r=await c.syncWebOrders(f);
  assert.equal(r.ok,true);
  assert.equal(f.calls[0].opts.headers.Authorization,'Bearer '+RO);
});

test('a wrong read key is forgotten, the device key is not touched',async()=>{
  const {c,dev}=setup({device:DEVICE});const f=serverFetch();
  c.setWebSyncToken('WRONG-KEY-0000000000');
  const r=await c.syncWebOrders(f);
  assert.equal(r.ok,false);assert.equal(r.reason,'unauthorized');
  assert.equal(c.webSyncHasToken(),false);
  assert.equal(dev(),DEVICE);
  const r2=await c.syncWebOrders(f);
  assert.equal(r2.ok,true,'next sync falls back to the device key');
  assert.equal(f.calls[1].opts.headers.Authorization,'Bearer '+DEVICE);
});

test('a device the Worker no longer accepts is signed out here',async()=>{
  const {c,dev}=setup({device:DEVICE});
  const r=await c.syncWebOrders(serverFetch({deviceOk:false,deviceError:'device'}));
  assert.equal(r.ok,false);assert.equal(r.reason,'device');
  assert.equal(dev(),'','device key removed');
  assert.equal(c.restoreWebSyncKey(),false);
  assert.match(vm.runInContext('WEB_SYNC_DEVICE_MSG.device',c),/«أجهزتي»/);
});

test('an older Worker that refuses device keys does not sign the device out',async()=>{
  const {c,dev}=setup({device:DEVICE});
  const r=await c.syncWebOrders(serverFetch({deviceOk:false,deviceError:'unauthorized'}));
  assert.equal(r.ok,false);assert.equal(r.reason,'unsupported');
  assert.equal(dev(),DEVICE);
});

test('with neither a device nor a read key nothing is sent',async()=>{
  const {c}=setup();const f=serverFetch();
  assert.equal(c.restoreWebSyncKey(),false);
  const r=await c.syncWebOrders(f);
  assert.equal(r.reason,'unconfigured');assert.equal(f.calls.length,0);
});

test('a non-owner profile never sends the device key',async()=>{
  const {c}=setup({device:DEVICE,role:'staff'});const f=serverFetch();
  assert.equal(c.webSyncCredential(),null);
  const r=await c.syncWebOrders(f);
  assert.equal(r.ok,false);assert.equal(f.calls.length,0);
});

test('the device key is never written to the sync settings or a backup',async()=>{
  const {c,store}=setup({device:DEVICE});
  await c.syncWebOrders(serverFetch());
  for(const [k,v] of store)if(k!=='p3dcalc_pro_device_v1')assert.ok(!String(v).includes(DEVICE.split('.')[2]),k);
});

test('push registration and the inbox card use the same credential',()=>{
  assert.match(source,/async function pushCall\(path,body\)\{\n  const cred=webSyncCredential\(\);if\(!cred\)throw new Error\("unauthorized"\);/);
  assert.ok(!/Authorization:"Bearer "\+webSyncToken/.test(source),'no route sends the raw read key directly');
  assert.match(source,/webSyncHasToken\(\)\|\|webSyncRemembered\(pro\.cur\)\|\|webSyncDeviceToken\(\)/);
  assert.match(source,/res\.reason==="device"\|\|res\.reason==="unsupported"/);
});

test('signing a device in starts one sync',()=>{
  assert.match(source,/toast\("دخل هالجهاز ✓"\);renderProDevices\(\);if\(typeof autoSyncInbox==="function"\)autoSyncInbox\(false\)/);
});

test('version 8.8.1 with service worker cache v56',()=>{
  assert.match(source,/const APP_VERSION="8\.8\.1";/);
  assert.match(fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8'),/const VERSION = "v56";/);
});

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
  // pushCall sits just after the slice; load it into the same context.
  const ps=source.indexOf('async function pushCall(path,body){'),pe=source.indexOf('\n}\n',ps)+3;
  assert.ok(ps>0&&pe>ps);
  vm.runInContext(source.slice(ps,pe),c);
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

// ChatGPT F03 on #58: only a confirmed HTTP 401 {error:"device"} signs the device out.
function oneShot(status,body,{throwErr}={}){
  const calls=[];
  const f=async(url,opts)=>{calls.push({url,opts});if(throwErr)throw throwErr;return {ok:status>=200&&status<300,status,json:async()=>body}};
  f.calls=calls;return f;
}
test('F03: 401 device signs the device out',async()=>{
  const {c,dev}=setup({device:DEVICE});
  const r=await c.syncWebOrders(oneShot(401,{error:'device'}));
  assert.equal(r.reason,'device');assert.equal(dev(),'');
});
test('F03: 401 unauthorized from an older Worker keeps the device key',async()=>{
  const {c,dev}=setup({device:DEVICE});
  const r=await c.syncWebOrders(oneShot(401,{error:'unauthorized'}));
  assert.equal(r.reason,'unsupported');assert.equal(dev(),DEVICE);
});
test('F03: 403 with error device keeps the device key',async()=>{
  const {c,dev}=setup({device:DEVICE});
  const r=await c.syncWebOrders(oneShot(403,{error:'device'}));
  assert.equal(r.ok,false);assert.notEqual(r.reason,'device');assert.equal(dev(),DEVICE);
});
test('F03: a network error whose message is "device" keeps the device key',async()=>{
  const {c,dev}=setup({device:DEVICE});
  const r=await c.syncWebOrders(oneShot(0,null,{throwErr:new Error('device')}));
  assert.equal(r.reason,'connection');assert.equal(dev(),DEVICE);
});
test('F03: a sign-in with a new key while a request waits is not thrown away',async()=>{
  const {c,store,dev}=setup({device:DEVICE});
  const NEW='pd1.'+'N'.repeat(16)+'.'+'n'.repeat(43);
  const f=async()=>{store.set('p3dcalc_pro_device_v1',NEW);return {ok:false,status:401,json:async()=>({error:'device'})}};
  const r=await c.syncWebOrders(f);
  assert.equal(r.ok,false);assert.equal(dev(),NEW,'new key kept');
});

// ChatGPT F04 on #58: push registration follows the same rule.
test('F04: push with 401 device signs the device out and says so',async()=>{
  const {c,dev}=setup({device:DEVICE});
  c.fetch=oneShot(401,{error:'device'});
  await assert.rejects(c.pushCall('/admin/push-key'),/device/);
  assert.equal(dev(),'');
});
test('F04: push on an older Worker keeps the device key',async()=>{
  for(const [st,body] of [[401,{error:'unauthorized'}],[403,{error:'forbidden'}],[403,{error:'device'}]]){
    const {c,dev}=setup({device:DEVICE});
    c.fetch=oneShot(st,body);
    await assert.rejects(c.pushCall('/admin/push-subscribe',{endpoint:'https://web.push.apple.com/x',remove:true}),/unsupported/);
    assert.equal(dev(),DEVICE,st+' '+body.error);
  }
});
test('F04: push with a device key goes only to the pinned Worker, read-only marker set',async()=>{
  const {c}=setup({device:DEVICE});
  c.fetch=oneShot(200,{ok:true,key:'k'});
  const j=await c.pushCall('/admin/push-key');
  assert.equal(j.key,'k');
  assert.equal(c.fetch.calls[0].url,API+'/admin/push-key');
  assert.equal(c.fetch.calls[0].opts.headers.Authorization,'Bearer '+DEVICE);
  assert.equal(c.fetch.calls[0].opts.headers['X-INCIRA-SYNC'],'1');
  assert.equal(c.fetch.calls[0].opts.credentials,'omit');
  c.fetch=oneShot(200,{ok:true});
  await c.pushCall('/admin/push-subscribe',{endpoint:'https://web.push.apple.com/x',p256dh:'p',auth:'a'});
  assert.equal(c.fetch.calls[0].opts.method,'POST');
  assert.equal(c.fetch.calls[0].url,API+'/admin/push-subscribe');
});
test('F04: a refused read key is not forgotten by push, and the device key is untouched',async()=>{
  const {c,dev}=setup({device:DEVICE});
  c.setWebSyncToken(RO);
  c.fetch=oneShot(401,{error:'device'});
  await assert.rejects(c.pushCall('/admin/push-key'),/unauthorized/);
  assert.equal(c.webSyncHasToken(),true);assert.equal(dev(),DEVICE);
});
test('F04: sign-out that cannot clear this device does not claim success',async()=>{
  const blockStart=source.indexOf('/* BEGIN PRO DEVICES */'),blockEnd=source.indexOf('/* END PRO DEVICES */');
  const block=source.slice(blockStart,blockEnd);
  const ctx={localStorage:{getItem:()=>DEVICE,setItem(){},removeItem(){}},navigator:{userAgent:''},AbortController,setTimeout,clearTimeout,JSON,WEB_SYNC_API_DEFAULT:API};
  vm.createContext(ctx);vm.runInContext(block+';this.out=proDeviceLogout;',ctx);
  const r=await ctx.out(async()=>({ok:true,status:200,json:async()=>({ok:true})}));
  assert.equal(r.ok,false);assert.equal(r.stuck,true);
  assert.match(source,/if\(r\.stuck\)\{toast\("ما قدرت أمسح الدخول من هالجهاز، جرّب مرة ثانية"\);return\}/);
});

test('version 8.9.0 or later with service worker cache v57 or later',()=>{
  const v=source.match(/const APP_VERSION="(\d+)\.(\d+)\.(\d+)";/);assert.ok(v);
  const [a,b]=[Number(v[1]),Number(v[2])];assert.ok(a>8||a===8&&b>=9,v[0]);
  const s=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8').match(/const VERSION = "v(\d+)";/);assert.ok(s&&Number(s[1])>=57,s&&s[1]);
});

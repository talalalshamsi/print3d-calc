// V8.8.0 (Talal, 26 Dec 2026: «أبدا» on the shared-ledger plan, stage 1):
// each of the owner's devices signs in with the admin password on the
// Worker's /pro/login and keeps a device key. The key stays on the device
// (own localStorage entry, never in a backup), the password is never kept,
// and no business data moves in this stage.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
const block=app.slice(app.indexOf('/* BEGIN PRO DEVICES */'),app.indexOf('/* END PRO DEVICES */'));
assert.ok(block.length>500,'devices block present');

const TOKEN='pd1.'+'A'.repeat(16)+'.'+'b'.repeat(43);
function load(){
  const store=new Map();
  const ctx={
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
    navigator:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',maxTouchPoints:5},
    AbortController,setTimeout,clearTimeout,JSON,
    WEB_SYNC_API_DEFAULT:'https://api.test.invalid'
  };
  vm.createContext(ctx);
  vm.runInContext(block+';this.api={proDeviceToken,setProDeviceToken,proDeviceLogin,proDeviceList,proDeviceRevoke,proDeviceLogout,proDeviceGuessName,PRO_DEVICE_KEY};',ctx);
  return {api:ctx.api,store,ctx};
}
function fakeFetch(status,body,calls){return async(url,opts)=>{calls&&calls.push({url,opts});return {status,ok:status>=200&&status<300,json:async()=>{if(body===undefined)throw new Error('no json');return body}}}}

test('login sends the password once, stores only a well-formed device key',async()=>{
  const {api,store}=load();const calls=[];
  const r=await api.proDeviceLogin('s3cret-pass','آيفون',fakeFetch(200,{ok:true,token:TOKEN,device:{id:'A'.repeat(16)}},calls));
  assert.equal(r.ok,true);
  assert.equal(store.get(api.PRO_DEVICE_KEY),TOKEN);
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://api.test.invalid/pro/login');
  assert.equal(calls[0].opts.method,'POST');
  assert.equal(calls[0].opts.credentials,'omit');
  assert.equal(calls[0].opts.cache,'no-store');
  assert.equal(calls[0].opts.redirect,'error');
  assert.equal(calls[0].opts.headers.Authorization,undefined,'no key on login');
  assert.deepEqual(JSON.parse(calls[0].opts.body),{password:'s3cret-pass',device:'آيفون'});
  for(const v of store.values())assert.ok(!String(v).includes('s3cret-pass'),'password never stored');
});

test('a malformed or missing token from the server is not stored',async()=>{
  for(const token of [undefined,'','pd1.short.x','javascript:alert(1)',TOKEN+'x']){
    const {api,store}=load();
    const r=await api.proDeviceLogin('p','x',fakeFetch(200,{ok:true,token}));
    assert.equal(r.ok,false,String(token));
    assert.equal(store.size,0);
  }
});

test('login errors map to plain reasons and store nothing',async()=>{
  const cases=[[401,'login'],[429,'locked'],[409,'full'],[503,'unconfigured'],[500,'connection'],[0,'connection']];
  for(const [status,reason] of cases){
    const {api,store}=load();
    const f=status===0?async()=>{throw new Error('offline')}:fakeFetch(status,{error:'x'});
    const r=await api.proDeviceLogin('p','x',f);
    assert.equal(r.reason,reason,String(status));
    assert.equal(store.size,0);
  }
  const {api}=load();
  assert.equal((await api.proDeviceLogin('','x',fakeFetch(200,{ok:true,token:TOKEN}))).reason,'empty');
});

test('device calls send the key as a Bearer header and never cookies',async()=>{
  const {api}=load();api.setProDeviceToken(TOKEN);const calls=[];
  const r=await api.proDeviceList(fakeFetch(200,{ok:true,max:10,devices:[{id:'A'.repeat(16),name:'آيفون',current:true}]},calls));
  assert.equal(r.ok,true);assert.equal(r.devices.length,1);
  assert.equal(calls[0].url,'https://api.test.invalid/pro/devices');
  assert.equal(calls[0].opts.headers.Authorization,'Bearer '+TOKEN);
  assert.equal(calls[0].opts.credentials,'omit');
});

test('a rejected key (401) is forgotten on this device',async()=>{
  for(const call of ['proDeviceList','proDeviceRevoke']){
    const {api,store}=load();api.setProDeviceToken(TOKEN);
    const r=await api[call](...(call==='proDeviceRevoke'?['B'.repeat(16)]:[]),fakeFetch(401,{error:'unauthorized'}));
    assert.equal(r.reason,'expired',call);
    assert.equal(store.size,0,call);
  }
});

test('a connection failure keeps the key',async()=>{
  const {api,store}=load();api.setProDeviceToken(TOKEN);
  const r=await api.proDeviceList(async()=>{throw new Error('offline')});
  assert.equal(r.reason,'connection');
  assert.equal(store.get(api.PRO_DEVICE_KEY),TOKEN);
});

test('removing another device keeps this key; removing this one forgets it',async()=>{
  let {api,store}=load();api.setProDeviceToken(TOKEN);const calls=[];
  let r=await api.proDeviceRevoke('B'.repeat(16),fakeFetch(200,{ok:true,id:'B'.repeat(16),current:false},calls));
  assert.equal(r.ok,true);assert.equal(store.get(api.PRO_DEVICE_KEY),TOKEN);
  assert.equal(calls[0].url,'https://api.test.invalid/pro/devices/revoke');
  assert.deepEqual(JSON.parse(calls[0].opts.body),{id:'B'.repeat(16)});
  ({api,store}=load());api.setProDeviceToken(TOKEN);
  r=await api.proDeviceRevoke('A'.repeat(16),fakeFetch(200,{ok:true,id:'A'.repeat(16),current:true}));
  assert.equal(r.current,true);assert.equal(store.size,0);
  ({api}=load());api.setProDeviceToken(TOKEN);
  assert.equal((await api.proDeviceRevoke('C'.repeat(16),fakeFetch(404,{error:'not found'}))).reason,'missing');
});

test('sign out forgets the key even when the server cannot be reached',async()=>{
  let {api,store}=load();api.setProDeviceToken(TOKEN);
  let r=await api.proDeviceLogout(fakeFetch(200,{ok:true}));
  assert.equal(r.ok,true);assert.equal(store.size,0);
  ({api,store}=load());api.setProDeviceToken(TOKEN);
  r=await api.proDeviceLogout(async()=>{throw new Error('offline')});
  assert.equal(r.offline,true);assert.equal(store.size,0);
});

test('a tampered stored value is ignored and never sent',async()=>{
  const {api,store}=load();store.set(api.PRO_DEVICE_KEY,'Bearer evil\r\nX: y');
  assert.equal(api.proDeviceToken(),'');
  let called=false;
  const r=await api.proDeviceList(async()=>{called=true});
  assert.equal(r.reason,'signed-out');assert.equal(called,false);
});

test('device name guess follows the device type',()=>{
  const {api,ctx}=load();
  assert.equal(api.proDeviceGuessName(),'آيفون');
  ctx.navigator.userAgent='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
  assert.equal(api.proDeviceGuessName(),'آيباد'); // iPadOS reports as a Mac with touch
  ctx.navigator.maxTouchPoints=0;
  assert.equal(api.proDeviceGuessName(),'كمبيوتر');
});

test('the device key is kept out of backups and exports',()=>{
  const K=app.slice(app.indexOf('const K={'),app.indexOf('};',app.indexOf('const K={')));
  assert.ok(!K.includes('pro_device'),'not among the backed-up keys');
  assert.ok(!/PRO_DEVICE_KEY/.test(app.replace(block,'')),'key used only inside the devices block');
});

test('the card is owner-only, clears the password field, and calls only the pinned Worker',()=>{
  assert.match(block,/curRole\(\)!=="owner"/);
  assert.match(block,/pass\.value=""/);
  assert.ok(!/innerHTML[^;]*pass\.value/.test(block),'password never rendered');
  assert.match(block,/fetchImpl\(WEB_SYNC_API_DEFAULT\+path/);
  assert.ok(!/toast\([^)]*token/i.test(block),'no key in a toast');
  assert.ok(!/addAudit|audit\(/.test(block),'no key in the audit log');
  assert.match(html,/id="devicesCard"[\s\S]*id="devBox"/);
  assert.ok(html.indexOf('id="devicesCard"')<html.indexOf('id="usersCard"'));
  assert.match(app,/if\(v==="settings"\)\{?renderProDevices\(\);/);
});

test('version 8.8.0 or later with service worker cache v55 or later',()=>{
  const v=app.match(/const APP_VERSION="(\d+)\.(\d+)\.(\d+)";/);assert.ok(v);
  const [a,b]=[Number(v[1]),Number(v[2])];assert.ok(a>8||a===8&&b>=8,v[0]);
  const c=sw.match(/const VERSION = "v(\d+)";/);assert.ok(c&&Number(c[1])>=55,c&&c[1]);
});

test("failed persistence never claims login succeeded and revokes newly issued device",async()=>{
 const {api,ctx,store}=load(),calls=[];ctx.localStorage.setItem=()=>{throw Error("quota")};
 const r=await api.proDeviceLogin("synthetic","test",async(url,opts)=>{calls.push({url,opts});return url.endsWith("/login")?{status:200,ok:true,json:async()=>({ok:true,token:TOKEN})}:{status:200,ok:true,json:async()=>({ok:true})}});
 assert.equal(r.ok,false);assert.equal(r.reason,"storage");assert.equal(r.cleanup,true);assert.equal(store.size,0);assert.equal(calls.length,2);assert.equal(calls[1].opts.headers.Authorization,"Bearer "+TOKEN);
});
test("stale logout or 401 may not erase a newer login",async()=>{
 const {api}=load(),newer="pd1."+"C".repeat(16)+"."+"d".repeat(43);api.setProDeviceToken(TOKEN);
 await api.proDeviceList(async()=>{api.setProDeviceToken(newer);return {status:401,ok:false,json:async()=>({})}});assert.equal(api.proDeviceToken(),newer);
 api.setProDeviceToken(TOKEN);await api.proDeviceLogout(async()=>{api.setProDeviceToken(newer);return {status:200,ok:true,json:async()=>({ok:true})}});assert.equal(api.proDeviceToken(),newer);
});

test("a late login response cannot overwrite a newer session; unused server token is revoked",async()=>{
 const {api}=load(),newer="pd1."+"C".repeat(16)+"."+"d".repeat(43),calls=[];
 const r=await api.proDeviceLogin("synthetic","test",async(url,opts)=>{calls.push({url,opts});if(url.endsWith("/login")){api.setProDeviceToken(newer);return {status:200,ok:true,json:async()=>({ok:true,token:TOKEN})}}return {status:200,ok:true,json:async()=>({ok:true})}});
 assert.equal(r.reason,"stale");assert.equal(api.proDeviceToken(),newer);assert.equal(calls[1].opts.headers.Authorization,"Bearer "+TOKEN);
});

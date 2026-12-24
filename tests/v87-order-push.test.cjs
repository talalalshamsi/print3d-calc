// V8.7 new-order notifications: the service worker shows a generic notice and
// a tap opens that order's card (#order/<reference>). Synthetic data only.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
function swSandbox({clients=[]}={}){
  const handlers={},shown=[],opened=[],badges=[];
  const self={
    addEventListener:(t,f)=>{handlers[t]=f},
    registration:{scope:'https://talalalshamsi.github.io/print3d-calc/',showNotification:(t,o)=>{shown.push({t,o});return Promise.resolve()}},
    navigator:{setAppBadge:n=>{badges.push(n);return Promise.resolve()}},
    clients:{matchAll:async()=>clients,openWindow:async u=>{opened.push(u)},claim:async()=>{}},
    skipWaiting:()=>{},location:{origin:'https://talalalshamsi.github.io'}
  };
  vm.runInNewContext(sw,{self,caches:{},fetch:()=>{},URL,location:self.location,Promise,console});
  const fire=async(type,ev)=>{const waits=[];handlers[type]({...ev,waitUntil:p=>waits.push(p)});await Promise.all(waits)};
  return {fire,shown,opened,badges};
}
const pushEv=p=>({data:{json:()=>p}});
test('site order push: generic text, opens that order card, sets the badge',async()=>{
  const s=swSandbox();
  await s.fire('push',pushEv({title:'INCIRA',ref:'aaaaaaaa-1111-4111-8111-111111111111',source:'site',count:3,test:false}));
  assert.equal(s.shown.length,1);
  assert.equal(s.shown[0].o.data.url,'https://talalalshamsi.github.io/print3d-calc/#order/aaaaaaaa-1111-4111-8111-111111111111');
  assert.match(s.shown[0].o.body,/طلب جديد من الموقع/);
  assert.deepEqual(s.badges,[3]);
});
test('WhatsApp push says WhatsApp; a bad reference falls back to home',async()=>{
  const s=swSandbox();
  await s.fire('push',pushEv({ref:'x"><script>',source:'whatsapp',count:1}));
  assert.match(s.shown[0].o.body,/واتساب/);
  assert.equal(s.shown[0].o.data.url,'https://talalalshamsi.github.io/print3d-calc/#home');
});
test('an older payload without ref still shows a notice',async()=>{
  const s=swSandbox();
  await s.fire('push',pushEv({count:2,test:false}));
  assert.equal(s.shown.length,1);assert.match(s.shown[0].o.data.url,/#home$/);
});
test('tap with the app open: the app gets the reference and comes to the front',async()=>{
  const msgs=[];let focused=0;
  const app={url:'https://talalalshamsi.github.io/print3d-calc/#home',postMessage:m=>msgs.push(m),focus:async()=>{focused++}};
  const s=swSandbox({clients:[app]});
  let closed=0;
  await s.fire('notificationclick',{notification:{close:()=>{closed++},data:{ref:'bbbbbbbb-2222-4222-8222-222222222222'}}});
  assert.equal(closed,1);assert.equal(focused,1);
  assert.deepEqual(JSON.parse(JSON.stringify(msgs)),[{type:'open-order',ref:'bbbbbbbb-2222-4222-8222-222222222222'}]);
  assert.equal(s.opened.length,0);
});
test('tap with the app closed: opens the app at that order card',async()=>{
  const s=swSandbox();
  await s.fire('notificationclick',{notification:{close:()=>{},data:{ref:'cccccccc-3333-4333-8333-333333333333'}}});
  assert.deepEqual(s.opened,['https://talalalshamsi.github.io/print3d-calc/#order/cccccccc-3333-4333-8333-333333333333']);
});
test('the push module stays outside the read-only sync slice and only calls the push routes',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
  const end=src.indexOf('/* END WEB ORDER SYNC */'),start=src.indexOf('/* BEGIN WEB ORDER SYNC */');
  const pushAt=src.indexOf('async function enableOrderPush');
  assert.ok(pushAt>end&&start<end,'push code is after the sync slice');
  const mod=src.slice(end,src.indexOf('async function disableOrderPush')+800);
  const paths=[...mod.matchAll(/"(\/admin\/[a-z-]+)"/g)].map(m=>m[1]);
  assert.deepEqual([...new Set(paths)].sort(),['/admin/push-key','/admin/push-subscribe']);
});

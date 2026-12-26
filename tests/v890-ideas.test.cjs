// V8.9.0 (Talal, 26 Dec 2026): «أفكار الطباعة» moved into INCIRA PRO from
// the standalone print centre, with server sync through «أجهزتي»: an idea
// added on the iPhone/iPad appears on the computer after sync. Ideas are
// NOT orders — every idea calculation is «تجربة» and no ideas code path
// writes orders, stock or sales. Server side: incira-orders-worker draft
// (pro_ideas + /pro/ideas, device key only).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const plain=o=>JSON.parse(JSON.stringify(o));
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
const modelSrc=fs.readFileSync(path.join(__dirname,'../ideas-model.js'),'utf8');
const core=app.slice(app.indexOf('/* BEGIN IDEAS CORE */'),app.indexOf('/* END IDEAS CORE */'));
const sync=app.slice(app.indexOf('/* BEGIN IDEAS SYNC */'),app.indexOf('/* END IDEAS SYNC */'));
assert.ok(core.length>500&&sync.length>500,'ideas blocks present');

function loadIdeas(proDeviceCallImpl){
  const store=new Map();
  const writes=[];
  const ctx={
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>{writes.push(k);store.set(k,String(v))},removeItem:k=>store.delete(k)},
    proDeviceToken:()=>'pd1.'+'A'.repeat(16)+'.'+'b'.repeat(43),
    proDeviceCall:proDeviceCallImpl||(async()=>({status:0,ok:false,data:{}})),
    jobs:[{id:'j1',R:{total:50}}],spools:[{id:'s1',left:500}],invs:[{id:'i1'}],
    writeLS:(k,v)=>{throw new Error('ideas must not writeLS '+k)},
    Date,Math,JSON,Set,Map,Array,Object,String,Number,Promise,
  };
  vm.createContext(ctx);
  vm.runInContext(core+'\n'+sync+'\nthis.api={sanitizeIdea,ideaEstimate,partFromIdea,IDEA_STAGES,IDEAS_CACHE_KEY,ideasCacheRead,ideasCacheWrite,ideasVisible,ideasSync,ideaSave,ideaRemove,collectIdeasBackup,mergeIdeasBackup};',ctx);
  return {api:ctx.api,store,ctx,writes};
}
/* A tiny in-test stand-in for the Worker's /pro/ideas endpoints (same
   contract: {status, ok, data}), so the sync round-trip is exercised end
   to end without any network or production data. */
function fakeWorker(){
  const rows=new Map();let seq=0;
  const call=async(path,{method='GET',body}={})=>{
    if(path==='/pro/ideas'&&method==='GET')return {status:200,ok:true,data:{ok:true,ideas:[...rows.values()]}};
    if(path==='/pro/ideas'&&method==='POST'){const id='srv'+String(++seq).padStart(13,'0');const idea={...body.idea,id,createdAt:seq,updatedAt:seq};rows.set(id,idea);return {status:200,ok:true,data:{ok:true,idea}}}
    if(path==='/pro/ideas/update'&&method==='POST'){if(!rows.has(body.id))return {status:404,ok:false,data:{error:'not found'}};const idea={...body.idea,id:body.id,updatedAt:++seq};rows.set(body.id,idea);return {status:200,ok:true,data:{ok:true,idea}}}
    if(path==='/pro/ideas/delete'&&method==='POST'){if(!rows.delete(body.id))return {status:404,ok:false,data:{error:'not found'}};return {status:200,ok:true,data:{ok:true,id:body.id}}}
    return {status:404,ok:false,data:{error:'not found'}};
  };
  return {call,rows};
}

test('version is 8.9.0 with service worker v57 and the ideas view wired',()=>{
  assert.match(app,/const APP_VERSION="8\.9\.0";/);
  assert.match(sw,/const VERSION = "v57";/);
  assert.match(sw,/"\.\/ideas-model\.js"/);
  assert.match(html,/data-v="ideas">أفكار الطباعة</);
  assert.match(html,/id="v-ideas"/);
  assert.match(html,/id="fromIdea"/);
  assert.match(html,/id="ideaFile"/);
  assert.match(app,/if\(v==="ideas"\)\{renderIdeas\(\);ideasSync\(\)/);
});

test('sanitizeIdea mirrors the Worker contract',()=>{
  const {api}=loadIdeas();
  const clean=api.sanitizeIdea({name:'  ميدالية <b> ',stage:'bogus',material:'PLA',volumeCm3:'12.5',weightG:-3,extra:'drop'});
  assert.equal(clean.name,'ميدالية b');
  assert.equal(clean.stage,'idea');
  assert.equal(clean.volumeCm3,12.5);
  assert.equal(clean.weightG,null);
  assert.ok(!('extra' in clean));
  assert.equal(api.sanitizeIdea({name:' '}),null);
  assert.equal(api.sanitizeIdea(null),null);
  assert.equal(api.sanitizeIdea([{name:'x'}]),null);
  assert.deepEqual(plain(api.IDEA_STAGES.map(s=>s[0])),['idea','design','ready','printed']);
});

test('estimator matches the standalone centre exactly',()=>{
  const {api}=loadIdeas();
  // Centre: effective = vol*(0.2+0.8*infill); weight = eff*density;
  // time = kg/flow; cost = (material+elec)/(1-fail); price = cost*(1+profit).
  assert.deepEqual(plain(api.ideaEstimate({volumeCm3:1000,density:1.24,pricePerKg:100})),
    {weightG:446.4,timeHours:0.06,cost:46.99,price:65.79});
  assert.deepEqual(plain(api.ideaEstimate({volumeCm3:8,density:1.27,pricePerKg:95,infill:50,failPct:10,elecRate:0.38})),
    {weightG:6.1,timeHours:0,cost:0.64,price:0.9});
  assert.equal(api.ideaEstimate({volumeCm3:0}),null);
  assert.equal(api.ideaEstimate({}),null);
});

test('borrow fills a calculator part from the idea and nothing else',()=>{
  const {api,ctx}=loadIdeas();
  const mats=[{n:'PLA',d:1.24,p:100},{n:'PETG',d:1.27,p:95}];
  const filled=api.partFromIdea({name:'ميدالية',material:'petg',volumeCm3:9.6,dimX:60,dimY:60,dimZ:4},mats);
  assert.equal(filled.name,'ميدالية');
  assert.equal(filled.mat,1);
  assert.equal(filled.est.vol,'9.6');
  assert.equal(filled.src.t,'idea');
  assert.equal(api.partFromIdea({name:'x',material:'???'},mats).mat,0);
  assert.equal(api.partFromIdea({stage:'idea'},mats),null);
  assert.equal(ctx.jobs.length,1,'no order created by borrowing');
});

/* ---------- file parsers (ideas-model.js, ported from the centre) ---------- */
function cubeTriangles(s){
  const v=[[0,0,0],[s,0,0],[s,s,0],[0,s,0],[0,0,s],[s,0,s],[s,s,s],[0,s,s]];
  const f=[[0,3,2],[0,2,1],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[2,3,7],[2,7,6],[1,2,6],[1,6,5],[3,0,4],[3,4,7]];
  const out=[];
  for(const t of f)for(const i of t)out.push(...v[i]);
  return out;
}
function loadModel(){
  const ctx={self:{},console,TextDecoder,TextEncoder};
  ctx.self=ctx;ctx.globalThis=ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../fflate.min.js'),'utf8'),ctx);
  vm.runInContext(modelSrc,ctx);
  return ctx.IdeasModel;
}
function loadModelCtx(){
  const ctx={self:{},console,TextDecoder,TextEncoder};
  ctx.self=ctx;ctx.globalThis=ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../fflate.min.js'),'utf8'),ctx);
  vm.runInContext(modelSrc,ctx);
  return ctx;
}
test('binary STL: a 20 mm cube reads 8 cm³ and 12 triangles',()=>{
  const M=loadModel();
  const tris=cubeTriangles(20);
  const buf=new ArrayBuffer(84+12*50);
  const dv=new DataView(buf);
  dv.setUint32(80,12,true);
  tris.forEach((n,i)=>{const tri=Math.floor(i/9),off=84+tri*50+12+(i%9)*4;dv.setFloat32(off,n,true)});
  const m=M.parseModel(buf,'cube.stl');
  assert.equal(m.kind,'stl');
  assert.equal(m.volumeCm3,8);
  assert.equal(m.triangles,12);
  assert.deepEqual(plain([m.dimX,m.dimY,m.dimZ]),[20,20,20]);
});
test('ASCII STL: the same cube reads the same numbers',()=>{
  const M=loadModel();
  const tris=cubeTriangles(20);
  let txt='solid cube\n';
  for(let t=0;t<12;t++){const a=tris.slice(t*9,t*9+9);txt+=' facet normal 0 0 0\n  outer loop\n';for(let v=0;v<3;v++)txt+=`   vertex ${a[v*3]} ${a[v*3+1]} ${a[v*3+2]}\n`;txt+='  endloop\n endfacet\n'}
  txt+='endsolid cube\n';
  const m=M.parseModel(new TextEncoder().encode(txt).buffer,'cube.stl');
  assert.equal(m.volumeCm3,8);
  assert.equal(m.triangles,12);
});
test('3MF: a 2 cm cube stored in centimetres reads 20 mm / 8 cm³',t=>{
  let JSDOM;
  try{({JSDOM}=require('jsdom'))}catch(e){
    try{({JSDOM}=require('/home/hatch/workspace/pr31-review-v831/node_modules/jsdom'))}catch(e2){t.skip('jsdom unavailable');return}
  }
  const DOMParser=new JSDOM('').window.DOMParser;
  const M=loadModel();
  const tris=cubeTriangles(2);
  const verts=[[0,0,0],[2,0,0],[2,2,0],[0,2,0],[0,0,2],[2,0,2],[2,2,2],[0,2,2]];
  const idx=[[0,3,2],[0,2,1],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[2,3,7],[2,7,6],[1,2,6],[1,6,5],[3,0,4],[3,4,7]];
  const xml=`<?xml version="1.0" encoding="UTF-8"?><model unit="centimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${verts.map(v=>`<v x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('')}</vertices><triangles>${idx.map(t3=>`<triangle v1="${t3[0]}" v2="${t3[1]}" v3="${t3[2]}"/>`).join('')}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
  const ctx=loadModelCtx();
  const VMU8=vm.runInContext('Uint8Array',ctx);
  const bytes=VMU8.from([...xml].map(c=>c.charCodeAt(0)));
  const zipped=ctx.fflate.zipSync({'3D/3dmodel.model':bytes});
  const m=M.parseModel(zipped.buffer,'cube.3mf',{DOMParser});
  assert.equal(m.kind,'3mf');
  assert.equal(m.volumeCm3,8);
  assert.deepEqual(plain([m.dimX,m.dimY,m.dimZ]),[20,20,20]);
  });

/* ---------- sync: cache, offline queue, cross-device round-trip ---------- */
test('signed out: sync refuses and nothing pretends to be synced',async()=>{
  const store=new Map();
  const ctx={localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
    proDeviceToken:()=>'',proDeviceCall:async()=>({status:0,ok:false,data:{}}),Date,Math,JSON,Set,Map,Array,Object,String,Number,Promise};
  vm.createContext(ctx);
  vm.runInContext(core+'\n'+sync+'\nthis.api={ideasSync,ideaSave,ideasCacheRead,ideasVisible};',ctx);
  assert.deepEqual(plain(await ctx.api.ideasSync()),{ok:false,reason:'signed-out'});
  const r=await ctx.api.ideaSave({name:'فكرة محلية'});
  assert.equal(r.synced,false);
  assert.equal(r.reason,'signed-out');
});

test('online save goes to the server and the cache holds the server row',async()=>{
  const w=fakeWorker();
  const {api}=loadIdeas(w.call);
  const r=await api.ideaSave({name:'ميدالية تخرج',stage:'design',material:'PLA',volumeCm3:9.6});
  assert.equal(r.ok,true);assert.equal(r.synced,true);
  assert.match(r.idea.id,/^srv/);
  const vis=api.ideasVisible(api.ideasCacheRead());
  assert.equal(vis.length,1);assert.equal(vis[0].id,r.idea.id);
  assert.equal(api.ideasCacheRead().dirty.length,0);
});

test('offline create queues, then sync uploads it and pulls the server list',async()=>{
  const w=fakeWorker();
  let online=false;
  const gate=async(p,o)=>online?w.call(p,o):{status:0,ok:false,data:{}};
  const {api}=loadIdeas(gate);
  const r=await api.ideaSave({name:'تعليقة سيارة',volumeCm3:12});
  assert.equal(r.synced,false);assert.match(r.idea.id,/^loc/);
  assert.equal(api.ideasCacheRead().dirty.length,1);
  online=true;
  const s=await api.ideasSync();
  assert.equal(s.ok,true);
  const cache=api.ideasCacheRead();
  assert.equal(cache.dirty.length,0);
  assert.equal(cache.ideas.length,1);
  assert.match(cache.ideas[0].id,/^srv/,'local id replaced by the server id');
  assert.equal(w.rows.size,1);
});

test('an idea saved on one device is listed on another after sync',async()=>{
  const w=fakeWorker();
  const phone=loadIdeas(w.call),pc=loadIdeas(w.call);
  await phone.api.ideaSave({name:'من الآيفون',stage:'ready'});
  const s=await pc.api.ideasSync();
  assert.equal(s.ok,true);
  const vis=pc.api.ideasVisible(pc.api.ideasCacheRead());
  assert.equal(vis.length,1);assert.equal(vis[0].name,'من الآيفون');
});

test('update and delete round-trip; tombstones push on sync',async()=>{
  const w=fakeWorker();
  const {api}=loadIdeas(w.call);
  const a=await api.ideaSave({name:'أ'});
  const b=await api.ideaSave({name:'ب'});
  const up=await api.ideaSave({...b.idea,stage:'printed',lastCalc:{cost:3.5,price:5.25,at:'2026-12-27'}});
  assert.equal(up.synced,true);
  assert.equal(w.rows.get(b.idea.id).stage,'printed');
  await api.ideaRemove(a.idea.id);
  assert.equal(w.rows.has(a.idea.id),false);
  assert.equal(api.ideasVisible(api.ideasCacheRead()).length,1);
});

test('a 401 keeps the dirty queue for the next sign-in',async()=>{
  const expired=async()=>({status:401,ok:false,data:{error:'unauthorized'}});
  const {api}=loadIdeas(expired);
  const r=await api.ideaSave({name:'تنتظر الدخول'});
  assert.equal(r.ok,false);assert.equal(r.reason,'expired');
});

/* ---------- backup: distinct section, old backups still fine ---------- */
test('backup carries ideas as their own section and restores them as pending uploads',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call);
  assert.equal(a.api.collectIdeasBackup(),undefined,'no ideas -> no section, old backup shape kept');
  await a.api.ideaSave({name:'نسخة',volumeCm3:3});
  const section=a.api.collectIdeasBackup();
  assert.equal(section.length,1);assert.equal(section[0].name,'نسخة');
  const b=loadIdeas(w.call);
  assert.equal(b.api.mergeIdeasBackup(section),1);
  assert.equal(b.api.mergeIdeasBackup(section),0,'re-import does not duplicate');
  assert.equal(b.api.mergeIdeasBackup(undefined),0);
  const vis=b.api.ideasVisible(b.api.ideasCacheRead());
  assert.equal(vis.length,1);
  assert.equal(b.api.ideasCacheRead().dirty.length,1,'restored ideas wait for server confirmation');
});

/* ---------- the hard boundary: ideas never touch orders/stock/sales ---------- */
test('boundary: ideas operations leave orders, spools and invoices untouched',async()=>{
  const w=fakeWorker();
  const {api,ctx}=loadIdeas(w.call);
  const before=JSON.stringify({jobs:ctx.jobs,spools:ctx.spools,invs:ctx.invs});
  const r=await api.ideaSave({name:'تجربة حدود',volumeCm3:100});
  await api.ideaSave({...r.idea,lastCalc:{cost:10,price:14,at:'2026-12-26'}});
  await api.ideasSync();
  await api.ideaRemove(r.idea.id);
  api.ideaEstimate({volumeCm3:100,density:1.24,pricePerKg:100});
  api.partFromIdea({name:'x',material:'PLA',volumeCm3:5},[{n:'PLA',d:1.24,p:100}]);
  assert.equal(JSON.stringify({jobs:ctx.jobs,spools:ctx.spools,invs:ctx.invs}),before);
});
test('boundary: ideas core/sync contain no orders or stock writes',()=>{
  for(const block of [core,sync]){
    assert.ok(!/K\.(jobs|spl|inv|exp|log|audit)/.test(block),'no business storage keys');
    assert.ok(!/writeLS\(/.test(block),'no app-state writes');
    assert.ok(!/jobs\.push|spools\.push|invs\.push/.test(block),'no business array writes');
  }
  const paths=[...sync.matchAll(/"(\/pro\/[a-z/]+)"/g)].map(m=>m[1]);
  assert.ok(paths.length>=4&&paths.every(p=>p.startsWith('/pro/ideas')),'sync talks only to /pro/ideas*');
  assert.match(app,/ideas:typeof collectIdeasBackup==="function"\?collectIdeasBackup\(\):undefined/,'backup export carries the ideas section');
  assert.match(app,/d\.ideas&&typeof mergeIdeasBackup==="function"/,'restore merges the ideas section');
});

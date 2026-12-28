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
  vm.runInContext(core+'\n'+sync+'\nthis.api={sanitizeIdea,ideaEstimate,partFromIdea,IDEA_STAGES,IDEAS_CACHE_KEY,ideasCacheRead,ideasCacheWrite,ideasVisible,ideasSync,ideaSave,ideaRemove,collectIdeasBackup,mergeIdeasBackup,ideasRestoreDecide};',ctx);
  return {api:ctx.api,store,ctx,writes};
}
/* A tiny in-test stand-in for the Worker's /pro/ideas endpoints (same
   contract: {status, ok, data}), so the sync round-trip is exercised end
   to end without any network or production data. */
function fakeWorker(){
  const rows=new Map();let seq=0;
  const call=async(path,{method='GET',body}={})=>{
    if(path==='/pro/ideas'&&method==='GET')return {status:200,ok:true,data:{ok:true,ideas:[...rows.values()]}};
    // Same versioned contract as the Worker: a change or delete must name the
    // version it was made from, or it gets 409 with the current idea.
    if(path==='/pro/ideas'&&method==='POST'){const id='srv'+String(++seq).padStart(13,'0');const idea={...body.idea,id,createdAt:seq,updatedAt:seq,version:1};rows.set(id,idea);return {status:200,ok:true,data:{ok:true,idea}}}
    if(path==='/pro/ideas/update'&&method==='POST'){const cur=rows.get(body.id);if(!cur)return {status:404,ok:false,data:{error:'not found'}};if(!Number.isSafeInteger(body.baseVersion))return {status:400,ok:false,data:{error:'invalid'}};if(cur.version!==body.baseVersion)return {status:409,ok:false,data:{error:'conflict',idea:cur}};const idea={...body.idea,id:body.id,createdAt:cur.createdAt,updatedAt:++seq,version:cur.version+1};rows.set(body.id,idea);return {status:200,ok:true,data:{ok:true,idea}}}
    if(path==='/pro/ideas/delete'&&method==='POST'){const cur=rows.get(body.id);if(!cur)return {status:404,ok:false,data:{error:'not found'}};if(!Number.isSafeInteger(body.baseVersion))return {status:400,ok:false,data:{error:'invalid'}};if(cur.version!==body.baseVersion)return {status:409,ok:false,data:{error:'conflict',idea:cur}};rows.delete(body.id);return {status:200,ok:true,data:{ok:true,id:body.id}}}
    return {status:404,ok:false,data:{error:'not found'}};
  };
  return {call,rows};
}

test('version 8.9.0 or later with service worker v57 or later and the ideas view wired',()=>{
  const v=app.match(/const APP_VERSION="(\d+)\.(\d+)\.(\d+)";/);assert.ok(v&&(+v[1]>8||+v[1]===8&&+v[2]>=9),v&&v[0]);
  const c=sw.match(/const VERSION = "v(\d+)";/);assert.ok(c&&+c[1]>=57,c&&c[1]);
  assert.doesNotMatch(sw,/ideas-model\.js/);
  assert.match(sw,/"\.\/model3d\.js"/);
  assert.match(html,/data-v="ideas">أفكار الطباعة</);
  assert.match(html,/id="v-ideas"/);
  assert.match(html,/id="fromIdea"/);
  assert.match(html,/id="ideaFile"/);
  assert.match(app,/if\(v==="ideas"\)\{renderIdeas\(\);if\(ideasAllowed\(\)\)ideasSync\(\)/);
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

/* ---------- file parsers: ONE reader (model3d.js) for both doors ----------
   V8.11.1: the ideas file path used to load its own lightweight parser
   (ideas-model.js, ported from the centre); that file is deleted and
   useIdeaFile now reads through the calculator's Model3D reader. These
   checks therefore run against model3d.js and assert the values the ideas
   sheet receives (volume rounded to 2 dp, dimensions to 1 dp — the same
   stored-idea contract as before). Full one-reader coverage (production
   p:path layout, both vertex dialects, sliced files) lives in
   tests/v8111-ideas-one-reader.test.cjs. */
function cubeTriangles(s){
  const v=[[0,0,0],[s,0,0],[s,s,0],[0,s,0],[0,0,s],[s,0,s],[s,s,s],[0,s,s]];
  const f=[[0,3,2],[0,2,1],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[2,3,7],[2,7,6],[1,2,6],[1,6,5],[3,0,4],[3,4,7]];
  const out=[];
  for(const t of f)for(const i of t)out.push(...v[i]);
  return out;
}
function loadReader(){
  const ctx={self:{},console,TextDecoder,TextEncoder};
  ctx.self=ctx;ctx.globalThis=ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../fflate.min.js'),'utf8'),ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../model3d.js'),'utf8'),ctx);
  return ctx;
}
const fakeFile=(name,buf)=>({name,size:buf.byteLength,arrayBuffer:async()=>buf});
// The parsed object useIdeaFile hands to ideaCalcSheet for a mesh result.
const ideaParsed=r=>({kind:String(r.format||'').toLowerCase().indexOf('stl')===0?'stl':'3mf',
  dimX:+r.size[0].toFixed(1),dimY:+r.size[1].toFixed(1),dimZ:+r.size[2].toFixed(1),volumeCm3:+r.volCm3.toFixed(2)});
test('binary STL: a 20 mm cube reads 8 cm³ and 12 triangles',async()=>{
  const ctx=loadReader();
  const tris=cubeTriangles(20);
  const buf=new ArrayBuffer(84+12*50);
  const dv=new DataView(buf);
  dv.setUint32(80,12,true);
  tris.forEach((n,i)=>{const tri=Math.floor(i/9),off=84+tri*50+12+(i%9)*4;dv.setFloat32(off,n,true)});
  const r=await ctx.Model3D.read(fakeFile('cube.stl',buf));
  assert.equal(r.tris,12);
  const m=ideaParsed(r);
  assert.equal(m.kind,'stl');
  assert.equal(m.volumeCm3,8);
  assert.deepEqual(plain([m.dimX,m.dimY,m.dimZ]),[20,20,20]);
});
test('ASCII STL: the same cube reads the same numbers',async()=>{
  const ctx=loadReader();
  const tris=cubeTriangles(20);
  let txt='solid cube\n';
  for(let t=0;t<12;t++){const a=tris.slice(t*9,t*9+9);txt+=' facet normal 0 0 0\n  outer loop\n';for(let v=0;v<3;v++)txt+=`   vertex ${a[v*3]} ${a[v*3+1]} ${a[v*3+2]}\n`;txt+='  endloop\n endfacet\n'}
  txt+='endsolid cube\n';
  const r=await ctx.Model3D.read(fakeFile('cube.stl',new TextEncoder().encode(txt).buffer));
  assert.equal(r.tris,12);
  assert.equal(ideaParsed(r).volumeCm3,8);
});
test('3MF: a 2 cm cube stored in centimetres reads 20 mm / 8 cm³',async()=>{
  const ctx=loadReader();
  const verts=[[0,0,0],[2,0,0],[2,2,0],[0,2,0],[0,0,2],[2,0,2],[2,2,2],[0,2,2]];
  const idx=[[0,3,2],[0,2,1],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[2,3,7],[2,7,6],[1,2,6],[1,6,5],[3,0,4],[3,4,7]];
  const xml=`<?xml version="1.0" encoding="UTF-8"?><model unit="centimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${verts.map(v=>`<v x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('')}</vertices><triangles>${idx.map(t3=>`<triangle v1="${t3[0]}" v2="${t3[1]}" v3="${t3[2]}"/>`).join('')}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
  const VMU8=vm.runInContext('Uint8Array',ctx);
  const bytes=VMU8.from([...xml].map(c=>c.charCodeAt(0)));
  const zipped=ctx.fflate.zipSync({'3D/3dmodel.model':bytes});
  const buf=zipped.buffer.slice(zipped.byteOffset,zipped.byteOffset+zipped.byteLength);
  const m=ideaParsed(await ctx.Model3D.read(fakeFile('cube.3mf',buf)));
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
  // A server idea from a backup is held aside, never queued as an overwrite.
  assert.equal(b.api.ideasCacheRead().dirty.length,0);
  assert.equal(b.api.ideasCacheRead().restore.length,1);
  const r=await b.api.ideasSync();
  assert.equal(r.ok,true);assert.equal(r.restorable,0);assert.equal(r.skipped,1,'the server already has that idea, so the backup copy is dropped');
  assert.equal(w.rows.size,1,'nothing duplicated on the server');
  assert.equal(b.api.ideasVisible(b.api.ideasCacheRead()).length,1);
  assert.equal(b.api.ideasCacheRead().restore.length,0);
});

/* ---------- review fixes (Claude, 26 Dec 2026): versions, restore, owner ---------- */
test('A1: an offline edit from an older version never overwrites a newer one; it becomes a copy',async()=>{
  const w=fakeWorker();
  const phone=loadIdeas(w.call);
  const made=(await phone.api.ideaSave({name:'مزهرية',note:'أول'})).idea;
  // The computer has the same idea, then goes offline and edits it.
  const pc=loadIdeas(async()=>({status:0,ok:false,data:{}}));
  pc.api.ideasCacheWrite({ideas:[made],dirty:[],deleted:[],restore:[]});
  const off=await pc.api.ideaSave({...made,note:'تعديل الكمبيوتر بدون نت'});
  assert.equal(off.synced,false);
  assert.equal(pc.api.ideasCacheRead().ideas[0].version,1,'the queued edit keeps the version it was made from');
  // Meanwhile the phone edits the same idea online.
  const newer=await phone.api.ideaSave({...made,note:'تعديل الآيفون'});
  assert.equal(newer.synced,true);assert.equal(w.rows.get(made.id).version,2);
  // The computer comes back online and syncs.
  pc.ctx.proDeviceCall=w.call;
  const r=await pc.api.ideasSync();
  assert.equal(r.ok,true);assert.equal(r.conflicts,1);
  assert.equal(w.rows.get(made.id).note,'تعديل الآيفون','the newer edit is untouched');
  const copy=[...w.rows.values()].find(i=>i.id!==made.id);
  assert.ok(copy,'the stale edit is kept as a separate idea');
  assert.equal(copy.note,'تعديل الكمبيوتر بدون نت');
  assert.match(copy.name,/نسخة من هالجهاز/);
  assert.equal(pc.api.ideasVisible(pc.api.ideasCacheRead()).length,2);
  assert.equal(pc.api.ideasCacheRead().dirty.length,0);
});
test('A1: an online save against a newer version keeps both and says so',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call),b=loadIdeas(w.call);
  const made=(await a.api.ideaSave({name:'علبة'})).idea;
  await b.api.ideasSync();
  await a.api.ideaSave({...made,note:'من أ'});
  const r=await b.api.ideaSave({...b.api.ideasCacheRead().ideas[0],note:'من ب'});
  assert.equal(r.ok,true);assert.equal(r.conflict,true);assert.equal(r.synced,true);
  assert.equal(w.rows.get(made.id).note,'من أ');
  assert.equal(w.rows.size,2);
  assert.ok([...w.rows.values()].some(i=>i.note==='من ب'&&/نسخة من هالجهاز/.test(i.name)));
});
test('A1: a delete from an older version is refused; the newer idea stays',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call),b=loadIdeas(w.call);
  const made=(await a.api.ideaSave({name:'ميدالية'})).idea;
  await b.api.ideasSync();
  await a.api.ideaSave({...made,stage:'ready'});
  const r=await b.api.ideaRemove(made.id);
  assert.equal(r.ok,false);assert.equal(r.reason,'conflict');
  assert.equal(w.rows.has(made.id),true);
  assert.equal(b.api.ideasCacheRead().ideas[0].stage,'ready','this device now shows the newer idea');
});
test('A1: an offline delete that meets a newer edit keeps the idea',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call);
  const made=(await a.api.ideaSave({name:'حامل'})).idea;
  const b=loadIdeas(async()=>({status:0,ok:false,data:{}}));
  b.api.ideasCacheWrite({ideas:[made],dirty:[],deleted:[],restore:[]});
  const off=await b.api.ideaRemove(made.id);
  assert.equal(off.synced,false);
  await a.api.ideaSave({...made,note:'تعديل أحدث'});
  b.ctx.proDeviceCall=w.call;
  const r=await b.api.ideasSync();
  assert.equal(r.ok,true);assert.equal(r.conflicts,1);
  assert.equal(w.rows.has(made.id),true);
  assert.equal(b.api.ideasVisible(b.api.ideasCacheRead())[0].note,'تعديل أحدث');
});
test('A1: an offline delete with no newer edit goes through on sync',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call);
  const made=(await a.api.ideaSave({name:'مسطرة'})).idea;
  a.ctx.proDeviceCall=async()=>({status:0,ok:false,data:{}});
  await a.api.ideaRemove(made.id);
  a.ctx.proDeviceCall=w.call;
  const r=await a.api.ideasSync();
  assert.equal(r.ok,true);assert.equal(w.rows.size,0);assert.equal(a.api.ideasCacheRead().deleted.length,0);
});
test('A1: a queued edit survives a pull until the server confirms it',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call);
  const made=(await a.api.ideaSave({name:'مفتاح'})).idea;
  // The update fails (server busy) but the list still answers.
  a.ctx.proDeviceCall=async(p,o)=>p==='/pro/ideas/update'?{status:500,ok:false,data:{}}:w.call(p,o);
  await a.api.ideaSave({...made,note:'تعديل ينتظر'});
  const r=await a.api.ideasSync();
  assert.equal(r.ok,true);assert.equal(r.pending,1);
  assert.equal(a.api.ideasCacheRead().ideas[0].note,'تعديل ينتظر','the pull did not throw the edit away');
  a.ctx.proDeviceCall=w.call;
  await a.api.ideasSync();
  assert.equal(w.rows.get(made.id).note,'تعديل ينتظر');
});
test('A1: an edit of an idea deleted on another device is kept as a new idea',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call);
  const made=(await a.api.ideaSave({name:'قاعدة'})).idea;
  const b=loadIdeas(async()=>({status:0,ok:false,data:{}}));
  b.api.ideasCacheWrite({ideas:[made],dirty:[],deleted:[],restore:[]});
  await b.api.ideaSave({...made,note:'تعديل'});
  await a.api.ideaRemove(made.id);
  b.ctx.proDeviceCall=w.call;
  await b.api.ideasSync();
  assert.equal(w.rows.size,1);assert.equal([...w.rows.values()][0].note,'تعديل');
});
test('A4: an old backup restored on a fresh device neither overwrites nor revives',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call);
  const keep=(await a.api.ideaSave({name:'تبقى',note:'قديم'})).idea;
  const gone=(await a.api.ideaSave({name:'تنحذف'})).idea;
  const oldBackup=a.api.collectIdeasBackup();
  await a.api.ideaSave({...a.api.ideasCacheRead().ideas.find(i=>i.id===keep.id),note:'أحدث'});
  await a.api.ideaRemove(gone.id);
  const fresh=loadIdeas(w.call);
  assert.equal(fresh.api.mergeIdeasBackup(oldBackup),2);
  const r=await fresh.api.ideasSync();
  assert.equal(r.ok,true);assert.equal(r.restorable,1,'the deleted idea waits for the owner\'s answer');
  assert.equal(w.rows.size,1,'the deleted idea is not brought back by itself');
  assert.equal(w.rows.get(keep.id).note,'أحدث','the newer edit is not overwritten');
  assert.equal(fresh.api.ideasVisible(fresh.api.ideasCacheRead()).length,1,'it does not show in the list either');
  assert.equal(fresh.api.ideasRestoreDecide(false),0);
  await fresh.api.ideasSync();
  assert.equal(w.rows.size,1);assert.equal(fresh.api.ideasCacheRead().restore.length,0,'after a no it is gone');
});
test('A4: a backup brings ideas back when the server has none at all',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call);
  await a.api.ideaSave({name:'واحد'});await a.api.ideaSave({name:'اثنين'});
  const backup=a.api.collectIdeasBackup();
  w.rows.clear();
  const fresh=loadIdeas(w.call);
  fresh.api.mergeIdeasBackup(backup);
  const r=await fresh.api.ideasSync();
  assert.equal(r.restorable,2,'an empty server does not bring them back by itself');
  assert.equal(w.rows.size,0);
  assert.equal(fresh.api.ideasRestoreDecide(true),2,'the owner said yes');
  await fresh.api.ideasSync();
  assert.deepEqual([...w.rows.values()].map(i=>i.name).sort(),['اثنين','واحد']);
});
test('F04: deleting the last idea on purpose, then an old backup, brings nothing back without a yes',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call);
  const only=(await a.api.ideaSave({name:'الأخيرة'})).idea;
  const backup=a.api.collectIdeasBackup();
  await a.api.ideaRemove(only.id);
  assert.equal(w.rows.size,0,'the owner deleted the last idea');
  assert.equal(a.api.mergeIdeasBackup(backup),1);
  const r=await a.api.ideasSync();
  assert.equal(r.ok,true);assert.equal(r.restorable,1);
  assert.equal(w.rows.size,0,'not revived by the sync');
  assert.equal(a.api.ideasVisible(a.api.ideasCacheRead()).length,0);
  await a.api.ideasSync();
  assert.equal(w.rows.size,0,'still not revived on the next sync');
  assert.match(app,/function askIdeasRestore\(n\)\{\n  if\(!ideasAllowed\(\)\|\|!n\)return;\n  const yes=confirm\(/);
  assert.match(app,/if\(r\.ok&&r\.restorable\)\{askIdeasRestore\(r\.restorable\);return\}/);
});
test('A4: ideas never uploaded are restored as new ideas',async()=>{
  const w=fakeWorker();
  const fresh=loadIdeas(w.call);
  assert.equal(fresh.api.mergeIdeasBackup([{id:'loc123',name:'محلية'},{name:'بدون معرف'}]),2);
  await fresh.api.ideasSync();
  assert.equal(w.rows.size,2);
});
test('A2: a non-owner profile neither sees nor changes ideas',async()=>{
  const w=fakeWorker();
  const {api,ctx}=loadIdeas(w.call);
  const made=(await api.ideaSave({name:'سر'})).idea;
  ctx.curRole=()=>'staff';
  assert.equal((await api.ideasSync()).reason,'permission');
  assert.equal((await api.ideaSave({name:'جديدة'})).reason,'permission');
  assert.equal((await api.ideaRemove(made.id)).reason,'permission');
  assert.equal(api.mergeIdeasBackup([{name:'x'}]),0);
  assert.equal(w.rows.size,1);
  assert.match(app,/if\(!ideasAllowed\(\)\)\{box\.innerHTML='<section class="card"><p class="note">أفكار الطباعة للمالك بس\.<\/p><\/section>';return\}/);
  assert.match(app,/\$\("fromIdea"\)\.onclick=\(\)=>\{\n  if\(!ideasAllowed\(\)\)/);
});
test('F02: a form opened on an older version saves as a copy even after a sync refreshed the cache',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call),b=loadIdeas(w.call);
  const made=(await a.api.ideaSave({name:'كوب',note:'أصل'})).idea;
  await b.api.ideasSync();
  const opened={...b.api.ideasCacheRead().ideas[0]};          // the form opens on version 1
  assert.equal(opened.version,1);
  await a.api.ideaSave({...made,note:'تعديل أ'});            // another device makes version 2
  await b.api.ideasSync();                                     // b's cache now holds version 2
  assert.equal(b.api.ideasCacheRead().ideas[0].version,2);
  const r=await b.api.ideaSave({...opened,note:'تعديل ب من النموذج القديم'});
  assert.equal(r.ok,true);assert.equal(r.conflict,true,'refused as stale, not saved over version 2');
  assert.equal(w.rows.get(made.id).note,'تعديل أ','the newer edit stays');
  assert.ok([...w.rows.values()].some(i=>i.note==='تعديل ب من النموذج القديم'&&/نسخة من هالجهاز/.test(i.name)),'the old-form edit is kept as a copy');
});
test('F02: an offline save from an old form keeps the form\'s version, so the Worker refuses it later',async()=>{
  const w=fakeWorker();
  const a=loadIdeas(w.call),b=loadIdeas(w.call);
  const made=(await a.api.ideaSave({name:'صحن'})).idea;
  await b.api.ideasSync();
  const opened={...b.api.ideasCacheRead().ideas[0]};
  await a.api.ideaSave({...made,note:'أحدث'});
  await b.api.ideasSync();
  b.ctx.proDeviceCall=async()=>({status:0,ok:false,data:{}});
  const off=await b.api.ideaSave({...opened,note:'بدون نت'});
  assert.equal(off.synced,false);
  assert.equal(b.api.ideasCacheRead().ideas.find(i=>i.id===made.id).version,1,'queued with the version the form opened on');
  b.ctx.proDeviceCall=w.call;
  const r=await b.api.ideasSync();
  assert.equal(r.conflicts,1);assert.equal(w.rows.get(made.id).note,'أحدث');
});
test('F03: a non-owner backup carries no ideas',async()=>{
  const w=fakeWorker();
  const {api,ctx}=loadIdeas(w.call);
  await api.ideaSave({name:'تكلفة سرية',lastCalc:{cost:5,price:9,at:'2026-12-26'}});
  assert.equal(api.collectIdeasBackup().length,1,'the owner backup has it');
  ctx.curRole=()=>'production';
  assert.equal(api.collectIdeasBackup(),undefined,'production backup has no ideas section');
  ctx.curRole=()=>'staff';
  assert.equal(api.collectIdeasBackup(),undefined,'staff backup has no ideas section');
});
test('F01: ideas calls go through the real proDeviceCall with this device\'s key',async()=>{
  const devices=app.slice(app.indexOf('/* BEGIN PRO DEVICES */'),app.indexOf('/* END PRO DEVICES */'));
  const TOKEN='pd1.'+'Q'.repeat(16)+'.'+'w'.repeat(43);
  const store=new Map();
  const seen=[],rows=[];
  const ctx={
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
    WEB_SYNC_API_DEFAULT:'https://incira-orders-api.example',
    AbortController,setTimeout,clearTimeout,Date,Math,JSON,Set,Map,Array,Object,String,Number,Promise,RegExp,
  };
  vm.createContext(ctx);
  vm.runInContext(devices+'\n'+core+'\n'+sync+'\nthis.api={ideasSync,ideaSave,ideaRemove,PRO_DEVICE_KEY};',ctx);
  store.set(ctx.api.PRO_DEVICE_KEY,TOKEN);
  const fetchImpl=async(url,opts)=>{
    seen.push({url,auth:opts.headers.Authorization,method:opts.method});
    if(opts.headers.Authorization!=='Bearer '+TOKEN)return {status:401,ok:false,json:async()=>({error:'device'})};
    if(url.endsWith('/pro/ideas')&&opts.method==='POST'){rows.push({...JSON.parse(opts.body).idea,id:'srv0000000000009',version:1});return {status:200,ok:true,json:async()=>({ok:true,idea:rows[0]})}}
    if(url.endsWith('/pro/ideas/delete')){rows.length=0;return {status:200,ok:true,json:async()=>({ok:true})}}
    return {status:200,ok:true,json:async()=>({ok:true,ideas:rows.slice()})};
  };
  const saved=await ctx.api.ideaSave({name:'بمفتاح الجهاز'},fetchImpl);
  assert.equal(saved.ok,true);assert.equal(saved.synced,true,'a real device saves straight to the server');
  const s=await ctx.api.ideasSync(fetchImpl);
  assert.equal(s.ok,true,'sync is not refused');
  const del=await ctx.api.ideaRemove(saved.idea.id,fetchImpl);
  assert.equal(del.synced,true);
  assert.deepEqual(seen.map(c=>c.method+' '+c.url.replace('https://incira-orders-api.example','')),['POST /pro/ideas','GET /pro/ideas','POST /pro/ideas/delete']);
  for(const c of seen)assert.equal(c.auth,'Bearer '+TOKEN,'every ideas call carries the device key: '+c.method+' '+c.url);
});
test('F05: a delete pressed in an old window names the version it shows, so a newer idea is not deleted',async()=>{
  const w=fakeWorker();
  // Two windows of the same app share one cache (same localStorage).
  const shared=loadIdeas(w.call);
  const made=(await shared.api.ideaSave({name:'نافذتين',note:'أول'})).idea;
  const shownInA={...shared.api.ideasCacheRead().ideas[0]};    // window A renders version 1
  assert.equal(shownInA.version,1);
  await shared.api.ideaSave({...shownInA,note:'من النافذة ب'});  // window B saves version 2 into the shared cache
  assert.equal(shared.api.ideasCacheRead().ideas[0].version,2);
  const r=await shared.api.ideaRemove(shownInA.id,undefined,shownInA.version); // A's delete button
  assert.equal(r.ok,false);assert.equal(r.reason,'conflict');
  assert.equal(w.rows.has(made.id),true,'the newer idea is still on the server');
  assert.equal(w.rows.get(made.id).note,'من النافذة ب');
  // Offline, the queued delete keeps the shown version and is refused on sync.
  const off=loadIdeas(async()=>({status:0,ok:false,data:{}}));
  off.api.ideasCacheWrite({ideas:[w.rows.get(made.id)],dirty:[],deleted:[],restore:[]});
  const d=await off.api.ideaRemove(made.id,undefined,1);
  assert.equal(d.synced,false);
  assert.equal(off.api.ideasCacheRead().deleted[0].version,1,'the tombstone keeps the version that was on screen');
  off.ctx.proDeviceCall=w.call;
  const s=await off.api.ideasSync();
  assert.equal(s.conflicts,1);assert.equal(w.rows.has(made.id),true);
  assert.match(app,/const r=await ideaRemove\(i\.id,undefined,i\.version\);/,'the delete button passes the shown version');
});
test('cap: the 501st idea is refused and nothing is queued',async()=>{
  const full=async(p,o)=>p==='/pro/ideas'&&o&&o.method==='POST'?{status:409,ok:false,data:{error:'too many ideas',max:500}}:{status:200,ok:true,data:{ok:true,ideas:[]}};
  const {api}=loadIdeas(full);
  const r=await api.ideaSave({name:'زيادة'});
  assert.equal(r.ok,false);assert.equal(r.reason,'full');
  assert.equal(api.ideasCacheRead().ideas.length,0);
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

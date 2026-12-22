// Manual file import × tombstone dedupe (follow-up to F1/F2, 2026-12-21).
// The automatic sync consults BOTH the live drafts' webIds and the
// persistent tombstone refs (p3dcalc_websync_v1) before importing. The
// manual file import must consult the exact same two layers: an order
// that was imported before and then deleted locally must never come back
// through a file import, whichever channel brought it in first.
// Harness mirrors tests/v86-web-order-sync.test.cjs (same slice, same
// local mock contract). Synthetic data and synthetic keys only.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');

const plain=x=>JSON.parse(JSON.stringify(x));
const RO=['READ','ONLY','TEST','KEY','9f27'].join('-');
const row=(id,over={})=>({id,name:'عميلة تجريبية '+id,phone:'0500000000',service:'دعوة رقمية',occasion:'مولود',delivery:'2027-01-15',emirate:'العين',quantity:'10',details:'تفاصيل تجريبية',status:'new',...over});

function setup({store=new Map()}={}){
  const start=source.indexOf('function parseWebRequests'),endMark='/* END WEB ORDER SYNC */',end=source.indexOf(endMark,start);
  assert.ok(start>=0&&end>start,'sync slice markers present');
  const localStorage={
    getItem:k=>store.has(k)?store.get(k):null,
    setItem:(k,v)=>{store.set(k,String(v))},
    removeItem:k=>store.delete(k),
  };
  const toasts=[];
  let n=0;
  const c=vm.createContext({
    pro:{cur:'u1',serviceDrafts:[],acc:[{id:'a1',qty:5}],users:[{id:'u1',role:'owner'}]},
    storageBlocked:false,roleBlocksView:()=>false,curRole:()=>'owner',AbortController,setTimeout,clearTimeout,
    clone:x=>JSON.parse(JSON.stringify(x)),uid:()=>'draft'+(++n),
    savePro(){},
    sheet(){},closeSheet(){},toast(...a){toasts.push(a.map(String).join(' '))},refreshAll(){},esc:String,
    console:{log(){},error(){},warn(){}},
    num:(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def},
    localStorage,
  });
  vm.runInContext(source.slice(start,end+endMark.length),c);
  return {c,store,toasts};
}
// Drive the real manual-import sheet flow with a synthetic export file.
async function importFile(c,rows){
  const fileBtn={disabled:false,onclick:null},syncBtn={onclick:null};
  const fileInput={files:[{size:1000,text:async()=>JSON.stringify({schema:'incira.web.requests.v1',requests:rows})}]};
  const body={querySelector(sel){return sel==='[data-web-file]'?fileInput:sel==='[data-web-import]'?fileBtn:sel==='[data-web-sync-open]'?syncBtn:null},contains:()=>true};
  c.sheet=(title,html,mount)=>mount(body);
  c.openWebRequestImport();
  assert.equal(typeof fileBtn.onclick,'function','the import sheet wires its button');
  await fileBtn.onclick();
}
function contractFetch(rows){
  return async(url,opts={})=>{
    const auth=(opts.headers||{}).Authorization||'';
    if(auth!=='Bearer '+RO||opts.headers?.['X-INCIRA-SYNC']!=='1')return {ok:false,status:401,json:async()=>({ok:false,error:'unauthorized'})};
    return {ok:true,status:200,json:async()=>({ok:true,scope:'inbox:read',requests:rows,nextCursor:null})};
  };
}
const webIds=c=>plain(c.pro.serviceDrafts.map(x=>x.webId).sort());

test('item2: import -> delete locally -> re-import the same file does not resurrect or duplicate',async()=>{
  const {c,toasts}=setup();
  await importFile(c,[row('x1'),row('x2')]);
  assert.deepEqual(webIds(c),['x1','x2'],'both rows import as drafts');
  assert.deepEqual(plain([...c.webSyncConfig().refs].sort()),['x1','x2'],'manual import persists tombstones');
  // The owner deletes x1 locally; the draft is gone but the tombstone stays.
  c.pro.serviceDrafts=c.pro.serviceDrafts.filter(x=>x.webId!=='x1');
  assert.deepEqual(webIds(c),['x2']);
  await importFile(c,[row('x1'),row('x2')]);
  assert.deepEqual(webIds(c),['x2'],'the deleted order must not be resurrected by a manual re-import');
  assert.equal(c.pro.serviceDrafts.length,1,'no duplicate draft is created');
  assert.ok(toasts.some(t=>t.includes('لا توجد طلبات جديدة')),'the re-import reports no new orders');
});

test('item3a: synced -> deleted locally -> manual file import does not resurrect it',async()=>{
  const {c}=setup();
  c.setWebSyncToken(RO);
  const res=await c.syncWebOrders(contractFetch([row('s1')]));
  assert.equal(res.added,1);
  assert.deepEqual(webIds(c),['s1']);
  c.pro.serviceDrafts=[];
  await importFile(c,[row('s1'),row('s2')]);
  assert.deepEqual(webIds(c),['s2'],'only the genuinely new file row imports; the synced-then-deleted one stays deleted');
});

test('item3b: manual import first, then sync of the same order converges to exactly one draft',async()=>{
  const {c}=setup();
  await importFile(c,[row('b1')]);
  assert.deepEqual(webIds(c),['b1']);
  c.setWebSyncToken(RO);
  const res=await c.syncWebOrders(contractFetch([row('b1')]));
  assert.equal(res.added,0,'sync adds nothing for an order already imported manually');
  assert.deepEqual(webIds(c),['b1'],'exactly one draft exists');
});

test('item3c: sync first, then manual import of the same order converges to exactly one draft',async()=>{
  const {c}=setup();
  c.setWebSyncToken(RO);
  const res=await c.syncWebOrders(contractFetch([row('b2')]));
  assert.equal(res.added,1);
  await importFile(c,[row('b2')]);
  assert.deepEqual(webIds(c),['b2'],'exactly one draft exists');
  assert.equal(c.pro.serviceDrafts.length,1);
});

test('item3d: an order deleted after manual import is not resurrected by sync, and vice versa in one flow',async()=>{
  const {c}=setup();
  await importFile(c,[row('m9')]);
  c.pro.serviceDrafts=[];
  c.setWebSyncToken(RO);
  const res=await c.syncWebOrders(contractFetch([row('m9'),row('n9')]));
  assert.equal(res.added,1,'only the new order syncs in');
  assert.deepEqual(webIds(c),['n9']);
  c.pro.serviceDrafts=[];
  await importFile(c,[row('m9'),row('n9')]);
  assert.deepEqual(webIds(c),[],'neither deleted order returns through the manual channel');
});

test('fresh orders still import normally through the manual channel',async()=>{
  const {c,toasts}=setup();
  await importFile(c,[row('f1'),row('f2'),row('f1')]);
  assert.deepEqual(webIds(c),['f1','f2'],'in-file duplicates collapse and fresh rows import');
  assert.ok(toasts.some(t=>t.includes('تم استيراد 2 طلب')),'the import reports the added count');
});

// V8.6.1 F2 — web-sync tombstones must survive a backup/restore cycle.
// A synced order whose draft was deleted locally is kept deleted ONLY by
// its tombstone ref. Before this fix the refs lived solely in a
// localStorage key that no backup carried, so restoring a backup on a
// fresh device resurrected every locally-deleted synced order on the next
// sync. This harness loads BOTH the sync slice and the backup slice of
// app.js into one VM per simulated device, exports a backup from device A
// exactly the way the export button does (same sections, plus the optional
// webSync section), restores it on a fresh device B through the real
// applyImportedBackup, and proves the deleted order stays deleted.
// Synthetic data and a synthetic key only.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');

const RO=['READ','ONLY','TEST','KEY','9f27'].join('-');
const row=(id,over={})=>({id,name:'عميلة تجريبية '+id,phone:'0500000000',service:'دعوة رقمية',occasion:'مولود',delivery:'2027-01-15',emirate:'العين',quantity:'10',details:'تفاصيل تجريبية',status:'new',...over});
const plain=x=>JSON.parse(JSON.stringify(x));

function contractFetch(rows){
  return async(url,opts={})=>{
    const auth=(opts.headers||{}).Authorization||'';
    if(!url.endsWith('/admin/inbox')||auth!=='Bearer '+RO||opts.headers?.['X-INCIRA-SYNC']!=='1')return {ok:false,status:401,json:async()=>({ok:false,error:'unauthorized'})};
    return {ok:true,status:200,json:async()=>({ok:true,scope:'inbox:read',requests:rows,nextCursor:null})};
  };
}

function setup(){
  const syncStart=source.indexOf('function parseWebRequests'),syncEndMark='/* END WEB ORDER SYNC */',syncEnd=source.indexOf(syncEndMark,syncStart);
  const bakStart=source.indexOf('/* BEGIN BACKUP SAFETY HELPERS */'),bakEnd=source.indexOf('\n$("reset").onclick=');
  assert.ok(syncStart>=0&&syncEnd>syncStart&&bakStart>=0&&bakEnd>bakStart,'sync and backup slice markers present');
  const store=new Map();
  const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
  const keys=['set','mats','prn','spl','logo','draft','jobs','log','shop','prod','exp','inv','pro','audit'];
  const state={S:{emptyG:250,cur:'AED'},mats:[{n:'PLA',d:1.24,p:100}],printers:[{id:'p',name:'Test'}],spools:[{id:'s1',mat:'PLA',left:100}],logo:'',draft:{printer:'p',parts:[]},jobs:[],log:[],shop:[],prods:[],exps:[],invs:[],pro:{cur:'u1',users:[{id:'u1',name:'Owner',role:'owner'}],serviceDrafts:[],acc:[{id:'a1',name:'Accessory',qty:5}],tasks:[],cust:{},svc:[]},audit:[]};
  let n=0;
  const elements={};
  const sandbox={
    PRO:require('../pro.js'),storageBlocked:false,blockStorage(){sandbox.storageBlocked=true},
    ...JSON.parse(JSON.stringify(state)),SET_DEF:{emptyG:250,cur:'AED'},
    K:Object.fromEntries(keys.map(k=>[k,k])),localStorage,
    clone:x=>JSON.parse(JSON.stringify(x)),
    num:(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def},
    today:()=>'2026-12-21',EXP_CATS:[],migrateJob:()=>{},
    esc:x=>String(x).replace(/</g,'&lt;'),
    isRecord:v=>v!==null&&typeof v==='object'&&!Array.isArray(v),
    fillSettings(){},fillTop(){},renderParts(){},recalc(){},refreshAll(){},
    toast(){},closeSheet(){},sheet(){},
    roleBlocksView:()=>false,curRole:()=>'owner',AbortController,setTimeout,clearTimeout,
    uid:()=>'draft'+(++n),
    savePro(){store.set('pro',JSON.stringify(sandbox.pro))},
    $:id=>elements[id]??(elements[id]={addEventListener(){},click(){}}),
  };
  vm.createContext(sandbox);
  vm.runInContext(source.slice(syncStart,syncEnd+syncEndMark.length),sandbox);
  vm.runInContext(source.slice(bakStart,bakEnd),sandbox);
  return {c:sandbox,store};
}

// Device A: sync two orders, delete one's draft locally, export a backup
// the same way the export button builds it (the 14 classic sections plus
// the optional webSync section when the collector exists).
async function deviceAWithDeletedOrder(){
  const A=setup();
  A.c.saveWebSyncConfig({api:'',refs:[],lastSyncAt:0,lastOkAt:0});
  A.c.setWebSyncToken(RO);
  assert.equal((await A.c.syncWebOrders(contractFetch([row('w1'),row('w2')]))).added,2);
  A.c.pro.serviceDrafts=A.c.pro.serviceDrafts.filter(x=>x.webId!=='w1');
  A.c.savePro();
  const backup=plain({app:'print3d-calc',v:7,...A.c.captureBackupState(),webSync:typeof A.c.collectWebSyncBackup==='function'?A.c.collectWebSyncBackup():undefined});
  return {A,backup};
}

test('F2 scenario: export → fresh device → restore → sync does NOT resurrect the locally deleted order',async()=>{
  const {backup}=await deviceAWithDeletedOrder();
  assert.ok(backup.webSync,'the export must carry the webSync tombstone section');
  assert.deepEqual(plain(backup.webSync.users.u1.refs).sort(),['w1','w2']);
  const B=setup(); // fresh device: empty storage, empty drafts
  assert.doesNotThrow(()=>B.c.inspectBackup(backup));
  B.c.applyImportedBackup(backup);
  assert.deepEqual(plain(B.c.pro.serviceDrafts.map(x=>x.webId)),['w2'],'the restore brings the surviving draft only');
  const merged=JSON.parse(B.store.get('p3dcalc_websync_v1:u1'));
  assert.deepEqual(plain(merged.refs).sort(),['w1','w2'],'the restore merges the tombstones into the fresh device storage');
  B.c.setWebSyncToken(RO);
  const res=await B.c.syncWebOrders(contractFetch([row('w1'),row('w2')]));
  assert.equal(res.added,0,'the deleted order must not resurrect after a fresh-device restore');
  assert.deepEqual(plain(B.c.pro.serviceDrafts.map(x=>x.webId)),['w2']);
});

test('F2 backward compatibility: an old-format backup (no webSync section) restores cleanly, exactly as before',async()=>{
  const {backup}=await deviceAWithDeletedOrder();
  delete backup.webSync;
  const C=setup();
  assert.doesNotThrow(()=>C.c.inspectBackup(backup));
  assert.doesNotThrow(()=>C.c.applyImportedBackup(backup));
  assert.deepEqual(plain(C.c.pro.serviceDrafts.map(x=>x.webId)),['w2'],'the surviving draft still restores');
  assert.equal(C.store.has('p3dcalc_websync_v1:u1'),false,'no sync state is invented for an old backup');
  // Documented legacy behaviour, unchanged by the fix: with no tombstones
  // in the backup, the next sync re-imports the locally deleted order.
  C.c.setWebSyncToken(RO);
  const res=await C.c.syncWebOrders(contractFetch([row('w1'),row('w2')]));
  assert.equal(res.added,1);
});

test('F2: a malformed webSync section is rejected by inspection before any change',async()=>{
  const {backup}=await deviceAWithDeletedOrder();
  const bad=plain(backup);bad.webSync={users:{u1:{refs:'not-an-array'}}};
  const D=setup();
  assert.throws(()=>D.c.inspectBackup(bad),/مزامنة طلبات الموقع/);
  assert.equal(D.c.pro.serviceDrafts.length,0);
});

// V8.7.6 (Talal, 24 Dec 2026: «التعديل»): the owner can remove test orders.
// No invoice or receipt → delete for good (website reference kept so the
// sync skips it). Any financial document → cancel with a reason only, and
// a cancelled order is not counted in sales reports.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const PRO=require('../pro.js');
const fn=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);return app.slice(i,app.indexOf('\nfunction ',i+1))};

test('only the owner role may delete or cancel',()=>{
  for(const r of Object.keys(PRO.ROLES))assert.equal(PRO.canDo(r,'delete.order'),r==='owner',r);
  assert.match(fn('svcRemoveActions'),/PRO\.canDo\(curRole\(\),"delete\.order"\)/);
  assert.match(fn('openServiceDelete'),/allowed\("delete\.order"/);
  assert.match(fn('openServiceCancel'),/allowed\("delete\.order"/);
});
test('delete only without any financial document; otherwise cancel only',()=>{
  const r=fn('svcRemovable');
  assert.match(r,/if\(svcDocs\(x\)\.length\|\|num\(x\.paid\)>0\.005\)return [^;]*"cancel"/);
  assert.match(r,/return "delete";/);
  const del=fn('openServiceDelete');
  assert.match(del,/svcRemovable\(record\)!=="delete"/);
  assert.match(del,/svcRemovable\(pro\.serviceDrafts\[i\]\)!=="delete"/); // re-checked at the press
  assert.match(del,/نهائي وما ينرد/);
});
test('a deleted website order is tombstoned so the sync skips it',()=>{
  assert.match(fn('openServiceDelete'),/if\(gone\.webId\)addWebSyncRefs\(\[gone\.webId\]\)/);
});
test('cancel needs a reason and uses the existing cancelled stage',()=>{
  assert.match(fn('openServiceCancel'),/PRO\.serviceTransition\(current,"cancelled",\{reason:why\}\)/);
  assert.throws(()=>PRO.serviceTransition({workflowStage:'confirmed',status:'confirmed'},'cancelled',{reason:''}),/سبب الإلغاء مطلوب/);
  assert.equal(PRO.serviceTransition({workflowStage:'confirmed',status:'confirmed'},'cancelled',{reason:'طلب تجربة'}).workflowStage,'cancelled');
});
test('cancelled orders are not counted in sales reports',()=>{
  assert.match(app,/filter\(r=>r\.status==="confirmed"&&r\.workflowStage!=="cancelled"\)/);
});

test('an order with money recorded but no receipt is cancel-only, never delete',()=>{
  // Evaluate svcRemovable with stubbed helpers.
  const vm=require('node:vm');
  const run=(rec,docs=[])=>{const c=vm.createContext({PRO,pro:{cur:'u1'},svcDocs:()=>docs,num:v=>Number(v)||0});vm.runInContext(fn('svcRemovable'),c);return c.svcRemovable(rec)};
  assert.equal(run({user:'u1',status:'quoted',paid:0}),'delete');
  assert.equal(run({user:'u1',status:'web-pending'}),'delete');
  assert.equal(run({user:'u1',status:'confirmed',workflowStage:'deposit',paid:175}),'cancel');
  assert.equal(run({user:'u1',status:'confirmed',workflowStage:'confirmed',paid:0},[{kind:'inv',void:true}]),'cancel');
  assert.equal(run({user:'u1',status:'confirmed',workflowStage:'complete',paid:550}),null);
  assert.equal(run({user:'u2',status:'quoted',paid:0}),null);
});

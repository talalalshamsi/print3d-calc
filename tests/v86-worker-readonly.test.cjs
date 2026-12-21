const test=require('node:test'),assert=require('node:assert/strict');
const auth=import('../worker-contract/read-only-auth.mjs');
const read=['SYNTHETIC','READ','ONLY','KEY','1234567890'].join('-');
const admin=['SYNTHETIC','LEGACY','ADMIN','KEY','0987654321'].join('-');
const env={SYNC_READ_TOKEN:read,ADMIN_TOKEN:admin};
function req(path,method,key,marker){const headers={};if(key!==undefined)headers.Authorization='Bearer '+key;if(marker!==undefined)headers['X-INCIRA-SYNC']=marker;return new Request('https://test.invalid'+path,{method,headers});}
async function check(path,method,key,marker,config=env){return (await auth).evaluateInboxCredential(req(path,method,key,marker),config,path);}
test('dedicated key is valid only for GET inbox and returns exact scope',async()=>{assert.deepEqual(await check('/admin/inbox','GET',read,'1'),{mode:'read-only',scope:'inbox:read'});});
test('dedicated key cannot access any mutation or other admin route even without marker',async()=>{for(const [path,method] of [['/request','POST'],['/admin/status','POST'],['/admin/serials','POST'],['/admin/push-test','POST'],['/admin/push-subscribe','POST'],['/admin/push-key','GET'],['/admin/inbox','POST'],['/health','GET']])assert.deepEqual(await check(path,method,read,undefined),{mode:'reject',status:403,error:'forbidden'});});
test('marked sync cannot use administrator, wrong or missing credential',async()=>{for(const key of [admin,'bad',undefined])assert.deepEqual(await check('/admin/inbox','GET',key,'1'),{mode:'reject',status:401,error:'unauthorized'});});
test('legacy admin and anonymous public routes retain existing authorization',async()=>{assert.deepEqual(await check('/admin/status','POST',admin,undefined),{mode:'legacy'});assert.deepEqual(await check('/request','POST',undefined,undefined),{mode:'legacy'});});
test('misconfigured, absent, short or identical key fails closed for sync, not legacy',async()=>{for(const SYNC_READ_TOKEN of [undefined,'short',admin]){const config={ADMIN_TOKEN:admin,SYNC_READ_TOKEN};assert.equal((await check('/admin/inbox','GET',SYNC_READ_TOKEN,'1',config)).mode,'reject');assert.equal((await check('/admin/inbox','GET',admin,undefined,config)).mode,'legacy');}});
test('expired or malformed expiry is rejected; valid future one works',async()=>{for(const expiration of ['2000-01-01T00:00:00Z','not-a-date'])assert.deepEqual(await check('/admin/inbox','GET',read,'1',{...env,SYNC_READ_TOKEN_EXPIRES_AT:expiration}),{mode:'reject',status:401,error:'expired'});assert.equal((await check('/admin/inbox','GET',read,'1',{...env,SYNC_READ_TOKEN_EXPIRES_AT:'2999-01-01T00:00:00Z'})).mode,'read-only');});
test('malformed marker and oversized authorization fail closed',async()=>{assert.equal((await check('/admin/inbox','GET',read,'anything')).status,403);assert.equal((await check('/admin/inbox','GET','x'.repeat(1100),'1')).status,401);});
test('source preparation rejects any Worker baseline drift',async()=>{const {prepareWorker}=await import('../worker-contract/prepare-worker.mjs');assert.throws(()=>prepareWorker('not current worker',''),/baseline changed/);});
test('read-only inbox filters to still-new requests in both page forms (F1)',async()=>{
  const {readSyncInbox}=await auth;
  const statements=[];
  const DB={prepare(sql){const entry={sql,args:[]};statements.push(entry);const stmt={bind(...args){entry.args=args;return stmt},all:async()=>({results:[]})};return stmt}};
  const first=await readSyncInbox(req('/admin/inbox','GET',read,'1'),{DB},'inbox:read');
  assert.equal(first.status,200);
  assert.match(statements[0].sql,/WHERE status='new'/,'page one must carry the status filter');
  const cursor=Buffer.from(JSON.stringify(['2026-12-20 10:00:00','42'])).toString('base64url');
  const second=await readSyncInbox(req('/admin/inbox?cursor='+cursor,'GET',read,'1'),{DB},'inbox:read');
  assert.equal(second.status,200);
  assert.match(statements[1].sql,/WHERE status='new' AND \(created_at < \? OR \(created_at = \? AND id < \?\)\)/,'the cursor page must keep the filter ahead of the keyset condition');
  assert.deepEqual(statements[1].args,['2026-12-20 10:00:00','2026-12-20 10:00:00','42']);
});
test('read-only inbox pages older orders with a stable bound keyset cursor',async()=>{
  const {readSyncInbox}=await auth;
  const rows=Array.from({length:201},(_,i)=>({id:String(1000-i),created_at:'2026-12-20 10:00:00'}));
  let statements=[];
  const DB={prepare(sql){const entry={sql,args:[]};statements.push(entry);return {all:async()=>({results:rows}),bind(...args){entry.args=args;return {all:async()=>({results:[rows[200]]})}}};}};
  const first=await readSyncInbox(req('/admin/inbox','GET',read,'1'),{DB},'inbox:read');assert.equal(first.body.requests.length,200);assert.ok(first.body.nextCursor);assert.match(statements[0].sql,/ORDER BY created_at DESC,id DESC LIMIT 201/);
  assert.match(statements[0].sql,/WHERE status='new'/,'the first page must filter to still-new requests (F1)');
  const next=await readSyncInbox(req('/admin/inbox?cursor='+first.body.nextCursor,'GET',read,'1'),{DB},'inbox:read');assert.equal(next.body.nextCursor,null);assert.equal(next.body.requests[0].id,rows[200].id);assert.deepEqual(statements[1].args,[rows[199].created_at,rows[199].created_at,rows[199].id]);assert.match(statements[1].sql,/created_at < \?/);
  assert.match(statements[1].sql,/WHERE status='new' AND \(created_at < \?/,'the cursor page must keep the status filter (F1)');
  const len=statements.length;assert.equal((await readSyncInbox(req('/admin/inbox?cursor=invalid!', 'GET',read,'1'),{DB},'inbox:read')).status,400);assert.equal(statements.length,len);
});
test('unmarked expired read credential keeps the legacy route behaviour',async()=>{assert.deepEqual(await check('/admin/inbox','GET',read,undefined,{...env,SYNC_READ_TOKEN_EXPIRES_AT:'2000-01-01T00:00:00Z'}),{mode:'legacy'});});
test('Bearer scheme is case-insensitive and accepts valid HTTP whitespace',async()=>{const {evaluateInboxCredential}=await auth;for(const value of ['bearer '+read,'BEARER  '+read,'Bearer\t'+read]){const request=new Request('https://test.invalid/admin/inbox',{headers:{Authorization:value,'X-INCIRA-SYNC':'1'}});assert.equal((await evaluateInboxCredential(request,env,'/admin/inbox')).mode,'read-only');}});
test('cursor round-trips Unicode ids without dropping the next page',async()=>{const {readSyncInbox}=await auth;const rows=Array.from({length:201},(_,i)=>({id:i===199?'طلب-😀':'id-'+String(1000-i),created_at:'2026-12-20 10:00:00'}));const DB={prepare(){return{all:async()=>({results:rows}),bind(...args){assert.equal(args[2],'طلب-😀');return{all:async()=>({results:[rows[200]]})}}}}};const first=await readSyncInbox(req('/admin/inbox','GET',read,'1'),{DB},'inbox:read');assert.ok(first.body.nextCursor);const next=await readSyncInbox(req('/admin/inbox?cursor='+first.body.nextCursor,'GET',read,'1'),{DB},'inbox:read');assert.equal(next.status,200);});

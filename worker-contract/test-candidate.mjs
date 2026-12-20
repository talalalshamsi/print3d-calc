// Run against a locally generated complete Worker candidate, never a live Worker.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
if(process.argv.length!==3)throw new Error('Usage: node worker-contract/test-candidate.mjs candidate-worker.mjs');
const worker=(await import(pathToFileURL(resolve(process.argv[2])).href)).default;
const read=['SYNTHETIC','READ','ONLY','KEY','1234567890'].join('-');
const admin=['SYNTHETIC','ADMIN','OPERATIONS','KEY','0987654321'].join('-');
const row={id:'synthetic-1',name:'عميلة تجريبية',phone:'0500000000',service:'دعوة رقمية',occasion:'مولود',status:'new'};
const calls=[];
const DB={prepare(sql){calls.push(sql);return {all:async()=>({results:[row]}),bind(){return {run:async()=>({meta:{changes:1}})}}};}};
const env={DB,ADMIN_TOKEN:admin,SYNC_READ_TOKEN:read};
const site='https://talalalshamsi.github.io';
async function invoke(path,method='GET',{key,marker,origin=site,body,config=env}={}){
  const headers={};if(origin!==null)headers.Origin=origin;if(key!==undefined)headers.Authorization='Bearer '+key;if(marker!==undefined)headers['X-INCIRA-SYNC']=marker;
  if(body!==undefined)headers['Content-Type']='application/json';
  const r=await worker.fetch(new Request('https://local.invalid'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),config,{waitUntil(){}});
  return {status:r.status,headers:r.headers,data:r.status===204?null:await r.json()};
}
let n=0;function pass(name){console.log('PASS',name);n++;}
let r=await invoke('/admin/inbox','GET',{key:read,marker:'1'});assert.equal(r.status,200);assert.equal(r.data.scope,'inbox:read');assert.deepEqual(r.data.requests,[row]);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(r.headers.get('Access-Control-Allow-Origin'),site);assert.equal(calls.length,1);assert.match(calls[0],/SELECT/);pass('dedicated inbox reads synthetic data with scope and no cache');
const before=calls.length;
for(const [path,method] of [['/admin/status','POST'],['/admin/push-key','GET'],['/admin/serials','POST'],['/admin/push-test','POST'],['/admin/push-subscribe','POST'],['/request','POST'],['/admin/inbox','POST']]){
  r=await invoke(path,method,{key:read,body:method==='POST'?{}:undefined});assert.equal(r.status,403,path);
}
assert.equal(calls.length,before);pass('read-only credential blocked before every write or other privileged route');
r=await invoke('/admin/inbox','GET',{key:admin,marker:'1'});assert.equal(r.status,401);assert.equal(calls.length,before);pass('admin credential refused for marked sync');
r=await invoke('/admin/inbox','GET',{key:'wrong',marker:'1'});assert.equal(r.status,401);assert.equal(calls.length,before);pass('wrong key denied, no database access');
r=await invoke('/admin/inbox','GET',{key:read,marker:'1',config:{...env,SYNC_READ_TOKEN_EXPIRES_AT:'2000-01-01T00:00:00Z'}});assert.equal(r.status,401);assert.equal(r.data.error,'expired');assert.equal(calls.length,before);pass('expired key rejected');
r=await invoke('/admin/inbox','GET',{key:admin});assert.equal(r.status,200);assert.equal(r.data.scope,undefined);assert.deepEqual(r.data.requests,[row]);pass('existing administrator inbox remains compatible');
r=await invoke('/admin/status','POST',{key:admin,body:{id:row.id,status:'seen'}});assert.equal(r.status,200);assert.match(calls.at(-1),/UPDATE requests/);pass('existing authorized admin status route remains compatible (synthetic DB)');
const blockedBefore=calls.length;
r=await invoke('/admin/inbox','GET',{key:read,marker:'1',origin:'https://untrusted.invalid'});assert.equal(r.status,403);assert.equal(r.headers.has('Access-Control-Allow-Origin'),false);assert.equal(calls.length,blockedBefore);pass('untrusted origin blocked');
r=await invoke('/admin/inbox','OPTIONS');assert.equal(r.status,204);assert.match(r.headers.get('Access-Control-Allow-Headers'),/X-INCIRA-SYNC/i);assert.equal(calls.length,blockedBefore);pass('CORS preflight permits sync marker without DB access');
r=await invoke('/admin/inbox','GET',{key:admin,marker:'1',config:{...env,SYNC_READ_TOKEN:admin}});assert.equal(r.status,401);assert.equal(calls.length,blockedBefore);pass('shared credential fails closed');
const rows=Array.from({length:201},(_,i)=>({...row,id:'synthetic-'+String(1000-i),created_at:'2026-12-20 10:00:00'}));let bindings=[];
const pagedEnv={...env,DB:{prepare(sql){return {all:async()=>({results:rows}),bind(...args){bindings=args;return {all:async()=>({results:[rows[200]]})}}};}}};
r=await invoke('/admin/inbox','GET',{key:read,marker:'1',config:pagedEnv});assert.equal(r.data.requests.length,200);assert.ok(r.data.nextCursor);
r=await invoke('/admin/inbox?cursor='+r.data.nextCursor,'GET',{key:read,marker:'1',config:pagedEnv});assert.equal(r.data.requests.length,1);assert.equal(r.data.nextCursor,null);assert.deepEqual(bindings,[rows[199].created_at,rows[199].created_at,rows[199].id]);pass('complete 201-row synthetic inbox across cursor pages');
console.log('Integrated Worker checks: '+n+'/'+n);

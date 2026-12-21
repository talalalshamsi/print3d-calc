// End-to-end rehearsal: the exact patched Worker and PRO sync implementation,
// backed by a real in-memory SQLite database via a minimal D1 adapter.
// No networking, production credentials, or customer data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import vm from 'node:vm';
if(process.argv.length!==3)throw Error('Usage: node worker-contract/test-end-to-end.mjs candidate-worker.mjs');
const worker=(await import(pathToFileURL(resolve(process.argv[2])).href)).default;
const sql=new DatabaseSync(':memory:');
sql.exec('CREATE TABLE requests(id TEXT PRIMARY KEY,created_at TEXT NOT NULL,name TEXT,phone TEXT,service TEXT,occasion TEXT,delivery TEXT,emirate TEXT,quantity TEXT,details TEXT,status TEXT)');
const insert=sql.prepare('INSERT INTO requests VALUES(?,?,?,?,?,?,?,?,?,?,?)');
const count=405;
for(let i=0;i<count;i++)insert.run('synthetic-'+String(i).padStart(4,'0'),'2026-12-20 10:'+String(Math.floor(i/100)).padStart(2,'0')+':00','عميلة تجريبية','0500000000','دعوة رقمية','مولود','2027-01-15','العين','10','Synthetic data','new');
const reads=[],writes=[];
function wrap(stmt,args=[]){return {bind:(...next)=>wrap(stmt,next),all:async()=>{reads.push(stmt.sourceSQL);return {results:stmt.all(...args)}},run:async()=>{writes.push(stmt.sourceSQL);const r=stmt.run(...args);return {meta:{changes:Number(r.changes)}}}};}
const admin=['SYNTHETIC','ADMIN','TEST','ONLY','0123456789'].join('-');
const read=['SYNTHETIC','INBOX','READ','ONLY','9876543210'].join('-');
const env={ADMIN_TOKEN:admin,SYNC_READ_TOKEN:read,DB:{prepare:query=>wrap(sql.prepare(query))}};
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=app.indexOf('function parseWebRequests'),endMark='/* END WEB ORDER SYNC */',end=app.indexOf(endMark,start);
assert.ok(start>=0&&end>start);
function makeClient(){
  const store=new Map();let seq=0,saves=0;
  const c=vm.createContext({pro:{cur:'u1',serviceDrafts:[],acc:[{id:'a1',qty:5}],users:[{id:'u1',role:'owner'}]},storageBlocked:false,roleBlocksView:()=>false,curRole:()=> 'owner',AbortController,setTimeout,clearTimeout,clone:x=>JSON.parse(JSON.stringify(x)),uid:()=> 'synthetic-draft-'+(++seq),savePro(){saves++;},sheet(){},closeSheet(){},toast(){},refreshAll(){},esc:String,num:(v,d=0)=>{const n=parseFloat(v);return isFinite(n)&&n>=0?n:d;},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}});
  vm.runInContext(app.slice(start,end+endMark.length),c);
  return {c,store,get saves(){return saves;}};
}
let requests=0;
async function localFetch(url,opts){
  requests++;
  const headers=new Headers(opts.headers);headers.set('Origin','https://talalalshamsi.github.io');
  return worker.fetch(new Request(url,{...opts,headers}),env,{waitUntil(){}});
}
let checks=0;const pass=msg=>{checks++;console.log('PASS',msg);};
try{
  const client=makeClient();client.c.setWebSyncToken(read);
  let result=await client.c.syncWebOrders(localFetch);
  assert.equal(result.ok,true);assert.equal(result.added,count);assert.equal(result.invalid,0);assert.equal(requests,3);assert.equal(client.saves,1);assert.equal(new Set(client.c.pro.serviceDrafts.map(r=>r.webId)).size,count);assert.deepEqual([...client.c.pro.serviceDrafts.map(r=>r.webId)].sort(),Array.from({length:count},(_,i)=>'synthetic-'+String(i).padStart(4,'0')));pass('405 records with equal timestamps imported exactly once over three real SQL pages');
  assert.ok(client.c.pro.serviceDrafts.every(r=>r.status==='web-pending'&&r.price===0&&r.paid===0&&r.stockUsage===undefined));assert.equal(client.c.pro.acc[0].qty,5);assert.equal(writes.length,0);assert.equal(sql.prepare("SELECT count(*) AS n FROM requests WHERE status='new'").get().n,count);pass('no source mutation, stock deductions, prices or paid amount');
  result=await client.c.syncWebOrders(localFetch);assert.equal(result.added,0);assert.equal(client.saves,1);assert.equal(client.c.pro.serviceDrafts.length,count);pass('retry does not duplicate');
  const interrupted=makeClient();interrupted.c.setWebSyncToken(read);let pages=0;result=await interrupted.c.syncWebOrders(async(...args)=>{if(++pages===2)throw Error('synthetic disconnect');return localFetch(...args);});assert.equal(result.reason,'connection');assert.equal(interrupted.c.pro.serviceDrafts.length,0);assert.equal(interrupted.saves,0);assert.equal(interrupted.store.size,0);pass('page-two interruption prevents ALL partial client writes');
  const wrong=makeClient();wrong.c.setWebSyncToken(admin);result=await wrong.c.syncWebOrders(localFetch);assert.equal(result.reason,'unauthorized');assert.equal(wrong.c.webSyncHasToken(),false);assert.equal(wrong.c.pro.serviceDrafts.length,0);assert.equal(writes.length,0);assert.ok(reads.every(q=>/^SELECT\s/i.test(q)));pass('legacy admin key cannot be used by the real PRO client for sync');
  console.log('End-to-end checks: '+checks+'/'+checks);
}finally{sql.close();}

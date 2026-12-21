// INCIRA dedicated session credential. This module contains no credentials.
// Only the worker's environment may supply secrets.
const SYNC_HEADER='X-INCIRA-SYNC';
const SYNC_SCOPE='inbox:read';
const SYNC_TOKEN_MIN=32;
async function syncDigest(value){
  return new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
}
function syncSame(a,b){let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}
// 'legacy' keeps existing public and admin routes unchanged. An explicitly
// marked sync request can never use the legacy admin credential.
export async function evaluateInboxCredential(req,env,path){
  const marker=req.headers.get(SYNC_HEADER), auth=req.headers.get('Authorization')||'';
  const marked=marker!==null;
  const reject=(status,error)=>({mode:'reject',status,error});
  if(marked&&marker!=='1')return reject(403,'unauthorized');
  if(!auth||auth.length>1024)return marked?reject(401,'unauthorized'):{mode:'legacy'};
  const read=typeof env.SYNC_READ_TOKEN==='string'?env.SYNC_READ_TOKEN:'';
  const admin=typeof env.ADMIN_TOKEN==='string'?env.ADMIN_TOKEN:'';
  // Refuse a short, absent, or shared secret. Disable sync only, never break
  // the existing admin route when read-only configuration is not yet ready.
  if(read.length<SYNC_TOKEN_MIN||!admin||read===admin){
    return marked?reject(401,'unauthorized'):{mode:'legacy'};
  }
  const bearer=auth.match(/^Bearer[ \t]+(.+)$/i);
  if(!bearer)return marked?reject(401,'unauthorized'):{mode:'legacy'};
  const supplied=await syncDigest('Bearer '+bearer[1]), expected=await syncDigest('Bearer '+read);
  const matches=syncSame(supplied,expected);
  if(!matches)return marked?reject(401,'unauthorized'):{mode:'legacy'};
  // Even on public write routes, presenting this credential cannot mutate
  // anything. Requests without it retain their normal existing behaviour.
  if(path!=='/admin/inbox'||req.method!=='GET')return reject(403,'forbidden');
  const expires=env.SYNC_READ_TOKEN_EXPIRES_AT;
  if(expires!==undefined&&expires!==null&&expires!==''){
    const expiry=typeof expires==='string'?Date.parse(expires):NaN;
    if(!Number.isFinite(expiry)||Date.now()>=expiry)return marked?reject(401,'expired'):{mode:'legacy'};
  }
  return {mode:'read-only',scope:SYNC_SCOPE};
}

// Stable keyset pagination: no older order is silently dropped at the legacy
// admin inbox's 200-row limit; bound parameters, not interpolated SQL.
const SYNC_PAGE_SIZE=200;
function syncEncodeCursor(row){
  const bytes=new TextEncoder().encode(JSON.stringify([row.created_at,row.id]));
  return btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}
function syncDecodeCursor(value){
  if(typeof value!=='string'||!value||value.length>4096||!/^[A-Za-z0-9_-]+$/.test(value))throw Error('invalid cursor');
  const base=value.replace(/-/g,'+').replace(/_/g,'/');
  const fields=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(base+'='.repeat((4-base.length%4)%4)),c=>c.charCodeAt(0))));
  if(!Array.isArray(fields)||fields.length!==2||fields.some(v=>typeof v!=='string'||!v||v.length>200))throw Error('invalid cursor');
  return fields;
}
export async function readSyncInbox(req,env,scope){
  const cursors=new URL(req.url).searchParams.getAll('cursor');
  if(cursors.length>1)return {status:400,body:{error:'invalid cursor'}};
  let cursor;
  try{if(cursors.length)cursor=syncDecodeCursor(cursors[0]);}catch{return {status:400,body:{error:'invalid cursor'}};}
  const columns='SELECT id,created_at,name,phone,service,occasion,delivery,emirate,quantity,details,status FROM requests';
  const order=' ORDER BY created_at DESC,id DESC LIMIT 201';
  // Only still-new requests are sync candidates (F1): the status lifecycle
  // moves rows on (seen/imported/cancelled), and a row that already left
  // 'new' must never surface in PRO as a fresh web order.
  const query=cursor?env.DB.prepare(columns+" WHERE status='new' AND (created_at < ? OR (created_at = ? AND id < ?))"+order).bind(cursor[0],cursor[0],cursor[1]):env.DB.prepare(columns+" WHERE status='new'"+order);
  const {results}=await query.all();
  if(!Array.isArray(results)||results.length>SYNC_PAGE_SIZE+1)throw Error('invalid inbox page');
  const requests=results.slice(0,SYNC_PAGE_SIZE);
  let nextCursor=null;
  if(results.length>SYNC_PAGE_SIZE){
    const last=requests.at(-1);
    // Validate the exact emitted cursor against the same decoder. Fail safely
    // if malformed database data cannot serve as a stable page boundary.
    nextCursor=syncEncodeCursor(last);
    syncDecodeCursor(nextCursor);
  }
  return {status:200,body:{ok:true,scope,requests,nextCursor}};
}

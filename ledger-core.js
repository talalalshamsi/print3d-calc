/* INCIRA PRO «الدفتر الواحد» — المرحلة 2 (V8.11.0, Talal 27 Dec 2026:
   «خلاص قم انت بالعمل اللازم»). Pure sync logic, no DOM and no network, so
   it runs the same in the browser and in the node tests.

   What syncs: print orders (job), service orders (svc), spools (spool),
   accessories stock (acc), the stock log (stock), the shopping list (shop)
   and customer notes (cust).
   What stays on the device until stage 3: invoices, receipts, expenses and
   the audit log.

   How it stays safe:
   - The app keeps working on its own arrays and localStorage exactly as
     before. This module only compares them with what the server last
     confirmed (a hash per record) and turns the differences into puts and
     deletes, each naming the version it was made from.
   - A stale write comes back as a conflict. The server copy goes on screen
     and this device's copy is kept in the conflicts list, so nothing is lost
     and the user decides. One exception: a spool (or an accessory) whose
     only change on this device is the amount left gets the same amount
     added or taken on top of the server copy, because two devices using the
     same spool both happened.
   - A record deleted on another device but changed here comes back with the
     change (an edit is never lost to a delete).
   - Many deletes at once (more than HOLD_DELETES) are held for the user to
     confirm, so a wiped or broken device can never empty the shared ledger.
   - The stock log is cut to 1500 rows on the device; cutting is never sent
     as a delete. */
(function(root){
"use strict";
const KINDS=["job","svc","spool","acc","stock","shop","cust"];
// Stock records where two devices taking from the same item both count:
// the field that holds the amount left.
const AMOUNT_FIELD={spool:"left",acc:"qty"};
const HOLD_DELETES=5;
const STOCK_CAP=1500;
const CONFLICT_CAP=200;
const MAX_OPS=25;
const MAX_BATCH_CHARS=400000;
const MAX_RECORD_CHARS=65536;
const isRec=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
// 53-bit string hash (cyrb53); only compares a record with its own last copy.
function hashText(str){
  let h1=0xdeadbeef,h2=0x41c6ce57;
  for(let i=0;i<str.length;i++){const c=str.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677)}
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
  h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (4294967296*(2097151&h2)+(h1>>>0)).toString(36);
}
const textOf=rec=>JSON.stringify(rec);
const hashOf=rec=>hashText(textOf(rec));
function emptyState(){return {v:1,on:false,initial:true,cursor:0,ver:{},sh:{},base:{},conflicts:[],held:[],heldOk:[],last:0,lastOk:0,paused:false}}
function loadState(raw){
  const s=emptyState();
  if(!isRec(raw))return s;
  s.on=raw.on===true;
  s.initial=raw.initial!==false;
  s.cursor=Number.isSafeInteger(raw.cursor)&&raw.cursor>=0?raw.cursor:0;
  for(const k of ["ver","sh","base"])if(isRec(raw[k]))for(const kind of KINDS)if(isRec(raw[k][kind]))s[k][kind]={...raw[k][kind]};
  s.conflicts=Array.isArray(raw.conflicts)?raw.conflicts.filter(isRec).slice(0,CONFLICT_CAP):[];
  const pairs=a=>Array.isArray(a)?a.filter(h=>isRec(h)&&KINDS.includes(h.kind)&&typeof h.id==="string").map(h=>({kind:h.kind,id:h.id})):[];
  s.held=pairs(raw.held);s.heldOk=pairs(raw.heldOk);
  s.last=Number(raw.last)||0;s.lastOk=Number(raw.lastOk)||0;s.paused=raw.paused===true;
  return s;
}
const bucket=(s,k,kind)=>(s[k][kind]||(s[k][kind]={}));
/* Collections adapter: cols.get(kind) returns the live array (or, for cust,
   the live object) the app uses; changes are made in place. */
function entries(cols,kind){
  const c=cols.get(kind);
  if(kind==="cust")return isRec(c)?Object.keys(c).filter(k=>isRec(c[k])).map(k=>[k,c[k]]):[];
  return Array.isArray(c)?c.filter(r=>isRec(r)&&typeof r.id==="string"&&r.id).map(r=>[r.id,r]):[];
}
function find(cols,kind,id){
  const c=cols.get(kind);
  if(kind==="cust")return isRec(c)&&isRec(c[id])?c[id]:null;
  return Array.isArray(c)?c.find(r=>isRec(r)&&r.id===id)||null:null;
}
function put(cols,kind,id,data){
  const c=cols.get(kind);
  if(kind==="cust"){c[id]=data;return}
  const i=c.findIndex(r=>isRec(r)&&r.id===id);
  if(i>=0)c[i]=data;
  else if(kind==="job"||kind==="stock")c.unshift(data);
  else c.push(data);
}
function remove(cols,kind,id){
  const c=cols.get(kind);
  if(kind==="cust"){delete c[id];return}
  const i=c.findIndex(r=>isRec(r)&&r.id===id);
  if(i>=0)c.splice(i,1);
}
// Data from the server must keep the shape the app needs to load, or the
// app would refuse to start on the next open. Returns the record or null.
function validFor(kind,id,data){
  if(!isRec(data))return null;
  if(kind!=="cust"&&data.id!==id)return null;
  if(kind==="job"&&!isRec(data.R))return null;
  if(kind==="spool"&&(typeof data.mat!=="string"||!data.mat.trim()))return null;
  return data;
}
// Latest time a record says it was touched; used only on the first upload
// of a device that already has data, to keep the newer of two copies.
function recTime(rec){
  if(!isRec(rec))return 0;
  let t=0;
  for(const k of ["ts","t","upd","updated","updatedAt","created","createdAt"]){const n=Number(rec[k]);if(Number.isFinite(n)&&n>t)t=n}
  for(const k of ["hist","pays","log"])if(Array.isArray(rec[k]))for(const e of rec[k]){const n=isRec(e)?Number(e.t||e.ts):NaN;if(Number.isFinite(n)&&n>t)t=n}
  return t;
}
function addConflict(s,c){
  s.conflicts.unshift({id:"c"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),at:Date.now(),...c});
  if(s.conflicts.length>CONFLICT_CAP)s.conflicts.length=CONFLICT_CAP;
}
function markSynced(s,kind,id,version,data){
  bucket(s,"ver",kind)[id]=version;
  bucket(s,"sh",kind)[id]=hashOf(data);
  if(AMOUNT_FIELD[kind])bucket(s,"base",kind)[id]=textOf(data);
}
function forget(s,kind,id){
  delete bucket(s,"ver",kind)[id];delete bucket(s,"sh",kind)[id];delete bucket(s,"base",kind)[id];
}
// Spool or accessory: if this device changed only the amount left since
// the last server copy, apply the same change on top of the newer copy.
function mergeAmount(field,baseText,mine,theirs){
  let base;try{base=JSON.parse(baseText)}catch(e){return null}
  if(!isRec(base)||!isRec(mine)||!isRec(theirs))return null;
  const keys=new Set([...Object.keys(base),...Object.keys(mine)]);
  for(const k of keys)if(k!==field&&textOf(base[k])!==textOf(mine[k]))return null;
  const dm=Number(mine[field])-Number(base[field]),tl=Number(theirs[field]);
  if(!Number.isFinite(dm)||!Number.isFinite(tl))return null;
  return {...theirs,[field]:Math.max(0,+(tl+dm).toFixed(1))};
}
/* The changes this device has that the server has not confirmed. Returns
   {ops, held}. Deletes are held when there are more than HOLD_DELETES of
   them (stock rows never count: they are only cut, never deleted). */
function diff(s,cols,{allowDeletes=false}={}){
  const ops=[],dels=[];
  for(const kind of KINDS){
    const ver=bucket(s,"ver",kind),sh=bucket(s,"sh",kind),seen=new Set();
    for(const [id,rec] of entries(cols,kind)){
      seen.add(id);
      const text=textOf(rec),h=hashText(text);
      if(sh[id]===h)continue;
      if(text.length>MAX_RECORD_CHARS)continue; // too big for the ledger; stays on this device
      ops.push({op:"put",kind,id,baseVersion:ver[id]||0,data:rec,h,size:text.length});
    }
    for(const id of Object.keys(ver)){
      if(seen.has(id))continue;
      if(kind==="stock"){forget(s,kind,id);continue}
      dels.push({op:"del",kind,id,baseVersion:ver[id],size:80});
    }
  }
  s.heldOk=(s.heldOk||[]).filter(h=>bucket(s,"ver",h.kind)[h.id]!==undefined);
  const allowed=new Set(s.heldOk.map(h=>h.kind+"\u0000"+h.id));
  const sure=dels.filter(d=>allowDeletes||allowed.has(d.kind+"\u0000"+d.id));
  const rest=dels.filter(d=>!sure.includes(d));
  if(rest.length>HOLD_DELETES){s.held=rest.map(d=>({kind:d.kind,id:d.id}));return {ops:[...ops,...sure],held:s.held}}
  s.held=[];
  return {ops:[...ops,...sure,...rest],held:[]};
}
// Split ops into requests the server accepts.
function batches(ops){
  const out=[];let cur=[],size=0;
  for(const op of ops){
    if(cur.length&&(cur.length>=MAX_OPS||size+op.size>MAX_BATCH_CHARS)){out.push(cur);cur=[];size=0}
    cur.push(op);size+=op.size;
  }
  if(cur.length)out.push(cur);
  return out;
}
// toWire lets the app change how a record is sent (it never changes the copy on the device).
const wire=(op,toWire)=>op.op==="put"?{op:"put",kind:op.kind,id:op.id,baseVersion:op.baseVersion,data:typeof toWire==="function"?toWire(op.kind,op.data):op.data}:{op:"del",kind:op.kind,id:op.id,baseVersion:op.baseVersion};
/* Apply one push result. Returns {changed:boolean, conflict:boolean}. */
function applyResult(s,cols,op,res){
  const out={changed:false,conflict:false};
  if(!isRec(res))return out;
  const {kind,id}=op;
  if(res.status==="ok"&&isRec(res.record)){
    if(op.op==="put"){bucket(s,"ver",kind)[id]=res.record.version;bucket(s,"sh",kind)[id]=op.h;if(AMOUNT_FIELD[kind])bucket(s,"base",kind)[id]=textOf(op.data)}
    else forget(s,kind,id);
    s.heldOk=(s.heldOk||[]).filter(h=>!(h.kind===kind&&h.id===id));
    return out;
  }
  if(res.status==="missing"){forget(s,kind,id);return out} // a put is sent again as a create; a delete has nothing left to do
  if(res.status!=="conflict"||!isRec(res.record))return out; // paused, full, invalid: stays queued on this device
  const srv=res.record,local=find(cols,kind,id);
  if(srv.deleted){
    if(op.op==="del"){forget(s,kind,id);return out}
    // Deleted elsewhere, changed here: the change wins and goes back up.
    bucket(s,"ver",kind)[id]=srv.version;delete bucket(s,"sh",kind)[id];
    addConflict(s,{kind,rid:id,note:"deleted-elsewhere",mine:local?JSON.parse(textOf(local)):null,theirs:null,resolved:true});
    out.conflict=true;return out;
  }
  const theirs=validFor(kind,id,srv.data);
  if(!theirs)return out;
  if(op.op==="del"){
    // Deleted here, changed elsewhere: the change comes back to this device.
    put(cols,kind,id,theirs);markSynced(s,kind,id,srv.version,theirs);
    addConflict(s,{kind,rid:id,note:"changed-elsewhere-after-delete",mine:null,theirs,resolved:true});
    out.changed=out.conflict=true;return out;
  }
  if(local&&hashOf(local)===hashOf(theirs)){markSynced(s,kind,id,srv.version,theirs);return out}
  if(AMOUNT_FIELD[kind]&&local&&s.base[kind]&&s.base[kind][id]){
    const merged=mergeAmount(AMOUNT_FIELD[kind],s.base[kind][id],local,theirs);
    if(merged){put(cols,kind,id,merged);markSynced(s,kind,id,srv.version,theirs);out.changed=true;return out}
  }
  if(s.initial&&local&&recTime(local)>recTime(theirs)){
    // First upload of this device: its copy is newer, so it stays and goes up;
    // the server copy is kept in the conflicts list.
    bucket(s,"ver",kind)[id]=srv.version;
    if(AMOUNT_FIELD[kind])bucket(s,"base",kind)[id]=textOf(theirs);
    addConflict(s,{kind,rid:id,note:"kept-mine",mine:JSON.parse(textOf(local)),theirs});
    out.conflict=true;return out;
  }
  addConflict(s,{kind,rid:id,note:"kept-theirs",mine:local?JSON.parse(textOf(local)):null,theirs});
  put(cols,kind,id,theirs);markSynced(s,kind,id,srv.version,theirs);
  out.changed=out.conflict=true;return out;
}
/* Apply records pulled from the server. Returns {changed:Set(kind),
   touched:[{kind,id}] (records whose copy on this device was replaced or
   removed), conflicts:n, skipped:n}. */
function applyPull(s,cols,records){
  const changed=new Set(),touched=[];let conflicts=0,skipped=0;
  const touch=(kind,id)=>{changed.add(kind);touched.push({kind,id})};
  for(const rec of records){
    if(!isRec(rec)||!KINDS.includes(rec.kind)||typeof rec.id!=="string"||!Number.isSafeInteger(rec.version))continue;
    const {kind,id,version}=rec,ver=bucket(s,"ver",kind),sh=bucket(s,"sh",kind);
    const local=find(cols,kind,id),known=ver[id];
    const dirty=local?sh[id]!==hashOf(local):known!==undefined; // a missing local copy with a known version is a delete waiting to go up
    if(known!==undefined&&version<=known)continue; // nothing new
    if(rec.deleted){
      if(!local){forget(s,kind,id);continue}
      if(!dirty){remove(cols,kind,id);forget(s,kind,id);touch(kind,id);continue}
      // Changed here, deleted elsewhere: keep the change and send it back up.
      ver[id]=version;delete sh[id];
      addConflict(s,{kind,rid:id,note:"deleted-elsewhere",mine:JSON.parse(textOf(local)),theirs:null,resolved:true});conflicts++;
      continue;
    }
    const theirs=validFor(kind,id,rec.data);
    if(!theirs){skipped++;continue}
    if(!local){
      if(known!==undefined){
        // Deleted here (delete not sent yet), changed elsewhere: it comes back.
        addConflict(s,{kind,rid:id,note:"changed-elsewhere-after-delete",mine:null,theirs,resolved:true});conflicts++;
      }
      put(cols,kind,id,theirs);markSynced(s,kind,id,version,theirs);touch(kind,id);continue;
    }
    if(hashOf(local)===hashOf(theirs)){markSynced(s,kind,id,version,theirs);continue}
    if(!dirty){put(cols,kind,id,theirs);markSynced(s,kind,id,version,theirs);touch(kind,id);continue}
    const r=applyResult(s,cols,{op:"put",kind,id},{status:"conflict",record:{...rec,data:theirs}});
    if(r.changed)touch(kind,id);
    if(r.conflict)conflicts++;
  }
  if(changed.has("stock")){
    const c=cols.get("stock");
    if(Array.isArray(c)){c.sort((a,b)=>(Number(b&&b.ts)||0)-(Number(a&&a.ts)||0));if(c.length>STOCK_CAP)c.length=STOCK_CAP}
  }
  return {changed,touched,conflicts,skipped};
}
/* A conflict the user wants undone: put their own copy back on top of the
   current record (it is sent as a normal change). */
function restoreMine(s,cols,conflictId){
  const c=s.conflicts.find(x=>x.id===conflictId);
  if(!c||!isRec(c.mine))return false;
  const data=validFor(c.kind,c.rid,c.mine);if(!data)return false;
  put(cols,c.kind,c.rid,JSON.parse(textOf(data)));
  c.resolved=true;c.restored=Date.now();
  return true;
}
function dismissConflict(s,conflictId){const c=s.conflicts.find(x=>x.id===conflictId);if(!c)return false;c.resolved=true;return true}
// The user said yes to the held deletes.
function allowHeld(s){s.heldOk=[...(s.heldOk||[]),...s.held];s.held=[];}
// The user wants the held records back: forget them so the next full pull
// brings them back from the ledger.
function restoreHeld(s){for(const h of s.held)forget(s,h.kind,h.id);s.held=[];s.cursor=0;}
const api={KINDS,HOLD_DELETES,STOCK_CAP,MAX_OPS,MAX_BATCH_CHARS,MAX_RECORD_CHARS,hashText,hashOf,emptyState,loadState,diff,batches,wire,applyResult,applyPull,restoreMine,dismissConflict,allowHeld,restoreHeld,mergeAmount,recTime,validFor};
if(typeof module==="object"&&module.exports)module.exports=api;
root.IncLedger=api;
})(typeof self!=="undefined"?self:globalThis);

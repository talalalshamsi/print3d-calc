/* INCIRA PRO «الدفتر الواحد» — المرحلة 2 (V8.11.0, Talal 27 Dec 2026:
   «خلاص قم انت بالعمل اللازم») + المرحلة 3 (V9.1.0: المستندات المالية
   وسجل التدقيق). Pure sync logic, no DOM and no network, so it runs the
   same in the browser and in the node tests.

   What syncs: print orders (job), service orders (svc), spools (spool),
   accessories stock (acc), the stock log (stock), the shopping list (shop),
   customer notes (cust), and — since stage 3 — the financial documents
   (doc: invoices and receipts in the one documents ledger), the expenses
   (exp) and the audit log (aud).

   Stage 3 money rules (the reason it waited for its own stage):
   - Sync moves financial records exactly as they are; it never changes a
     price, an amount received or an invoice, and a record's bytes come
     back identical after a round trip.
   - A financial record (doc/exp) whose two copies disagree is never
     settled silently for either side: the disagreement stays as an
     unresolved conflict for the owner, and while it waits the record is
     kept out of every total (finExcluded below; the owner cash snapshot
     and the reports honour it). Only the owner settling the conflict —
     putting their copy back, or accepting the copy on screen — lets the
     record count again.
   - A financial record deleted on one device and edited on another is
     kept (an edit is never lost), but as an unresolved conflict too: it
     counts in no total until the owner reviews it.
   - The audit log is append-only: sync never sends a delete for it and
     never removes an entry because the server tombstoned one.

   How it stays safe:
   - The app keeps working on its own arrays and localStorage exactly as
     before. This module compares them with what the server last confirmed
     (a hash per record) and turns the differences into puts and deletes,
     each naming the version it was made from.
   - What is sent is frozen when it is sent (a copy, never the live record),
     and each attempt has its own operation id. An attempt whose answer
     never came stays "pending", and a record has at most one: until it is
     settled, the same attempt (same op id, same frozen copy) is sent again
     instead of a new one. The server answers a repeat as it would have
     answered the first send (ok if it is still the stored copy; a conflict
     that says it was written if another device wrote after it), so a lost
     answer is never mistaken for another device's change, and no unsettled
     attempt is ever dropped. Changes made meanwhile, and a record put back
     as it was or deleted on this device meanwhile, wait for that answer and
     then go up as a new attempt, so the latest wish of this device wins.
   - A stale write comes back as a conflict. The server copy goes on screen
     and this device's copy is kept in the conflicts list; an unresolved
     conflict is never dropped, and uploads stop while too many wait.
   - A spool (or an accessory) whose only change on this device is the amount
     left gets the same amount added or taken on top of the server copy,
     always, even when both copies happen to show the same amount, because
     two devices using the same spool both happened.
   - A record deleted on another device but changed here comes back with the
     change (an edit is never lost to a delete).
   - Many deletes at once (more than HOLD_DELETES) are held for the owner.
   - The stock log is cut to 1500 rows on the device; cutting is never sent
     as a delete.
   - A record from the server that the app could not load is never stored:
     it waits in quarantine (the server keeps it too).
   - A push answer may carry the server's order number for a confirmed
     service order or print job (ordNo, shown to the customer as «INC-101»):
     it is stamped on this device's copy, which then differs from the copy
     that was sent, so the next round sends it up again as an ordinary
     field and every device converges on the same number. */
(function(root){
"use strict";
const KINDS=["job","svc","spool","acc","stock","shop","cust","doc","exp","aud"];
// Financial kinds (stage 3): a record of one of these kinds with an
// unresolved conflict is kept out of every total until the owner settles
// it (see finExcluded). The audit log is not a totals kind; it is here
// only through its append-only delete guards below.
const FIN_KINDS=new Set(["doc","exp"]);
// Stock records where two devices taking from the same item both count:
// the field that holds the amount left.
const AMOUNT_FIELD={spool:"left",acc:"qty"};
const HOLD_DELETES=5;
const STOCK_CAP=1500;
const CONFLICT_CAP=200;      // resolved conflicts kept; unresolved ones are never dropped
const CONFLICT_STOP=200;     // uploads stop while this many conflicts wait for the owner
const QUARANTINE_CAP=500;
const PRIOR_CAP=5;           // older unanswered attempts sent along (state saved by an earlier build; the Worker takes 5)
const MAX_OPS=25;
const MAX_BATCH_BYTES=400000;
const MAX_RECORD_BYTES=65536;
const isRec=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
const fin=x=>typeof x==="number"&&Number.isFinite(x);
const finOrNum=x=>fin(x)||typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x));
const str=x=>typeof x==="string";
// UTF-8 bytes of a string (what the Worker counts).
function utf8Len(s){let n=0;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);if(c<0x80)n++;else if(c<0x800)n+=2;else if(c>=0xd800&&c<=0xdbff&&i+1<s.length){n+=4;i++}else n+=3}return n}
// 53-bit string hash (cyrb53); only compares a record with its own last copy.
function hashText(s){
  let h1=0xdeadbeef,h2=0x41c6ce57;
  for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677)}
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
  h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (4294967296*(2097151&h2)+(h1>>>0)).toString(36);
}
const textOf=rec=>JSON.stringify(rec);
const hashOf=rec=>hashText(textOf(rec));
const copy=rec=>JSON.parse(textOf(rec));
function newOpId(){
  const c=typeof crypto!=="undefined"&&crypto.getRandomValues?crypto.getRandomValues(new Uint8Array(12)):null;
  let s="";for(let i=0;i<12;i++){const b=c?c[i]:Math.floor(Math.random()*256);s+=(b%36).toString(36)}
  return "op"+Date.now().toString(36)+s;
}
// The app install's own secret key, sent with every push: the server ties
// each write to it (as a hash), so a lost answer is still recognised after
// signing in again with a new device key. It lives with the pending attempts.
const CLIENT_RE=/^[A-Za-z0-9_-]{16,64}$/;
function newClient(){
  const c=typeof crypto!=="undefined"&&crypto.getRandomValues?crypto.getRandomValues(new Uint8Array(24)):null;
  const a="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";let s="";
  for(let i=0;i<24;i++)s+=a[(c?c[i]:Math.floor(Math.random()*256))&63];
  return s;
}
function ensureClient(s){if(!CLIENT_RE.test(s.client||""))s.client=newClient();return s.client}
function emptyState(){return {v:2,financeProtocol:2,financeNegotiated:false,finLocks:{},finAwait:{},finIssue:null,client:"",on:false,initial:true,cursor:0,ver:{},sh:{},base:{},pending:{},refused:{},conflicts:[],quarantine:[],quarantined:0,held:[],heldOk:[],last:0,lastOk:0,paused:false,usage:null}}
function loadState(raw){
  const s=emptyState();
  if(!isRec(raw))return s;
  s.on=raw.on===true;
  s.client=typeof raw.client==="string"&&CLIENT_RE.test(raw.client)?raw.client:"";
  s.initial=raw.initial!==false;
  // An older cursor can have moved beyond money rows it did not know.
  // Keep all prior per-record marks/pending work but replay the ledger.
  s.cursor=raw.financeProtocol===2&&Number.isSafeInteger(raw.cursor)&&raw.cursor>=0?raw.cursor:0;
  s.financeNegotiated=raw.financeNegotiated===true;
  if(isRec(raw.finLocks))s.finLocks={...raw.finLocks};
  if(isRec(raw.finAwait))s.finAwait={...raw.finAwait};
  if(isRec(raw.finIssue)&&isRec(raw.finIssue.payload))s.finIssue=copy(raw.finIssue);
  for(const k of ["ver","sh","base","pending","refused"])if(isRec(raw[k]))for(const kind of KINDS)if(isRec(raw[k][kind]))s[k][kind]={...raw[k][kind]};
  if(raw.financeProtocol!==2)for(const k of ["doc","exp","aud"])delete s.refused[k];
  for(const kind of Object.keys(s.pending))for(const id of Object.keys(s.pending[kind]))if(!Array.isArray(s.pending[kind][id]))delete s.pending[kind][id];
  s.conflicts=Array.isArray(raw.conflicts)?raw.conflicts.filter(isRec):[];
  s.quarantine=Array.isArray(raw.quarantine)?raw.quarantine.filter(isRec).slice(0,QUARANTINE_CAP):[];
  s.quarantined=Number(raw.quarantined)||s.quarantine.length;
  const pairs=a=>Array.isArray(a)?a.filter(h=>isRec(h)&&KINDS.includes(h.kind)&&typeof h.id==="string").map(h=>({kind:h.kind,id:h.id})):[];
  s.held=pairs(raw.held);s.heldOk=pairs(raw.heldOk);
  s.last=Number(raw.last)||0;s.lastOk=Number(raw.lastOk)||0;s.paused=raw.paused===true;
  s.usage=isRec(raw.usage)?raw.usage:null;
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
  // job/stock and the stage-3 newest-first arrays (documents, audit) take
  // new records at the top, exactly as the app itself adds them.
  else if(kind==="job"||kind==="stock"||kind==="doc"||kind==="aud")c.unshift(data);
  else c.push(data);
}
function remove(cols,kind,id){
  const c=cols.get(kind);
  if(kind==="cust"){delete c[id];return}
  const i=c.findIndex(r=>isRec(r)&&r.id===id);
  if(i>=0)c.splice(i,1);
}
/* A record from the server is stored on the device only if it has the shape
   the app needs to load and show it; otherwise the app could refuse to start
   on the next open. Returns the record or null. */
const optStr=x=>x===undefined||x===null||str(x);
const optArr=x=>x===undefined||x===null||Array.isArray(x);
const optNum=x=>x===undefined||x===null||x===""||finOrNum(x);
function validJob(d){
  const R=d.R;
  if(!isRec(R)||!fin(R.total)||!fin(R.totalCost)||!Array.isArray(R.items)||!R.items.every(isRec))return false;
  for(const k of ["q","w","h"])if(!fin(R[k]))return false;
  if(!R.items.every(i=>fin(i.q)&&optStr(i.name)&&optStr(i.mat)))return false;
  if(!optStr(R.cur)||!optStr(R.mat)||!optArr(R.adj)||!optArr(R.bd))return false;
  if(d.d!==undefined&&d.d!==null&&(!isRec(d.d)||!Array.isArray(d.d.parts)||!d.d.parts.every(isRec)))return false;
  if(!optStr(d.name)||!optStr(d.phone)||!optStr(d.date)||!optStr(d.due)||!optStr(d.st))return false;
  if(!optNum(d.paid)||!optArr(d.hist)||!optArr(d.ded))return false;
  return true;
}
const VALID={
  job:validJob,
  svc:d=>str(d.status)&&optStr(d.name)&&optStr(d.type)&&optStr(d.user)&&optNum(d.price)&&optNum(d.paid)&&optNum(d.cost)&&optArr(d.fields)&&(!Array.isArray(d.fields)||d.fields.every(isRec)),
  spool:d=>str(d.mat)&&d.mat.trim()!==""&&optNum(d.left)&&optNum(d.size)&&optNum(d.empty)&&optNum(d.price)&&optStr(d.color),
  acc:d=>str(d.name)&&finOrNum(d.qty)&&optNum(d.price),
  stock:d=>optStr(d.type)&&optNum(d.g)&&optNum(d.ts)&&optStr(d.mat)&&optStr(d.note),
  shop:d=>str(d.text)&&(d.done===undefined||typeof d.done==="boolean"),
  cust:d=>optStr(d.notes)&&optStr(d.prefs)&&optNum(d.t),
  // Stage 3. A document is one of the two kinds the app issues into the
  // same ledger; a receipt must carry its amount, an invoice its lines.
  doc:d=>(d.kind==="inv"||d.kind==="rcp")&&str(d.no)&&optStr(d.job)&&optStr(d.svc)&&optStr(d.name)&&optStr(d.phone)&&optStr(d.t)&&optNum(d.ts)&&fin(d.total)&&optNum(d.paid)&&optStr(d.cur)&&(d.kind!=="rcp"||fin(d.amt))&&(d.kind!=="inv"||(Array.isArray(d.lines)&&d.lines.every(isRec)&&optArr(d.adj)))&&(d.void===undefined||typeof d.void==="boolean")&&optArr(d.hist)&&optNum(d.applied)&&optNum(d.paidDelta),
  exp:d=>str(d.title)&&finOrNum(d.amt)&&optStr(d.t)&&optStr(d.date)&&optNum(d.ts)&&optStr(d.cat)&&optStr(d.cur),
  aud:d=>fin(d.t)&&str(d.text)&&optStr(d.by)&&optStr(d.role),
};
function validFor(kind,id,data){
  if(!isRec(data))return null;
  if(kind!=="cust"&&data.id!==id)return null;
  try{return VALID[kind]&&VALID[kind](data)?data:null}catch(e){return null}
}
function quarantine(s,kind,id,version,data){
  const had=s.quarantine.some(q=>q.kind===kind&&q.id===id);
  if(!had)s.quarantined=(s.quarantined||0)+1; // records, not attempts
  s.quarantine=s.quarantine.filter(q=>!(q.kind===kind&&q.id===id));
  if(s.quarantine.length<QUARANTINE_CAP)s.quarantine.push({kind,id,version,at:Date.now(),data:data===undefined?null:data});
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
const openConflicts=s=>s.conflicts.filter(c=>!c.resolved).length;
/* Stage 3: the financial records (doc/exp) an unresolved conflict is
   holding out of every total. Derived from the conflicts list itself —
   no second store — so settling a conflict (restore mine, or accept
   the copy on screen) is by itself what lets the record count again.
   The totals code (owner cash snapshot, reports) asks for this set and
   skips those records entirely: neither copy of a disputed record is
   ever inside a sum. */
function finExcluded(s){
  const doc=new Set(),exp=new Set();
  for(const a of Object.values(s.finAwait||{}))if(a&&FIN_KINDS.has(a.kind))(a.kind==="doc"?doc:exp).add(a.id);
  for(const f of Object.values(s.finLocks||{}))if(f?.data?.open&&FIN_KINDS.has(f.data.kind))(f.data.kind==="doc"?doc:exp).add(f.data.target);
  for(const c of s.conflicts||[]){
    if(!c||c.resolved)continue;
    if(c.kind==="doc")doc.add(c.rid);
    else if(c.kind==="exp")exp.add(c.rid);
  }
  return {doc,exp};
}
function finLockRecord(s,cols,event){
  if(!isRec(event)||event.kind!=="finlock"||typeof event.id!=="string"||!Number.isSafeInteger(event.version)||!isRec(event.data))return null;
  const f=event.data,{kind,target:id}=f;
  if(!FIN_KINDS.has(kind)||typeof id!=="string"||event.id!==kind+":"+id||typeof f.open!=="boolean")return null;
  const prior=(s.finLocks||{})[event.id];
  if(prior&&prior.version>=event.version)return null;
  if(!isRec(s.finLocks))s.finLocks={};
  if(s.finAwait)delete s.finAwait[event.id];
  const cId="shared:"+event.id;
  const local=find(cols,kind,id),canonical=f.canonical;
  // Preserve an additional local variant before showing the canonical candidate.
  // It remains in history, never silently written back to a held row.
  const localHash=local?hashOf(local):null;
  if(local&&(!canonical?.data||localHash!==hashOf(canonical.data))&&(!f.candidate||localHash!==hashOf(f.candidate)))addConflict(s,{kind,rid:id,note:"fin-local-preserved",mine:copy(local),resolved:true});
  s.conflicts=s.conflicts.filter(c=>c.id!==cId);
  for(const c of s.conflicts)if(c.kind===kind&&c.rid===id&&!c.resolved)c.resolved=true;
  delete bucket(s,"pending",kind)[id];
  if(canonical?.deleted||!canonical){
    if(f.open&&validFor(kind,id,f.candidate)){put(cols,kind,id,copy(f.candidate));if(canonical)bucket(s,"ver",kind)[id]=canonical.version;else forget(s,kind,id)}
    else{remove(cols,kind,id);forget(s,kind,id)}
  }else if(validFor(kind,id,canonical.data)){
    // Never replace a newer locally confirmed server version with an older
    // embedded snapshot (pulls and responses may arrive out of order).
    if((bucket(s,"ver",kind)[id]||0)<=canonical.version){
      put(cols,kind,id,copy(canonical.data));markSynced(s,kind,id,canonical.version,canonical.data);
    }
  }else return null;
  s.finLocks[event.id]=copy(event);
  s.conflicts.unshift({id:cId,kind,rid:id,at:Date.now(),note:"fin-shared",mine:f.candidate||null,theirs:canonical?.deleted?null:canonical?.data||null,resolved:!f.open,shared:true,lockVersion:event.version});
  return {kind,id,open:f.open};
}
function addConflict(s,c){
  s.conflicts.unshift({id:"c"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),at:Date.now(),...c});
  // Only resolved entries are ever trimmed; an unresolved conflict stays.
  let resolved=0;
  s.conflicts=s.conflicts.filter(x=>!x.resolved||++resolved<=CONFLICT_CAP);
}
function markSynced(s,kind,id,version,data){
  delete bucket(s,"refused",kind)[id];
  bucket(s,"ver",kind)[id]=version;
  bucket(s,"sh",kind)[id]=hashOf(data);
  if(AMOUNT_FIELD[kind])bucket(s,"base",kind)[id]=textOf(data);
}
function forget(s,kind,id){
  delete bucket(s,"ver",kind)[id];delete bucket(s,"sh",kind)[id];delete bucket(s,"base",kind)[id];delete bucket(s,"pending",kind)[id];delete bucket(s,"refused",kind)[id];
}
// Spool or accessory: if this device changed only the amount left since
// the copy it started from (baseText), apply the same change on top of the
// newer copy. Returns the merged record, or null when other fields changed.
function mergeAmount(field,baseText,mine,theirs){
  let base;try{base=JSON.parse(baseText)}catch(e){return null}
  if(!isRec(base)||!isRec(mine)||!isRec(theirs))return null;
  if(field==="left"&&textOf(base.printSync)!==textOf(theirs.printSync))return null;
  const keys=new Set([...Object.keys(base),...Object.keys(mine)]);
  for(const k of keys)if(k!==field&&textOf(base[k])!==textOf(mine[k]))return null;
  const dm=Number(mine[field])-Number(base[field]),tl=Number(theirs[field]);
  if(!Number.isFinite(dm)||!Number.isFinite(tl))return null;
  return {...theirs,[field]:Math.max(0,+(tl+dm).toFixed(1))};
}
/* The changes this device has that the server has not confirmed. Returns
   {ops, held, stopped}. Each op carries a frozen copy of what it sends, its
   own op id and the ids of earlier unanswered attempts (prior); the attempt
   is recorded as pending in the state, which the app saves before sending. */
// The attempt still waiting for its answer, sent again exactly as it was.
function resendOf(kind,id,list){
  const p=list[list.length-1];
  const isPut=p.op==="put"||p.op===undefined&&typeof p.text==="string";
  const op={op:isPut?"put":"del",kind,id,baseVersion:Number(p.base)||0,opId:p.opId,resend:true,
    prior:list.slice(0,-1).map(x=>x.opId).filter(Boolean).slice(-PRIOR_CAP)};
  if(isPut){op.text=p.text;op.data=JSON.parse(p.text);op.h=hashText(p.text);op.size=utf8Len(p.text)}
  else op.size=120;
  return op;
}
function diff(s,cols,{allowDeletes=false}={}){
  if(openConflicts(s)>=CONFLICT_STOP)return {ops:[],held:s.held,stopped:"conflicts",tooBig:[]};
  const ops=[],dels=[],tooBig=[],resends=[];
  const heldFin=finExcluded({...s,finAwait:{}});
  for(const kind of KINDS){
    const ver=bucket(s,"ver",kind),sh=bucket(s,"sh",kind),seen=new Set();
    const pend=bucket(s,"pending",kind);
    // A record with an unsettled attempt: that attempt goes again, whatever
    // the record looks like now on this device (changed back, deleted, ...).
    for(const id of Object.keys(pend)){
      if(FIN_KINDS.has(kind)&&heldFin[kind].has(id)){seen.add(id);continue}
      const list=pend[id];
      if(!Array.isArray(list)||!list.length){delete pend[id];continue}
      try{resends.push(resendOf(kind,id,list))}catch(e){delete pend[id]} // unreadable entry from storage
      seen.add(id);
    }
    for(const [id,rec] of entries(cols,kind)){
      if(seen.has(id))continue;
      seen.add(id);
      if(FIN_KINDS.has(kind)&&heldFin[kind].has(id))continue;
      const text=textOf(rec),h=hashText(text);
      if(sh[id]===h)continue;
      if(bucket(s,"refused",kind)[id]===h)continue; // the server refused exactly this copy; it goes again once it changes
      const size=utf8Len(text);
      if(size>MAX_RECORD_BYTES){tooBig.push({kind,id});continue} // stays on this device
      ops.push({op:"put",kind,id,baseVersion:ver[id]||0,data:JSON.parse(text),text,h,size});
    }
    for(const id of Object.keys(ver)){
      if(seen.has(id)||FIN_KINDS.has(kind)&&heldFin[kind].has(id))continue;
      // Stock trimming and a locally missing audit entry are never sent
      // as deletes: the stock log is cut on the device by design, and the
      // audit log is append-only — an entry this device no longer holds
      // (an old backup came back) is forgotten here, never erased from
      // the ledger or from the other devices.
      if(kind==="stock"||kind==="aud"){forget(s,kind,id);continue}
      dels.push({op:"del",kind,id,baseVersion:ver[id],size:120});
    }
  }
  s.heldOk=(s.heldOk||[]).filter(h=>bucket(s,"ver",h.kind)[h.id]!==undefined);
  const allowed=new Set(s.heldOk.map(h=>h.kind+"\u0000"+h.id));
  const sure=dels.filter(d=>allowDeletes||allowed.has(d.kind+"\u0000"+d.id));
  const rest=dels.filter(d=>!sure.includes(d));
  let out;
  if(rest.length>HOLD_DELETES){s.held=rest.map(d=>({kind:d.kind,id:d.id}));out=[...ops,...sure]}
  else{s.held=[];out=[...ops,...sure,...rest]}
  for(const op of out){op.prior=[];op.opId=newOpId()}
  return {ops:[...resends,...out],held:s.held,stopped:"",tooBig};
}
// Record the attempts as pending right before they are sent. A repeat of
// the waiting attempt is already on record and adds nothing.
function markSent(s,ops){
  for(const op of ops){
    if(op.resend)continue;
    const b=bucket(s,"pending",op.kind),list=b[op.id]||[];
    list.push({op:op.op,opId:op.opId,text:op.op==="put"?op.text:null,base:op.baseVersion});
    b[op.id]=list;
  }
}
// Split ops into requests the server accepts (by UTF-8 bytes).
function batches(ops){
  const out=[];let cur=[],size=0;
  for(const op of ops){
    if(cur.length&&(cur.length>=MAX_OPS||size+op.size>MAX_BATCH_BYTES)){out.push(cur);cur=[];size=0}
    cur.push(op);size+=op.size;
  }
  if(cur.length)out.push(cur);
  return out;
}
// toWire lets the app change how a record is sent (it never changes the copy on the device).
function wire(op,toWire){
  const base={op:op.op,kind:op.kind,id:op.id,baseVersion:op.baseVersion,opId:op.opId,...(op.prior&&op.prior.length?{prior:op.prior}:{})};
  if(op.op!=="put")return base;
  return {...base,data:typeof toWire==="function"?toWire(op.kind,op.data):op.data};
}
/* Resolve this device's copy against a newer server copy. startText is the
   copy this device's current local changes were made on top of. */
function resolve(s,cols,kind,id,srv,startText,out){
  const local=find(cols,kind,id);
  if(srv.deleted){
    if(!local){forget(s,kind,id);return}
    if(kind==="aud"){
      // Append-only: a tombstone never removes an audit entry here. The
      // entry stays on this device, marked as the copy it is, so it is
      // neither removed nor sent again; the fact is kept as information.
      bucket(s,"ver",kind)[id]=srv.version;bucket(s,"sh",kind)[id]=hashOf(local);
      addConflict(s,{kind,rid:id,note:"aud-tombstoned",mine:copy(local),theirs:null,resolved:true});
      out.conflict=true;return;
    }
    // Deleted elsewhere, changed here: the change wins and goes back up.
    // A financial record is kept the same way, but its conflict stays
    // unresolved — it counts in no total until the owner reviews it.
    bucket(s,"ver",kind)[id]=srv.version;delete bucket(s,"sh",kind)[id];
    if(FIN_KINDS.has(kind))addConflict(s,{kind,rid:id,note:"fin-deleted-elsewhere",mine:copy(local),theirs:null});
    else addConflict(s,{kind,rid:id,note:"deleted-elsewhere",mine:copy(local),theirs:null,resolved:true});
    out.conflict=true;return;
  }
  const theirs=validFor(kind,id,srv.data);
  if(!theirs){quarantine(s,kind,id,srv.version,srv.data);out.quarantined=true;return}
  if(!local){
    // Deleted here, changed elsewhere: the change comes back to this
    // device. A financial record comes back flagged, not settled: its
    // conflict stays unresolved, so it counts in no total until the
    // owner accepts the copy on screen.
    put(cols,kind,id,copy(theirs));markSynced(s,kind,id,srv.version,theirs);
    if(FIN_KINDS.has(kind))addConflict(s,{kind,rid:id,note:"fin-changed-after-delete",mine:null,theirs});
    else addConflict(s,{kind,rid:id,note:"changed-elsewhere-after-delete",mine:null,theirs,resolved:true});
    out.changed=out.conflict=true;return;
  }
  // A physical print posted in the meantime is not an independent manual
  // deduction. Preserve the authoritative transaction and hold the old
  // copy for review instead of adding the stale delta or first-upload win.
  if((kind==="job"||kind==="spool")&&theirs.printSync&&textOf(local.printSync)!==textOf(theirs.printSync)){
    addConflict(s,{kind,rid:id,note:"print-sync-review",mine:copy(local),theirs});
    put(cols,kind,id,copy(theirs));markSynced(s,kind,id,srv.version,theirs);
    out.changed=out.conflict=true;return;
  }
  // Amounts first: two uses of the same spool both count, even when the
  // two copies happen to show the same amount.
  if(AMOUNT_FIELD[kind]&&startText&&textOf(local)!==startText){
    const merged=mergeAmount(AMOUNT_FIELD[kind],startText,local,theirs);
    if(merged){put(cols,kind,id,merged);markSynced(s,kind,id,srv.version,theirs);out.changed=true;return}
  }
  if(hashOf(local)===hashOf(theirs)){markSynced(s,kind,id,srv.version,theirs);return}
  if(startText&&textOf(local)===startText){put(cols,kind,id,copy(theirs));markSynced(s,kind,id,srv.version,theirs);out.changed=true;return}
  if(s.initial&&recTime(local)>recTime(theirs)){
    // First upload of this device: its copy is newer, so it stays and goes up;
    // the server copy is kept in the conflicts list.
    bucket(s,"ver",kind)[id]=srv.version;
    if(AMOUNT_FIELD[kind])bucket(s,"base",kind)[id]=textOf(theirs);
    addConflict(s,{kind,rid:id,note:"kept-mine",mine:copy(local),theirs});
    out.conflict=true;return;
  }
  addConflict(s,{kind,rid:id,note:"kept-theirs",mine:copy(local),theirs});
  put(cols,kind,id,copy(theirs));markSynced(s,kind,id,srv.version,theirs);
  out.changed=out.conflict=true;
}
/* Apply one push result. Returns {changed, conflict, quarantined}. */
function applyResult(s,cols,op,res){
  const out={changed:false,conflict:false,quarantined:false};
  if(!isRec(res))return out;
  const {kind,id}=op;
  const pend=bucket(s,"pending",kind)[id]||[];
  if(res.status==="financial-hold"){
    const locked=finLockRecord(s,cols,res.lock);
    if(locked)return {changed:true,conflict:true,quarantined:false};
    return out;
  }
  if(res.status==="ok"&&isRec(res.record)){
    if(s.finAwait)delete s.finAwait[kind+":"+id];
    if(op.op==="del"&&res.record.deleted===true){forget(s,kind,id);s.heldOk=(s.heldOk||[]).filter(h=>!(h.kind===kind&&h.id===id));return out} // gone on the server: nothing left to do
    const want=op.op==="put"&&op.baseVersion===0?1:op.baseVersion+1;
    if(res.record.opId!==op.opId||res.record.version!==want)return out; // not this write's answer: stays pending
    if(op.op==="put"){delete bucket(s,"refused",kind)[id];bucket(s,"ver",kind)[id]=want;bucket(s,"sh",kind)[id]=op.h;if(AMOUNT_FIELD[kind])bucket(s,"base",kind)[id]=op.text;delete bucket(s,"pending",kind)[id]}
    else forget(s,kind,id);
    // The order number the server assigned (or re-answered) for this
    // record: stamp it on the live copy. Only svc/job records carry one.
    if(op.op==="put"&&(kind==="job"||kind==="svc")&&Number.isSafeInteger(res.ordNo)&&res.ordNo>=101){
      const rec=find(cols,kind,id);
      if(rec&&rec.ordNo!==res.ordNo){rec.ordNo=res.ordNo;out.changed=true}
    }
    s.heldOk=(s.heldOk||[]).filter(h=>!(h.kind===kind&&h.id===id));
    return out;
  }
  if(res.status==="missing"){forget(s,kind,id);return out} // a put is sent again as a create; a delete has nothing left to do
  // Refused for good (bad shape or size): the server wrote nothing, so the
  // attempt is settled and the record stays as it is on this device, not
  // marked synced; a later change to it goes up as a new attempt.
  if(FIN_KINDS.has(kind)&&["full","invalid"].includes(res.status)){if(!s.finAwait)s.finAwait={};s.finAwait[kind+":"+id]={kind,id};}
  if(res.status==="invalid"){delete bucket(s,"pending",kind)[id];if(op.op==="put")bucket(s,"refused",kind)[id]=op.h;out.refused=true;return out}
  if(res.status!=="conflict"||!isRec(res.record))return out; // paused, full, invalid, unauthorized: stays queued on this device
  // Which copy were this device's current changes made on? If one of its
  // earlier unanswered attempts was written, that attempt; otherwise the
  // last copy the server confirmed.
  let start=s.base[kind]&&s.base[kind][id]||null;
  const applied=isRec(res.applied)?pend.find(p=>p.opId===res.applied.opId):null;
  if(applied)start=applied.text;
  delete bucket(s,"pending",kind)[id];
  if(op.op==="del"&&res.record.deleted){forget(s,kind,id);return out}
  if(s.finAwait)delete s.finAwait[kind+":"+id];
  resolve(s,cols,kind,id,res.record,start,out);
  return out;
}
/* Apply records pulled from the server. Returns {changed:Set(kind),
   touched:[{kind,id}] (records whose copy on this device was replaced or
   removed), conflicts:n, skipped:n}. A record with an attempt still waiting
   for its answer is left for that attempt's conflict, which says whether it
   was written. */
function applyPull(s,cols,records){
  const changed=new Set(),touched=[];let conflicts=0,skipped=0;
  const touch=(kind,id)=>{changed.add(kind);touched.push({kind,id})};
  for(const rec of records){
    if(rec?.kind==="finlock"){const f=finLockRecord(s,cols,rec);if(f){touch(f.kind,f.id);if(f.open)conflicts++}continue}
    if(!isRec(rec)||!KINDS.includes(rec.kind)||typeof rec.id!=="string"||!Number.isSafeInteger(rec.version))continue;
    const {kind,id,version}=rec,ver=bucket(s,"ver",kind),sh=bucket(s,"sh",kind);
    const local=find(cols,kind,id),known=ver[id];
    if(known!==undefined&&version<=known)continue; // nothing new
    const pend=bucket(s,"pending",kind)[id];
    const dirty=local?sh[id]!==hashOf(local):known!==undefined;
    // An attempt still waiting for its answer: the push settles it first,
    // even when this device has since put the record back as it was or
    // deleted it, so its latest wish is not lost to a pulled copy.
    if(pend&&pend.length)continue;
    if(FIN_KINDS.has(kind)){
      const hold=s.finLocks?.[kind+":"+id];
      if(hold?.data?.open)continue;
      // An identical first upload is not a dispute. Otherwise preserve
      // the stale base and let the server atomically create a shared hold.
      if(dirty&&(!rec.deleted&&local&&hashOf(local)===hashOf(rec.data))){if(s.finAwait)delete s.finAwait[kind+":"+id];markSynced(s,kind,id,version,rec.data);continue}
      if(dirty&&(local||known!==undefined)){if(!s.finAwait)s.finAwait={};s.finAwait[kind+":"+id]={kind,id};continue}
    }
    if(rec.deleted){
      if(kind==="aud"){
        // Append-only: a pulled tombstone never removes an audit entry.
        // A held entry is marked at this version with its own hash, so
        // it is neither removed nor sent again; an unheld one is simply
        // forgotten here.
        if(local){ver[id]=version;sh[id]=hashOf(local)}else forget(s,kind,id);
        continue;
      }
      if(!local){forget(s,kind,id);continue}
      if(!dirty){remove(cols,kind,id);forget(s,kind,id);touch(kind,id);continue}
      const out={};resolve(s,cols,kind,id,rec,null,out);if(out.conflict)conflicts++;
      continue;
    }
    if(!validFor(kind,id,rec.data)){quarantine(s,kind,id,version,rec.data);skipped++;continue}
    if(!local){
      if(known!==undefined){
        // Deleted here (delete not sent yet), changed elsewhere: it comes
        // back. A financial record comes back flagged, not settled (see
        // resolve): unresolved, so it counts in no total until the owner
        // accepts the copy on screen.
        if(FIN_KINDS.has(kind)){addConflict(s,{kind,rid:id,note:"fin-changed-after-delete",mine:null,theirs:rec.data});conflicts++}
        else{addConflict(s,{kind,rid:id,note:"changed-elsewhere-after-delete",mine:null,theirs:rec.data,resolved:true});conflicts++}
      }
      put(cols,kind,id,copy(rec.data));markSynced(s,kind,id,version,rec.data);touch(kind,id);continue;
    }
    if(!dirty){put(cols,kind,id,copy(rec.data));markSynced(s,kind,id,version,rec.data);touch(kind,id);continue}
    const out={changed:false,conflict:false};
    resolve(s,cols,kind,id,rec,s.base[kind]&&s.base[kind][id]||null,out);
    if(out.changed)touch(kind,id);
    if(out.conflict)conflicts++;
  }
  if(changed.has("stock")){
    const c=cols.get("stock");
    if(Array.isArray(c)){c.sort((a,b)=>(Number(b&&b.ts)||0)-(Number(a&&a.ts)||0));if(c.length>STOCK_CAP)c.length=STOCK_CAP}
  }
  return {changed,touched,conflicts,skipped};
}
/* Recovery after a save that may have stopped half way (F14). Before it
   saves, the app writes a journal: the state it is about to save, and for
   every record whose sync marks change, the hash of the copy it is saving
   (null when the record is being removed). Then it saves the records and
   the state together and removes the journal. If the journal is still there
   when the app opens, some records may be saved and some not. For each such
   record, the new marks are taken only when the copy on the device is the
   copy that was being saved; otherwise the last durable marks stay, which
   match the copy the device still has. If any record is left behind, the
   older cursor and lists stay too, so the next pull brings it again. A
   pulled or merged amount is therefore never counted twice. */
const MARKS=["ver","sh","base","refused","pending"];
const localHash=(cols,kind,id)=>{const r=find(cols,kind,id);return r?hashOf(r):null};
function journal(durableRaw,target,cols){
  const d=loadState(durableRaw),saved={};
  for(const kind of KINDS){
    const ids=new Set();
    for(const k of MARKS){for(const id of Object.keys(bucket(d,k,kind)))ids.add(id);for(const id of Object.keys(bucket(target,k,kind)))ids.add(id)}
    for(const id of ids){
      if(MARKS.every(k=>textOf(bucket(d,k,kind)[id])===textOf(bucket(target,k,kind)[id])))continue;
      (saved[kind]||(saved[kind]={}))[id]=localHash(cols,kind,id);
    }
  }
  return {state:JSON.parse(textOf(target)),saved};
}
function recover(durableRaw,j,cols){
  const d=loadState(durableRaw);
  if(!isRec(j)||!isRec(j.state)||!isRec(j.saved))return d;
  const t=loadState(j.state);
  let all=true;const missed=new Set();
  for(const kind of KINDS){
    const saved=isRec(j.saved[kind])?j.saved[kind]:{};
    for(const id of Object.keys(saved)){
      if(localHash(cols,kind,id)!==saved[id]){all=false;missed.add(kind+"\u0000"+id);continue} // this record's save did not land
      for(const k of MARKS){const v=bucket(t,k,kind)[id];if(v===undefined)delete bucket(d,k,kind)[id];else bucket(d,k,kind)[id]=v}
    }
  }
  if(all){for(const k of ["cursor","financeProtocol","financeNegotiated","finLocks","finAwait","finIssue","conflicts","quarantine","quarantined","held","heldOk","initial","last","lastOk","paused","usage"])d[k]=t[k]}
  else{
    // Conflicts are kept for every record whose new copy landed, even when
    // other records did not: a landed record is marked synced, so its pull
    // will not raise the conflict again. A record that did not land comes
    // again with the older cursor and raises its own conflict then, so the
    // target's entry for it is left out. One entry per conflict id.
    const byId=new Map();
    for(const c of d.conflicts)if(c&&c.id)byId.set(c.id,c);
    for(const c of t.conflicts){if(!c||!c.id)continue;if(missed.has(c.kind+"\u0000"+c.rid)&&!byId.has(c.id))continue;byId.set(c.id,c)}
    d.conflicts=[...byId.values()].sort((a,b)=>(Number(b.at)||0)-(Number(a.at)||0));
  }
  d.on=t.on;if(t.client)d.client=t.client;
  return d;
}
/* A conflict the user wants undone: put their own copy back on top of the
   current record (it is sent as a normal change). */
function restoreMine(s,cols,conflictId){
  const c=s.conflicts.find(x=>x.id===conflictId);
  if(c?.note==="print-sync-review"||c?.shared)return false;
  if(!c||!isRec(c.mine))return false;
  const data=validFor(c.kind,c.rid,c.mine);if(!data)return false;
  put(cols,c.kind,c.rid,copy(data));
  c.resolved=true;c.restored=Date.now();
  return true;
}
function dismissConflict(s,conflictId){const c=s.conflicts.find(x=>x.id===conflictId);if(!c||c.shared)return false;c.resolved=true;return true}
function dismissAll(s){let n=0;for(const c of s.conflicts)if(!c.resolved&&!c.shared){c.resolved=true;n++}return n}
// The user said yes to the held deletes.
function allowHeld(s){s.heldOk=[...(s.heldOk||[]),...s.held];s.held=[];}
// The user wants the held records back: forget them so the next full pull
// brings them back from the ledger.
function restoreHeld(s){for(const h of s.held)forget(s,h.kind,h.id);s.held=[];s.cursor=0;}
const api={journal,recover,ensureClient,KINDS,FIN_KINDS,finExcluded,finLockRecord,HOLD_DELETES,STOCK_CAP,CONFLICT_CAP,CONFLICT_STOP,MAX_OPS,MAX_BATCH_BYTES,MAX_RECORD_BYTES,utf8Len,hashText,hashOf,emptyState,loadState,diff,markSent,batches,wire,applyResult,applyPull,restoreMine,dismissConflict,dismissAll,allowHeld,restoreHeld,mergeAmount,recTime,validFor,openConflicts};
if(typeof module==="object"&&module.exports)module.exports=api;
root.IncLedger=api;
})(typeof self!=="undefined"?self:globalThis);

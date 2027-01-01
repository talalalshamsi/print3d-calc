/* Owner Edition: pure read models. No storage writes or inferred transactions. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.IncOwnerCore=api})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const cents=v=>Number.isFinite(Number(v))?Math.max(0,Math.round(Number(v)*100)):0;
  const money=v=>v/100;
  const committed=j=>!!j&&["confirmed","design","printing","ready","done"].includes(j.st);
  const committedService=r=>!!r&&r.status==="confirmed"&&r.workflowStage!=="cancelled"&&!r.cancelledAt;
  const visibleServices=(jobs,services)=>{const linked=new Set(jobs.map(j=>j.webId).filter(Boolean));return services.filter(r=>!(r.status==="web-pending"&&linked.has(r.webId)))};
  const canDeletePrint=(j,docs,stockLog)=>!!j&&["new","await","cancel"].includes(j.st)&&!cents(j.paid)&&!j.used&&!(Array.isArray(j.ded)?j.ded.length:j.ded)&&!j.printSync&&!j.webId&&!docs.some(d=>d.job===j.id)&&!stockLog.some(e=>e.job===j.id||e.jobId===j.id);
  function cashSnapshot({jobs=[],services=[],docs=[],stockLog=[],expenses=[],currency,from="0000",to="9999",excludeDocs=null,excludeExpenses=null}){
    const inRange=t=>typeof t==="string"&&t>=from&&t<=to;
    const records=new Map();
    for(const j of jobs)if(j.R&&j.R.cur===currency)records.set("j:"+j.id,{paid:cents(j.paid),received:0});
    for(const r of services)if(!r.cur||r.cur===currency)records.set("s:"+r.id,{paid:cents(r.paid),received:0});
    let receipts=0,purchases=0,spent=0,duplicates=0,orphans=0,uncategorized=0;
    const seen=new Set();
    for(const d of docs){
      // Stage 3 (ledger): a document with an unresolved sync conflict is
      // out of every figure here until the owner settles it — neither
      // copy counts, and it is not a duplicate or an orphan either.
      if(excludeDocs&&d.id&&excludeDocs.has(d.id))continue;
      if(d.kind!=="rcp"||d.void||d.cur!==currency)continue;
      if(d.id&&seen.has(d.id)){duplicates++;continue}if(d.id)seen.add(d.id);
      const a=cents(d.amt),key=d.job?"j:"+d.job:d.svc?"s:"+d.svc:"",r=records.get(key);
      if(r)r.received+=a;else orphans++;
      if(inRange(d.t))receipts+=a;
    }
    // Stock entries preceding currency metadata are deliberately not guessed.
    for(const e of stockLog)if(e.type==="buy"&&inRange(e.t)){if(e.cur===currency)purchases+=cents(e.amt);else if(!e.cur)uncategorized+=cents(e.amt)}
    for(const e of expenses){if(excludeExpenses&&e.id&&excludeExpenses.has(e.id))continue;if(inRange(e.t)){if(e.cur===currency)spent+=cents(e.amt);else if(!e.cur)uncategorized+=cents(e.amt)}}
    let unreceipted=0,overReceipted=0;for(const r of records.values()){unreceipted+=Math.max(0,r.paid-r.received);overReceipted+=Math.max(0,r.received-r.paid)}
    return {receipts:money(receipts),purchases:money(purchases),expenses:money(spent),net:money(receipts-purchases-spent),unreceipted:money(unreceipted),overReceipted:money(overReceipted),uncategorized:money(uncategorized),duplicates,orphans};
  }
  // Optional owner-only local operations journal. Never updates the existing stock,
  // printer integration, payment, or purchase ledger. A divergent backup is rejected.
  const validDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
  function receivablesByDelivery({jobs=[],services=[],currency,today}){
    if(!validDate(today))throw Error("Invalid reference date");
    const cutoff=new Date(today+"T00:00:00Z");cutoff.setUTCDate(cutoff.getUTCDate()+7);
    const through=cutoff.toISOString().slice(0,10), result={overdue:0,next7:0,later:0,unknown:0,total:0,unclassified:0}, seen=new Set();
    const add=(key,cur,total,paid,due)=>{
      if(seen.has(key))return;seen.add(key);
      const rest=Math.max(0,cents(total)-cents(paid));if(!rest)return;
      if(!cur){result.unclassified++;return}if(cur!==currency)return;
      result.total+=rest;result[!validDate(due)?"unknown":due<today?"overdue":due<=through?"next7":"later"]+=rest;
    };
    for(const j of jobs)if(committed(j)&&j.R)add("j:"+j.id,j.R.cur,j.R.total,j.paid,j.due);
    for(const r of visibleServices(jobs,services))if(committedService(r))add("s:"+r.id,r.cur,r.price,r.paid,r.due);
    for(const k of ["overdue","next7","later","unknown","total"])result[k]=money(result[k]);
    return result;
  }
  const opError=()=>{throw Error("سجل التشغيل غير صالح؛ لم تتغير البيانات.")};
  const short=(v,max,required=true)=>{if(typeof v!=="string"||v.length>max||required&&!v.trim())opError();return v.trim()};
  const integer=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)opError();return v};
  function cleanOp(raw){
    if(!raw||typeof raw!=="object"||Array.isArray(raw)||!validDate(raw.date))opError();
    const base={id:short(raw.id,80),type:raw.type,ref:short(raw.ref,80),name:short(raw.name,160),date:raw.date,note:short(raw.note,300,false)};
    if(raw.type==="stock"){const delta=integer(raw.delta,-1000000,1000000);if(!delta||!base.note)opError();return {...base,delta}}
    if(raw.type==="supplier"){if(typeof raw.archived!=="boolean")opError();return {...base,contact:short(raw.contact,120,false),category:short(raw.category,80,false),archived:raw.archived}}
    if(raw.type==="maintenance"){if(!["reading","service"].includes(raw.action))opError();return {...base,action:raw.action,hours:integer(raw.hours,0,100000000),interval:integer(raw.interval,1,1000000)}}
    opError();
  }
  function opsRead(raw){
    if(raw===undefined)raw={v:1,events:[]};
    if(!raw||raw.v!==1||!Array.isArray(raw.events)||raw.events.length>10000)opError();
    const ids=new Set(),stock=new Map(),suppliers=new Map(),maintenance=new Map(),events=[];
    for(const row of raw.events){
      const e=cleanOp(row);if(ids.has(e.id))opError();ids.add(e.id);events.push(e);
      if(e.type==="stock"){
        const qty=(stock.get(e.ref)?.qty||0)+e.delta;if(qty<0||qty>1000000)throw Error("الكمية خارج الرصيد المسموح؛ لم تتغير البيانات.");
        stock.set(e.ref,{ref:e.ref,name:e.name,qty});
      }else if(e.type==="supplier")suppliers.set(e.ref,e);
      else{
        const prev=maintenance.get(e.ref);if(prev&&(e.hours<prev.hours||e.date<prev.date))throw Error("لا يمكن إرجاع عداد الساعات أو تاريخ القراءة للخلف.");
        const last=e.action==="service"?e.hours:prev?.lastService??null;
        maintenance.set(e.ref,{...e,lastService:last,nextService:last===null?null:last+e.interval});
      }
    }
    return {state:{v:1,events},stock:[...stock.values()],suppliers:[...suppliers.values()],maintenance:[...maintenance.values()]};
  }
  function opsAppend(raw,event){const a=opsRead(raw).state;return opsRead({v:1,events:[...a.events,event]}).state}
  function opsMerge(local,incoming){
    const a=opsRead(local).state,b=opsRead(incoming).state,n=Math.min(a.events.length,b.events.length);
    for(let i=0;i<n;i++)if(JSON.stringify(a.events[i])!==JSON.stringify(b.events[i]))throw Error("تعارض سجل التشغيل بين النسختين؛ لم تُستعد البيانات.");
    return a.events.length>=b.events.length?a:b;
  }
  return {committed,committedService,visibleServices,canDeletePrint,cashSnapshot,receivablesByDelivery,opsRead,opsAppend,opsMerge};
});

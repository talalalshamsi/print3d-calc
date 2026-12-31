/* Owner Edition: pure read models. No storage writes or inferred transactions. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.IncOwnerCore=api})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const cents=v=>Number.isFinite(Number(v))?Math.max(0,Math.round(Number(v)*100)):0;
  const money=v=>v/100;
  const committed=j=>!!j&&["confirmed","design","printing","ready","done"].includes(j.st);
  const committedService=r=>!!r&&r.status==="confirmed"&&r.workflowStage!=="cancelled"&&!r.cancelledAt;
  const visibleServices=(jobs,services)=>{const linked=new Set(jobs.map(j=>j.webId).filter(Boolean));return services.filter(r=>!(r.status==="web-pending"&&linked.has(r.webId)))};
  const canDeletePrint=(j,docs,stockLog)=>!!j&&["new","await","cancel"].includes(j.st)&&!cents(j.paid)&&!j.used&&!(Array.isArray(j.ded)?j.ded.length:j.ded)&&!j.printSync&&!j.webId&&!docs.some(d=>d.job===j.id)&&!stockLog.some(e=>e.job===j.id||e.jobId===j.id);
  function cashSnapshot({jobs=[],services=[],docs=[],stockLog=[],expenses=[],currency,from="0000",to="9999"}){
    const inRange=t=>typeof t==="string"&&t>=from&&t<=to;
    const records=new Map();
    for(const j of jobs)if(j.R&&j.R.cur===currency)records.set("j:"+j.id,{paid:cents(j.paid),received:0});
    for(const r of services)if(!r.cur||r.cur===currency)records.set("s:"+r.id,{paid:cents(r.paid),received:0});
    let receipts=0,purchases=0,spent=0,duplicates=0,orphans=0,uncategorized=0;
    const seen=new Set();
    for(const d of docs){
      if(d.kind!=="rcp"||d.void||d.cur!==currency)continue;
      if(d.id&&seen.has(d.id)){duplicates++;continue}if(d.id)seen.add(d.id);
      const a=cents(d.amt),key=d.job?"j:"+d.job:d.svc?"s:"+d.svc:"",r=records.get(key);
      if(r)r.received+=a;else orphans++;
      if(inRange(d.t))receipts+=a;
    }
    // Stock entries preceding currency metadata are deliberately not guessed.
    for(const e of stockLog)if(e.type==="buy"&&inRange(e.t)){if(e.cur===currency)purchases+=cents(e.amt);else if(!e.cur)uncategorized+=cents(e.amt)}
    for(const e of expenses)if(inRange(e.t)){if(e.cur===currency)spent+=cents(e.amt);else if(!e.cur)uncategorized+=cents(e.amt)}
    let unreceipted=0,overReceipted=0;for(const r of records.values()){unreceipted+=Math.max(0,r.paid-r.received);overReceipted+=Math.max(0,r.received-r.paid)}
    return {receipts:money(receipts),purchases:money(purchases),expenses:money(spent),net:money(receipts-purchases-spent),unreceipted:money(unreceipted),overReceipted:money(overReceipted),uncategorized:money(uncategorized),duplicates,orphans};
  }
  return {committed,committedService,visibleServices,canDeletePrint,cashSnapshot};
});

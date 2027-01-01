/* INCIRA PRO: read-only cross-device finance reconciliation (v1).
   Only pseudonymous SHA-256 fingerprints leave a device, never original
   records, names, phones, notes, amounts or tokens. Not encryption. */
(function(root,factory){
  const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.IncFinanceCheck=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const KINDS=["print","service","invoice","receipt","expense","purchase"],MAX=2000,HEX=/^[0-9a-f]{64}$/;
  const fail=()=>{throw Error("invalid finance records")};
  const record=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
  const id=x=>{if(typeof x!=="string"||!x.trim()||x.length>200)fail();return x};
  const scalar=x=>{if(x==null)return null;if(typeof x==="string"&&x.length<=300)return x;if(typeof x==="number"&&Number.isFinite(x))return x;if(typeof x==="boolean")return x;fail()};
  // Missing is intentionally different from zero. Numeric legacy strings
  // normalize to cents if valid; invalid values cannot be silently ignored.
  const cents=x=>{if(x==null||x==="")return null;if(typeof x!=="number"&&(typeof x!=="string"||!/^[-+]?\d+(?:\.\d+)?$/.test(x)))fail();const n=Number(x),v=Math.round(n*100);if(!Number.isSafeInteger(v)||Math.abs(v)>1e14)fail();return v};
  function rows({jobs=[],services=[],docs=[],expenses=[],stockLog=[]}={}){
    for(const a of [jobs,services,docs,expenses,stockLog])if(!Array.isArray(a))fail();
    const out=[],seen=new Set();
    const add=(kind,r,fields)=>{
      if(!record(r))fail();const key=id(r.id),combined=kind+":"+key;if(seen.has(combined)||out.length>=MAX)fail();
      seen.add(combined);out.push({kind,key,value:fields});
    };
    for(const j of jobs){
      if(!record(j)||!record(j.R))fail();
      add("print",j,[scalar(j.st),scalar(j.date),scalar(j.due),scalar(j.R.cur),cents(j.R.total),cents(j.R.totalCost),cents(j.paid)]);
    }
    for(const s of services){
      if(!record(s))fail();
      add("service",s,[scalar(s.status),scalar(s.workflowStage),!!s.cancelledAt,scalar(s.due),scalar(s.cur),cents(s.price),cents(s.cost),cents(s.paid),cents(s.stockCost)]);
    }
    for(const d of docs){
      if(!record(d)||!["inv","rcp"].includes(d.kind))fail();
      add(d.kind==="inv"?"invoice":"receipt",d,[scalar(d.no),scalar(d.job),scalar(d.svc),scalar(d.t),scalar(d.cur),!!d.void,cents(d.total),cents(d.paid),cents(d.amt),cents(d.applied),cents(d.paidDelta),cents(d.vat),cents(d.sub),scalar(d.vatPct),scalar(d.method)]);
    }
    for(const e of expenses){if(!record(e))fail();add("expense",e,[scalar(e.t),scalar(e.cur),cents(e.amt),scalar(e.cat)])}
    for(const e of stockLog){if(!record(e))fail();if(e.type==="buy")add("purchase",e,[scalar(e.t),scalar(e.cur),cents(e.amt),scalar(e.g),scalar(e.spool)])}
    return out;
  }
  const compareKey=(a,b)=>a.kind<b.kind?-1:a.kind>b.kind?1:a.id<b.id?-1:a.id>b.id?1:0;
  async function manifest(data,subtle=globalThis.crypto?.subtle){
    if(!subtle||typeof subtle.digest!=="function")throw Error("secure crypto unavailable");
    const snapshot=rows(data),enc=new TextEncoder();
    const hash=async x=>Array.from(new Uint8Array(await subtle.digest("SHA-256",enc.encode(JSON.stringify(x)))),b=>b.toString(16).padStart(2,"0")).join("");
    const records=[];
    // Bounded batches avoid thousands of simultaneous crypto jobs on mobile.
    for(let i=0;i<snapshot.length;i+=32)records.push(...await Promise.all(snapshot.slice(i,i+32).map(async r=>({kind:r.kind,id:await hash(["incira-finance-check-id-v1",r.kind,r.key]),digest:await hash(["incira-finance-check-record-v1",r.kind,r.key,r.value])}))));
    return {v:1,records:records.sort(compareKey)};
  }
  function validated(x){
    if(!record(x)||Object.keys(x).sort().join(",")!=="records,v"||x.v!==1||!Array.isArray(x.records)||x.records.length>MAX)fail();
    const map=new Map();
    for(const r of x.records){
      if(!record(r)||Object.keys(r).sort().join(",")!=="digest,id,kind"||!KINDS.includes(r.kind)||typeof r.id!=="string"||!HEX.test(r.id)||typeof r.digest!=="string"||!HEX.test(r.digest))fail();
      const k=r.kind+":"+r.id;if(map.has(k))fail();map.set(k,r);
    }
    return map;
  }
  function compare(local,remote){
    const a=validated(local),b=validated(remote);
    const byKind=Object.fromEntries(KINDS.map(k=>[k,{same:0,localOnly:0,remoteOnly:0,changed:0}]));
    for(const [k,r] of a){const other=b.get(k);byKind[r.kind][!other?"localOnly":other.digest===r.digest?"same":"changed"]++}
    for(const [k,r] of b)if(!a.has(k))byKind[r.kind].remoteOnly++;
    const total={same:0,localOnly:0,remoteOnly:0,changed:0};
    for(const row of Object.values(byKind))for(const k of Object.keys(total))total[k]+=row[k];
    return {total,byKind};
  }
  return {manifest,compare,MAX,KINDS};
});

"use strict";
// Shared, pure catalog/cart calculation. No storage, network or customer information.
(function(root){
  const nonneg=(v,f=0)=>{const n=Number(v);return Number.isFinite(n)&&n>=0?n:f};
  const cents=v=>Math.round((v+Number.EPSILON)*100)/100;
  function config(c={}){
    const rawTiers=Array.isArray(c.t)?c.t:[];
    return {
      b:nonneg(c.b),m:nonneg(c.m),f:nonneg(c.f),
      round:c.round==null?1:nonneg(c.round,1), // Old published links rounded to whole units.
      r:[nonneg(c.r?.[0]),nonneg(c.r?.[1])],
      t:rawTiers.filter(x=>Array.isArray(x)&&x.length>=2)
        .map(([q,d])=>[nonneg(q),Math.min(90,nonneg(d))])
        .filter(([q,d])=>q>0&&d>0).sort((a,b)=>b[0]-a[0])
    };
  }
  function total(raw,selection,days=null){
    const c=config(raw),notes=[];
    let s=0,n=0,custom=false;
    for(const item of selection){
      const q=Math.min(999,Math.floor(nonneg(item.qty))),unit=nonneg(item.unit);
      s+=q*unit;n+=q;if(q&&item.custom)custom=true;
    }
    if(!n)return {s:0,n:0,custom:false,notes};
    s+=c.b;
    const tier=c.t.find(([q])=>n>=q);
    if(tier){s*=1-tier[1]/100;notes.push(`خصم كمية ${tier[1]}%`)}
    if(c.r[0]>0&&days!=null&&Number.isFinite(days)&&days>=0&&days<=c.r[1]){
      s*=1+c.r[0]/100;notes.push(`استعجال +${c.r[0]}%`);
    }
    if(custom&&c.f){s+=c.f;notes.push("شامل التخصيص")}
    if(c.round>0)s=Math.ceil(s/c.round-1e-9)*c.round;
    s=Math.max(c.m,s);
    const rounded=cents(s);
    if(!Number.isFinite(rounded))return {s:0,n:0,custom:false,notes:["بيانات السعر غير صالحة"]};
    return {s:rounded,n,custom,notes};
  }
  const api=Object.freeze({config,total,cents});
  if(typeof module==="object"&&module.exports)module.exports=api;else root.CatalogPricing=api;
})(globalThis);

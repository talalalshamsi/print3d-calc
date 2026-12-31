/* INCIRA PRO — Smart WhatsApp guard (duplicate-prevention journal, official
   reference separation, preview staleness). Packaged for the browser with the
   same UMD pattern as pro.js; the logic is the independently reviewed
   standalone component kept byte-identical in tests/guard.cjs
   (SHA-256 76b30bc8546bf3d3e2f3a27ce922278aaa73b33699ba4e95219b98aa1999251b,
   29/29 tests in tests/guard.test.cjs). No network, no automatic send. */
"use strict";
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.SmartWAGuard=api;
})(typeof self!=="undefined"?self:this,function(){
'use strict';
// Standalone candidate; no application import, network, or automatic send.
const LEGACY=/^INC-(?:[A-F0-9]{4}-){3}[A-F0-9]{4}$/;
const KEY=/^wa:(?:[A-F0-9]{4}-){3}[A-F0-9]{4}$/;
const STAGES=new Set('received review information quote awaiting deposit depositReceived confirmed design preview production printing quality ready delivered aftercare complete cancelled'.split(' '));
const MAX=500;
function legacyKey(id) {
  const key=String(id||'');
  if(!key)return '';
  let h=14695981039346656037n;
  for(const ch of key)h=BigInt.asUintN(64,(h^BigInt(ch.codePointAt(0)))*1099511628211n);
  return 'INC-'+h.toString(16).toUpperCase().padStart(16,'0').match(/.{4}/g).join('-');
}
const toKey=ref=>LEGACY.test(ref)?'wa:'+ref.slice(4):'';
function orderKeys(order, verifiedPriorIds=[]) {
  if(!order || !Array.isArray(verifiedPriorIds))throw Error('invalid identity');
  // Prior IDs must come from an already verified app conversion/link record.
  return [...new Set([order.webId,order.id,...verifiedPriorIds].filter(v=>typeof v==='string'&&v.trim()).map(v=>toKey(legacyKey(v))))].sort();
}
function customerRef(order, existingWebReceipt=false) {
  if(Number.isSafeInteger(order?.ordNo)&&order.ordNo>=101)return {kind:'order',value:'INC-'+order.ordNo};
  // The existing web-contact flow used the first eight characters of webId/id.
  // Do not create this receipt reference for local-only orders.
  if(existingWebReceipt&&typeof order?.webId==='string'&&order.webId.trim())return {kind:'receipt',value:order.webId.slice(0,8)};
  return {kind:'none',value:''};
}
function referenceLine(ref, lang) {
  if(ref?.kind==='order'&&/^INC-[1-9][0-9]*$/.test(ref.value))return (lang==='en'?'Order number: ':'رقم طلبك: ')+ref.value;
  if(ref?.kind==='receipt'&&typeof ref.value==='string'&&ref.value.length<=8&&ref.value.length>0&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(ref.value))return (lang==='en'?'Request reference: ':'مرجع الاستلام: ')+ref.value;
  return '';
}
function snapshot(ctx) {
  if(!ctx||ctx.allowed!==true||typeof ctx.profile!=='string'||!ctx.profile||!Array.isArray(ctx.options)||!ctx.options.length||!ctx.options.every(s=>STAGES.has(s))||typeof ctx.phone!=='string'||!(/^[1-9][0-9]{7,14}$/).test(ctx.phone)||typeof ctx.name!=='string'||typeof ctx.invoiceNo!=='string'||typeof ctx.financialFingerprint!=='string'||!ctx.financialFingerprint)return null;
  const keys=orderKeys(ctx.order,ctx.verifiedPriorIds||[]);
  if(!keys.length)return null;
  return {keys,profile:ctx.profile,ref:customerRef(ctx.order,ctx.existingWebReceipt===true),phone:ctx.phone,name:ctx.name,invoiceNo:ctx.invoiceNo,options:[...ctx.options],financialFingerprint:ctx.financialFingerprint};
}
const overlap=(a,b)=>a.some(k=>b.includes(k));
function current(before, now) {
  if(!before||!now||!overlap(before.keys,now.keys))return false;
  // Preserve existing stale checks and require current financial/basket fingerprint.
  return ['profile','ref','phone','name','invoiceNo','options','financialFingerprint'].every(k=>JSON.stringify(before[k])===JSON.stringify(now[k]));
}
function validRow(row) {
  return row&&typeof row==='object'&&Array.isArray(row.keys)&&row.keys.length>0&&row.keys.length<=32&&row.keys.every(k=>typeof k==='string'&&KEY.test(k))&&STAGES.has(row.stage)&&['ar','en'].includes(row.lang)&&['opened','confirmed'].includes(row.status)&&Number.isFinite(row.at)&&row.at>=0&&Number.isSafeInteger(row.count)&&row.count>0;
}
function readList(storage,key,legacy) {
  const raw=storage.getItem(key);
  if(raw===null)return [];
  let rows=JSON.parse(raw);
  if(!Array.isArray(rows)||rows.length>MAX)throw Error('invalid history');
  if(legacy)rows=rows.map(r=>({keys:[toKey(r?.ref)],stage:r?.stage,lang:r?.lang,status:r?.status,at:r?.at,count:r?.count}));
  if(!rows.every(validRow))throw Error('invalid history');
  return rows.map(r=>({keys:[...new Set(r.keys)],stage:r.stage,lang:r.lang,status:r.status,at:r.at,count:r.count}));
}
function connected(rows, seed) {
  let keys=[...seed], matches=[];
  for(;;) {
    matches=rows.filter(r=>overlap(r.keys,keys));
    const next=[...new Set([...keys,...matches.flatMap(r=>r.keys)])].sort();
    if(next.length>32)throw Error('identity conflict');
    if(next.length===keys.length)return {keys:next, matches};
    keys=next;
  }
}
function combine(rows,keys,stage) {
  const candidates=rows.filter(r=>r.stage===stage);
  if(!candidates.length)return null;
  // Rows are newest-written first (v2 before v1). Prefer higher attempt count;
  // on a tie keep v2 even if device time rolled backward.
  const latest=[...candidates].sort((a,b)=>b.count-a.count)[0];
  return {...latest,keys,count:Math.max(...candidates.map(r=>r.count))};
}
function journal(storage,profile,clock=Date.now) {
  if(typeof profile!=='string'||!profile)throw Error('invalid profile');
  const suffix=legacyKey(profile), old='incira-smart-wa-v1:'+suffix, key='incira-smart-wa-v2:'+suffix;
  const load=()=>({v2:readList(storage,key,false),v1:readList(storage,old,true)});
  function lookup(keys,stage,rows) {
    const related=connected([...rows.v2,...rows.v1],keys);
    return {...related,prior:combine(related.matches,related.keys,stage)};
  }
  function update(action,before,ctx,stage,lang,repeat=false) {
    const now=snapshot(ctx);
    if(!current(before,now)||now.profile!==profile||!now.options.includes(stage)||!['ar','en'].includes(lang))return {ok:false,reason:'stale'};
    try {
      const rows=load(),{keys,prior}=lookup(now.keys,stage,rows);
      if(action==='opened'&&prior&&repeat!==true)return {ok:false,reason:'duplicate'};
      if(action==='confirmed'&&prior?.status!=='opened')return {ok:false,reason:'no-open'};
      const row={keys,stage,lang:action==='confirmed'?prior.lang:lang,status:action,at:clock(),count:action==='opened'?(prior?.count||0)+1:prior.count};
      if(!validRow(row))throw Error('invalid new history');
      const next=[row,...rows.v2.filter(r=>r.stage!==stage||!overlap(r.keys,keys))].slice(0,MAX);
      const encoded=JSON.stringify(next);
      storage.setItem(key,encoded);
      if(storage.getItem(key)!==encoded)throw Error('history write not verified');
      // The caller may open WhatsApp only after success from recordOpen.
      return {ok:true,status:action};
    } catch {return {ok:false,reason:'storage-or-identity'};}
  }
  return {
    history(ctx,stage){
      const now=snapshot(ctx);
      if(!now||now.profile!==profile||!now.options.includes(stage))return {ok:false,reason:'stale'};
      try{const {prior}=lookup(now.keys,stage,load());return {ok:true,prior:prior?{stage:prior.stage,lang:prior.lang,status:prior.status,at:prior.at,count:prior.count}:null};}
      catch{return {ok:false,reason:'storage-or-identity'};}
    },
    recordOpen:(before,ctx,stage,lang,repeat=false)=>update('opened',before,ctx,stage,lang,repeat),
    confirm:(before,ctx,stage,lang)=>update('confirmed',before,ctx,stage,lang)
  };
}
  return {legacyKey,orderKeys,customerRef,referenceLine,snapshot,current,journal};
});

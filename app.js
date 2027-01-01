"use strict";
{
const APP_VERSION="9.1.1";
const APP_URL="https://talalalshamsi.github.io/print3d-calc/";
const CREDIT="INCIRA PRO · فخامة التفاصيل… تبدأ بهدوء.";
/* ============ constants ============ */
const MAT_DEF=[["PLA",1.24,120],["PETG",1.27,95],["ABS",1.04,90],["ASA",1.07,110],["TPU",1.21,140],["Nylon",1.14,180],["PLA+",1.24,95],["Resin",1.10,160]];
const COLS=["var(--acc)","var(--teal)","var(--ylw)","#8a949a","var(--blu)","var(--pur)","var(--red)"];
const K={old:"p3dcalc_v1",set:"p3dcalc_set_v4",mats:"p3dcalc_mats_v1",prn:"p3dcalc_printers_v1",spl:"p3dcalc_spools_v1",logo:"p3dcalc_logo_v1",draft:"p3dcalc_draft_v1",jobs:"p3dcalc_jobs_v1",log:"p3dcalc_log_v1",shop:"p3dcalc_shop_v1",prod:"p3dcalc_products_v1",exp:"p3dcalc_expenses_v1",inv:"p3dcalc_invoices_v1",pro:"p3dcalc_pro_v1",audit:"p3dcalc_audit_v1"};
const PRO=IncProCore;
const SET_DEF={kwh:"0.38",labRate:"40",fail:"10",flow:"8",cur:"درهم",round:"1",lowG:"300",emptyG:"250",shopName:"",shopLine:"",
  minOrder:"20",targetPH:"8",rushPct:"25",rushDays:"2",q1:"10",d1:"5",q2:"25",d2:"10",q3:"50",d3:"15",lastBackup:0,shopWa:"",customFee:"10",refPct:"10",workHours:"12",vat:"0",trn:"",invPrefix:"INV",invNote:"",shopAddr:"",minMargin:"25",purgeG:"1.5",payInfo:"",license:"",stamp:"",legalName:"INCIRA FOR DESIGN SERVICES",shopCity:"Al Ain",shopEmirate:"Abu Dhabi",shopCountry:"الإمارات"};
const IN_IDS=["kwh","labRate","fail","flow","cur","round","emptyG","shopName","shopLine","minOrder","targetPH","rushPct","rushDays","q1","d1","q2","d2","q3","d3","shopWa","customFee","refPct","workHours","vat","trn","invPrefix","invNote","shopAddr","minMargin","purgeG","payInfo","license","legalName","shopCity","shopEmirate","shopCountry"];
const PRN_DEF=()=>[{id:uid(),name:"Creality SparkX i7",watt:150,price:2500,life:5000,maint:0.2}];
const STATUS=PRO.STATUS;
const NEXT=PRO.NEXT;
const TITLES={home:"الرئيسية",calc:"الحاسبة",ideas:"أفكار الطباعة",orders:"الطلبات",stock:"المصنع والمخزون",finance:"المالية",clients:"العملاء",products:"المنتجات والتسويق",more:"المزيد",settings:"الإعدادات"};
const LOGT={use:"طلب",back:"رجوع للمخزون",fail:"طبعة فشلت",buy:"شراء",adjust:"وزن البكرة",print:"طباعة ناجحة"};

/* ============ helpers ============ */
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d)=>(isFinite(v)?+v:0).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const hm=h=>{const t=Math.round((h||0)*60);return `${Math.floor(t/60)}h ${String(t%60).padStart(2,"0")}m`};
const num=(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def};
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const today=()=>ymd(new Date());
const daysAgo=n=>{const d=new Date();d.setDate(d.getDate()-n);return ymd(d)};
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
/* BEGIN STORAGE SAFETY */
let storageBlocked=false;
const isRecord=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
function readLS(k,f){
  const raw=localStorage.getItem(k);
  if(raw===null)return f; // Only an absent key is a new/default value.
  let v;
  try{v=JSON.parse(raw)}catch(e){throw new Error("تعذر قراءة البيانات المخزنة: "+k)}
  const arrays=[K.mats,K.prn,K.spl,K.jobs,K.log,K.shop,K.prod,K.exp,K.inv,K.audit];
  if(arrays.includes(k)&&(!Array.isArray(v)||!v.every(isRecord)))throw new Error("بنية البيانات المخزنة غير صالحة: "+k);
  if((k===K.mats||k===K.prn)&&!v.length)throw new Error("قائمة مخزنة فارغة بصورة غير متوقعة: "+k);
  if(k===K.jobs&&!v.every(j=>j.id&&isRecord(j.R)))throw new Error("بيانات الطلبات المخزنة غير صالحة");
  if([K.old,K.set,K.draft,K.pro].includes(k)&&!isRecord(v))throw new Error("بنية الإعدادات المخزنة غير صالحة: "+k);
  if(k===K.draft&&(!Array.isArray(v.parts)||!v.parts.every(isRecord)))throw new Error("مسودة الطلب المخزنة غير صالحة");
  if(k===K.logo&&typeof v!=="string")throw new Error("بيانات الشعار المخزنة غير صالحة");
  return v;
}
function writeLS(k,v){
  if(storageBlocked)throw new Error("الحفظ متوقف لحماية البيانات");
  if(typeof ledgerWriteBlocked==="function"&&ledgerWriteBlocked()){ledgerBlockedNotice();return}
  try{localStorage.setItem(k,JSON.stringify(v))}
  catch(e){blockStorage("تعذر حفظ التغيير. لا تعتمد على التغييرات الأخيرة؛ احتفظ ببيانات جهازك قبل إعادة المحاولة.");throw e}
  if(typeof ledgerSoon==="function")ledgerSoon();
  if(typeof ordNoSoon==="function")ordNoSoon();
}
function blockStorage(message){
  storageBlocked=true;
  if($("storageRecovery"))return;
  const panel=document.createElement("section");
  panel.id="storageRecovery";panel.dir="rtl";panel.setAttribute("role","alert");panel.tabIndex=-1;
  panel.style.cssText="position:fixed;inset:0;z-index:99999;background:#fff;color:#172026;overflow:auto;padding:32px;font:16px system-ui;line-height:1.8";
  for(const element of [...document.body.children])element.inert=true;
  const h=document.createElement("h1");h.textContent="توقف الحفظ لحماية بياناتك";
  const p=document.createElement("p");p.textContent=message+" لا تحذف بيانات الموقع ولا تستورد نسخة الآن.";
  const detail=document.createElement("p");detail.textContent="يمكنك تنزيل نسخة خام مما يمكن قراءته من التخزين المحلي، للاستخدام في الاستعادة الفنية فقط. ليست نسخة احتياطية عادية؛ احفظها على جهازك ولا تشاركها.";
  const status=document.createElement("p");status.setAttribute("role","status");
  const exportButton=document.createElement("button");exportButton.type="button";exportButton.textContent="تنزيل نسخة إنقاذ محلية";exportButton.className="btn2";
  exportButton.onclick=()=>{
    try{
      const data={},unreadable=[];
      for(const key of Object.values(K)){try{data[key]=localStorage.getItem(key)}catch(e){unreadable.push(key)}}
      if(!Object.keys(data).length)throw new Error("storage inaccessible");
      const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify({app:"incira-raw-recovery",data,unreadable})],{type:"application/json"}));a.download="incira-recovery-"+today()+".json";panel.append(a);a.click();
      setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
      status.textContent=unreadable.length?"تم طلب التنزيل؛ بعض المفاتيح تعذر قراءتها.":"تم طلب التنزيل. تحقق من وجود الملف على جهازك.";
    }catch(e){status.textContent="تعذر تنزيل بيانات الإنقاذ. لا تمسح بيانات الموقع."}
  };
  const reload=document.createElement("button");reload.type="button";reload.textContent="إعادة المحاولة";reload.className="btn2";reload.onclick=()=>location.reload();
  panel.append(h,p,detail,exportButton,reload,status);document.body.append(panel);panel.focus();
}
/* END STORAGE SAFETY */
const clone=o=>JSON.parse(JSON.stringify(o));
const daysTo=s=>{if(!s)return null;const [y,m,d]=s.split("-").map(Number);const a=new Date(y,m-1,d),b=new Date();b.setHours(0,0,0,0);return Math.round((a-b)/864e5)};
const gtxt=g=>Math.abs(g)>=1000?fmt(g/1000,2)+" kg":fmt(g,0)+" g";
const money=v=>fmt(v,2)+" "+S.cur;
function openUrl(u){const w=window.open(u,"_blank");if(!w)location.href=u}

/* ============ state ============ */
let S={...SET_DEF}, mats=MAT_DEF.map(m=>({n:m[0],d:m[1],p:m[2]})), printers=[], spools=[], logo="", draft=null, jobs=[], log=[], shop=[], prods=[], exps=[], invs=[], filter="open", pro={users:[],cur:"",tasks:[],acc:[],cust:{},svc:null,policy:null,plan:[]}, audit=[];

function newPart(mat=0){return {id:uid(),name:"",mat,spool:"",w:"",h:"",qty:1,est:{vol:"",infill:"20",shell:"30",supp:"10"}}}
// A new quote starts from the established order defaults, not the last order's pricing.
const QUOTE_DEFAULTS=Object.freeze({labMin:"20",extra:"5",margin:"60"});
function newDraft(){
  const prev=draft||{};
  const printer=printers.find(p=>p.id===prev.printer)||printers[0];
  return {editId:"",name:"",phone:"",due:"",paid:"",custAddr:"",custEmirate:"",printer:printer?.id||"",parts:[newPart()],...QUOTE_DEFAULTS};
}
const matMin=m=>m.min!=null&&m.min!==""?num(m.min):num(S.lowG,300);
const matByName=n=>mats.find(m=>m.n===n);

/* ============ load + migrate ============ */
function load(){
  const old=readLS(K.old,null);
  const ss=readLS(K.set,null);
  if(ss)S={...SET_DEF,...ss};
  else if(old){for(const k of Object.keys(SET_DEF))if(old[k]!=null)S[k]=String(old[k])}
  const m=readLS(K.mats,null); if(Array.isArray(m)&&m.length)mats=m;
  else if(old&&old.spool!=null){const i=+old.mat||0,p=parseFloat(old.spool),kg=parseFloat(old.spoolKg)||1;if(mats[i]&&isFinite(p))mats[i].p=+(p/kg).toFixed(2)}
  printers=readLS(K.prn,null);
  if(!Array.isArray(printers)||!printers.length){
    printers=PRN_DEF();
    if(old)Object.assign(printers[0],{watt:num(old.watt,150),price:num(old.pPrice,2500),life:num(old.life,5000)||5000,maint:num(old.maint,0.2)});
  }
  spools=readLS(K.spl,[]); if(!Array.isArray(spools))spools=[];
  spools.forEach(s=>{if(s.empty==null)s.empty=num(S.emptyG,250);s.left=num(s.left);s.size=num(s.size,1000)||1000});
  logo=readLS(K.logo,"")||"";
  jobs=readLS(K.jobs,[]); if(!Array.isArray(jobs))jobs=[];
  jobs.forEach(migrateJob);
  log=readLS(K.log,[]); if(!Array.isArray(log))log=[];
  shop=readLS(K.shop,[]); if(!Array.isArray(shop))shop=[];
  prods=readLS(K.prod,[]); if(!Array.isArray(prods))prods=[];
  exps=readLS(K.exp,[]); if(!Array.isArray(exps))exps=[];
  invs=readLS(K.inv,[]); if(!Array.isArray(invs))invs=[];
  // Historical financial records keep the currency captured when issued.
  // Only legacy rows that predate the currency field inherit the shop currency.
  exps.forEach(e=>{if(e&&!e.cur)e.cur=S.cur});
  invs.forEach(d=>{if(d&&!d.cur)d.cur=S.cur});
  pro={users:[],cur:"",tasks:[],acc:[],...readLS(K.pro,{})};if(!Array.isArray(pro.users))pro.users=[];if(!Array.isArray(pro.tasks))pro.tasks=[];if(!Array.isArray(pro.acc))pro.acc=[];if(!isRecord(pro.cust))pro.cust={};if(!Array.isArray(pro.plan))pro.plan=[];
  audit=readLS(K.audit,[]);
  for(const jb of jobs){if(jb.R&&!jb.R.bd&&jb.d){const c=compute(jb.d);jb.R.bd=c.parts.map(p=>[p[0],+p[1].toFixed(3)]);jb.R.kwh=+c.kwh.toFixed(3);jb.R.pid=c.pid;jb.R.est=1}}
  draft=readLS(K.draft,null);
  if(!draft||!Array.isArray(draft.parts)){
    draft=newDraft();
    if(old){const p=draft.parts[0];p.mat=+old.mat||0;p.w=old.weight??"";p.h=old.hours??"";p.qty=+old.qty||1;
      p.est={vol:old.vol??"",infill:old.infill??"20",shell:old.shell??"30",supp:old.supp??"10"};
      draft.labMin=old.labMin??draft.labMin;draft.extra=old.extra??draft.extra;draft.margin=old.margin??draft.margin}
  }
  if(!draft.parts.length)draft.parts=[newPart()];
  if(draft.paid==null)draft.paid="";
  if(!printers.some(p=>p.id===draft.printer))draft.printer=printers[0].id;
}
function migrateJob(j){
  if(!j||!j.R)return;
  j.R.cur=S.cur;   // one shop currency for every order (V8.5.2): the label follows the settings, amounts are never converted
  if(j.R.total==null){ // v1–v3 job: price/cost were per piece
    const R=j.R,q=R.q||1;
    j.R={total:R.price*q,totalCost:R.cost*q,w:R.w*q,h:R.h*q,q,cur:R.cur,mat:R.mat,items:[{name:"",mat:R.mat,q,w:R.w,h:R.h}]};
    const i=j.inputs||{}, mi=Math.max(0,mats.findIndex(m=>m.n===R.mat));
    j.d={editId:j.id,name:j.name,phone:"",due:"",paid:"",printer:"",labMin:i.labMin??"20",extra:i.extra??"5",margin:i.margin??"60",
      parts:[{id:uid(),name:"",mat:mi,spool:"",w:String(+R.w.toFixed(1)),h:String(+R.h.toFixed(2)),qty:q,est:{vol:"",infill:"20",shell:"30",supp:"10"}}]};
    delete j.inputs;
  }
  j.st=j.st||"new";
  if(j.paid==null)j.paid=j.st==="done"?j.R.total:0;   // v4 had no payments: delivered = paid
}
function saveAll(){
  try{persistEntries([[K.set,S],[K.mats,mats],[K.prn,printers],[K.spl,spools],[K.draft,draft],[K.jobs,jobs],[K.log,log],[K.shop,shop],[K.prod,prods],[K.exp,exps],[K.inv,invs]])}
  catch(e){blockStorage("تعذر حفظ البيانات المحلية.");throw e}
}
const saveDraft=()=>writeLS(K.draft,draft);
const saveJobs=()=>writeLS(K.jobs,jobs);
const saveStock=()=>{
  try{persistEntries([[K.spl,spools],[K.log,log]])}
  catch(e){blockStorage("تعذر حفظ المخزون وسجله.");throw e}
};
function addLog(e){log.unshift({id:uid(),t:today(),ts:Date.now(),...e});if(log.length>1500)log.length=1500}

/* ============ calculation ============ */
function estimate(part){
  const m=mats[part.mat]||mats[0], e=part.est||{};
  const sh=Math.min(num(e.shell),100)/100, inf=Math.min(num(e.infill),100)/100;
  const vol=num(e.vol)*(sh+(1-sh)*inf)*(1+num(e.supp)/100);         // cm³ of plastic
  const flow=num(S.flow,8)||8;
  return {w:vol*m.d,h:vol*1000/flow/3600*1.25};                         // +25% travel/overhead
}
function compute(d=draft,raw=false){
  const pr=printers.find(p=>p.id===d.printer)||printers[0];
  let fil=0,hours=0,grams=0,q=0;const items=[];
  for(const p of d.parts){
    const m=mats[p.mat]||mats[0], qty=Math.max(1,Math.round(num(p.qty,1))||1), w=num(p.w), h=num(p.h);
    fil+=w/1000*partPPK(p,m)*qty; hours+=h*qty; grams+=w*qty; q+=qty;
    items.push({name:String(p.name||"").trim(),mat:m.n,q:qty,w,h,...(p.color?{color:p.color}:{})});
  }
  const pg=purgeOf(d);                                                 // colour-change waste (spec §3)
  if(pg>0){const p0=d.parts[0]||{},m0=mats[p0.mat]||mats[0];fil+=pg/1000*partPPK(p0,m0);grams+=pg}
  const elec=num(pr.watt)/1000*hours*num(S.kwh);
  const dep=(num(pr.life)>0?num(pr.price)/num(pr.life):0)*hours, mnt=num(pr.maint)*hours;
  const lab=num(d.labMin)/60*num(S.labRate);
  const f=Math.min(num(S.fail),90);
  const failC=(fil+elec+dep+mnt)*f/(100-f);                             // reprints spread over good parts
  const parts=[["الفلامنت",fil],["الكهرباء",elec],["استهلاك الطابعة",dep],["الصيانة",mnt],["هامش الفشل",failC],["التجهيز والتشطيب",lab],["إضافات",num(d.extra)]];
  const cost=parts.reduce((a,p)=>a+p[1],0);
  let total=cost*(1+num(d.margin)/100);
  const adj=[];
  if(raw)return {total,totalCost:cost,w:grams,h:hours,q,parts,adj,rush:false};
  const tiers=[[S.q1,S.d1],[S.q2,S.d2],[S.q3,S.d3]].map(([a,b])=>[num(a),Math.min(num(b),90)]).filter(([a,b])=>a>0&&b>0).sort((x,y)=>y[0]-x[0]);
  const tier=tiers.find(([a])=>q>=a);
  if(tier){const v=total*tier[1]/100;total-=v;adj.push([`خصم كمية ${tier[1]}% (${tier[0]}+ قطعة)`,-v])}
  if(num(d.disc)>0){const p=Math.min(num(d.disc),90),v=total*p/100;total-=v;adj.push([`خصم خاص ${fmt(p,0)}%`,-v])}
  const dd=daysTo(d.due), rush=num(S.rushPct)>0&&!!d.due&&dd!=null&&dd>=0&&dd<=num(S.rushDays);
  if(rush&&!d.noRush){const v=total*num(S.rushPct)/100;total+=v;adj.push([`رسوم استعجال ${fmt(num(S.rushPct),0)}%`,v])}
  if(d.custom&&num(S.customFee)>0){total+=num(S.customFee);adj.push(["تخصيص (اسم أو شعار)",num(S.customFee)])}
  const r=+S.round; if(r>0)total=Math.ceil(total/r-1e-9)*r;
  if(num(S.minOrder)>0&&total<num(S.minOrder)&&(grams>0||hours>0)){adj.push(["رفعناه لأقل سعر للطلب",num(S.minOrder)-total]);total=num(S.minOrder)}
  const matsUsed=[...new Set(items.map(i=>i.mat))].join("، ");
  return {total,totalCost:cost,w:grams,h:hours,q,cur:S.cur,mat:matsUsed,items,parts,printer:pr.name,pid:pr.id,kwh:num(pr.watt)/1000*hours,adj,rush};
}

// Per-spool price override: a chosen spool bought at its own price costs that price per kg.
function partPPK(p,m){
  const list=typeof spools!=="undefined"&&Array.isArray(spools)?spools:[];
  const sp=p&&p.spool&&list.find(s=>s.id===p.spool&&s.mat===m.n);
  return sp&&num(sp.price)>0&&num(sp.size)>0?num(sp.price)/num(sp.size)*1000:m.p;
}
function purgeOf(d){return d&&d.purge!=null&&d.purge!==""?num(d.purge):0}

/* BEGIN ORDER PRICE SAFETY */
// Compare calculation inputs, not contact details, payments, current settings or clock.
function pricingSignature(d){
  if(!d||!Array.isArray(d.parts))return null;
  const printer=printers.find(p=>p.id===d.printer)||printers[0];
  const sig=[printer?.id||"",num(d.labMin),num(d.extra),num(d.margin),num(d.disc),!!d.custom,!!d.noRush,String(d.due||""),
    d.parts.map(p=>[num(p.mat),num(p.w),num(p.h),Math.max(1,Math.round(num(p.qty,1))||1)])];
  if(purgeOf(d)>0)sig.push(purgeOf(d)); // older orders keep their exact signature
  return JSON.stringify(sig);
}
function stockSignature(d){
  if(!d||!Array.isArray(d.parts))return null;
  const sig=d.parts.map(p=>[num(p.mat),String(p.spool||""),num(p.w),Math.max(1,num(p.qty,1))]);
  if(purgeOf(d)>0)sig.push(purgeOf(d));
  return JSON.stringify(sig);
}
function storedResult(R,d){
  const result=clone(R);
  if(Array.isArray(result.items)&&result.items.length===d.parts.length)
    result.items=result.items.map((item,i)=>({...item,name:String(d.parts[i].name||"").trim()}));
  return result;
}
function quoteState(d=draft){
  const existing=d.editId&&jobs.find(j=>j.id===d.editId);
  const oldSig=existing&&pricingSignature(existing.d);
  const same=!!oldSig&&oldSig===pricingSignature(d);
  if(!existing||!same||d.reprice)return {R:compute(d),existing,preserved:false,same};
  const R=storedResult(existing.R,d);
  // Use historical cost breakdown where available; never silently substitute current costs.
  R.parts=Array.isArray(R.bd)&&R.bd.length?R.bd:[["التكلفة المحفوظة",num(R.totalCost)]];
  R.adj=Array.isArray(R.adj)?R.adj:[];
  R.rush=false; // Existing price remains frozen as time passes.
  return {R,existing,preserved:true,same};
}
function quoteMoney(R,value){return fmt(value,2)+" "+(R.cur||S.cur)}
function hasPriceChange(old,R){
  return old.cur!==R.cur||Math.abs(num(old.total)-num(R.total))>0.005||
    Math.abs(num(old.totalCost)-num(R.totalCost))>0.005;
}
/* END ORDER PRICE SAFETY */

/* ============ filament need vs stock ============ */
const failBuf=()=>100/(100-Math.min(num(S.fail),90));
function stockByMat(){const s={};for(const x of spools)s[x.mat]=(s[x.mat]||0)+num(x.left);return s}
function needOf(d){const n={};for(const p of (d&&d.parts)||[]){const m=mats[p.mat]||mats[0],g=num(p.w)*Math.max(1,Math.round(num(p.qty,1))||1);if(g>0)n[m.n]=(n[m.n]||0)+g*failBuf()}const pg=purgeOf(d);if(pg>0){const m=mats[(d.parts[0]||{}).mat]||mats[0];n[m.n]=(n[m.n]||0)+pg}return n}
const pending=j=>PRO.isPre(j.st)&&!j.used;
const isOpen=j=>PRO.isOpen(j.st);
function reservedBy(exclId){const r={};for(const j of jobs){if(j.id===exclId||!pending(j))continue;const n=needOf(j.d);for(const k in n)r[k]=(r[k]||0)+n[k]}return r}
function needRows(need,reserved){
  const st=stockByMat(), keys=Object.keys(need);
  if(!keys.length)return {html:"",short:0};
  let short=0;
  const html=keys.map(k=>{
    const has=spools.some(s=>s.mat===k), stock=st[k]||0, res=reserved?reserved[k]||0:0, avail=Math.max(0,stock-res), lack=need[k]-avail;
    let chip;
    if(!has){short++;chip=`<span class="nchip none">ما عندك بكرة ${esc(k)}</span>`}
    else if(lack>0){short++;chip=`<span class="nchip bad">ناقص <b class="num">${gtxt(lack)}</b></span>`}
    else chip=`<span class="nchip good">يكفي · يبقى <b class="num">${gtxt(avail-need[k])}</b></span>`;
    return `<div class="nrow"><b>${esc(k)}</b><span>تحتاج <b class="num">${gtxt(need[k])}</b></span><span>عندك <b class="num">${gtxt(avail)}</b>${res>0?` <small>(بعد حجز <span class="num">${gtxt(res)}</span>)</small>`:""}</span>${chip}</div>`;
  }).join("");
  return {html,short};
}
function renderNeed(){
  const ed=draft.editId&&jobs.find(j=>j.id===draft.editId);
  const need=needOf(draft), box=$("need");
  if(!Object.keys(need).length){box.innerHTML="";return}
  if(ed&&ed.used){box.innerHTML=`<p class="note">فلامنت هالطلب انخصم من المخزون لأنه «${esc(STATUS[ed.st])}».</p>`;return}
  if(!spools.length){box.innerHTML=`<div class="nhead">الفلامنت المطلوب</div>`+Object.entries(need).map(([k,g])=>`<div class="nrow"><b>${esc(k)}</b><span>تحتاج <b class="num">${gtxt(g)}</b></span></div>`).join("")+`<p class="note">أضف بكراتك في <a href="#stock">المخزون</a> عشان أقول لك إذا تكفي.</p>`;return}
  const r=needRows(need,reservedBy(draft.editId));
  box.innerHTML=`<div class="nhead">الفلامنت المطلوب <small>يشمل ${esc(fmt(num(S.fail),0))}% احتياط للفشل</small></div>`+r.html+(r.short?`<p class="note bad">المخزون ما يكفي هالطلب — بينضاف لقائمة المشتريات لما تحفظه.</p>`:"");
}
function renderNeedAll(){
  const need={};for(const j of jobs){if(!pending(j))continue;const n=needOf(j.d);for(const k in n)need[k]=(need[k]||0)+n[k]}
  const card=$("needCard");
  if(!Object.keys(need).length){card.hidden=true;return}
  card.hidden=false;
  const r=needRows(need,null);
  $("needAll").innerHTML=r.html+(!spools.length?`<p class="note">أضف بكراتك في <a href="#stock">المخزون</a> عشان تشوف إذا تكفي.</p>`:"");
  const n=jobs.filter(pending).length;
  $("needSum").textContent=`${n} طلب جديد`+(r.short?` · ${r.short} مادة ناقصة`:"");
}

/* ============ consumption + forecast + shopping ============ */
function usage(days){
  const from=daysAgo(days), u={};let fail=0,used=0;
  for(const e of log){
    if(e.t<from)continue;
    let g=0;
    if(e.type==="use"||e.type==="fail")g=num(e.g);
    else if(e.type==="back")g=-num(e.g);
    else if(e.type==="adjust"&&e.g>0)g=e.g;
    if(!g)continue;
    u[e.mat]=(u[e.mat]||0)+g;
    if(e.type==="fail")fail+=num(e.g);
    if(e.type==="use")used+=num(e.g);
    if(e.type==="back")used-=num(e.g);
  }
  return {u,fail,used:Math.max(0,used)};
}
function forecast(){
  // daily use per material over the last 30 days (or since the first log entry, at least 7 days)
  const first=log.length?log[log.length-1].t:today();
  const age=-daysTo(first)+1, span=Math.max(7,Math.min(30,age||7));
  const {u}=usage(30), st=stockByMat(), out={};
  if(age<3){for(const k in st)out[k]={daily:0,days:Infinity};return out} // not enough history to predict yet
  for(const k of new Set([...Object.keys(st),...Object.keys(u)])){
    const daily=Math.max(0,(u[k]||0)/span);
    out[k]={daily,days:daily>0?(st[k]||0)/daily:Infinity};
  }
  return out;
}
function shopAuto(){
  const st=stockByMat(), fc=forecast(), need={};
  for(const j of jobs){if(!pending(j))continue;const n=needOf(j.d);for(const k in n)need[k]=(need[k]||0)+n[k]}
  const names=new Set([...spools.map(s=>s.mat),...Object.keys(need)]);
  const items=[];
  for(const k of names){
    const m=matByName(k); if(!m)continue;
    const stock=st[k]||0, min=matMin(m), nd=need[k]||0, f=fc[k]||{daily:0,days:Infinity};
    const why=[];
    if(!spools.some(s=>s.mat===k))why.push("ما عندك بكرة منها");
    else{
      if(nd>stock)why.push(`ناقص ${gtxt(nd-stock)} للطلبات`);
      if(stock<min)why.push(`تحت الحد (${gtxt(min)})`);
      if(f.days<=7)why.push(`بتخلص خلال ~${Math.max(0,Math.round(f.days))} أيام`);
    }
    if(!why.length)continue;
    const target=nd+Math.max(min,f.daily*30), buyG=Math.max(target-stock,1);
    items.push({mat:k,why,stock,buyG,n:Math.max(1,Math.ceil(buyG/1000)),urgent:nd>stock||!spools.some(s=>s.mat===k)});
  }
  return items.sort((a,b)=>b.urgent-a.urgent||a.stock-b.stock);
}

/* ============ sheet (bottom dialog) ============ */
let sheetClose=null;
function sheet(title,html,mount){
  if(!$("sheet").hidden)closeSheet();
  $("sheetTitle").textContent=title;$("sheetBody").innerHTML=html;$("sheet").hidden=false;
  sheetClose=null;if(mount)sheetClose=mount($("sheetBody"))||null;
  const f=$("sheetBody").querySelector("input,select");if(f&&matchMedia("(min-width:900px)").matches)f.focus();
}
function closeSheet(){$("sheet").hidden=true;$("sheetBody").innerHTML="";if(typeof sheetClose==="function")sheetClose();sheetClose=null}
$("sheetX").onclick=closeSheet;
$("sheet").addEventListener("click",e=>{if(e.target.id==="sheet")closeSheet()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(!$("sheet").hidden)closeSheet();if(!$("imgModal").hidden)$("imgClose").click()}});
const matSelect=(name,sel)=>`<select name="${name}">${mats.map(m=>`<option${m.n===sel?" selected":""}>${esc(m.n)}</option>`).join("")}</select>`;
const spoolLabel=s=>`${s.mat}${s.color?" · "+s.color:""} · ${gtxt(s.left)}`;

/* ============ calculator UI ============ */
function matOptions(sel,val){sel.innerHTML=mats.map((m,i)=>`<option value="${i}">${esc(m.n)}</option>`).join("");sel.value=String(+val<mats.length?+val:0)}
function spoolOpts(part){
  const m=mats[part.mat]||mats[0], list=spools.filter(s=>s.mat===m.n);
  if(!list.length)return "";
  return `<option value="">تلقائي (الأكثر)</option>`+list.map(s=>`<option value="${esc(s.id)}"${s.id===part.spool?" selected":""}>${esc(s.color||m.n)} · ${esc(gtxt(s.left))}</option>`).join("");
}
function renderParts(){
  const many=draft.parts.length>1;
  $("parts").innerHTML=draft.parts.map((p,i)=>{const so=spoolOpts(p);return `<div class="part" data-pid="${esc(p.id)}">
    <div class="part-h"><span class="no num"${/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(p.color||"")?` style="background:${p.color.slice(0,7)}" title="${esc(p.color)}"`:""}>${i+1}</span><div class="in"><input data-k="name" type="text" value="${esc(p.name)}" placeholder="اسم القطعة (اختياري)" aria-label="اسم القطعة ${i+1}"></div>${many?`<button type="button" class="ib del" data-act="rmPart" aria-label="حذف القطعة"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button>`:""}</div>
    <div class="grid">
      <div><label>المادة <small data-o="mp"></small></label><div class="in"><select data-k="mat" aria-label="مادة القطعة ${i+1}"></select></div></div>
      <div><label>الكمية</label><div class="in"><input data-k="qty" type="number" inputmode="numeric" min="1" step="1" value="${esc(p.qty)}"><span>قطعة</span></div></div>
      <div><label>الوزن للقطعة</label><div class="in"><input data-k="w" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.w)}" placeholder="0"><span>غرام</span></div></div>
      <div><label>الوقت للقطعة</label><div class="in"><input data-k="h" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.h)}" placeholder="0"><span>ساعة</span></div></div>
      ${so?`<div class="full"><label>البكرة <button type="button" class="lnk sm" data-act="scanSpool">مسح QR</button></label><div class="in"><select data-k="spool">${so}</select></div></div>`:""}
    </div>
    <div class="filerow">
      <button type="button" class="filebtn" data-act="file"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>ارفع ملف المجسم <small>STL · 3MF · G-code</small></button>
      ${p.src?`<p class="filei">${srcText(p)}</p>`:""}
    </div>
    <div class="part-f">
      <details${openEst===p.id?" open":""}><summary>ما عندك أرقام السلايسر؟ قدّرها</summary><div class="estbox">
        <div class="grid">
          <div><label>حجم الموديل</label><div class="in"><input data-e="vol" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.est.vol)}" placeholder="0"><span>سم³</span></div></div>
          <div><label>الحشوة</label><div class="in"><input data-e="infill" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(p.est.infill)}"><span>%</span></div></div>
          <div><label>الجدران والقشرة</label><div class="in"><input data-e="shell" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(p.est.shell)}"><span>%</span></div></div>
          <div><label>الدعامات</label><div class="in"><input data-e="supp" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.est.supp)}"><span>%</span></div></div>
        </div>
        <p class="estp" data-o="est"></p>
        <button type="button" class="use" data-act="useEst">استخدم التقدير</button>
      </div></details>
      <button type="button" class="lnk sm" data-act="saveProd">حفظ كمنتج</button>
    </div>
  </div>`}).join("");
  $("parts").querySelectorAll(".part").forEach((el,i)=>{matOptions(el.querySelector('[data-k="mat"]'),draft.parts[i].mat);partInfo(el,draft.parts[i])});
  openEst="";
}
/* ============ model files (STL / 3MF / G-code), read on the device ============ */
let openEst="",filePart=null;
const SHELL_MM=0.85;   // walls ~2 lines + top/bottom layers, averaged over the surface
function srcText(p){
  const s=p.src||{};
  if(s.t==="idea")return `<b>${esc(s.n)}</b>: من أفكار الطباعة (تجربة) — الأرقام تقدير، راجعها قبل حفظ أي طلب`;
  const many=s.ob>1?` · ${fmt(s.ob,0)} قطع في الملف، الأرقام للكل`:"";
  if(s.t==="slicer")return `<b>${esc(s.n)}</b>: الوزن والوقت من السلايسر${s.pl>1?` (${fmt(s.pl,0)} لوحات)`:""}${s.len?"، والوزن محسوب من طول الفلامنت":""}${many}`;
  const z=(s.sz||[]).map(v=>fmt(v,v<10?1:0)).join("×");
  return `<b>${esc(s.n)}</b>: ${z} مم · <span class="num">${esc(p.est.vol)}</span> سم³${many}. الوزن تقدير من حجم المجسم، والأدق ملف مقطّع من السلايسر.`;
}
async function useModelFile(p,f){
  if(!f)return;
  if(f.size>400*1024*1024){toast("الملف أكبر من 400 ميغا");return}
  toast("أقرأ الملف…");
  try{await loadScript("fflate.min.js");await loadScript("model3d.js")}
  catch(e){toast("ما قدرت أحمّل قارئ الملفات. افتح التطبيق مرة وهو متصل بالنت");return}
  let r;
  try{r=await self.Model3D.read(f)}
  catch(e){const m=String(e&&e.message);toast(m==="type"?"ارفع ملف STL أو 3MF أو G-code":m==="nodata"?"الملف ما فيه وزن ولا وقت من السلايسر":m==="ambiguousplates"?"الملف فيه لوحات غير واضحة أو مكررة. صدّرها من السلايسر بأسماء لوحات محددة.":m==="incompleteplates"?"بيانات الوزن أو الوقت لبعض اللوحات ناقصة أو غير متوافقة. صدّر الملف المقطّع مع معلومات جميع اللوحات.":m==="empty"||m==="nomodel"?"ما لقيت مجسم داخل الملف":"ما قدرت أقرأ الملف");return}
  if(!draft.parts.includes(p))return;
  if(!p.name.trim())p.name=f.name.replace(/(\.gcode)?\.[^.]+$/i,"").slice(0,60);
  let note="";
  const t=String((r.types||[])[0]||"").toLowerCase(), mi=t?mats.findIndex(m=>m.n.toLowerCase()===t):-1;
  if(mi>=0&&mi!==+p.mat){p.mat=mi;p.spool="";note=` · المادة ${mats[mi].n}`}
  const m=mats[p.mat]||mats[0];
  const gtx=g=>g<10?+g.toFixed(1):Math.round(g);
  const slots=r.kind==="sliced"&&Array.isArray(r.filaments)?r.filaments.filter(f=>f.g>0):[];
  if(slots.length>1){splitColours(p,f,r,slots);return}
  if(r.kind==="sliced"){
    let g=r.grams;const len=!(g>0)&&r.lengthM>0;
    if(len)g=r.lengthM*Math.PI*0.875*0.875*m.d;               // 1.75 mm filament: metres → cm³ → g
    if(g>0)p.w=String(gtx(g));
    if(r.hours>0)p.h=String(+r.hours.toFixed(2));
    p.src={n:f.name,t:"slicer",pl:r.plates||1,ob:r.objects||0,len:len?1:0};
    toast(`من السلايسر: ${g>0?fmt(g,g<10?1:0)+" g":"بدون وزن"}${r.hours>0?" و"+hm(r.hours):""}${note}`);
  }else{
    if(!(r.volCm3>0.001)){toast("المجسم مو مقفول، ما قدرت أحسب حجمه");return}
    const shell=Math.min(r.volCm3,r.areaCm2*SHELL_MM/10);
    p.est.vol=String(+r.volCm3.toFixed(2));
    p.est.shell=String(Math.max(5,Math.min(100,Math.round(shell/r.volCm3*100))));
    if(r.infill!=null)p.est.infill=String(Math.min(100,r.infill));
    const e=estimate(p);p.w=String(gtx(e.w));p.h=String(+e.h.toFixed(2));
    p.src={n:f.name,t:"mesh",sz:r.size.map(v=>+v.toFixed(1)),ob:r.objects||0};
    openEst=p.id;
    toast(`تقدير من الحجم: ${fmt(e.w,e.w<10?1:0)} g و${hm(e.h)}${note}`);
  }
  saveDraft();renderParts();recalc();
}
// Multicolour 3MF (Creality SparkX i7 with CFS, Orca, Bambu): one part per colour, so each colour
// has its own weight, material and spool. Print time is counted once, on the first colour.
function splitColours(p,f,r,slots){
  const i=draft.parts.indexOf(p);if(i<0)return;
  const qty=p.qty, base=p.name.trim()||f.name.replace(/(\.gcode)?\.[^.]+$/i,"").slice(0,50);
  const parts=slots.map((s,k)=>{
    const t=String(s.type||"").toLowerCase(), mi=Math.max(0,t?mats.findIndex(m=>m.n.toLowerCase()===t):-1);
    const m=mats[mi>=0?mi:0], sp=PRO.nearestSpool(s.color,spools.filter(x=>x.mat===m.n),colorOf);
    return {...newPart(mi>=0?mi:0),name:`${base} · لون ${k+1}`,qty,color:s.color||"",spool:sp?sp.id:"",w:String(s.g<10?+s.g.toFixed(1):Math.round(s.g)),h:k===0&&r.hours>0?String(+r.hours.toFixed(2)):"0",
      src:{n:f.name,t:"slicer",pl:r.plates||1,ob:r.objects||0,len:0,col:s.color||""}};
  });
  draft.parts.splice(i,1,...parts);
  const changes=Math.max(0,num(r.changes));
  if(!(num(draft.purge)>0)&&num(S.purgeG)>0&&changes>0)draft.purge=String(+(changes*num(S.purgeG)).toFixed(1));
  saveDraft();fillTop();renderParts();recalc();
  toast(`ملف ملوّن: ${slots.length} ألوان · ${fmt(r.grams,0)} g · ${hm(r.hours)}. راجع البكرة لكل لون.`);
}
$("modelFile").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0],p=filePart;e.target.value="";filePart=null;if(f&&p)useModelFile(p,f)});
$("parts").addEventListener("dragover",e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes("Files")){e.preventDefault();e.dataTransfer.dropEffect="copy"}});
$("parts").addEventListener("drop",e=>{
  const f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];if(!f)return;e.preventDefault();
  const [,p]=partOf(e.target);useModelFile(p||draft.parts[draft.parts.length-1],f);
});
function partInfo(el,p){
  const m=mats[p.mat]||mats[0];
  el.querySelector('[data-o="mp"]').textContent=`${fmt(m.p,0)} ${S.cur}/كغ`;
  const e=estimate(p);
  el.querySelector('[data-o="est"]').innerHTML=num(p.est.vol)>0?`التقدير: <b class="num">${fmt(e.w,0)} g</b> و<b class="num">${hm(e.h)}</b> للقطعة`:"اكتب حجم الموديل من برنامج التصميم.";
}
const partOf=el=>{const box=el.closest(".part");return box?[box,draft.parts.find(p=>p.id===box.dataset.pid)]:[null,null]};
$("parts").addEventListener("input",e=>{
  const [box,p]=partOf(e.target);if(!p)return;
  const k=e.target.dataset.k, ek=e.target.dataset.e;
  if(k==="mat"){p.mat=+e.target.value;p.spool="";saveDraft();renderParts();recalc();return}
  if(k==="spool")return;
  if(k)p[k]=e.target.value;
  if(ek)p.est[ek]=e.target.value;
  partInfo(box,p);saveDraft();recalc();
});
$("parts").addEventListener("input",()=>{ // v8.5.5: clear the persistent save error once a weight or a time exists
  const e=$("jobErr");if(!e||e.hidden)return;
  if(hasPricingInput(draft)||quoteState().preserved)clearJobErr();
});
$("parts").addEventListener("change",e=>{if(e.target.dataset.k==="spool"){const [,p]=partOf(e.target);if(p){p.spool=e.target.value;saveDraft()}}});
$("parts").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act]");if(!b)return;
  const [,p]=partOf(b);if(!p)return;
  if(b.dataset.act==="rmPart"){const i=draft.parts.indexOf(p);draft.parts.splice(i,1);saveDraft();renderParts();recalc();toast("انحذفت القطعة","تراجع",()=>{draft.parts.splice(i,0,p);saveDraft();renderParts();recalc()})}
  if(b.dataset.act==="file"){filePart=p;$("modelFile").click();return}
  if(b.dataset.act==="useEst"){if(!(num(p.est.vol)>0)){toast("اكتب حجم الموديل أول");return}const r=estimate(p);p.w=String(Math.round(r.w));p.h=String(+r.h.toFixed(2));saveDraft();renderParts();recalc();toast("انحط التقدير في الوزن والوقت")}
  if(b.dataset.act==="scanSpool"){scanSheet(s=>{p.mat=Math.max(0,mats.findIndex(m=>m.n===s.mat));p.spool=s.id;saveDraft();renderParts();recalc();toast(`اخترت ${s.mat}${s.color?" "+s.color:""} لهالقطعة`)});return}
  if(b.dataset.act==="saveProd"){
    if(!p.name.trim()||!(num(p.w)>0)){toast("اكتب اسم القطعة ووزنها أول");return}
    const m=mats[p.mat]||mats[0], ex=prods.find(x=>x.name===p.name.trim());
    if(ex)Object.assign(ex,{mat:m.n,w:num(p.w),h:num(p.h)});else prods.push({id:uid(),name:p.name.trim(),mat:m.n,w:num(p.w),h:num(p.h)});
    writeLS(K.prod,prods);renderProds();renderOL();toast(ex?"تحدّث المنتج":"انحفظ في منتجاتي ✓");
  }
});
$("addPart").onclick=()=>{const last=draft.parts[draft.parts.length-1];draft.parts.push(newPart(last?last.mat:0));saveDraft();renderParts();recalc();const ps=$("parts").querySelectorAll(".part");ps[ps.length-1].querySelector('[data-k="name"]').focus()};
$("fromProd").onclick=()=>{
  if(!prods.length){toast("ما عندك منتجات. اكتب قطعة واضغط «حفظ كمنتج» تحتها");return}
  sheet("من منتجاتي",`<div class="in" style="margin-bottom:10px"><input type="search" name="q" placeholder="بحث" aria-label="بحث في المنتجات"></div><ul class="plist" data-o="list"></ul>`,body=>{
    const list=body.querySelector('[data-o="list"]'), q=body.querySelector('[name="q"]');
    const draw=()=>{const s=q.value.trim();list.innerHTML=prods.filter(p=>!s||p.name.includes(s)).map(p=>`<li><button type="button" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><span>${esc(p.mat)} · <span class="num">${esc(fmt(p.w,0))}g · ${esc(hm(p.h))}</span></span></button></li>`).join("")||`<li class="note">ما فيه نتائج</li>`};
    q.addEventListener("input",draw);draw();
    list.addEventListener("click",e=>{const b=e.target.closest("button[data-id]");if(!b)return;const pr=prods.find(x=>x.id===b.dataset.id);if(!pr)return;
      const mi=Math.max(0,mats.findIndex(m=>m.n===pr.mat)), part={...newPart(mi),name:pr.name,w:String(pr.w),h:String(pr.h)};
      const only=draft.parts.length===1&&!draft.parts[0].name&&!num(draft.parts[0].w);
      if(only)draft.parts[0]=part;else draft.parts.push(part);
      saveDraft();renderParts();recalc();closeSheet();toast(`انضاف «${pr.name}» — عدّل الكمية`)});
  });
};

function fillTop(){
  $("jobName").value=draft.name;$("phone").value=draft.phone;$("due").value=draft.due;$("paid").value=draft.paid;
  $("custAddr").value=draft.custAddr||"";$("custEmirate").value=draft.custEmirate||"";
  $("disc").value=draft.disc||"";$("purge").value=draft.purge||"";$("customOn").checked=!!draft.custom;
  $("labMin").value=draft.labMin;$("extra").value=draft.extra;$("margin").value=Math.min(300,num(draft.margin,60));
  $("printer").innerHTML=printers.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
  $("printer").value=draft.printer;$("printerWrap").hidden=printers.length<2;
  const ed=draft.editId&&jobs.some(j=>j.id===draft.editId);
  $("editPill").hidden=!ed;$("save").textContent=ed?"حفظ التعديل":"حفظ الطلب";
  const seen=new Map();for(const j of jobs)if(j.name&&!seen.has(j.name))seen.set(j.name,j.phone||"");
  $("custList").innerHTML=[...seen.keys()].slice(0,60).map(n=>`<option value="${esc(n)}"></option>`).join("");
  updDueWarn();
}
function updDueWarn(){const w=$("dueWarn");if(!w)return;const v=$("due").value;w.hidden=!(v&&v<today())}
for(const id of ["jobName","phone","due","custAddr","custEmirate","printer","labMin","extra","margin","disc","purge"]){
  const key={jobName:"name"}[id]||id;
  $(id).addEventListener("input",()=>{draft[key]=$(id).value;saveDraft();recalc()});
}
$("jobName").addEventListener("change",()=>{ // returning customer: bring back their number
  if(draft.phone)return;const j=jobs.find(x=>x.name===draft.name.trim()&&x.phone);if(j){draft.phone=j.phone;$("phone").value=j.phone;saveDraft();toast("رجّعت رقم الزبون من طلب سابق")}
});
$("customOn").addEventListener("change",()=>{draft.custom=$("customOn").checked;saveDraft();recalc()});
$("rushOn").addEventListener("change",()=>{draft.noRush=!$("rushOn").checked;saveDraft();recalc()});
$("mChips").addEventListener("click",e=>{const b=e.target.closest("button[data-m]");if(!b)return;$("margin").value=b.dataset.m;draft.margin=b.dataset.m;saveDraft();recalc()});
$("payChips").addEventListener("click",e=>{const b=e.target.closest("button[data-p]");if(!b||!allowed("pay","تسجيل دفعة"))return;const j=jobs.find(x=>x.id===draft.editId);if(j){invSheet(j);return}if(b.dataset.p==="0"&&num(draft.paid)>0){if(!confirm("إزالة مبلغ غير محفوظ من المسودة؟ لا يتغير أي طلب محفوظ."))return;draft.paid="";$("paid").value="";saveDraft();recalc();return}toast("احفظ الطلب أولاً، ثم سجّل الدفعة بسند قبض.")});
function startNewOrder(){const prev=clone(draft);draft=newDraft();saveDraft();fillTop();renderParts();recalc();clearJobErr();location.hash="calc";if(hasContent(prev)&&!prev.editId)toast("بديت طلب جديد","رجّع السابق",()=>{draft=prev;saveDraft();fillTop();renderParts();recalc()})}
const SERVICE_FIELDS={event:["نوع المناسبة","الموقع","عدد الضيوف","الثيم"],invite:["نوع الدعوة","المناسبة","الأسماء","التاريخ"],gift:["نوع الهدية","الكمية","التغليف"],design:["نوع التصميم","المقاسات","المتطلبات"],other:["وصف الخدمة"]};
/* Order numbers (V8.12.7, Talal 31 Dec 2026): the server assigns one
   shared sequence to CONFIRMED service orders and print jobs, and the
   record carries it as ordNo. The app only displays it — a record with
   no number yet (draft, or confirmed offline and not yet synced) shows
   nothing, never a placeholder, and the old hex reference stays
   internal. Defined here, with the first surfaces that use it. */
const ordLabel=r=>r&&Number.isSafeInteger(r.ordNo)&&r.ordNo>=101?"INC-"+r.ordNo:"";
/* ============ persistent in-form validation errors (v8.5.5) ============ */
/* A rejected save used to be signalled by the toast alone (~2.4 s, easy to
   miss, no hint which field). These helpers keep a specific message inside
   the form until the input is corrected, and highlight the field(s). */
function showFormErr(body,p){
  const e=body.querySelector("[data-form-err]");if(!e)return;
  for(const f of body.querySelectorAll(".field-err"))f.classList.remove("field-err");
  e.textContent=p.msg;e.hidden=false;
  for(const f of p.fields)if(f)f.classList.add("field-err");
  const first=p.fields.find(f=>f);if(first&&first.scrollIntoView)first.scrollIntoView({block:"nearest"});
}
function clearFormErr(body){
  const e=body.querySelector("[data-form-err]");if(e){e.hidden=true;e.textContent=""}
  for(const f of body.querySelectorAll(".field-err"))f.classList.remove("field-err");
}
/* Service-form fields whose label names a date render as native date
   pickers (type="date"), like «التسليم» already does. Their stored value
   is the picker's ISO yyyy-mm-dd — the same format «التسليم» has always
   stored, and every consumer (summary, quote sheet, CSV) prints service
   field values verbatim, so no conversion is needed anywhere. */
const SERVICE_DATE_LABEL=/تاريخ|موعد/;
const SVC_MONTHS={يناير:1,فبراير:2,مارس:3,أبريل:4,ابريل:4,مايو:5,يونيو:6,يوليو:7,أغسطس:8,اغسطس:8,سبتمبر:9,أكتوبر:10,اكتوبر:10,نوفمبر:11,ديسمبر:12};
const svcIso=(y,m,d)=>{if(!(m>=1&&m<=12&&d>=1&&d<=31))return "";const dt=new Date(y,m-1,d);return dt.getFullYear()===y&&dt.getMonth()===m-1&&dt.getDate()===d?y+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0"):""};
/* Free-text extractor for the service form's «لصق طلب واتساب» box.
   The calculator's paste (pasteSheet) only decodes the structured #P3D
   token inside order-link messages — it cannot read a free-text service
   request — so this small dedicated extractor covers the service form,
   following the spool form's inline extract pattern. Conservative: it
   fills only what it can point at (a labelled line, a UAE phone pattern,
   a recognisable date, a known occasion word) and never touches money
   fields; everything stays editable for the owner before saving. */
function parseServicePaste(text,type){
  const out={fields:{}};
  const t=String(text||"").replace(/[٠-٩]/g,c=>"٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[۰-۹]/g,c=>"۰۱۲۳۴۵۶۷۸۹".indexOf(c));
  if(!t.trim())return out;
  const fields=SERVICE_FIELDS[type]||[];
  const labelled=(...labels)=>{for(const lb of labels){const m=t.match(new RegExp("(?:^|\\n)\\s*"+lb+"\\s*[:：-]\\s*([^\\n]+)"));if(m)return m[1].trim().replace(/\s+/g," ")}return ""};
  const ph=t.replace(/[\s\-()]/g,"").match(/(?:\+?971|0)?5\d{8}/);
  if(ph){let n=ph[0].replace(/^\+/,"");if(n.startsWith("971"))n="0"+n.slice(3);else if(n[0]!=="0")n="0"+n;out.phone=n}
  const name=labelled("الاسم","اسمي","اسم العميل","اسم الزبون");
  if(name)out.name=name.slice(0,120);
  // Dates: ISO, d/m/yyyy, or «d month-name [yyyy]». A تسليم/استلام word
  // just before a date marks it as the delivery date; a تاريخ/موعد word
  // marks the occasion date; remaining dates fill occasion first, then
  // delivery. All output is ISO, ready for the native date inputs.
  const dates=[],pushDate=(iso,idx)=>{if(iso&&!dates.some(x=>x.iso===iso))dates.push({iso,idx})};
  for(const m of t.matchAll(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/g))pushDate(svcIso(+m[1],+m[2],+m[3]),m.index);
  for(const m of t.matchAll(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/g))pushDate(svcIso(+m[3],+m[2],+m[1]),m.index);
  const monthAlt=Object.keys(SVC_MONTHS).join("|"),nowD=new Date(),todayIso=nowD.getFullYear()+"-"+String(nowD.getMonth()+1).padStart(2,"0")+"-"+String(nowD.getDate()).padStart(2,"0");
  for(const m of t.matchAll(new RegExp("(\\d{1,2})\\s+("+monthAlt+")(?:\\s+(20\\d{2}))?","g"))){
    let iso=svcIso(m[3]?+m[3]:nowD.getFullYear(),SVC_MONTHS[m[2]],+m[1]);
    if(iso&&!m[3]&&iso<todayIso)iso=svcIso(nowD.getFullYear()+1,SVC_MONTHS[m[2]],+m[1]);
    pushDate(iso,m.index);
  }
  const dateIdx=fields.findIndex(x=>SERVICE_DATE_LABEL.test(x));
  let dueDate="",fieldDate="";
  for(const d of dates){const before=t.slice(Math.max(0,d.idx-16),d.idx);if(/تسليم|استلام/.test(before)){if(!dueDate)dueDate=d.iso}else if(/تاريخ|موعد/.test(before)){if(!fieldDate)fieldDate=d.iso}}
  for(const d of dates){if(d.iso!==dueDate&&d.iso!==fieldDate){if(dateIdx>=0&&!fieldDate)fieldDate=d.iso;else if(!dueDate)dueDate=d.iso}}
  if(dueDate)out.due=dueDate;
  if(dateIdx>=0&&fieldDate)out.fields[dateIdx]=fieldDate;
  const setF=(lb,val)=>{const i=fields.indexOf(lb);if(i>=0&&val)out.fields[i]=String(val).slice(0,300)};
  const occasion=labelled("المناسبة")||(()=>{for(const [re,val] of [[/مولود|مولودة/,"مولود"],[/زفاف|زواج|عرس|ملكة/,"زواج"],[/خطوبة/,"خطوبة"],[/تخرّج|تخرج/,"تخرج"],[/عيد ميلاد/,"عيد ميلاد"],[/حنّة|حنة/,"حنة"],[/عمرة/,"عمرة"]])if(re.test(t))return val;return ""})();
  if(occasion){setF("المناسبة",occasion);setF("نوع المناسبة",occasion)}
  if(type==="invite"){
    const names=labelled("الأسماء","اسم المولود","اسم المولودة","اسم العروس","اسم العريس","اسم الخريج","اسم الخريجة");
    if(names)setF("الأسماء",names);
    const kind=/فيديو|متحركة/.test(t)?"فيديو":/دعوة\s*صورة|صورة\s*للدعوة|دعوة\s*ثابتة/.test(t)?"صورة":"";
    if(kind)setF("نوع الدعوة",kind);
  }
  if(type==="event"){
    const loc=labelled("الموقع","المكان");if(loc)setF("الموقع",loc);
    const guests=labelled("عدد الضيوف","الضيوف")||(t.match(/(\d+)\s*(?:ضيف|ضيوف|شخص)/)||[])[1];
    if(guests)setF("عدد الضيوف",guests);
    const theme=labelled("الثيم");if(theme)setF("الثيم",theme);
  }
  if(type==="gift"){
    const kind=labelled("نوع الهدية");if(kind)setF("نوع الهدية",kind);
    const qty=labelled("الكمية")||(t.match(/(\d+)\s*(?:قطعة|حبة|هدايا|هدية)/)||[])[1];
    if(qty)setF("الكمية",qty);
    const wrap=labelled("التغليف");if(wrap)setF("التغليف",wrap);
  }
  if(type==="design")for(const lb of ["نوع التصميم","المقاسات","المتطلبات"]){const val=labelled(lb);if(val)setF(lb,val)}
  return out;
}
function openServiceDraft(type,label){
  if(storageBlocked||roleBlocksView("calc")||!Object.hasOwn(SERVICE_FIELDS,type))return;
  const fields=SERVICE_FIELDS[type];
  sheet(label+' — مسودة', '<p class="note">مسودة خدمة محلية، لا تخصم المخزون ولا تصدر فاتورة بعد.</p><label>رسالة العميل من واتساب (للتعبئة التلقائية)<textarea data-paste rows="3" placeholder="الصق رسالة الطلب كاملة هنا ثم اضغط «تعبئة الحقول من النص»"></textarea></label><button class="btn2" type="button" data-paste-fill>تعبئة الحقول من النص</button><p class="note" data-paste-hint role="status" hidden></p><label>اسم العميل<input data-name maxlength="120"></label><label>الهاتف<input data-phone type="tel" maxlength="40"></label><label>عنوان العميل (اختياري)<input data-custaddr maxlength="120"></label><label>إمارة العميل (اختياري)<input data-custemirate maxlength="40"></label><label>التسليم<input data-due type="date"></label>'+fields.map((x,i)=>'<label>'+esc(x)+'<input data-field="'+i+'"'+(SERVICE_DATE_LABEL.test(x)?' type="date"':'')+' maxlength="300"></label>').join("")+'<label>السعر<input data-price type="number" min="0" step="0.01"></label><label>العربون بعد التأكيد (بسند قبض)<input data-paid type="number" min="0" step="0.01" readonly value="0"></label><label>تكلفة الخدمة المباشرة (دون المخزون)<input data-cost type="number" min="0" step="0.01"></label><p class="form-err" data-form-err role="alert" hidden></p><button class="btn2 pri2" type="button" data-save>حفظ المسودة</button>',body=>{
    const v=k=>body.querySelector('[data-'+k+']').value.trim();
    const el=k=>body.querySelector('[data-'+k+']');
    body.querySelector("[data-paste-fill]").onclick=()=>{
      const hint=body.querySelector("[data-paste-hint]");
      const parsed=parseServicePaste(body.querySelector("[data-paste]").value,type);
      const filled=[];
      const put=(elm,val,lb)=>{if(elm&&val&&!elm.value){elm.value=val;filled.push(lb)}};
      put(el("name"),parsed.name,"اسم العميل");
      put(el("phone"),parsed.phone,"الهاتف");
      put(el("due"),parsed.due,"التسليم");
      for(const [i,val] of Object.entries(parsed.fields))put(body.querySelector('[data-field="'+i+'"]'),val,fields[i]);
      hint.hidden=false;
      hint.textContent=filled.length?"تم اقتراح: "+filled.join("، ")+" — راجع كل شيء قبل الحفظ، والباقي عبّه بنفسك.":"ما لقيت بيانات واضحة في النص — عبّ الحقول بنفسك.";
    };
    // Same rejection set as before, but each case names itself and its field(s).
    const problem=()=>{
      const name=v("name"),price=Number(v("price")),paid=Number(v("paid")),cost=Number(v("cost"));
      if(!name)return{msg:"اسم العميل مطلوب — اكتب اسم العميل قبل الحفظ",fields:[el("name")]};
      if(!Number.isFinite(price)||price<0)return{msg:"السعر غير صالح — اكتب سعرًا صحيحًا (صفر أو أكثر)",fields:[el("price")]};
      if(!Number.isFinite(paid)||paid<0)return{msg:"العربون غير صالح — اكتب مبلغًا صحيحًا (صفر أو أكثر)",fields:[el("paid")]};
      if(paid>price)return price<=0?{msg:"العربون أكبر من السعر — اكتب السعر أولًا؛ العربون لا يتجاوز السعر",fields:[el("price"),el("paid")]}:{msg:"العربون أكبر من السعر — خفّض العربون أو ارفع السعر",fields:[el("paid"),el("price")]};
      if(paid>0)return{msg:"سجّل العربون بسند قبض بعد تأكيد الطلب",fields:[el("paid")]};
      if(!Number.isFinite(cost)||cost<0)return{msg:"التكلفة غير صالحة — اكتب تكلفة صحيحة (صفر أو أكثر)",fields:[el("cost")]};
      return null;
    };
    const onInput=()=>{if(!body.querySelector("[data-save]"))return;const e=body.querySelector("[data-form-err]");if(e&&!e.hidden){const p=problem();if(p)showFormErr(body,p);else clearFormErr(body)}};
    body.addEventListener("input",onInput);
    body.querySelector('[data-save]').onclick=()=>{
      if(storageBlocked||roleBlocksView("calc"))return;
      const p=problem();
      if(p){showFormErr(body,p);toast("راجع الاسم والسعر والعربون والتكلفة");return}
      const name=v("name"),price=Number(v("price")),paid=Number(v("paid")),cost=Number(v("cost"));
      const now=Date.now(),record={id:uid(),type,name,phone:v("phone"),custAddr:v("custaddr"),custEmirate:v("custemirate"),due:v("due"),price,paid,cost,cur:S.cur,fields:fields.map((label,i)=>({label,value:body.querySelector('[data-field="'+i+'"]').value.trim()})),created:now,user:pro.cur,workflowStage:"draft",workflowHistory:[{from:"",to:"draft",at:now,reason:""}]};
      const before=clone(pro);
      try{if(!Array.isArray(pro.serviceDrafts))pro.serviceDrafts=[];pro.serviceDrafts.push(record);savePro()}catch(e){pro=before;return}
      closeSheet();openServiceDraftSaved(record,label);
    };
    return ()=>body.removeEventListener("input",onInput);
  });
}
/* Shared confirmation step for service records (manual drafts and quoted
   web requests): the one place that flips a record to "confirmed". The
   drafts list and the post-save sheet both go through here so the
   behaviour (owner record, rollback on storage failure, web-pending
   exclusion) can never drift apart. */
function confirmServiceRecord(record){
  if(!record||record.status==="confirmed"||record.status==="web-pending")return false;
  const before=clone(pro);
  try{const now=Date.now(),from=record.workflowStage||"",depositGate=typeof PRO!=="undefined"&&PRO.serviceGates?PRO.serviceGates(record).deposit:true,to=depositGate&&!(typeof PRO!=="undefined"&&PRO.depositMet?PRO.depositMet(record):Number(record.paid)>0)?"deposit":"confirmed";record.status="confirmed";record.confirmedAt=now;record.clientApprovedAt=now;record.workflowStage=to;record.workflowHistory=[...(Array.isArray(record.workflowHistory)?record.workflowHistory:[]),{from,to,at:now,reason:"اعتماد العميل"}];savePro()}catch(e){pro=before;return false}
  return true;
}
/* Post-save step for a MANUAL service draft: saving used to end with a
   toast alone, so the confirm button (in «مسودات الخدمات») was easy to
   miss. This sheet offers the same confirmation immediately, or keeps
   the record as a draft. Web-pending records never pass through here —
   they still get priced first via openWebQuote. */
function openServiceDraftSaved(record,label){
  if(storageBlocked||roleBlocksView("calc"))return;
  sheet("تم حفظ المسودة",'<p class="note"><b>'+esc(record.name)+'</b> · '+esc(label)+' · '+esc(String(record.price))+'</p><p class="note">المسودة لا تدخل التقارير ولا تصدر فاتورة بعد. «تأكيد الطلب الآن» يحوّلها إلى طلب فعلي فورًا بنفس خطوة التأكيد المعتادة، أو اتركها مسودة وأكّدها لاحقًا من «مسودات الخدمات».</p><button class="btn2 pri2" type="button" data-confirm-now>تأكيد الطلب الآن</button><button class="btn2" type="button" data-keep-draft>تركها مسودة</button>',body=>{
    body.querySelector("[data-confirm-now]").onclick=()=>{
      if(storageBlocked||roleBlocksView("calc"))return;
      const current=(pro.serviceDrafts||[]).find(x=>x.id===record.id&&x.user===pro.cur);
      if(!confirmServiceRecord(current)){toast("تعذر التأكيد — المسودة محفوظة كما هي");return}
      closeSheet();openServiceOrderSummary(record.id);toast("تم تأكيد الطلب ✓");
    };
    body.querySelector("[data-keep-draft]").onclick=()=>{closeSheet();toast("تم حفظ مسودة الخدمة")};
  });
}
// V8.9.0: a website order can be contacted on WhatsApp before anything is
// priced or saved, but only when the stored phone is a full international
// number. Legacy orders whose phone has no country code show «رقم ناقص»
// instead of a dead button.
function intlPhoneDigits(phone){
  const raw=String(phone||"").trim();
  const digits=raw.replace(/[^0-9]/g,"");
  if(raw.startsWith("+")&&digits.length>=7&&digits.length<=15)return digits;
  if(digits.startsWith("00")&&digits.length>=9&&digits.length<=17)return digits.slice(2);
  return null;
}
function webWhatsAppHtml(x,label){
  if(!PRO.smartWAPhone(x.phone,!!x.webId))return '<button type="button" class="btn2" disabled>رقم ناقص</button>';
  return '<button type="button" class="btn2" data-smart-wa="'+esc(x.id)+'">'+esc(label)+'</button>';
}
// Smart WhatsApp is manual only: the composer prepares the text and opens
// WhatsApp itself; sending always happens inside WhatsApp. The duplicate
// journal is per-profile and device-local, guarded by SmartWAGuard
// (whatsapp-guard.js): it stores only internal keys, stage, language,
// status, time and count — never a customer name, phone or message body.
// The only reference a customer can see comes from the guard's
// referenceLine: the official ordLabel/ordNo once assigned, or the
// pre-existing web receipt reference. The journal key is internal and is
// never rendered into any message, list, search or payment request.
// Nothing here edits orders, invoices, the ledger, stock or payments.
function smartWAFingerprint(kind,order,receiptTotal){
  const m=v=>{const n=Number(v);return Number.isFinite(n)?n.toFixed(2):"0.00"};
  if(kind==="job"){
    const items=order.R&&Array.isArray(order.R.items)?order.R.items.map(it=>String(it.name||"")+"x"+String(it.q||"")).join(","):"";
    return ("job|t="+m(order.R?order.R.total:0)+"|p="+m(order.paid)+"|r="+m(receiptTotal)+"|i="+items).slice(0,500);
  }
  const fields=Array.isArray(order.fields)?order.fields.map(f=>String(f.label||"")+"="+String(f.value||"")).join(","):"";
  return ("svc|t="+m(order.price)+"|p="+m(order.paid)+"|r="+m(receiptTotal)+"|i="+fields).slice(0,500);
}
/* V8.12.15 (Talal, 31 Dec 2026: «ابنه»): a device with no named users runs
   with pro.cur "" — the guard refuses an empty profile, so every order was
   refused. The guard gets a fixed internal key in that case; the guard
   itself is unchanged and named profiles keep their own journals. */
const SMART_WA_LOCAL="local-owner";
const smartWAProfileKey=p=>typeof p==="string"&&p?p:SMART_WA_LOCAL;
// The context for one order, or the plain reason it cannot be notified.
const SMART_WA_WHY={
  access:"ما تقدر ترسل إشعار من هذا الحساب أو الجهاز الحين.",
  missing:"ما لقيت هذا الطلب. سكّر الشاشة وافتحه من جديد.",
  converted:"هذا الطلب تحوّل لطلب طباعة. أرسل الإشعار من بطاقته في «الطلبات».",
  phone:"رقم الواتساب ناقص أو غير صحيح. طلبات الموقع لازم رقمها يبدأ بمفتاح الدولة، مثل ‎+971‎.",
  stage:"ما في مرحلة لهذا الطلب يُرسل لها إشعار الحين.",
  prepare:"تعذر تجهيز الإشعار لهذا الطلب. سكّر الشاشة وافتحه من جديد."
};
function smartWAResolve(kind,id,profile){
  if(storageBlocked||pro.cur!==profile||!PRO.canDo(curRole(),"view.orders"))return {why:"access"};
  if(kind==="service"&&roleBlocksView("calc"))return {why:"access"};
  const order=kind==="job"?jobs.find(j=>j.id===id):(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===profile);
  if(!order)return {why:"missing"};
  // A converted website order belongs to the print card, not the old inbox record.
  if(kind==="service"&&order.webId&&jobs.some(j=>j.webId===order.webId))return {why:"converted"};
  const phone=PRO.smartWAPhone(order.phone,kind==="service"&&!!order.webId);
  if(!phone)return {why:"phone"};
  const financial=PRO.canDo(curRole(),"view.invoices");
  const invoice=financial?(kind==="job"?activeInv(order):activeSvcInv(order)):null;
  const receiptTotal=financial?(kind==="job"?rcpSum(order):svcRcpSum(order)):0;
  const options=PRO.smartWAOptions(order,kind,{receiptTotal,canViewPayment:financial});
  if(!options.length)return {why:"stage"};
  // verifiedPriorIds stays empty on purpose: the app keeps no separate
  // verified link record beyond the (id, webId) pair the guard already
  // hashes, so identity is never guessed (guard fails closed instead).
  return {ctx:{order,profile:smartWAProfileKey(profile),allowed:true,options,phone,name:order.name||"",invoiceNo:invoice?.no||"",
    financialFingerprint:smartWAFingerprint(kind,order,receiptTotal),
    existingWebReceipt:!!order.webId,verifiedPriorIds:[]}};
}
function smartWAContext(kind,id,profile){return smartWAResolve(kind,id,profile).ctx||null}
// The reason text when an order cannot be notified (context or guard refused).
function smartWAWhyText(kind,id,profile){
  const r=smartWAResolve(kind,id,profile);
  return SMART_WA_WHY[r.why||(smartWASnapshot(r.ctx)?"":"prepare")]||"";
}
function smartWAGuard(){return typeof SmartWAGuard!=="undefined"?SmartWAGuard:null}
// Every guard call is wrapped: malformed inputs or corrupt storage must
// fail closed (no WhatsApp opening), never throw into the UI.
function smartWASnapshot(ctx){
  const G=smartWAGuard();if(!G||!ctx)return null;
  try{return G.snapshot(ctx)}catch(e){return null}
}
function smartWAJournal(profile){
  const G=smartWAGuard();if(!G)return null;
  try{return G.journal(localStorage,smartWAProfileKey(profile))}catch(e){return null}
}
function smartWAControls(){
  return '<div data-wa-composer><p class="note">راجع الرسالة ثم افتح واتساب. الإرسال من واتساب فقط؛ لا يمكننا التحقق من وصول الرسالة.</p><label>اللغة<select data-wa-lang><option value="ar">العربية</option><option value="en">English</option></select></label><label>نوع الإشعار<select data-wa-stage></select></label><label>معاينة الرسالة<textarea data-stage-message rows="8" maxlength="1500" dir="auto"></textarea></label><p class="note" data-wa-status role="status"></p><p class="note" data-wa-history></p><label class="ck sm" data-wa-repeat-wrap hidden><input type="checkbox" data-wa-repeat><span>أوافق على إعادة فتح الرسالة لهذه المرحلة</span></label><button type="button" class="btn2 pri2" data-stage-send>فتح واتساب</button><button type="button" class="btn2" data-wa-confirm disabled>تأكيد أنني أرسلت الرسالة</button><p class="note">سجل آخر حالة لكل مرحلة على هذا الجهاز فقط (حتى 500 مرحلة). لا يتزامن مع النسخ الاحتياطية أو الأجهزة الأخرى.</p></div>';
}
function smartWAMount(body,kind,id){
  const profile=pro.cur,initial=smartWAContext(kind,id,profile),snap0=smartWASnapshot(initial);
  if(!initial||!snap0){body.innerHTML='<p class="note bad">'+esc(smartWAWhyText(kind,id,profile)||SMART_WA_WHY.prepare)+'</p>';return}
  const G=smartWAGuard(),journal=smartWAJournal(profile);
  const q=s=>body.querySelector(s),lang=q("[data-wa-lang]"),stage=q("[data-wa-stage]"),msg=q("[data-stage-message]"),status=q("[data-wa-status]"),history=q("[data-wa-history]"),repeat=q("[data-wa-repeat]"),repeatWrap=q("[data-wa-repeat-wrap]"),send=q("[data-stage-send]"),confirm=q("[data-wa-confirm]");
  let language="ar";
  function freshCtx(){return smartWAContext(kind,id,profile)}
  function isCurrent(){
    const now=smartWASnapshot(freshCtx());
    if(!now)return false;
    try{return G.current(snap0,now)}catch(e){return false}
  }
  function priorFor(stageKey){
    if(!journal)return {ok:false};
    try{return journal.history(freshCtx(),stageKey)}catch(e){return {ok:false}}
  }
  function renderHistory(){
    const res=priorFor(stage.value);
    if(!res.ok){status.textContent="تعذر قراءة سجل واتساب. لم تُفتح الرسالة لحماية سجل التكرار.";send.disabled=true;confirm.disabled=true;return false}
    const prior=res.prior;
    history.textContent=prior?PRO.smartWALabel(prior.stage,prior.lang)+" · "+(prior.status==="confirmed"?"أكد المستخدم الإرسال":"طُلِب فتح واتساب")+" · "+new Date(prior.at).toLocaleString("ar-AE")+(prior.count>1?" · "+prior.count+" مرات":""):"لا توجد إشعارات مسجلة لهذه المرحلة.";
    repeatWrap.hidden=!prior;repeat.checked=false;
    confirm.disabled=!prior||prior.status!=="opened";
    send.disabled=false;return true;
  }
  function renderMessage(){
    const en=lang.value==="en";language=en?"en":"ar";const previous=stage.value;
    stage.innerHTML=initial.options.map(k=>'<option value="'+esc(k)+'">'+esc(PRO.smartWALabel(k,language))+'</option>').join("");
    stage.value=initial.options.includes(previous)?previous:initial.options[0];
    let refLine="";try{refLine=G.referenceLine(snap0.ref,language)}catch(e){refLine=""}
    msg.value=PRO.smartWAText({name:initial.name,refLine,stage:stage.value,lang:language,invoiceNo:initial.invoiceNo});
    status.textContent="";renderHistory();
  }
  if(!["ar","en"].includes(lang.value))lang.value="ar";
  lang.onchange=renderMessage;stage.onchange=renderMessage;renderMessage();
  send.onclick=()=>{
    const nowCtx=freshCtx();
    if(!smartWASnapshot(nowCtx)||!isCurrent()){status.textContent="تغير الطلب أو الصلاحية — أعد فتح تفاصيل الطلب.";send.disabled=true;confirm.disabled=true;return}
    const key=stage.value,l=lang.value,url=PRO.smartWAUrl(initial.phone,msg.value);
    if(!initial.options.includes(key)||!["ar","en"].includes(l)||!url){status.textContent="راجع نص الرسالة.";return}
    if(!journal){status.textContent="تعذر قراءة سجل واتساب. لم تُفتح الرسالة لحماية سجل التكرار.";return}
    let res;try{res=journal.recordOpen(snap0,nowCtx,key,l,repeat.checked===true)}catch(e){res={ok:false,reason:"storage-or-identity"}}
    if(!res.ok){
      if(res.reason==="duplicate"){status.textContent="سبق تجهيز إشعار هذه المرحلة. اختر إعادة الفتح إذا لزم.";repeatWrap.hidden=false}
      else if(res.reason==="stale"){status.textContent="تغير الطلب أو الصلاحية — أعد فتح تفاصيل الطلب.";send.disabled=true;confirm.disabled=true}
      else status.textContent="تعذر حفظ سجل المحاولة؛ لم تُفتح الرسالة.";
      return;
    }
    // No opener, no referral and no automatic send. WhatsApp may open only
    // after the journal write succeeded and was verified by the guard.
    try{const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.click();status.textContent="طُلِب فتح واتساب. أرسل الرسالة هناك، ثم أكّد الإرسال هنا إن تم."}
    catch(e){status.textContent="تعذر فتح واتساب. لم يتم التحقق من الإرسال."}
    renderHistory();
  };
  confirm.onclick=()=>{
    const nowCtx=freshCtx();
    if(!smartWASnapshot(nowCtx)||!isCurrent()){status.textContent="تغير الطلب أو الصلاحية — أعد فتح تفاصيل الطلب.";confirm.disabled=true;return}
    if(!journal)return;
    let res;try{res=journal.confirm(snap0,nowCtx,stage.value,lang.value)}catch(e){res={ok:false}}
    if(res&&res.ok){renderHistory();status.textContent="سُجّل تأكيدك اليدوي للإرسال؛ حالة الوصول غير معروفة."}
  };
}
function openSmartWA(kind,id,back){
  if(!smartWASnapshot(smartWAContext(kind,id,pro.cur))){toast(smartWAWhyText(kind,id,pro.cur)||SMART_WA_WHY.prepare);return}
  sheet("INCIRA Smart WhatsApp",smartWAControls()+(back?'<button type="button" class="btn2" data-wa-back>العودة للطلب</button>':""),body=>{
    smartWAMount(body,kind,id);
    const go=body.querySelector("[data-wa-back]");if(go&&back)go.onclick=back;
  });
}
function inlineSmartWA(body,id){
  const button=body.querySelector("[data-smart-wa]"),panel=body.querySelector("[data-wa-inline]");
  if(!button||!panel)return;
  // sheetBody is one shared element: delegated click handlers from sheets
  // opened earlier (inbox, services list) stay attached to it. The inline
  // button must stop propagation, or a stale handler would hijack the
  // click, replace this sheet and lose the inputs typed in it.
  button.onclick=e=>{if(e&&e.stopPropagation)e.stopPropagation();if(!panel.hidden)return;panel.hidden=false;panel.innerHTML=smartWAControls();smartWAMount(panel,"service",id)};
}
// V8.9.0: stage key used by the services list filter chips. Web-pending
// orders are «جديد»/«بانتظار تسعير»; a saved quote is still «بانتظار تسعير»
// until confirmed; completed/cancelled are the archive.
function svcStageKey(x){
  const s=PRO.serviceStage(x);
  if(s==="cancelled")return "cancelled";
  if(s==="complete")return "complete";
  if(x.status==="web-pending")return s==="new"?"new":"awaiting";
  if(x.status==="quoted")return "awaiting";
  if(x.status==="confirmed")return "confirmed";
  return "awaiting";
}
let svcFilter={stage:"all",q:"",archive:false};
function svcRowVisible(x){
  const key=svcStageKey(x),archived=key==="complete"||key==="cancelled";
  if(archived&&!svcFilter.archive&&svcFilter.stage==="all"&&!svcFilter.q)return false;
  if(svcFilter.stage!=="all"&&key!==svcFilter.stage)return false;
  if(svcFilter.stage==="all"&&!svcFilter.q&&x.status==="web-pending")return false;
  if(svcFilter.q){
    const hay=[x.name,x.phone,x.webId,x.id,ordLabel(x),x.ordNo||""].filter(Boolean).join(" ").toLowerCase();
    if(!hay.includes(svcFilter.q.toLowerCase()))return false;
  }
  return true;
}
// V8.7.5: the pricing sheet only shows the deposit the customer owes (50%,
// computed, read-only). The amount actually received is recorded from the
// order card when the customer pays, never while pricing.
function webQuoteDepositText(price){
  const p=Number(price);
  const req=Number.isFinite(p)&&p>0?PRO.depositRequired({price:p}):0;
  return 'العربون المطلوب ('+PRO.DEPOSIT_PCT+'%): <b class="num">'+esc(money(req))+'</b> · المستلم يُسجَّل من بطاقة الطلب يوم يدفع العميل.';
}
function openWebQuote(id){
  if(storageBlocked||roleBlocksView("calc"))return;
  const owner=pro.cur, record=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===owner&&x.status==="web-pending");
  if(!record)return;
  sheet("تسعير طلب الموقع",'<p>'+esc(record.name)+' · '+esc(record.phone||"")+'</p><p>'+webWhatsAppHtml(record,"تواصل واتساب")+'</p><div data-wa-inline hidden></div>'+(ordLabel(record)?'<p class="note">رقم الطلب: <span class="num">'+esc(ordLabel(record))+'</span></p>':'<p class="note">مرجع الطلب: <span class="num">'+esc(String(record.webId||record.id).slice(0,8))+'</span></p>')+(record.type==="print3d"?'<p class="note">طلب طباعة ثلاثية: تسعيره بالوزن والوقت في الحاسبة، ويتحول لطلب طباعة بنفس المرجع.</p><button type="button" class="btn2 pri2" data-web-print>تسعير في الحاسبة</button>':"")+record.fields.map(f=>'<p>'+esc(f.label)+': '+esc(f.value)+'</p>').join("")+'<label>السعر الإجمالي<input data-price type="number" min="0" step="0.01" required value="'+(num(record.price)>0?esc(String(record.price)):"")+'"></label><p class="note" data-dep-req>'+webQuoteDepositText(record.price)+'</p><label>التكلفة المباشرة<input data-cost type="number" min="0" step="0.01" required></label><label>موعد التسليم<input data-due type="date" value="'+esc(record.due||"")+'"></label><p class="form-err" data-form-err role="alert" hidden></p><button type="button" class="btn2 pri2" data-save-quote>حفظ التسعير</button>',body=>{
    const v=k=>body.querySelector("[data-"+k+"]").value.trim();
    const el=k=>body.querySelector("[data-"+k+"]");
    inlineSmartWA(body,id);
    const toPrint=body.querySelector("[data-web-print]");if(toPrint)toPrint.onclick=()=>openPrintFromWeb(id);
    // Same rejection set as before, but each case names itself and its field(s).
    const problem=()=>{
      const price=Number(v("price")),cost=Number(v("cost"));
      if(!v("price"))return{msg:"السعر مطلوب — اكتب السعر الإجمالي قبل الحفظ",fields:[el("price")]};
      if(!v("cost"))return{msg:"التكلفة مطلوبة — اكتب التكلفة المباشرة قبل الحفظ",fields:[el("cost")]};
      if(!Number.isFinite(price)||price<0)return{msg:"السعر غير صالح — اكتب سعرًا صحيحًا (صفر أو أكثر)",fields:[el("price")]};
      if(!Number.isFinite(cost)||cost<0)return{msg:"التكلفة غير صالحة — اكتب تكلفة صحيحة (صفر أو أكثر)",fields:[el("cost")]};
      return null;
    };
    const onInput=()=>{if(!body.querySelector("[data-save-quote]"))return;const dr=body.querySelector("[data-dep-req]");if(dr)dr.innerHTML=webQuoteDepositText(v("price"));const e=body.querySelector("[data-form-err]");if(e&&!e.hidden){const p=problem();if(p)showFormErr(body,p);else clearFormErr(body)}};
    body.addEventListener("input",onInput);
    body.querySelector("[data-save-quote]").onclick=()=>{
      if(storageBlocked||roleBlocksView("calc")||pro.cur!==owner)return;
      const current=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===owner&&x.status==="web-pending");
      if(!current)return;
      const price=Number(v("price")),cost=Number(v("cost"));
      const p=problem();
      if(p){showFormErr(body,p);toast("راجع السعر والتكلفة");return}
      const before=clone(pro);
      try{const now=Date.now(),from=current.workflowStage||"new";Object.assign(current,{price,paid:Math.max(0,num(current.paid)),cost,due:v("due"),status:"quoted",quotedAt:now,workflowStage:"quote",workflowHistory:[...(Array.isArray(current.workflowHistory)?current.workflowHistory:[]),{from,to:"quote",at:now,reason:"حفظ عرض السعر"}]});savePro()}catch(e){pro=before;return}
      closeSheet();openServiceDrafts();
    };
    return ()=>body.removeEventListener("input",onInput);
  });
}
function completeServiceOrder(id,owner,usage){
  if(storageBlocked||roleBlocksView("calc")||pro.cur!==owner||!allowed("edit.stock","صرف مخزون الطلب"))return false;
  // Re-read the shared state before deducting so a second open tab cannot
  // overwrite a completion that another tab has already saved.
  let storageSnapshot=null;
  if(typeof localStorage!=="undefined"&&typeof K!=="undefined"){
    storageSnapshot=localStorage.getItem(K.pro);
    if(storageSnapshot){
      try{const latest=JSON.parse(storageSnapshot);if(isRecord(latest)&&Array.isArray(latest.acc)&&Array.isArray(latest.serviceDrafts))pro=latest}catch{return false}
    }
  }
  const r=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===owner&&x.status==="confirmed");
  if(!r||r.fulfilledAt||(r.workflowStage&&PRO.serviceStage(r)!=="production")||!Array.isArray(usage)||!Array.isArray(pro.acc)||!Number.isFinite(r.cost)||r.cost<0)return false;
  const seen=new Set(),lines=[];
  for(const u of usage){
    const a=pro.acc.find(x=>x.id===u.id),q=Number(u.qty);
    if(!a||seen.has(u.id)||!Number.isFinite(q)||q<=0||!Number.isFinite(a.qty)||q>a.qty||!Number.isFinite(a.price)||a.price<0)return false;
    seen.add(u.id);lines.push({id:a.id,name:a.name,unit:a.unit,qty:q,unitCost:a.price});
  }
  const cost=lines.reduce((n,x)=>n+x.qty*x.unitCost,0);
  if(!Number.isFinite(cost))return false;
  const before=clone(pro);
  try{for(const l of lines)pro.acc.find(x=>x.id===l.id).qty-=l.qty;
    const now=Date.now();Object.assign(r,{fulfilledAt:now,qualityAt:now,workflowStage:"quality",stockUsage:lines,stockCost:Math.round(cost*100)/100,workflowHistory:[...(Array.isArray(r.workflowHistory)?r.workflowHistory:[]),{from:"production",to:"quality",at:now,reason:"إكمال التنفيذ وصرف المخزون"}]});
    if(storageSnapshot!==null&&localStorage.getItem(K.pro)!==storageSnapshot){pro=before;return false}
    savePro();
  }catch(e){pro=before;return false}
  return true;
}
function openServiceFulfillment(id){
  if(storageBlocked||roleBlocksView("calc")||!allowed("edit.stock","صرف مخزون الطلب"))return;
  const owner=pro.cur,r=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===owner&&x.status==="confirmed");
  if(!r||r.fulfilledAt)return;
  const items=(pro.acc||[]).filter(a=>Number.isFinite(a.qty)&&a.qty>0);
  sheet("إكمال الطلب وصرف المخزون",'<p class="note">أدخل الكمية المستهلكة فعلياً فقط. التكلفة تضاف إلى التكلفة المباشرة السابقة.</p>'+items.map(a=>'<label>'+esc(a.name)+' · '+esc(String(a.qty))+' '+esc(a.unit||"")+'<input type="number" min="0" step="any" value="0" data-use="'+esc(a.id)+'"></label>').join("")+'<label><input type="checkbox" data-confirm-usage>أؤكد الكميات وعدم احتساب التكلفة سابقاً</label><button type="button" class="btn2 pri2" data-finish>إكمال وصرف</button>',body=>{
    body.querySelector("[data-finish]").onclick=()=>{
      if(!body.querySelector("[data-confirm-usage]").checked)return;
      const usage=[];
      for(const el of body.querySelectorAll("[data-use]")){const qty=Number(el.value);if(!Number.isFinite(qty)||qty<0){toast("كمية غير صالحة");return}if(qty>0)usage.push({id:el.dataset.use,qty})}
      if(!completeServiceOrder(id,owner,usage)){toast("تعذر الإكمال؛ راجع الكميات والصلاحيات");return}
      closeSheet();renderAcc();renderTips();refreshAll();openServiceOrderSummary(id);
    };
  });
}
function openServiceOrderSummary(id){
  if(storageBlocked||roleBlocksView("calc"))return;
  const record=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===pro.cur&&x.status==="confirmed");
  if(!record)return;
  const money=n=>Number(n).toFixed(2)+" "+S.cur,stage=PRO.serviceStage(record)||"confirmed",stageLabel=PRO.SERVICE_STAGES[stage]||"معتمد";
  const docs=svcDocs(record), sinv=activeSvcInv(record), unrec=Math.max(0,num(record.paid)-svcRcpSum(record)), srest=svcRestOf(record);
  const defAmt=unrec>0.005?unrec:srest;
  let docsHtml='<h3>الفواتير وسندات القبض</h3>'+(!canFin("view.invoices")?'<p class="note">عرض المستندات المالية يحتاج صلاحية «المالية» أو المالك.</p>':docs.length?'<ul class="clist docs">'+docs.map(d=>docRow(d,false)).join("")+'</ul>':'<p class="note">ما فيه فواتير لهالطلب للحين.</p>')
    +(sinv||!canFin("issue.invoice")?"":'<button type="button" class="btn2 pri2 full" data-svc-inv>إصدار فاتورة · '+esc(money(record.price))+'</button>')
    +((defAmt>0.005||unrec>0.005)&&canFin("pay")?'<p class="note">'+(unrec>0.005?'فيه <b class="num">'+esc(fmt(unrec,2))+'</b> مدفوعة بدون سند.':'الباقي على الزبون <b class="num">'+esc(fmt(srest,2))+'</b>.')+' السند يحدّث المدفوع في الطلب.</p><div class="grid"><div><label>المبلغ</label><div class="in"><input data-svc-amt type="number" inputmode="decimal" min="0" step="any" value="'+esc(+defAmt.toFixed(2))+'"><span>'+esc(S.cur)+'</span></div></div><div><label>طريقة الدفع</label><div class="in"><select data-svc-pm>'+PAYM.map(p=>'<option>'+p+'</option>').join("")+'</select></div></div></div><button type="button" class="btn2 full" data-svc-rcp>إصدار سند قبض</button>':"");
  const gates=PRO.serviceGates(record);
  const depReq=PRO.depositRequired(record),depLeft=Math.max(0,depReq-num(record.paid));
  const gateNote=stage==="deposit"&&gates.deposit?'<p class="note bad">سجّل العربون ('+PRO.DEPOSIT_PCT+'%'+(depLeft>0.005?'، الباقي منه '+esc(money(depLeft)):'')+') لينتقل الطلب تلقائيًا إلى «معتمد».</p>':stage==="confirmed"&&gates.deposit&&!PRO.depositMet(record)?'<p class="note bad">سجّل العربون ('+PRO.DEPOSIT_PCT+'%'+(depLeft>0.005?'، الباقي منه '+esc(money(depLeft)):'')+') قبل بدء التصميم.</p>':stage==="design"&&gates.preview&&!record.previewApprovedAt?'<p class="note bad">اعتماد المعاينة مطلوب قبل التنفيذ.</p>':stage==="ready"&&gates.fullPay&&num(record.paid)+0.005<num(record.price)?'<p class="note bad">حصّل الرصيد كاملًا قبل التسليم.</p>':"";
  // The owner alone may explicitly waive an otherwise mandatory gate for this order.
  const canEditGates=PRO.canDo(curRole(),"edit.service.gates");
  const gatesHtml=['complete','cancelled'].includes(stage)?"":'<h3>شروط هذا الطلب</h3><p class="note">كل الشروط إلزامية افتراضيًا. المالك فقط يقدر يستثني شرطًا لهذا الطلب، ويُسجّل التغيير. اعتماد العميل يبقى مطلوبًا.</p>'+Object.entries(PRO.SERVICE_GATES).map(([k,label])=>'<label class="ck sm gate"><input type="checkbox" data-svc-gate="'+k+'"'+(gates[k]?' checked':'')+(canEditGates?'':' disabled')+'><span>'+esc(label)+'</span></label>').join("");
  const flowButtons=stage==="deposit"&&!gates.deposit?'<button type="button" class="btn2 pri2" data-svc-next="confirmed">اعتماد الطلب</button>':stage==="confirmed"?'<button type="button" class="btn2 pri2" data-svc-next="design">بدء التصميم</button>':stage==="design"?'<button type="button" class="btn2" data-svc-preview>تسجيل معاينة</button><button type="button" class="btn2" data-svc-preview-ok>اعتماد المعاينة</button><button type="button" class="btn2 pri2" data-svc-next="production">بدء التنفيذ</button>':stage==="production"?'<button type="button" class="btn2 pri2" data-fulfill>إكمال التنفيذ وصرف المخزون</button>':stage==="quality"?'<button type="button" class="btn2 pri2" data-svc-next="ready">اجتاز فحص الجودة</button>':stage==="ready"?'<button type="button" class="btn2 pri2" data-svc-next="delivered">تأكيد التسليم</button>':stage==="delivered"?'<button type="button" class="btn2 pri2" data-svc-next="complete">إغلاق الطلب</button><button type="button" class="btn2" data-svc-next="aftercare">فتح معالجة بعد التسليم</button>':stage==="aftercare"?'<button type="button" class="btn2 pri2" data-svc-next="complete">إغلاق المعالجة</button>':"";
  const previews=Array.isArray(record.previews)&&record.previews.length?'<p>المعاينات: '+record.previews.map(p=>'#'+p.no+(p.approved?' ✓':'')).join(' · ')+'</p>':"";
  const history=Array.isArray(record.workflowHistory)&&record.workflowHistory.length?'<h3>سجل المراحل</h3><ul class="clist">'+record.workflowHistory.slice().reverse().map(h=>'<li><b>'+esc(PRO.SERVICE_STAGES[h.to]||h.to)+'</b> · '+esc(new Date(h.at).toLocaleString("ar-AE"))+(h.reason?' · '+esc(h.reason):'')+(h.by?' · '+esc(h.by):'')+'</li>').join('')+'</ul>':"";
  // V8.7.2 styling security deposit (تأمين): 200 by default, held apart from price/paid, never revenue.
  const dep=record.type==="event"?PRO.securityDeposit(record):null;
  const depHtml=!dep||(stage==="cancelled"&&dep.state==="none")?"":'<h3>التأمين (قابل للاسترداد)</h3>'+(dep.state==="none"?'<p class="note">التأمين منفصل عن قيمة الطلب ولا يُحسب دخلًا.</p>'+(stage==="cancelled"?"":'<p>المبلغ ثابت: <b class="num">'+esc(money(PRO.SECURITY_DEPOSIT_DEFAULT))+'</b></p><button type="button" class="btn2" data-dep="collect">تسجيل استلام التأمين</button>'+(canEditGates?'<div class="grid"><div class="full"><label>سبب الإعفاء</label><input data-dep-waive-reason type="text" maxlength="200"></div></div><button type="button" class="btn2 warn" data-dep="waive">إعفاء من التأمين (المالك)</button>':''))
    :dep.state==="held"?'<p>مستلم: <b class="num">'+esc(money(dep.amount))+'</b> · بانتظار رجوع الأغراض</p><button type="button" class="btn2" data-dep="itemsReturned">رجعت الأغراض</button>'
    :dep.state==="returned"?'<p>مستلم: <b class="num">'+esc(money(dep.amount))+'</b> · رجعت الأغراض</p><button type="button" class="btn2 pri2" data-dep="refund">استرداد كامل التأمين</button><div class="grid"><div><label>المبلغ المسترد</label><div class="in"><input data-dep-refund type="number" inputmode="decimal" min="0" step="any" value="'+esc(String(dep.amount))+'"><span>'+esc(S.cur)+'</span></div></div><div><label>سبب الخصم</label><input data-dep-reason type="text" maxlength="200"></div></div><button type="button" class="btn2" data-dep="partial">استرداد مع خصم</button>'
    :dep.state==="waived"?'<p>معفى من التأمين بقرار المالك'+(dep.reason?' · '+esc(dep.reason):'')+(dep.by?' · '+esc(dep.by):'')+'</p>'
    :'<p>'+(dep.state==="refunded"?'تم استرداد <b class="num">'+esc(money(dep.refund))+'</b>':'لم يُسترد التأمين')+(dep.kept>0?' · محتجز '+esc(money(dep.kept))+(dep.reason?' · '+esc(dep.reason):''):'')+'</p>');
  // V8.7.3 ready WhatsApp payment request (no gateway): the owner reviews the text and sends it from WhatsApp.
  const payKinds=["deposit","rest"].concat(dep&&dep.state==="none"?["security"]:[]);
  const payDefault=k=>k==="security"?PRO.SECURITY_DEPOSIT_DEFAULT:k==="deposit"&&depLeft>0.005?+depLeft.toFixed(2):+Math.max(0,num(record.price)-num(record.paid)).toFixed(2);
  const payKind0=depLeft>0.005||!(num(record.paid)>0)?"deposit":"rest";
  const payHtml=['complete','cancelled'].includes(stage)||!canFin("pay")?"":'<h3>طلب دفع واتساب</h3>'+(!String(S.payInfo||"").trim()?'<p class="note bad">اكتب بيانات التحويل في الإعدادات ← الفواتير والضريبة، وبعدها تطلع الرسالة جاهزة.</p>'
    :'<div class="grid"><div><label>الدفعة</label><div class="in"><select data-pay-kind>'+payKinds.map(k=>'<option value="'+k+'"'+(k===payKind0?' selected':'')+'>'+esc(PRO.PAY_REQUEST_KINDS[k])+'</option>').join("")+'</select></div></div><div><label>المبلغ</label><div class="in"><input data-pay-amt type="number" inputmode="decimal" min="0" step="any" value="'+esc(String(payDefault(payKind0)))+'"><span>'+esc(S.cur)+'</span></div></div></div><button type="button" class="btn2" data-pay-preview>تجهيز الرسالة</button><div data-pay-box hidden><textarea data-pay-text rows="9" maxlength="1500"></textarea><button type="button" class="btn2 pri2" data-pay-send>فتح واتساب الزبون</button><p class="note">الرسالة ما تنرسل إلا لما تضغط إرسال في واتساب.</p></div>');
  docsHtml=gatesHtml+depHtml+payHtml+history+docsHtml;
  sheet("ملخص الطلب المؤكد",'<p><b>'+esc(record.name)+'</b> · '+esc(record.phone||"")+'</p><p><b>المرحلة: '+esc(stageLabel)+'</b></p>'+gateNote+flowButtons+previews+'<p>'+webWhatsAppHtml(record,"إشعار واتساب")+'</p><div data-wa-inline hidden></div>'+(ordLabel(record)?'<p>رقم الطلب: <span class="num">'+esc(ordLabel(record))+'</span></p>':'<p>مرجع الطلب: '+esc(record.webId||record.id)+'</p>')+'<p>موعد التسليم: '+esc(record.due||"غير محدد")+'</p>'+record.fields.map(f=>'<p>'+esc(f.label)+': '+esc(f.value)+'</p>').join("")+'<p>الإجمالي: '+esc(money(record.price))+'</p><p>العربون المطلوب ('+PRO.DEPOSIT_PCT+'%): '+esc(depReq>0?money(depReq):'يتحدد بعد السعر')+'</p><p>المستلم: '+esc(money(record.paid))+'</p><p>المتبقي: '+esc(money(record.price-record.paid))+'</p>'+(canFin("view.finance")?'<p>التكلفة المباشرة: '+esc(record.cost==null?"غير محددة":money(record.cost))+'</p><p>الربح الأولي قبل المخزون والمصاريف الأخرى: '+esc(record.cost==null?"غير محدد":money(record.price-record.cost))+'</p>':'')+(record.fulfilledAt&&canFin("view.finance")?'<p>تم الإكمال · تكلفة المخزون: '+esc(money(record.stockCost))+' · الربح بعد المخزون: '+esc(money(record.price-record.cost-record.stockCost))+'</p>':'')+docsHtml+'<button type="button" class="btn2" data-back-services>العودة للطلبات</button>',body=>{
    inlineSmartWA(body,id);
    const finish=body.querySelector("[data-fulfill]");if(finish)finish.onclick=()=>openServiceFulfillment(id);
    const persistRecord=next=>{const before=clone(pro);try{Object.assign(record,next);savePro();openServiceOrderSummary(id)}catch(e){pro=before;toast("تعذر حفظ المرحلة — أعد المحاولة")}};
    body.querySelectorAll("[data-svc-next]").forEach(nextBtn=>nextBtn.onclick=()=>{try{persistRecord(PRO.serviceTransition(record,nextBtn.dataset.svcNext))}catch(e){toast(e.message)}});
    body.querySelectorAll("[data-svc-gate]").forEach(box=>box.onchange=()=>{
      if(!allowed("edit.service.gates","تغيير شروط الطلب")){box.checked=PRO.serviceGates(record)[box.dataset.svcGate];return}
      // The gate is saved only as an explicit owner action; keep actor and timestamp in the same transaction.
      try{persistRecord(PRO.setServiceGate(record,box.dataset.svcGate,box.checked,{role:curRole(),actor:(curUser()||{}).name||"المالك"}))}
      catch(e){box.checked=PRO.serviceGates(record)[box.dataset.svcGate];toast(e.message)}
    });
    const previewBtn=body.querySelector("[data-svc-preview]");if(previewBtn)previewBtn.onclick=()=>{try{persistRecord(PRO.servicePreview(record))}catch(e){toast(e.message)}};
    body.querySelectorAll("[data-dep]").forEach(btn=>btn.onclick=()=>{
      if(!allowed("pay","تسجيل التأمين"))return;
      const act=btn.dataset.dep,actor=(curUser()||{}).name||"";
      try{
        if(act==="collect")persistRecord(PRO.recordSecurityDeposit(record,"collect",{actor}));
        else if(act==="waive"){if(!allowed("edit.service.gates","إعفاء التأمين"))return;persistRecord(PRO.recordSecurityDeposit(record,"waive",{reason:body.querySelector("[data-dep-waive-reason]").value,actor:actor||"المالك",role:curRole()}))}
        else if(act==="itemsReturned")persistRecord(PRO.recordSecurityDeposit(record,"itemsReturned",{actor}));
        else if(act==="refund")persistRecord(PRO.recordSecurityDeposit(record,"refund",{actor}));
        else if(act==="partial")persistRecord(PRO.recordSecurityDeposit(record,"refund",{refund:num(body.querySelector("[data-dep-refund]").value),reason:body.querySelector("[data-dep-reason]").value,actor}));
      }catch(e){toast(e.message)}
    });
    const payKindEl=body.querySelector("[data-pay-kind]");
    if(payKindEl){
      const payAmt=body.querySelector("[data-pay-amt]"),payBox=body.querySelector("[data-pay-box]"),payText=body.querySelector("[data-pay-text]");
      const lockAmt=()=>{payAmt.readOnly=payKindEl.value==="security"};lockAmt();
      payKindEl.onchange=()=>{payAmt.value=String(payDefault(payKindEl.value));lockAmt();payBox.hidden=true};
      payAmt.oninput=()=>{payBox.hidden=true};
      body.querySelector("[data-pay-preview]").onclick=()=>{
        let builtText=null;
        const buildPayText=()=>{try{payText.value=PRO.paymentRequestText({kind:payKindEl.value,amount:num(payAmt.value),cur:S.cur,name:record.name,ref:ordLabel(record)||(record.webId||record.id),service:SVC_TYPES[record.type]||"",payInfo:S.payInfo,price:record.price,styling:record.type==="event"});builtText=payText.value;payBox.hidden=false}catch(e){payBox.hidden=true;toast(e.message)}};
        buildPayText();
        if(!ordLabel(record))ordNoEnsure("svc",record).then(n=>{if(n>0&&payText.value===builtText)buildPayText()}).catch(()=>{});
      };
      body.querySelector("[data-pay-send]").onclick=()=>{
        const n=waNumber(record.phone);openUrl("https://wa.me/"+n+"?text="+encodeURIComponent(payText.value));
        if(!n)toast("ما فيه رقم في الطلب — اختر الزبون من واتساب");
      };
    }
    const previewOk=body.querySelector("[data-svc-preview-ok]");if(previewOk)previewOk.onclick=()=>{try{persistRecord(PRO.servicePreview(record,{approved:true}))}catch(e){toast(e.message)}};
    body.querySelector("[data-back-services]").onclick=()=>{closeSheet();openServiceDrafts()};
    const dl=body.querySelector(".docs");if(dl)dl.addEventListener("click",e=>onDocClick(e,()=>openServiceOrderSummary(id)));
    const bi=body.querySelector("[data-svc-inv]");
    if(bi)bi.onclick=async()=>{if(!allowed("issue.invoice","إصدار فاتورة"))return;if(bi.disabled)return;bi.disabled=true;let d;try{d=await issueSvcInvSafe(record)}catch(e){if(!storageBlocked){bi.disabled=false;toast("تعذر حفظ الفاتورة — أعد المحاولة.")}return}openServiceOrderSummary(id);refreshAll();renderInvs();toast("انحفظت "+d.no+" ✓","مشاركة PDF",()=>{if(allowed("view.invoices","مشاركة المستند"))shopGate(()=>{if(canFin("view.invoices"))shareDoc(d)})})};
    const br=body.querySelector("[data-svc-rcp]");
    if(br)br.onclick=async()=>{if(!allowed("pay","إصدار سند قبض"))return;if(br.disabled)return;const amt=num(body.querySelector("[data-svc-amt]").value);if(!(amt>0)){toast("اكتب المبلغ");return}if(amt>num(record.price)-svcRcpSum(record)+0.005){toast("المبلغ أكبر من قيمة الطلب");return}br.disabled=true;let d;try{d=await issueSvcRcpSafe(record,amt,body.querySelector("[data-svc-pm]").value)}catch(e){if(!storageBlocked){br.disabled=false;toast("تعذر حفظ سند القبض — لم يتغير المدفوع. أعد المحاولة.")}return}openServiceOrderSummary(id);refreshAll();renderInvs();toast("انحفظ "+d.no+" ✓","مشاركة PDF",()=>{if(allowed("view.invoices","مشاركة المستند"))shopGate(()=>{if(canFin("view.invoices"))shareDoc(d)})})};
  });
}
/* V8.7.5b (Talal, 24 Dec 2026: «التعديل»): the owner can remove test orders.
   An order with no money recorded (paid 0) and no invoice or receipt (not
   even a voided one) can be deleted for good; its website reference is kept as a tombstone so the
   sync never brings it back. An order with any financial document can only
   be cancelled (with a reason), so document numbering stays intact, and a
   cancelled order drops out of sales reports. */
function svcRemovable(x){
  if(!x||x.user!==pro.cur)return null;
  // Money or documents: never deleted, only cancelled (Talal, 24 Dec 2026: «ابدأ»).
  if(svcDocs(x).length||num(x.paid)>0.005)return PRO.serviceStage(x)&&!["complete","cancelled"].includes(PRO.serviceStage(x))?"cancel":null;
  return "delete";
}
function svcRemoveActions(x){
  if(!PRO.canDo(curRole(),"delete.order"))return "";
  const how=svcRemovable(x),id=esc(x.id);
  return how==="delete"?'<button type="button" class="btn2 warn" data-svc-del="'+id+'">حذف طلب تجربة</button>':how==="cancel"?'<button type="button" class="btn2 warn" data-svc-cancel="'+id+'">إلغاء الطلب</button>':"";
}
function openServiceDelete(id){
  if(storageBlocked||!allowed("delete.order","حذف الطلب"))return;
  const owner=pro.cur,record=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===owner);
  if(!record||svcRemovable(record)!=="delete")return;
  sheet("حذف طلب تجربة",'<p><b>'+esc(record.name)+'</b> · '+esc(record.phone||"")+'</p><p class="note bad">الحذف نهائي وما ينرد. الطلب ينشال من التطبيق ومن التقارير، وما يرجع مع المزامنة. ما يتأثر شي في الخادم.</p><button type="button" class="btn2 warn" data-svc-del-yes>حذف نهائي</button><button type="button" class="btn2" data-svc-del-no>رجوع</button>',body=>{
    body.querySelector("[data-svc-del-no]").onclick=()=>{closeSheet();openServiceDrafts()};
    body.querySelector("[data-svc-del-yes]").onclick=()=>{
      if(storageBlocked||pro.cur!==owner||!allowed("delete.order","حذف الطلب"))return;
      const i=(pro.serviceDrafts||[]).findIndex(x=>x.id===id&&x.user===owner);
      if(i<0||svcRemovable(pro.serviceDrafts[i])!=="delete")return;
      const gone=pro.serviceDrafts[i],before=clone(pro);
      try{pro.serviceDrafts.splice(i,1);savePro()}catch(e){pro=before;toast("تعذر الحذف — ما تغيّر شي");return}
      if(gone.webId)addWebSyncRefs([gone.webId]);
      if(gone.shopifyId)addShopifySyncRefs([gone.shopifyId]);
      try{audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),text:(gone.name||"طلب")+": حذف طلب تجربة"});writeLS(K.audit,audit)}catch(e){}
      closeSheet();if(typeof refreshAll==="function")refreshAll();openServiceDrafts();toast("انحذف الطلب");
    };
  });
}
function openServiceCancel(id){
  if(storageBlocked||!allowed("delete.order","إلغاء الطلب"))return;
  const owner=pro.cur,record=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===owner);
  if(!record||svcRemovable(record)!=="cancel")return;
  sheet("إلغاء الطلب",'<p><b>'+esc(record.name)+'</b></p><p class="note">هذا الطلب فيه مبلغ مستلم أو عليه فاتورة أو سند، فما ينحذف. يتلغى بس، ويبقى في السجل، وينشال من تقارير المبيعات. ألغِ الفاتورة أو السند من قائمة المستندات إذا لزم.</p><label>سبب الإلغاء<input data-svc-cancel-why maxlength="200" placeholder="مثلاً: طلب تجربة"></label><p class="form-err" data-form-err role="alert" hidden></p><button type="button" class="btn2 warn" data-svc-cancel-yes>إلغاء الطلب</button><button type="button" class="btn2" data-svc-cancel-no>رجوع</button>',body=>{
    body.querySelector("[data-svc-cancel-no]").onclick=()=>{closeSheet();openServiceDrafts()};
    body.querySelector("[data-svc-cancel-yes]").onclick=()=>{
      if(storageBlocked||pro.cur!==owner||!allowed("delete.order","إلغاء الطلب"))return;
      const current=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===owner);
      if(!current||svcRemovable(current)!=="cancel")return;
      const why=body.querySelector("[data-svc-cancel-why]").value.trim(),before=clone(pro);
      try{Object.assign(current,PRO.serviceTransition(current,"cancelled",{reason:why}));savePro()}catch(e){pro=before;showFormErr(body,{msg:e.message||"تعذر الإلغاء",fields:[body.querySelector("[data-svc-cancel-why]")]});return}
      try{audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),text:(current.name||"طلب")+": إلغاء الطلب · "+why});writeLS(K.audit,audit)}catch(e){}
      closeSheet();if(typeof refreshAll==="function")refreshAll();openServiceDrafts();toast("انلغى الطلب");
    };
  });
}
function openServiceDrafts(){
  if(storageBlocked||roleBlocksView("calc"))return;
  const linkedWeb=new Set((typeof jobs!=="undefined"&&Array.isArray(jobs)?jobs:[]).map(j=>j&&j.webId).filter(Boolean));
  const allRows=(Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[]).filter(x=>x.user===pro.cur&&!(x.status==="web-pending"&&linkedWeb.has(x.webId)));
  const webActions=x=>{const s=PRO.serviceStage(x),id=esc(x.id);if(s==="new")return '<button type="button" class="btn2 pri2" data-pre-stage="review" data-id="'+id+'">بدء المراجعة</button>';if(s==="information")return '<button type="button" class="btn2 pri2" data-pre-stage="review" data-id="'+id+'">استئناف المراجعة</button>';return '<button type="button" class="btn2" data-pre-stage="information" data-id="'+id+'">بانتظار معلومات</button><button type="button" class="btn2 pri2" data-quote-service="'+id+'">إعداد عرض السعر</button>'};
  const rowHtml=x=>'<div class="note"><b>'+esc(x.name)+'</b> · '+esc(x.type)+' · '+esc(String(x.price))+'<p>المتبقي: '+esc(String(Math.round((x.price-x.paid)*100)/100))+' · '+esc(x.due||"")+'</p>'+(curRole()==="owner"?'<p>التكلفة المباشرة: '+esc(String(x.cost??"غير محددة"))+' · الربح الأولي: '+esc(x.cost==null?"غير محدد":String(Math.round((x.price-x.cost)*100)/100))+'</p>':'')+'<p>'+esc(x.status==="confirmed"?"طلب مؤكد":x.status==="web-pending"?(PRO.SERVICE_STAGES[PRO.serviceStage(x)]||"طلب موقع — يحتاج تسعير"):x.status==="quoted"?"تم التسعير — بانتظار التأكيد":"مسودة")+(ordLabel(x)?' · <span class="num">'+esc(ordLabel(x))+'</span>':'')+'</p>'+(x.status==="confirmed"?'<button type="button" class="btn2" data-summary-service="'+esc(x.id)+'">تفاصيل الطلب</button>':x.status==="web-pending"?webActions(x):'<button type="button" class="btn2" data-confirm-service="'+esc(x.id)+'">تأكيد الطلب</button>')+(x.status!=="confirmed"&&PRO.serviceStage(x)?webWhatsAppHtml(x,"واتساب"):"")+svcRemoveActions(x)+'</div>';
  const chips=[["all","الكل"],["new","جديد"],["awaiting","بانتظار تسعير"],["confirmed","مؤكد"],["complete","مكتمل"],["cancelled","ملغي"]];
  const listHtml=()=>{const rows=allRows.filter(svcRowVisible);return rows.length?rows.map(rowHtml).join(""):'<p>'+(svcFilter.stage!=="all"||svcFilter.q||svcFilter.archive?"لا نتائج مطابقة للتصفية.":"لا توجد مسودات.")+'</p>'};
  const controls='<div class="btnrow" style="flex-wrap:wrap">'+chips.map(([k,l])=>'<button type="button" class="btn2'+(svcFilter.stage===k?" pri2":"")+'" data-svc-chip="'+k+'">'+l+'</button>').join("")+'</div>'
    +'<label>بحث بالاسم أو الرقم أو المرجع<input data-svc-search type="search" value="'+esc(svcFilter.q)+'" placeholder="الاسم أو الرقم أو المرجع"></label>'
    +'<label class="ck sm"><input type="checkbox" data-svc-archive'+(svcFilter.archive?" checked":"")+'><span>الأرشيف (المكتمل والملغي)</span></label>';
  sheet("مسودات وطلبات الخدمات",controls+'<div data-svc-list>'+listHtml()+'</div>',body=>{
    const listEl=body.querySelector("[data-svc-list]");
    const searchEl=body.querySelector("[data-svc-search]");
    if(searchEl&&searchEl.addEventListener)searchEl.addEventListener("input",()=>{svcFilter.q=searchEl.value;if(listEl)listEl.innerHTML=listHtml()});
    const archEl=body.querySelector("[data-svc-archive]");
    if(archEl&&archEl.addEventListener)archEl.addEventListener("change",()=>{svcFilter.archive=!!archEl.checked;if(listEl)listEl.innerHTML=listHtml()});
    body.addEventListener("click",e=>{
      const chip=e.target.closest("[data-svc-chip]");if(chip){svcFilter.stage=chip.dataset.svcChip;openServiceDrafts();return}
      const wa=e.target.closest("[data-smart-wa]");if(wa){openSmartWA("service",wa.dataset.smartWa,openServiceDrafts);return}
      const summary=e.target.closest("[data-summary-service]");if(summary){openServiceOrderSummary(summary.dataset.summaryService);return}
      const pre=e.target.closest("[data-pre-stage]");if(pre){const record=pro.serviceDrafts.find(x=>x.id===pre.dataset.id&&x.user===pro.cur&&x.status==="web-pending");if(!record)return;const before=clone(pro);try{Object.assign(record,PRO.serviceTransition(record,pre.dataset.preStage));savePro();openServiceDrafts()}catch(err){pro=before;toast(err.message)}return}
      const quote=e.target.closest("[data-quote-service]");if(quote){openWebQuote(quote.dataset.quoteService);return}
      const del=e.target.closest("[data-svc-del]");if(del){openServiceDelete(del.dataset.svcDel);return}
      const cancel=e.target.closest("[data-svc-cancel]");if(cancel){openServiceCancel(cancel.dataset.svcCancel);return}
      const button=e.target.closest("[data-confirm-service]");if(!button||storageBlocked||roleBlocksView("calc"))return;
      const record=pro.serviceDrafts.find(x=>x.id===button.dataset.confirmService&&x.user===pro.cur);
      if(!confirmServiceRecord(record))return;
      closeSheet();openServiceDrafts();
    });
  });
}
let smartOrderPending=null;
function parseWebRequests(data){
  if(!data||data.schema!=="incira.web.requests.v1"||!Array.isArray(data.requests)||data.requests.length>1000)throw Error("ملف طلبات غير صالح");
  const keys=["id","name","phone","service","occasion","delivery","emirate","quantity","details"];
  const limits=[100,120,40,100,300,10,100,100,4000];
  return data.requests.map(x=>{
    if(!x||keys.some((k,i)=>typeof x[k]!=="string"||x[k].length>limits[i])||!x.id.trim()||!x.name.trim()||!x.service.trim())throw Error("بيانات طلب غير صالحة");
    return Object.fromEntries(keys.map(k=>[k,x[k]]));
  });
}
const WEB_SERVICE_TYPES={"تنسيق مناسبة":"event","دعوة رقمية":"invite","هدايا وتوزيعات":"gift","تصميم خاص":"design"};
/* V8.7: structured fields the orders Worker keeps per request (meta). Only
   this whitelist is honoured; anything else in the row is ignored. */
const WEB_META_KIND={digital:"invite",coordination:"event",print3d:"print3d"};
function cleanWebMeta(m){
  if(!m||typeof m!=="object"||Array.isArray(m)||!Object.hasOwn(WEB_META_KIND,m.kind))return null;
  const out={kind:m.kind};
  const text=(k,n)=>{if(typeof m[k]==="string"&&m[k].trim())out[k]=m[k].trim().slice(0,n)};
  text("package",40);text("packageLabel",60);text("occasion",120);text("emirate",40);text("area",120);text("venueAddress",400);text("address",400);text("inspiration",400);text("city",120);
  if(typeof m.country==="string"&&/^[A-Z]{2}$/.test(m.country.trim().toUpperCase()))out.country=m.country.trim().toUpperCase();
  if(typeof m.eventDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(m.eventDate))out.eventDate=m.eventDate;
  if(Number.isInteger(m.quantity)&&m.quantity>=1&&m.quantity<=100000)out.quantity=m.quantity;
  if(typeof m.price==="number"&&Number.isFinite(m.price)&&m.price>=0&&m.price<=100000&&m.currency==="AED"){out.price=m.price;out.currency="AED"}
  return out;
}
const webMetaPriceFits=()=>typeof S==="undefined"||!S||!S.cur||/^(درهم|AED|د\.إ)$/i.test(String(S.cur).trim());
function webRequestDraft(x,owner,meta){
  if(meta)return webRequestDraftWithMeta(x,owner,meta);
  return {id:uid(),webId:x.id,type:Object.hasOwn(WEB_SERVICE_TYPES,x.service)?WEB_SERVICE_TYPES[x.service]:"other",name:x.name,phone:x.phone,due:x.delivery,price:0,paid:0,fields:[{label:"الخدمة المطلوبة",value:x.service},{label:"المناسبة",value:x.occasion},{label:"الإمارة",value:x.emirate},{label:"الكمية",value:x.quantity},{label:"التفاصيل",value:x.details}],status:"web-pending",created:Date.now(),user:owner};
}
function webRequestDraftWithMeta(x,owner,meta){
  const d=webRequestDraft(x,owner);
  d.type=WEB_META_KIND[meta.kind]||d.type;
  if(typeof meta.price==="number"&&webMetaPriceFits())d.price=meta.price;
  if(meta.eventDate)d.due=meta.eventDate;
  const extra=[];
  if(meta.packageLabel)extra.push({label:"الباقة",value:meta.packageLabel+(typeof meta.price==="number"?" · "+meta.price+" درهم":"")});
  if(meta.eventDate)extra.push({label:"تاريخ المناسبة",value:meta.eventDate});
  if(meta.area)extra.push({label:"المنطقة",value:meta.area});
  if(meta.venueAddress)extra.push({label:"عنوان المناسبة",value:meta.venueAddress});
  if(meta.address)extra.push({label:"عنوان التوصيل",value:meta.address});
  if(meta.quantity)extra.push({label:"الكمية",value:String(meta.quantity)});
  if(meta.country){d.country=meta.country;extra.push({label:"الدولة",value:({AE:"الإمارات",SA:"السعودية",KW:"الكويت",QA:"قطر",BH:"البحرين",OM:"عُمان"})[meta.country]||meta.country})}
  if(meta.city)extra.push({label:"المدينة",value:meta.city});
  if(meta.inspiration)extra.push({label:"فكرة القطعة",value:meta.inspiration});
  d.fields=[d.fields[0],...extra,...d.fields.slice(1).filter(f=>f.value&&!extra.some(e=>e.label===f.label))];
  d.meta=meta;
  return d;
}
function openWebRequestImport(){
  if(storageBlocked||roleBlocksView("calc"))return;
  const owner=pro.cur;
  sheet("استيراد طلبات الموقع",'<p class="note">اختر ملف الطلبات المصدر من لوحة المتجر. تحفظ الطلبات للمراجعة دون تسعير أو خصم مخزون.</p><input type="file" accept=".json,application/json" data-web-file><button type="button" class="btn2 pri2" data-web-import>استيراد</button><button type="button" class="btn2" data-web-sync-open>المزامنة التلقائية بدلًا من الملف</button>',body=>{
    body.querySelector("[data-web-sync-open]").onclick=()=>openWebSync();
    const button=body.querySelector("[data-web-import]");
    button.onclick=async()=>{
      const file=body.querySelector("[data-web-file]").files[0];
      if(!file||file.size>5000000||storageBlocked||roleBlocksView("calc")||pro.cur!==owner)return;
      button.disabled=true;
      try{
        const rows=parseWebRequests(JSON.parse(await file.text()));
        if(storageBlocked||roleBlocksView("calc")||pro.cur!==owner||!body.contains(button))return;
        const existing=Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[];
        // Dedupe consults the same two layers as the automatic sync: the
        // live drafts' webIds AND the persistent tombstone refs, so an
        // order imported before and deleted locally is never resurrected
        // or duplicated by a manual file import (F2 follow-up).
        const seen=new Set([...existing.filter(x=>x.user===owner).map(x=>x.webId).filter(Boolean),...webSyncConfig().refs]);
        const added=[];
        for(const x of rows){
          if(seen.has(x.id))continue;
          seen.add(x.id);
          added.push(webRequestDraft(x,owner));
        }
        if(!added.length){addWebSyncRefs(rows.map(x=>x.id));toast("لا توجد طلبات جديدة");return}
        const before=clone(pro);
        try{pro.serviceDrafts=[...existing,...added];savePro()}catch(e){pro=before;throw e}
        addWebSyncRefs(rows.map(x=>x.id));
        closeSheet();toast("تم استيراد "+added.length+" طلب للمراجعة");
      }catch(e){toast("تعذر استيراد الطلبات")}finally{button.disabled=false}
    };
  });
}
/* BEGIN SHOPIFY ORDER SYNC */
/* Automatic sync of Shopify orders (shop.incira.ae → INCIRA PRO), phase 1
   of the approved INCIRA full-link plan (owner-approved 2026-12-25).
   Same guarantees as the website sync below, by construction (this block
   sits before it so the push module's slice stays push-only):
   - READ-ONLY: only GET /admin/shopify-orders on the SAME pinned Worker,
     with the SAME credential the website sync uses (webSyncCredential():
     the dedicated read-only key the owner enters for website orders —
     held in the same memory variable, its persisted "remember" copy
     shared too — or, on current main, a signed-in device's key on the
     same read-only routes). No new credential is asked for, stored, or
     logged by this section.
   - Identity/dedupe: the numeric Shopify order id (shopifyId) is the
     identity, with its own tombstone ref set under SHOPIFY_SYNC_KEY
     (refs + the updated_at high-water mark + timestamps — never a key).
     The refs ride along in backups exactly like the website refs, and a
     locally deleted Shopify order is tombstoned at deletion time, so it
     never resurrects.
   - Atomicity/resume: rows are validated one by one (parseShopifyOrder)
     so one malformed row cannot block the rest; the batch persists with
     ONE savePro() in the same clone/rollback pattern, and the tombstones
     and the since mark advance only after the drafts are saved. The
     Worker's updated_at window plus the high-water mark make a re-run
     land exactly the missing orders.
   - Landing rule (owner-approved): a digital order paid in full lands
     CONFIRMED (price = Shopify total, paid = the money actually received
     after refunds, deposit gate met by that payment). "Paid in full" needs
     every amount known, no review reason from the Worker, all items read
     and nothing refunded (shopifyCanConfirm). Everything else — partial/manual deposit,
     coordination, 3D, unpaid — lands as a web-pending draft for the
     owner's review; the mandatory gates are never bypassed and no
     inventory or cost moves here. Shopify test orders always land as
     flagged drafts (isTest) and are never auto-confirmed, so they stay
     out of sales reports unless the owner deliberately confirms one.
     Cancelled Shopify orders are never imported; their ids are
     tombstoned so they cannot surface later.
   - Delivery: the Worker already zeroes the delivery fee for non-physical
     orders; this client asserts the same rule again (a digital-only order
     is stored with deliveryFee 0) — digital work is delivered
     electronically and never carries a delivery fee. */
const SHOPIFY_SYNC_KEY="p3dcalc_shopifysync_v1";
const SHOPIFY_SERVICE_TYPE={digital:"invite",print3d:"print3d",coordination:"event",other:"other"};
const SHOPIFY_SERVICE_LABEL={digital:"دعوة رقمية",print3d:"طباعة ثلاثية الأبعاد",coordination:"تنسيق مناسبة",other:"طلب آخر"};
function shopifySyncConfig(){
  const empty={refs:[],lastSince:"",lastSyncAt:0,lastOkAt:0};
  try{
    const raw=localStorage.getItem(SHOPIFY_SYNC_KEY+":"+encodeURIComponent(pro.cur));
    if(!raw)return empty;
    const c=JSON.parse(raw);
    if(!c||typeof c!=="object"||Array.isArray(c))return empty;
    return {refs:Array.isArray(c.refs)?[...new Set(c.refs.filter(x=>typeof x==="string"&&x))]:[],lastSince:typeof c.lastSince==="string"?c.lastSince:"",lastSyncAt:num(c.lastSyncAt),lastOkAt:num(c.lastOkAt)};
  }catch(e){return empty}
}
function saveShopifySyncConfig(cfg){
  try{localStorage.setItem(SHOPIFY_SYNC_KEY+":"+encodeURIComponent(pro.cur),JSON.stringify({refs:[...new Set(cfg.refs||[])],lastSince:cfg.lastSince||"",lastSyncAt:cfg.lastSyncAt||0,lastOkAt:cfg.lastOkAt||0}))}catch(e){/* resume aid only; the drafts' own shopifyIds still dedupe */}
}
function addShopifySyncRefs(ids){
  const cfg=shopifySyncConfig();
  const refs=[...new Set([...cfg.refs,...(ids||[]).filter(x=>typeof x==="string"&&x)])];
  if(refs.length===cfg.refs.length)return;
  saveShopifySyncConfig({...cfg,refs});
}
function collectShopifySyncBackup(){
  const users={};
  const ids=new Set([...(Array.isArray(pro.users)?pro.users.map(u=>u&&u.id):[]),pro.cur].filter(x=>typeof x==="string"&&x));
  for(const id of ids){
    let c=null;
    try{const raw=localStorage.getItem(SHOPIFY_SYNC_KEY+":"+encodeURIComponent(id));if(raw)c=JSON.parse(raw)}catch(e){}
    if(!c||typeof c!=="object"||Array.isArray(c))continue;
    const refs=Array.isArray(c.refs)?[...new Set(c.refs.filter(x=>typeof x==="string"&&x))]:[];
    if(!refs.length)continue;
    users[id]={refs,lastSince:typeof c.lastSince==="string"?c.lastSince:"",lastSyncAt:num(c.lastSyncAt),lastOkAt:num(c.lastOkAt)};
  }
  return Object.keys(users).length?{users}:undefined;
}
function mergeShopifySyncBackup(section){
  if(!section||typeof section!=="object"||Array.isArray(section)||!section.users||typeof section.users!=="object"||Array.isArray(section.users))return;
  for(const [user,u] of Object.entries(section.users)){
    if(!u||typeof u!=="object"||Array.isArray(u)||!Array.isArray(u.refs))continue;
    const key=SHOPIFY_SYNC_KEY+":"+encodeURIComponent(user);
    let cur={refs:[],lastSince:"",lastSyncAt:0,lastOkAt:0};
    try{const raw=localStorage.getItem(key);if(raw){const c=JSON.parse(raw);if(c&&typeof c==="object"&&!Array.isArray(c))cur={refs:Array.isArray(c.refs)?c.refs.filter(x=>typeof x==="string"&&x):[],lastSince:typeof c.lastSince==="string"?c.lastSince:"",lastSyncAt:num(c.lastSyncAt),lastOkAt:num(c.lastOkAt)}}}catch(e){}
    const refs=[...new Set([...cur.refs,...u.refs.filter(x=>typeof x==="string"&&x)])];
    const lastSince=String(u.lastSince||"")>cur.lastSince?String(u.lastSince||""):cur.lastSince;
    try{localStorage.setItem(key,JSON.stringify({refs,lastSince,lastSyncAt:Math.max(cur.lastSyncAt,num(u.lastSyncAt)),lastOkAt:Math.max(cur.lastOkAt,num(u.lastOkAt))}))}catch(e){/* resume aid only; never fail over it */}
  }
}
function parseShopifyOrder(row){
  if(!row||typeof row!=="object"||Array.isArray(row))throw Error("بيانات طلب غير صالحة");
  const str=(v,n)=>typeof v==="string"&&v.length<=n?v:"";
  // null = the Worker could not read that amount (missing, malformed, not
  // AED). It is kept as unknown, never turned into a real zero. Any other
  // non-number makes the row invalid.
  const money=v=>v===null?null:typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1000000?v:-1;
  if(typeof row.shopifyId!=="string"||!/^\d{1,24}$/.test(row.shopifyId))throw Error("بيانات طلب غير صالحة");
  if(typeof row.ref!=="string"||!/^SHOP-\d{1,12}$/.test(row.ref))throw Error("بيانات طلب غير صالحة");
  if(!Object.hasOwn(SHOPIFY_SERVICE_TYPE,row.serviceType))throw Error("بيانات طلب غير صالحة");
  const total=money(row.total),received=money(row.totalReceived);
  const refunded=Object.hasOwn(row,"totalRefunded")?money(row.totalRefunded):null;
  const net=Object.hasOwn(row,"netReceived")?money(row.netReceived):null;
  if(total===-1||received===-1||refunded===-1||net===-1)throw Error("بيانات طلب غير صالحة");
  // Why the Worker says this order needs the owner's review. A missing list
  // (an older Worker) or missing item completeness counts as a reason too.
  const reviewReasons=[];
  if(Array.isArray(row.reviewReasons)){
    for(const r of row.reviewReasons.slice(0,20))reviewReasons.push(typeof r==="string"&&/^[a-z-]{1,40}$/.test(r)?r:"unknown");
  }else reviewReasons.push("review-missing");
  const itemsComplete=row.itemsComplete===true;
  if(!itemsComplete&&!reviewReasons.includes("items-incomplete"))reviewReasons.push("items-incomplete");
  // The amounts must agree: net = received − refunded. If they don't, or a
  // refund is larger than what came in, nothing about the money is trusted.
  let netOk=net;
  if(received!==null&&refunded!==null){
    if(refunded>received+0.005){netOk=null;if(!reviewReasons.includes("refund-exceeds-received"))reviewReasons.push("refund-exceeds-received")}
    else if(net!==null&&Math.abs(net-Math.max(0,received-refunded))>0.005){netOk=null;reviewReasons.push("amount-mismatch")}
  }else if(net!==null){netOk=null;reviewReasons.push("amount-mismatch")}
  if(typeof row.updatedAt!=="string"||!Number.isFinite(Date.parse(row.updatedAt)))throw Error("بيانات طلب غير صالحة");
  if(!Array.isArray(row.items)||row.items.length>50)throw Error("بيانات طلب غير صالحة");
  const items=row.items.map(li=>{
    if(!li||typeof li!=="object"||typeof li.title!=="string"||li.title.length>300||!Object.hasOwn(SHOPIFY_SERVICE_TYPE,li.serviceType))throw Error("بيانات طلب غير صالحة");
    if(!Number.isInteger(li.quantity)||li.quantity<1||li.quantity>100000)throw Error("بيانات طلب غير صالحة");
    return {title:li.title,quantity:li.quantity,requiresShipping:li.requiresShipping===true,serviceType:li.serviceType};
  });
  let deliveryFee=money(row.deliveryFee);if(deliveryFee===null||deliveryFee<0)deliveryFee=0;
  // A digital-only order never carries a delivery fee. An order with more
  // than one kind of item, or anything to ship, keeps its real fee and goes
  // to the owner for review (it can never be confirmed by itself).
  const mixed=new Set(items.map(i=>i.serviceType)).size>1||items.some(i=>i.requiresShipping);
  if(mixed&&row.serviceType==="digital"&&!reviewReasons.includes("mixed-items"))reviewReasons.push("mixed-items");
  if(row.serviceType==="digital"&&!mixed)deliveryFee=0;
  return {
    shopifyId:row.shopifyId,ref:row.ref,
    name:str(row.name,300),phone:str(row.phone,60),email:str(row.email,200),
    serviceType:row.serviceType,items,itemsComplete,total,totalReceived:received,totalRefunded:refunded,netReceived:netOk,reviewReasons,deliveryFee,
    financialStatus:str(row.financialStatus,40),gateway:str(row.gateway,200),
    test:row.test===true,cancelled:row.cancelled===true,
    createdAt:str(row.createdAt,40),updatedAt:row.updatedAt
  };
}
const SHOPIFY_REVIEW_LABEL={currency:"عملة غير الدرهم","amount-unknown":"مبلغ غير معروف","paid-mismatch":"Shopify يقول مدفوع والمستلم أقل من السعر","refund-unknown":"المسترد غير معروف","refund-exceeds-received":"المسترد أكثر من المستلم","items-incomplete":"بنود الطلب ما وصلت كاملة","review-missing":"الخادم ما أرسل أسباب المراجعة","mixed-items":"طلب فيه أكثر من نوع أو شي يحتاج شحن","amount-mismatch":"المبالغ ما تتطابق",unknown:"سبب غير معروف"};
/* Confirmed only when every money fact is known and agrees: digital, PAID,
   no review reason, all items read, nothing refunded, and the money actually
   received (after refunds) covers the price. paid is always the money
   actually received, never the price. Anything else is a draft for review. */
function shopifyCanConfirm(o){
  return o.serviceType==="digital"&&o.financialStatus==="PAID"&&!o.cancelled&&!o.test&&o.itemsComplete===true&&
    o.items.length>0&&o.items.every(i=>i.serviceType==="digital"&&!i.requiresShipping)&&o.deliveryFee===0&&
    o.reviewReasons.length===0&&o.total!==null&&o.total>0&&o.totalReceived!==null&&o.totalRefunded===0&&
    o.netReceived!==null&&o.netReceived+0.005>=o.total;
}
function shopifyOrderDraft(o,owner){
  const fields=[{label:"المصدر",value:"متجر Shopify · "+o.ref},{label:"الخدمة المطلوبة",value:SHOPIFY_SERVICE_LABEL[o.serviceType]||"طلب آخر"}];
  for(const it of o.items)fields.push({label:"بند من المتجر",value:it.title+(it.quantity>1?" × "+it.quantity:"")});
  fields.push({label:"حالة الدفع في Shopify",value:o.financialStatus||"—",internal:true});
  if(o.gateway)fields.push({label:"بوابة الدفع",value:o.gateway,internal:true});
  if(o.deliveryFee>0)fields.push({label:"التوصيل",value:String(o.deliveryFee)});
  if(o.test)fields.push({label:"نوع الطلب",value:"طلب تجربة — لا يدخل المبيعات"});
  if(o.total===null)fields.push({label:"السعر",value:"غير معروف — راجعه في Shopify"});
  if(o.netReceived===null)fields.push({label:"المستلم",value:"غير معروف — راجعه في Shopify"});
  else if(o.totalRefunded)fields.push({label:"المسترد في Shopify",value:String(o.totalRefunded)});
  if(o.reviewReasons.length)fields.push({label:"يحتاج مراجعة",value:o.reviewReasons.map(r=>SHOPIFY_REVIEW_LABEL[r]||SHOPIFY_REVIEW_LABEL.unknown).join("، ")});
  // An unknown amount is stored as 0 with the note above, never guessed.
  const base={id:uid(),shopifyId:o.shopifyId,shopifyRef:o.ref,source:"shopify",type:SHOPIFY_SERVICE_TYPE[o.serviceType]||"other",name:o.name||"عميل Shopify",phone:o.phone||"",due:"",price:o.total===null?0:o.total,paid:o.netReceived===null?0:o.netReceived,deliveryFee:o.deliveryFee,fields,created:Date.now(),user:owner};
  if(o.reviewReasons.length)base.shopifyReview=o.reviewReasons.slice();
  if(o.test){base.status="web-pending";base.isTest=true;return base}
  if(shopifyCanConfirm(o)){
    const now=Date.now();
    return {...base,status:"confirmed",paid:o.netReceived,confirmedAt:now,clientApprovedAt:now,workflowStage:"confirmed",workflowHistory:[{from:"new",to:"confirmed",at:now,reason:"طلب Shopify رقمي مدفوع كاملًا"}]};
  }
  base.status="web-pending";
  return base;
}
async function shopifySyncFetchOrders(fetchImpl,base,token,since){
  if(base!==WEB_SYNC_API_DEFAULT)throw new Error("connection");
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
    const rows=[],seenCursors=new Set();
    let cursor=null;
    for(let page=0;page<100;page++){
      const qs=new URLSearchParams();
      if(since)qs.set("since",since);
      if(cursor!==null)qs.set("cursor",cursor);
      const url=base+"/admin/shopify-orders"+(qs.toString()?"?"+qs.toString():"");
      const r=await fetchImpl(url,{method:"GET",headers:{Authorization:"Bearer "+token,"X-INCIRA-SYNC":"1"},cache:"no-store",credentials:"omit",redirect:"error",signal:controller.signal});
      if(r.status===401||r.status===403){
        let code="";
        try{const j=await r.json();code=j&&typeof j.error==="string"?j.error:""}catch(e){}
        // Same rule as the website inbox fetch: only the Worker's own
        // HTTP 401 {error:"device"} means this device was signed out.
        if(r.status===401&&code==="device")throw webSyncDeviceRejected();
        throw new Error(code==="expired"?"expired":"unauthorized");
      }
      if(!r.ok)throw new Error("connection");
      const j=await r.json();
      if(!j||j.ok!==true||!Array.isArray(j.orders))throw new Error("connection");
      if(j.scope!=="shopify:read")throw new Error("unauthorized");
      if(j.orders.length>100)throw new Error("connection");
      rows.push(...j.orders);
      if(j.nextCursor===null)return rows;
      if(typeof j.nextCursor!=="string"||!j.nextCursor||j.nextCursor.length>2048||seenCursors.has(j.nextCursor)||j.orders.length===0)throw new Error("connection");
      seenCursors.add(j.nextCursor);cursor=j.nextCursor;
    }
    throw new Error("connection");
  }finally{clearTimeout(timer)}
}
/* Post-import changes (V8.7.7 fix, reworked after the second review):
   an order already pulled into PRO that Shopify later cancels or refunds
   must not stay "paid" in PRO, and the sync must never lose money records.
   - The card is matched by shopifyId on the LATEST saved state (re-read
     from storage, with the latest invoices/receipts), so a second open
     window's price, payment or receipt is never overwritten.
   - The sync only writes a patch: the Shopify payment field, the owner-only
     alert field (internal: never printed on customer documents), the
     shopifyChange record and, when it cancels, the workflow cancellation
     fields. It never writes price, paid, invoices or receipts.
   - Auto-cancel (stays in the log, leaves sales) only when ALL hold:
     cancelled / fully refunded / voided, not partially refunded; no
     invoice or receipt; no styling deposit held or awaiting refund; not
     closed; and no money is left: nothing received in PRO or Shopify, or
     a full refund proven by Shopify's totalRefunded covering everything
     received. Anything else is flagged «راجع الطلب» for the owner.
   - Each distinct Shopify state (cancel flag, payment status, received,
     refunded) is recorded once; a repeat of the same state changes nothing. */
const SHOPIFY_ALERT_LABEL="تنبيه من Shopify";
const SHOPIFY_INTERNAL_LABELS=new Set([SHOPIFY_ALERT_LABEL,"حالة الدفع في Shopify","بوابة الدفع"]);
const SHOPIFY_CHANGE_LABEL={cancelled:"أُلغي في Shopify",refunded:"انرد المبلغ كامل في Shopify",voided:"انلغى الدفع في Shopify",partial:"انرد جزء من المبلغ في Shopify"};
function shopifyChangeKind(o){
  if(o.cancelled)return "cancelled";
  if(o.financialStatus==="REFUNDED")return "refunded";
  if(o.financialStatus==="VOIDED")return "voided";
  if(o.financialStatus==="PARTIALLY_REFUNDED")return "partial";
  return null;
}
function shopifyChangeSig(o){return [o.cancelled?1:0,o.financialStatus,o.totalReceived,o.totalRefunded==null?"":o.totalRefunded].join("|")}
function shopifyLatestState(){
  // Latest saved PRO state and documents (another window may have saved since this one loaded).
  const out={pro:null,invs:typeof invs!=="undefined"&&Array.isArray(invs)?invs:[],rawPro:null,rawInv:null,stored:false};
  if(typeof localStorage==="undefined"||typeof K==="undefined")return out;
  out.stored=true;
  try{const raw=localStorage.getItem(K.pro);out.rawPro=raw;if(raw){const p=JSON.parse(raw);if(p&&typeof p==="object"&&!Array.isArray(p)&&Array.isArray(p.serviceDrafts))out.pro=p}}catch(e){out.bad=true}
  try{const raw=localStorage.getItem(K.inv);out.rawInv=raw;if(raw){const d=JSON.parse(raw);if(Array.isArray(d))out.invs=d}}catch(e){out.bad=true}
  return out;
}
// Compare-and-set guard: true when the saved orders and documents are still
// exactly what this sync planned on. Checked immediately before the write.
function shopifyStateUnchanged(latest){
  if(!latest.stored)return true;
  try{return localStorage.getItem(K.pro)===latest.rawPro&&localStorage.getItem(K.inv)===latest.rawInv}catch(e){return false}
}
function shopifyDepositOpen(card){
  if(typeof PRO==="undefined"||!PRO||typeof PRO.securityDeposit!=="function")return !!(card&&card.securityDeposit);
  const st=PRO.securityDeposit(card).state;
  return st==="held"||st==="returned";
}
function shopifyChangePlan(card,o,docs,at){
  const kind=shopifyChangeKind(o);if(!kind)return null;
  const sig=shopifyChangeSig(o),prev=card.shopifyChange;
  if(prev&&prev.sig===sig)return null;
  const label=SHOPIFY_CHANGE_LABEL[kind];
  const stage=typeof PRO!=="undefined"&&PRO&&typeof PRO.serviceStage==="function"?PRO.serviceStage(card):null;
  // An unknown received or refunded amount (null) proves nothing: the card
  // goes to review instead of being cancelled by itself.
  const known=o.totalReceived!==null;
  const paidInPro=num(card.paid),received=known?Math.max(paidInPro,o.totalReceived):paidInPro;
  const refundProven=known&&o.totalRefunded!=null&&o.totalRefunded+0.005>=received;
  const nothingReceived=known&&paidInPro<=0.005&&o.totalReceived<=0.005;
  const hasDocs=(docs||[]).some(d=>d&&d.svc===card.id);
  const reasons=[];
  if(kind==="partial"||o.financialStatus==="PARTIALLY_REFUNDED")reasons.push("partial");
  if(hasDocs)reasons.push("documents");
  if(shopifyDepositOpen(card))reasons.push("deposit");
  if(!(nothingReceived||refundProven))reasons.push("money");
  if(!stage||stage==="complete"||stage==="cancelled")reasons.push("closed");
  let patch={},action="review";
  if(stage==="cancelled")action="noted";
  else if(!reasons.length&&typeof PRO.serviceTransition==="function"){
    try{const t=PRO.serviceTransition(card,"cancelled",{at,reason:label});patch={cancelledAt:t.cancelledAt,cancelReason:t.cancelReason,workflowStage:t.workflowStage,workflowHistory:t.workflowHistory};action="cancelled"}catch(e){patch={};action="review"}
  }
  const fields=(Array.isArray(card.fields)?card.fields:[]).filter(f=>f&&f.label!==SHOPIFY_ALERT_LABEL).map(f=>f.label==="حالة الدفع في Shopify"?{...f,value:o.financialStatus||"—",internal:true}:f);
  fields.push({label:SHOPIFY_ALERT_LABEL,value:label+(action==="cancelled"?" · انلغى الطلب تلقائيًا":action==="review"?" · راجع الطلب":""),internal:true});
  patch.fields=fields;
  patch.shopifyChange={kind,sig,financialStatus:o.financialStatus,cancelled:o.cancelled,received:o.totalReceived,refunded:o.totalRefunded,updatedAt:o.updatedAt,at,action,reasons:action==="review"?reasons:[]};
  return {id:card.id,patch,kind,action,label,ref:card.shopifyRef||card.name||"طلب"};
}
async function syncShopifyOrders(fetchImpl){
  if(!canSyncWebOrders())return {ok:false,reason:"permission"};
  // Credential model follows current main's website sync (V8.8.1, owner:
  // «أجهزتي تكفي»): webSyncCredential() — the read key when one is held,
  // otherwise this device's «أجهزتي» key on the same read-only routes.
  const owner=pro.cur,cfg=shopifySyncConfig(),cred=webSyncCredential();
  if(!cred)return {ok:false,reason:"unconfigured"};
  const token=cred.token;
  let rows;
  try{rows=await shopifySyncFetchOrders(fetchImpl,webSyncApiBase(),token,cfg.lastSince)}catch(e){
    const m=e&&e.message,deviceRefused=!!(e&&e.webSyncDevice401===true);
    if(cred.kind==="device"){
      // Only the Worker's own 401 "device" answer signs this device out; any
      // other refusal (an older Worker, a blocked origin) or a network error
      // keeps the key — exactly as the website sync treats it.
      if(deviceRefused){webSyncForgetDevice(token);return {ok:false,reason:"device"}}
      return {ok:false,reason:m==="unauthorized"||m==="expired"?"unsupported":"connection"};
    }
    const reason=m==="expired"?"expired":m==="unauthorized"||deviceRefused?"unauthorized":"connection";
    if(reason!=="connection"&&webSyncOwner===owner&&webSyncToken===token)forgetWebSyncKey();
    return {ok:false,reason};
  }
  const still=webSyncCredential();
  if(pro.cur!==owner||!still||still.token!==token)return {ok:false,reason:"permission"};
  // From here on everything is synchronous (no await): plan on the latest
  // saved state, then write only if that state is still exactly what was
  // read. If another window saved in between, plan again on its data
  // (up to 3 times); never write over it.
  let latest,existing,added,newRefs,changed,cancelled,review,invalid,skipped,maxSince,changeAt,written=false;
  for(let attempt=0;attempt<3&&!written;attempt++){
    latest=shopifyLatestState();
    if(latest.bad)return {ok:false,reason:"storage"};
    if(latest.pro)pro=latest.pro;
    if(pro.cur!==owner)return {ok:false,reason:"permission"};
    const docs=latest.invs;
    existing=Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[];
    const seen=new Set([...existing.filter(x=>x.user===owner).map(x=>x.shopifyId).filter(Boolean),...cfg.refs]);
    const mine=new Map(existing.filter(x=>x&&x.user===owner&&x.shopifyId).map(x=>[x.shopifyId,x]));
    added=[];newRefs=[];invalid=0;skipped=0;maxSince=cfg.lastSince;changeAt=Date.now();
    const changes=new Map();let maxSinceMs=Date.parse(cfg.lastSince)||0;
    for(const row of rows){
      let o;
      try{o=parseShopifyOrder(row)}catch(e){invalid++;continue}
      const ms=Date.parse(o.updatedAt);
      if(ms>maxSinceMs){maxSinceMs=ms;maxSince=o.updatedAt}
      const card=mine.get(o.shopifyId);
      if(card){
        const prior=changes.get(card.id),base=prior?{...card,...prior.patch}:card;
        const ch=shopifyChangePlan(base,o,docs,changeAt);
        if(ch)changes.set(card.id,prior?{...ch,patch:{...prior.patch,...ch.patch}}:ch);
        skipped++;continue;
      }
      if(o.cancelled){if(!seen.has(o.shopifyId))newRefs.push(o.shopifyId);seen.add(o.shopifyId);skipped++;continue}
      if(seen.has(o.shopifyId)){skipped++;continue}
      seen.add(o.shopifyId);
      added.push(shopifyOrderDraft(o,owner));
    }
    changed=[...changes.values()];cancelled=changed.filter(x=>x.action==="cancelled").length;review=changed.filter(x=>x.action==="review").length;
    if(!added.length&&!changed.length){
      cfg.lastSyncAt=Date.now();cfg.lastSince=maxSince;
      cfg.refs=[...new Set([...cfg.refs,...newRefs])];
      saveShopifySyncConfig(cfg);
      return {ok:true,added:0,changed:0,cancelled:0,review:0,skipped,invalid,total:rows.length};
    }
    if(!shopifyStateUnchanged(latest))continue;
    const before=clone(pro);
    try{
      // Patch only the sync's own fields onto the latest card; price, paid and documents stay as saved.
      pro.serviceDrafts=[...existing.map(x=>{const c=x&&x.user===owner?changes.get(x.id):null;return c?{...x,...c.patch}:x}),...added];
      savePro();
    }catch(e){pro=before;return {ok:false,reason:"storage"}}
    written=true;
  }
  if(!written)return {ok:false,reason:"busy"};
  // The since mark advances only after the save, so a failed save re-reads the same changes.
  cfg.lastSyncAt=Date.now();cfg.lastSince=maxSince;
  cfg.refs=[...new Set([...cfg.refs,...newRefs,...added.map(d=>d.shopifyId)])];cfg.lastOkAt=Date.now();saveShopifySyncConfig(cfg);
  if(changed.length&&typeof audit!=="undefined"&&Array.isArray(audit)){
    try{
      for(const x of changed)audit.unshift({id:uid(),t:changeAt,by:(typeof curUser==="function"&&curUser()||{}).name||"",role:typeof curRole==="function"?curRole():"",text:x.ref+": "+x.label+(x.action==="cancelled"?" · انلغى تلقائيًا":x.action==="review"?" · يحتاج مراجعة":"")});
      if(audit.length>1000)audit.length=1000;
      if(typeof writeLS==="function"&&typeof K!=="undefined")writeLS(K.audit,audit);
    }catch(e){/* the change itself is saved on the card; the log entry is best-effort like other audit writes */}
  }
  return {ok:true,added:added.length,changed:changed.length,cancelled,review,skipped,invalid,total:rows.length};
}
/* END SHOPIFY ORDER SYNC */
/* BEGIN PRO DEVICES */
/* INCIRA PRO devices (V8.8.0, shared-ledger plan stage 1).
   The owner signs in each of their devices (iPhone, iPad, computer) with the
   admin password on the Worker's /pro/login and gets a device key. The key
   is kept on this device only (its own localStorage entry, never in a
   backup, an export, the audit log or a toast) and sent as a Bearer header
   to the pinned Worker. The password is sent once and never stored. This
   stage moves no business data: orders, invoices and money stay on the
   device exactly as before. Owner role only. */
const PRO_DEVICE_KEY="p3dcalc_pro_device_v1";
const PRO_DEVICE_TOKEN_RE=/^pd1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{43}$/;
function proDeviceToken(){try{const v=localStorage.getItem(PRO_DEVICE_KEY);return typeof v==="string"&&PRO_DEVICE_TOKEN_RE.test(v)?v:""}catch(e){return ""}}
// Returns whether this device now holds exactly what was asked (the key, or none).
function setProDeviceToken(v){
  try{if(v&&PRO_DEVICE_TOKEN_RE.test(v))localStorage.setItem(PRO_DEVICE_KEY,v);else localStorage.removeItem(PRO_DEVICE_KEY)}catch(e){}
  try{const now=localStorage.getItem(PRO_DEVICE_KEY);return v&&PRO_DEVICE_TOKEN_RE.test(v)?now===v:now===null}catch(e){return false}
}
function proDeviceGuessName(){
  const ua=typeof navigator!=="undefined"?String(navigator.userAgent||""):"";
  const touch=typeof navigator!=="undefined"&&navigator.maxTouchPoints>1;
  if(/iPhone|Android.+Mobile/.test(ua))return "آيفون";
  if(/iPad/.test(ua)||(/Macintosh/.test(ua)&&touch))return "آيباد";
  return "كمبيوتر";
}
async function proDeviceCall(path,{method="GET",body,token}={},fetchImpl=(u,o)=>fetch(u,o)){
  const headers={};
  if(token)headers.Authorization="Bearer "+token;
  if(body!==undefined)headers["Content-Type"]="application/json";
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{
    const r=await fetchImpl(WEB_SYNC_API_DEFAULT+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",credentials:"omit",redirect:"error",signal:controller.signal});
    let j=null;try{j=await r.json()}catch(e){}
    return {status:r.status,ok:r.ok&&!!j&&j.ok===true,data:j||{}};
  }catch(e){return {status:0,ok:false,data:{}}}
  finally{clearTimeout(timer)}
}
async function proDeviceLogin(password,name,fetchImpl){
  if(typeof password!=="string"||!password)return {ok:false,reason:"empty"};
  const prior=proDeviceToken(),owner=()=>typeof curRole!=="function"||curRole()==="owner";
  if(!owner())return {ok:false,reason:"denied"};
  const r=await proDeviceCall("/pro/login",{method:"POST",body:{password,device:String(name||"").slice(0,40)}},fetchImpl);
  if(r.ok&&PRO_DEVICE_TOKEN_RE.test(r.data.token||"")){
    const stale=!owner()||proDeviceToken()!==prior;
    if(!stale&&setProDeviceToken(r.data.token))return {ok:true,device:r.data.device};
    const clean=await proDeviceCall("/pro/logout",{method:"POST",token:r.data.token},fetchImpl);
    return {ok:false,reason:stale?"stale":"storage",cleanup:clean.ok||clean.status===401};
  }
  return {ok:false,reason:r.status===401?"login":r.status===429?"locked":r.status===409?"full":r.status===503?"unconfigured":"connection",retryAfter:r.data.retryAfter||0};
}
async function proDeviceList(fetchImpl){
  const token=proDeviceToken();if(!token)return {ok:false,reason:"signed-out"};
  const r=await proDeviceCall("/pro/devices",{token},fetchImpl);
  if(r.status===401){if(proDeviceToken()===token)setProDeviceToken("");return {ok:false,reason:"expired"}}
  if(!r.ok||!Array.isArray(r.data.devices))return {ok:false,reason:"connection"};
  return {ok:true,devices:r.data.devices,max:r.data.max};
}
async function proDeviceRevoke(id,fetchImpl){
  const token=proDeviceToken();if(!token)return {ok:false,reason:"signed-out"};
  const r=await proDeviceCall("/pro/devices/revoke",{method:"POST",token,body:{id}},fetchImpl);
  if(r.status===401){if(proDeviceToken()===token)setProDeviceToken("");return {ok:false,reason:"expired"}}
  if(r.ok&&r.data.current&&proDeviceToken()===token)setProDeviceToken("");
  return r.ok?{ok:true,current:!!r.data.current}:{ok:false,reason:r.status===404?"missing":"connection"};
}
async function proDeviceLogout(fetchImpl){
  const token=proDeviceToken();if(!token)return {ok:true};
  const r=await proDeviceCall("/pro/logout",{method:"POST",token},fetchImpl);
  // Forget the key here even if the server could not be reached; it can be removed from another device.
  // If the key could not be removed from this device, do not say it signed out.
  if(proDeviceToken()===token&&!setProDeviceToken(""))return {ok:false,stuck:true};
  return {ok:r.ok||r.status===401,offline:!r.ok&&r.status!==401};
}
const PRO_DEVICE_MSG={login:"كلمة المرور غلط",locked:"محاولات كثيرة، جرّب بعد شوي",full:"وصلت للحد الأقصى من الأجهزة، شيل جهاز قديم أول",unconfigured:"الدخول مو مفعّل في الخادم للحين",connection:"تعذر الاتصال — جرّب بعد شوي",empty:"اكتب كلمة المرور",stale:"تغير المستخدم أو الدخول أثناء الطلب، أعد فتح إعدادات الأجهزة.",denied:"إدارة الأجهزة للمالك بس.",storage:"ما قدر الجهاز يحفظ الدخول. إن ظهر الجهاز في أجهزتي فشيله من هناك وحاول مجددًا.",expired:"انتهى دخول هالجهاز، ادخل من جديد"};
function proDeviceDate(sec){try{return new Date(sec*1000).toLocaleDateString("en-GB",{day:"2-digit",month:"2-digit",year:"numeric"})}catch(e){return ""}}
async function renderProDevices(msg){
  const box=$("devBox");if(!box)return;
  if(typeof curRole==="function"&&curRole()!=="owner"){box.innerHTML='<p class="note">إدارة الأجهزة للمالك بس.</p>';return}
  const token=proDeviceToken();
  if(!token){
    box.innerHTML=(msg?'<p class="note bad">'+esc(msg)+'</p>':'')+'<div class="grid"><div class="full"><label for="devPass">كلمة مرور لوحة الإدارة</label><input id="devPass" type="password" autocomplete="current-password" maxlength="200"></div><div class="full"><label for="devName">اسم هالجهاز</label><input id="devName" type="text" maxlength="40"></div></div><div class="btnrow"><button type="button" class="btn2 pri2" id="devLogin">دخول هالجهاز</button></div>';
    $("devName").value=proDeviceGuessName();
    $("devLogin").onclick=async()=>{
      if(curRole()!=="owner")return;const pass=$("devPass"),btn=$("devLogin");btn.disabled=true;
      const res=await proDeviceLogin(pass.value,$("devName").value);
      pass.value="";btn.disabled=false;
      if(curRole()!=="owner")return;
      if(res.ok){toast("دخل هالجهاز ✓");renderProDevices();if(typeof autoSyncInbox==="function")autoSyncInbox(false)}else renderProDevices(PRO_DEVICE_MSG[res.reason]||PRO_DEVICE_MSG.connection);
    };
    return;
  }
  box.innerHTML='<p class="note">جاري التحميل…</p>';
  const res=await proDeviceList();
  if(curRole()!=="owner"||proDeviceToken()!==token&&res.ok)return;
  if(!res.ok){if(res.reason==="expired"||res.reason==="signed-out"){renderProDevices(PRO_DEVICE_MSG.expired);return}box.innerHTML='<p class="note bad">'+esc(PRO_DEVICE_MSG.connection)+'</p><div class="btnrow"><button type="button" class="btn2" id="devRetry">حاول مرة ثانية</button></div>';$("devRetry").onclick=()=>renderProDevices();return}
  box.innerHTML=(msg?'<p class="note">'+esc(msg)+'</p>':'')+'<ul class="clist">'+res.devices.map(d=>'<li><div><b>'+esc(d.name)+(d.current?' · هالجهاز':'')+'</b><small>دخل '+esc(proDeviceDate(d.createdAt))+' · آخر استخدام '+esc(proDeviceDate(d.lastSeenAt))+'</small></div>'+(d.current?'':'<button type="button" class="btn2 sm warn" data-dev-revoke="'+esc(d.id)+'">إزالة</button>')+'</li>').join("")+'</ul><div class="btnrow"><button type="button" class="btn2" id="devLogout">تسجيل خروج هالجهاز</button></div>';
  box.querySelectorAll("[data-dev-revoke]").forEach(b=>b.onclick=async()=>{
    if(curRole()!=="owner")return;const d=res.devices.find(x=>x.id===b.dataset.devRevoke);
    if(!d||!confirm("تشيل «"+d.name+"»؟ يطلع من التطبيق فورًا."))return;
    const r=await proDeviceRevoke(d.id);
    if(r.ok)renderProDevices("انشال «"+d.name+"»");else renderProDevices(PRO_DEVICE_MSG[r.reason]||PRO_DEVICE_MSG.connection);
  });
  $("devLogout").onclick=async()=>{if(curRole()!=="owner")return;const r=await proDeviceLogout();if(r.stuck){toast("ما قدرت أمسح الدخول من هالجهاز، جرّب مرة ثانية");return}renderProDevices(r.offline?"طلعت من هالجهاز. ما وصلنا للخادم، فشيله من جهاز ثاني لو لزم":"")};
}
/* END PRO DEVICES */
/* BEGIN LEDGER */
/* «الدفتر الواحد» — stage 2 (V8.11.0) + stage 3 (V9.1.0). Print orders,
   service orders, spools, the stock log, the shopping list and customer
   notes sync through the Worker's /pro/ledger with this device's
   «أجهزتي» key — and since stage 3 the financial documents, the expenses
   and the audit log sync through the same ledger too. The app keeps
   working on its own data and localStorage as before; ledger-core.js
   turns the differences into versioned writes. Off by default on every
   device: the owner turns it on in Settings, a full backup file is made
   first, and nothing is deleted from the device. A financial record with
   an unresolved conflict counts in no total until the owner settles it.
   Turning it off leaves the device working on its own data exactly as
   before. */
const LEDGER_LS="p3dcalc_ledger_v1",LEDGER_ON_LS="p3dcalc_ledger_on_v1",LEDGER_JOURNAL_LS="p3dcalc_ledger_journal_v1";
const LG=typeof IncLedger!=="undefined"?IncLedger:null;
let ledgerEnableStep=0; // 0 off, 1 asked to turn on, 2 backup done
let ledger=null,ledgerSecondary=false,ledgerBusy=false,ledgerAgain=false,ledgerTimer=0,ledgerApplying=false,ledgerMsg="",ledgerBlockedAt=0;
// The last ledger state that is really on the device (F14): after any
// failed save the sync goes back to it, so no cursor or version moves ahead
// of the data that was saved.
let ledgerDurable=null,ledgerFinanceReady=false,ledgerFinanceBusy=false;
function ledgerLoad(){
  let raw=null;try{raw=JSON.parse(localStorage.getItem(LEDGER_LS)||"null")}catch(e){raw=null}
  let journal=null;try{journal=JSON.parse(localStorage.getItem(LEDGER_JOURNAL_LS)||"null")}catch(e){journal=null}
  if(LG&&journal){
    // A save stopped half way last time: keep only the sync marks the saved
    // records back up (F14), save that, then drop the journal.
    const fixed=LG.recover(raw,journal,ledgerCols);
    try{localStorage.setItem(LEDGER_LS,JSON.stringify(fixed));localStorage.removeItem(LEDGER_JOURNAL_LS);raw=JSON.parse(JSON.stringify(fixed))}
    catch(e){ledger=fixed;ledgerDurable=raw;ledgerStoreFailed=true;return}
  }
  ledger=LG?LG.loadState(raw):null;
  ledgerDurable=raw;
}
function ledgerRevert(){if(LG)ledger=LG.loadState(ledgerDurable?JSON.parse(JSON.stringify(ledgerDurable)):null)}
// The ledger's records on screen go back to what is saved on the device, so
// memory never holds pulled or merged copies the saved state knows nothing of.
function ledgerReloadData(){
  try{
    const sp=readLS(K.spl,[]);spools=Array.isArray(sp)?sp:[];spools.forEach(x=>{if(x.empty==null)x.empty=num(S.emptyG,250);x.left=num(x.left);x.size=num(x.size,1000)||1000});
    const jb=readLS(K.jobs,[]);jobs=Array.isArray(jb)?jb:[];jobs.forEach(migrateJob);
    const lg=readLS(K.log,[]);log=Array.isArray(lg)?lg:[];
    const sh=readLS(K.shop,[]);shop=Array.isArray(sh)?sh:[];
    const iv=readLS(K.inv,[]);invs=Array.isArray(iv)?iv:[];
    const ex=readLS(K.exp,[]);exps=Array.isArray(ex)?ex:[];
    const au=readLS(K.audit,[]);audit=Array.isArray(au)?au:[];
    pro={users:[],cur:"",tasks:[],acc:[],...readLS(K.pro,{})};if(!Array.isArray(pro.users))pro.users=[];if(!Array.isArray(pro.tasks))pro.tasks=[];if(!Array.isArray(pro.acc))pro.acc=[];if(!isRecord(pro.cust))pro.cust={};if(!Array.isArray(pro.plan))pro.plan=[];
  }catch(e){}
  if(typeof refreshAll==="function")try{refreshAll()}catch(e){}
}
// Returns true only when the ledger state is really on the device. Nothing
// goes up, and no state is saved over device data that failed to save,
// unless this holds (F11).
let ledgerStoreFailed=false;
function ledgerSave(){
  if(!ledger)return false;
  if(typeof storageBlocked!=="undefined"&&storageBlocked){ledgerStoreFailed=true;return false}
  const text=JSON.stringify(ledger);
  try{localStorage.setItem(LEDGER_LS,text);if(ledger.on)localStorage.setItem(LEDGER_ON_LS,"1");else localStorage.removeItem(LEDGER_ON_LS)}
  catch(e){ledgerStoreFailed=true;return false}
  ledgerDurable=JSON.parse(text);ledgerStoreFailed=false;return true;
}
const ledgerCols={get(kind){
  if(kind==="job")return jobs;
  if(kind==="spool")return spools;
  if(kind==="stock")return log;
  if(kind==="shop")return shop;
  if(kind==="doc")return invs;
  if(kind==="exp")return exps;
  if(kind==="aud")return audit;
  if(kind==="acc"){if(!Array.isArray(pro.acc))pro.acc=[];return pro.acc}
  if(kind==="svc"){if(!Array.isArray(pro.serviceDrafts))pro.serviceDrafts=[];return pro.serviceDrafts}
  if(kind==="cust"){if(!isRecord(pro.cust))pro.cust={};return pro.cust}
  return null;
}};
const LEDGER_SAVE_KEYS={job:()=>[K.jobs,jobs],svc:()=>[K.pro,pro],cust:()=>[K.pro,pro],acc:()=>[K.pro,pro],spool:()=>[K.spl,spools],stock:()=>[K.log,log],shop:()=>[K.shop,shop],doc:()=>[K.inv,invs],exp:()=>[K.exp,exps],aud:()=>[K.audit,audit]};
/* Stage 3: the financial records an unresolved ledger conflict is
   holding out of every total on this device (ledger-core finExcluded).
   The owner cash snapshot takes the sets themselves; the reports take
   the expenses with the held ones filtered out. With the ledger off or
   no conflict waiting, both are the device's own records, unchanged. */
function ledgerFinExcluded(){if(!LG||!ledger)return null;try{return LG.finExcluded(ledger)}catch(e){return null}}
function finExps(){const x=ledgerFinExcluded();if(!x||!x.exp.size)return exps;return exps.filter(e=>!x.exp.has(e.id))}
/* The documents twin of finExps (review F01): every sum over invoices
   and receipts in the app reads through here — the period tax totals in
   renderInvs and the per-order receipt sums below — so a document an
   unresolved conflict is holding out is inside no sum either, exactly
   like the expenses. With the ledger off or no conflict waiting, this is
   the device's own documents array, unchanged. Call sites resolve it
   through the same typeof guard ownerCash uses for ledgerFinExcluded,
   so a context carrying the document code without the ledger section
   sums the device's own documents, as it always did. */
function finDocs(){const x=ledgerFinExcluded();if(!x||!x.doc.size)return invs;return invs.filter(d=>!x.doc.has(d.id))}
/* The ledger's records and the state that says they are synced go to the
   device together (F14): the target state is written to a journal first,
   then the records and the state in one save that is undone as a whole if
   any part fails, then the journal is removed. If the app stops half way,
   ledgerLoad() uses the journal to keep only marks the saved records back
   up. Returns true only when both are on the device. */
function ledgerCommit(kinds){
  if(!ledger)return false;
  if(typeof storageBlocked!=="undefined"&&storageBlocked){ledgerStoreFailed=true;return false}
  if(typeof ledgerWriteBlocked==="function"&&ledgerWriteBlocked())return false;
  const seen=new Set(),entries=[];
  for(const k of kinds){const e=LEDGER_SAVE_KEYS[k]&&LEDGER_SAVE_KEYS[k]();if(e&&!seen.has(e[0])){seen.add(e[0]);entries.push(e)}}
  if(!entries.length)return ledgerSave();
  const text=JSON.stringify(ledger);
  // The journal: the state being saved and the hash of each record copy
  // being saved whose marks change, so a half save can be told apart.
  try{localStorage.setItem(LEDGER_JOURNAL_LS,JSON.stringify(LG.journal(ledgerDurable,ledger,ledgerCols)))}catch(e){ledgerStoreFailed=true;return false}
  ledgerApplying=true;
  try{persistEntries([...entries,[LEDGER_LS,ledger]])}
  catch(e){ledgerStoreFailed=true;if(!storageBlocked)try{localStorage.removeItem(LEDGER_JOURNAL_LS)}catch(e2){}return false} // undone as a whole; a journal left after a failed undo is used on the next open
  finally{ledgerApplying=false}
  try{localStorage.removeItem(LEDGER_JOURNAL_LS)}catch(e){}
  try{if(ledger.on)localStorage.setItem(LEDGER_ON_LS,"1");else localStorage.removeItem(LEDGER_ON_LS)}catch(e){}
  ledgerDurable=JSON.parse(text);ledgerStoreFailed=false;return true;
}
function ledgerPersist(kinds){
  const seen=new Set(),entries=[];
  for(const k of kinds){const e=LEDGER_SAVE_KEYS[k]&&LEDGER_SAVE_KEYS[k]();if(e&&!seen.has(e[0])){seen.add(e[0]);entries.push(e)}}
  if(!entries.length)return;
  ledgerApplying=true;
  try{persistEntries(entries)}finally{ledgerApplying=false}
}
/* Service orders carry the profile that made them (x.user), and profile ids
   are made on each device. On the way to the ledger the owner's profile is
   sent as "@owner" and on the way back it becomes this device's owner
   profile, so the owner sees service orders made on any of their devices.
   Other profiles are sent as they are. The copy on the device never changes. */
const LEDGER_OWNER="@owner";
function ledgerOwnerIds(){const ids=new Set([""]);for(const u of pro.users||[])if(u&&u.role==="owner")ids.add(u.id);return ids}
function ledgerLocalOwner(){const me=(pro.users||[]).find(u=>u.id===pro.cur);if(!me||me.role==="owner")return pro.cur||"";return ((pro.users||[]).find(u=>u.role==="owner")||{}).id||""}
function ledgerToWire(kind,rec){
  if(kind!=="svc"||!rec||typeof rec!=="object"||!ledgerOwnerIds().has(rec.user??""))return rec;
  return {...rec,user:LEDGER_OWNER};
}
function ledgerFromWire(kind,data){
  if(kind!=="svc"||!data||typeof data!=="object"||data.user!==LEDGER_OWNER)return data;
  return {...data,user:ledgerLocalOwner()};
}
const ledgerIn=r=>r&&typeof r==="object"&&r.data&&typeof r.data==="object"?{...r,data:ledgerFromWire(r.kind,r.data)}:r;
// Two devices that fetched the same website order before they synced each
// made a draft for it. Keep the one with the smaller id on every device (so
// all devices agree) when both are still untouched website drafts.
function ledgerDedupeWebDrafts(){
  const list=Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[];
  const byWeb=new Map(),drop=[];
  for(const x of list){
    if(!x||x.status!=="web-pending"||!x.webId||Number(x.price)||Number(x.paid))continue;
    const k=x.user+"\u0000"+x.webId,keep=byWeb.get(k);
    if(!keep){byWeb.set(k,x);continue}
    const [stay,go]=String(keep.id)<String(x.id)?[keep,x]:[x,keep];
    byWeb.set(k,stay);drop.push(go);
  }
  if(!drop.length)return false;
  for(const d of drop){const i=list.indexOf(d);if(i>=0)list.splice(i,1)}
  ledger.heldOk=[...(ledger.heldOk||[]),...drop.map(d=>({kind:"svc",id:d.id}))];
  return true;
}
// Another window of the app on this device: with the ledger on, only the
// first window may save, so an older copy in a second window can never be
// written over a newer one (the two-window problem).
function ledgerWriteBlocked(){
  if(!ledgerSecondary)return false;
  try{return localStorage.getItem(LEDGER_ON_LS)==="1"}catch(e){return false}
}
function ledgerBlockedNotice(){
  const now=Date.now();if(now-ledgerBlockedAt<4000)return;ledgerBlockedAt=now;
  if(typeof toast==="function")toast("ما انحفظ: التطبيق مفتوح في نافذة ثانية على هالجهاز. كمّل هناك.");
}
function ledgerShowSecondary(){
  if(!ledgerWriteBlocked()||document.getElementById("ledgerSecondaryBar"))return;
  const bar=document.createElement("div");bar.id="ledgerSecondaryBar";bar.setAttribute("role","alert");bar.dir="rtl";
  bar.style.cssText="position:sticky;top:0;z-index:9000;background:#7A1322;color:#fff;padding:10px 14px;font:15px system-ui;line-height:1.6";
  bar.textContent="التطبيق مفتوح في نافذة ثانية على هالجهاز، فهالنافذة للعرض بس وأي تغيير هنا ما ينحفظ. سكّرها وكمّل في الثانية، أو سكّر الثانية وحدّث هنا. ";
  const b=document.createElement("button");b.type="button";b.className="btn2";b.textContent="تحديث";b.onclick=()=>location.reload();
  bar.append(b);document.body.prepend(bar);
}
function ledgerTakeLock(){
  try{
    if(typeof navigator==="undefined"||!navigator.locks||typeof navigator.locks.request!=="function")return;
    navigator.locks.request("incira-pro-ledger",{ifAvailable:true},lock=>{
      if(!lock){ledgerSecondary=true;ledgerShowSecondary();renderLedger();return}
      return new Promise(()=>{}); // held while this window is open
    }).catch(()=>{});
  }catch(e){}
}
const ledgerActive=()=>!!(LG&&ledger&&ledger.on&&!ledgerSecondary&&proDeviceToken());
function ledgerSoon(){
  if(ledgerApplying||!ledgerActive())return;
  clearTimeout(ledgerTimer);ledgerTimer=setTimeout(()=>{ledgerSync()},2000);
}
const LEDGER_MSG={storage:"ما قدرت أحفظ على هالجهاز، فوقفت الرفع للدفتر عشان ما يضيع شي. بيانات الجهاز ما تغيّرت؛ صدّر نسخة احتياطية وفضّي مساحة، وبعدين جرّب «زامن الحين».",expired:"دخول هالجهاز انتهى. ادخل من «أجهزتي» مرة ثانية، وتغييراتك محفوظة على الجهاز.",connection:"ما قدرت أوصل للدفتر. تغييراتك محفوظة على الجهاز وبترتفع أول ما يرجع النت.",paused:"الدفتر موقوف مؤقتًا. تغييراتك محفوظة على الجهاز وبترتفع أول ما يرجع.",full:"الدفتر وصل حده. تغييراتك الجديدة محفوظة على الجهاز بس.",invalid:"بعض السجلات ما قبلها الدفتر، وهي محفوظة على هالجهاز.",conflicts:"فيه تعارضات كثيرة تنتظرك تحت، فوقفت الرفع لين تراجعها. تغييراتك محفوظة على الجهاز."};
function ledgerFail(r){
  ledgerFinanceReady=false;
  ledgerMsg=r.status===401?LEDGER_MSG.expired:LEDGER_MSG.connection;
  return {ok:false,reason:r.status===401?"expired":"connection"};
}
// The order open in the calculator changed on another device: saving the
// open copy would put old values (the amount paid among them) back over the
// newer ones, so the save is stopped until the order is opened again.
function ledgerMarkStaleDraft(touched){
  if(!draft||!draft.editId||!Array.isArray(touched))return;
  if(!touched.some(t=>t.kind==="job"&&t.id===draft.editId))return;
  if(draft.ledgerStale)return;
  draft.ledgerStale=true;
  try{writeLS(K.draft,draft)}catch(e){}
  if(typeof toast==="function")toast("الطلب اللي تعدّله تغيّر من جهاز ثاني. افتحه من الطلبات من جديد قبل ما تحفظ.");
}
async function ledgerSyncOnce(fetchImpl){
  const token=proDeviceToken();
  const changed=new Set();let conflicts=0,refused=0,unauthorized=false;
  // The pulled data is saved before the state that says it is synced; if
  // the data could not be saved, the state is not saved either.
  // After a failed save nothing more is saved this round, and the state goes
  // back to the last one on the device (F14).
  let failed=false;
  const storeStop=()=>{failed=true;changed.clear();ledgerRevert();ledgerReloadData();ledgerStoreFailed=true;ledgerMsg=LEDGER_MSG.storage;return {ok:false,reason:"storage"}};
  const finish=()=>{
    if(failed){ledgerStoreFailed=true;ledgerMsg=LEDGER_MSG.storage;return}
    if(changed.size){if(!ledgerCommit(changed)){storeStop();return}if(typeof refreshAll==="function")refreshAll()}
    else if(!ledgerSave())storeStop();
  };
  try{
    for(let page=0;page<100;page++){
      const r=await proDeviceCall("/pro/ledger?financeProtocol=2&since="+ledger.cursor,{token},fetchImpl);
      if(!r.ok||!Array.isArray(r.data.records))return ledgerFail(r);
      ledgerFinanceReady=r.data.financeProtocol===2;
      if(ledgerFinanceReady&&!ledger.financeNegotiated){ledger.financeNegotiated=true;if(ledger.cursor!==0){ledger.cursor=0;continue}}
      if(!ledgerFinanceReady)ledger.financeNegotiated=false;
      const res=LG.applyPull(ledger,ledgerCols,r.data.records.filter(x=>ledgerFinanceReady||!["doc","exp","aud","finlock"].includes(x.kind)).map(ledgerIn));
      res.changed.forEach(k=>changed.add(k));conflicts+=res.conflicts;refused+=res.skipped;
      ledgerMarkStaleDraft(res.touched);
      if(Number.isSafeInteger(r.data.cursor)&&r.data.cursor>=ledger.cursor)ledger.cursor=r.data.cursor;
      ledger.paused=r.data.paused===true;
      if(r.data.usage&&typeof r.data.usage==="object")ledger.usage=r.data.usage;
      if(!r.data.more)break;
    }
    if(changed.has("svc")&&ledgerDedupeWebDrafts())changed.add("svc");
    LG.ensureClient(ledger);
    if(!(changed.size?ledgerCommit(changed):ledgerSave()))return storeStop(); // the pulled records and the state that says they are synced, together
    const {ops,held,stopped,tooBig}=LG.diff(ledger,ledgerCols);
    let queued=0;
    if(stopped)queued=1;
    if(!ledger.paused&&!stopped){
      for(const batch of LG.batches(ops.filter(x=>ledgerFinanceReady||!["doc","exp","aud"].includes(x.kind)))){
        LG.markSent(ledger,batch);
        if(!ledgerSave())return storeStop(); // the attempt is on record before it leaves the device, or it does not leave
        const r=await proDeviceCall("/pro/ledger/push",{method:"POST",body:{client:ledger.client,printSyncProtocol:1,financeProtocol:2,ops:batch.map(op=>LG.wire(op,ledgerToWire))},token},fetchImpl);
        if(!r.ok||!Array.isArray(r.data.results)||r.data.results.length!==batch.length)return ledgerFail(r);
        batch.forEach((op,i)=>{
          const res=r.data.results[i]&&r.data.results[i].record?{...r.data.results[i],record:ledgerIn({kind:op.kind,...r.data.results[i].record})}:r.data.results[i];
          const x=LG.applyResult(ledger,ledgerCols,op,res);
          if(x.changed){changed.add(op.kind);ledgerMarkStaleDraft([{kind:op.kind,id:op.id}])}
          if(x.conflict)conflicts++;
          if(res&&res.status==="paused"){ledger.paused=true;queued++}
          else if(res&&res.status==="unauthorized"){queued++;unauthorized=true}
          else if(res&&(res.status==="full"||res.status==="invalid"))refused++;
        });
        if(!(changed.size?ledgerCommit(changed):ledgerSave()))return storeStop();
        if(ledger.paused||unauthorized||LG.openConflicts(ledger)>=LG.CONFLICT_STOP)break;
      }
    }else if(!stopped)queued=ops.length;
    if(!held.length&&!queued&&!ledger.paused)ledger.initial=false;
    ledger.last=Date.now();
    ledgerMsg=unauthorized?LEDGER_MSG.expired:ledger.paused?LEDGER_MSG.paused:(stopped||LG.openConflicts(ledger)>=LG.CONFLICT_STOP)?LEDGER_MSG.conflicts:refused||(tooBig&&tooBig.length)?LEDGER_MSG.invalid:"";
    if(!ledger.paused)ledger.lastOk=ledger.last;
    let again=false;
    try{again=!ledger.paused&&!unauthorized&&!stopped&&LG.diff(JSON.parse(JSON.stringify(ledger)),ledgerCols).ops.length>0}catch(e){}
    return {ok:true,conflicts,held:held.length,refused,again};
  }finally{finish()}
}
async function ledgerSync(fetchImpl){
  if(!ledgerActive())return {ok:false,reason:"off"};
  if(ledgerBusy){ledgerAgain=true;return {ok:false,reason:"busy"}}
  ledgerBusy=true;let r={ok:true};
  // Another round when saves happened meanwhile, or when this round merged
  // amounts or settled conflicts that now have to go up (at most 3 rounds).
  try{let rounds=0;do{ledgerAgain=false;r=await ledgerSyncOnce(fetchImpl);rounds++}while(r.ok&&(ledgerAgain||r.again)&&rounds<3)}
  catch(e){ledgerMsg=LEDGER_MSG.connection;r={ok:false,reason:"error"}}
  finally{ledgerBusy=false;renderLedger()}
  return r;
}
function ledgerName(kind,rec){
  if(!rec||typeof rec!=="object")return "";
  const n=kind==="spool"?[rec.mat,rec.color].filter(Boolean).join(" "):kind==="acc"?rec.name:kind==="shop"?rec.text:kind==="stock"?rec.note||rec.mat:kind==="doc"?(rec.no||rec.name):rec.name||rec.title||rec.customer||rec.text;
  return String(n||"").slice(0,60);
}
const LEDGER_KIND_AR={job:"طلب",svc:"طلب خدمة",spool:"بكرة",acc:"صنف في مخزون الإكسسوارات",stock:"حركة مخزون",shop:"غرض في قائمة المشتريات",cust:"ملاحظة عميل",doc:"مستند مالي",exp:"مصروف",aud:"قيد تدقيق"};
function ledgerConflictText(c){
  const what=LEDGER_KIND_AR[c.kind]||"سجل",name=ledgerName(c.kind,c.mine||c.theirs)||(c.kind==="cust"?String(c.rid).replace(/^n:/,""):"");
  const label=what+(name?" «"+name+"»":"");
  if(c.note==="fin-shared")return label+" متعارض بين الأجهزة؛ نسخة الدفتر: "+(c.theirs?String(c.theirs.amt??c.theirs.total??""):"محذوف/غير صادر")+"؛ النسخة المقترحة: "+(c.mine?String(c.mine.amt??c.mine.total??""):"حذف")+". لا يدخل المجاميع حتى قرار المالك.";
  if(c.note==="print-sync-review")return label+" تغيّر بسبب ربط طبعة. النسخة السابقة محفوظة للمراجعة؛ سوّ المخزون بالوزن دون إعادة الخصم.";
  const finNote=(c.kind==="doc"||c.kind==="exp")?" ما يدخل أي مجموع لين تحسمه.":"";
  if(c.note==="kept-theirs")return label+" تغيّر من جهاز ثاني، فخليت النسخة الأحدث وحفظت نسخة هالجهاز هنا."+finNote;
  if(c.note==="kept-mine")return label+" كان على هالجهاز أحدث، فرفعته وحفظت النسخة الثانية هنا."+finNote;
  if(c.note==="fin-deleted-elsewhere")return label+" انحذف من جهاز ثاني، وخليته لأنك عدّلته هنا. ما يدخل أي مجموع لين تراجعه.";
  if(c.note==="fin-changed-after-delete")return label+" حذفته هنا بس تعدّل من جهاز ثاني، فرجّعته. ما يدخل أي مجموع لين تراجعه.";
  if(c.note==="aud-tombstoned")return label+" محذوف من الدفتر، وخليته على هالجهاز: سجل التدقيق ما ينمسح بالمزامنة.";
  if(c.note==="deleted-elsewhere")return label+" انحذف من جهاز ثاني، وخليته لأنك عدّلته هنا.";
  if(c.note==="changed-elsewhere-after-delete")return label+" حذفته هنا بس تعدّل من جهاز ثاني، فرجّعته.";
  return label+" فيه تعارض.";
}
function renderLedger(){
  const box=typeof document!=="undefined"&&document.getElementById("ledgerBox");if(!box)return;
  if(!LG||!ledger){box.innerHTML='<p class="note">الدفتر الواحد مو متاح في هالنسخة.</p>';return}
  const owner=typeof curRole!=="function"||curRole()==="owner";
  if(ledgerSecondary){box.innerHTML='<p class="note bad">التطبيق مفتوح في نافذة ثانية على هالجهاز. كمّل هناك.</p>';return}
  if(!proDeviceToken()){box.innerHTML='<p class="note">ادخل هالجهاز من «أجهزتي» فوق أول.</p>'+(ledger.on?'<p class="note">الدفتر الواحد شغّال على هالجهاز، وبيكمل أول ما تدخل.</p>':'');return}
  if(!ledger.on){
    if(!owner){box.innerHTML='<p class="note">تشغيل الدفتر الواحد للمالك بس.</p>';return}
    // V8.11.1: the steps are buttons in this card, not a confirm() box (an
    // installed iPhone app can show nothing for it), and the backup is its
    // own tap, so the share sheet opens straight from that tap.
    if(ledgerEnableStep===0){
      box.innerHTML='<p class="note">قبل التشغيل بنزّل لك نسخة احتياطية كاملة، وبعدها أرفع بيانات هالجهاز للدفتر مرة وحدة. ما ينمسح شي من هالجهاز.</p><div class="btnrow"><button type="button" class="btn2 pri2" id="ledgerOn">شغّل الدفتر الواحد على هالجهاز</button></div>';
      document.getElementById("ledgerOn").onclick=()=>{ledgerEnableStep=1;renderLedger()};
      return;
    }
    const steps='<ol class="note"><li>أول شي تنزّل نسخة احتياطية كاملة وتحفظها.</li><li>بعدها أرفع طلبات هالجهاز ومخزونه وملاحظات العملاء للدفتر مرة وحدة.</li></ol><p class="note">ما ينمسح شي من هالجهاز، وتقدر تطفيه من هنا متى ما بغيت. والفواتير والسندات والمصاريف وسجل التدقيق تتزامن بعد (المرحلة 3): أي سجل مالي فيه تعارض بين أجهزتك يوقف بره المجاميع لين تحسمه بنفسك من قائمة التعارضات.</p>';
    if(ledgerEnableStep===1){
      box.innerHTML=steps+'<div class="btnrow"><button type="button" class="btn2 pri2" id="ledgerBackup">١. نزّل النسخة الاحتياطية</button><button type="button" class="btn2" id="ledgerCancel">لا، خلّه مطفي</button></div>';
      document.getElementById("ledgerBackup").onclick=async()=>{
        const ok=await $("expJson").onclick(); // straight from the tap
        if(!ok){toast("النسخة الاحتياطية ما اكتملت، فما شغّلت شي");return}
        ledgerEnableStep=2;renderLedger();
      };
    }else{
      box.innerHTML='<p class="note good">النسخة الاحتياطية جاهزة. تأكد إنك حفظتها (مثلًا في iCloud Drive).</p>'+steps+'<div class="btnrow"><button type="button" class="btn2 pri2" id="ledgerGo">٢. ارفع بيانات هالجهاز وشغّله</button><button type="button" class="btn2" id="ledgerCancel">لا، خلّه مطفي</button></div>';
      document.getElementById("ledgerGo").onclick=()=>ledgerEnable();
    }
    document.getElementById("ledgerCancel").onclick=()=>{ledgerEnableStep=0;renderLedger()};
    return;
  }
  let pending=0;try{pending=LG.diff(JSON.parse(JSON.stringify(ledger)),ledgerCols).ops.length}catch(e){}
  const when=ledger.lastOk?new Date(ledger.lastOk):null;
  const at=when?String(when.getHours()).padStart(2,"0")+":"+String(when.getMinutes()).padStart(2,"0"):"";
  let html='<p class="note">'+(ledgerBusy?"جاري المزامنة…":at?"شغّال · آخر مزامنة "+esc(at):"شغّال")+(pending?" · "+pending+" تغيير بيرتفع":"")+'</p>';
  if(ledger.finIssue&&owner)html+='<p class="note bad">عملية مالية بانتظار تأكيد الخادم: '+esc(ledger.finIssue.payload.doc.no)+' · '+esc(String(ledger.finIssue.payload.doc.amt??ledger.finIssue.payload.doc.total))+'</p><button class="btn2" id="ledgerFinRetry" type="button">تحقق وأكمل العملية نفسها</button>';
  if(!ledgerFinanceReady)html+='<p class="note bad">المزامنة المالية تحتاج خادمًا متوافقًا واتصالًا؛ إصدار المستندات المتزامنة ينتظر التحقق.</p>';
  if(ledgerMsg)html+='<p class="note bad">'+esc(ledgerMsg)+'</p>';
  if(owner&&ledger.held.length)html+='<div class="card"><p class="note bad">انحذف من هالجهاز '+ledger.held.length+' سجل مرة وحدة، وما حذفتهم من الدفتر للحين.</p><div class="btnrow"><button type="button" class="btn2" id="ledgerHeldBack">رجّعهم لهالجهاز</button><button type="button" class="btn2" id="ledgerHeldOk">احذفهم من الدفتر بعد</button></div></div>';
  const open=ledger.conflicts.filter(c=>!c.resolved),info=ledger.conflicts.filter(c=>c.resolved&&!c.seen);
  if(open.length||info.length){
    html+='<h3>تعارضات</h3><ul class="clist">'+[...open,...info].slice(0,15).map(c=>'<li><div><p>'+esc(ledgerConflictText(c))+'</p><small>'+esc(new Date(c.at).toLocaleString("ar"))+'</small></div><div class="btnrow">'+(owner&&!c.resolved&&c.mine&&c.note!=="print-sync-review"&&!(c.shared&&(c.mine?.kind==="rcp"||c.theirs?.kind==="rcp"))?'<button type="button" class="btn2 sm" data-ledger-mine="'+esc(c.id)+'">رجّع نسخة هالجهاز</button>':'')+(owner?'<button type="button" class="btn2 sm" data-ledger-ok="'+esc(c.id)+'">'+(c.shared&&!c.resolved?'اعتماد الدفتر':'تمام')+'</button>':'')+'</div></li>').join("")+'</ul>';
  }
  if(owner&&open.filter(c=>!c.shared).length>1)html+='<div class="btnrow"><button type="button" class="btn2" id="ledgerOkAll">تمام للكل (أخلي النسخ اللي على الشاشة)</button></div>';
  if(ledger.quarantined)html+='<p class="note bad">'+ledger.quarantined+' سجل من الدفتر ما قدرت أعرضه على هالجهاز لأن شكله غير سليم. ما خزنته هنا عشان ما يخرب التطبيق، ونسخته محفوظة في الدفتر.</p>';
  const u=ledger.usage;
  if(u&&u.maxRows&&(u.rows>=u.maxRows*0.8||u.history>=u.maxHistory*0.8))html+='<p class="note bad">الدفتر قرّب يمتلي: '+esc(String(u.rows))+' من '+esc(String(u.maxRows))+' سجل، و'+esc(String(u.history))+' من '+esc(String(u.maxHistory))+' نسخة قديمة.</p>';
  html+='<div class="btnrow"><button type="button" class="btn2" id="ledgerNow">زامن الحين</button>'+(owner?'<button type="button" class="btn2" id="ledgerOff">طفّه على هالجهاز</button>':'')+'</div>';
  box.innerHTML=html;
  const q=id=>document.getElementById(id);
  if(q("ledgerFinRetry"))q("ledgerFinRetry").onclick=async()=>{if(!ledgerIsOwner()||!ledger.finIssue)return;const pending=ledger.finIssue;try{await ledgerCommitDocument(()=>{throw Error("missing frozen request")},pending.action,pending.ref);toast("تأكدت العملية المالية.");renderLedger()}catch(e){toast("العملية لم تتأكد؛ لم يصدر مستند إضافي.")}};
  if(q("ledgerNow"))q("ledgerNow").onclick=()=>{ledgerSync();renderLedger()};
  if(q("ledgerOff"))q("ledgerOff").onclick=()=>{if(ledgerIsOwner())ledgerDisable()};
  if(q("ledgerOkAll"))q("ledgerOkAll").onclick=()=>{if(!ledgerIsOwner())return;if(!confirm("بخلي كل السجلات على النسخ اللي تشوفها الحين. نسخ هالجهاز تظل محفوظة في القائمة لين تتراكم. أكمل؟"))return;LG.dismissAll(ledger);ledgerSave();renderLedger();ledgerSync()};
  if(q("ledgerHeldBack"))q("ledgerHeldBack").onclick=()=>{if(!ledgerIsOwner())return;LG.restoreHeld(ledger);ledgerSave();ledgerSync()};
  if(q("ledgerHeldOk"))q("ledgerHeldOk").onclick=()=>{if(!ledgerIsOwner())return;if(!confirm("بحذف "+ledger.held.length+" سجل من الدفتر، يعني من كل أجهزتك. نسخهم تظل محفوظة في سجل الدفتر. أكمل؟"))return;LG.allowHeld(ledger);ledgerSave();ledgerSync()};
  box.querySelectorAll("[data-ledger-mine]").forEach(b=>b.onclick=async()=>{if(!ledgerIsOwner())return;const c=ledger.conflicts.find(x=>x.id===b.dataset.ledgerMine);if(c?.shared){await ledgerResolveMoney(c,"candidate");return}if(LG.restoreMine(ledger,ledgerCols,b.dataset.ledgerMine)){ledgerPersist(LG.KINDS);ledgerSave();refreshAll();ledgerSync();toast("رجّعت نسخة هالجهاز، وبترتفع للدفتر")}});
  box.querySelectorAll("[data-ledger-ok]").forEach(b=>b.onclick=async()=>{if(!ledgerIsOwner())return;const c=ledger.conflicts.find(x=>x.id===b.dataset.ledgerOk);if(c?.shared&&!c.resolved){await ledgerResolveMoney(c,"server");return}if(c){if(!c.resolved&&!LG.dismissConflict(ledger,c.id))return;c.seen=true;ledgerSave();renderLedger()}});
}
function ledgerIsOwner(){return typeof curRole!=="function"||curRole()==="owner"}
function ledgerOwnerPassword(){
  return new Promise(resolve=>{
    let settled=false;const finish=value=>{if(!settled){settled=true;resolve(value)}};
    sheet("تأكيد المالك",'<p class="note">لحسم التعارض المالي، أدخل كلمة مرور المالك.</p><label>كلمة المرور</label><div class="in"><input type="password" autocomplete="current-password" data-fin-password></div><button type="button" class="btn2 pri2 full" data-fin-confirm>تأكيد</button>',body=>{
      const input=body.querySelector("[data-fin-password]");
      body.querySelector("[data-fin-confirm]").onclick=()=>{const value=input.value;input.value="";finish(value);closeSheet()};
      return ()=>finish("");
    });
  });
}
async function ledgerResolveMoney(c,choice){
  if(!ledgerIsOwner()||!ledgerActive()||!ledgerFinanceReady||ledgerFinanceBusy||!c?.shared||c.resolved)return false;
  const password=await ledgerOwnerPassword();
  if(!password||!ledgerIsOwner()||ledgerFinanceBusy)return false;
  ledgerFinanceBusy=true;
  try{
    const opId="resolve"+uid().replace(/[^A-Za-z0-9_-]/g,"").slice(0,28);
    const r=await proDeviceCall("/pro/ledger/finance/resolve",{method:"POST",token:proDeviceToken(),body:{kind:c.kind,id:c.rid,version:c.lockVersion,choice,password,client:LG.ensureClient(ledger),opId}});
    if(!r.ok){toast("لم يُحسم التعارض؛ تحقق من كلمة المرور والقيم الحالية.");return false}
    if(!ledgerIsOwner())return false;
    const f=LG.finLockRecord(ledger,ledgerCols,r.data.lock);if(f&&!ledgerCommit([f.kind])){ledgerRevert();ledgerReloadData();return false}
    refreshAll();renderLedger();ledgerSync();return true;
  }finally{ledgerFinanceBusy=false}
}
// Turns the ledger on only after step 1 (the backup) is done in this card.
async function ledgerEnable(fetchImpl){
  if(!LG||!ledger||ledger.on)return {ok:false};
  if(typeof curRole==="function"&&curRole()!=="owner"){toast("تشغيل الدفتر الواحد للمالك بس");return {ok:false}}
  if(!proDeviceToken()){toast("ادخل هالجهاز من «أجهزتي» أول");return {ok:false}}
  if(ledgerEnableStep!==2){toast("نزّل النسخة الاحتياطية أول");ledgerEnableStep=1;renderLedger();return {ok:false,reason:"backup"}}
  ledgerEnableStep=0;
  const keep=ledger.conflicts;
  ledger=LG.emptyState();ledger.conflicts=keep;ledger.on=true;ledger.initial=true;
  ledgerSave();renderLedger();
  const r=await ledgerSync(fetchImpl);
  toast(r.ok?"شغّلت الدفتر الواحد على هالجهاز ✓":"شغّلته، بس ما قدرت أوصل للدفتر للحين. بيكمل بروحه.");
  return {ok:true,synced:r.ok};
}
function ledgerDisable(){
  if(!ledgerIsOwner()||!ledger||!ledger.on||ledger.finIssue)return;
  if(!confirm("بطفّي الدفتر الواحد على هالجهاز.\n\nبياناتك تظل هنا مثل ما هي، بس ما تتزامن مع أجهزتك الثانية. أي تغيير ما ارتفع للحين يظل على هالجهاز."))return;
  ledger.on=false;ledgerSave();renderLedger();toast("طفّيت الدفتر الواحد على هالجهاز");
}
function ledgerStart(){
  ledgerLoad();ledgerTakeLock();renderLedger();
  if(!LG)return;
  setTimeout(()=>{ledgerSync()},2500);
  setInterval(()=>{if(document.visibilityState==="visible")ledgerSync()},60000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")ledgerSync()});
  window.addEventListener("online",()=>ledgerSync());
}
/* END LEDGER */
/* BEGIN ORDNO */
/* Order numbers WITHOUT «الدفتر الواحد» (V8.12.10, Talal 31 Dec 2026:
   «صلّح»). Numbers used to come only from a ledger push, and the ledger is
   off by default, so new orders got no INC number and the payment text fell
   back to the hex reference. Now a device signed in under «أجهزتي» asks the
   Worker's /pro/ordno, by itself and in the background, for every
   confirmed service order and print job that has no number: on opening,
   every minute while the app is shown, when the net comes back, right
   after a save, and before a payment text is made. Only the few state
   fields the server's rule reads go up (never the name, phone or prices).
   The number comes from the same server sequence as the ledger's, so it is
   unique and never repeats, and the ledger gives back the same one if it is
   turned on later. It is stamped on the record exactly like the ledger's.
   With the ledger on, the ledger does this and this stays quiet. */
const ORDNO_JOB_ST=["confirmed","design","printing","ready","done"];
const ORDNO_MAX=10; // asks per round
const ordNoTs=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?Math.min(Math.floor(n),Number.MAX_SAFE_INTEGER):0};
// The state fields to send for a confirmed order with no number yet, or null.
function ordNoState(kind,r){
  if(!r||typeof r!=="object"||typeof r.id!=="string"||!r.id)return null;
  if(Number.isSafeInteger(r.ordNo)&&r.ordNo>=101)return null;
  if(kind==="svc"){
    if(r.status!=="confirmed"&&!ordNoTs(r.confirmedAt))return null;
    return {status:typeof r.status==="string"?r.status.slice(0,40):"",confirmedAt:ordNoTs(r.confirmedAt)};
  }
  if(kind==="job"){
    const ded=Array.isArray(r.ded)&&r.ded.length>0,printSync=!!r.printSync;
    const evidence=ordNoTs(r.startedAt)||ordNoTs(r.doneAt)||ded||printSync;
    if(!ORDNO_JOB_ST.includes(r.st)&&!(r.st==="cancel"&&evidence))return null;
    return {st:r.st,startedAt:ordNoTs(r.startedAt),doneAt:ordNoTs(r.doneAt),ded,printSync};
  }
  return null;
}
const ordNoList=kind=>kind==="job"?(Array.isArray(jobs)?jobs:[]):(pro&&Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[]);
let ordNoBusy=false,ordNoTimer=0,ordNoWaitUntil=0;
const ordNoNone=new Set(); // asked this session and the server said "no number" for exactly this state
const ordNoQuiet=()=>!!(typeof ledger!=="undefined"&&ledger&&ledger.on)||!proDeviceToken()||(typeof storageBlocked!=="undefined"&&storageBlocked);
function ordNoPending(){
  const out=[];
  for(const kind of ["svc","job"])for(const r of ordNoList(kind)){
    const state=ordNoState(kind,r);
    if(state&&!ordNoNone.has(kind+"|"+r.id+"|"+JSON.stringify(state)))out.push({kind,id:r.id,state});
  }
  return out;
}
// One ask. Returns the number, 0 for "no number", or -1 when the server could not be reached.
async function ordNoAsk(t,fetchImpl){
  const r=await proDeviceCall("/pro/ordno",{method:"POST",token:proDeviceToken(),body:t},fetchImpl);
  if(!r.ok){ordNoWaitUntil=Date.now()+(r.status===401?600000:60000);return -1}
  const n=r.data.ordNo;
  if(r.data.kind!==t.kind||r.data.id!==t.id)return -1;
  if(!Number.isSafeInteger(n)||n<101){ordNoNone.add(t.kind+"|"+t.id+"|"+JSON.stringify(t.state));return 0}
  return n;
}
// Stamp the number on the live record (the one in jobs / pro.serviceDrafts now).
function ordNoStamp(kind,id,n){
  const rec=ordNoList(kind).find(x=>x&&x.id===id);
  if(!rec||(Number.isSafeInteger(rec.ordNo)&&rec.ordNo>=101))return false;
  rec.ordNo=n;return true;
}
function ordNoSave(kinds){
  const seen=new Set(),entries=[];
  for(const k of kinds){const e=LEDGER_SAVE_KEYS[k]&&LEDGER_SAVE_KEYS[k]();if(e&&!seen.has(e[0])){seen.add(e[0]);entries.push(e)}}
  try{if(entries.length)persistEntries(entries)}catch(e){} // not saved: the next round asks again and gets the same number
}
async function ordNoSweep(fetchImpl){
  if(ordNoBusy||ordNoQuiet()||Date.now()<ordNoWaitUntil)return {ok:false,stamped:0};
  const todo=ordNoPending().slice(0,ORDNO_MAX);
  if(!todo.length)return {ok:true,stamped:0};
  ordNoBusy=true;const changed=new Set();let stamped=0;
  try{
    for(const t of todo){
      const n=await ordNoAsk(t,fetchImpl);
      if(n<0)break;
      if(ordNoQuiet())break; // the ledger was turned on meanwhile: it takes over
      if(n&&ordNoStamp(t.kind,t.id,n)){changed.add(t.kind);stamped++}
    }
    if(changed.size){ordNoSave(changed);if(typeof refreshAll==="function")refreshAll()}
  }finally{ordNoBusy=false}
  return {ok:true,stamped};
}
// Before a payment text: get this order's number now if it can be had.
async function ordNoEnsure(kind,record,fetchImpl){
  if(!record||ordNoQuiet())return 0;
  const state=ordNoState(kind,record);if(!state)return 0;
  const n=await ordNoAsk({kind,id:record.id,state},fetchImpl);
  if(n<=0||ordNoQuiet())return 0;
  const live=ordNoStamp(kind,record.id,n);
  if(!(Number.isSafeInteger(record.ordNo)&&record.ordNo>=101))record.ordNo=n;
  if(live){ordNoSave([kind]);if(typeof refreshAll==="function")refreshAll()}
  return n;
}
function ordNoSoon(){
  if(ordNoBusy||ordNoQuiet())return;
  clearTimeout(ordNoTimer);ordNoTimer=setTimeout(()=>{ordNoSweep()},1500);
}
function ordNoStart(){
  setTimeout(()=>{ordNoSweep()},3000);
  setInterval(()=>{if(document.visibilityState==="visible")ordNoSweep()},60000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")ordNoSweep()});
  window.addEventListener("online",()=>ordNoSweep());
}
/* END ORDNO */
/* BEGIN IDEAS CORE */
/* INCIRA PRO ideas (V8.9.0, shared-ledger plan): «أفكار الطباعة» moved into
   the app from the standalone print centre. An idea is NOT an order: idea
   calculations are tagged «تجربة» and this module never writes orders,
   invoices, spools or any sales/stock figure. Ideas live on the Worker
   (pro_ideas, device key only — see IDEAS SYNC below); this core is the
   shared shape, the centre's estimator, and the calculator borrow. */
const IDEA_STAGES=[["idea","فكرة"],["design","قيد التصميم"],["ready","جاهز للطباعة"],["printed","انطبع"]];
const IDEA_STAGE_KEYS=IDEA_STAGES.map(s=>s[0]);
function ideaText(raw,max){if(typeof raw!=="string")return "";return raw.replace(/[\u0000-\u001f\u007f<>]/g,"").trim().slice(0,max)}
function ideaNum(raw,max){if(raw===null||raw===undefined||raw==="")return null;const n=typeof raw==="number"?raw:Number(raw);return Number.isFinite(n)&&n>=0&&n<=max?n:null}
/* One clean idea shape — the same contract the Worker enforces. Unknown
   keys are dropped on both sides. id/createdAt/updatedAt ride along when
   present (server rows); a locally created idea has a "loc" id until the
   server answers with its own. */
function sanitizeIdea(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const name=ideaText(raw.name,80);
  if(!name)return null;
  let lastCalc=null;
  if(raw.lastCalc&&typeof raw.lastCalc==="object"&&!Array.isArray(raw.lastCalc)){
    const cost=ideaNum(raw.lastCalc.cost,1000000),price=ideaNum(raw.lastCalc.price,1000000),at=ideaText(raw.lastCalc.at,40);
    if(cost!==null||price!==null||at)lastCalc={cost,price,at};
  }
  const out={name,stage:IDEA_STAGE_KEYS.includes(raw.stage)?raw.stage:"idea",
    material:ideaText(raw.material,40),fileName:ideaText(raw.fileName,120),
    fileKind:raw.fileKind==="stl"||raw.fileKind==="3mf"?raw.fileKind:"",
    dimX:ideaNum(raw.dimX,100000),dimY:ideaNum(raw.dimY,100000),dimZ:ideaNum(raw.dimZ,100000),
    volumeCm3:ideaNum(raw.volumeCm3,1000000),weightG:ideaNum(raw.weightG,1000000),timeHours:ideaNum(raw.timeHours,100000),
    lastCalc,note:ideaText(raw.note,1000)};
  if(typeof raw.id==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(raw.id))out.id=raw.id;
  if(Number.isFinite(raw.createdAt))out.createdAt=raw.createdAt;
  if(Number.isFinite(raw.updatedAt))out.updatedAt=raw.updatedAt;
  if(Number.isSafeInteger(raw.version)&&raw.version>=1)out.version=raw.version;
  return out;
}
/* The standalone centre's estimator, verbatim: 20% of the volume is solid
   walls/shells and the rest scales with infill; time from the extrusion
   rate; cost = (material + electricity) grossed up by the failure rate;
   price adds the profit margin. Defaults are the centre's own; the app
   feeds density/price from the chosen PRO material and flow/electricity/
   failure from the shop settings. */
const IDEA_CALC_DEFAULTS={infill:20,flowKgH:8,powerW:150,elecRate:0.268,failPct:5,profitPct:40};
function ideaEstimate(inp){
  const vol=inp&&Number.isFinite(inp.volumeCm3)&&inp.volumeCm3>0?inp.volumeCm3:0;
  if(!vol)return null;
  const g={...IDEA_CALC_DEFAULTS,...inp};
  const density=Number.isFinite(g.density)&&g.density>0?g.density:1.24;
  const pricePerKg=Number.isFinite(g.pricePerKg)&&g.pricePerKg>=0?g.pricePerKg:100;
  const effectiveCm3=vol*(0.2+0.8*(Math.min(Math.max(g.infill,0),100)/100));
  const weightG=effectiveCm3*density;
  const hours=weightG/1000/(g.flowKgH>0?g.flowKgH:8);
  const materialCost=weightG/1000*pricePerKg;
  const elecCost=(g.powerW/1000)*hours*g.elecRate;
  const cost=(materialCost+elecCost)/(1-Math.min(Math.max(g.failPct,0),99)/100);
  return {weightG:Math.round(weightG*10)/10,timeHours:Math.round(hours*100)/100,
    cost:Math.round(cost*100)/100,price:Math.round(cost*(1+g.profitPct/100)*100)/100};
}
/* Calculator borrow: an idea's stored specs fill a fresh part's inputs.
   Pure — the caller runs the calculator's own estimate() for w/h and only
   the draft changes; no order is created here or anywhere in this module. */
function partFromIdea(idea,mats){
  const clean=sanitizeIdea(idea);if(!clean)return null;
  const mi=Math.max(0,(mats||[]).findIndex(m=>String(m.n||"").toLowerCase()===clean.material.toLowerCase()));
  return {name:clean.name,mat:mi,est:{vol:clean.volumeCm3!=null?String(clean.volumeCm3):"",infill:"20",shell:"30",supp:"10"},
    src:{n:clean.name,t:"idea",sz:[clean.dimX||0,clean.dimY||0,clean.dimZ||0]}};
}
/* END IDEAS CORE */

/* BEGIN IDEAS SYNC */
/* Ideas sync (V8.9.0): the server copy (Worker pro_ideas) is the source of
   truth, so an idea added on the iPhone or iPad appears on the computer
   after «أجهزتي» sync. This device keeps a CACHE only — last synced rows
   plus what changed while offline (dirty ids and deletion tombstones) —
   under its own storage key, never inside the app's data keys and never
   in a backup as live state. With no device signed in there is no local
   fork: the tab explains that ideas need «أجهزتي» sign-in.
   Every server idea has a version. A change or delete names the version it
   was made from; if another device changed the idea since, the Worker
   refuses it (409) and returns the current idea. Then the newer idea is
   kept as it is and this device's edit is saved as a SEPARATE copy, so no
   edit is ever lost or silently overwritten. An edit wins over a delete
   made elsewhere: a delete from an older version is refused and the idea
   stays. Ideas are the owner's: non-owner profiles see nothing. */
const IDEAS_CACHE_KEY="p3dcalc_ideas_cache_v1";
const IDEA_COPY_SUFFIX=" (نسخة من هالجهاز)";
function ideasAllowed(){return typeof curRole!=="function"||curRole()==="owner"}
function ideaLocalId(){return "loc"+Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
function ideasCacheRead(){
  const empty={ideas:[],dirty:[],deleted:[],restore:[]};
  try{
    const raw=localStorage.getItem(IDEAS_CACHE_KEY);if(!raw)return empty;
    const c=JSON.parse(raw);
    if(!c||typeof c!=="object"||Array.isArray(c))return empty;
    const tomb=x=>x&&typeof x==="object"&&typeof x.id==="string"&&x.id&&Number.isSafeInteger(x.version)&&x.version>=1;
    return {ideas:(Array.isArray(c.ideas)?c.ideas:[]).map(sanitizeIdea).filter(Boolean),
      dirty:Array.isArray(c.dirty)?c.dirty.filter(x=>typeof x==="string"&&x):[],
      deleted:Array.isArray(c.deleted)?c.deleted.filter(tomb).map(x=>({id:x.id,version:x.version})):[],
      restore:(Array.isArray(c.restore)?c.restore:[]).map(sanitizeIdea).filter(Boolean)};
  }catch(e){return empty}
}
function ideasCacheWrite(cache){
  const seen=new Set(),deleted=[];
  for(const t of cache.deleted||[])if(!seen.has(t.id)){seen.add(t.id);deleted.push(t)}
  try{localStorage.setItem(IDEAS_CACHE_KEY,JSON.stringify({ideas:cache.ideas,dirty:[...new Set(cache.dirty)],deleted,restore:cache.restore||[]}))}catch(e){/* cache only; the server copy is the truth */}
}
function ideasVisible(cache){const del=new Set(cache.deleted.map(t=>t.id));return cache.ideas.filter(i=>!del.has(i.id))}
async function ideasApi(path,{method="GET",body}={},fetchImpl){
  // Every ideas route needs this device's «أجهزتي» key (Authorization).
  const token=typeof proDeviceToken==="function"?proDeviceToken():"";
  if(!token)return {status:401,ok:false,data:{}};
  if(typeof proDeviceCall==="function")return proDeviceCall(path,{method,body,token},fetchImpl);
  return {status:0,ok:false,data:{}};
}
function ideaCopyOf(idea){
  const c=sanitizeIdea(idea);if(!c)return null;
  delete c.id;delete c.version;delete c.createdAt;delete c.updatedAt;
  c.name=(c.name.slice(0,80-IDEA_COPY_SUFFIX.length)+IDEA_COPY_SUFFIX);
  return c;
}
function ideaBody(idea){const c=sanitizeIdea(idea);if(!c)return null;delete c.id;delete c.version;delete c.createdAt;delete c.updatedAt;return c}
const setIdea=(cache,id,idea)=>{cache.ideas=cache.ideas.map(i=>i.id===id?idea:i)};
const undirty=(cache,id)=>{cache.dirty=cache.dirty.filter(x=>x!==id)};
/* Upload one queued idea. Returns "ok" | "conflict" | "full" | "expired" | "later". */
async function ideaPushOne(cache,id,fetchImpl){
  const idea=cache.ideas.find(i=>i.id===id);if(!idea){undirty(cache,id);return "ok"}
  if(id.startsWith("loc")){
    const r=await ideasApi("/pro/ideas",{method:"POST",body:{idea:ideaBody(idea)}},fetchImpl);
    if(r.ok&&r.data.idea){const saved=sanitizeIdea(r.data.idea);if(saved){setIdea(cache,id,saved);undirty(cache,id)}return "ok"}
    if(r.status===401)return "expired";
    return r.status===409?"full":"later";
  }
  const r=await ideasApi("/pro/ideas/update",{method:"POST",body:{id,baseVersion:idea.version||1,idea:ideaBody(idea)}},fetchImpl);
  if(r.ok&&r.data.idea){const saved=sanitizeIdea(r.data.idea);if(saved){setIdea(cache,id,saved);undirty(cache,id)}return "ok"}
  if(r.status===401)return "expired";
  if(r.status===409&&r.data&&r.data.idea){
    // Someone else's newer edit stays; this device's edit becomes a copy.
    const current=sanitizeIdea(r.data.idea);
    if(current)setIdea(cache,id,current);
    undirty(cache,id);
    const copy=ideaCopyOf(idea);
    if(copy){const lid=ideaLocalId();cache.ideas.unshift({...copy,id:lid});cache.dirty.push(lid);await ideaPushOne(cache,lid,fetchImpl)}
    return "conflict";
  }
  if(r.status===404){
    // Deleted on another device while this one edited it: keep the edit as a new idea.
    const lid=ideaLocalId();setIdea(cache,id,{...ideaBody(idea),id:lid});undirty(cache,id);cache.dirty.push(lid);
    await ideaPushOne(cache,lid,fetchImpl);
    return "ok";
  }
  return "later";
}
/* Push offline changes, then pull the server's list. A failed push keeps
   its dirty mark for the next round; the pull never drops a local change
   the server has not confirmed. */
async function ideasSync(fetchImpl){
  if(!ideasAllowed())return {ok:false,reason:"permission"};
  const token=typeof proDeviceToken==="function"?proDeviceToken():"";
  if(!token)return {ok:false,reason:"signed-out"};
  const cache=ideasCacheRead();let conflicts=0;
  for(const t of [...cache.deleted]){
    const r=await ideasApi("/pro/ideas/delete",{method:"POST",body:{id:t.id,baseVersion:t.version}},fetchImpl);
    if(r.status===401){ideasCacheWrite(cache);return {ok:false,reason:"expired"}}
    if(r.ok||r.status===404){cache.deleted=cache.deleted.filter(x=>x.id!==t.id);cache.ideas=cache.ideas.filter(i=>i.id!==t.id);undirty(cache,t.id)}
    else if(r.status===409){
      // Changed on another device after this one deleted it: the idea stays.
      cache.deleted=cache.deleted.filter(x=>x.id!==t.id);conflicts++;
      const current=r.data&&sanitizeIdea(r.data.idea);
      if(current)cache.ideas=[current,...cache.ideas.filter(i=>i.id!==t.id)];
    }
  }
  let full=false;
  for(const id of [...cache.dirty]){
    const out=await ideaPushOne(cache,id,fetchImpl);
    if(out==="expired"){ideasCacheWrite(cache);return {ok:false,reason:"expired"}}
    if(out==="conflict")conflicts++;
    if(out==="full")full=true;
  }
  ideasCacheWrite(cache);
  const r=await ideasApi("/pro/ideas",{},fetchImpl);
  if(r.status===401)return {ok:false,reason:"expired"};
  if(!r.ok||!Array.isArray(r.data.ideas))return {ok:false,reason:"connection",pending:cache.dirty.length+cache.deleted.length};
  const server=r.data.ideas.map(sanitizeIdea).filter(Boolean);
  const dirty=new Set(cache.dirty),tomb=new Set(cache.deleted.map(t=>t.id));
  const local=new Map(cache.ideas.map(i=>[i.id,i]));
  // A still-queued local edit keeps its own content (and the version it was
  // made from) until the server confirms or refuses it.
  const merged=server.map(i=>dirty.has(i.id)&&local.has(i.id)?local.get(i.id):i);
  const serverIds=new Set(server.map(i=>i.id));
  for(const i of cache.ideas)if(dirty.has(i.id)&&!serverIds.has(i.id))merged.push(i);
  const next={ideas:merged.filter(i=>!tomb.has(i.id)),dirty:cache.dirty.filter(id=>merged.some(i=>i.id===id)),deleted:cache.deleted,restore:[]};
  // Ideas from a restored backup that the server already knew. One the
  // server still has is dropped: the server's copy is newer. One the server
  // no longer has may have been deleted on purpose (here or on another
  // device), or the store may be new. The app cannot tell these apart, so
  // nothing comes back by itself: they wait for the owner's own answer
  // (ideasRestoreDecide), and stay out of the list until then.
  next.restore=cache.restore.filter(i=>!serverIds.has(i.id));
  ideasCacheWrite(next);
  return {ok:true,count:next.ideas.length,pending:next.dirty.length+next.deleted.length,conflicts,full,restorable:next.restore.length,skipped:cache.restore.length-next.restore.length};
}
/* Save one idea: server first when signed in; the cache always ends up
   holding what the owner sees, with a dirty mark when the server has not
   confirmed yet. */
async function ideaSave(raw,fetchImpl){
  if(!ideasAllowed())return {ok:false,reason:"permission"};
  const clean=sanitizeIdea(raw);if(!clean)return {ok:false,reason:"invalid"};
  const cache=ideasCacheRead();
  const token=typeof proDeviceToken==="function"?proDeviceToken():"";
  const existing=clean.id?cache.ideas.find(i=>i.id===clean.id):null;
  const server=existing&&!existing.id.startsWith("loc");
  // The version the form was opened on, not the one in the cache now: if a
  // sync brought a newer version while the form was open, the Worker must
  // still see this edit as made from the older one and refuse it (409).
  const baseVersion=Number.isSafeInteger(clean.version)&&clean.version>=1?clean.version:(existing&&existing.version)||1;
  if(token&&server){
    const r=await ideasApi("/pro/ideas/update",{method:"POST",body:{id:existing.id,baseVersion,idea:ideaBody(clean)}},fetchImpl);
    if(r.ok&&r.data.idea){const saved=sanitizeIdea(r.data.idea);setIdea(cache,existing.id,saved);undirty(cache,existing.id);ideasCacheWrite(cache);return {ok:true,idea:saved,synced:true}}
    if(r.status===401)return {ok:false,reason:"expired"};
    if(r.status===409&&r.data&&r.data.idea){
      const current=sanitizeIdea(r.data.idea);if(current)setIdea(cache,existing.id,current);undirty(cache,existing.id);
      const copy=ideaCopyOf(clean),lid=ideaLocalId();
      cache.ideas.unshift({...copy,id:lid});cache.dirty.push(lid);
      await ideaPushOne(cache,lid,fetchImpl);
      ideasCacheWrite(cache);
      // The copy was put first; an upload replaces it in place with the server row.
      return {ok:true,conflict:true,idea:cache.ideas[0],synced:!cache.dirty.includes(lid)};
    }
  }
  if(token&&!existing){
    const r=await ideasApi("/pro/ideas",{method:"POST",body:{idea:ideaBody(clean)}},fetchImpl);
    if(r.ok&&r.data.idea){const saved=sanitizeIdea(r.data.idea);cache.ideas.unshift(saved);ideasCacheWrite(cache);return {ok:true,idea:saved,synced:true}}
    if(r.status===401)return {ok:false,reason:"expired"};
    if(r.status===409)return {ok:false,reason:"full"};
  }
  // Offline (or the server did not answer): queue it. An edit of a server
  // idea keeps the version it was made from, so the Worker can still refuse
  // it later if another device changed the idea meanwhile.
  let local;
  if(existing){local={...clean,id:existing.id};if(server)local.version=baseVersion;else delete local.version;setIdea(cache,existing.id,local)}
  else{local={...ideaBody(clean),id:ideaLocalId()};cache.ideas.unshift(local)}
  if(!cache.dirty.includes(local.id))cache.dirty.push(local.id);
  ideasCacheWrite(cache);
  return {ok:true,idea:local,synced:false,reason:token?"connection":"signed-out"};
}
/* shownVersion: the version on screen when the owner pressed delete. Another
   window or a sync may have put a newer version in the cache since; the
   delete must name what the owner saw, so the Worker refuses it (409) if the
   idea changed after that. */
async function ideaRemove(id,fetchImpl,shownVersion){
  if(!ideasAllowed())return {ok:false,reason:"permission"};
  const cache=ideasCacheRead();
  const token=typeof proDeviceToken==="function"?proDeviceToken():"";
  const existing=cache.ideas.find(i=>i.id===id);
  if(!existing)return {ok:true,synced:true};
  if(id.startsWith("loc")){cache.ideas=cache.ideas.filter(i=>i.id!==id);undirty(cache,id);ideasCacheWrite(cache);return {ok:true,synced:true}}
  const version=Number.isSafeInteger(shownVersion)&&shownVersion>=1?shownVersion:existing.version||1;
  if(token){
    const r=await ideasApi("/pro/ideas/delete",{method:"POST",body:{id,baseVersion:version}},fetchImpl);
    if(r.ok||r.status===404){cache.ideas=cache.ideas.filter(i=>i.id!==id);undirty(cache,id);ideasCacheWrite(cache);return {ok:true,synced:true}}
    if(r.status===401)return {ok:false,reason:"expired"};
    if(r.status===409){
      const current=r.data&&sanitizeIdea(r.data.idea);if(current)setIdea(cache,id,current);undirty(cache,id);ideasCacheWrite(cache);
      return {ok:false,reason:"conflict"};
    }
  }
  cache.ideas=cache.ideas.filter(i=>i.id!==id);undirty(cache,id);
  if(!cache.deleted.some(t=>t.id===id))cache.deleted.push({id,version});
  ideasCacheWrite(cache);
  return {ok:true,synced:false};
}
/* The owner's answer about backup ideas the server no longer has: yes
   queues them as new ideas (they upload on the next sync), no drops them. */
function ideasRestoreDecide(bringBack){
  if(!ideasAllowed())return 0;
  const cache=ideasCacheRead();let n=0;
  if(bringBack)for(const i of cache.restore){const lid=ideaLocalId()+n;cache.ideas.push({...ideaBody(i),id:lid});cache.dirty.push(lid);n++}
  cache.restore=[];ideasCacheWrite(cache);
  return n;
}
/* Backup: ideas ride as their own section (a snapshot of the cache, which
   mirrors the server). Undefined when there is nothing to carry, so a
   backup made without ideas keeps the exact old shape. */
function collectIdeasBackup(){
  // Ideas carry costs and prices: only the owner's backup includes them.
  if(!ideasAllowed())return undefined;
  const vis=ideasVisible(ideasCacheRead());
  return vis.length?vis.map(i=>sanitizeIdea(i)):undefined;
}
/* Restore never overwrites and never revives. An idea that was never
   uploaded (no server id) is queued as a new idea. An idea the server
   already knew is held aside; the next sync drops it if the server still
   has it (the server's copy is newer), and otherwise asks the owner
   whether to bring it back, because it may have been deleted on purpose. */
function mergeIdeasBackup(section){
  if(!Array.isArray(section)||!ideasAllowed())return 0;
  const cache=ideasCacheRead();let added=0;
  for(const raw of section){
    const clean=sanitizeIdea(raw);if(!clean)continue;
    if(clean.id&&cache.ideas.some(i=>i.id===clean.id))continue;
    if(clean.id&&!clean.id.startsWith("loc")){
      if(!cache.restore.some(i=>i.id===clean.id)){cache.restore.push(clean);added++}
      continue;
    }
    const lid=ideaLocalId()+added;
    cache.ideas.push({...ideaBody(clean),id:lid});cache.dirty.push(lid);added++;
  }
  if(added)ideasCacheWrite(cache);
  return added;
}
/* END IDEAS SYNC */

/* BEGIN WEB ORDER SYNC */
/* Automatic sync of website orders (incira.ae → INCIRA PRO), V8.6.
   Pull-based, idempotent, local-first — design contract:
   - READ-ONLY BY DESIGN: the client only ever issues GET /admin/inbox
     (the same endpoint the orders panel reads). It never writes to the
     server — there is no status-marking or any other outbound mutation —
     so it is built for a DEDICATED READ-ONLY credential, not the full
     admin key. (The production Worker still provisions only the admin
     token in this phase; the read-only key is provisioned server-side in
     a later, separately approved phase. The endpoint is pinned; the server must assert the read-only scope.)
   - CREDENTIAL HANDLING: the key is entered by the owner per session and
     held ONLY in a memory variable (webSyncToken). It is never written to
     localStorage, IndexedDB, a backup/export, the audit log, the console,
     or any error message; closing the app discards it. The only thing
     persisted is the non-secret sync state (legacy endpoint field (ignored) + the
     tombstone ref set + timestamps) under WEB_SYNC_KEY.
   - Identity/dedupe: the website reference (webId) is the identity. Two
     layers guarantee exactly one PRO record per website order: the local
     drafts' webIds, plus the persistent tombstone set of already-synced
     refs (so even deleting a synced draft locally does not resurrect it
     on the next sync).
   - Atomicity/resume: every fetched row is validated with the exact rules
     of the manual file import (parseWebRequests, applied per row so one
     malformed row cannot block the rest), and the whole batch is
     persisted with ONE savePro() inside the same clone/rollback pattern
     as manual import; the tombstone set advances only after the drafts
     are saved. An interruption anywhere (network drop, storage failure,
     app closed) therefore leaves either the whole batch or none of it,
     and re-running the sync lands exactly the missing orders.
   - Safety: synced orders land as "web-pending" drafts (price 0, paid 0),
     byte-for-byte the same shape the manual import creates via
     webRequestDraft: no pricing, no payment, no inventory movement until
     a human prices and confirms them through the existing flow. The gate
     is the manual import gate: canSyncWebOrders() mirrors the exact
     checks openWebRequestImport performs (storage healthy + the calc
     view not blocked for the current role). No customer data leaves the
     device — the only outbound call carries the read-only key to the
     orders endpoint the business already owns. */
const WEB_SYNC_API_DEFAULT="https://incira-orders-api.almazaji-ad.workers.dev";
const WEB_SYNC_KEY="p3dcalc_websync_v1";
const WEB_ROW_KEYS=["id","name","phone","service","occasion","delivery","emirate","quantity","details","status"];
let webSyncToken="",webSyncOwner=null;
function setWebSyncToken(t){webSyncToken=String(t||"").trim();webSyncOwner=pro.cur}
function clearWebSyncToken(){webSyncToken="";webSyncOwner=null}
function webSyncHasToken(){return !!webSyncToken&&webSyncOwner===pro.cur}
/* V8.7 opt-in: the owner may keep the READ-ONLY key on this device so new
   website orders arrive without typing it each time. Off by default. When
   on, the key lives only under its own storage key (never in pro, the sync
   config, a backup or any output), and a rejected key is removed from the
   device as well as from memory. */
const WEB_SYNC_REMEMBER_KEY="p3dcalc_websync_remember_v1";
function webSyncRememberStore(owner){return WEB_SYNC_REMEMBER_KEY+":"+encodeURIComponent(owner)}
function webSyncRemembered(owner){try{const v=localStorage.getItem(webSyncRememberStore(owner));return typeof v==="string"&&v.length>=16&&v.length<=1024?v:""}catch(e){return ""}}
function rememberWebSyncKey(on){
  const k=webSyncRememberStore(pro.cur);
  try{if(on&&webSyncHasToken())localStorage.setItem(k,webSyncToken);else localStorage.removeItem(k)}catch(e){return false}
  return true;
}
function forgetWebSyncKey(){
  const owner=webSyncOwner||pro.cur;clearWebSyncToken();
  try{localStorage.removeItem(webSyncRememberStore(owner));if(owner!==pro.cur)localStorage.removeItem(webSyncRememberStore(pro.cur))}catch(e){}
}
function restoreWebSyncKey(){
  if(webSyncHasToken())return true;
  if(!canSyncWebOrders())return false;
  const v=webSyncRemembered(pro.cur);if(v){setWebSyncToken(v);return true}
  return !!webSyncDeviceToken();
}
/* V8.8.1 (Talal, 26 Dec 2026: «أجهزتي تكفي»): a device signed in through
   «أجهزتي» needs no read-only key. When this device has no read key, the
   sync and the push registration send its device key on the very same
   read-only routes. A read key, when there is one, is still used first and
   behaves exactly as before. A device key the Worker no longer accepts
   (removed, idle 90 days, admin password changed) is forgotten here. */
function webSyncDeviceRejected(){const e=new Error("device");e.webSyncDevice401=true;return e}
// Forget this device's key only if it is still the key that was refused, so
// a newer sign-in made while the request waited is never thrown away.
function webSyncForgetDevice(token){if(webSyncDeviceToken()===token&&typeof setProDeviceToken==="function")setProDeviceToken("")}
function webSyncDeviceToken(){try{return typeof proDeviceToken==="function"?proDeviceToken():""}catch(e){return ""}}
function webSyncCredential(){
  if(!canSyncWebOrders())return null;
  if(webSyncHasToken())return {kind:"read",token:webSyncToken};
  const d=webSyncDeviceToken();
  return d?{kind:"device",token:d}:null;
}
function webSyncConfig(){
  const empty={api:"",refs:[],lastSyncAt:0,lastOkAt:0};
  try{
    const raw=localStorage.getItem(WEB_SYNC_KEY+":"+encodeURIComponent(pro.cur));
    if(!raw)return empty;
    const c=JSON.parse(raw);
    if(!c||typeof c!=="object"||Array.isArray(c))return empty;
    // A credential is never read from storage: only the non-secret fields
    // below are honoured, even if an older build wrote more.
    return {api:typeof c.api==="string"?c.api:"",refs:Array.isArray(c.refs)?[...new Set(c.refs.filter(x=>typeof x==="string"&&x))]:[],lastSyncAt:num(c.lastSyncAt),lastOkAt:num(c.lastOkAt)};
  }catch(e){return empty}
}
function saveWebSyncConfig(cfg){
  try{localStorage.setItem(WEB_SYNC_KEY+":"+encodeURIComponent(pro.cur),JSON.stringify({api:cfg.api||"",refs:[...new Set(cfg.refs||[])],lastSyncAt:cfg.lastSyncAt||0,lastOkAt:cfg.lastOkAt||0}))}catch(e){/* the config is a resume aid; the drafts' own webIds still dedupe */}
}
function addWebSyncRefs(ids){
  // Tombstones for orders that entered through the manual file import:
  // without them, deleting such a draft locally would let the automatic
  // sync resurrect it later — the refs are the only memory of the deletion.
  const cfg=webSyncConfig();
  const refs=[...new Set([...cfg.refs,...(ids||[]).filter(x=>typeof x==="string"&&x)])];
  if(refs.length===cfg.refs.length)return;
  saveWebSyncConfig({...cfg,refs});
}
function collectWebSyncBackup(){
  // The tombstone refs ride along with a backup so a restore on a fresh
  // device keeps locally deleted synced orders deleted (F2). Refs and
  // timestamps only: the read-only key is memory-only and is never part
  // of any export. Returns undefined when no user has refs, so a backup
  // made without any sync history keeps the exact old shape.
  const users={};
  const ids=new Set([...(Array.isArray(pro.users)?pro.users.map(u=>u&&u.id):[]),pro.cur].filter(x=>typeof x==="string"&&x));
  for(const id of ids){
    let c=null;
    try{const raw=localStorage.getItem(WEB_SYNC_KEY+":"+encodeURIComponent(id));if(raw)c=JSON.parse(raw)}catch(e){}
    if(!c||typeof c!=="object"||Array.isArray(c))continue;
    const refs=Array.isArray(c.refs)?[...new Set(c.refs.filter(x=>typeof x==="string"&&x))]:[];
    if(!refs.length)continue;
    users[id]={refs,lastSyncAt:num(c.lastSyncAt),lastOkAt:num(c.lastOkAt)};
  }
  return Object.keys(users).length?{users}:undefined;
}
function mergeWebSyncBackup(section){
  // Union-merge a restored backup's refs into this device's sync storage:
  // refs only ever grow, existing per-user settings are preserved, and a
  // write failure is non-fatal (the refs are a dedupe aid; the drafts'
  // own webIds still dedupe).
  if(!section||typeof section!=="object"||Array.isArray(section)||!section.users||typeof section.users!=="object"||Array.isArray(section.users))return;
  for(const [user,u] of Object.entries(section.users)){
    if(!u||typeof u!=="object"||Array.isArray(u)||!Array.isArray(u.refs))continue;
    const key=WEB_SYNC_KEY+":"+encodeURIComponent(user);
    let cur={api:"",refs:[],lastSyncAt:0,lastOkAt:0};
    try{const raw=localStorage.getItem(key);if(raw){const c=JSON.parse(raw);if(c&&typeof c==="object"&&!Array.isArray(c))cur={api:typeof c.api==="string"?c.api:"",refs:Array.isArray(c.refs)?c.refs.filter(x=>typeof x==="string"&&x):[],lastSyncAt:num(c.lastSyncAt),lastOkAt:num(c.lastOkAt)}}}catch(e){}
    const refs=[...new Set([...cur.refs,...u.refs.filter(x=>typeof x==="string"&&x)])];
    try{localStorage.setItem(key,JSON.stringify({api:cur.api,refs,lastSyncAt:Math.max(cur.lastSyncAt,num(u.lastSyncAt)),lastOkAt:Math.max(cur.lastOkAt,num(u.lastOkAt))}))}catch(e){/* resume aid only; never fail over it */}
  }
}
function webSyncApiBase(){
  return WEB_SYNC_API_DEFAULT;
}
function canSyncWebOrders(){return !storageBlocked&&!roleBlocksView("calc")&&curRole()==="owner"}
async function webSyncFetchInbox(fetchImpl,base,token){
  if(base!==WEB_SYNC_API_DEFAULT)throw new Error("connection");
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
    const rows=[],seenCursors=new Set();
    let cursor=null;
    for(let page=0;page<100;page++){
      const url=base+"/admin/inbox"+(cursor===null?"":"?cursor="+encodeURIComponent(cursor));
      const r=await fetchImpl(url,{method:"GET",headers:{Authorization:"Bearer "+token,"X-INCIRA-SYNC":"1"},cache:"no-store",credentials:"omit",redirect:"error",signal:controller.signal});
      if(r.status===401||r.status===403){
        let code="";
        try{const j=await r.json();code=j&&typeof j.error==="string"?j.error:""}catch(e){}
        // Only the Worker's own HTTP 401 {error:"device"} means this device
        // was signed out; a 403, or any other answer, never does.
        if(r.status===401&&code==="device")throw webSyncDeviceRejected();
        throw new Error(code==="expired"?"expired":"unauthorized");
      }
      if(!r.ok)throw new Error("connection");
      const j=await r.json();
      if(!j||j.ok!==true||!Array.isArray(j.requests))throw new Error("connection");
      if(j.scope!=="inbox:read")throw new Error("unauthorized");
      if(j.requests.length>200)throw new Error("connection");
      rows.push(...j.requests);
      if(j.nextCursor===null)return rows;
      if(typeof j.nextCursor!=="string"||!j.nextCursor||j.nextCursor.length>1024||!/^[A-Za-z0-9_-]+$/.test(j.nextCursor)||seenCursors.has(j.nextCursor)||j.requests.length===0)throw new Error("connection");
      seenCursors.add(j.nextCursor);cursor=j.nextCursor;
    }
    // A partial batch is never imported as if complete.
    throw new Error("connection");
  }finally{clearTimeout(timer)}
}
async function syncWebOrders(fetchImpl){
  if(!canSyncWebOrders())return {ok:false,reason:"permission"};
  const owner=pro.cur,cfg=webSyncConfig(),cred=webSyncCredential();
  if(!cred)return {ok:false,reason:"unconfigured"};
  const token=cred.token;
  let rows;
  try{rows=await webSyncFetchInbox(fetchImpl,webSyncApiBase(),token)}catch(e){
    const m=e&&e.message,deviceRefused=!!(e&&e.webSyncDevice401===true);
    if(cred.kind==="device"){
      // Only the Worker's own 401 "device" answer signs this device out; any
      // other refusal (an older Worker, a blocked origin) or a network error
      // keeps the key.
      if(deviceRefused){webSyncForgetDevice(token);return {ok:false,reason:"device"}}
      return {ok:false,reason:m==="unauthorized"||m==="expired"?"unsupported":"connection"};
    }
    const reason=m==="expired"?"expired":m==="unauthorized"||deviceRefused?"unauthorized":"connection";
    if(reason!=="connection"&&webSyncOwner===owner&&webSyncToken===token)forgetWebSyncKey();
    return {ok:false,reason};
  }
  const still=webSyncCredential();
  if(pro.cur!==owner||!still||still.token!==token)return {ok:false,reason:"permission"};
  const existing=Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[];
  const seen=new Set([...existing.filter(x=>x.user===owner).map(x=>x.webId).filter(Boolean),...cfg.refs]);
  const added=[];let invalid=0;
  for(const row of rows){
    const raw={};
    for(const k of WEB_ROW_KEYS)raw[k]=row&&typeof row[k]==="string"?row[k]:"";
    // Defence in depth for F1: a row whose server status has moved past
    // 'new' (seen/imported/cancelled) is never surfaced as a fresh web
    // order, even if an older inbox build returns it. A missing status
    // (legacy payloads) keeps the previous behaviour.
    if(raw.status&&raw.status!=="new")continue;
    let x;
    try{x=parseWebRequests({schema:"incira.web.requests.v1",requests:[raw]})[0]}catch(e){invalid++;continue}
    if(seen.has(x.id))continue;
    seen.add(x.id);
    added.push(webRequestDraft(x,owner,cleanWebMeta(row&&row.meta)));
  }
  cfg.lastSyncAt=Date.now();
  if(!added.length){saveWebSyncConfig(cfg);return {ok:true,added:0,skipped:rows.length-invalid,invalid,total:rows.length}}
  const before=clone(pro);
  try{pro.serviceDrafts=[...existing,...added];savePro()}catch(e){pro=before;return {ok:false,reason:"storage"}}
  cfg.refs=[...cfg.refs,...added.map(d=>d.webId)];cfg.lastOkAt=Date.now();saveWebSyncConfig(cfg);
  return {ok:true,added:added.length,skipped:rows.length-added.length-invalid,invalid,total:rows.length};
}
function openWebSync(){
  if(!canSyncWebOrders())return;
  const owner=pro.cur,cfg=webSyncConfig();
  sheet("مزامنة طلبات الموقع",'<p class="note">تجلب المزامنة طلبات الموقع الجديدة تلقائيًا عبر اتصال آمن وبمفتاح قراءة فقط، وتحفظها كطلبات موقع بانتظار التسعير — دون تسعير أو مدفوعات أو خصم مخزون. الاستيراد اليدوي بالملف يبقى متاحًا كخيار احتياطي.</p>'+(webSyncDeviceToken()?'<p class="note">هالجهاز داخل «أجهزتي»، فالمزامنة تشتغل بدون مفتاح القراءة.</p>':"")+'<label>مفتاح القراءة المخصص لطلبات الموقع<input type="password" data-sync-token autocomplete="off" placeholder="'+(webSyncHasToken()?"مدخل في هذه الجلسة":"أدخل مفتاح القراءة")+'"></label><label class="ck sm"><input type="checkbox" data-sync-remember'+(webSyncRemembered(owner)?" checked":"")+'><span>تذكّر المفتاح على هذا الجهاز (الطلبات الجديدة تدخل «الوارد» تلقائيًا)</span></label><p class="note">بدون التذكّر يبقى المفتاح في ذاكرة هذه الجلسة فقط ويُطلب عند كل فتح. مع التذكّر يُحفظ على هذا الجهاز وحده، ولا يدخل أي نسخة احتياطية أو سجل، و«نسيان المفتاح» يمسحه.</p><label>رابط خدمة الطلبات<input type="text" readonly data-sync-api dir="ltr" value="'+esc(webSyncApiBase())+'"></label>'+(cfg.lastOkAt?'<p class="note">آخر مزامنة ناجحة: '+esc(new Date(cfg.lastOkAt).toLocaleString("ar-AE"))+'</p>':"")+'<button type="button" class="btn2 pri2" data-sync-now>مزامنة الآن</button><button type="button" class="btn2" data-sync-shopify>مزامنة طلبات المتجر (Shopify)</button><button type="button" class="btn2" data-sync-manual>الاستيراد اليدوي بالملف</button>'+(webSyncHasToken()||webSyncRemembered(owner)?'<button type="button" class="btn2" data-sync-clear>نسيان المفتاح</button>':""),body=>{
    body.querySelector("[data-sync-manual]").onclick=()=>openWebRequestImport();
    const clear=body.querySelector("[data-sync-clear]");
    if(clear)clear.onclick=()=>{forgetWebSyncKey();closeSheet();renderInbox();toast("نُسي المفتاح من الذاكرة ومن هذا الجهاز")};
    const btn=body.querySelector("[data-sync-now]");
    btn.onclick=async()=>{
      if(!canSyncWebOrders()||pro.cur!==owner)return;
      const typed=body.querySelector("[data-sync-token]").value.trim();
      if(typed)setWebSyncToken(typed);
      if(!webSyncCredential()){toast("ادخل «أجهزتي» من الإعدادات، أو أدخل مفتاح القراءة");return}
      body.querySelector("[data-sync-token]").value="";
      const remember=body.querySelector("[data-sync-remember]");
      if(remember)rememberWebSyncKey(remember.checked);
      btn.disabled=true;
      let res;
      try{res=await syncWebOrders((u,o)=>fetch(u,o))}catch(e){res={ok:false,reason:"connection"}}
      btn.disabled=false;
      if(!res.ok){toast(res.reason==="device"?WEB_SYNC_DEVICE_MSG.device:res.reason==="unsupported"?WEB_SYNC_DEVICE_MSG.unsupported:res.reason==="expired"?"انتهت صلاحية المفتاح — أدخله من جديد":res.reason==="unauthorized"?"المفتاح غير مقبول — تحقق منه وأعد الإدخال":res.reason==="permission"?"الصلاحية الحالية لا تسمح بالمزامنة":res.reason==="storage"?"تعذر حفظ الطلبات المستوردة":"تعذر الاتصال بخادم الطلبات — تحقق من الإنترنت وحاول مجددًا");return}
      closeSheet();refreshAll();
      toast(res.added?"تمت مزامنة "+res.added+" طلب جديد للمراجعة":"لا توجد طلبات جديدة");
    };
    const shopBtn=body.querySelector("[data-sync-shopify]");
    if(shopBtn)shopBtn.onclick=async()=>{
      if(!canSyncWebOrders()||pro.cur!==owner)return;
      const typed=body.querySelector("[data-sync-token]").value.trim();
      if(typed)setWebSyncToken(typed);
      if(!webSyncCredential()){toast("ادخل «أجهزتي» من الإعدادات، أو أدخل مفتاح القراءة");return}
      body.querySelector("[data-sync-token]").value="";
      const remember=body.querySelector("[data-sync-remember]");
      if(remember)rememberWebSyncKey(remember.checked);
      shopBtn.disabled=true;
      let res;
      try{res=await syncShopifyOrders((u,o)=>fetch(u,o))}catch(e){res={ok:false,reason:"connection"}}
      shopBtn.disabled=false;
      if(!res.ok){toast(res.reason==="device"?WEB_SYNC_DEVICE_MSG.device:res.reason==="unsupported"?WEB_SYNC_DEVICE_MSG.unsupported:res.reason==="expired"?"انتهت صلاحية المفتاح — أدخله من جديد":res.reason==="unauthorized"?"المفتاح غير مقبول — تحقق منه وأعد الإدخال":res.reason==="permission"?"الصلاحية الحالية لا تسمح بالمزامنة":res.reason==="busy"?"البيانات تغيّرت من نافذة ثانية — جرّب المزامنة مرة ثانية":res.reason==="storage"?"تعذر حفظ الطلبات المستوردة":"تعذر الاتصال بخادم الطلبات — تحقق من الإنترنت وحاول مجددًا");return}
      closeSheet();refreshAll();
      toast((res.added?"تمت مزامنة "+res.added+" طلب من المتجر":"لا توجد طلبات متجر جديدة")+(res.changed?" · "+res.changed+" طلب تغيّر في Shopify"+(res.review?" ("+res.review+" يحتاج مراجعتك)":""):""));
    };
  });
}
const WEB_SYNC_DEVICE_MSG={device:"انتهى دخول هالجهاز — ادخل «أجهزتي» من جديد من الإعدادات",unsupported:"خادم الطلبات للحين يطلب مفتاح القراءة"};
/* END WEB ORDER SYNC */
/* V8.7 new-order notifications in INCIRA PRO. The read-only key registers
   this device with the orders Worker; the push carries the order reference
   and a tap opens that order's card. Separate from the read-only sync slice
   above: this is the one place the app sends a POST, and only to add or
   remove its own device. */
/* V8.7.7 (Talal, 26 Dec 2026: «إيه أصلحه»): the number on the home screen
   icon is set by a new-order push and nothing ever cleared it, so it kept
   showing old test orders after they were gone from the app. Opening the
   app means its orders have been seen, so the number is cleared. */
function clearIconBadge(){try{if(typeof navigator!=="undefined"&&typeof navigator.clearAppBadge==="function")navigator.clearAppBadge().catch(()=>{})}catch(e){}}
const PUSH_FLAG_KEY="p3dcalc_push_device_v1";
const pushSupported=()=>typeof navigator!=="undefined"&&"serviceWorker" in navigator&&typeof window!=="undefined"&&"PushManager" in window&&"Notification" in window;
const appInstalled=()=>{try{return navigator.standalone===true||window.matchMedia("(display-mode: standalone)").matches}catch(e){return false}};
const pushOn=()=>{try{return !!localStorage.getItem(PUSH_FLAG_KEY)}catch(e){return false}};
function b64uToBytes(s){const b=atob(String(s).replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-String(s).length%4)%4));return Uint8Array.from(b,c=>c.charCodeAt(0))}
async function pushCall(path,body){
  const cred=webSyncCredential();if(!cred)throw new Error("unauthorized");
  const r=await fetch(webSyncApiBase()+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+cred.token,"X-INCIRA-SYNC":"1",...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store",credentials:"omit",redirect:"error"});
  if(r.status===401||r.status===403){
    let code="";
    try{const j=await r.json();code=j&&typeof j.error==="string"?j.error:""}catch(e){}
    // Same rule as the inbox: only a 401 "device" signs this device out, and
    // only if the key it refused is still this device's key. A read key is
    // never forgotten here.
    if(cred.kind==="device"){
      if(r.status===401&&code==="device"){webSyncForgetDevice(cred.token);throw new Error("device")}
      throw new Error("unsupported");
    }
    throw new Error("unauthorized");
  }
  if(!r.ok)throw new Error("connection");
  return r.json();
}
async function enableOrderPush(){
  if(!canSyncWebOrders())return;
  if(!pushSupported()){toast("الإشعارات غير مدعومة في هذا المتصفح");return}
  if(!appInstalled()){toast("أضف التطبيق للشاشة الرئيسية وافتحه منها، بعدين فعّل الإشعارات");return}
  if(!restoreWebSyncKey()){toast("ادخل «أجهزتي» أو أدخل مفتاح القراءة أول");openWebSync();return}
  let perm="default";try{perm=await Notification.requestPermission()}catch(e){}
  if(perm!=="granted"){toast("الإشعارات غير مسموحة — فعّلها من إعدادات الجوال للتطبيق");return}
  try{
    const reg=await navigator.serviceWorker.ready;
    const {key}=await pushCall("/admin/push-key");
    if(typeof key!=="string"||!key)throw new Error("connection");
    let sub=await reg.pushManager.getSubscription();
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uToBytes(key)});
    const j=sub.toJSON();
    await pushCall("/admin/push-subscribe",{endpoint:j.endpoint,p256dh:j.keys&&j.keys.p256dh,auth:j.keys&&j.keys.auth});
    try{localStorage.setItem(PUSH_FLAG_KEY,"1")}catch(e){}
    renderInbox();toast("تفعّلت الإشعارات على هذا الجهاز ✓");
  }catch(e){const m=e&&e.message;toast(m==="device"||m==="unsupported"?WEB_SYNC_DEVICE_MSG[m]:m==="unauthorized"?"المفتاح ما يسمح بالإشعارات — حدّث خادم الطلبات أول":"تعذر تفعيل الإشعارات — جرّب بعد شوي")}
}
async function disableOrderPush(){
  try{
    const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();
    if(sub){if(restoreWebSyncKey()){try{await pushCall("/admin/push-subscribe",{endpoint:sub.endpoint,remove:true})}catch(e){}}await sub.unsubscribe()}
  }catch(e){}
  try{localStorage.removeItem(PUSH_FLAG_KEY)}catch(e){}
  renderInbox();toast("توقفت الإشعارات على هذا الجهاز");
}
function openSmartOrder(){
  if(storageBlocked||roleBlocksView("calc"))return;
  const services=[["3d","طباعة ثلاثية الأبعاد"],["event","تنسيق مناسبات"],["invite","دعوات إلكترونية"],["gift","هدايا وتوزيعات"],["design","تصميم خاص"],["other","طلب آخر"]];
  sheet("طلب جديد — اختر الخدمة",'<p class="note">اختر الخدمة؛ الخدمات غير الطباعية تحفظ كمسودات محلية.</p><div class="btnrow" style="flex-wrap:wrap">'+services.map(([id,label])=>'<button type="button" class="btn2" data-service="'+id+'" '+'>'+esc(label)+'</button>').join("")+'</div>',body=>{
    for(const [id,label] of services)if(id!=="3d")body.querySelector('[data-service="'+id+'"]').onclick=()=>openServiceDraft(id,label);
    body.querySelector('[data-service="3d"]').onclick=()=>{
      closeSheet();
      sheet("بيانات طلب الطباعة",'<label>اسم العميل<input data-customer autocomplete="off"></label><label>رقم الهاتف<input data-phone type="tel"></label><label>موعد التسليم<input data-due type="date"></label><button type="button" class="btn2 pri2" data-next>متابعة تفاصيل الطباعة</button><button type="button" class="btn2" data-clear>مسح بيانات النموذج</button>',form=>{
        const name=form.querySelector("[data-customer]"),phone=form.querySelector("[data-phone]"),due=form.querySelector("[data-due]");
        if(smartOrderPending&&smartOrderPending.user===pro.cur){name.value=smartOrderPending.name;phone.value=smartOrderPending.phone;due.value=smartOrderPending.due}
        const remember=()=>{smartOrderPending={user:pro.cur,name:name.value,phone:phone.value,due:due.value}};
        form.addEventListener("input",remember);
        name.onchange=()=>{const old=jobs.find(j=>j.name===name.value.trim()&&j.phone);if(old&&!phone.value)phone.value=old.phone;remember()};
        form.querySelector("[data-clear]").onclick=()=>{name.value="";phone.value="";due.value="";smartOrderPending=null};
        form.querySelector("[data-next]").onclick=()=>{
          if(storageBlocked||roleBlocksView("calc"))return;
          if(!name.value.trim()){toast("أدخل اسم العميل");return}
          const values={name:name.value.trim(),phone:phone.value.trim(),due:due.value};
          const prev=clone(draft), candidate={...newDraft(),...values};
          try{persistEntries([[K.draft,candidate]])}catch(e){toast("تعذر حفظ الطلب الجديد");return}
          draft=candidate;smartOrderPending=null;closeSheet();fillTop();renderParts();recalc();location.hash="calc";
          if(hasContent(prev))toast("بديت طلب جديد","رجّع السابق",()=>{try{persistEntries([[K.draft,prev]])}catch(e){return}draft=prev;fillTop();renderParts();recalc()});
        };
      });
    };
  });
}
$("newOrder").onclick=openSmartOrder;
$("svcDraftsBtn").onclick=openServiceDrafts;
$("reprice").onclick=()=>{const q=quoteState();if(!q.existing||!q.same)return;draft.reprice=!draft.reprice;saveDraft();recalc()};
const hasContent=d=>!!(d&&(d.name.trim()||d.parts.some(p=>num(p.w)>0||num(p.h)>0)));

function recalc(){
  const cur=S.cur;
  document.querySelectorAll(".cur").forEach(e=>e.textContent=cur);
  document.querySelectorAll(".cur-k").forEach(e=>e.textContent=cur+"/ك.و.س");
  document.querySelectorAll(".cur-h").forEach(e=>e.textContent=cur+"/ساعة");
  const q=quoteState(), R=q.R;
  const ready=hasPricingInput(draft)||q.preserved;
  $("price").textContent=ready?quoteMoney(R,R.total):"—";
  const pricingNote=q.preserved?"السعر المحفوظ — لا يتغير بتعديل بيانات العميل":q.existing?`السعر السابق ${quoteMoney(q.existing.R,q.existing.R.total)} — راجع التعديل قبل الحفظ`:"";
  const catalogNote=!q.existing&&draft.catalogEstimate?`تقدير الكتالوج المحلي وقت الاستيراد: ${quoteMoney(draft.catalogEstimate,draft.catalogEstimate.total)} — راجع الفرق`:"";
  const partial=ready&&!q.preserved&&(!draft.parts.some(p=>num(p.w)>0)||!draft.parts.some(p=>num(p.h)>0)||draft.parts.some(p=>!(num(p.w)>0||num(p.h)>0)));
  $("priceSub").textContent=!ready?"أدخل وزن القطعة أو وقتها لعرض السعر":[partial?"تقدير مبدئي — راجع الوزن والوقت":"",R.q>1?`${R.q} قطع · متوسط القطعة ${quoteMoney(R,R.total/R.q)} (تكلفتها ${quoteMoney(R,R.totalCost/R.q)})`:"",pricingNote,catalogNote].filter(Boolean).join(" · ");
  $("reprice").hidden=!q.existing||!q.same;
  $("reprice").textContent=draft.reprice?"الرجوع للسعر المحفوظ":"إعادة حساب السعر الحالي";
  $("cost").textContent=ready?fmt(R.totalCost,2):"—";
  $("profit").textContent=ready?fmt(R.total-R.totalCost,2):"—";
  $("pm").textContent=ready&&R.total>0?`(${Math.round((R.total-R.totalCost)/R.total*100)}%)`:"";
  const pph=ready&&R.h>0?(R.total-R.totalCost)/R.h:null, tgt=num(S.targetPH);
  $("pph").textContent=pph==null?"—":fmt(pph,1);
  $("pph").className="num"+(pph==null||!tgt?"":pph>=tgt?" good":" bad");
  const pw=ready?PRO.priceWarnings(R.total,R.totalCost,S.minMargin):[];
  $("priceWarn").hidden=!pw.length;$("priceWarn").className="pwarn "+(pw[0]?pw[0].level:"");$("priceWarn").textContent=pw.map(w=>w.text).join(" · ");
  $("adj").innerHTML=(ready?R.adj:[]).map(([t,v])=>`<li><span>${esc(t)}</span><b class="num">${v<0?"−":"+"}${esc(fmt(Math.abs(v),2))}</b></li>`).join("");
  $("customTxt").textContent=`تخصيص (اسم أو شعار) +${fmt(num(S.customFee),0)} ${S.cur}`;
  $("rushBox").hidden=!R.rush;
  if(R.rush){$("rushOn").checked=!draft.noRush;$("rushTxt").textContent=`التسليم قريب: أضف رسوم استعجال ${fmt(num(S.rushPct),0)}%`}
  $("wt").textContent=`${fmt(R.w,0)}g · ${hm(R.h)}`;
  $("cost2").textContent=ready?quoteMoney(R,R.totalCost):"—";
  $("marginV").textContent=$("margin").value+"%";
  document.querySelectorAll("#mChips button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===String($("margin").value)));
  $("bar").innerHTML=(ready?R.parts:[]).map((p,i)=>R.totalCost>0&&p[1]>0?`<i style="width:${p[1]/R.totalCost*100}%;background:${COLS[i]}"></i>`:"").join("");
  $("legend").innerHTML=(ready?R.parts:[]).map((p,i)=>`<li><i style="background:${COLS[i]}"></i><span>${p[0]}</span><b class="num">${fmt(p[1],2)}</b><em class="num">${R.totalCost>0?Math.round(p[1]/R.totalCost*100):0}%</em></li>`).join("");
  renderNeed();
  $("partsSum").textContent=draft.parts.length>1?`${draft.parts.length} أنواع · ${R.q} قطعة`:"";
  const paid=num(draft.paid), rest=R.total-paid;
  const paidCur=$("paid").parentElement?.querySelector(".cur");if(paidCur)paidCur.textContent=R.cur||S.cur;
  $("payState").innerHTML=paid<=0?`<span class="due ok">ما دفع شي</span>`:rest>0.005?`<span class="due soon">باقي <b class="num">${esc(quoteMoney(R,rest))}</b></span>`:`<span class="due paid">مدفوع بالكامل ✓</span>`;
  const pct=R.total>0?Math.round(paid/R.total*100):0;
  document.querySelectorAll("#payChips button").forEach(b=>b.setAttribute("aria-pressed",paid>0||b.dataset.p==="0"?String(+b.dataset.p===pct):"false"));
  updDueWarn();
}

/* ============ quote: text, WhatsApp, image ============ */
function quoteText(j){
  const R=j.R, m=v=>fmt(v,2)+" "+R.cur;
  const lines=[`عرض سعر — طباعة ثلاثية الأبعاد`+(S.shopName?`\n${S.shopName}`:"")];
  if(j.name)lines.push(`الطلب: ${j.name}`);
  if(ordLabel(j))lines.push(`رقم الطلب: ${ordLabel(j)}`);
  lines.push("");
  R.items.forEach((it,i)=>lines.push(`${R.items.length>1?(i+1)+". ":""}${it.name||"قطعة"} — ${it.mat} × ${it.q}`));
  lines.push("",`الإجمالي: ${m(R.total)}`);
  const paid=num(j.paid);if(paid>0)lines.push(paid>=R.total-0.005?"مدفوع بالكامل ✓":`المدفوع: ${m(paid)} · الباقي: ${m(R.total-paid)}`);
  if(j.due)lines.push(`موعد التسليم: ${j.due}`);
  if(S.shopLine)lines.push("",S.shopLine);
  lines.push("",`— ${CREDIT}: ${APP_URL}`);
  return lines.join("\n");
}
const draftJob=()=>({name:draft.name.trim(),phone:draft.phone,due:draft.due,paid:draft.paid,date:today(),R:quoteState().R});
function waNumber(ph){
  let d=String(ph||"").replace(/\D/g,"");
  if(d.startsWith("00"))d=d.slice(2);
  if(/^05\d{8}$/.test(d))d="971"+d.slice(1);       // UAE mobile 05xxxxxxxx
  else if(/^5\d{8}$/.test(d))d="971"+d;
  return d;
}
function shopGate(done){
  const miss=[];if(!String(S.shopName||"").trim())miss.push("اسم المتجر");if(!String(S.shopWa||"").trim())miss.push("رقم واتساب المحل");
  if(!miss.length){done();return}
  let active=true;
  sheet("هوية المتجر ناقصة",`<p class="note">${miss.join(" و")} فاضي في الإعدادات. هالمستند بيصدر بهوية عامة، بدون اسم متجرك ورقمك.</p><button type="button" class="btn2 pri2" data-gate-setup>كمّل الإعداد</button> <button type="button" class="btn2" data-gate-once>متابعة مرة وحدة</button>`,body=>{
    body.querySelector("[data-gate-setup]").onclick=()=>{if(!active)return;active=false;closeSheet();location.hash="settings"};
    body.querySelector("[data-gate-once]").onclick=()=>{if(!active)return;active=false;closeSheet();done()};
    return ()=>{active=false};
  });
}
function openWA(j){
  const n=waNumber(j.phone);openUrl(`https://wa.me/${n}?text=${encodeURIComponent(quoteText(j))}`);
  if(!n)toast("ما فيه رقم — اختر الزبون من واتساب");
}
function openStageWA(j){openSmartWA("job",j.id)}
async function copyText(txt){
  const box=$("quoteBox");
  try{await navigator.clipboard.writeText(txt);box.hidden=true;toast("تم النسخ")}
  catch(e){box.value=txt;box.hidden=false;box.focus();box.select();toast("انسخ النص من المربع")}
}
function loadImg(src){return new Promise(r=>{if(!src)return r(null);const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src})}
async function quoteImage(j){
  try{await Promise.all([400,600,700].map(w=>document.fonts.load(`${w} 20px "Plex Ar"`,"عرض")))}catch(e){}
  const R=j.R, W=1080, F='"Plex Ar", system-ui, sans-serif', P=72, paid=num(j.paid);
  const rows=R.items.length, H=588+rows*84+(j.due?60:0)+(paid>0?60:0)+(S.shopLine?44:0)+80;
  const c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");
  x.direction="rtl";x.textBaseline="alphabetic";
  x.fillStyle="#ffffff";x.fillRect(0,0,W,H);
  x.fillStyle="#1f2a31";x.fillRect(0,0,W,210);
  const lg=await loadImg(logo); let tx=W-P;
  if(lg){const s=120,r=Math.min(s/lg.width,s/lg.height),w=lg.width*r,h=lg.height*r;x.fillStyle="#ffffff";roundRect(x,W-P-136,45,136,120,22);x.fill();x.drawImage(lg,W-P-136+(136-w)/2,45+(120-h)/2,w,h);tx=W-P-136-28}
  x.textAlign="right";x.fillStyle="#ffffff";x.font=`700 46px ${F}`;x.fillText(S.shopName||"عرض سعر",tx,112);
  x.fillStyle="#9fb0b8";x.font=`400 28px ${F}`;x.fillText(S.shopName?"عرض سعر · طباعة ثلاثية الأبعاد":"طباعة ثلاثية الأبعاد",tx,158);
  x.textAlign="left";x.fillStyle="#9fb0b8";x.font=`400 26px ${F}`;x.direction="ltr";x.fillText(j.date||today(),P,112);x.direction="rtl";
  let y=290;x.textAlign="right";x.fillStyle="#172026";x.font=`700 40px ${F}`;x.fillText(j.name||"طلب طباعة",W-P,y);
  y+=36;x.strokeStyle="#e2e7ea";x.lineWidth=2;
  x.fillStyle="#5f6b72";x.font=`400 24px ${F}`;y+=40;x.fillText("القطعة",W-P,y);x.textAlign="left";x.fillText("الكمية",P,y);
  y+=22;x.beginPath();x.moveTo(P,y);x.lineTo(W-P,y);x.stroke();
  for(const it of R.items){
    y+=56;x.textAlign="right";x.fillStyle="#172026";x.font=`600 32px ${F}`;x.fillText(it.name||"قطعة",W-P,y);
    x.fillStyle="#5f6b72";x.font=`400 24px ${F}`;x.fillText(it.mat,W-P,y+30);
    x.textAlign="left";x.direction="ltr";x.fillStyle="#172026";x.font=`600 32px ${F}`;x.fillText("× "+it.q,P,y);x.direction="rtl";
    y+=28;x.beginPath();x.moveTo(P,y+12);x.lineTo(W-P,y+12);x.stroke();
  }
  y+=70;x.fillStyle="#fff4ec";roundRect(x,P,y,W-2*P,130,24);x.fill();
  x.textAlign="right";x.fillStyle="#5f6b72";x.font=`400 28px ${F}`;x.fillText("الإجمالي",W-P-32,y+76);
  x.textAlign="left";x.fillStyle="#e85a0c";x.font=`700 60px ${F}`;x.fillText(`${fmt(R.total,2)} ${R.cur}`,P+32,y+86);
  y+=130;
  if(paid>0){y+=60;x.textAlign="right";x.fillStyle="#172026";x.font=`600 28px ${F}`;x.fillText(paid>=R.total-0.005?"مدفوع بالكامل ✓":`المدفوع ${fmt(paid,2)} · الباقي ${fmt(R.total-paid,2)} ${R.cur}`,W-P,y)}
  if(j.due){y+=60;x.textAlign="right";x.fillStyle="#172026";x.font=`600 28px ${F}`;x.fillText("موعد التسليم: "+j.due,W-P,y)}
  if(S.shopLine){x.textAlign="center";x.fillStyle="#5f6b72";x.font=`400 24px ${F}`;x.fillText(S.shopLine,W/2,H-80)}
  x.textAlign="center";x.fillStyle="#9aa6ac";x.font=`400 20px ${F}`;x.fillText(CREDIT+" — انستقرام @incira.ae",W/2,H-34);
  return await new Promise(r=>c.toBlob(r,"image/png"));
}
function roundRect(x,a,b,w,h,r){x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()}
async function shareImage(j){
  const blob=await quoteImage(j); if(!blob){toast("ما قدرت أسوي الصورة");return}
  const file=new File([blob],`quote-${(j.name||"order").replace(/[^\p{L}\p{N}]+/gu,"-")}.png`,{type:"image/png"});
  try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file]});return}}catch(e){if(e&&e.name==="AbortError")return}
  const u=URL.createObjectURL(blob);$("imgOut").src=u;$("imgModal").hidden=false;
}
$("imgClose").onclick=()=>{$("imgModal").hidden=true;URL.revokeObjectURL($("imgOut").src)};
$("imgModal").addEventListener("click",e=>{if(e.target.id==="imgModal")$("imgClose").click()});
function shareDraftQuote(send){
  if(storageBlocked||!allowed("view.calc","مشاركة العرض"))return;
  const q=quoteState();
  if(!hasPricingInput(draft)&&!q.preserved){toast("أدخل وزن القطعة أو وقتها أولًا");showJobErr("share");return}
  const job=draftJob(), fingerprint=JSON.stringify([draft,job]);
  shopGate(()=>{
    if(storageBlocked||!allowed("view.calc","مشاركة العرض"))return;
    if(JSON.stringify([draft,draftJob()])!==fingerprint){toast("تغيّر العرض — افتح المشاركة مرة ثانية");return}
    send(job);
  });
}
$("wa").onclick=()=>shareDraftQuote(openWA);
$("img").onclick=()=>shareDraftQuote(shareImage);
$("copy").onclick=()=>shareDraftQuote(j=>copyText(quoteText(j)));

/* ============ share the app ============ */
async function shareApp(){
  const data={title:"INCIRA · حاسبة الطباعة الثلاثية",text:"حاسبة مجانية لتكلفة وسعر بيع الطباعة الثلاثية الأبعاد، تشتغل على الجوال وبدون نت:",url:APP_URL};
  try{if(navigator.share){await navigator.share(data);return}}catch(e){if(e&&e.name==="AbortError")return}
  copyText(data.text+"\n"+APP_URL);
}
$("shareApp").onclick=shareApp;
$("shareWa").onclick=()=>openUrl("https://wa.me/?text="+encodeURIComponent("حاسبة مجانية لتكلفة وسعر بيع الطباعة الثلاثية الأبعاد 👇\n"+APP_URL));

/* ============ toast ============ */
let tTimer;
function toast(text,action,fn){
  const t=$("toast");t.textContent="";const s=document.createElement("span");s.textContent=text;t.append(s);
  if(action){const b=document.createElement("button");b.type="button";b.textContent=action;b.onclick=()=>{fn();t.classList.remove("on")};t.append(b)}
  t.classList.add("on");clearTimeout(tTimer);tTimer=setTimeout(()=>t.classList.remove("on"),action?5000:2400);
}

/* ============ orders ============ */
const strip=R=>({total:R.total,totalCost:R.totalCost,w:R.w,h:R.h,q:R.q,cur:R.cur,mat:R.mat,items:R.items,adj:R.adj||[],bd:R.parts.map(p=>[p[0],+p[1].toFixed(3)]),kwh:+R.kwh.toFixed(3),pid:R.pid});
const pphOf=R=>R.h>0?(R.total-R.totalCost)/R.h:0;
const restOf=j=>Math.max(0,j.R.total-num(j.paid));
function saveJob(){
  if(storageBlocked)return;
  const q=quoteState(), {R,existing:ex,preserved}=q;
  if(!hasPricingInput(draft)&&!preserved){toast("أدخل وزن القطعة أو وقتها أولًا");showJobErr();return}
  clearJobErr();
  if(ex&&!preserved&&hasPriceChange(ex.R,R)){
    // An in-app dialog works even when native browser dialogs are unavailable/suppressed.
    // Consent is bound to this exact order, draft and recalculated result, never transferable.
    const fingerprint=JSON.stringify([draft,ex,strip(R)]);
    let active=true;
    sheet("اعتماد تغيير التسعير",`
      <p class="note">السعر المحفوظ لن يتغير إلا بعد موافقتك على القيم الجديدة.</p>
      <p class="note">السعر السابق: <b class="num">${esc(quoteMoney(ex.R,ex.R.total))}</b><br>السعر الجديد: <b class="num">${esc(quoteMoney(R,R.total))}</b></p>
      <p class="note">التكلفة السابقة: <b class="num">${esc(quoteMoney(ex.R,ex.R.totalCost))}</b><br>التكلفة الجديدة: <b class="num">${esc(quoteMoney(R,R.totalCost))}</b></p>
      <div class="btnrow"><button type="button" class="btn2" data-o="cancel">إلغاء</button><button type="button" class="btn2 pri2" data-o="confirm">اعتماد السعر وحفظ التعديل</button></div>`,body=>{
        const cancel=body.querySelector('[data-o="cancel"]'), confirm=body.querySelector('[data-o="confirm"]');
        const modal=$("sheet"), close=$("sheetX"), focusables=[close,cancel,confirm];
        const trap=e=>{
          if(e.key!=="Tab")return;
          const i=focusables.indexOf(document.activeElement);
          if(i<0||(!e.shiftKey&&i===focusables.length-1)||(e.shiftKey&&i===0)){
            e.preventDefault();focusables[e.shiftKey?focusables.length-1:0].focus();
          }
        };
        modal.addEventListener("keydown",trap);
        cancel.focus();
        cancel.onclick=()=>{if(active)closeSheet()};
        confirm.onclick=()=>{
          if(!active)return;
          confirm.disabled=true;
          const latest=quoteState();
          const stillSame=!storageBlocked&&latest.existing&&!latest.preserved&&
            JSON.stringify([draft,latest.existing,strip(latest.R)])===fingerprint;
          closeSheet();
          if(!stillSame){if(!storageBlocked)toast("تغيّر الطلب أو التسعير — راجع القيم واعتمدها من جديد.");return}
          commitJob(latest);
        };
        return ()=>{active=false;modal.removeEventListener("keydown",trap);if(!storageBlocked)$("save").focus()};
      });
    return;
  }
  if(!ex&&!draft.editId&&draft.parts.some(p=>p&&p.src&&p.src.t==="idea")){
    // V8.11.1: a calculation holding a borrowed idea stays a trial until
    // Talal explicitly says «order» (his call, 28 Dec 2026) — the system
    // keeps whatever he records, so the choice is asked at save time.
    const fingerprint=JSON.stringify(draft);
    let active=true;
    sheet("طلب ولا تجربة؟",'<p class="note">هالحسبة فيها قطعة من أفكارك (تجربة) — تحفظها طلب ولا تبقى تجربة؟</p><div class="btnrow"><button type="button" class="btn2" data-ask-trial>خليها تجربة</button><button type="button" class="btn2 pri2" data-ask-order>احفظ كطلب</button></div>',body=>{
      const trial=body.querySelector('[data-ask-trial]'),order=body.querySelector('[data-ask-order]');
      trial.onclick=()=>{if(!active)return;active=false;closeSheet();toast("بقيت تجربة — ما دخلت الطلبات")};
      order.onclick=()=>{
        if(!active)return;active=false;
        const latest=quoteState();
        closeSheet();
        if(storageBlocked||latest.existing||JSON.stringify(draft)!==fingerprint){if(!storageBlocked)toast("تغيّرت الحسبة — راجعها واحفظ من جديد");return}
        commitJob(latest);
      };
      return ()=>{active=false};
    });
    return;
  }
  commitJob(q);
}
// Waste, setup and labour costs alone do not constitute a printable part.
function hasPricingInput(d){return !!d&&Array.isArray(d.parts)&&d.parts.some(p=>p&&(num(p.w)>0||num(p.h)>0))}
function showJobErr(action="save"){
  const e=$("jobErr");if(!e)return;
  e.textContent=action==="share"?"لا يمكن مشاركة العرض بعد — اكتب وزن القطعة أو وقتها أولًا":"لا يمكن حفظ الطلب بعد — اكتب وزن القطعة أو وقتها أولًا";
  e.hidden=false;
  const parts=$("parts");if(!parts||!parts.querySelectorAll)return;
  for(const inp of parts.querySelectorAll('[data-k="w"],[data-k="h"]'))if(!(num(inp.value)>0)){const w=inp.closest(".in");if(w)w.classList.add("field-err")}
}
function clearJobErr(){
  const e=$("jobErr");if(e){e.hidden=true;e.textContent=""}
  const parts=$("parts");if(!parts||!parts.querySelectorAll)return;
  for(const f of parts.querySelectorAll(".field-err"))f.classList.remove("field-err");
}
function commitJob(q){
  if(storageBlocked)return;
  const {R,existing:ex,preserved}=q;
  if(ex&&draft.ledgerStale){toast("الطلب تغيّر من جهاز ثاني وأنت تعدّله، فما حفظت عشان ما يروح التغيير. افتحه من الطلبات من جديد.");return}
  // Recorded receipts are a minimum: an older draft cannot erase a confirmed collection.
  const received=ex?rcpSum(ex):0;
  if(received>0&&(num(draft.paid)+0.005<received||R.total+0.005<received)){
    toast("المدفوع أو سعر الطلب أقل من سندات القبض المسجلة — راجع المبالغ أولاً.");return;
  }
  if(Math.abs(num(draft.paid)-num(ex&&ex.paid))>0.005){toast("المدفوع لا يتغير من الحاسبة — سجّل دفعة بسند قبض بعد حفظ الطلب.");return}
  if(ex&&num(ex.paid)>R.total+0.005){toast("السعر أقل من المدفوع التاريخي — راجع المبالغ أولاً.");return}
  const name=draft.name.trim()||`طلب ${jobs.length+1}`;
  const before=clone({jobs,spools,log,draft,audit});
  const stockChanged=!!(ex&&ex.used&&(!stockSignature(ex.d)||stockSignature(ex.d)!==stockSignature(draft)));
  if(stockChanged&&ex.printSync){toast("استهلاك هذه الطبعة مسجل من الطابعة — صالح المخزون بالوزن ولا تعد خصم الطلب.");return}
  try{
    delete draft.reprice;
    if(ex){
      if(stockChanged)restoreStock(ex,true);
      Object.assign(ex,{name,phone:draft.phone,custAddr:draft.custAddr||"",custEmirate:draft.custEmirate||"",due:draft.due,paid:num(draft.paid),d:clone(draft),R:preserved?storedResult(ex.R,draft):strip(R)});
      if(stockChanged)useStock(ex,true);
      histAdd(ex,`تعديل الطلب${preserved?"":` · السعر ${fmt(ex.R.total,2)} ${ex.R.cur}`}${stockChanged?" · تعدّل خصم المخزون":""}`);
    }else{
      const id=uid();draft.editId=id;
      const nj={id,name,phone:draft.phone,custAddr:draft.custAddr||"",custEmirate:draft.custEmirate||"",due:draft.due,date:today(),st:"new",paid:num(draft.paid),d:clone(draft),R:strip(R),hist:[]};
      if(typeof draft.webId==="string"&&draft.webId)nj.webId=draft.webId.slice(0,64);
      jobs.unshift(nj);histAdd(nj,`إنشاء الطلب · ${fmt(nj.R.total,2)} ${nj.R.cur}`);
    }
    const entries=[[K.jobs,jobs],[K.draft,draft]];
    if(stockChanged)entries.push([K.spl,spools],[K.log,log]);
    entries.push([K.audit,audit]);
    persistEntries(entries);
  }catch(e){
    ({jobs,spools,log,draft,audit}=before);
    if(!storageBlocked)toast("ما انحفظ الطلب — بياناتك السابقة بقيت كما هي. أعد المحاولة بعد توفير مساحة تخزين.");
    return;
  }
  if(ex)toast("انحفظ التعديل ✓");
  else toast("انحفظ الطلب ✓","عرض الطلبات",()=>{location.hash="orders"});
  fillTop();recalc();refreshAll();
}
function dueChip(j){
  if(!j.due||!isOpen(j))return "";
  const d=daysTo(j.due);
  const [c,t]=d<0?["late",`متأخر ${-d} يوم`]:d===0?["soon","التسليم اليوم"]:d===1?["soon","التسليم بكرة"]:d<=3?["soon",`بعد ${d} أيام`]:["ok",`التسليم ${j.due}`];
  return `<span class="due ${c}">${t}</span>`;
}
function payChip(j){const r=restOf(j);return r>0.005?`<span class="due soon">باقي <b class="num">${esc(fmt(r,2))}</b></span>`:`<span class="due paid">مدفوع ✓</span>`}
function shortChip(j){
  if(!pending(j)||!spools.length)return "";
  const n=needOf(j.d),st=stockByMat();
  return Object.keys(n).some(k=>n[k]>(st[k]||0))?`<span class="due late">المخزون ما يكفي</span>`:"";
}
const ICON={
  open:'<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  wa:'<svg viewBox="0 0 24 24"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.6-2-.9-.8.8a4 4 0 0 1-2-2l.8-.8-.9-2z"/></svg>',
  img:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>',
  del:'<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
  inv:'<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  cash:'<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
  hist:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>'
};
const dueKey=j=>isOpen(j)&&j.due?j.due:"9999";
function sortOpen(list){return list.slice().sort((a,b)=>dueKey(a).localeCompare(dueKey(b))||String(b.date).localeCompare(String(a.date)))}
function invChip(j){const d=activeInv(j);return d?`<span class="due ok num" dir="ltr">${esc(d.no)}</span>`:""}
function jobCard(j){
  const R=j.R, nx=NEXT[j.st], unpaid=restOf(j)>0.005, fin=canFin("view.finance"),price=fin||canFin("view.calc"),pay=canFin("pay"),docs=canFin("view.invoices"),edit=canFin("edit.orders");
  return `<li data-id="${esc(j.id)}"${j.st==="cancel"?' class="cancelled"':""}>
    <div class="o-h"><b>${esc(j.name)}${j.phone&&canFin("view.customers")?`<small>${esc(j.phone)}</small>`:""}</b>${price?`<span class="num">${esc(fmt(R.total,2))} ${esc(R.cur)}</span>`:""}</div>
    <div class="o-p">${R.items.map(it=>`<div>${esc(it.name||"قطعة")} <span>· ${esc(it.mat)} × ${esc(it.q)}</span></div>`).join("")}</div>
    <div class="o-m"><span class="num">${esc(j.date)}</span>${ordLabel(j)?`<span class="num">${esc(ordLabel(j))}</span>`:""}<span class="num">${esc(fmt(R.w,0))}g · ${esc(hm(R.h))}</span>${fin?`<span>ربح <b class="num">${esc(fmt(R.total-R.totalCost,2))}</b>${R.h>0?` · <b class="num ${num(S.targetPH)&&pphOf(R)<num(S.targetPH)?"bad":""}">${esc(fmt(pphOf(R),1))}</b>/ساعة`:""}</span>`:""}${dueChip(j)}${pay?payChip(j):""}${docs?invChip(j):""}${shortChip(j)}</div>
    <div class="o-n"><select class="st" data-s="${j.st}" aria-label="حالة الطلب">${Object.entries(STATUS).map(([k,v])=>`<option value="${k}"${k===j.st?" selected":""}>${v}</option>`).join("")}</select>${nx?`<button type="button" class="next" data-act="next">${nx[1]} ←</button>`:""}${unpaid&&pay?`<button type="button" class="next alt" data-act="paid">تسجيل دفعة</button>`:""}${(j.st==="printing"||j.st==="ready")&&canFin("edit.stock")?`<button type="button" class="next alt" data-act="fail">فشلت الطبعة</button>`:""}</div>
    <div class="o-f"><span class="gap1"></span>
      ${edit?`<button type="button" class="ib" data-act="open" aria-label="فتح وتعديل">${ICON.open}</button>`:""}
      ${edit?`<button type="button" class="ib" data-act="wa" aria-label="إرسال واتساب">${ICON.wa}</button>`:""}
      ${canFin("view.customers")?`<button type="button" class="btn2 sm" data-act="stagewa">إشعار الحالة</button>`:""}
      ${edit?`<button type="button" class="ib" data-act="img" aria-label="صورة عرض السعر">${ICON.img}</button>`:""}
      ${docs||pay?`<button type="button" class="ib" data-act="inv" aria-label="الفاتورة وسند القبض">${ICON.inv}</button>`:""}
      ${fin?`<button type="button" class="ib" data-act="hist" aria-label="سجل التعديلات">${ICON.hist}</button>`:""}
      ${canFin("delete.order")?`<button type="button" class="ib del" data-act="del" aria-label="حذف">${ICON.del}</button>`:""}</div>
  </li>`;
}
function ownerServiceRows(){
  return IncOwnerCore.visibleServices(jobs,pro.serviceDrafts||[]).filter(r=>curRole()==="owner"||(curRole()==="finance"?IncOwnerCore.committedService(r):r.user===pro.cur));
}
const ownerSvcStatus=r=>({cancelled:"cancel",complete:"done",delivered:"done",aftercare:"done",ready:"ready",production:"printing",quality:"printing",design:"printing",confirmed:"pre",deposit:"pre"})[PRO.serviceStage(r)]||"pre";
function renderOwnerServices(q){
  const el=$("ownerServices"), type=$("ownerType").value;
  const list=ownerServiceRows().filter(r=>(!q||[r.name,r.phone,r.webId,ordLabel(r)].some(v=>String(v||"").toLowerCase().includes(q)))&&(filter==="all"||(filter==="open"?!["done","cancel"].includes(ownerSvcStatus(r)):filter==="unpaid"?canFin("pay")&&IncOwnerCore.committedService(r)&&ownerSvcStatus(r)!=="cancel"&&svcRestOf(r)>0.005:ownerSvcStatus(r)===filter)));
  el.hidden=type==="print";
  el.innerHTML=type==="print"?"":list.map(r=>`<li><div><b>${esc(r.name)}</b><small>${esc(SVC_TYPES[r.type]||r.type)} · ${esc(PRO.SERVICE_STAGES[PRO.serviceStage(r)]||"مسودة")} · ${esc(r.due||"")}</small>${canFin("pay")?`<small>${esc(fmt(num(r.price),2))} ${esc(r.cur||S.cur)} · متبقٍ ${esc(fmt(svcRestOf(r),2))}</small>`:""}</div>${canFin("view.calc")&&r.user===pro.cur||curRole()==="finance"?`<button class="btn2 sm" data-svc-open="${esc(r.id)}" type="button">فتح</button>`:""}</li>`).join("");
  return list.length;
}
function renderJobs(){
  const q=$("search").value.trim().toLowerCase(), cur=S.cur;
  let list=jobs.filter(j=>(!q||j.name.toLowerCase().includes(q)||String(j.phone||"").includes(q)||(ordLabel(j)&&(q===String(j.ordNo)||q===ordLabel(j).toLowerCase())))&&(filter==="all"||(filter==="open"?isOpen(j):filter==="pre"?PRO.isPre(j.st):filter==="unpaid"?j.st!=="cancel"&&restOf(j)>0.005:j.st===filter)));
  if(filter==="unpaid"&&!canFin("pay"))list=[];
  if(filter!=="done"&&filter!=="all")list=sortOpen(list);
  const serviceCount=renderOwnerServices(q);
  if($("ownerType").value==="services")list=[];
  $("saved").hidden=$("ownerType").value==="services";
  $("empty").hidden=jobs.length>0||serviceCount>0;
  $("saved").innerHTML=list.length||!jobs.length||serviceCount?list.map(jobCard).join(""):`<li class="empty" style="grid-column:1/-1"><b>ما فيه نتائج</b><span>جرّب بحث أو تصفية ثانية.</span></li>`;
  const mine=jobs.filter(j=>j.R.cur===cur&&IncOwnerCore.committed(j));
  const open=jobs.filter(isOpen);
  const late=open.filter(j=>j.due&&daysTo(j.due)<0).length;
  const srv=ownerServiceRows().filter(r=>!["done","cancel"].includes(ownerSvcStatus(r)));
  const R=canFin("view.finance")?repData("month").cur:null;
  $("stats").innerHTML=`<div><small>طلبات مفتوحة</small><b class="num">${open.length+srv.length}</b></div>
    <div class="${late?"late":""}"><small>متأخرة</small><b class="num">${late+srv.filter(r=>r.due&&daysTo(r.due)<0).length}</b></div>`+(R?`<div class="acc"><small>قيمة الطلبات المؤكدة هذا الشهر</small><b class="num">${esc(fmt(R.revenue,2))}</b></div><div><small>متبقٍ على طلبات الشهر</small><b class="num">${esc(fmt(R.receivable,2))}</b></div>`:"");
  renderReport(mine);
  renderCash(mine);
  renderNeedAll();
  renderBest(mine);
  renderCustomers();
  renderCosts();
  renderInvs();
}
/* ---------- operating costs ---------- */
let costPeriod="month";
function renderCosts(){
  if(!canFin("view.finance")){$("costBody").innerHTML="";$("costSum").textContent="";return}
  const from=costPeriod==="month"?today().slice(0,7)+"-01":costPeriod==="d90"?daysAgo(90):"0000";
  const list=jobs.filter(j=>IncOwnerCore.committed(j)&&j.R.cur===S.cur&&String(j.date)>=from&&j.R.bd);
  const sum={},pr={};let sales=0,cost=0,kwh=0,h=0,est=false;
  for(const j of list){
    const R=j.R;sales+=R.total;cost+=R.totalCost;kwh+=num(R.kwh);h+=num(R.h);if(R.est)est=true;
    for(const [n,v] of R.bd){const k=n==="استهلاك الطابعة والصيانة"?"استهلاك الطابعة":n;sum[k]=(sum[k]||0)+num(v)}
    const p=pr[R.pid]||(pr[R.pid]={h:0,kwh:0,e:0,m:0});p.h+=num(R.h);p.kwh+=num(R.kwh);
    for(const [n,v] of R.bd){if(n==="الكهرباء")p.e+=num(v);if(n==="الصيانة"||n.startsWith("استهلاك الطابعة"))p.m+=num(v)}
  }
  const order=["الكهرباء","الفلامنت","استهلاك الطابعة","الصيانة","هامش الفشل","التجهيز والتشطيب","إضافات"];
  const rows=order.filter(k=>sum[k]>0.005), mx=Math.max(1,...rows.map(k=>sum[k]));
  const buys=log.filter(e=>e.type==="buy"&&e.t>=from&&num(e.amt)>0).reduce((a,e)=>a+num(e.amt),0);
  const fails=log.filter(e=>e.type==="fail"&&e.t>=from).reduce((a,e)=>{const m=matByName(e.mat);return a+num(e.g)/1000*(m?m.p:0)},0);
  $("costSum").textContent=list.length?`${fmt(cost,0)} ${S.cur}`:"";
  $("costBody").innerHTML=!list.length?`<p class="note">ما فيه طلبات في هالفترة.</p>`:`
    <div class="kgrid">
      <div><small>الكهرباء</small><b class="num">${esc(fmt(kwh,1))} kWh</b><span class="num">${esc(fmt(sum["الكهرباء"]||0,2))} ${esc(S.cur)}</span></div>
      <div><small>ساعات الطباعة</small><b class="num">${esc(fmt(h,1))}</b><span>ساعة</span></div>
      <div><small>تكلفة الساعة</small><b class="num">${esc(fmt(h>0?cost/h:0,2))}</b><span>${esc(S.cur)}/ساعة</span></div>
      <div><small>الربح من التكلفة</small><b class="num">${esc(fmt(sales-cost,0))}</b><span>${cost>0?esc(fmt((sales-cost)/cost*100,0))+"% فوق التكلفة":""}</span></div>
    </div>
    <h3>وين راحت التكلفة</h3>
    ${rows.map(k=>`<div class="mu cr"><span>${esc(k)}</span><div class="tr"><i style="width:${sum[k]/mx*100}%;background:${COLS[order.indexOf(k)]}"></i></div><span class="num">${esc(fmt(sum[k],1))}</span></div>`).join("")}
    <h3>الطابعات</h3>
    ${printers.map(p=>{const u=pr[p.id]||{h:0,kwh:0,e:0,m:0}, all=jobs.filter(j=>j.R.pid===p.id).reduce((a,j)=>a+num(j.R.h),0), life=num(p.life)||1;return `<div class="prc"><div class="bp-h"><b>${esc(p.name)}</b><span class="num">${esc(fmt(u.h,1))} ساعة</span></div><small>كهرباء <span class="num">${esc(fmt(u.kwh,1))} kWh · ${esc(fmt(u.e,1))} ${esc(S.cur)}</span> · استهلاك وصيانة <span class="num">${esc(fmt(u.m,1))} ${esc(S.cur)}</span></small><div class="tr"><i style="width:${Math.min(100,all/life*100)}%"></i></div><small>استخدمت <span class="num">${esc(fmt(all,0))}</span> من <span class="num">${esc(fmt(life,0))}</span> ساعة من عمرها (${esc(fmt(all/life*100,1))}%)</small></div>`}).join("")}
    ${buys||fails?`<h3>من المخزون</h3>${buys?`<p class="note">صرفت على شراء فلامنت: <b class="num">${esc(fmt(buys,0))} ${esc(S.cur)}</b></p>`:""}${fails?`<p class="note">قيمة الفلامنت اللي راح في طبعات فاشلة: <b class="num">${esc(fmt(fails,1))} ${esc(S.cur)}</b></p>`:""}`:""}
    ${est?`<p class="note">الطلبات القديمة (قبل هالتحديث) انحسبت تكاليفها تقديرياً بأسعارك الحالية.</p>`:""}`;
}
$("pChips").addEventListener("click",e=>{const b=e.target.closest("button[data-p]");if(!b)return;costPeriod=b.dataset.p;document.querySelectorAll("#pChips button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderCosts()});
/* ---------- best products by profit per printer-hour ---------- */
function bestRows(mine){
  const acc={};
  for(const j of mine){
    const R=j.R, P=R.total-R.totalCost, H=(R.items||[]).reduce((a,it)=>a+num(it.h)*num(it.q,1),0), W=(R.items||[]).reduce((a,it)=>a+num(it.w)*num(it.q,1),0);
    for(const it of R.items||[]){
      const share=H>0?num(it.h)*num(it.q,1)/H:W>0?num(it.w)*num(it.q,1)/W:1/R.items.length;
      const k=(it.name||"").trim()||"بدون اسم", a=acc[k]||(acc[k]={n:k,o:new Set(),q:0,h:0,p:0,mat:it.mat});
      a.o.add(j.id);a.q+=num(it.q,1);a.h+=num(it.h)*num(it.q,1);a.p+=P*share;
    }
  }
  return Object.values(acc).filter(a=>a.h>0).map(a=>({...a,pph:a.p/a.h})).sort((x,y)=>y.pph-x.pph);
}
function renderBest(mine){
  if(!canFin("view.finance")){$("bestSum").textContent="";$("bestList").innerHTML="";return}
  const rows=bestRows(mine);
  const tgt=num(S.targetPH), mx=Math.max(1,...rows.map(r=>r.pph));
  $("bestSum").textContent=rows.length?`الأفضل: ${rows[0].n}`:"";
  $("bestList").innerHTML=rows.length?rows.slice(0,12).map(r=>`<div class="bp${tgt&&r.pph<tgt?" low":""}"><div class="bp-h"><b>${esc(r.n)}</b><span class="num">${esc(fmt(r.pph,1))} ${esc(S.cur)}/ساعة</span></div><div class="tr"><i style="width:${Math.max(2,r.pph/mx*100)}%"></i></div><small>${r.o.size} طلب · ${fmt(r.q,0)} قطعة · ربح <span class="num">${esc(fmt(r.p,0))}</span>${tgt&&r.pph<tgt?" · أقل من هدفك، ارفع سعره أو قلل وقته":""}</small></div>`).join(""):`<p class="note">احفظ طلبات فيها أسماء القطع ووقت الطباعة، ويطلع لك هنا أي منتج يربحك أكثر.</p>`;
}
/* ---------- customers ---------- */
let cFilter="all";
function customerOrderRows(){
  const p=jobs.filter(j=>j.st!=="cancel").map(j=>({id:j.id,name:j.name,phone:j.phone,date:j.date,cur:j.R.cur,total:num(j.R.total),paid:num(j.paid),committed:IncOwnerCore.committed(j),status:STATUS[j.st],detail:j.R.items.map(i=>`${i.name||"قطعة"} × ${i.q}`).join("، ")}));
  const v=ownerServiceRows().filter(r=>ownerSvcStatus(r)!=="cancel").map(r=>({id:r.id,name:r.name,phone:r.phone,date:r.created?ymd(new Date(r.created)):"",cur:r.cur||S.cur,total:num(r.price),paid:num(r.paid),committed:IncOwnerCore.committedService(r),status:PRO.SERVICE_STAGES[PRO.serviceStage(r)]||"مسودة",detail:SVC_TYPES[r.type]||r.type}));
  return p.concat(v);
}
function customers(){
  const m=new Map();
  for(const j of customerOrderRows()){
    const ph=waNumber(j.phone), key=ph||("n:"+String(j.name||"").trim());
    if(key==="n:")continue;
    const c=m.get(key)||{key,name:j.name,phone:j.phone||"",orders:0,spent:0,paid:0,last:"",owe:0,cur:S.cur};
    c.orders++;if(j.committed&&j.cur===S.cur){c.spent+=j.total;c.paid+=Math.min(j.total,j.paid);c.owe+=Math.max(0,j.total-j.paid)}
    if(String(j.date)>c.last){c.last=String(j.date);c.name=j.name;if(j.phone)c.phone=j.phone}
    m.set(key,c);
  }
  return [...m.values()].map(c=>({...c,idle:c.last?-daysTo(c.last):0}));
}
const winMsg=c=>`هلا ${String(c.name||"").trim()} 👋\nمعاك ${S.shopName||"ورشة الطباعة الثلاثية"}. عندنا أفكار وتصاميم جديدة تنطبع، ولو تحتاج شي إحنا جاهزين 🙂`+(S.shopLine?`\n${S.shopLine}`:"");
function custRow(c){
  const info=pro.cust[c.key]||{};
  return `<li data-key="${esc(c.key)}"><div><b><button type="button" class="lnk" data-act="cinfo">${esc(c.name)}</button>${info.notes||info.prefs?' <span class="due ok">ملاحظة</span>':""}</b><small>${c.orders} طلب · قيمة مؤكدة <span class="num">${esc(fmt(c.spent,0))} ${esc(S.cur)}</span> · آخر طلب ${c.idle<=0?"اليوم":`قبل <span class="num">${c.idle}</span> يوم`}${c.owe>0.005?` · <span class="bad">عليه <span class="num">${esc(fmt(c.owe,0))}</span></span>`:""}</small></div>
    ${c.phone?`<button type="button" class="ib" data-act="cwa" aria-label="واتساب">${ICON.wa}</button>`:""}${canFin("edit.orders")?`<button type="button" class="btn2 sm" data-act="cnew">طلب جديد</button>`:""}</li>`;
}
function renderCustomers(){
  if(!canFin("view.customers")){$("custSum").textContent="";$("custList2").innerHTML="";return}
  let list=customers();
  $("custSum").textContent=list.length?`${list.length} زبون`:"";
  const q=($("custQ").value||"").trim().toLowerCase();
  if(q)list=list.filter(c=>{const i=pro.cust[c.key]||{};return [c.name,c.phone,i.notes,i.prefs].some(v=>String(v||"").toLowerCase().includes(q))});
  if(cFilter==="top")list.sort((a,b)=>b.spent-a.spent);
  else if(cFilter==="idle")list=list.filter(c=>c.idle>=60).sort((a,b)=>b.spent-a.spent);
  else list.sort((a,b)=>b.last.localeCompare(a.last));
  $("custList2").innerHTML=list.length?list.slice(0,40).map(custRow).join(""):`<li class="note">${cFilter==="idle"?"كل زباينك طلبوا خلال آخر شهرين 👌":"لما تحفظ طلبات، يطلع هنا زباينك."}</li>`;
}
function onCustClick(e){
  if(!allowed("view.customers","العملاء"))return;
  const b=e.target.closest("button[data-act]");if(!b)return;
  const c=customers().find(x=>x.key===b.closest("li").dataset.key);if(!c)return;
  if(b.dataset.act==="cinfo"){custSheet(c);return}
  if(b.dataset.act==="cwa")openUrl(`https://wa.me/${waNumber(c.phone)}?text=${encodeURIComponent(winMsg(c))}`);
  if(b.dataset.act==="cnew"){if(!allowed("edit.orders","طلب جديد"))return;startNewOrder();draft.name=c.name;draft.phone=c.phone;saveDraft();fillTop();recalc();toast(`طلب جديد لـ ${c.name}`)}
}
$("custList2").addEventListener("click",onCustClick);
$("custQ").addEventListener("input",renderCustomers);
// Customer card (spec §7): history from orders + notes/preferences. Only what the shop needs; no extra personal data.
function custSheet(c){
  if(!allowed("view.customers","العملاء"))return;
  const info=pro.cust[c.key]||{},mine=customerOrderRows().filter(j=>(waNumber(j.phone)||("n:"+String(j.name||"").trim()))===c.key).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const paid=c.paid;
  sheet(c.name,`<div class="stats"><div><small>طلبات</small><b class="num">${mine.length}</b></div><div><small>قيمة مؤكدة (${esc(S.cur)})</small><b class="num">${esc(fmt(c.spent,0))}</b></div><div><small>دفع</small><b class="num">${esc(fmt(paid,0))}</b></div><div class="${c.owe>0.005?"late":""}"><small>عليه</small><b class="num">${esc(fmt(c.owe,0))}</b></div></div>
    <ul class="logl">${mine.slice(0,30).map(j=>`<li><span class="num">${esc(j.date)}</span><span>${esc(j.status)}</span><p>${esc(j.detail)} · <b class="num">${esc(fmt(j.total,2))}</b> ${esc(j.cur)}</p></li>`).join("")}</ul>
    <div class="grid"><div class="full"><label>ملاحظات</label><div class="in"><input name="notes" type="text" maxlength="300" value="${esc(info.notes||"")}" placeholder="مثلاً: يفضّل الاستلام مساءً"></div></div>
    <div class="full"><label>التفضيلات</label><div class="in"><input name="prefs" type="text" maxlength="300" value="${esc(info.prefs||"")}" placeholder="مثلاً: ألوان عنابي وذهبي، خط Amiri"></div></div></div>
    <p class="note">احفظ بس اللي يفيد الشغل. لا تكتب معلومات حساسة.</p>
    <button type="button" class="btn2 pri2 full" data-o="ok">حفظ</button>`,body=>{
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const notes=body.querySelector('[name="notes"]').value.trim().slice(0,300),prefs=body.querySelector('[name="prefs"]').value.trim().slice(0,300),before=clone(pro);
      try{if(notes||prefs)pro.cust[c.key]={notes,prefs,t:Date.now()};else delete pro.cust[c.key];savePro()}catch(e){pro=before;return}
      closeSheet();renderCustomers();toast("انحفظت ملاحظات الزبون");
    };
  });
}
$("cChips").addEventListener("click",e=>{const b=e.target.closest("button[data-c]");if(!b)return;cFilter=b.dataset.c;document.querySelectorAll("#cChips button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderCustomers()});
function renderReport(mine){
  if(!canFin("view.finance")){$("chart").innerHTML="";$("matUse").innerHTML="";$("repSum").textContent="";return}
  const months=[];const d=new Date();d.setDate(1);
  for(let i=5;i>=0;i--){const m=new Date(d.getFullYear(),d.getMonth()-i,1);months.push({k:ymd(m).slice(0,7),l:m.toLocaleString("ar",{month:"short"}),s:0,p:0})}
  for(const j of mine){const m=months.find(x=>String(j.date).startsWith(x.k));if(m){m.s+=j.R.total;m.p+=j.R.total-j.R.totalCost}}
  const mx=Math.max(1,...months.map(m=>m.s));
  $("chart").innerHTML=months.map(m=>`<div class="col"><i class="s" style="height:${m.s/mx*100}%"></i><i class="p" style="height:${Math.max(0,m.p)/mx*100}%"></i>${m.s?`<em class="num" style="bottom:calc(${m.s/mx*100}% + 4px)">${esc(fmt(m.s,0))}</em>`:""}<b>${esc(m.l)}</b></div>`).join("");
  const tot=months.reduce((a,m)=>a+m.s,0);
  $("repSum").textContent=tot?`آخر ٦ شهور: ${fmt(tot,0)} ${S.cur}`:"";
  const g={};for(const j of jobs)for(const it of j.R.items||[])g[it.mat]=(g[it.mat]||0)+it.w*it.q;
  const top=Object.entries(g).sort((a,b)=>b[1]-a[1]).slice(0,5), gm=Math.max(1,...top.map(t=>t[1]));
  $("matUse").innerHTML=top.length?top.map(([m,w])=>`<div class="mu"><span>${esc(m)}</span><div class="tr"><i style="width:${w/gm*100}%"></i></div><span class="num">${esc(gtxt(w))}</span></div>`).join(""):`<p class="note">ما فيه بيانات للحين.</p>`;
}
/* ---------- expenses + monthly cash ---------- */
const EXP_CATS=["أدوات وقطع","تغليف وتوصيل","إعلانات","صيانة","أخرى"];
const saveExps=()=>writeLS(K.exp,exps);
function ownerCash(from,to){const fx=typeof ledgerFinExcluded==="function"?ledgerFinExcluded():null;return IncOwnerCore.cashSnapshot({jobs,services:pro.serviceDrafts||[],docs:invs,stockLog:log,expenses:exps,currency:S.cur,from,to,excludeDocs:fx?fx.doc:null,excludeExpenses:fx?fx.exp:null})}
function cashMonths(mine,n){
  const months=[];const d=new Date();d.setDate(1);
  for(let i=n-1;i>=0;i--){const m=new Date(d.getFullYear(),d.getMonth()-i,1);months.push({k:ymd(m).slice(0,7),l:m.toLocaleString("ar",{month:"short"}),s:0,b:0,x:0})}
  for(const m of months){
    const last=new Date(Number(m.k.slice(0,4)),Number(m.k.slice(5,7)),0).getDate();
    const c=ownerCash(m.k+"-01",m.k+"-"+last);
    Object.assign(m,{s:c.receipts,b:c.purchases,x:c.expenses,c:c.net,uncategorized:c.uncategorized});
  }
  return months;
}
function renderCash(mine){
  if(!canFin("view.finance")){for(const id of ["cashSum","cashMonth","cashTable","spendList"])$(id).textContent="";return}
  const all=ownerCash();
  const months=cashMonths(mine,6), now=months[months.length-1], c0=S.cur;
  const sign=v=>v<0?"bad":"";
  $("cashSum").textContent=now.s||now.b||now.x?`هالشهر: ${fmt(now.c,0)} ${c0}`:"";
  $("cashMonth").innerHTML=`<div class="kgrid">
    <div><small>قبض موثق هذا الشهر</small><b class="num">${esc(fmt(now.s,2))}</b><span>${esc(c0)}</span></div>
    <div><small>شراء فلامنت</small><b class="num">${esc(fmt(now.b,0))}</b><span>${esc(c0)}</span></div>
    <div><small>مصاريف ثانية</small><b class="num">${esc(fmt(now.x,0))}</b><span>${esc(c0)}</span></div>
    <div><small>الكاش</small><b class="num ${sign(now.c)}">${esc(fmt(now.c,0))}</b><span>${esc(c0)}</span></div>
  </div>`+`<p class="note">فروق جميع الفترات: مدفوع بلا سند ${esc(fmt(all.unreceipted,2))} · سندات فوق المدفوع ${esc(fmt(all.overReceipted,2))} · سجلات بلا عملة ${esc(fmt(all.uncategorized,2))} · سندات بلا طلب ${all.orphans} · مكررة ${all.duplicates}. لا تُعتبر هذه التسوية رصيد بنك.</p>`;
  $("cashTable").innerHTML=`<div class="cash"><span class="h">الشهر</span><span class="h">القبض الموثق</span><span class="h">المشتريات والمصاريف</span><span class="h">الكاش</span>
    ${months.slice().reverse().map(m=>`<span>${esc(m.l)}</span><span class="num">${esc(fmt(m.s,0))}</span><span class="num">${esc(fmt(m.b+m.x,0))}</span><b class="num ${sign(m.c)}">${esc(fmt(m.c,0))}</b>`).join("")}</div>`;
  const list=exps.slice().sort((a,b)=>String(b.t).localeCompare(String(a.t))||num(b.ts)-num(a.ts)).slice(0,15);
  $("spendList").innerHTML=list.length?list.map(x=>`<li data-id="${esc(x.id)}"><span class="lt">${esc(x.cat||"أخرى")}</span><span class="ln">${esc(x.title)}</span><b class="num">${esc(fmt(num(x.amt),2))} ${esc(x.cur||c0)}</b><small class="num">${esc(x.t)}</small>${canFin("delete.expense")?`<button type="button" class="lnk" data-act="del" aria-label="حذف ${esc(x.title)}">حذف</button>`:""}</li>`).join(""):`<li class="note">سجّل هنا أي شي تصرف عليه غير الفلامنت: غراء، فوهات، تغليف، توصيل، إعلانات.</li>`;
}
function expSheet(){
  if(storageBlocked||!allowed("view.finance","تسجيل مصروف"))return;
  const pend=shop.filter(s=>!s.done&&String(s.text||"").trim()).slice(0,8);
  sheet("سجّل مصروف",`${pend.length?`<p class="note">من قائمة المشتريات:</p><div class="chips" data-o="pend">${pend.map(s=>`<button type="button" data-id="${esc(s.id)}" aria-pressed="false">${esc(s.text)}</button>`).join("")}</div>`:""}<div class="grid" style="margin-top:10px">
    <div class="full"><label>وش اشتريت؟</label><div class="in"><input name="title" type="text" maxlength="80" placeholder="مثلاً: غراء، فوهة 0.4، أكياس تغليف"></div></div>
    <div><label>المبلغ</label><div class="in"><input name="amt" type="number" inputmode="decimal" min="0" step="any"><span>${esc(S.cur)}</span></div></div>
    <div><label>التاريخ</label><div class="in"><input name="t" type="date" value="${esc(today())}"></div></div>
    <div class="full"><label>النوع</label><div class="in"><select name="cat">${EXP_CATS.map(c=>`<option>${esc(c)}</option>`).join("")}</select></div></div>
    </div><button type="button" class="btn2 pri2 full" data-o="ok" style="margin-top:10px">حفظ المصروف</button>`,body=>{
    const g=k=>body.querySelector(`[name="${k}"]`);let fromShop="";
    const pc=body.querySelector('[data-o="pend"]');
    if(pc)pc.addEventListener("click",e=>{const b=e.target.closest("button[data-id]");if(!b)return;const on=b.getAttribute("aria-pressed")!=="true";pc.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b&&on));fromShop=on?b.dataset.id:"";if(on)g("title").value=b.textContent;g("amt").focus()});
    body.querySelector('[data-o="ok"]').onclick=()=>{
      if(storageBlocked||!allowed("view.finance","تسجيل مصروف"))return;
      const title=g("title").value.trim(), amt=num(g("amt").value), t=/^\d{4}-\d{2}-\d{2}$/.test(g("t").value)?g("t").value:today();
      if(!title){toast("اكتب وش اشتريت");g("title").focus();return}
      if(!(amt>0)){toast("اكتب المبلغ");g("amt").focus();return}
      const before=clone({exps,shop,audit}), entry={id:uid(),t,ts:Date.now(),title:title.slice(0,80),amt:+amt.toFixed(2),cat:g("cat").value,cur:S.cur};
      if(!(entry.amt>0)){toast("المبلغ أصغر من أصغر وحدة نقدية.");return}
      try{
        exps.push(entry);if(fromShop){const item=shop.find(x=>x.id===fromShop);if(item)item.done=true}
        audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),text:`مصروف: ${entry.title} · ${entry.amt} ${entry.cur}`,expense:entry.id});
        if(audit.length>1000)audit.length=1000;
        if(!persistEntries([[K.exp,exps],[K.shop,shop],[K.audit,audit]]))throw Error("الحفظ لم ينفذ.");
      }catch(e){({exps,shop,audit}=before);if(!storageBlocked)toast("لم يُحفظ المصروف، بقيت البيانات السابقة.");return}
      closeSheet();refreshAll();toast(`انحفظ المصروف: ${fmt(amt,2)} ${S.cur} ✓`);
    };
  });
}
$("spendAdd").onclick=expSheet;
$("spendList").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act=del]");if(!b||storageBlocked||!allowed("delete.expense","حذف مصروف"))return;
  const i=exps.findIndex(x=>x.id===b.closest("li").dataset.id);if(i<0)return;
  const x=exps[i];if(!confirm("حذف هذا المصروف؟ سيبقى أثره في سجل العمليات."))return;
  const change=restore=>{
    if(storageBlocked||!allowed("delete.expense","تعديل مصروف"))return false;
    const before=clone({exps,audit});
    try{
      if(restore){if(exps.some(e=>e.id===x.id))return false;exps.splice(Math.min(i,exps.length),0,x)}
      else {const ix=exps.findIndex(e=>e.id===x.id);if(ix<0)return false;exps.splice(ix,1)}
      audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),expense:x.id,text:`${restore?"استعادة":"حذف"} مصروف: ${x.title} · ${x.amt} ${x.cur}`});
      if(audit.length>1000)audit.length=1000;
      if(!persistEntries([[K.exp,exps],[K.audit,audit]]))throw Error("الحفظ لم ينفذ.");
    }catch(e){({exps,audit}=before);if(!storageBlocked)toast("تعذر تعديل المصروف — بقي كما هو.");return false}
    refreshAll();return true;
  };
  if(change(false))toast("انحذف المصروف","تراجع",()=>change(true));
});
function setStatus(j,st,opts={}){
  if(storageBlocked)return;
  // Resolve the live record even when a previous undo callback holds an older reference.
  j=jobs.find(x=>x.id===j.id);
  if(!j||!Object.hasOwn(STATUS,st))return;
  const prev=j.st;if(prev===st)return;
  if(!allowed(PRO.statusPerm(st),`تغيير الحالة إلى «${STATUS[st]}»`))return;
  const move=PRO.stockMove(prev,st,!!j.used,opts.printed);
  if(j.printSync&&(!["ready","done","cancel"].includes(st)||move==="restore"||move==="use"||move==="ask")){toast("هذه الطبعة مسجلة من الطابعة — لا يرجع استهلاكها تلقائياً.");return}
  if(move==="ask"){
    sheet("إلغاء طلب قيد الإنتاج",`<p class="note">الطلب «${esc(j.name)}» انخصم فلامنته لما بدأ الإنتاج. هل انطبع شي فعلاً؟</p>
      <div class="btnrow"><button type="button" class="btn2" data-o="back">ما انطبع، رجّع الفلامنت للمخزون</button><button type="button" class="btn2 warn" data-o="keep">انطبع أو انهدر، لا ترجعه</button></div>`,body=>{
      body.querySelector('[data-o="back"]').onclick=()=>{closeSheet();setStatus(j,st,{printed:false})};
      body.querySelector('[data-o="keep"]').onclick=()=>{closeSheet();setStatus(j,st,{printed:true})};
    });
    return;
  }
  if(move==="use"&&!opts.zeroOk){
    // Owner rule (8.11.6): a part with no weight would slip through production
    // silently undeducted. Warn BEFORE any deduction, name the parts, and let
    // the owner choose — never block silently, never pass silently.
    const zeroParts=(j.d&&j.d.parts||[]).map((p,i)=>({p,i})).filter(({p})=>!(num(p.w)*Math.max(1,Math.round(num(p.qty,1))||1)>0));
    if(zeroParts.length){
      const names=zeroParts.map(({p,i})=>`${String(p.name||"").trim()||"قطعة "+(i+1)} (${(mats[p.mat]||mats[0]).n})`).join("، ");
      sheet("قطع بلا وزن — ما بينخصم فلامنتها",`<p class="note">الطلب «${esc(j.name)}» فيه قطع بلا وزن: ${esc(names)}. لو كمّلنا الحين تمر هالقطع بالإنتاج بلا أي خصم من المخزون. عبّي وزنها من «فتح وتعديل» بالطلب، أو كمّل وبيتخصم بس للقطع الموزونة.</p>
        <div class="btnrow"><button type="button" class="btn2" data-o="fill">أعبّي الوزن أولًا</button><button type="button" class="btn2 warn" data-o="cont">كمّل — بلا خصم لهالقطع</button></div>`,body=>{
        body.querySelector('[data-o="fill"]').onclick=()=>{closeSheet()};
        body.querySelector('[data-o="cont"]').onclick=()=>{closeSheet();setStatus(j,st,Object.assign({},opts,{zeroOk:true}))};
      });
      return;
    }
  }
  const before=clone({job:j,spools,log,audit});
  let short=[];
  try{
    j.st=st;
    if(st==="printing"&&!j.startedAt)j.startedAt=Date.now();
    if(st==="done"){if(!j.startedAt)j.startedAt=Date.now();j.doneAt=Date.now()}
    if(st==="cancel")j.cancelAt=Date.now();
    if(move==="use")short=useStock(j,true)||[];   // silent: the shortage is reported in this function's own toast below, which replaces any toast useStock would show in the same tick
    if(move==="restore")restoreStock(j);
    histAdd(j,`الحالة: ${STATUS[prev]||prev} ← ${STATUS[st]}${move==="use"?" · انخصم الفلامنت":move==="restore"?" · رجع الفلامنت":move==="keep"&&st==="cancel"?" · الفلامنت المستخدم ما رجع":""}`);
    persistEntries([[K.jobs,jobs],[K.spl,spools],[K.log,log],[K.audit,audit]]);
  }catch(e){
    for(const k of Object.keys(j))delete j[k];
    Object.assign(j,before.job);spools=before.spools;log=before.log;audit=before.audit;
    if(!storageBlocked){refreshAll();toast("ما تغيرت حالة الطلب — بيانات الطلب والمخزون السابقة بقيت كما هي. أعد المحاولة.");}
    return;
  }
  refreshAll();
  const low=shopAuto().length;
  const invNote=st==="cancel"&&activeInv(j)?" · الفاتورة ما زالت سارية، ألغها من الفواتير إذا لازم":"";
  const shortNote=short.length?` · انتبه: ${short.map(s=>`${s.mat} ناقص ${gtxt(s.g)}`).join("، ")}`:"";
  toast((low&&move==="use"?`الحالة: ${STATUS[st]} · قائمة المشتريات فيها ${low}`:`الحالة: ${STATUS[st]}${invNote}`)+shortNote,"تراجع",()=>setStatus(j,prev,{printed:false}));
}
/* ---------- order edit log + audit (spec §6, §16) ---------- */
function curUser(){return pro.users.find(u=>u.id===pro.cur)||null}
function curRole(){const u=curUser();return u?u.role:"owner"}
function allowed(action,what){
  if(PRO.canDo(curRole(),action))return true;
  if(typeof toast==="function")toast(`صلاحية «${PRO.ROLES[curRole()]}» ما تسمح: ${what||action}`);
  return false;
}
// Financial-document permissions (V8.5.2 audit): view = view.invoices,
// issue invoice = issue.invoice, issue receipt = pay, cancel = void.invoice
// (owner only, via PRO.canDo's sensitive list). Every entry point that shows
// or acts on a financial document checks these — see docRow, onDocClick,
// invSheet, openServiceOrderSummary, renderInvs and the CSV export.
const canFin=action=>PRO.canDo(curRole(),action);
function histAdd(j,text){
  const u=curUser(),e={t:Date.now(),by:u?u.name:"",text};
  if(!Array.isArray(j.hist))j.hist=[];
  j.hist.push(e);if(j.hist.length>200)j.hist.splice(0,j.hist.length-200);
  audit.unshift({id:uid(),t:e.t,by:e.by,role:curRole(),job:j.id,text:`${j.name}: ${text}`});
  if(audit.length>1000)audit.length=1000;
}
function useStock(j,silent){
  const ded=[],short=[];
  for(const p of (j.d&&j.d.parts)||[]){
    const m=mats[p.mat]||mats[0], g=num(p.w)*Math.max(1,Math.round(num(p.qty,1))||1);
    if(!(g>0))continue;
    let rest=g;
    const pref=spools.find(x=>x.id===p.spool&&x.mat===m.n);
    const order=[pref,...spools.filter(x=>x.mat===m.n&&x!==pref).sort((a,b)=>a.left-b.left)].filter(Boolean); // chosen spool, then finish the emptiest first
    for(const s of order){if(rest<=0)break;const take=Math.min(s.left,rest);if(take<=0)continue;s.left=+(s.left-take).toFixed(1);rest-=take;ded.push({id:s.id,g:take,mat:s.mat})}
    if(rest>0.5){short.push({mat:m.n,g:+rest.toFixed(1)});if(!silent)toast(`انتبه: ${m.n} ما كفى — ناقص ${gtxt(rest)}`)}
  }
  const pg=purgeOf(j.d);
  if(pg>0){const p0=j.d.parts[0]||{},m=mats[p0.mat]||mats[0];let rest=pg;
    const pref=spools.find(x=>x.id===p0.spool&&x.mat===m.n);
    for(const s of [pref,...spools.filter(x=>x.mat===m.n&&x!==pref).sort((a,b)=>a.left-b.left)].filter(Boolean)){if(rest<=0)break;const take=Math.min(s.left,rest);if(take<=0)continue;s.left=+(s.left-take).toFixed(1);rest-=take;ded.push({id:s.id,g:take,mat:s.mat,purge:1})}
    if(rest>0.5)short.push({mat:m.n,g:+rest.toFixed(1),purge:1})}
  for(const d of ded)addLog({type:"use",mat:d.mat,spool:d.id,g:d.g,job:j.id,note:j.name});
  j.used=true;j.ded=ded;
  return short;
}
function restoreStock(j,silent){
  for(const d of j.ded||[]){const s=spools.find(x=>x.id===d.id);if(s){s.left=+(s.left+d.g).toFixed(1);addLog({type:"back",mat:s.mat,spool:s.id,g:d.g,job:j.id,note:j.name})}}
  j.used=false;j.ded=[];
}
function setJobPaid(j,value){
  // Kept as a fail-closed compatibility boundary; receipt issuance owns payment.
  j=jobs.find(x=>x.id===j.id);return !!j&&Math.abs(num(j.paid)-num(value))<=0.005;
}
function jobAction(j,act){
  if(act==="next"&&NEXT[j.st])setStatus(j,NEXT[j.st][0]);
  if(act==="paid"){
    if(!allowed("pay","تسجيل دفع الطلب"))return;
    invSheet(j);
  }
  if(act==="open"){if(!allowed("edit.orders","تعديل الطلب"))return;draft=clone(j.d);delete draft.reprice;delete draft.ledgerStale;draft.editId=j.id;draft.paid=String(num(j.paid)||"");if(!printers.some(p=>p.id===draft.printer))draft.printer=printers[0].id;saveDraft();fillTop();renderParts();recalc();location.hash="calc";toast("انفتح الطلب للتعديل")}
  if(act==="wa"&&allowed("view.calc","مشاركة العرض"))shopGate(()=>openWA(j));
  if(act==="stagewa"&&canFin("view.customers"))openStageWA(j);
  if(act==="img"&&allowed("view.calc","صورة العرض"))shopGate(()=>shareImage(j));
  if(act==="inv"&&(canFin("view.invoices")||canFin("pay")))invSheet(j);
  if(act==="hist"&&allowed("view.finance","سجل الطلب"))histSheet(j);
  if(act==="fail"&&allowed("edit.stock","تسجيل فشل الطبعة"))failSheet(jobFailPref(j));
  if(act==="del"){
    if(!allowed("delete.order","حذف الطلب")||storageBlocked)return;
    const live=jobs.find(x=>x.id===j.id);
    if(!IncOwnerCore.canDeletePrint(live,invs,log)){toast("طلب مرتبط بمال أو مخزون أو إنتاج — استخدم الإلغاء ولا تحذف سجله.");return}
    if(!confirm("حذف مسودة الطلب نهائياً؟ لا يُحذف أي مستند أو حركة مالية."))return;
    const before=clone({jobs,draft,audit});
    try{
      jobs=jobs.filter(x=>x.id!==j.id);
      const entries=[[K.jobs,jobs]];
      if(draft.editId===j.id){delete draft.editId;draft.paid="";entries.push([K.draft,draft])}
      audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),job:j.id,text:`${j.name}: حذف مسودة`});
      entries.push([K.audit,audit]);persistEntries(entries);
    }catch(e){({jobs,draft,audit}=before);if(!storageBlocked)toast("تعذر الحذف — لم تتغير البيانات.");return}
    fillTop();recalc();refreshAll();toast("حُذفت المسودة");
  }
}
function onJobClick(e){
  const b=e.target.closest("button[data-act]");if(!b)return;
  const li=b.closest("[data-id]");if(!li)return;const j=jobs.find(x=>x.id===li.dataset.id);if(j)jobAction(j,b.dataset.act);
}
$("saved").addEventListener("click",onJobClick);
$("saved").addEventListener("change",e=>{const s=e.target.closest("select.st");if(!s)return;const j=jobs.find(x=>x.id===s.closest("li").dataset.id);if(j)setStatus(j,s.value)});
$("fChips").addEventListener("click",e=>{const b=e.target.closest("button[data-f]");if(!b)return;filter=b.dataset.f;document.querySelectorAll("#fChips button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderJobs()});
$("search").addEventListener("input",renderJobs);
$("ownerType").addEventListener("change",renderJobs);
$("ownerServices").addEventListener("click",e=>{const b=e.target.closest("[data-svc-open]");if(!b)return;const r=ownerServiceRows().find(x=>x.id===b.dataset.svcOpen);if(!r)return;if(curRole()==="finance")ownerServiceFinance(r.id);else if(canFin("view.calc")&&r.user===pro.cur){if(r.status==="confirmed")openServiceOrderSummary(r.id);else openServiceDrafts()}});

$("save").onclick=()=>{if(allowed("edit.orders","حفظ الطلب"))saveJob()};

/* ============ stock page ============ */
/* Optional manual owner operations: persisted inside the existing profile backup. */
function renderOwnerOps(){
  const card=$("ownerOpsCard"),isOwner=canFin("edit.settings");
  card.hidden=!isOwner;
  const ids=["opsStock","opsSuppliers","opsMaintenance","opsHistory","ownerOpsError"];
  for(const id of ids)$(id).textContent="";
  for(const id of ["opsStockAdd","opsSupplierAdd","opsMaintenanceAdd"])$(id).disabled=!isOwner;
  if(!isOwner)return;
  try{
    const a=IncOwnerCore.opsRead(pro.ownerOps);
    const empty=t=>'<p class="note">'+esc(t)+'</p>';
    $("opsStock").innerHTML=a.stock.length?a.stock.map(x=>`<div class="srow"><div><b data-noi18n>${esc(x.name)}</b>${prods.some(p=>p.id===x.ref)?"":'<small>لم يعد في الكتالوج</small>'}</div><b class="num">${x.qty} حبة</b></div>`).join(""):empty("لا توجد حركات كمية مسجلة.");
    $("opsSuppliers").innerHTML=a.suppliers.length?a.suppliers.map(x=>`<div class="srow"><div><b data-noi18n>${esc(x.name)}</b><small data-noi18n>${esc([x.category,x.contact,x.note].filter(Boolean).join(" · "))}</small></div><span>${x.archived?"مؤرشف":"نشط"}</span></div>`).join(""):empty("لا يوجد موردون مسجلون.");
    $("opsMaintenance").innerHTML=a.maintenance.length?a.maintenance.map(x=>`<div class="srow"><div><b data-noi18n>${esc(x.name)}</b><small>آخر قراءة ${esc(x.date)} · ${fmt(x.hours/10,1)} ساعة</small><small>${x.nextService===null?"آخر صيانة غير معروفة":x.hours>=x.nextService?"موعد الصيانة المسجل حلّ":"متبقٍ "+fmt((x.nextService-x.hours)/10,1)+" ساعة"}</small></div></div>`).join(""):empty("لا توجد قراءات يدوية. سجّل قراءة العداد الفعلية.");
    $("opsHistory").innerHTML=a.state.events.slice(-20).reverse().map(x=>`<li><span class="lt">${esc({stock:"كمية",supplier:"مورد",maintenance:"صيانة"}[x.type])}</span><span class="ln" data-noi18n>${esc(x.name)}${x.note?" · "+esc(x.note):""}</span><small>${esc(x.date)}</small></li>`).join("")||'<li class="note">لا توجد حركات.</li>';
  }catch(e){
    $("ownerOpsError").textContent="تعذر فتح سجل التشغيل. احتفظ بنسخة احتياطية؛ لن نعيد تهيئته أو نكتب فوقه.";
    for(const id of ["opsStockAdd","opsSupplierAdd","opsMaintenanceAdd"])$(id).disabled=true;
  }
}
function ownerOpsSheet(type){
  if(storageBlocked||!allowed("edit.settings","تعديل سجل التشغيل"))return;
  let state,rawPro,rawAudit;
  try{state=IncOwnerCore.opsRead(pro.ownerOps);rawPro=localStorage.getItem(K.pro);rawAudit=localStorage.getItem(K.audit)}catch(e){toast("تعذر فتح سجل التشغيل.");return}
  const opts=(arr)=>arr.map(x=>`<option data-user value="${esc(x.ref)}">${esc(x.name)}</option>`).join("");
  const field=(name,label,content)=>`<div class="full"><label for="ops-${name}">${label}</label><div class="in">${content}</div></div>`;
  const input=(n,attrs)=>`<input id="ops-${n}" name="${n}" ${attrs}>`;
  const select=(n,options)=>`<select id="ops-${n}" name="${n}">${options}</select>`;
  let title,fields;
  if(type==="stock"){
    const list=new Map(state.stock.map(x=>[x.ref,{ref:x.ref,name:x.name}]));
    for(const p of prods)list.set(p.id,{ref:p.id,name:p.name});
    if(!list.size){toast("احفظ منتجًا في الكتالوج أولًا.");return}
    title="حركة كمية جاهزة";
    fields=field("ref","المنتج",select("ref",opts([...list.values()])))+
      field("direction","نوع الحركة",select("direction",'<option value="in">إضافة إنتاج جاهز</option><option value="out">صرف / تصحيح نقص</option>'))+
      field("qty","عدد الحبات",input("qty",'type="number" inputmode="numeric" min="1" max="1000000" step="1"'))+
      field("note","سبب الحركة",input("note",'type="text" maxlength="300" required'));
  }else if(type==="supplier"){
    title="بيانات المورد";
    fields=field("ref","المورد",select("ref",'<option value="">مورد جديد</option>'+opts(state.suppliers)))+
      field("name","اسم المورد",input("name",'type="text" maxlength="160"'))+
      field("contact","وسيلة التواصل",input("contact",'type="text" maxlength="120"'))+
      field("category","نوع التوريد",input("category",'type="text" maxlength="80"'))+
      field("archived","الحالة",select("archived",'<option value="0">نشط</option><option value="1">مؤرشف</option>'))+
      field("note","ملاحظات",input("note",'type="text" maxlength="300"'));
  }else{
    const list=new Map(state.maintenance.map(x=>[x.ref,{ref:x.ref,name:x.name}]));
    for(const p of printers)list.set(p.id,{ref:p.id,name:p.name});
    if(!list.size){toast("سجّل طابعة أولًا.");return}
    title="قراءة عداد أو صيانة";
    fields=field("ref","الطابعة",select("ref",opts([...list.values()])))+
      field("action","العملية",select("action",'<option value="reading">قراءة عداد فقط</option><option value="service">صيانة منفذة فعليًا الآن</option>'))+
      field("hours","إجمالي ساعات العداد",input("hours",'type="number" inputmode="decimal" min="0" max="10000000" step="0.1"'))+
      field("interval","الفترة بين الصيانات (ساعة، تحددها أنت)",input("interval",'type="number" inputmode="decimal" min="0.1" max="100000" step="0.1"'))+
      field("note","ملاحظات الصيانة",input("note",'type="text" maxlength="300"'));
  }
  sheet(title,`<div class="grid">${fields}</div><p class="note">الحفظ بتاريخ الجهاز اليوم. لا يرسل أو يخصم أي دفعة.</p><button type="button" class="btn2 pri2 full" data-ops-save>حفظ الحركة</button>`,body=>{
    const el=n=>body.querySelector('[name="'+n+'"]'),v=n=>el(n).value.trim();
    const sync=()=>{
      const ref=v("ref");
      if(type==="supplier"){const x=state.suppliers.find(a=>a.ref===ref);for(const n of ["name","contact","category","note"])el(n).value=x?.[n]||"";el("archived").value=x?.archived?"1":"0"}
      if(type==="maintenance"){const x=state.maintenance.find(a=>a.ref===ref);el("hours").value=x?x.hours/10:"";el("interval").value=x?x.interval/10:""}
    };
    if(type!=="stock"){el("ref").addEventListener("change",sync);sync()}
    const save=body.querySelector("[data-ops-save]");
    save.onclick=()=>{
      if(storageBlocked||!allowed("edit.settings","تعديل سجل التشغيل"))return;
      const before=clone({pro,audit});
      save.disabled=true;
      try{
        if(localStorage.getItem(K.pro)!==rawPro||localStorage.getItem(K.audit)!==rawAudit)throw Error("تغيرت البيانات أثناء فتح البطاقة. أعد فتحها قبل الحفظ.");
        // A second tab may hold an older memory snapshot. Never overwrite a newer profile.
        if(rawPro!==null&&Object.entries(JSON.parse(rawPro)).some(([k,value])=>JSON.stringify(value)!==JSON.stringify(pro[k])))throw Error("البيانات المحلية الأحدث مختلفة. أعد تحميل التطبيق.");
        if(rawAudit!==null&&JSON.stringify(JSON.parse(rawAudit))!==JSON.stringify(audit))throw Error("سجل العمليات تغير. أعد تحميل التطبيق.");
        if(typeof ledgerWriteBlocked==="function"&&ledgerWriteBlocked())throw Error("الحفظ متوقف حاليًا لحماية البيانات.");
        const ref=v("ref"),event={id:uid(),type,ref,name:"",date:today(),note:v("note")};
        if(type==="stock"){
          event.name=(prods.find(p=>p.id===ref)||state.stock.find(x=>x.ref===ref)||{}).name||"";
          if(!v("qty")||!el("qty").checkValidity())throw Error("أدخل عددًا صحيحًا موجبًا.");
          event.delta=Number(v("qty"))*(v("direction")==="out"?-1:1);
        }else if(type==="supplier"){
          if(!ref)event.ref=uid();
          else if(!state.suppliers.some(x=>x.ref===ref))throw Error("المورد غير موجود.");
          Object.assign(event,{name:v("name"),contact:v("contact"),category:v("category"),archived:v("archived")==="1"});
        }else{
          event.name=(printers.find(p=>p.id===ref)||state.maintenance.find(x=>x.ref===ref)||{}).name||"";
          if(!v("hours")||!v("interval")||!el("hours").checkValidity()||!el("interval").checkValidity())throw Error("أدخل القراءة والفترة بالساعات.");
          Object.assign(event,{action:v("action"),hours:Math.round(Number(v("hours"))*10),interval:Math.round(Number(v("interval"))*10)});
        }
        pro.ownerOps=IncOwnerCore.opsAppend(pro.ownerOps,event);
        audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),text:"سجل تشغيل: "+event.type+" · "+event.name});
        if(audit.length>1000)audit.length=1000;
        if(!persistEntries([[K.pro,pro],[K.audit,audit]]))throw Error("الحفظ لم ينفذ.");
      }catch(e){({pro,audit}=before);if(!storageBlocked)toast(e.message||"تعذر الحفظ.");save.disabled=false;return}
      closeSheet();renderOwnerOps();toast("تم حفظ الحركة.");
    };
  });
}
$("opsStockAdd").onclick=()=>ownerOpsSheet("stock");
$("opsSupplierAdd").onclick=()=>ownerOpsSheet("supplier");
$("opsMaintenanceAdd").onclick=()=>ownerOpsSheet("maintenance");
/* Manual, authenticated finance reconciliation. No writes to local records,
   no automatic network call, no remote payment/financial record import. */
let financeCheckSeq=0;
function financeCheckOwner(){return curRole()==="owner"&&canFin("view.finance")}
function financeCheckReset(){
  const card=$("financeCheckCard");if(!card)return;
  card.hidden=!financeCheckOwner();
  if(card.hidden){
    financeCheckSeq++;
    for(const id of ["financeCheckStatus","financeCheckDevices","financeCheckResult"])$(id).textContent="";
    for(const id of ["financeCheckList","financeCheckPublish"])$(id).disabled=false;
  }
}
function financeCheckMeta(d){
  return d&&typeof d.id==="string"&&/^[A-Za-z0-9_-]{16}$/.test(d.id)&&typeof d.name==="string"&&d.name.length<=40&&typeof d.current==="boolean"&&Number.isSafeInteger(d.revision)&&d.revision>=0&&(d.updatedAt===null||Number.isSafeInteger(d.updatedAt)&&d.updatedAt>0);
}
function financeCheckInfo(r){
  return r.status===401?"دخول الجهاز انتهى. سجل الدخول من أجهزتي.":r.status===503||r.status===404?"المطابقة التجريبية ليست متاحة على الخادم الحالي.":r.status===409?"تغيرت بصمة الجهاز أثناء الرفع. اعرض الأجهزة وحاول مجددًا.":"تعذر الاتصال أو قراءة نتيجة المطابقة.";
}
function financeCheckLocal(){return IncFinanceCheck.manifest({jobs,services:pro.serviceDrafts||[],docs:invs,expenses:exps,stockLog:log})}
function financeCheckDeviceRows(devices){
  $("financeCheckDevices").innerHTML=devices.map(d=>`<div class="srow"><div><b data-noi18n>${esc(d.name)}</b><small>${d.current?"هالجهاز · ":""}${d.revision?"بصمة بتاريخ "+esc(proDeviceDate(d.updatedAt)):"لم تُرفع بصمة"}</small></div>${d.revision&&!d.current?`<button type="button" class="btn2 sm" data-fin-check="${esc(d.id)}">قارن</button>`:""}</div>`).join("");
}
async function financeCheckAction(action,target){
  if(!financeCheckOwner())return;
  const token=proDeviceToken(),status=$("financeCheckStatus"),result=$("financeCheckResult");
  if(!token){status.textContent="سجل دخول جهاز المالك من الإعدادات ← أجهزتي أولًا.";return}
  const seq=++financeCheckSeq,still=()=>seq===financeCheckSeq&&financeCheckOwner()&&proDeviceToken()===token;
  const controls=[$("financeCheckList"),$("financeCheckPublish"),...$("financeCheckDevices").querySelectorAll("button")];
  for(const b of controls)b.disabled=true;
  status.textContent="جاري المطابقة…";result.textContent="";
  try{
    if(action==="compare"){
      if(!/^[A-Za-z0-9_-]{16}$/.test(target||""))return;
      const r=await proDeviceCall("/pro/finance-check?device="+encodeURIComponent(target),{token});if(!still())return;
      if(!r.ok){status.textContent=financeCheckInfo(r);return}
      if(!financeCheckMeta(r.data.device)||r.data.device.current||r.data.device.id!==target)throw Error("invalid response");
      const local=await financeCheckLocal();if(!still())return;
      const c=IncFinanceCheck.compare(local,r.data.manifest),labels={print:"طلبات الطباعة",service:"الخدمات",invoice:"الفواتير",receipt:"سندات القبض",expense:"المصروفات",purchase:"المشتريات"};
      result.innerHTML=`<p><b data-noi18n>${esc(r.data.device.name)}</b> · ${esc(proDeviceDate(r.data.device.updatedAt))}</p><div class="kgrid">${[["مطابقة",c.total.same],["هالجهاز فقط",c.total.localOnly],["الجهاز الآخر فقط",c.total.remoteOnly],["اختلاف في البصمة",c.total.changed]].map(([l,n])=>`<div><small>${l}</small><b class="num">${n}</b></div>`).join("")}</div><ul class="legend2l">${Object.entries(c.byKind).map(([k,n])=>`<li><span>${labels[k]}</span><b class="num">${n.same} ✓</b><em>${n.localOnly} / ${n.remoteOnly} / ${n.changed}</em></li>`).join("")}</ul><p class="note">لكل نوع: موجود هنا فقط / هناك فقط / مختلف. لا تُجمع الأرصدة ولا تُغيّر أي بيانات. تطابق البصمات ليس إثبات تطابق جميع تفاصيل المستند.</p>`;
      status.textContent="تمت المقارنة للّقطة المحفوظة.";return;
    }
    if(action==="publish"&&!confirm("رفع بصمات مالية لهذا الجهاز للمطابقة فقط؟ لن تُرفع السجلات الأصلية أو تغير المدفوعات.")){status.textContent="لم تُرفع بصمة.";return}
    const r=await proDeviceCall("/pro/finance-check",{token});if(!still())return;
    if(!r.ok){status.textContent=financeCheckInfo(r);return}
    const list=r.data.devices;
    if(!Array.isArray(list)||list.length>10||!list.every(financeCheckMeta)||list.filter(x=>x.current).length!==1||new Set(list.map(x=>x.id)).size!==list.length)throw Error("invalid response");
    financeCheckDeviceRows(list);
    if(action==="list"){status.textContent="اختر جهازًا له بصمة محفوظة.";return}
    const current=list.find(x=>x.current),manifest=await financeCheckLocal();if(!still())return;
    const sent=await proDeviceCall("/pro/finance-check",{method:"POST",token,body:{baseRevision:current.revision,manifest}});
    if(!still())return;
    if(!sent.ok){status.textContent=financeCheckInfo(sent);return}
    const d=sent.data.device;if(!financeCheckMeta(d)||!d.current||d.id!==current.id||d.revision<1)throw Error("invalid response");
    financeCheckDeviceRows(list.map(x=>x.id===d.id?d:x));
    status.textContent="تم رفع بصمة هالجهاز للمطابقة فقط — "+manifest.records.length+" سجل.";
  }catch(e){if(still())status.textContent="تعذر تجهيز بصمة موثوقة. راجع البيانات أو افتح التطبيق بمتصفح آمن. الحد ٢٠٠٠ سجل؛ لا يُرفع جزء منها."}
  finally{if(seq===financeCheckSeq){if(!still()){for(const key of ["financeCheckStatus","financeCheckDevices","financeCheckResult"])$(key).textContent=""}for(const b of [$("financeCheckList"),$("financeCheckPublish"),...$("financeCheckDevices").querySelectorAll("button")])b.disabled=false}}
}
$("financeCheckList").onclick=()=>financeCheckAction("list");
$("financeCheckPublish").onclick=()=>financeCheckAction("publish");
$("financeCheckDevices").addEventListener("click",e=>{const b=e.target.closest("button[data-fin-check]");if(b)financeCheckAction("compare",b.dataset.finCheck)});

function renderOwnerForecast(){
  const show=canFin("view.finance");$("ownerForecastCard").hidden=!show;$("ownerForecast").textContent="";
  if(!show)return;
  const x=IncOwnerCore.receivablesByDelivery({jobs,services:pro.serviceDrafts||[],currency:S.cur,today:today()});
  $("ownerForecast").innerHTML='<div class="kgrid">'+[["تسليم متأخر",x.overdue],["من اليوم إلى ٧ أيام",x.next7],["لاحقًا",x.later],["بلا موعد صالح",x.unknown]].map(([l,v])=>`<div><small>${esc(l)}</small><b class="num">${esc(fmt(v,2))}</b><span>${esc(S.cur)}</span></div>`).join("")+'</div>'+ `<p class="note">إجمالي المتبقي: <b class="num">${esc(fmt(x.total,2))} ${esc(S.cur)}</b>${x.unclassified?" · "+x.unclassified+" طلب بلا عملة محددة، لم يُضمّن.":""}</p>`;
}

function renderStock(){
  renderOwnerOps();
  const st=stockByMat(), fc=forecast(), auto=shopAuto(), {u,fail,used}=usage(30);
  const total=spools.reduce((a,s)=>a+num(s.left),0), use30=Object.values(u).reduce((a,b)=>a+b,0);
  const realFail=used+fail>0?fail/(used+fail)*100:null;
  $("stockStats").innerHTML=`<div><small>المخزون</small><b class="num">${spools.length?esc(gtxt(total)):"غير مسجل"}</b></div>
    <div class="${auto.length?"late":""}"><small>لازم تشتري</small><b class="num">${!spools.length&&!auto.length?"—":auto.length}</b></div>
    <div><small>استهلاك ٣٠ يوم</small><b class="num">${esc(gtxt(use30))}</b></div>
    <div><small>الفشل الفعلي</small><b class="num">${realFail==null?"—":fmt(realFail,1)+"%"}</b></div>`;
  // shopping list
  $("shopAuto").innerHTML=(!spools.length?`<p class="note">المخزون غير مسجل — سجّل البكرات لتقييم احتياجات الشراء.</p>`:"")+(auto.length?auto.map(a=>`<div class="srow${a.urgent?" urgent":""}"><div><b>${esc(a.mat)}</b><span>${a.why.map(esc).join(" · ")}</span><small>اقتراح: <b class="num">${a.n}</b> بكرة 1kg · عندك <span class="num">${esc(gtxt(a.stock))}</span></small></div><button type="button" class="btn2 sm" data-buy="${esc(a.mat)}" data-n="${a.n}">اشتريت</button></div>`).join("") :!spools.length?"":total<=0?`<p class="note">لا يوجد فلامنت متبقٍ في البكرات المسجلة.</p>`:`<p class="note good">لا توجد تنبيهات شراء للبكرات المسجلة.</p>`);
  $("shopManual").innerHTML=shop.map(s=>`<li data-sid="${esc(s.id)}"><label class="ck"><input type="checkbox"${s.done?" checked":""}><span>${esc(s.text)}</span></label><button type="button" class="delx" data-act="rmShop" aria-label="حذف">×</button></li>`).join("");
  // spools grouped by material
  const groups=[...new Set(spools.map(s=>s.mat))].sort((a,b)=>(st[a]||0)-(st[b]||0));
  $("matGroups").innerHTML=groups.length?groups.map(k=>{
    const m=matByName(k)||{n:k}, min=matMin(m), tot=st[k]||0, f=fc[k]||{days:Infinity}, low=tot<min;
    const days=isFinite(f.days)?`يكفي ~${Math.max(0,Math.round(f.days))} يوم`:(num(u[k])>0?"الاستهلاك مسجل — بيانات التوقع غير كافية":"ما فيه استهلاك مسجل");
    return `<div class="mg${low?" low":""}"><div class="mg-h"><b>${esc(k)}</b><span class="num">${esc(gtxt(tot))}</span><small>${esc(days)} · الحد ${esc(gtxt(min))}</small></div>
      ${spools.filter(s=>s.mat===k).map(s=>{const pct=s.size>0?Math.max(0,Math.min(100,s.left/s.size*100)):0;return `<div class="spr" data-sid="${esc(s.id)}">
        <div class="spr-t"><span class="dot" style="--c:${esc(colorOf(s.color))}"></span><button type="button" class="spn" data-act="info">${esc(s.color||"بدون اسم")}</button><span class="num">${esc(gtxt(s.left))}</span><small class="num">/ ${esc(gtxt(s.size))}</small></div>
        <div class="meter"><i style="width:${pct}%"></i></div>
        <div class="spr-a"><button type="button" class="btn2 sm" data-act="weigh">وزنتها</button><button type="button" class="btn2 sm" data-act="label">ملصق QR</button><button type="button" class="btn2 sm" data-act="editSpool">تعديل</button></div>
      </div>`}).join("")}
    </div>`}).join(""):`<div class="empty sm"><b>ما فيه بكرات</b><span>اضغط «+ اشتريت بكرات» وسجّل اللي عندك الحين.</span></div>`;
  $("stockSum").textContent=spools.length?`${spools.length} بكرة`:"";
  // consumption
  const um=Object.entries(u).filter(([,g])=>g>0).sort((a,b)=>b[1]-a[1]), mx=Math.max(1,...um.map(x=>x[1]));
  $("useMats").innerHTML=um.length?`<h3>آخر ٣٠ يوم</h3>`+um.map(([k,g])=>`<div class="mu"><span>${esc(k)}</span><div class="tr"><i style="width:${g/mx*100}%"></i></div><span class="num">${esc(gtxt(g))}</span></div>`).join(""):`<p class="note">لما تبدأ تطبع الطلبات، يطلع هنا كم استهلكت من كل مادة.</p>`;
  $("useSum").textContent=use30?`${gtxt(use30)} آخر ٣٠ يوم`:"";
  $("failInfo").innerHTML=fail>0?`<p class="note">الفلامنت اللي راح في طبعات فاشلة آخر ٣٠ يوم: <b class="num">${esc(gtxt(fail))}</b>.</p>`:"";
  $("logList").innerHTML=log.slice(0,20).map(e=>{const sign=e.type==="buy"||e.type==="back"||(e.type==="adjust"&&e.g<0)?"+":"−";return `<li><span class="lt ${esc(e.type)}">${esc(LOGT[e.type]||e.type)}</span><span class="ln">${esc(e.mat||"")}${e.note?" · "+esc(e.note):""}</span><b class="num">${sign}${esc(gtxt(Math.abs(num(e.g)||Math.abs(e.g||0))))}</b><small class="num">${esc(e.t)}</small></li>`}).join("")||`<li class="note">ما فيه حركات للحين.</li>`;
  renderBadges();
}
function colorOf(c){
  const t=String(c||"").toLowerCase(),map=[["أسود|black",["#1d1d1d"]],["أبيض|white",["#f4f4f4"]],["أحمر|red",["#d63b3b"]],["أزرق|blue",["#3a6fd8"]],["أخضر|green",["#2f9e57"]],["أصفر|yellow",["#f2c230"]],["برتقالي|orange",["#ff6a13"]],["رمادي|grey|gray",["#8a949a"]],["وردي|pink",["#ec7fb0"]],["بنفسجي|purple",["#8a5ad8"]],["ذهبي|gold",["#c9a23a"]],["فضي|silver",["#bfc6ca"]],["بني|brown",["#8a5a3a"]],["شفاف|clear|transparent",["#dfe9ee"]]];
  for(const [re,[col]] of map)if(new RegExp(re).test(t))return col;
  return "var(--mut)";
}
$("matGroups").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act]");if(!b)return;
  const s=spools.find(x=>x.id===b.closest(".spr").dataset.sid);if(!s)return;
  if(b.dataset.act==="weigh")weighSheet(s);
  if(b.dataset.act==="editSpool")editSpoolSheet(s);
  if(b.dataset.act==="label")labelSheet(s);
  if(b.dataset.act==="info")spoolSheet(s);
});
function weighSheet(s){
  sheet(`وزن البكرة · ${s.mat}${s.color?" "+s.color:""}`,`
    <p class="note">حط البكرة على الميزان واكتب الوزن. بنقص وزن البكرة الفاضية (<span class="num">${esc(gtxt(num(s.empty,250)))}</span>) ونحدّث الباقي.</p>
    <div class="grid"><div class="full"><label>الوزن على الميزان</label><div class="in"><input name="scale" type="number" inputmode="decimal" min="0" step="any" placeholder="مثلاً 780"><span>غرام</span></div></div>
    <div class="full"><label>وزن البكرة الفاضية</label><div class="in"><input name="empty" type="number" inputmode="decimal" min="0" step="any" value="${esc(num(s.empty,250))}"><span>غرام</span></div></div></div>
    <p class="estp" data-o="res"></p>
    <button type="button" class="btn2 pri2 full" data-o="ok">حفظ</button>`,body=>{
    const sc=body.querySelector('[name="scale"]'),em=body.querySelector('[name="empty"]'),res=body.querySelector('[data-o="res"]');
    const upd=()=>{const v=num(sc.value)-num(em.value);res.innerHTML=sc.value?`الباقي الصحيح: <b class="num">${esc(gtxt(Math.max(0,v)))}</b> (كان مسجل <span class="num">${esc(gtxt(s.left))}</span>)`:""};
    sc.addEventListener("input",upd);em.addEventListener("input",upd);
    body.querySelector('[data-o="ok"]').onclick=()=>{
      if(!sc.value){toast("اكتب الوزن أول");return}
      const old=s.left;s.empty=num(em.value);s.left=+Math.max(0,num(sc.value)-s.empty).toFixed(1);
      addLog({type:"adjust",mat:s.mat,spool:s.id,g:+(old-s.left).toFixed(1),note:s.color||""});
      saveStock();closeSheet();refreshAll();toast(`تحدّث الباقي: ${gtxt(s.left)}`);
    };
  });
}
function editSpoolSheet(s){
  sheet("تعديل البكرة",`<div class="grid">
    <div><label>المادة</label><div class="in">${matSelect("mat",s.mat)}</div></div>
    <div><label>اللون أو الاسم</label><div class="in"><input name="color" type="text" value="${esc(s.color)}"></div></div>
    <div><label>الباقي</label><div class="in"><input name="left" type="number" inputmode="decimal" min="0" step="any" value="${esc(s.left)}"><span>غرام</span></div></div>
    <div><label>حجم البكرة</label><div class="in"><input name="size" type="number" inputmode="decimal" min="1" step="any" value="${esc(s.size)}"><span>غرام</span></div></div>
    <div><label>البكرة الفاضية</label><div class="in"><input name="empty" type="number" inputmode="decimal" min="0" step="any" value="${esc(s.empty)}"><span>غرام</span></div></div>
    </div><div class="btnrow"><button type="button" class="btn2 pri2" data-o="ok">حفظ</button><button type="button" class="btn2 warn" data-o="del">حذف البكرة</button></div>`,body=>{
    const v=n=>body.querySelector(`[name="${n}"]`).value;
    body.querySelector('[data-o="ok"]').onclick=()=>{const old=s.left;Object.assign(s,{mat:v("mat"),color:v("color").trim(),left:num(v("left")),size:num(v("size"),1000)||1000,empty:num(v("empty"))});
      if(Math.abs(old-s.left)>0.05)addLog({type:"adjust",mat:s.mat,spool:s.id,g:+(old-s.left).toFixed(1),note:"تعديل يدوي"});
      saveStock();closeSheet();refreshAll();renderParts();toast("انحفظت البكرة")};
    body.querySelector('[data-o="del"]').onclick=()=>{const i=spools.indexOf(s);spools.splice(i,1);saveStock();closeSheet();refreshAll();renderParts();toast("انحذفت البكرة","تراجع",()=>{spools.splice(i,0,s);saveStock();refreshAll();renderParts()})};
  });
}
/* 8.12.4: Apple Vision through Talal's iPhone shortcut «INCIRA Label Scanner»
   (launch + one-time return from PR #77 by ChatGPT, joined with the 8.11.8
   label reader). The app starts the shortcut with a random 5-minute,
   single-use nonce. The shortcut reads the photo on the iPhone itself and
   copies the text. Only a return to this same open sheet with the matching
   nonce fills the form; anything else is cleared from the address and
   refused, and «لصق نص الملصق» is the way back in. iOS usually opens a
   shortcut's link in Safari, not in the installed app, so the paste is the
   path to rely on. */
const SPOOL_VISION_SHORTCUT="INCIRA Label Scanner", SPOOL_VISION_TTL=5*60*1000;
let spoolVisionPending=null;
function spoolVisionLaunch(appHref,nonce){
  const u=new URL(appHref);
  u.search="";u.hash="vision/"+nonce+"/";
  return "shortcuts://run-shortcut?name="+encodeURIComponent(SPOOL_VISION_SHORTCUT)+"&input=text&text="+encodeURIComponent(u.href);
}
function spoolVisionReturn(hash){
  if(typeof hash!=="string"||!hash.startsWith("#vision/"))return false;
  const p=spoolVisionPending;
  // Remove the text from the address at once, whether it is accepted or not.
  history.replaceState(null,"",p?p.returnHash:"#stock");
  const match=hash.length<=12000&&hash.match(/^#vision\/([a-f0-9]{32})\/([\s\S]*)$/);
  if(!p||!match||match[1]!==p.nonce||Date.now()>p.expires||storageBlocked){
    if(p&&Date.now()>p.expires)spoolVisionPending=null;
    if(!storageBlocked){
      if($("sheet").hidden)route();
      toast(p?"انتهت مهلة الاختصار — اضغط «لصق نص الملصق».":"النص وصل لنافذة ثانية (Safari مب التطبيق المثبت). ارجع لتطبيق INCIRA واضغط «لصق نص الملصق».");
    }
    return true;
  }
  spoolVisionPending=null; // single use: a replay never fills the form
  let text="";
  try{text=decodeURIComponent(match[2])}catch(e){}
  p.apply(text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,"").slice(0,IncSpoolLabel.MAX));
  return true;
}
/* قراءة ملصق البكرة من الصورة نفسها: Smart Scanner المحلي؛
   Apple Vision والطريقة اليدوية خيارات احتياطية في نفس الورقة. */
/* 8.11.8: نص الملصق يجي من قراءة آبل على الآيفون نفسه — «مسح النص» داخل
   الخانة، أو اختصار آيفون يحط النص في الحافظة (لصق).
   يعبّي الحقول اللي ما عدّلتها بيدك فقط، يلوّنها، وما يضيف للمخزون إلا بضغطتك. */
const SPOOL_EMPTY_HINT="صوّر الملصق أو أدخل النص لاقتراح البيانات.";
function spoolLabelApply(t,ctx){
  const {g,mats,hint,upd}=ctx, touched=ctx.touched||new Set(), mark=ctx.mark||(()=>{});
  if(!String(t||"").trim()){hint.textContent=SPOOL_EMPTY_HINT;return null}
  const r=IncSpoolLabel.parse(t,mats.map(x=>x.n));
  const found=[];
  if(r.mat&&!touched.has("mat")){g("mat").value=r.mat;found.push("المادة");mark("mat")}
  if(r.grams&&!touched.has("size")){g("size").value=String(r.grams);found.push("الوزن");mark("size")}
  if(r.color&&!touched.has("color")){g("color").value=r.color;found.push("اللون");mark("color")}
  // 8.12.6: the suggested spool price follows the material AND the weight
  // (PLA 120/kg on a 500 g label is 60, not 120); a hand-typed price stays.
  if((found.includes("المادة")||found.includes("الوزن"))&&ctx.onMat)ctx.onMat();
  upd();
  const extra=[];
  if(r.brand)extra.push(r.brand);
  if(r.diameter)extra.push("القطر "+r.diameter+" مم");
  if(r.temp)extra.push("حرارة الطباعة "+r.temp[0]+"–"+r.temp[1]+"°");
  if(r.bed)extra.push("السرير "+r.bed[0]+"–"+r.bed[1]+"°");
  let msg=(found.length?"تم اقتراح: "+found.join("، "):"لم يتم التعرف على بيانات")+(r.weightUnclear?" — الوزن غير واضح، أدخل الوزن الصافي يدوياً.":"");
  if(r.matUnknown&&!r.mat)msg+=" — المادة "+r.matUnknown+" مب موجودة في موادك، اخترها أو أضفها من الإعدادات.";
  if(r.diameter&&r.diameter!=="1.75")msg+=" — انتبه: قطر "+r.diameter+" مم.";
  if(extra.length)msg+=" · "+extra.join(" · ");
  hint.textContent=msg;
  return r;
}
// The Shortcut leaves the label text in the clipboard; one tap brings it in.
function spoolPasteInto(area,hint,apply,isCurrent=()=>true){
  const done=t=>{if(!isCurrent())return;t=String(t||"").slice(0,IncSpoolLabel.MAX);if(!t.trim()){hint.textContent="الحافظة فاضية — شغّل اختصار «ملصق بكرة» أول، أو اضغط في الخانة واختر «مسح النص».";area.focus();return}area.value=t;apply()};
  if(navigator.clipboard&&navigator.clipboard.readText){navigator.clipboard.readText().then(done).catch(()=>{if(!isCurrent())return;hint.textContent="ما قدرت أقرأ الحافظة — اضغط مطولًا في خانة النص واختر «لصق».";area.focus()});return}
  hint.textContent="اضغط مطولًا في خانة النص واختر «لصق».";area.focus();
}
function buySheet(mat,n){
  const m=matByName(mat)||mats[0];
  sheet("اشتريت بكرات",`<div class="grid"><div class="full"><label>مسح ملصق البكرة</label>
    <div class="btnrow"><button type="button" class="btn2 pri2" data-o="scanCamera">تصوير الملصق</button><button type="button" class="btn2" data-o="scanGallery">اختيار صورة</button><input type="file" hidden accept="image/*" capture="environment" data-o="spoolPhoto" aria-label="تصوير ملصق البكرة"><input type="file" hidden accept="image/*" data-o="spoolGallery" aria-label="اختيار صورة الملصق"></div>
    <img data-o="spoolPreview" hidden alt="صورة ملصق البكرة" style="max-width:100%;max-height:220px;object-fit:contain">
    <p data-o="spoolHint" role="status">صوّر الملصق؛ تُقرأ الصورة على جهازك وتُقترح البيانات تلقائيًا دون نسخ أو لصق.</p>
    <progress data-o="spoolProgress" max="100" hidden aria-label="تقدم قراءة الملصق"></progress>
    <details data-o="spoolTextDetails"><summary>النص الذي تمت قراءته</summary><textarea data-o="spoolText" rows="3" maxlength="4000" placeholder="الصق نص الملصق هنا (مثال: PLA 1kg Black)"></textarea><div class="btnrow"><button type="button" class="btn2" data-o="parseSpool">استخراج البيانات من النص</button><button type="button" class="btn2" data-o="visionLaunch">مسح بالاختصار (Apple Vision)</button><button type="button" class="btn2" data-o="pasteSpool">لصق نص الملصق</button></div><p class="note">في الآيفون: «مسح بالاختصار» يشغّل اختصار INCIRA Label Scanner ويقرأ الملصق في الجوال نفسه، ولما ترجع هني اضغط «لصق نص الملصق». أو اضغط في الخانة واختر «مسح النص».</p></details></div>
    <div class="full"><h3>راجع البيانات قبل الحفظ</h3></div>
    <div><label>المادة</label><div class="in">${matSelect("mat",m.n)}</div></div>
    <div><label>اللون</label><div class="in"><input name="color" type="text" maxlength="40" placeholder="مثلاً: أسود"></div></div>
    <div><label>عدد البكرات</label><div class="in"><input name="n" type="number" inputmode="numeric" min="1" step="1" value="${esc(n||1)}"></div></div>
    <div><label>وزن البكرة</label><div class="in"><input name="size" type="number" inputmode="decimal" min="1" step="any" value="1000"><span>غرام</span></div></div>
    <div class="full"><label>سعر البكرة الوحدة</label><div class="in"><input name="price" type="number" inputmode="decimal" min="0" step="any" value="${esc(fmt(m.p,0).replace(/,/g,""))}"><span>${esc(S.cur)}</span></div></div>
    </div><p class="estp" data-o="res"></p><button type="button" class="btn2 pri2 full" data-o="ok">إضافة للمخزون</button>`,body=>{
    const g=k=>body.querySelector(`[name="${k}"]`), q=k=>body.querySelector(`[data-o="${k}"]`), res=q("res"),save=q("ok");
    const upd=()=>{const kg=num(g("size").value)/1000||1,cnt=Math.max(1,Math.round(num(g("n").value,1)));res.innerHTML=`الإجمالي <b class="num">${esc(fmt(num(g("price").value)*cnt,2))} ${esc(S.cur)}</b> · سعر الكيلو بيصير <b class="num">${esc(fmt(num(g("price").value)/kg,2))}</b>`};
    ["n","size","price"].forEach(k=>g(k).addEventListener("input",upd));
    const touched=new Set(), mark=k=>{const w=g(k).closest(".in");if(w)w.classList.add("filled")};
    ["mat","color","size","price"].forEach(k=>{const el=g(k);const on=()=>{touched.add(k);const w=el.closest(".in");if(w)w.classList.remove("filled")};el.addEventListener("input",on);el.addEventListener("change",on)});
    const matPrice=()=>{const mm=matByName(g("mat").value);if(mm&&!touched.has("price")&&num(g("size").value)>0)g("price").value=fmt(mm.p*num(g("size").value,1000)/1000,0).replace(/,/g,"")};
    const area=q("spoolText"),hint=q("spoolHint"),preview=q("spoolPreview"),progress=q("spoolProgress");
    const apply=()=>spoolLabelApply(area.value,{g,mats,hint,upd,touched,mark,onMat:matPrice});
    let open=true,controller=null,photoURL=null,scanned=false,busy=false,saving=false,seq=0,own=null;
    const invalidate=()=>{seq++;if(own&&spoolVisionPending===own)spoolVisionPending=null;own=null;return seq};
    const live=id=>open&&seq===id&&!storageBlocked;
    const stop=()=>{if(controller)controller.abort();controller=null;busy=false;save.disabled=false;progress.hidden=true};
    const current=c=>open&&controller===c&&!c.signal.aborted&&!storageBlocked;
    const emptyProposal=(clearText=true)=>{
      if(!touched.has("mat")){if(!Array.from(g("mat").options).some(o=>o.value==="")){const opt=document.createElement("option");opt.value="";opt.textContent="اختر المادة";g("mat").prepend(opt)}g("mat").value=""}
      ["color","size","price"].forEach(k=>{if(!touched.has(k))g(k).value=""});
      ["mat","color","size","price"].forEach(k=>{if(!touched.has(k)){const w=g(k).closest(".in");if(w)w.classList.remove("filled")}});
      if(clearText)area.value="";upd();
    };
    const readPhoto=async f=>{
      if(!f||!open||storageBlocked)return;invalidate();stop();scanned=true;emptyProposal();
      if(photoURL){URL.revokeObjectURL(photoURL);photoURL=null}
      preview.hidden=true;preview.removeAttribute("src");
      if(f.size>30*1024*1024){hint.textContent="الصورة كبيرة؛ اختر صورة أصغر.";return}
      const c=new AbortController();controller=c;busy=true;save.disabled=true;
      try{
        photoURL=URL.createObjectURL(f);preview.src=photoURL;preview.hidden=false;
        const r=await IncSmartScanner.read(f,{loadScript,names:mats.map(x=>x.n),signal:c.signal,onProgress:(message,value)=>{if(current(c)){hint.textContent=message;progress.hidden=false;progress.value=value}}});
        if(!current(c))return;area.value=r.text;apply();
        if(!r.text.trim())hint.textContent="لم تُقرأ بيانات واضحة؛ أعد التصوير أو أدخل البيانات يدويًا.";
      }catch(e){if(current(c))hint.textContent="تعذّرت القراءة؛ صوّر الملصق أقرب أو اختر صورة أوضح أو أدخل البيانات يدويًا."}
      finally{if(current(c))stop()}
    };
    ["spoolPhoto","spoolGallery"].forEach(k=>{const el=q(k);el.onchange=()=>{const f=el.files[0];el.value="";readPhoto(f)}});
    q("scanCamera").onclick=()=>q("spoolPhoto").click();
    q("scanGallery").onclick=()=>q("spoolGallery").click();
    const applyText=()=>{scanned=true;emptyProposal(false);apply()};
    const manual=()=>{invalidate();stop();applyText()};
    const pasteBtn=q("pasteSpool");
    q("visionLaunch").onclick=()=>{
      if(!open||storageBlocked)return;
      const id=invalidate();stop();
      try{
        const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
        const h=location.hash,returnHash=/^#[a-z]+$/.test(h)?h:"#stock";
        own={nonce,expires:Date.now()+SPOOL_VISION_TTL,returnHash,apply:t=>{if(!live(id))return;invalidate();if(!t.trim()){hint.textContent="ما وصل نص ملصق. شغّل الاختصار مرة ثانية أو اضغط «لصق نص الملصق».";return}area.value=t;applyText()}};
        spoolVisionPending=own;
        hint.textContent="صوّر الملصق في الاختصار. لما ترجع هني، اضغط «لصق نص الملصق».";
        location.href=spoolVisionLaunch(location.href,nonce);
      }catch(e){invalidate();hint.textContent="افتح اختصار INCIRA Label Scanner بنفسك، وبعدها ارجع واضغط «لصق نص الملصق»."}
    };
    const onVis=()=>{if(document.visibilityState==="visible"&&open&&own&&spoolVisionPending===own){q("spoolTextDetails").open=true;hint.textContent="رجعت من الاختصار؟ اضغط «لصق نص الملصق» والحقول تتعبى.";try{pasteBtn.focus()}catch(e){}}};
    document.addEventListener("visibilitychange",onVis);
    pasteBtn.onclick=()=>{if(!open||storageBlocked)return;q("spoolTextDetails").open=true;const id=invalidate();stop();spoolPasteInto(area,hint,applyText,()=>live(id))};
    q("parseSpool").onclick=manual;
    area.addEventListener("input",manual);
    g("mat").addEventListener("change",()=>{matPrice();upd()});
    upd();
    save.onclick=()=>{
      if(!open||busy||saving||storageBlocked)return;
      if(scanned&&(!matByName(g("mat").value)||!g("color").value.trim()||!(num(g("size").value)>0))){hint.textContent="راجع المادة واللون والوزن الصافي وأكمل الناقص قبل الحفظ.";return}
      saving=true;
      const mm=matByName(g("mat").value)||mats[0], cnt=Math.max(1,Math.round(num(g("n").value,1))), size=num(g("size").value,1000)||1000, price=num(g("price").value), color=g("color").value.trim();
      for(let i=0;i<cnt;i++)spools.push({id:uid(),mat:mm.n,color,left:size,size,empty:num(S.emptyG,250),price,bought:today()});
      addLog({type:"buy",mat:mm.n,g:-size*cnt,amt:+(price*cnt).toFixed(2),cur:S.cur,note:`${cnt} بكرة${color?" "+color:""}${price?` · ${fmt(price*cnt,0)} ${S.cur}`:""}`});
      if(price>0){mm.p=+(price/(size/1000)).toFixed(2);writeLS(K.mats,mats)}
      shop.forEach(s=>{if(!s.done&&s.text.includes(mm.n))s.done=true});writeLS(K.shop,shop);
      saveStock();closeSheet();refreshAll();renderParts();renderMats();toast(`انضافت ${cnt} بكرة ${mm.n} ✓`);
    };
    return ()=>{open=false;invalidate();stop();document.removeEventListener("visibilitychange",onVis);if(photoURL)URL.revokeObjectURL(photoURL)};
  });
}
/* Prefill for «فشلت الطبعة» opened from an order (8.11.6): the spool the
   order's filament actually came from and the grams at stake, so logging a
   failed print from the order is one tap — still the same failSheet below. */
function jobFailPref(j){
  const ded=(j.ded||[]).filter(d=>d.g>0);
  if(j.used&&ded.length){
    const by={};for(const d of ded)by[d.id]=(by[d.id]||0)+d.g;
    const id=Object.keys(by).sort((a,b)=>by[b]-by[a])[0];
    return {spool:id,g:+by[id].toFixed(1),job:j.id};
  }
  let g=purgeOf(j.d),spool="";
  for(const p of (j.d&&j.d.parts)||[]){
    const m=mats[p.mat]||mats[0],pg=num(p.w)*Math.max(1,Math.round(num(p.qty,1))||1);
    if(pg>0){g+=pg;if(!spool&&p.spool&&spools.some(s=>s.id===p.spool&&s.mat===m.n))spool=p.spool}
  }
  if(!spool){
    const p0=(j.d&&j.d.parts||[])[0],m0=p0?(mats[p0.mat]||mats[0]):mats[0],s0=spools.find(x=>x.mat===m0.n);
    if(s0)spool=s0.id;
  }
  return {spool,g:+g.toFixed(1),job:j.id};
}
function failSheet(pref){
  if(!spools.length){toast("سجّل بكراتك أول");return}
  const pf=pref&&typeof pref==="object"?pref:{spool:pref};
  if(pf.job&&jobs.some(j=>j.id===pf.job&&j.printSync)){toast("استهلاك هذه الطبعة مسجّل من الطابعة — سجّل الهدر الإضافي منفصلًا من المخزون.");return}
  const printing=jobs.filter(j=>isOpen(j)&&!j.printSync);
  sheet("طبعة فشلت",`<p class="note">سجّل الفلامنت اللي راح، عشان يكون المخزون صحيح وتعرف نسبة الفشل الحقيقية عندك.</p>
    <div class="grid">
      <div class="full"><label>من أي بكرة</label><div class="in"><select name="sp">${spools.map(s=>`<option value="${esc(s.id)}"${s.id===pf.spool?" selected":""}>${esc(spoolLabel(s))}</option>`).join("")}</select></div></div>
      <div><label>الفلامنت اللي راح</label><div class="in"><input name="g" type="number" inputmode="decimal" min="0" step="any" placeholder="0"${pf.g>0?` value="${+pf.g.toFixed(1)}"`:""}><span>غرام</span></div></div>
      <div><label>لأي طلب (اختياري)</label><div class="in"><select name="job"><option value="">بدون</option>${printing.map(j=>`<option value="${esc(j.id)}"${j.id===pf.job?" selected":""}>${esc(j.name)}</option>`).join("")}</select></div></div>
      <div class="full"><label>السبب (اختياري)</label><div class="in"><input name="note" type="text" placeholder="مثلاً: انفكت من السطح"></div></div>
    </div><button type="button" class="btn2 pri2 full" data-o="ok">تسجيل</button>`,body=>{
    const g=k=>body.querySelector(`[name="${k}"]`);
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const s=spools.find(x=>x.id===g("sp").value), w=num(g("g").value);if(!s||!(w>0)){toast("اكتب كم غرام راح");return}
      const j=jobs.find(x=>x.id===g("job").value);
      if((pf.job&&jobs.some(x=>x.id===pf.job&&x.printSync))||j?.printSync){toast("استهلاك هذه الطبعة مسجّل من الطابعة — سجّل الهدر الإضافي منفصلًا من المخزون.");return}
      const take=Math.min(s.left,w);s.left=+(s.left-take).toFixed(1);
      addLog({type:"fail",mat:s.mat,spool:s.id,g:take,job:j?j.id:"",note:[j&&j.name,g("note").value.trim()].filter(Boolean).join(" · ")});
      saveStock();closeSheet();refreshAll();renderParts();toast(`انسجلت · راح ${gtxt(take)} من ${s.mat}`);
    };
  });
}
$("buyBtn").onclick=()=>buySheet();
$("buyPasteBtn").onclick=()=>{buySheet();const b=$("sheetBody").querySelector('[data-o="pasteSpool"]');if(b)b.click()};
$("failBtn").onclick=()=>failSheet();
$("shopAuto").addEventListener("click",e=>{const b=e.target.closest("button[data-buy]");if(b)buySheet(b.dataset.buy,+b.dataset.n)});
$("shopForm").addEventListener("submit",e=>{e.preventDefault();const t=$("shopInput").value.trim();if(!t)return;shop.push({id:uid(),text:t,done:false});$("shopInput").value="";writeLS(K.shop,shop);renderStock()});
$("shopManual").addEventListener("change",e=>{const li=e.target.closest("li");const s=shop.find(x=>x.id===li.dataset.sid);if(s){s.done=e.target.checked;writeLS(K.shop,shop);renderBadges()}});
$("shopManual").addEventListener("click",e=>{const b=e.target.closest("button[data-act=rmShop]");if(!b)return;const i=shop.findIndex(x=>x.id===b.closest("li").dataset.sid);if(i<0)return;const s=shop[i];shop.splice(i,1);writeLS(K.shop,shop);renderStock();toast("انحذف","تراجع",()=>{shop.splice(i,0,s);writeLS(K.shop,shop);renderStock()})});
$("shopListWa").onclick=()=>{
  const auto=shopAuto(), man=shop.filter(s=>!s.done);
  if(!auto.length&&!man.length){toast("القائمة فاضية");return}
  const lines=["🛒 قائمة المشتريات",...auto.map(a=>`• ${a.mat} — ${a.n} بكرة 1kg`),...man.map(s=>`• ${s.text}`)];
  openUrl("https://wa.me/?text="+encodeURIComponent(lines.join("\n")));
};

/* ============ QR labels + scanner ============ */
const libs={};
function loadScript(src){return libs[src]||(libs[src]=new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>{delete libs[src];no(new Error("load"))};document.head.append(s)}))}
function portableSpool(s){
  return {v:1,id:s.id,mat:s.mat,color:s.color||"",left:num(s.left),size:num(s.size,1000)||1000,empty:num(s.empty,250),price:num(s.price),bought:s.bought||""};
}
const spoolCode=s=>APP_URL+"#sp-"+b64enc(JSON.stringify(portableSpool(s)));
function validPortableSpool(raw){
  if(!raw||raw.v!==1||!String(raw.id||"").match(/^[a-z0-9]{4,40}$/i)||typeof raw.mat!=="string"||!raw.mat.trim())return null;
  const size=Math.min(100000,Math.max(1,num(raw.size,1000))),left=Math.min(size,Math.max(0,num(raw.left)));
  return {id:String(raw.id),mat:raw.mat.trim().slice(0,40),color:String(raw.color||"").trim().slice(0,60),left,size,empty:Math.min(10000,num(raw.empty,250)),price:Math.min(1000000,num(raw.price)),bought:/^\d{4}-\d{2}-\d{2}$/.test(raw.bought||"")?raw.bought:""};
}
function codeToSpool(t,{allowBareHash=false}={}){
  const text=String(t||"");let hash="";
  if(text.startsWith("#")){if(!allowBareHash)return null;hash=text}
  else try{
    const candidate=new URL(text),official=new URL(APP_URL);
    if(candidate.origin!==official.origin||candidate.pathname.replace(/\/+$/,"")!==official.pathname.replace(/\/+$/,"")||candidate.search)return null;
    hash=candidate.hash;
  }catch(e){return null}
  const portable=hash.match(/^#sp-([A-Za-z0-9_-]+)$/);
  if(portable)try{
    const data=validPortableSpool(JSON.parse(b64dec(portable[1])));if(!data)return null;
    return spools.find(s=>s.id===data.id)||{missing:true,portable:data};
  }catch(e){return null}
  const legacy=hash.match(/^#s-([a-z0-9]+)$/i);
  return legacy?spools.find(s=>s.id===legacy[1])||{missing:true}:null;
}
function resolveSpoolCode(result,onReady){
  if(!result?.missing){if(result)onReady(result);return}
  if(!result.portable){toast("هذا ملصق قديم؛ سجّل البكرة مرة واحدة ثم اطبع ملصقاً جديداً");return}
  const incoming=result.portable,known=mats.some(m=>m.n===incoming.mat)?incoming.mat:mats[0].n;
  sheet("تسجيل بكرة من QR",`<p class="note">تأكد من المادة والوزن الحالي قبل الحفظ؛ الملصق قد يكون مطبوعاً من فترة.</p><div class="grid">
    <div><label>المادة</label><div class="in">${matSelect("mat",known)}</div></div>
    <div><label>اللون</label><div class="in"><input name="color" type="text" value="${esc(incoming.color)}"></div></div>
    <div class="full"><label>الوزن المتبقي الآن</label><div class="in"><input name="left" type="number" inputmode="decimal" min="0" max="${esc(incoming.size)}" step="any" value="${esc(incoming.left)}"><span>غرام</span></div></div>
    </div><button type="button" class="btn2 pri2 full" data-o="ok">تأكيد وتسجيل البكرة</button>`,body=>{
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const mat=body.querySelector('[name="mat"]').value,color=body.querySelector('[name="color"]').value.trim().slice(0,60),left=Math.min(incoming.size,num(body.querySelector('[name="left"]').value));
      const existing=spools.find(x=>x.id===incoming.id);if(existing){closeSheet();onReady(existing);return}
      const s={...incoming,mat,color,left},beforeSpools=clone(spools),beforeLog=clone(log);
      try{
        spools.push(s);addLog({type:"buy",mat:s.mat,spool:s.id,g:-s.left,note:`استيراد من ملصق QR${s.color?" · "+s.color:""}`});saveStock();
      }catch(e){spools=beforeSpools;log=beforeLog;if(!storageBlocked)toast("تعذر تسجيل البكرة — لم تتغير بياناتك");return}
      closeSheet();refreshAll();renderParts();toast(`تسجلت بكرة ${s.mat}${s.color?" · "+s.color:""} ✓`);onReady(s);
    };
  });
}
async function drawLabel(x,s,ox,oy,W,H){
  await loadScript("qrcode.min.js");
  const F='"Plex Ar", system-ui, sans-serif';
  x.fillStyle="#fff";x.fillRect(ox,oy,W,H);x.strokeStyle="#cfd6da";x.lineWidth=2;x.setLineDash([10,8]);x.strokeRect(ox+1,oy+1,W-2,H-2);x.setLineDash([]);
  const qr=qrcode(0,"M");qr.addData(spoolCode(s));qr.make();
  const n=qr.getModuleCount(),q=H-60,cell=Math.floor(q/(n+2)),qs=cell*(n+2),qx=ox+30,qy=oy+(H-qs)/2;
  x.fillStyle="#fff";x.fillRect(qx,qy,qs,qs);x.fillStyle="#111";
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))x.fillRect(qx+(c+1)*cell,qy+(r+1)*cell,cell,cell);
  x.direction="rtl";x.textAlign="right";const R=ox+W-34;let y=oy+H*0.3;
  x.fillStyle="#172026";x.font=`700 ${Math.round(H*0.17)}px ${F}`;x.fillText(s.mat,R,y);
  y+=H*0.17;x.font=`600 ${Math.round(H*0.1)}px ${F}`;x.fillStyle="#3a464d";x.fillText(s.color||"—",R,y);
  y+=H*0.14;x.font=`400 ${Math.round(H*0.075)}px ${F}`;x.fillStyle="#5f6b72";x.direction="ltr";x.fillText(`${s.bought?s.bought+"  ·  ":""}${gtxt(s.size)}`,R,y);x.direction="rtl";
  y+=H*0.12;x.font=`400 ${Math.round(H*0.06)}px ${F}`;x.fillStyle="#9aa6ac";x.fillText(S.shopName||"حاسبة 3D",R,y);
  x.direction="ltr";
}
async function labelBlob(list){
  try{await document.fonts.load('700 40px "Plex Ar"',"عرض")}catch(e){}
  const W=900,H=400,cols=list.length>1?2:1,rows=Math.ceil(list.length/cols),G=24;
  const c=document.createElement("canvas");c.width=cols*W+(cols+1)*G;c.height=rows*H+(rows+1)*G;const x=c.getContext("2d");
  x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);
  for(let i=0;i<list.length;i++)await drawLabel(x,list[i],G+(i%cols)*(W+G),G+Math.floor(i/cols)*(H+G),W,H);
  return await new Promise(r=>c.toBlob(r,"image/png"));
}
async function shareBlob(blob,name){
  const file=new File([blob],name,{type:"image/png"});
  try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file]});return}}catch(e){if(e&&e.name==="AbortError")return}
  $("imgOut").src=URL.createObjectURL(blob);$("imgModal").hidden=false;
}
async function labelSheet(s){
  let blob;try{blob=await labelBlob([s])}catch(e){toast("ما قدرت أسوي الملصق");return}
  const u=URL.createObjectURL(blob);
  sheet("ملصق البكرة",`<img class="lbl" alt="ملصق QR للبكرة" src="${u}"><p class="note">اطبعه أو احفظه، والصقه على البكرة أو كرتونها. بعدها من «مسح QR» تفتح البكرة على طول.</p><button type="button" class="btn2 pri2 full" data-o="share">حفظ أو مشاركة</button>`,body=>{
    body.querySelector('[data-o="share"]').onclick=()=>shareBlob(blob,`spool-${s.mat}-${s.color||s.id}.png`.replace(/[^\p{L}\p{N}.-]+/gu,"-"));
    return()=>URL.revokeObjectURL(u);
  });
}
$("allLabels").onclick=async()=>{
  if(!spools.length){toast("ما فيه بكرات");return}
  toast("أجهز الملصقات…");
  try{shareBlob(await labelBlob(spools),`spool-labels-${today()}.png`)}catch(e){toast("ما قدرت أسوي الملصقات")}
};
// Printable A4 sheets: 12 labels per page, as many pages as needed, one PDF.
$("a4Labels").onclick=async()=>{
  if(!spools.length){toast("ما فيه بكرات");return}
  toast("أجهز صفحات A4…");
  try{
    const L=PRO.a4LabelLayout(spools.length),pages=[];
    for(const page of L.pages){
      const c=document.createElement("canvas");c.width=L.W;c.height=L.H;const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,L.W,L.H);
      for(const r of page)await drawLabel(x,spools[r.i],r.x,r.y,r.w,r.h);
      const jb=await new Promise(ok=>c.toBlob(ok,"image/jpeg",0.92));if(!jb)throw new Error("blob");
      pages.push(new Uint8Array(await jb.arrayBuffer()));
    }
    await deliver(`spool-labels-A4-${today()}.pdf`,"application/pdf",a4Pdf(pages,L.W,L.H));
  }catch(e){toast("ما قدرت أسوي صفحات A4")}
};
function a4Pdf(jpgs,w,h){
  const pw=595.28,ph=841.89,enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const push=v=>{const b=typeof v==="string"?enc.encode(v):v;parts.push(b);len+=b.length};
  const obj=(n,str)=>{offs[n]=len;push(`${n} 0 obj\n${str}\nendobj\n`)};
  const n=jpgs.length,pageId=i=>3+i*3;
  push("%PDF-1.4\n");
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,`<< /Type /Pages /Kids [${jpgs.map((_,i)=>pageId(i)+" 0 R").join(" ")}] /Count ${n} >>`);
  jpgs.forEach((jpg,i)=>{
    const p=pageId(i),im=p+1,ct=p+2,cs=`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(p,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
    offs[im]=len;push(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);push(jpg);push("\nendstream\nendobj\n");
    obj(ct,`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
  });
  const total=3+n*3,xref=len;
  push(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({length:total-1},(_,k)=>String(offs[k+1]).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts,{type:"application/pdf"});
}
function spoolSheet(s){
  const pct=s.size>0?Math.max(0,Math.min(100,s.left/s.size*100)):0, uses=log.filter(e=>e.spool===s.id).slice(0,5);
  sheet(`${s.mat}${s.color?" · "+s.color:""}`,`
    <div class="spinfo"><span class="dot big" style="--c:${esc(colorOf(s.color))}"></span><div><b class="num">${esc(gtxt(s.left))}</b><small>باقي من <span class="num">${esc(gtxt(s.size))}</span>${s.bought?` · اشتريتها <span class="num">${esc(s.bought)}</span>`:""}</small></div></div>
    <div class="meter big"><i style="width:${pct}%"></i></div>
    ${spoolStatus(s)}
    <div class="btnrow wide3"><button type="button" class="btn2 pri2" data-o="weigh">وزنتها</button><button type="button" class="btn2" data-o="fail">طبعة فشلت</button><button type="button" class="btn2" data-o="label">ملصق QR</button></div>
    ${uses.length?`<h3>آخر الحركات</h3><ul class="log">${uses.map(e=>`<li><span class="lt ${esc(e.type)}">${esc(LOGT[e.type]||e.type)}</span><span class="ln">${esc(e.note||"")}</span><b class="num">${esc(gtxt(Math.abs(e.g||0)))}</b><small class="num">${esc(e.t)}</small></li>`).join("")}</ul>`:""}
    <button type="button" class="lnk" data-o="edit">تعديل أو حذف البكرة</button>`,body=>{
    body.querySelector('[data-o="weigh"]').onclick=()=>weighSheet(s);
    const bb=body.querySelector('[data-o="buy"]');if(bb)bb.onclick=()=>{const a=shopAuto().find(x=>x.mat===s.mat);buySheet(s.mat,a?a.n:1)};
    body.querySelector('[data-o="fail"]').onclick=()=>failSheet(s.id);
    body.querySelector('[data-o="label"]').onclick=()=>labelSheet(s);
    body.querySelector('[data-o="edit"]').onclick=()=>editSpoolSheet(s);
  });
}
function spoolStatus(s){
  const m=matByName(s.mat)||{n:s.mat}, st=stockByMat()[s.mat]||0, min=matMin(m), f=forecast()[s.mat]||{days:Infinity};
  const res=reservedBy("")[s.mat]||0, auto=shopAuto().find(a=>a.mat===s.mat);
  const days=isFinite(f.days)?`يكفي ~${Math.max(0,Math.round(f.days))} يوم`:"";
  const head=auto?`<div class="sst bad"><b>لازم تشتري ${esc(s.mat)}</b><span>${auto.why.map(esc).join(" · ")}</span><button type="button" class="btn2 sm" data-o="buy">اشتريت</button></div>`
    :st<=0?`<div class="sst bad"><b>لا يوجد فلامنت متبقٍ في البكرات المسجلة.</b></div>`:`<div class="sst good"><b>${esc(s.mat)} يكفي، ما تحتاج تشتري</b><span>${esc(days)}</span></div>`;
  return head+`<div class="kgrid"><div><small>كل ${esc(s.mat)} عندك</small><b class="num">${esc(gtxt(st))}</b><span>${spools.filter(x=>x.mat===s.mat).length} بكرة</span></div><div><small>محجوز لطلبات جديدة</small><b class="num">${esc(gtxt(res))}</b><span>الحد الأدنى ${esc(gtxt(min))}</span></div></div>`;
}
function scanSheet(onSpool){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){toast("الكاميرا مو متاحة هنا");return}
  sheet("مسح QR البكرة",`<div class="scan"><video playsinline muted></video><i></i></div><p class="note center" data-o="msg">وجّه الكاميرا على ملصق البكرة</p>`,body=>{
    const v=body.querySelector("video"),msg=body.querySelector('[data-o="msg"]');let stream=null,alive=true,det=null;
    const cv=document.createElement("canvas"),cx=cv.getContext("2d",{willReadFrequently:true});
    const done=result=>{alive=false;closeSheet();resolveSpoolCode(result,s=>{if(onSpool)onSpool(s);else spoolSheet(s)})};
    const tick=async()=>{
      if(!alive)return;
      try{
        if(v.readyState>=2){
          let txt=null;
          if(det){const r=await det.detect(v);if(r&&r[0])txt=r[0].rawValue}
          else if(window.jsQR){const w=Math.min(640,v.videoWidth),h=Math.round(v.videoHeight*w/v.videoWidth);cv.width=w;cv.height=h;cx.drawImage(v,0,0,w,h);const r=jsQR(cx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:"dontInvert"});if(r)txt=r.data}
          if(txt){const s=codeToSpool(txt);if(s){done(s);return}msg.textContent="هذا مو ملصق بكرة من التطبيق"}
        }
      }catch(e){}
      setTimeout(()=>requestAnimationFrame(tick),120);
    };
    (async()=>{
      try{
        if("BarcodeDetector" in window){try{const f=await BarcodeDetector.getSupportedFormats();if(f.includes("qr_code"))det=new BarcodeDetector({formats:["qr_code"]})}catch(e){}}
        if(!det)await loadScript("jsqr.min.js");
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});
        if(!alive){stream.getTracks().forEach(t=>t.stop());return}
        v.srcObject=stream;await v.play();tick();
      }catch(e){msg.textContent="ما قدرت أفتح الكاميرا. اسمح للتطبيق يستخدمها من إعدادات الجوال وجرّب مرة ثانية."}
    })();
    return()=>{alive=false;if(stream)stream.getTracks().forEach(t=>t.stop())};
  });
}
$("scanBtn").onclick=()=>scanSheet();

/* ============ business: order link, pasted orders, seasons, idle, reviews, offers, content ============ */
function b64enc(s){const b=new TextEncoder().encode(s);let bin="";b.forEach(x=>bin+=String.fromCharCode(x));return btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function b64dec(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";const bin=atob(s);return new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0)))}
const shopColors=()=>[...new Set(spools.filter(s=>s.left>50&&s.color).map(s=>s.color.trim()))].slice(0,12);
/* BEGIN CATALOG PRICING */
// The public catalog always uses the primary printer and established quote defaults.
// Changing the active customer's margin, labor, extras or selected printer cannot change it.
function catalogProfile(){return {printer:printers[0]?.id||"",...QUOTE_DEFAULTS,due:""}}
function catalogConfig(){
  const profile=catalogProfile();
  const base=CatalogPricing.cents((num(profile.labMin)/60*num(S.labRate)+num(profile.extra))*(1+num(profile.margin)/100));
  return {v:2,f:num(S.customFee),b:base,m:num(S.minOrder),round:num(S.round,1),r:[num(S.rushPct),num(S.rushDays)],
    t:[[S.q1,S.d1],[S.q2,S.d2],[S.q3,S.d3]].map(([a,b])=>[num(a),num(b)]).filter(([a,b])=>a>0&&b>0)};
}
function catalogPart(p){
  return {name:String(p.name||""),mat:Math.max(0,mats.findIndex(m=>m.n===p.mat)),w:String(p.w),h:String(p.h),qty:1};
}
function unitPrice(p,base=catalogConfig().b,manual=true){
  const raw=compute({...catalogProfile(),parts:[catalogPart(p)],labMin:"0",extra:"0"},true).total;
  // Manual list price is a one-piece target; preserve the existing calculated selling floor.
  return CatalogPricing.cents(manual&&num(p.price)>0?Math.max(raw,num(p.price)-base):raw);
}
function catalogProductTotal(p,n=1,manual=true){
  const c=catalogConfig();
  return CatalogPricing.total(c,[{unit:unitPrice(p,c.b,manual),qty:n}],null).s;
}
function buildCatalog(){
  const c=catalogConfig();
  return {...c,n:S.shopName,l:S.shopLine,w:waNumber(S.shopWa),c:S.cur,
    p:prods.map(p=>[p.name,unitPrice(p,c.b),p.mat]),k:shopColors()};
}
function orderLink(){
  return new URL("order.html#c="+b64enc(JSON.stringify(buildCatalog())),location.href).href;
}
/* END CATALOG PRICING */
function renderOL(){
  const miss=[!globalThis.CatalogPricing&&"وحدة التسعير غير متاحة. أعد فتح التطبيق بعد تحديثه",!prods.length&&"احفظ منتجاتك أول (من الحاسبة: «حفظ كمنتج»)",!waNumber(S.shopWa)&&"اكتب رقم واتساب المحل فوق"].filter(Boolean);
  $("olInfo").innerHTML=miss.length?`<span class="bad">${miss.map(esc).join(" · ")}</span>`:`فيه <b class="num">${prods.length}</b> منتج${shopColors().length?` و<b class="num">${shopColors().length}</b> لون من بكراتك`:""}.`;
  ["olShare","olCopy"].forEach(id=>$(id).disabled=!!miss.length);
  if(!miss.length)$("olOpen").href=orderLink();else $("olOpen").removeAttribute("href");
}
$("olCopy").onclick=()=>copyText(orderLink());
$("olShare").onclick=async()=>{const url=orderLink(),text=`اطلب من ${S.shopName||"محلنا"} 👇 اختر القطع والألوان والكمية:`;try{if(navigator.share){await navigator.share({title:S.shopName||"اطلب طباعة",text,url});return}}catch(e){if(e&&e.name==="AbortError")return}copyText(text+"\n"+url)};

function pasteSheet(){
  sheet("لصق طلب من واتساب",`<p class="note">انسخ رسالة الطلب كاملة من واتساب والصقها هنا. التطبيق يقرأ القطع والكميات والألوان ويعيد الحساب من تكاليفك الحالية. سعر رابط العميل تقديري، لا تعتمد سعر الرسالة دون مراجعته.</p><div class="in"><textarea name="t" rows="6" placeholder="الصق الرسالة هنا" style="width:100%;border:0;background:transparent;color:var(--ink);font:inherit;padding:10px;min-height:140px"></textarea></div><button type="button" class="btn2 pri2 full" data-o="ok" style="margin-top:10px">احسب الطلب</button>`,body=>{
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const t=body.querySelector('[name="t"]').value, m=t.match(/#P3D:([A-Za-z0-9_-]+)/);
      let d=null;try{if(m)d=JSON.parse(b64dec(m[1]))}catch(e){}
      if(!d||!Array.isArray(d.i)||!d.i.length||d.i.length>100||!d.i.every(x=>Array.isArray(x)&&typeof x[0]==="string"&&Number.isInteger(+x[1])&&+x[1]>=1&&+x[1]<=999&&typeof x[2]==="string"&&typeof x[3]==="string")){toast("رمز الطلب غير صالح. انسخ رسالة الطلب كاملة");return}
      const prev=clone(draft);draft=newDraft();draft.printer=printers[0]?.id||draft.printer;draft.name=String(d.n||"").slice(0,80);draft.due=d.d||"";
      const parts=[],catalogSelection=[];let custom=false,miss=[];
      for(const [name,q,color,txt] of d.i){
        const pr=prods.find(p=>p.name===name), mi=Math.max(0,mats.findIndex(x=>x.n===(pr?pr.mat:"")));
        if(!pr)miss.push(name);
        else if(globalThis.CatalogPricing)catalogSelection.push({unit:unitPrice(pr),qty:Math.max(1,+q||1),custom:!!txt});
        if(txt)custom=true;
        const sp=pr&&color?spools.find(s=>s.mat===pr.mat&&s.color.trim()===String(color).trim()):null;
        parts.push({...newPart(mi),name:`${name}${color?" "+color:""}${txt?` «${txt}»`:""}`,w:pr?String(pr.w):"",h:pr?String(pr.h):"",qty:Math.max(1,+q||1),spool:sp?sp.id:""});
      }
      if(parts.length)draft.parts=parts;draft.custom=custom;
      if(!miss.length&&catalogSelection.length){const estimate=CatalogPricing.total(catalogConfig(),catalogSelection,daysTo(draft.due));if(estimate.n)draft.catalogEstimate={total:estimate.s,cur:S.cur}}
      saveDraft();fillTop();renderParts();recalc();closeSheet();location.hash="calc";
      toast(miss.length?`انحسب الطلب · ما لقيت «${miss[0]}» في منتجاتك، اكتب وزنه ووقته`:"انحسب الطلب ✓ اكتب رقم الزبون وأرسل له السعر","رجّع السابق",()=>{draft=prev;saveDraft();fillTop();renderParts();recalc()});
    };
  });
}
$("pasteOrder").onclick=pasteSheet;

/* seasons: fixed dates + Hijri via the Umm al-Qura calendar, so they move by themselves every year */
const hijriFmt=(()=>{try{return new Intl.DateTimeFormat("en-u-ca-islamic-umalqura",{month:"numeric",day:"numeric"})}catch(e){return null}})();
function nextHijri(month,day){
  if(!hijriFmt)return null;const t=new Date();t.setHours(0,0,0,0);
  for(let i=0;i<400;i++){const d=new Date(t.getFullYear(),t.getMonth(),t.getDate()+i);const p=Object.fromEntries(hijriFmt.formatToParts(d).map(a=>[a.type,a.value]));if(+p.month===month&&+p.day===day)return d}
  return null;
}
function nextGreg(m,d){const t=new Date();t.setHours(0,0,0,0);let x=new Date(t.getFullYear(),m-1,d);if(x<t)x=new Date(t.getFullYear()+1,m-1,d);return x}
let seasonCache=null;
function seasons(){
  if(seasonCache&&seasonCache.day===today())return seasonCache.list;
  const L=[
    ["رمضان",nextHijri(9,1),"فوانيس وهلال، زينة بيت، حوامل تمر، هدايا قرقيعان"],
    ["عيد الفطر",nextHijri(10,1),"عيديات وبطاقات بأسماء، علب هدايا، ميداليات"],
    ["عيد الأضحى",nextHijri(12,10),"هدايا العيد، زينة، توزيعات"],
    ["رأس السنة",nextGreg(1,1),"تقاويم مكتب، هدايا شركات"],
    ["يوم الأم",nextGreg(3,21),"أسماء مضيئة، حوامل صور، هدايا شخصية"],
    ["موسم التخرج",nextGreg(6,1),"مجسمات تخرج، ميداليات بالاسم، توزيعات"],
    ["العودة للمدارس",nextGreg(8,20),"منظمات مكتب، حوامل أقلام، ميداليات حقائب"],
    ["يوم المعلم",nextGreg(10,5),"هدايا للمعلمين بالاسم، حوامل أقلام"],
    ...(S.cur==="ريال"?[["يوم التأسيس",nextGreg(2,22),"زينة وتوزيعات"],["اليوم الوطني السعودي",nextGreg(9,23),"أعلام، ميداليات، توزيعات"]]
      :[["حق الليلة",nextHijri(8,15),"أكياس وعلب حق الليلة بالاسم، ستيكرات، توزيعات أطفال"],["يوم المرأة الإماراتية",nextGreg(8,28),"هدايا شخصية بالاسم"],["يوم العلم",nextGreg(11,3),"أعلام مكتب، ميداليات"],["اليوم الوطني",nextGreg(12,2),"أعلام، شعارات، ميداليات، توزيعات للمدارس والشركات"]])
  ].filter(s=>s[1]).map(([n,d,idea])=>({n,d,idea,days:Math.round((d-new Date(new Date().setHours(0,0,0,0)))/864e5)})).sort((a,b)=>a.days-b.days);
  seasonCache={day:today(),list:L};return L;
}
function renderSeason(){
  const s=seasons().find(x=>x.days>=0&&x.days<=45);
  $("seasonCard").hidden=!s;if(!s)return;
  const ly=new Date(s.d);ly.setFullYear(ly.getFullYear()-1);const from=ymd(new Date(ly.getTime()-30*864e5)),to=ymd(ly);
  const last=jobs.filter(j=>j.date>=from&&j.date<=to&&j.R.cur===S.cur), lastSum=last.reduce((a,j)=>a+j.R.total,0);
  const top=bestRows(jobs.filter(j=>j.R.cur===S.cur)).slice(0,3).map(r=>r.n).filter(n=>n!=="بدون اسم");
  $("seasonBody").innerHTML=`<div class="ch"><h2>${esc(s.n)} ${s.days===0?"اليوم":`بعد <span class="num">${s.days}</span> يوم`}</h2></div>
    <p class="note">${s.days>21?"وقت ممتاز تجهز فيه":s.days>7?"جهّز من الحين قبل الزحمة":"آخر فرصة تجهز"}: ${esc(s.idea)}.</p>
    ${last.length?`<p class="note">السنة اللي فاتت في نفس الفترة: <b class="num">${last.length}</b> طلب بـ <b class="num">${esc(fmt(lastSum,0))} ${esc(S.cur)}</b>.</p>`:""}
    ${top.length?`<p class="note">أربح منتجاتك تطبعها للمخزون: <b>${top.map(esc).join("، ")}</b>.</p>`:""}
    <button type="button" class="btn2 pri2 full" id="seasonGo">جهّز مخزون الموسم</button>`;
  $("seasonGo").onclick=()=>{startNewOrder();draft.name=`مخزون ${s.n}`;draft.due=ymd(new Date(s.d.getTime()-3*864e5));saveDraft();fillTop();recalc();if(prods.length)setTimeout(()=>$("fromProd").click(),200)};
}
function renderIdle(){
  if(!canFin("view.finance")){$("idleCard").hidden=true;$("idleBody").innerHTML="";return}
  const wk=Date.now()-7*864e5, hrs=jobs.filter(j=>num(j.startedAt)>wk).reduce((a,j)=>a+num(j.R.h),0);
  const cap=printers.length*Math.min(24,num(S.workHours,12)||12)*7, util=cap?hrs/cap:0;
  const rows=bestRows(jobs.filter(j=>j.R.cur===S.cur)).filter(r=>r.n!=="بدون اسم"&&prods.some(p=>p.name===r.n)).slice(0,3);
  const show=jobs.length>=3&&util<0.5&&rows.length;
  $("idleCard").hidden=!show;if(!show)return;
  $("idleBody").innerHTML=`<p class="note">طابعاتك اشتغلت <b class="num">${fmt(util*100,0)}%</b> من وقتها هالأسبوع (<span class="num">${fmt(hrs,1)}</span> من <span class="num">${fmt(cap,0)}</span> ساعة). الوقت الفاضي دخل ضايع، اطبع منتجات جاهزة تبيعها:</p>
    ${rows.map(r=>`<div class="hrow"><b>${esc(r.n)}</b><span class="num">${esc(fmt(r.pph,1))}/ساعة</span><button type="button" class="btn2 sm" data-p="${esc(r.n)}">اطبع ٥ للمخزون</button></div>`).join("")}`;
}
$("idleBody").addEventListener("click",e=>{if(!allowed("edit.orders","طلب مخزون"))return;const b=e.target.closest("button[data-p]");if(!b)return;const pr=prods.find(p=>p.name===b.dataset.p);if(!pr)return;
  startNewOrder();const mi=Math.max(0,mats.findIndex(m=>m.n===pr.mat));draft.name=`مخزون جاهز · ${pr.name}`;draft.parts=[{...newPart(mi),name:pr.name,w:String(pr.w),h:String(pr.h),qty:5}];draft.margin="0";draft.extra="0";saveDraft();fillTop();renderParts();recalc();toast("طلب مخزون بدون ربح ولا إضافات، يحسب لك التكلفة بس")});
const revMsg=j=>`هلا ${String(j.name||"").trim()} 👋\nإن شاء الله عجبك طلبك من ${S.shopName||"عندنا"} 😊\nلو تصوره وتنزله ستوري وتمنشنا، لك خصم ${fmt(num(S.refPct),0)}% على طلبك الجاي 🎁 ولربعك نفس الخصم إذا طلبوا عن طريقك.`+(S.shopLine?`\n${S.shopLine}`:"");
function renderReviews(){
  if(!canFin("view.customers")){$("revCard").hidden=true;$("revList").innerHTML="";return}
  const now=Date.now(), list=jobs.filter(j=>j.st==="done"&&j.phone&&!j.asked&&num(j.doneAt)&&now-j.doneAt>=2*864e5&&now-j.doneAt<=30*864e5).slice(0,3);
  $("revCard").hidden=!list.length;
  $("revList").innerHTML=list.map(j=>`<li data-id="${esc(j.id)}"><div><b>${esc(j.name)}</b><small>سلّمته قبل <span class="num">${Math.floor((now-j.doneAt)/864e5)}</span> يوم</small></div><button type="button" class="btn2 sm" data-act="rev">أرسل رسالة</button><button type="button" class="delx" data-act="revSkip" aria-label="تجاهل">×</button></li>`).join("");
}
$("revList").addEventListener("click",e=>{const b=e.target.closest("button[data-act]");if(!b)return;const j=jobs.find(x=>x.id===b.closest("li").dataset.id);if(!j)return;
  if(b.dataset.act==="rev")openUrl(`https://wa.me/${waNumber(j.phone)}?text=${encodeURIComponent(revMsg(j))}`);
  j.asked=true;saveJobs();renderReviews()});

/* corporate offer image: unit price per quantity tier */
async function corpBlob(){
  try{await Promise.all([400,600,700].map(w=>document.fonts.load(`${w} 20px "Plex Ar"`,"عرض")))}catch(e){}
  const qs=[1,...[S.q1,S.q2,S.q3].map(Number).filter(n=>n>1)].filter((v,i,a)=>a.indexOf(v)===i).sort((a,b)=>a-b).slice(0,4);
  const list=prods.slice(0,12), unit=(p,n)=>catalogProductTotal(p,n)/n;
  const W=1240,F='"Plex Ar", system-ui, sans-serif',P=72,rowH=84,H=420+list.length*rowH+330;
  const c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");x.direction="rtl";
  x.fillStyle="#fff";x.fillRect(0,0,W,H);x.fillStyle="#1f2a31";x.fillRect(0,0,W,230);
  const lg=await loadImg(logo);let tx=W-P;
  if(lg){const s=130,r=Math.min(s/lg.width,s/lg.height),w=lg.width*r,h=lg.height*r;x.fillStyle="#fff";roundRect(x,W-P-146,50,146,130,22);x.fill();x.drawImage(lg,W-P-146+(146-w)/2,50+(130-h)/2,w,h);tx=W-P-146-30}
  x.textAlign="right";x.fillStyle="#fff";x.font=`700 50px ${F}`;x.fillText(S.shopName||"طباعة ثلاثية الأبعاد",tx,122);
  x.fillStyle="#ff8a45";x.font=`600 32px ${F}`;x.fillText("عرض أسعار للشركات والمناسبات",tx,176);
  x.textAlign="left";x.direction="ltr";x.fillStyle="#9fb0b8";x.font=`400 26px ${F}`;x.fillText(today(),P,122);x.direction="rtl";
  let y=300;const colW=(W-2*P-420)/qs.length;
  x.fillStyle="#5f6b72";x.font=`600 26px ${F}`;x.textAlign="right";x.fillText("المنتج",W-P,y);
  qs.forEach((n,i)=>{x.textAlign="center";x.fillText(n===1?"قطعة":`${n}+ قطعة`,P+colW*(qs.length-i-0.5),y)});
  y+=24;x.strokeStyle="#e2e7ea";x.lineWidth=2;x.beginPath();x.moveTo(P,y);x.lineTo(W-P,y);x.stroke();
  for(const p of list){
    y+=54;x.textAlign="right";x.fillStyle="#172026";x.font=`600 32px ${F}`;x.fillText(p.name,W-P,y);
    x.fillStyle="#5f6b72";x.font=`400 22px ${F}`;x.fillText(p.mat,W-P,y+26);
    qs.forEach((n,i)=>{x.textAlign="center";x.fillStyle=i===qs.length-1?"#e85a0c":"#172026";x.font=`700 30px ${F}`;x.fillText(fmt(unit(p,n),2),P+colW*(qs.length-i-0.5),y+6)});
    y+=30;x.beginPath();x.moveTo(P,y);x.lineTo(W-P,y);x.stroke();
  }
  y+=60;x.textAlign="right";x.fillStyle="#172026";x.font=`600 28px ${F}`;
  const notes=[`الأسعار بـ${S.cur} للقطعة الوحدة، وتنزل كل ما زادت الكمية`,num(S.customFee)?`الطباعة بشعاركم أو أسمائكم: +${fmt(num(S.customFee),0)} ${S.cur} للطلب`:"نطبع بشعاركم أو أسماء موظفينكم",`الألوان: ${shopColors().join("، ")||"حسب الطلب"}`,"عربون 50% لتأكيد الطلب، ومدة التنفيذ حسب الكمية"];
  for(const n of notes){x.fillText("• "+n,W-P,y);y+=46}
  x.textAlign="center";if(S.shopLine){x.fillStyle="#172026";x.font=`600 28px ${F}`;x.fillText(S.shopLine,W/2,H-80)}
  x.fillStyle="#9aa6ac";x.font=`400 20px ${F}`;x.fillText(CREDIT+" — انستقرام @incira.ae",W/2,H-34);
  return await new Promise(r=>c.toBlob(r,"image/png"));
}
$("corpBtn").onclick=()=>{if(!allowed("view.finance","مشاركة عرض الشركات"))return;if(!globalThis.CatalogPricing){toast("أعد فتح التطبيق لتحميل وحدة التسعير");return}if(!prods.length){toast("احفظ منتجاتك أول");return}shopGate(async()=>{if(!canFin("view.finance"))return;try{shareBlob(await corpBlob(),`corporate-offer-${today()}.png`)}catch(e){toast("ما قدرت أسوي العرض")}})};

/* social content: "how much does it really cost to print X?" */
async function contentBlob(){
  try{await Promise.all([400,600,700].map(w=>document.fonts.load(`${w} 20px "Plex Ar"`,"عرض")))}catch(e){}
  const R=quoteState().R, item=((draft.parts.find(p=>p.name.trim())||{}).name||draft.name.trim()||"قطعة").replace(/«.*?»/g,"").trim();
  const nParts=R.parts.filter(p=>p[1]>0.005).length;
  const W=1080,H=Math.max(1350,420+nParts*104+20+150+260),F='"Plex Ar", system-ui, sans-serif',P=80;
  const c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");x.direction="rtl";
  x.fillStyle="#1f2a31";x.fillRect(0,0,W,H);
  x.textAlign="right";x.fillStyle="#ff8a45";x.font=`600 34px ${F}`;x.fillText("كم تكلفة طباعة",W-P,150);
  x.fillStyle="#fff";x.font=`700 78px ${F}`;x.fillText(`${item.slice(0,22)}؟`,W-P,250);
  x.fillStyle="#9fb0b8";x.font=`400 30px ${F}`;x.direction="ltr";x.textAlign="right";x.fillText(`${fmt(R.w,0)} g  ·  ${hm(R.h)}  ·  ${R.q} pcs`,W-P,310);x.direction="rtl";
  const parts=R.parts.filter(p=>p[1]>0.005), mx=Math.max(...parts.map(p=>p[1]),1), cols=["#ff6a13","#2fa6a0","#f2b630","#8a949a","#5a8de0","#a06ad8","#e05a6a"];
  let y=420;
  parts.forEach(([n,v])=>{const i=R.parts.findIndex(p=>p[0]===n);
    x.textAlign="right";x.fillStyle="#eef2f4";x.font=`600 34px ${F}`;x.fillText(n,W-P,y);
    x.textAlign="left";x.fillStyle="#fff";x.font=`700 34px ${F}`;x.fillText(`${fmt(v,2)}`,P,y);
    const bw=(W-2*P)*v/mx;x.fillStyle="#2b3a43";roundRect(x,P,y+18,W-2*P,18,9);x.fill();x.fillStyle=cols[i%cols.length];roundRect(x,W-P-bw,y+18,Math.max(18,bw),18,9);x.fill();
    y+=104});
  y+=20;x.fillStyle="#2b3a43";roundRect(x,P,y,W-2*P,150,28);x.fill();
  x.textAlign="right";x.fillStyle="#9fb0b8";x.font=`400 30px ${F}`;x.fillText("التكلفة الحقيقية",W-P-36,y+64);x.fillText("سعره",W-P-36,y+116);
  x.textAlign="left";x.fillStyle="#fff";x.font=`700 42px ${F}`;x.fillText(`${fmt(R.totalCost,2)} ${R.cur}`,P+36,y+66);x.fillStyle="#ff8a45";x.fillText(`${fmt(R.total,0)} ${R.cur}`,P+36,y+120);
  x.textAlign="center";x.fillStyle="#9fb0b8";x.font=`400 26px ${F}`;x.fillText("الطباعة الثلاثية مو بس بلاستيك: كهرباء، وقت، فشل، وتشطيب يدوي",W/2,H-150);
  x.fillStyle="#fff";x.font=`600 30px ${F}`;x.fillText(S.shopName||"",W/2,H-96);
  x.fillStyle="#6f7f87";x.font=`400 22px ${F}`;x.fillText("انحسبت بـ "+CREDIT+" — @incira.ae",W/2,H-50);
  return await new Promise(r=>c.toBlob(r,"image/png"));
}
$("content").onclick=async()=>{if(!allowed("view.calc","صورة المحتوى"))return;if(!draft.parts.some(p=>num(p.w)>0)){toast("احسب قطعة أول");return}try{shareBlob(await contentBlob(),`content-${today()}.png`)}catch(e){toast("ما قدرت أسوي الصورة")}};

/* ============ home ============ */
function renderHome(){
  const now=new Date(), h=now.getHours();
  $("homeDate").textContent=now.toLocaleDateString("ar-AE-u-nu-latn",{weekday:"long",day:"numeric",month:"long"});
  $("homeHello").textContent=(h<12?"صباح الخير":"مساء الخير")+(S.shopName?" · "+S.shopName:"")+" 👋";
  const rb=$("resumeBtn");
  if(canFin("view.calc")&&hasContent(draft)){const q=quoteState(),R=q.R;rb.hidden=false;rb.innerHTML=`<small>${draft.editId?"كمّل تعديل":"كمّل الطلب"}</small><b>${esc(draft.name.trim()||"طلب بدون اسم")}</b><span class="num">${esc(hasPricingInput(draft)||q.preserved?quoteMoney(R,R.total):"بيانات التسعير ناقصة")}</span>`}else rb.hidden=true;
  // onboarding
  const steps=[[!!S.shopName,"اكتب اسم محلك وحط شعارك","#settings"],[spools.length>0,"سجّل البكرات اللي عندك","#stock"],[jobs.length>0,"احسب أول طلب واحفظه","#calc"]];
  $("onboard").hidden=steps.every(s=>s[0]);
  $("onSteps").innerHTML=steps.map(([ok,t,href])=>`<li class="${ok?"ok":""}"><a href="${href}">${t}</a></li>`).join("");
  const hic=$("homeInvCount"),hInvCard=$("homeInvCard"),showInv=canFin("view.invoices");
  if(hInvCard)hInvCard.hidden=!showInv;
  if(hic)hic.textContent=showInv?(invs.length?`${invs.filter(d=>d.kind==="inv").length} فاتورة · ${invs.filter(d=>d.kind==="rcp").length} سند`:"ما فيه فواتير بعد — تصدر من بطاقة أي طلب."):"";
  // buy alerts
  const auto=shopAuto();
  $("homeAlerts").hidden=!auto.length;
  $("homeBuy").innerHTML=auto.slice(0,4).map(a=>`<div class="hrow${a.urgent?" urgent":""}"><b>${esc(a.mat)}</b><span>${esc(a.why[0])}</span><button type="button" class="btn2 sm" data-buy="${esc(a.mat)}" data-n="${a.n}">اشتريت</button></div>`).join("");
  // deliveries
  const open=jobs.filter(isOpen);
  const soon=sortOpen(open.filter(j=>j.due&&daysTo(j.due)<=2));
  $("homeToday").innerHTML=soon.length?soon.map(j=>`<div class="hrow" data-id="${esc(j.id)}"><b>${esc(j.name)}</b>${dueChip(j)}${canFin("view.calc")||canFin("view.finance")?`<span class="num">${esc(fmt(j.R.total,0))}</span>`:""}${NEXT[j.st]?`<button type="button" class="btn2 sm" data-act="next">${NEXT[j.st][1]}</button>`:""}</div>`).join(""):`<p class="note good">ما فيه تسليمات خلال يومين 👌${open.length?` · عندك ${open.length} طلب مفتوح`:""}</p>`;
  const svcDue=ownerServiceRows().filter(r=>r.due&&!["done","cancel"].includes(ownerSvcStatus(r))&&daysTo(r.due)<=2);
  if(svcDue.length){if(!soon.length)$("homeToday").innerHTML="";$("homeToday").innerHTML+=svcDue.map(r=>`<div class="hrow"><b>${esc(r.name)}</b><span>${esc(r.due)} · ${esc(SVC_TYPES[r.type]||"خدمة")}</span><a class="lnk" href="#orders">الطلبات</a></div>`).join("")}
  const pr=jobs.filter(j=>j.st==="printing");
  $("homePrintCard").hidden=!pr.length;
  $("homePrinting").innerHTML=pr.map(j=>`<div class="hrow" data-id="${esc(j.id)}"><b>${esc(j.name)}</b><span class="num">${esc(hm(j.R.h))}</span><button type="button" class="btn2 sm" data-act="next">جاهز</button></div>`).join("");
  // month
  const mo=today().slice(0,7);
  const bk=backupReminder({jobs,spools,exps,invs,serviceDrafts:pro&&pro.serviceDrafts,ownerOps:pro&&pro.ownerOps,lastBackup:S.lastBackup,now:Date.now()}), ago=bk.ago;
  $("backupCard").hidden=!bk.show||!canFin("export.backup");
  $("backupMsg").textContent=ago==null?"ما خذت نسخة احتياطية أبد. بياناتك موجودة في هالجوال بس، فلو ضاع أو تغيّر تروح كلها.":`آخر نسخة احتياطية قبل ${ago} يوم. خذ وحدة جديدة واحفظها في الملفات أو أرسلها لنفسك.`;
  const idle=(canFin("view.customers")?customers():[]).filter(c=>c.idle>=60&&c.phone).sort((a,b)=>b.spent-a.spent).slice(0,3);
  $("winCard").hidden=!idle.length;
  $("winList").innerHTML=`<ul class="clist">${idle.map(custRow).join("")}</ul>`;
  renderSeason();renderIdle();renderReviews();
  const fin=canFin("view.finance"), R=fin?repData("month").cur:null;
  $("homeMonth").innerHTML=`<div><small>طلبات مفتوحة</small><b class="num">${open.length+ownerServiceRows().filter(r=>!["cancelled","complete","delivered","aftercare"].includes(PRO.serviceStage(r))).length}</b></div>`+(fin?`<div class="acc"><small>قيمة الطلبات المؤكدة</small><b class="num">${esc(fmt(R.revenue,2))}</b></div><div><small>القبض الموثق هذا الشهر</small><b class="num">${esc(fmt(ownerCash(mo+"-01",today()).receipts,2))}</b></div><div><small>${R.costComplete?"صافي الربح المحسوب":"صافي الربح تقديري"}</small><b class="num">${esc(fmt(R.netProfit,2))}</b></div>`:"");
}
$("startNew").onclick=openSmartOrder;
document.querySelector('.tabbar .fab').addEventListener("click",e=>{if(canFin("view.calc")){e.preventDefault();openSmartOrder()}});
$("winList").addEventListener("click",onCustClick);
$("winAll").addEventListener("click",()=>{cFilter="idle";setTimeout(()=>{document.querySelectorAll("#cChips button").forEach(x=>x.setAttribute("aria-pressed",x.dataset.c==="idle"));$("custCard").open=true;renderCustomers();$("custCard").scrollIntoView({block:"start"})},60)});
$("backupNow").onclick=()=>$("expJson").click();
$("resumeBtn").onclick=()=>{location.hash="calc"};
$("homeBuy").addEventListener("click",e=>{const b=e.target.closest("button[data-buy]");if(b)buySheet(b.dataset.buy,+b.dataset.n)});
$("homeToday").addEventListener("click",onJobClick);
$("homePrinting").addEventListener("click",onJobClick);

function renderBadges(){
  const open=jobs.filter(isOpen), late=open.some(j=>j.due&&daysTo(j.due)<0);
  const sv=ownerServiceRows().filter(r=>!["done","cancel"].includes(ownerSvcStatus(r)));
  const bo=$("bOrders");bo.textContent=open.length+sv.length;bo.hidden=!(open.length+sv.length);bo.classList.toggle("warn",late);
  const n=shopAuto().length+shop.filter(s=>!s.done).length, bs=$("bStock");bs.textContent=n;bs.hidden=!n;
}
function refreshAll(){renderJobs();renderStock();renderHome();renderNeed();renderBadges();renderFailHint();renderOL();if(typeof renderPro==="function")renderPro();renderInbox();renderPrintInbox()}
/* ---------- V8.7 «الوارد»: website and WhatsApp orders in one place ----------
   Orders arrive from the orders Worker (read-only sync) as web-pending
   service records with the same reference as the site. A 3D-print request
   becomes a real print order through the calculator; the inbox then hides it
   because a print order carries the same reference (webId). */
function inboxRows(){
  if(roleBlocksView("calc"))return [];
  const linked=new Set(jobs.map(j=>j&&j.webId).filter(Boolean));
  return (Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[]).filter(x=>x.user===pro.cur&&x.status==="web-pending"&&!linked.has(x.webId)).sort((a,b)=>(b.created||0)-(a.created||0));
}
// V8.9.0: the full website inbox — every web-pending order, newest first,
// with quick actions on the card itself (WhatsApp / price / delete) so
// triage never needs to open the order first.
function webCountryLabel(x){
  const cc=(x.meta&&x.meta.country)||x.country||"";
  if(!cc)return "";
  return ({AE:"الإمارات",SA:"السعودية",KW:"الكويت",QA:"قطر",BH:"البحرين",OM:"عُمان"})[cc]||cc;
}
function relTime(ts){
  if(!ts)return "";
  const s=Math.max(0,Math.floor((Date.now()-ts)/1000));
  if(s<60)return "الآن";
  const m=Math.floor(s/60);if(m<60)return "منذ "+m+" دقيقة";
  const h=Math.floor(m/60);if(h<24)return "منذ "+h+" ساعة";
  const d=Math.floor(h/24);if(d<30)return "منذ "+d+" يوم";
  return new Date(ts).toLocaleDateString("ar-AE");
}
function openWebInbox(){
  if(storageBlocked||roleBlocksView("calc"))return;
  const rows=inboxRows();
  const tools='<div class="btnrow"><button type="button" class="btn2" data-inbox-import>استيراد طلبات الموقع</button><button type="button" class="btn2" data-inbox-sync>مزامنة طلبات الموقع</button></div>';
  sheet("وارد الموقع",tools+(rows.length?rows.map(x=>{
    const stage=PRO.serviceStage(x);
    return '<div class="note"><b>'+esc(x.name)+'</b> · '+esc(SVC_TYPES[x.type]||"طلب موقع")+'<p>'+(webCountryLabel(x)?esc(webCountryLabel(x))+" · ":"")+esc(x.phone||"")+(x.created?' · '+esc(relTime(x.created)):"")+'</p><p>'+esc(stage==="new"?"جديد":(PRO.SERVICE_STAGES[stage]||"بانتظار تسعير"))+' · مرجع '+esc(String(x.webId||x.id).slice(0,8))+'</p><div class="btnrow">'+webWhatsAppHtml(x,"واتساب")+'<button type="button" class="btn2 pri2" data-inbox-quote="'+esc(x.id)+'">تسعير</button>'+svcRemoveActions(x)+'</div></div>';
  }).join(""):'<p>ما فيه طلبات موقع جديدة.</p>'),body=>{
    body.addEventListener("click",e=>{
      const imp=e.target.closest("[data-inbox-import]");if(imp){openWebRequestImport();return}
      const syn=e.target.closest("[data-inbox-sync]");if(syn){openWebSync();return}
      const wa=e.target.closest("[data-smart-wa]");if(wa){openSmartWA("service",wa.dataset.smartWa,openWebInbox);return}
      const q=e.target.closest("[data-inbox-quote]");if(q){openWebQuote(q.dataset.inboxQuote);return}
      const del=e.target.closest("[data-svc-del]");if(del){openServiceDelete(del.dataset.svcDel);return}
      const cancel=e.target.closest("[data-svc-cancel]");if(cancel){openServiceCancel(cancel.dataset.svcCancel);return}
    });
  });
}
function renderInbox(){
  const card=$("inboxCard");if(!card)return;
  const rows=inboxRows(),canSync=canSyncWebOrders();
  card.hidden=!rows.length&&!canSync;
  if(card.hidden)return;
  $("inboxCount").hidden=!rows.length;$("inboxCount").textContent=String(rows.length);
  const ab=$("inboxAll");if(ab)ab.hidden=!rows.length;
  const cfg=webSyncConfig();
  const pb=$("inboxPush");if(pb){pb.hidden=!pushSupported();pb.textContent=pushOn()?"إيقاف الإشعارات":"تفعيل الإشعارات"}
  $("inboxSum").textContent=webSyncHasToken()||webSyncRemembered(pro.cur)||webSyncDeviceToken()?(cfg.lastOkAt?"آخر مزامنة "+new Date(cfg.lastOkAt).toLocaleTimeString("ar-AE",{hour:"2-digit",minute:"2-digit"}):"المزامنة جاهزة"):"المزامنة تحتاج دخول «أجهزتي» أو مفتاح القراءة";
  $("inboxList").innerHTML=rows.length?rows.slice(0,8).map(x=>'<li><button type="button" class="linkrow" data-inbox="'+esc(x.id)+'"><b>'+esc(x.name)+'</b> · '+esc(SVC_TYPES[x.type]||"طلب")+' · '+(num(x.price)>0?'<span class="num">'+esc(fmt(x.price,2))+'</span> '+esc(S.cur):'بانتظار التسعير')+'<br><small class="note0">مرجع '+esc(String(x.webId||x.id).slice(0,8))+(x.due?' · '+esc(x.due):'')+'</small></button></li>').join(""):'<li class="note0">ما فيه طلبات جديدة.</li>';
}
/* BEGIN PRINT INBOX — completed SimplyPrint jobs, owner confirms one link.
   Only the existing device credential is sent. No provider key on the app,
   no local stock writes: the Worker owns the atomic ledger transaction. */
const PRINT_INBOX_ERRORS={
  "order-state":"الطلب لازم يكون مؤكّد أو قيد التصميم أو الإنتاج، وغير مربوط بطبعة سابقة.",
  "spool-or-weight":"عيّن نفس البكرة للقطع واكتب الأوزان أولاً.",
  "multicolor-or-usage":"بيانات الاستهلاك ناقصة أو متعددة البكرات؛ ما خصمنا شيئاً.",
  "spool-data":"راجع بيانات البكرة.",
  "density-or-usage":"الغرامات غير صالحة أو تحتاج كثافة وقطر معتمدين.",
  "prior-movement":"فيه حركة سابقة تحتاج مصالحة يدوية.",
  "prior-deduction":"الخصم السابق ما يطابق سجله؛ ما خصمنا مرة ثانية.",
  "shortage-or-capacity":"المخزون غير كافٍ أو نتيجة المصالحة تتجاوز سعة البكرة.",
  "snapshot-changed":"بيانات استهلاك الطبعة تغيّرت؛ حدّث الوارد وراجعها.",
  "stale":"الطلب أو البكرة تغيّر. حدّث الوارد وراجع الاختيار.",
  "ledger-conflict-or-paused":"الدفتر موقوف أو السجل تغيّر؛ ما تم أي خصم.",
  "already-linked":"الطبعة مربوطة بطلب آخر.",
  "disabled":"ربط الطابعة غير مفعّل."
};
function printInboxAllowed(){return curRole()==="owner"&&!storageBlocked&&!!proDeviceToken()}
function printInboxOrders(){return jobs.filter(j=>["confirmed","design","printing"].includes(j.st)&&!j.printSync)}
function renderPrintInbox(){
  const card=$("printInboxCard");if(card){card.hidden=curRole()!=="owner";$("printInboxOpen").disabled=storageBlocked}
}
function printInboxSlotText(x){
  return typeof x.grams==="number"&&x.grams>0?esc(gtxt(x.grams)):(typeof x.mm==="number"?esc(fmt(x.mm,0))+" مم":"الاستهلاك غير متاح");
}
async function openPrintInbox(before=0){
  if(!printInboxAllowed()){toast("ادخل من «أجهزتي» لفتح وارد طبعات");return}
  const token=proDeviceToken(),profile=pro.cur;
  let live=true,busy=false;
  sheet("وارد طبعات",'<p class="note">أحمّل الطبعات المكتملة…</p>',body=>{
    const valid=()=>live&&printInboxAllowed()&&pro.cur===profile&&proDeviceToken()===token;
    const load=async()=>{
      const r=await proDeviceCall("/pro/print-inbox"+(before?"?before="+before:""),{token});
      if(!valid())return;
      if(!r.ok){body.innerHTML='<p class="note bad">تعذر جلب الطبعات. بياناتك الحالية ما تغيّرت.</p><button type="button" class="btn2" data-print-refresh>حاول ثانية</button>';return}
      if(!r.data.enabled){body.innerHTML='<p class="note">خدمة وارد الطبعات غير مفعّلة في الخادم.</p>';return}
      const rows=Array.isArray(r.data.jobs)?r.data.jobs:[],options=printInboxOrders().map(j=>'<option value="'+esc(j.id)+'">'+esc(j.name)+' · '+esc(STATUS[j.st]||j.st)+(ordLabel(j)?' · '+esc(ordLabel(j)):'')+'</option>').join("");
      const last=r.data.lastComplete?new Date(r.data.lastComplete*1000).toLocaleString("ar-AE"):"لم تكتمل أول مزامنة";
      body.innerHTML='<p class="note">'+(r.data.error?"تعذرت آخر محاولة سحب — الطبعات المحفوظة ما ضاعت. ":"")+'آخر سحب مكتمل: '+esc(last)+'</p><p class="note">اختَر الطلب إذا كانت هذه الطبعة تكمل كل قطعه. سيُخصم الاستهلاك من البكرة المعيّنة أو يُسوّى الخصم السابق، ويصبح الطلب جاهزاً. إذا لم تتطابق البيانات لن يتغير شيء.</p><button type="button" class="btn2" data-print-refresh>تحديث الوارد</button>'+
        (rows.length?rows.map(x=>'<div class="note" data-print-row="'+esc(x.id)+'" data-print-hash="'+esc(x.snapshotHash||'')+'"><b data-noi18n>'+esc(x.filename||"طبعة")+'</b><p>'+esc(new Date(x.ended*1000).toLocaleString("ar-AE"))+' · '+printInboxSlotText(x)+'</p>'+
          (x.applied?'<p class="good">تم الربط والخصم · '+esc(x.orderId)+'</p>':
          '<div class="in"><select aria-label="الطلب المرتبط" data-print-order><option value="">اختَر الطلب</option>'+options+'</select></div><button type="button" class="btn2 pri2" data-print-apply'+(!options?' disabled':'')+'>ربط وخصم</button><p class="note bad" data-print-error hidden role="alert"></p>')+'</div>').join(""):'<p>لا توجد طبعات مكتملة.</p>')+
        (r.data.more&&Number.isSafeInteger(r.data.next)?'<button type="button" class="btn2" data-print-next="'+r.data.next+'">طبعات أقدم</button>':"")+(before?'<button type="button" class="btn2" data-print-latest>أحدث الطبعات</button>':"");
    };
    body.addEventListener("click",async e=>{
      if(!valid()||busy)return;
      if(e.target.closest("[data-print-refresh]")){await load();return}
      const next=e.target.closest("[data-print-next]");if(next){openPrintInbox(Number(next.dataset.printNext));return}
      if(e.target.closest("[data-print-latest]")){openPrintInbox();return}
      const b=e.target.closest("[data-print-apply]");if(!b)return;
      const row=b.closest("[data-print-row]"),select=row.querySelector("[data-print-order]"),err=row.querySelector("[data-print-error]"),id=select.value;
      const message=t=>{if(valid()){err.textContent=t;err.hidden=false}};
      const initial=jobs.find(j=>j.id===id),sid=initial?.d?.parts?.[0]?.spool,initialSpool=spools.find(s=>s.id===sid);
      if(!initial){message("اختَر الطلب أولاً.");return}
      if(!initialSpool){message("عيّن البكرة في الطلب أولاً.");return}
      if(!ledgerActive()){message("فعّل الدفتر الواحد وزامنه قبل الربط.");return}
      const fingerprint=JSON.stringify([initial,initialSpool]);
      busy=true;b.disabled=true;select.disabled=true;err.hidden=true;
      try{
        // Do not link while local data is unsaved, another push is pending,
        // or the selection changed under the owner's hand.
        const sync=await ledgerSync();
        if(!valid())return;
        if(!sync.ok||ledgerStoreFailed||ledger.paused||LG.openConflicts(ledger)||sync.refused||sync.held||sync.again){message("راجع مزامنة الدفتر والتعارضات أولاً.");return}
        const current=jobs.find(j=>j.id===id),sp=spools.find(s=>s.id===sid);
        const pending=LG.diff(JSON.parse(JSON.stringify(ledger)),ledgerCols);
        if(JSON.stringify([current,sp])!==fingerprint||pending.ops.length||pending.held.length||pending.stopped||LG.hashOf(current)!==ledger.sh.job?.[id]||LG.hashOf(sp)!==ledger.sh.spool?.[sid]){message("تغيّرت البيانات بعد المزامنة؛ حدّث الوارد وراجع الطلب.");return}
        const jobVersion=ledger.ver.job?.[id],spoolVersion=ledger.ver.spool?.[sid];
        if(!Number.isSafeInteger(jobVersion)||jobVersion<1||!Number.isSafeInteger(spoolVersion)||spoolVersion<1){message("الطلب أو البكرة ما وصلوا للدفتر بعد.");return}
        if(!valid()||!row.isConnected||!ledgerActive())return;
        const result=await proDeviceCall("/pro/print-inbox/apply",{method:"POST",token,body:{uid:row.dataset.printRow,snapshotHash:row.dataset.printHash,orderId:id,spoolId:sid,jobVersion,spoolVersion}});
        if(!valid())return;
        if(!result.ok){message(PRINT_INBOX_ERRORS[result.data.error]||"تعذر تأكيد الربط؛ حدّث الوارد للتأكد قبل إعادة المحاولة.");return}
        // The server committed the job, spool and movement together.
        // Even if local sync now fails, refreshing/retrying cannot charge twice.
        const after=await ledgerSync();
        if(!valid())return;
        toast(after.ok&&!ledgerStoreFailed?"تم ربط الطبعة وخصمها ✓":"تم الربط في الخادم؛ زامن الدفتر لتحديث جهازك.");
        await load();
      }catch{message("تعذر تأكيد الربط؛ حدّث الوارد قبل المحاولة مرة ثانية.")}
      finally{busy=false;if(valid()){b.disabled=false;select.disabled=false}}
    });
    load().catch(()=>{if(valid())body.textContent="تعذر تحميل وارد الطبعات."});
    return ()=>{live=false};
  });
}
/* END PRINT INBOX */

function openInboxOrder(ref,retried){
  const rec=(pro.serviceDrafts||[]).find(x=>x.user===pro.cur&&(x.id===ref||x.webId===ref));
  // A notification can arrive before the order is synced: sync once, then open it.
  if(!rec){if(!retried&&canSyncWebOrders()&&restoreWebSyncKey()){autoSyncInbox(false).then(()=>openInboxOrder(ref,true));return}toast("ما لقيت الطلب — جرّب المزامنة");return}
  const job=rec.webId&&jobs.find(j=>j.webId===rec.webId);
  if(job){location.hash="orders";return}
  if(rec.status==="web-pending")openWebQuote(rec.id);else openServiceOrderSummary(rec.id);
}
function openPrintFromWeb(id){
  if(storageBlocked||roleBlocksView("calc"))return;
  const rec=(pro.serviceDrafts||[]).find(x=>x.id===id&&x.user===pro.cur&&x.status==="web-pending");
  if(!rec)return;
  const prev=clone(draft),candidate={...newDraft(),name:rec.name,phone:rec.phone||"",due:rec.due||"",webId:rec.webId||""};
  const q=rec.meta&&Number.isInteger(rec.meta.quantity)?rec.meta.quantity:0;
  if(q&&candidate.parts&&candidate.parts[0])candidate.parts[0].qty=q;
  try{persistEntries([[K.draft,candidate]])}catch(e){toast("تعذر فتح الحاسبة");return}
  draft=candidate;closeSheet();fillTop();renderParts();recalc();location.hash="calc";
  toast("كمّل الوزن والوقت واحفظ — الطلب ينربط بنفس المرجع");
  if(hasContent(prev)&&!prev.editId)toast("بديت طلب جديد","رجّع السابق",()=>{try{persistEntries([[K.draft,prev]])}catch(e){return}draft=prev;fillTop();renderParts();recalc()});
}
let inboxSyncing=false,inboxRejectedShown=false;
async function autoSyncInbox(manual){
  if(inboxSyncing||storageBlocked)return;
  if(!restoreWebSyncKey()){if(manual)openWebSync();return}
  inboxSyncing=true;let res;
  try{res=await syncWebOrders((u,o)=>fetch(u,o))}catch(e){res={ok:false,reason:"connection"}}
  let shopRes=null;
  if(res&&res.ok){try{shopRes=await syncShopifyOrders((u,o)=>fetch(u,o))}catch(e){shopRes=null}}
  inboxSyncing=false;
  if(res.ok){inboxRejectedShown=false;const addedTotal=res.added+(shopRes&&shopRes.ok?shopRes.added:0),shopChanged=shopRes&&shopRes.ok?shopRes.changed||0:0,shopReview=shopRes&&shopRes.ok?shopRes.review||0:0;if(shopChanged&&!addedTotal){refreshAll();toast(shopChanged+" طلب تغيّر في Shopify بعد السحب"+(shopReview?" · "+shopReview+" يحتاج مراجعتك":""),"افتح",()=>{location.hash="home"});return}if(addedTotal){if(shopChanged)setTimeout(()=>toast(shopChanged+" طلب تغيّر في Shopify بعد السحب"+(shopReview?" · "+shopReview+" يحتاج مراجعتك":"")),3500);refreshAll();toast("وصل "+addedTotal+" طلب جديد في «الوارد»","افتح",()=>{location.hash="home"})}else{renderInbox();if(manual)toast("لا توجد طلبات جديدة")}return}
  if((res.reason==="device"||res.reason==="unsupported")&&!inboxRejectedShown){inboxRejectedShown=true;toast(WEB_SYNC_DEVICE_MSG[res.reason]);renderInbox();return}
  if((res.reason==="unauthorized"||res.reason==="expired")&&!inboxRejectedShown){inboxRejectedShown=true;toast(res.reason==="expired"?"انتهت صلاحية مفتاح القراءة — أدخله من جديد":"مفتاح القراءة غير مقبول — أدخله من جديد");renderInbox();return}
  if(manual)toast("تعذر الاتصال — جرّب بعد شوي");
}

/* ============ settings ============ */
function fillSettings(){
  for(const k of IN_IDS)$(k).value=S[k];
  $("shopSub").textContent=S.shopName||"طباعة ثلاثية الأبعاد";
  renderLogo();if(typeof renderStamp==="function")renderStamp();renderMats();renderPrinters();renderProds();renderFailHint();renderLastBk();renderOL();
}
for(const k of IN_IDS)$(k).addEventListener("input",()=>{
  if(k==="cur"&&$(k).value!==S.cur&&(jobs.length||invs.length||exps.length||(pro.serviceDrafts||[]).length)){ $(k).value=S.cur;toast("لا يمكن تغيير العملة مع وجود سجلات مالية.");return; }
  S[k]=$(k).value;writeLS(K.set,S);
  if(k==="cur"){renderMats();refreshAll()}
  if(k==="shopName")$("shopSub").textContent=S.shopName||"طباعة ثلاثية الأبعاد";
  if(k==="flow")renderParts();
  if(k==="fail")renderFailHint();
  recalc();renderProds();renderOL();
  if(["targetPH","minOrder","rushPct","rushDays","q1","d1","q2","d2","q3","d3"].includes(k)){renderJobs();renderHome()}
});
function renderFailHint(){
  const {fail,used}=usage(60);
  if(used+fail<300){$("failHint").innerHTML="";return}
  const real=fail/(used+fail)*100;
  if(Math.abs(real-num(S.fail))<1){$("failHint").innerHTML=`<p class="note good">نسبة الفشل مطابقة لطباعتك الفعلية ✓</p>`;return}
  $("failHint").innerHTML=`<p class="note">نسبة فشلك الحقيقية آخر شهرين <b class="num">${esc(fmt(real,1))}%</b> <button type="button" class="lnk sm" id="useReal">استخدمها</button></p>`;
  $("useReal").onclick=()=>{S.fail=String(+real.toFixed(1));$("fail").value=S.fail;writeLS(K.set,S);recalc();renderFailHint();toast("تحدّثت نسبة الفشل")};
}
function trimBox(img){ // cut empty margins (transparent or same as the corner colour)
  const s=Math.min(1,800/Math.max(img.width,img.height)),w=Math.max(1,Math.round(img.width*s)),h=Math.max(1,Math.round(img.height*s));
  const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.drawImage(img,0,0,w,h);
  let D;try{D=x.getImageData(0,0,w,h).data}catch(e){return {x:0,y:0,w:img.width,h:img.height}}
  const bg=[D[0],D[1],D[2],D[3]],empty=i=>D[i+3]<16||(bg[3]>200&&Math.abs(D[i]-bg[0])+Math.abs(D[i+1]-bg[1])+Math.abs(D[i+2]-bg[2])<36);
  const rc=new Array(h).fill(0),cc=new Array(w).fill(0);
  for(let y=0;y<h;y++)for(let X=0;X<w;X++)if(!empty((y*w+X)*4)){rc[y]++;cc[X]++}
  const tot=rc.reduce((a,b)=>a+b,0),lim=tot*0.002; // ignore stray specks
  const edge=(a,from)=>{let acc=0;for(let i=0;i<a.length;i++){const k=from?i:a.length-1-i;acc+=a[k];if(acc>lim)return k}return -1};
  let y0=edge(rc,1),y1=edge(rc,0),x0=edge(cc,1),x1=edge(cc,0);
  if(!tot||x1<x0||y1<y0)return {x:0,y:0,w:img.width,h:img.height};
  const p=Math.round(Math.max(x1-x0,y1-y0)*0.04);x0=Math.max(0,x0-p);y0=Math.max(0,y0-p);x1=Math.min(w-1,x1+p);y1=Math.min(h-1,y1+p);
  return {x:x0/s,y:y0/s,w:(x1-x0+1)/s,h:(y1-y0+1)/s};
}
function logoTint(img){ // most saturated colour of the logo → soft header tint
  if(!img)return null;const c=document.createElement("canvas");c.width=c.height=64;const x=c.getContext("2d");x.drawImage(img,0,0,64,64);
  let D;try{D=x.getImageData(0,0,64,64).data}catch(e){return null}
  const B=Array.from({length:12},()=>[0,0,0,0]);
  for(let i=0;i<D.length;i+=4){if(D[i+3]<200)continue;const r=D[i],g=D[i+1],b=D[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),sat=mx-mn;if(sat<60||mx<150)continue;
    let hu=mx===r?(g-b)/sat:mx===g?2+(b-r)/sat:4+(r-g)/sat;hu=((hu*60)+360)%360;const k=B[Math.floor(hu/30)%12];k[0]+=r;k[1]+=g;k[2]+=b;k[3]++}
  const top=B.reduce((a,c)=>c[3]>a[3]?c:a,[0,0,0,0]);
  return top[3]>8?[top[0]/top[3],top[1]/top[3],top[2]/top[3]]:null;
}
function logoInk(img){ // darkest coloured pixel of the logo → invoice ink colour
  if(!img)return null;const c=document.createElement("canvas");c.width=c.height=64;const x=c.getContext("2d");x.drawImage(img,0,0,64,64);
  let D;try{D=x.getImageData(0,0,64,64).data}catch(e){return null}
  let best=null,bl=1e9;
  for(let i=0;i<D.length;i+=4){if(D[i+3]<200)continue;const r=D[i],g=D[i+1],b=D[i+2],l=.3*r+.59*g+.11*b;if(l<bl&&l<140&&Math.max(r,g,b)-Math.min(r,g,b)>18){bl=l;best=[r,g,b]}}
  return best;
}
function renderLogo(){const b=$("logoBox");b.innerHTML=logo?`<img alt="الشعار">`:"<span>بدون شعار</span>";if(logo)b.querySelector("img").src=logo;$("logoDel").hidden=!logo}
$("logoFile").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value="";if(!f)return;
  const img=await loadImg(URL.createObjectURL(f));if(!img){toast("الصورة ما انفتحت");return}
  const b=trimBox(img),s=Math.min(1,600/Math.max(b.w,b.h)),c=document.createElement("canvas");c.width=Math.round(b.w*s);c.height=Math.round(b.h*s);
  c.getContext("2d").drawImage(img,b.x,b.y,b.w,b.h,0,0,c.width,c.height);logo=c.toDataURL("image/png");writeLS(K.logo,logo);renderLogo();toast("انحفظ الشعار");
});
$("logoDel").onclick=()=>{const prev=logo;logo="";writeLS(K.logo,"");renderLogo();toast("انشال الشعار","تراجع",()=>{logo=prev;writeLS(K.logo,logo);renderLogo()})};
// V8.7.4 official shop stamp (his own image file, scaled only): kept on this device in the settings.
function renderStamp(){const b=$("stampBox");if(!b)return;const v=typeof S.stamp==="string"&&S.stamp.startsWith("data:image/")?S.stamp:"";b.innerHTML=v?`<img alt="الختم">`:"<span>بدون ختم</span>";if(v)b.querySelector("img").src=v;$("stampDel").hidden=!v}
$("stampFile").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value="";if(!f)return;
  const img=await loadImg(URL.createObjectURL(f));if(!img){toast("الصورة ما انفتحت");return}
  const sc=Math.min(1,600/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);
  const cx=c.getContext("2d");if(!cx){toast("ما قدرت أحفظ الختم");return}
  cx.drawImage(img,0,0,c.width,c.height);S.stamp=c.toDataURL("image/png");writeLS(K.set,S);renderStamp();toast("انحفظ الختم");
});
$("stampDel").onclick=()=>{const prev=S.stamp;S.stamp="";writeLS(K.set,S);renderStamp();toast("انشال الختم","تراجع",()=>{S.stamp=prev;writeLS(K.set,S);renderStamp()})};
function renderMats(){
  $("matRows").innerHTML=mats.map((m,i)=>`<tr><td>${esc(m.n)}<small class="num">${esc(m.d)} g/cm³</small></td><td><div class="in"><input type="number" inputmode="decimal" min="0" step="any" data-mi="${i}" data-f="p" value="${esc(m.p)}" aria-label="سعر كيلو ${esc(m.n)}"><span>${esc(S.cur)}</span></div></td><td><div class="in"><input type="number" inputmode="numeric" min="0" step="50" data-mi="${i}" data-f="min" value="${esc(matMin(m))}" aria-label="الحد الأدنى ${esc(m.n)}"><span>g</span></div></td></tr>`).join("");
}
$("matRows").addEventListener("input",e=>{const i=e.target.dataset.mi;if(i==null)return;mats[+i][e.target.dataset.f]=num(e.target.value);writeLS(K.mats,mats);document.querySelectorAll(".part").forEach((el,k)=>partInfo(el,draft.parts[k]));recalc();renderBadges()});
$("matRows").addEventListener("change",()=>refreshAll());
function prodCalc(p){
  const R=compute({...catalogProfile(),parts:[catalogPart(p)]});
  return {...R,total:catalogProductTotal(p,1,false)};
}
const prodPrice=p=>catalogProductTotal(p,1,true);
function renderProds(){
  if(!globalThis.CatalogPricing){$("prodList").textContent="وحدة التسعير غير متاحة حالياً؛ أعد فتح التطبيق بعد التحديث.";$("priceListBtn").hidden=true;return}
  $("prodList").innerHTML=prods.length?`<ul class="plist static">`+prods.map(p=>{const R=prodCalc(p),pph=R.h>0?(R.total-R.totalCost)/R.h:0;return `<li data-id="${esc(p.id)}">${p.img?`<img class="pthumb" src="${esc(p.img)}" alt="">`:""}<div><b>${esc(p.name)}${p.en?` <small dir="ltr">${esc(p.en)}</small>`:""}${p.stage==="exp"?` <span class="due soon">تجريبي</span>`:""}</b><span>${p.sku?`<span class="num" dir="ltr">${esc(p.sku)}</span> · `:""}${p.occ?esc(p.occ)+" · ":""}${p.type?esc(p.type)+" · ":""}${esc(p.mat)} · <span class="num">${esc(fmt(p.w,0))}g · ${esc(hm(p.h))}</span> · التكلفة <span class="num">${esc(fmt(R.totalCost,1))}</span> · مقترح <span class="num">${esc(fmt(R.total,2))}</span> · سعر الكتالوج <span class="num">${esc(fmt(prodPrice(p),2))}</span></span></div><div class="in pprice"><input type="number" inputmode="decimal" min="0" step="any" data-pp="1" value="${p.price?esc(p.price):""}" placeholder="${esc(fmt(R.total,2))}" aria-label="سعر القائمة لـ ${esc(p.name)}"><span>${esc(S.cur)}</span></div><button type="button" class="delx" data-act="prodMeta">التفاصيل</button><button type="button" class="delx" data-act="rmProd">حذف</button></li>`}).join("")+`</ul><p class="note">سعر القائمة هدف لطلب قطعة واحدة قبل خصومات الكمية؛ يطبق الحد المحسوب والحد الأدنى والتقريب وفق الإعدادات الحالية. الكتالوج يعتمد الطابعة الأساسية وقيم التسعير الافتراضية، وليس الطلب المفتوح.</p>`:`<p class="note">ما فيه منتجات محفوظة للحين.</p>`;
  $("priceListBtn").hidden=!prods.length;
}
$("prodList").addEventListener("input",e=>{if(!e.target.dataset.pp)return;const p=prods.find(x=>x.id===e.target.closest("li").dataset.id);if(!p)return;p.price=num(e.target.value)||"";writeLS(K.prod,prods)});
$("prodList").addEventListener("change",e=>{if(e.target.dataset.pp){renderProds();renderOL()}});
async function priceListBlob(){
  try{await Promise.all([400,600,700].map(w=>document.fonts.load(`${w} 20px "Plex Ar"`,"عرض")))}catch(e){}
  const W=1080,F='"Plex Ar", system-ui, sans-serif',P=72,list=prods.slice().sort((a,b)=>prodPrice(a)-prodPrice(b));
  const H=330+list.length*92+(S.shopLine?50:0)+130;
  const c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");x.direction="rtl";
  x.fillStyle="#fff";x.fillRect(0,0,W,H);x.fillStyle="#1f2a31";x.fillRect(0,0,W,210);
  const lg=await loadImg(logo);let tx=W-P;
  if(lg){const s=120,r=Math.min(s/lg.width,s/lg.height),w=lg.width*r,h=lg.height*r;x.fillStyle="#fff";roundRect(x,W-P-136,45,136,120,22);x.fill();x.drawImage(lg,W-P-136+(136-w)/2,45+(120-h)/2,w,h);tx=W-P-136-28}
  x.textAlign="right";x.fillStyle="#fff";x.font=`700 46px ${F}`;x.fillText(S.shopName||"طباعة ثلاثية الأبعاد",tx,112);
  x.fillStyle="#ff8a45";x.font=`600 30px ${F}`;x.fillText("قائمة الأسعار",tx,160);
  let y=250;x.strokeStyle="#e2e7ea";x.lineWidth=2;
  for(const p of list){
    y+=60;x.textAlign="right";x.fillStyle="#172026";x.font=`600 34px ${F}`;x.fillText(p.name,W-P,y);
    x.fillStyle="#5f6b72";x.font=`400 22px ${F}`;x.fillText(p.mat,W-P,y+28);
    x.textAlign="left";x.fillStyle="#e85a0c";x.font=`700 38px ${F}`;x.fillText(`${fmt(prodPrice(p),2)} ${S.cur}`,P,y+6);
    y+=32;x.beginPath();x.moveTo(P,y+10);x.lineTo(W-P,y+10);x.stroke();
  }
  x.textAlign="center";x.fillStyle="#5f6b72";x.font=`400 24px ${F}`;x.fillText("الأسعار للقطعة الوحدة، وتختلف حسب الحجم والكمية واللون",W/2,H-(S.shopLine?120:80));
  if(S.shopLine){x.fillStyle="#172026";x.font=`600 26px ${F}`;x.fillText(S.shopLine,W/2,H-76)}
  x.fillStyle="#9aa6ac";x.font=`400 20px ${F}`;x.fillText(CREDIT+" — انستقرام @incira.ae",W/2,H-34);
  return await new Promise(r=>c.toBlob(r,"image/png"));
}
$("priceListBtn").onclick=()=>{if(!allowed("view.finance","مشاركة قائمة الأسعار"))return;shopGate(async()=>{if(!canFin("view.finance"))return;try{shareBlob(await priceListBlob(),`price-list-${today()}.png`)}catch(e){toast("ما قدرت أسوي الصورة")}})};
$("prodList").addEventListener("click",e=>{const b=e.target.closest("button[data-act=prodMeta]");if(!b)return;const p=prods.find(x=>x.id===b.closest("li").dataset.id);if(p)prodMetaSheet(p)});
// Small JPEG thumbnail (max 240 px) so a photo costs ~15–25 KB of the device's storage, not megabytes.
async function thumbData(file){
  if(file.size>25*1024*1024)throw new Error("big");
  const url=URL.createObjectURL(file);
  try{const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=url});
    const r=Math.min(1,240/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(im.width*r));c.height=Math.max(1,Math.round(im.height*r));
    const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
    const d=c.toDataURL("image/jpeg",0.72);if(!/^data:image\/jpeg;base64,/.test(d)||d.length>80000)throw new Error("thumb");return d}
  finally{URL.revokeObjectURL(url)}
}
function prodMetaSheet(p){
  const o=(list,v)=>`<option value="">—</option>`+list.map(x=>`<option${x===v?" selected":""}>${esc(x)}</option>`).join("");
  const f=(k,label,ph="",type="text")=>`<div class="full"><label>${label}</label><div class="in"><input name="${k}" type="${type}" value="${esc(p[k]||"")}" placeholder="${esc(ph)}"></div></div>`;
  sheet("تفاصيل المنتج",`<p class="note">«${esc(p.name)}» · ${esc(p.mat)} · <span class="num">${esc(fmt(p.w,0))}g · ${esc(hm(p.h))}</span></p><div class="grid">
    ${f("en","الاسم بالإنجليزي","Keychain")}
    <div><label>SKU</label><div class="in"><input name="sku" type="text" dir="ltr" value="${esc(p.sku||"")}" placeholder="KC-001"></div></div>
    <div><label>الحالة</label><div class="in"><select name="stage"><option value="ready"${p.stage!=="exp"?" selected":""}>جاهز للبيع</option><option value="exp"${p.stage==="exp"?" selected":""}>تجريبي</option></select></div></div>
    <div><label>النوع</label><div class="in"><select name="type">${o(PRO.PTYPES,p.type)}</select></div></div>
    <div><label>المناسبة</label><div class="in"><select name="occ">${o(PRO.OCCASIONS,p.occ)}</select></div></div>
    <div><label>إصدار التصميم</label><div class="in"><input name="ver" type="text" value="${esc(p.ver||"")}" placeholder="v1"></div></div>
    <div><label>المقاسات</label><div class="in"><input name="dims" type="text" value="${esc(p.dims||"")}" placeholder="40×40×4 مم"></div></div>
    ${f("colors","الألوان","أبيض، عنابي")}
    ${f("files","أسماء ملفات التصميم ومكانها","keychain_v2.3mf · Drive/INCIRA")}
    ${f("good","إعدادات طباعة ناجحة","0.2 مم، حشوة 15%، بدون دعامات")}
    ${f("test","نتيجة الطباعة التجريبية","ممتازة، الحلقة تحتاج 0.3 مم أوسع")}
    <div class="full"><label>صورة المنتج</label><div class="filerow">${p.img?`<img class="pthumb" src="${esc(p.img)}" alt="">`:""}<label class="btn2 sm">اختيار صورة<input name="img" type="file" accept="image/*" hidden></label>${p.img?`<button type="button" class="lnk sm" data-o="noimg">إزالة الصورة</button>`:""}</div></div>
    </div><p class="note">الملفات نفسها ما تنحفظ داخل التطبيق (مساحة الجهاز محدودة). اكتب اسم الملف ومكانه حتى ما يضيع، ولا تحذف النسخ القديمة.</p>
    <button type="button" class="btn2 pri2 full" data-o="ok">حفظ</button>`,body=>{
    let img=p.img||"";
    body.querySelector('[name="img"]').addEventListener("change",async e=>{const f=e.target.files&&e.target.files[0];e.target.value="";if(!f)return;
      try{img=await thumbData(f);toast("الصورة جاهزة، اضغط حفظ")}catch(err){toast("ما قدرت أقرأ الصورة")}});
    const noimg=body.querySelector('[data-o="noimg"]');if(noimg)noimg.onclick=()=>{img="";toast("بتنشال الصورة لما تحفظ")};
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const v=k=>body.querySelector(`[name="${k}"]`).value;
      const meta=PRO.cleanProductMeta({en:v("en"),sku:v("sku"),type:v("type"),occ:v("occ"),stage:v("stage"),ver:v("ver"),files:v("files"),dims:v("dims"),colors:v("colors"),good:v("good"),test:v("test")});
      if(PRO.skuTaken(prods,meta.sku,p.id)){toast("الـ SKU مستخدم لمنتج ثاني");return}
      const before=clone(p);
      if(meta.ver&&before.ver&&meta.ver!==before.ver)meta.vers=[...(Array.isArray(p.vers)?p.vers:[]),{ver:before.ver,files:before.files||"",t:Date.now()}].slice(-30);
      if(img)meta.img=img;else delete p.img;
      // persistEntries rolls back on a full device instead of locking the app; photos are optional.
      try{Object.assign(p,meta);persistEntries([[K.prod,prods]])}catch(e){for(const k of Object.keys(p))delete p[k];Object.assign(p,before);if(!storageBlocked)toast("مساحة الجهاز ما تكفي للصورة. التفاصيل الثانية ما انحفظت، جرّب بدون صورة.");return}
      closeSheet();renderProds();toast("انحفظت تفاصيل المنتج");
    };
  });
}
$("prodList").addEventListener("click",e=>{const b=e.target.closest("button[data-act=rmProd]");if(!b)return;const i=prods.findIndex(x=>x.id===b.closest("li").dataset.id);if(i<0)return;const p=prods[i];prods.splice(i,1);writeLS(K.prod,prods);renderProds();toast("انحذف المنتج","تراجع",()=>{prods.splice(i,0,p);writeLS(K.prod,prods);renderProds()})});
function renderPrinters(){
  $("printers").innerHTML=printers.map(p=>`<div class="pr" data-prid="${esc(p.id)}">
    <div class="grid">
      <div class="full"><label>الاسم</label><div class="in"><input data-k="name" type="text" value="${esc(p.name)}"></div></div>
      <div><label>الاستهلاك</label><div class="in"><input data-k="watt" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.watt)}"><span>واط</span></div></div>
      <div><label>سعر الطابعة</label><div class="in"><input data-k="price" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.price)}"><span>${esc(S.cur)}</span></div></div>
      <div><label>العمر المتوقع</label><div class="in"><input data-k="life" type="number" inputmode="decimal" min="1" step="any" value="${esc(p.life)}"><span>ساعة</span></div></div>
      <div><label>الصيانة</label><div class="in"><input data-k="maint" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.maint)}"><span>${esc(S.cur)}/ساعة</span></div></div>
    </div>
    ${printers.length>1?`<button type="button" class="delx" data-act="rmPrinter">حذف الطابعة</button>`:""}
  </div>`).join("");
}
$("printers").addEventListener("input",e=>{
  const box=e.target.closest(".pr");if(!box)return;const p=printers.find(x=>x.id===box.dataset.prid);if(!p)return;
  const k=e.target.dataset.k;if(!k)return;p[k]=k==="name"?e.target.value:num(e.target.value);writeLS(K.prn,printers);
  if(k==="name")fillTop();recalc();
});
$("printers").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act=rmPrinter]");if(!b||printers.length<2)return;
  const i=printers.findIndex(x=>x.id===b.closest(".pr").dataset.prid);if(i<0)return;const p=printers[i];
  printers.splice(i,1);if(draft.printer===p.id)draft.printer=printers[0].id;writeLS(K.prn,printers);saveDraft();renderPrinters();fillTop();recalc();
  toast("انحذفت الطابعة","تراجع",()=>{printers.splice(i,0,p);writeLS(K.prn,printers);renderPrinters();fillTop();recalc()});
});
$("addPrinter").onclick=()=>{const b=printers[0];printers.push({id:uid(),name:`طابعة ${printers.length+1}`,watt:b.watt,price:b.price,life:b.life,maint:b.maint});writeLS(K.prn,printers);renderPrinters();fillTop();toast("انضافت طابعة — اختارها من الحاسبة")};

/* ============ invoices & receipts ============ */
const saveInvs=()=>writeLS(K.inv,invs);
const vatPct=()=>num(S.vat)>0?Math.min(num(S.vat),50):0;
const PAYM=["كاش","تحويل بنكي","بطاقة"];
const docTitle=d=>d.kind==="rcp"?"سند قبض":d.vatPct>0?"فاتورة ضريبية":"فاتورة";
function nextNo(kind){
  const pre=kind==="rcp"?"RCP":(String(S.invPrefix||"").trim().replace(/[^A-Za-z0-9]/g,"").toUpperCase().slice(0,8)||"INV");
  let n=0;for(const d of invs)if(d.kind===kind){const m=String(d.no).match(/(\d+)$/);if(m)n=Math.max(n,+m[1])}
  return `${pre}-${String(n+1).padStart(4,"0")}`;
}
const jobDocs=j=>invs.filter(d=>d.job===j.id);
const activeInv=j=>invs.find(d=>d.job===j.id&&d.kind==="inv"&&!d.void);
const rcpSum=j=>(typeof finDocs==="function"?finDocs():invs).filter(d=>d.job===j.id&&d.kind==="rcp"&&!d.void).reduce((s,d)=>s+d.amt,0);
function invLines(j){
  const R=j.R, adj=(R.adj||[]).filter(a=>Math.abs(a[1])>0.004);
  const base=R.total-adj.reduce((s,a)=>s+a[1],0), parts=(j.d&&j.d.parts)||[];
  let w=R.items.map((it,i)=>{const p=parts[i];if(p&&j.d){try{const v=compute({...j.d,parts:[p]},true).total;if(v>0)return v}catch(e){}}return num(it.w)*num(it.q,1)});
  if(!(w.reduce((a,b)=>a+b,0)>0))w=R.items.map(()=>1);
  const tw=w.reduce((a,b)=>a+b,0);let left=+base.toFixed(2);
  const lines=R.items.map((it,i)=>{const amt=i===R.items.length-1?left:+(base*w[i]/tw).toFixed(2);left=+(left-amt).toFixed(2);return {d:it.name||"قطعة مطبوعة",m:it.mat,q:it.q,amt}});
  return {lines,adj:adj.map(a=>({d:a[0],amt:+a[1].toFixed(2)}))};
}
function issueInv(j,preview=false){
  if(!preview&&typeof ledger!=="undefined"&&ledger?.on)throw Error("online financial transaction required");
  if(storageBlocked)throw new Error("storage blocked");
  j=jobs.find(x=>x.id===j.id);
  if(!j)throw new Error("order unavailable");
  const existing=activeInv(j);if(existing){if(preview&&ledgerFinExcluded()?.doc.has(existing.id))throw Error("financial conflict");return preview?{existing}:existing}
  const {lines,adj}=invLines(j), tot=+j.R.total.toFixed(2), v=vatPct(), vat=v?+(tot-tot/(1+v/100)).toFixed(2):0;
  const d={id:uid(),kind:"inv",no:nextNo("inv"),job:j.id,t:today(),ts:Date.now(),name:j.name,phone:j.phone||"",lines,adj,total:tot,vatPct:v,vat,sub:+(tot-vat).toFixed(2),
    paid:+Math.min(num(j.paid),tot).toFixed(2),cur:j.R.cur,trn:v?String(S.trn||"").trim():"",due:j.due||""};
  if(preview)return {doc:d,order:j};
  const before=clone(invs);
  try{invs.unshift(d);persistEntries([[K.inv,invs]])}
  catch(e){invs=before;throw e}
  return d;
}
function issueRcp(j,amt,method,preview=false){
  if(!preview&&typeof ledger!=="undefined"&&ledger?.on)throw Error("online financial transaction required");
  if(storageBlocked)throw new Error("storage blocked");
  j=jobs.find(x=>x.id===j.id);amt=+Number(amt).toFixed(2);
  if(!j||!Number.isFinite(amt)||!(amt>0)||amt>j.R.total-rcpSum(j)+0.005)throw new Error("invalid receipt");
  if(preview)j=clone(j);
  const before=clone({job:j,invs,draft});
  const prevPaid=num(j.paid);
  const got=rcpSum(j)+amt;if(got>prevPaid)j.paid=+Math.min(got,j.R.total).toFixed(2);
  const paidNow=num(j.paid), tot=+j.R.total.toFixed(2);
  const kindTxt=paidNow>=tot-0.005?(amt>=tot-0.005?"سداد كامل المبلغ":"سداد الباقي"):(got-amt<0.005?"عربون":"دفعة");
  const d={id:uid(),kind:"rcp",no:nextNo("rcp"),job:j.id,t:today(),ts:Date.now(),name:j.name,phone:j.phone||"",amt:+amt.toFixed(2),method,for:kindTxt,total:tot,paid:+paidNow.toFixed(2),applied:+(paidNow-prevPaid).toFixed(2),cur:j.R.cur};
  if(preview){if(j.d)j.d.paid=String(paidNow||"");return {doc:d,order:j}}
  try{
    invs.unshift(d);
    const entries=[[K.inv,invs],[K.jobs,jobs]];
    // An open calculator draft must reflect the same confirmed payment.
    if(j.d)j.d.paid=String(paidNow||"");
    if(draft.editId===j.id){draft.paid=String(paidNow||"");entries.push([K.draft,draft])}
    persistEntries(entries);
  }catch(e){
    for(const k of Object.keys(j))delete j[k];
    Object.assign(j,before.job);invs=before.invs;draft=before.draft;
    throw e;
  }
  return d;
}
/* ----- invoices & receipts for service orders (V8.5): same documents ledger,
   linked by d.svc instead of d.job. Payments update the record's paid exactly
   like job receipts do, so deposit / instalment / remainder always agree. ----- */
const SVC_TYPES={event:"تنسيق مناسبات",invite:"دعوات إلكترونية",gift:"هدايا وتوزيعات",design:"تصميم خاص",print3d:"طباعة ثلاثية الأبعاد",other:"طلب آخر"};
const svcDocs=r=>invs.filter(d=>d.svc===r.id);
const activeSvcInv=r=>invs.find(d=>d.svc===r.id&&d.kind==="inv"&&!d.void);
const svcRcpSum=r=>(typeof finDocs==="function"?finDocs():invs).filter(d=>d.svc===r.id&&d.kind==="rcp"&&!d.void).reduce((s,d)=>s+d.amt,0);
const svcRestOf=r=>Math.max(0,num(r.price)-num(r.paid));
const svcById=id=>(Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[]).find(x=>x.id===id);
const svcRecord=id=>(Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[]).find(x=>x.id===id&&(x.user===pro.cur||(curRole()==="finance"&&canFin("view.invoices")&&IncOwnerCore.committedService(x))));
function ownerServiceFinance(id){
  if(storageBlocked||curRole()!=="finance"||!canFin("view.invoices"))return;
  const r=svcRecord(id);if(!r||!IncOwnerCore.committedService(r))return;
  const def=Math.max(0,num(r.paid)-svcRcpSum(r))||svcRestOf(r);
  sheet("مالية الطلب: "+r.name,`<p>${esc(fmt(num(r.price),2))} ${esc(r.cur||S.cur)} · المتبقي ${esc(fmt(svcRestOf(r),2))}</p><ul class="clist docs">${svcDocs(r).map(d=>docRow(d,false)).join("")}</ul>${!activeSvcInv(r)&&canFin("issue.invoice")?'<button class="btn2 pri2" data-owner-inv>إصدار فاتورة</button>':""}${def>0.005&&canFin("pay")?`<label>مبلغ السند<input data-owner-amt type="number" min="0" step="0.01" value="${def}"></label><label>طريقة الدفع<select data-owner-pm>${PAYM.map(p=>`<option>${esc(p)}</option>`).join("")}</select></label><button class="btn2 pri2" data-owner-rcp>إصدار سند قبض</button>`:""}`,body=>{
    body.querySelector(".docs").addEventListener("click",e=>onDocClick(e,()=>ownerServiceFinance(id)));
    for(const [kind,perm] of [["inv","issue.invoice"],["rcp","pay"]]){
      const b=body.querySelector("[data-owner-"+kind+"]");if(!b)continue;b.onclick=async()=>{
        if(b.disabled||curRole()!=="finance"||!allowed(perm,"إصدار مستند"))return;
        if(r.cur&&r.cur!==S.cur){toast("غيّر العملة إلى عملة الطلب أولاً.");return}
        b.disabled=true;try{if(kind==="inv")await issueSvcInvSafe(r);else await issueSvcRcpSafe(r,num(body.querySelector("[data-owner-amt]").value),body.querySelector("[data-owner-pm]").value);refreshAll();ownerServiceFinance(id);toast("تم حفظ المستند")}catch(e){b.disabled=false;toast("لم يتم الحفظ — راجع المبلغ وحالة الطلب.")}
      };
    }
  });
}
function issueSvcInv(r,preview=false){
  if(!preview&&typeof ledger!=="undefined"&&ledger?.on)throw Error("online financial transaction required");
  if(storageBlocked)throw new Error("storage blocked");
  r=svcRecord(r.id);
  if(!r||r.status!=="confirmed"||(r.cur&&r.cur!==S.cur))throw new Error("service order unavailable");
  const existing=activeSvcInv(r);if(existing){if(preview&&ledgerFinExcluded()?.doc.has(existing.id))throw Error("financial conflict");return preview?{existing}:existing}
  const tot=+num(r.price).toFixed(2), v=vatPct(), vat=v?+(tot-tot/(1+v/100)).toFixed(2):0;
  const label=SVC_TYPES[r.type]||"خدمة";
  // Owner-only fields (Shopify payment status, gateway, sync alerts) never reach a customer document.
  const detail=(r.fields||[]).filter(f=>f&&!f.internal&&!(typeof SHOPIFY_INTERNAL_LABELS!=="undefined"&&SHOPIFY_INTERNAL_LABELS.has(f.label))).map(f=>f.value).filter(Boolean).join(" · ").slice(0,120);
  const d={id:uid(),kind:"inv",svc:r.id,svcType:r.type,no:nextNo("inv"),t:today(),ts:Date.now(),name:r.name,phone:r.phone||"",
    lines:[{d:detail?`${label} — ${detail}`:label,m:"",q:1,amt:tot}],adj:[],total:tot,vatPct:v,vat,sub:+(tot-vat).toFixed(2),
    paid:+Math.min(num(r.paid),tot).toFixed(2),cur:S.cur,trn:v?String(S.trn||"").trim():"",due:r.due||""};
  if(preview)return {doc:d,order:r};
  const before=clone(invs);
  try{invs.unshift(d);persistEntries([[K.inv,invs]])}
  catch(e){invs=before;throw e}
  return d;
}
function issueSvcRcp(r,amt,method,preview=false){
  if(!preview&&typeof ledger!=="undefined"&&ledger?.on)throw Error("online financial transaction required");
  if(storageBlocked)throw new Error("storage blocked");
  r=svcRecord(r.id);amt=+Number(amt).toFixed(2);
  if(!r||r.status!=="confirmed"||(r.cur&&r.cur!==S.cur)||!Number.isFinite(amt)||!(amt>0)||amt>num(r.price)-svcRcpSum(r)+0.005)throw new Error("invalid receipt");
  if(preview)r=clone(r);
  const before=clone({invs,pro});
  const prevPaid=num(r.paid);
  const got=svcRcpSum(r)+amt;if(got>prevPaid)r.paid=+Math.min(got,num(r.price)).toFixed(2);
  if(typeof PRO!=="undefined"&&PRO.serviceStage(r)==="deposit"&&(PRO.serviceGates(r).deposit?PRO.depositMet(r):num(r.paid)>0)&&r.clientApprovedAt){const moved=PRO.serviceTransition(r,"confirmed",{reason:"تسجيل العربون"});Object.assign(r,moved)}
  const paidNow=num(r.paid), tot=+num(r.price).toFixed(2);
  const kindTxt=paidNow>=tot-0.005?(amt>=tot-0.005?"سداد كامل المبلغ":"سداد الباقي"):(got-amt<0.005?"عربون":"دفعة");
  const d={id:uid(),kind:"rcp",svc:r.id,svcType:r.type,no:nextNo("rcp"),t:today(),ts:Date.now(),name:r.name,phone:r.phone||"",amt:+amt.toFixed(2),method,for:kindTxt,total:tot,paid:+paidNow.toFixed(2),applied:+(paidNow-prevPaid).toFixed(2),cur:S.cur};
  if(preview)return {doc:d,order:r};
  try{invs.unshift(d);persistEntries([[K.inv,invs],[K.pro,pro]])}
  catch(e){invs=before.invs;pro=before.pro;throw e}
  return d;
}
async function ledgerCommitDocument(make,action,ref){
  if(!ledger?.on)return make(false);
  if(!ledgerActive()||ledgerFinanceBusy||ledgerSecondary)throw Error("finance sync unavailable");
  ledgerFinanceBusy=true;
  try{
    const pre=await ledgerSync();
    if(!pre.ok||!ledgerFinanceReady||ledger.paused||ledgerBusy)throw Error("finance sync unavailable");
    if(action!=="issue"&&!ledgerIsOwner()||action==="issue"&&!canFin(ref.includes("-rcp:")?"pay":"issue.invoice"))throw Error("finance role denied");
    let pending=ledger.finIssue;
    if(pending&&(pending.action!==action||pending.ref!==ref))throw Error("pending financial operation");
    if(!pending){
      const preview=make(true);
      if(preview?.existing){const d=preview.existing;if(!ledger.ver.doc?.[d.id]||ledger.sh.doc?.[d.id]!==LG.hashOf(d)||LG.finExcluded(ledger).doc.has(d.id))throw Error("document not confirmed");return d}
      const d=preview?.doc,order=preview?.order,kind=d?.job?"job":"svc",id=d?.job||d?.svc;
      if(!d||!order||!id||LG.finExcluded(ledger).doc.has(d.id)||invs.some(x=>(x.job===id||x.svc===id)&&LG.finExcluded(ledger).doc.has(x.id)))throw Error("financial conflict");
      const ver=ledger.ver[kind]?.[id];
      if(!Number.isSafeInteger(ver)||ver<1||ledger.sh[kind]?.[id]!==LG.hashOf(kind==="job"?jobs.find(j=>j.id===id):svcById(id)))throw Error("order not synced");
      const payload={financeProtocol:2,client:LG.ensureClient(ledger),action,doc:d,baseVersion:ledger.ver.doc?.[d.id]||0,orderVersion:ver,order:ledgerToWire(kind,order),audit:preview.audit||null,opId:"fin"+uid().replace(/[^A-Za-z0-9_-]/g,"").slice(0,32)};
      ledger.finIssue={action,ref,payload};
      if(!ledgerSave()){delete ledger.finIssue;throw Error("storage blocked")}
      pending=ledger.finIssue;
    }
    const r=await proDeviceCall("/pro/ledger/finance/commit",{method:"POST",token:proDeviceToken(),body:pending.payload});
    if(!r.ok){
      // Definitive refusal writes nothing; a timeout or server error can
      // hide a successful commit, so the frozen request survives retry.
      if([400,409].includes(r.status)){delete ledger.finIssue;ledgerSave();await ledgerSync()}
      throw Error("financial transaction unavailable");
    }
    const d=r.data.records?.find(x=>x.kind==="doc"&&x.id===pending.payload.doc.id);
    if(!d||!Array.isArray(r.data.records))throw Error("missing financial response");
    const applied=LG.applyPull(ledger,ledgerCols,r.data.records.map(ledgerIn));
    delete ledger.finIssue;
    if(!ledgerCommit(applied.changed)){ledgerRevert();ledgerReloadData();throw Error("storage blocked")}
    ledgerMarkStaleDraft(applied.touched);refreshAll();
    const saved=invs.find(x=>x.id===d.id);if(!saved||LG.finExcluded(ledger).doc.has(d.id))throw Error("confirmed receipt not applied locally");return saved;
  }finally{ledgerFinanceBusy=false}
}
const issueInvSafe=j=>ledgerCommitDocument(p=>issueInv(j,p),"issue","job-inv:"+j.id);
const issueRcpSafe=(j,a,m)=>ledgerCommitDocument(p=>issueRcp(j,a,m,p),"issue","job-rcp:"+j.id+":"+a+":"+m);
const issueSvcInvSafe=r=>ledgerCommitDocument(p=>issueSvcInv(r,p),"issue","svc-inv:"+r.id);
const issueSvcRcpSafe=(r,a,m)=>ledgerCommitDocument(p=>issueSvcRcp(r,a,m,p),"issue","svc-rcp:"+r.id+":"+a+":"+m);
/* ----- receipt void / undo accounting (V8.5.2) -----
   A receipt drives the linked order's paid (the app says so on the receipt
   form itself: «السند يحدّث المدفوع في الطلب»), so voiding a receipt must move
   paid back by exactly what that receipt applied, and undoing the void must
   restore exactly the same amount. `applied` is recorded on the receipt at
   issuance (a receipt documenting an already-paid deposit applies 0, so
   voiding it never erases a direct payment); receipts issued before this
   field existed fall back to their full amount. The void handler stores the
   delta it actually moved on the doc (paidDelta) so undo is its exact
   inverse in both worlds. paid always stays inside [0, order total]. */
const rcpApplied=d=>d&&d.kind==="rcp"?(d.applied!=null?num(d.applied):num(d.amt)):0;
// Moves the linked order's paid by delta (clamped to [0, total]) and returns
// the delta actually moved, or null when no linked record exists.
function shiftLinkedPaid(d,delta){
  if(!d||d.kind!=="rcp"||!delta)return null;
  if(d.job){
    const j=jobs.find(x=>x.id===d.job);if(!j||!j.R)return null;
    const before=num(j.paid);
    j.paid=+Math.min(num(j.R.total),Math.max(0,before+delta)).toFixed(2);
    if(j.d)j.d.paid=String(num(j.paid)||"");
    if(typeof draft!=="undefined"&&draft&&draft.editId===j.id)draft.paid=String(num(j.paid)||"");
    return +(j.paid-before).toFixed(2);
  }
  if(d.svc){
    const r=svcById(d.svc);if(!r)return null;
    const before=num(r.paid);
    r.paid=+Math.min(num(r.price),Math.max(0,before+delta)).toFixed(2);
    return +(r.paid-before).toFixed(2);
  }
  return null;
}
/* ----- document void / un-void (V8.5.3) -----
   One shared implementation behind the void button, the toast undo and the
   persistent «استعادة» action on voided rows. Until now the only way back
   from a void was the transient toast: once it expired (or the app was
   reloaded) a voided receipt could never be restored, even though the
   paidDelta needed for the exact inverse stays stored on the document.
   voidDocument/unvoidDocument are exact inverses — same state snapshot,
   same atomic persist with full rollback, same history + audit entries —
   so undo works identically from the toast and from the ledger, at any
   time. Both are no-ops (returning false) when the document is already in
   the target state. */
function voidDocument(d,preview=false){
  if(!preview&&typeof ledger!=="undefined"&&ledger?.on)return false;
  if(storageBlocked||curRole()!=="owner"||!d)return false;
  d=invs.find(x=>x.id===d.id);
  if(!d||d.void)return false;
  const original={invs,audit,jobs,pro,draft};
  if(preview){({invs,audit,jobs,pro,draft}=clone(original));d=invs.find(x=>x.id===d.id)}
  const before=clone({invs,audit,jobs,pro,draft});
  try{
    d.void=true;
    d.hist=[...(Array.isArray(d.hist)?d.hist:[]),{t:Date.now(),by:(curUser()||{}).name||"",text:"إلغاء المستند"}];
    audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),text:`${d.no}: إلغاء المستند`});
    const entries=[[K.inv,invs],[K.audit,audit]];
    // Voiding a receipt cancels the payment it applied: move the linked
    // order's paid back by the amount actually moved and remember it on
    // the doc, so un-voiding restores exactly that amount.
    if(d.kind==="rcp"){const moved=shiftLinkedPaid(d,-rcpApplied(d));if(moved!=null){d.paidDelta=-moved;entries.push([K.jobs,jobs],[K.pro,pro],[K.draft,draft])}}
    if(preview){const result={doc:clone(d),order:clone(d.job?jobs.find(x=>x.id===d.job):svcById(d.svc)),audit:clone(audit[0])};({invs,audit,jobs,pro,draft}=original);return result}
    persistEntries(entries);
  }catch(err){({invs,audit,jobs,pro,draft}=preview?original:before);return false}
  return true;
}
function unvoidDocument(d,preview=false){
  if(!preview&&typeof ledger!=="undefined"&&ledger?.on)return false;
  if(storageBlocked||curRole()!=="owner"||!d)return false;
  d=invs.find(x=>x.id===d.id);
  if(!d||!d.void)return false;
  if(d.kind==="rcp"){
    const rec=d.job?jobs.find(x=>x.id===d.job):svcById(d.svc);
    if(!rec)return false;
    const total=d.job?num(rec.R.total):num(rec.price);
    const active=d.job?rcpSum(rec):svcRcpSum(rec);
    const back=d.paidDelta!=null?num(d.paidDelta):rcpApplied(d);
    if(active+num(d.amt)>total+0.005||num(rec.paid)+back>total+0.005||num(rec.paid)+back+0.005<active+num(d.amt))return false;
  }
  const original={invs,audit,jobs,pro,draft};
  if(preview){({invs,audit,jobs,pro,draft}=clone(original));d=invs.find(x=>x.id===d.id)}
  const before=clone({invs,audit,jobs,pro,draft});
  try{
    d.void=false;
    d.hist=[...(Array.isArray(d.hist)?d.hist:[]),{t:Date.now(),by:(curUser()||{}).name||"",text:"تراجع عن الإلغاء"}];
    audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),text:`${d.no}: تراجع عن الإلغاء`});
    const entries=[[K.inv,invs],[K.audit,audit]];
    if(d.kind==="rcp"){const back=d.paidDelta!=null?num(d.paidDelta):rcpApplied(d);delete d.paidDelta;if(shiftLinkedPaid(d,back)!=null)entries.push([K.jobs,jobs],[K.pro,pro],[K.draft,draft])}
    if(preview){const result={doc:clone(d),order:clone(d.job?jobs.find(x=>x.id===d.job):svcById(d.svc)),audit:clone(audit[0])};({invs,audit,jobs,pro,draft}=original);return result}
    persistEntries(entries);
  }catch(err){({invs,audit,jobs,pro,draft}=preview?original:before);return false}
  return true;
}
/* The order number of the order a document belongs to (V8.12.7), as a
   reference line on the document itself: the document's own number
   (INV-/RCP-) stays primary and unchanged, and an order with no number
   yet adds no line at all. ordLabel itself lives with the services
   code above. */
const docOrdRef=d=>{const rec=d&&d.job?jobs.find(x=>x.id===d.job):d&&d.svc?svcById(d.svc):null;return rec?ordLabel(rec):""};
/* UAE e-invoice document completeness (V8.12.8): the seller's registered
   name and address parts from settings, joined on one line. Empty when
   the owner cleared them all — documents then render exactly as before. */
const sellerLine=()=>{const loc=[S.shopEmirate,S.shopCity].map(v=>String(v||"").trim()).filter(Boolean).join(" - ");return [String(S.legalName||"").trim(),loc].filter(Boolean).join("\n")};
/* The buyer address lines of the order a document belongs to (optional
   fields on the job / service record, captured beside name and phone). */
const docBuyerAddr=d=>{const rec=d&&d.job?jobs.find(x=>x.id===d.job):d&&d.svc?svcById(d.svc):null;if(!rec)return[];return [rec.custAddr,rec.custEmirate].map(v=>String(v||"").trim()).filter(Boolean)};
/* Payment means of an invoice: the distinct methods of its order's live
   receipts, oldest first. Receipts carry their own method already. */
const docPayMethods=d=>{if(!d||d.kind!=="inv")return"";const seen=[];for(const x of invs.slice().reverse())if(x.kind==="rcp"&&!x.void&&((d.job&&x.job===d.job)||(d.svc&&x.svc===d.svc))){const m=String(x.method||"").trim();if(m&&!seen.includes(m))seen.push(m)}return seen.join("، ")};
function docText(d){
  const m=v=>fmt(v,2)+" "+d.cur, L=[`${docTitle(d)} ${d.no}`+(S.shopName?`\n${S.shopName}`:"")];
  const sl=sellerLine();if(sl)L[0]+="\n"+sl;
  if(d.void)L.push("⚠️ ملغاة");
  L.push(`التاريخ: ${d.t}`,`الزبون: ${d.name}`);
  const ba=docBuyerAddr(d);if(ba.length)L.push(...ba);
  const ordRef=docOrdRef(d);if(ordRef)L.push(`مرجع الطلب: ${ordRef}`);
  L.push("");
  if(d.kind==="rcp"){
    L.push(`استلمنا مبلغ ${m(d.amt)} (${d.for}) — ${d.method}`,`إجمالي الطلب: ${m(d.total)}`,`المدفوع لحد الحين: ${m(d.paid)}`);
    if(d.total-d.paid>0.005)L.push(`الباقي: ${m(d.total-d.paid)}`);else L.push("مدفوع بالكامل ✓");
  }else{
    d.lines.forEach((l,i)=>L.push(`${d.lines.length>1?(i+1)+". ":""}${l.d} — ${l.m} × ${l.q}: ${m(l.amt)}`));
    d.adj.forEach(a=>L.push(`${a.d}: ${a.amt<0?"−":"+"}${m(Math.abs(a.amt))}`));
    L.push("");
    if(d.vatPct>0)L.push(`المبلغ قبل الضريبة: ${m(d.sub)}`,`ضريبة القيمة المضافة ${fmt(d.vatPct,0)}%: ${m(d.vat)}`);
    L.push(`الإجمالي: ${m(d.total)}`);
    if(d.paid>0)L.push(d.paid>=d.total-0.005?"مدفوع بالكامل ✓":`المدفوع: ${m(d.paid)} · الباقي: ${m(d.total-d.paid)}`);
    const pm=docPayMethods(d);if(pm)L.push(`طريقة الدفع: ${pm}`);
    if(d.trn)L.push(`الرقم الضريبي: ${d.trn}`);
  }
  if(S.shopLine)L.push("",S.shopLine);
  return L.join("\n");
}
function docWA(d){if(ledgerFinExcluded()?.doc.has(d.id)||ledger?.on&&!ledger.ver.doc?.[d.id]){toast("المستند ينتظر تأكيد الدفتر.");return}const n=waNumber(d.phone);openUrl(`https://wa.me/${n}?text=${encodeURIComponent(docText(d))}`);if(!n)toast("ما فيه رقم — اختر الزبون من واتساب")}
async function docCanvas(d,style="ivory"){
  try{await Promise.all([...[400,500,700].map(w=>document.fonts.load(`${w} 20px "Tajawal"`,"فاتورة")),document.fonts.load('700 20px "Amiri"',"فاتورة")])}catch(e){}
  const B=PRO.INVOICE_THEMES[style]||PRO.INVOICE_THEMES.ivory;
  const W=1240,P=90,F='"Tajawal","Plex Ar", system-ui, sans-serif',isR=d.kind==="rcp";
  const c=document.createElement("canvas");const x=c.getContext("2d");
  const T=(s,X,Y,o={})=>{x.font=`${o.w||400} ${o.s||26}px ${o.f||F}`;x.fillStyle=o.c||B.text;x.textAlign=o.a||"right";x.direction=o.ltr?"ltr":"rtl";const sg=o.ltr?[]:String(s).split(/(@[\w.]+)/).filter(Boolean);
    if(sg.length<2){x.fillText(String(s),X,Y);x.direction="rtl";return}
    const ws=sg.map(g=>x.measureText(g).width),tw=ws.reduce((a,b)=>a+b,0);let r=x.textAlign==="right"?X:x.textAlign==="center"?X+tw/2:X+tw;
    x.textAlign="right";sg.forEach((g,i)=>{x.direction=g[0]==="@"?"ltr":"rtl";x.fillText(g,r,Y);r-=ws[i]});x.direction="rtl"};
  const hr=(Y,col="#e2e7ea")=>{x.strokeStyle=col;x.lineWidth=2;x.beginPath();x.moveTo(P,Y);x.lineTo(W-P,Y);x.stroke()};
  const M=v=>`${fmt(v,2)} ${d.cur}`;
  const lg=await loadImg(logo),ink=logoInk(lg),tint=logoTint(lg)||ink,wide=lg&&lg.width>lg.height*1.25;
  const mix=(c,t)=>`rgb(${c.map(v=>Math.round(v*t+255*(1-t))).join(",")})`;
  void mix;void tint;
  // INCIRA brand palette (spec §8, §11) whatever the logo colours are.
  const th={hd:B.hd,name:B.ink,sub:B.mut,title:B.ink,no:B.ink,dt:B.mut,box:B.box,tot:B.tot,line:B.line};
  /* Organized Arabic layout (V8.12.9 design): zones flow top to bottom —
     header band, info strip, buyer box, items table, totals, then the
     stamp/QR zone right after the totals. Nothing is anchored to the
     page bottom, so a short document has no dead void in the middle.
     The whole plan is measured first (pure arithmetic on the content),
     then drawn in one pass with the same numbers. */
  const sl=sellerLine(),slN=sl?sl.split("\n").length:0;
  const oref=docOrdRef(d),pm=isR?"":docPayMethods(d),ba=docBuyerAddr(d);
  const hasTrn=!isR&&!!d.trn,hasDue=!isR&&!!d.due;
  const hdExtra=slN+(hasTrn?1:0);
  const HH=(ink&&wide?290:250)+(hdExtra?38*hdExtra+18:0);
  const strip=[["رقم المستند",d.no,1],["التاريخ",d.t,1]];
  if(oref)strip.push(["مرجع الطلب",oref,1]);
  if(pm)strip.push(["طريقة الدفع",pm,0]);
  const stripY=HH+34,buyerY=stripY+88+34;
  const buyerH=96+(d.phone?44:0)+ba.length*36+26;
  const tableY=buyerY+buyerH+36;
  const tableH=isR?58+92+5*56:58+d.lines.length*86+d.adj.length*56;
  const tableBottom=tableY+tableH;
  const totalsH=isR?74:(d.vatPct>0?104:0)+96+(d.paid>0?106:0)+10;
  const bottomY=(isR?tableBottom:tableBottom+40+totalsH)+56;
  let endY=bottomY+380+6;
  if(S.invNote)endY+=46;
  if(S.shopLine)endY+=46;
  endY+=58;
  const H=endY+40;
  c.width=W;c.height=H;
  x.fillStyle=B.bg;x.fillRect(0,0,W,H);
  if(style==="print"){x.strokeStyle=B.line;x.lineWidth=3;x.strokeRect(30,30,W-60,H-60)}
  /* 1 — header band: seller identity on the right, a light document box on the left. */
  x.fillStyle=th.hd;x.fillRect(0,0,W,HH);
  if(th.line){x.fillStyle=th.line;x.fillRect(0,HH,W,4)}
  let tx=W-P;
  if(lg){const bw=ink?330:130,bh=ink?170:130,r=Math.min(bw/lg.width,bh/lg.height),w=lg.width*r,h=lg.height*r;
    if(ink&&wide){const r2=Math.min(420/lg.width,200/lg.height),w2=lg.width*r2,h2=lg.height*r2;x.drawImage(lg,W-P-w2,22+(200-h2)/2,w2,h2)}
    else{x.drawImage(lg,W-P-w,125-h/2,w,h);tx=W-P-w-36}}
  let hy=160;
  if(ink&&wide)hy=262;else T(S.shopName||"طباعة ثلاثية الأبعاد",tx,115,{w:700,s:44,c:th.name});
  T(String(S.shopAddr||"").trim()||"طباعة ثلاثية الأبعاد",tx,hy,{s:24,c:th.sub});hy+=38;
  if(sl){for(const ln of sl.split("\n")){T(ln,tx,hy,{s:22,c:th.sub});hy+=38}}
  if(hasTrn)T(`الرقم الضريبي: ${d.trn}`,tx,hy,{s:24,c:th.sub});
  x.fillStyle=B.bg;roundRect(x,P,30,340,HH-60,16);x.fill();
  x.strokeStyle=B.line;x.lineWidth=2;roundRect(x,P,30,340,HH-60,16);x.stroke();
  const bc0=30+Math.round((HH-60-156)/2)+18; // the box's text block is vertically centred in the box (owner)
  T(isR?"RECEIPT VOUCHER":d.vatPct>0?"TAX INVOICE":"INVOICE",P+24,bc0,{w:600,s:18,c:th.dt,a:"left",ltr:true}); // bilingual (spec §18)
  T(docTitle(d),P+24,bc0+50,{w:700,s:40,c:th.title,a:"left",f:'"Amiri","Tajawal",serif'});
  T(d.no,P+24,bc0+94,{w:600,s:28,c:th.no,a:"left",ltr:true});
  T(d.t,P+24,bc0+132,{s:23,c:th.dt,a:"left",ltr:true});
  /* 2 — info strip: small bordered boxes, only the ones with values. */
  const sgap=16,sbw=(W-2*P-(strip.length-1)*sgap)/strip.length;
  strip.forEach(([k,v,ltr],i)=>{
    const bx=W-P-sbw-i*(sbw+sgap);
    x.fillStyle=th.box;roundRect(x,bx,stripY,sbw,88,14);x.fill();
    x.strokeStyle=B.line;x.lineWidth=2;roundRect(x,bx,stripY,sbw,88,14);x.stroke();
    T(k,bx+sbw-18,stripY+34,{s:20,c:B.mut});
    T(v,bx+sbw-18,stripY+72,{w:700,s:25,c:B.text,ltr:!!ltr});
  });
  /* 3 — buyer box. */
  x.strokeStyle=B.line;x.lineWidth=2;roundRect(x,P,buyerY,W-2*P,buyerH,18);x.stroke();
  T(isR?"استلمنا من · Received from":"إلى · Bill to",W-P-28,buyerY+42,{s:22,c:B.mut});
  let by=buyerY+96;
  T(d.name||"—",W-P-28,by,{w:700,s:36});
  if(d.phone){by+=44;T(d.phone,W-P-28,by,{s:26,c:"#5f6b72",ltr:true,a:"right"})}
  for(const l of ba){by+=36;T(l,W-P-28,by,{s:24,c:"#5f6b72"})}
  if(hasDue){T("موعد التسليم · Due",P+28,buyerY+42,{s:22,c:B.mut,a:"left"});T(d.due,P+28,buyerY+96,{w:600,s:28,a:"left",ltr:true})}
  /* 4 — items table: filled burgundy header, soft alternating rows. */
  const cQ=560,cU=380;
  x.fillStyle=B.ink;x.fillRect(P,tableY,W-2*P,58);
  if(isR){
    T("بيان · Details",W-P-20,tableY+40,{w:700,s:23,c:"#fff"});
    T("المبلغ · Amount",P+20,tableY+40,{w:700,s:23,c:"#fff",a:"left"});
    let ry=tableY+58;
    x.fillStyle=th.box;x.fillRect(P,ry,W-2*P,92);
    T(d.for,W-P-20,ry+58,{w:600,s:30});
    T(M(d.amt),P+20,ry+62,{w:700,s:46,c:th.tot,a:"left",ltr:true});
    ry+=92;hr(ry);
    const kv=[["طريقة الدفع",d.method],["عن",`طلب: ${d.name}`],["إجمالي الطلب",M(d.total)],["المدفوع لحد الحين",M(d.paid)],["الباقي",d.total-d.paid>0.005?M(d.total-d.paid):"مدفوع بالكامل ✓"]];
    kv.forEach(([k,v],i)=>{
      if(i%2){x.fillStyle=th.box;x.fillRect(P,ry,W-2*P,56)}
      T(k,W-P-20,ry+38,{s:26,c:"#5f6b72"});
      T(v,P+20,ry+38,{w:600,s:28,a:"left"});
      ry+=56;hr(ry);
    });
    x.strokeStyle=B.line;x.lineWidth=2;x.strokeRect(P,tableY,W-2*P,tableH);
    const sy=tableBottom+58;
    T("التوقيع",W-P,sy,{s:26,c:"#5f6b72"});x.strokeStyle="#9aa6ac";x.lineWidth=2;x.beginPath();x.moveTo(W-P-120,sy+4);x.lineTo(W-P-520,sy+4);x.stroke();
  }else{
    T("الوصف · Item",W-P-20,tableY+40,{w:700,s:23,c:"#fff"});T("الكمية · Qty",cQ,tableY+40,{w:700,s:22,c:"#fff",a:"center"});T("الوحدة · Unit",cU,tableY+40,{w:700,s:22,c:"#fff",a:"center"});T("المبلغ · Amount",P+20,tableY+40,{w:700,s:22,c:"#fff",a:"left"});
    let ry=tableY+58;
    d.lines.forEach((l,i)=>{
      if(i%2){x.fillStyle=th.box;x.fillRect(P,ry,W-2*P,86)}
      T(l.d.length>34?l.d.slice(0,33)+"…":l.d,W-P-20,ry+48,{w:600,s:30});T(l.m,W-P-20,ry+80,{s:22,c:"#5f6b72"});
      T(l.q,cQ,ry+48,{w:600,s:30,a:"center",ltr:true});T(fmt(l.amt/l.q,2),cU,ry+48,{s:28,a:"center",ltr:true});T(fmt(l.amt,2),P+20,ry+48,{w:600,s:30,a:"left",ltr:true});
      ry+=86;hr(ry);
    });
    for(const a of d.adj){
      T(a.d,W-P-20,ry+38,{s:26,c:"#5f6b72"});T((a.amt<0?"− ":"+ ")+fmt(Math.abs(a.amt),2),P+20,ry+38,{s:28,a:"left",ltr:true,c:a.amt<0?"#1a8a5a":"#172026"});
      ry+=56;hr(ry);
    }
    x.strokeStyle=B.line;x.lineWidth=2;x.strokeRect(P,tableY,W-2*P,tableH);
    /* 5 — totals: a right-aligned stacked column, total first as a burgundy bar. */
    let ty=tableBottom+40;const colX=W-P-560;
    if(d.vatPct>0){T("المبلغ قبل الضريبة",W-P,ty+34,{s:26,c:"#5f6b72"});T(fmt(d.sub,2),colX,ty+34,{w:600,s:28,a:"left",ltr:true});ty+=52;
      T(`ضريبة القيمة المضافة ${fmt(d.vatPct,0)}%`,W-P,ty+34,{s:26,c:"#5f6b72"});T(fmt(d.vat,2),colX,ty+34,{w:600,s:28,a:"left",ltr:true});ty+=52}
    x.fillStyle=B.ink;roundRect(x,colX-24,ty,584,96,16);x.fill();
    T(d.vatPct>0?"الإجمالي شامل الضريبة · Total incl. VAT":"الإجمالي · Total",W-P-20,ty+60,{w:600,s:24,c:"#fff"});
    T(M(d.total),colX-4,ty+66,{w:700,s:44,c:"#fff",a:"left",ltr:true});ty+=96;
    if(d.paid>0){ty+=54;T("المدفوع",W-P,ty,{s:26,c:"#5f6b72"});T(fmt(d.paid,2),colX,ty,{w:600,s:28,a:"left",ltr:true});
      ty+=52;T("الباقي",W-P,ty,{w:600,s:28});T(d.total-d.paid>0.005?M(d.total-d.paid):"مدفوع ✓",colX,ty,{w:700,s:30,a:"left",c:d.total-d.paid>0.005?"#172026":"#1a8a5a"})}
  }
  /* 6 — stamp + QR zone, flowing right after the totals. */
  await docStampQR(x,d,B,W,P,T,bottomY);
  if(d.void){x.save();x.translate(W/2,H/2);x.rotate(-0.35);x.strokeStyle="rgba(210,59,59,.75)";x.lineWidth=8;roundRect(x,-260,-90,520,180,24);x.stroke();T("ملغاة",0,40,{w:700,s:110,c:"rgba(210,59,59,.75)",a:"center"});x.restore()}
  let fy=bottomY+386;
  if(S.invNote){T(S.invNote,W/2,fy+24,{s:24,c:"#5f6b72",a:"center"});fy+=46}
  if(S.shopLine){T(S.shopLine,W/2,fy+24,{s:24,c:"#5f6b72",a:"center"});fy+=46}
  T(isR?"شكراً لتعاملكم معنا":"شكراً لطلبكم 🙏",W/2,fy+30,{s:22,c:"#9aa6ac",a:"center"});
  return c;
}
// Shop stamp (the owner's uploaded image, else a drawn e-stamp) + a QR with the document facts.
// Drawn inside the flow zone that starts at topY: QR at the left, the stamp centered (sx = W/2).
async function docStampQR(x,d,B,W,P,T,topY){
  const qs=220;
  try{
    await loadScript("qrcode.min.js");
    const qr=qrcode(0,"M");qr.addData(unescape(encodeURIComponent(PRO.invoiceQRText(d,S.shopName||"INCIRA"))),"Byte");qr.make(); // UTF-8 bytes, same as the test
    const n=qr.getModuleCount(),cell=Math.floor(qs/(n+8)),size=cell*(n+8),qx=P,qy=topY;
    x.fillStyle="#fff";x.fillRect(qx,qy,size,size);x.fillStyle="#111";
    for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))x.fillRect(qx+(c+4)*cell,qy+(r+4)*cell,cell,cell);
    T("امسح للتحقق من الرقم والمبلغ",qx+size/2,qy+size+34,{s:20,c:B.mut,a:"center"});
  }catch(e){}
  const sx=W/2,cy=topY+150,r=118,lic=String(S.license||"").trim().slice(0,40);
  const st=typeof S.stamp==="string"&&S.stamp.startsWith("data:image/")?await loadImg(S.stamp):null;
  if(st){
    const size=2*r+28,ratio=st.width&&st.height?st.width/st.height:1,w=ratio>=1?size:size*ratio,h=ratio>=1?size/ratio:size;
    x.save();x.globalAlpha=d.void?0.35:1;x.drawImage(st,sx-w/2,cy-h/2,w,h);x.restore();
    return;
  }
  x.save();x.globalAlpha=d.void?0.35:0.85;x.strokeStyle=B.ink;x.lineWidth=5;x.beginPath();x.arc(sx,cy,r,0,Math.PI*2);x.stroke();
  x.lineWidth=2;x.beginPath();x.arc(sx,cy,r-14,0,Math.PI*2);x.stroke();
  T("INCIRA",sx,cy-18,{w:700,s:40,c:B.ink,a:"center",ltr:true,f:'"Amiri",serif'});
  T(String(S.shopName&&S.shopName!=="INCIRA"?S.shopName:"فخامة التفاصيل").slice(0,18),sx,cy+22,{s:22,c:B.ink,a:"center"});
  T(d.t,sx,cy+58,{w:600,s:22,c:B.ink,a:"center",ltr:true});
  x.restore();
  T("ختم إلكتروني",sx,cy+r+36,{s:20,c:B.mut,a:"center"});
  if(lic)T("رقم الرخصة: "+lic,sx,cy+r+66,{s:20,c:B.mut,a:"center"});
}
function jpegPdf(jpg,w,h){
  const pw=595.28,ph=+(pw*h/w).toFixed(2),enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const push=v=>{const b=typeof v==="string"?enc.encode(v):v;parts.push(b);len+=b.length};
  const obj=(n,s)=>{offs[n]=len;push(`${n} 0 obj\n${s}\nendobj\n`)};
  push("%PDF-1.4\n");push(new Uint8Array([37,226,227,207,211,10]));
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offs[4]=len;push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);push(jpg);push("\nendstream\nendobj\n");
  const cs=`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;obj(5,`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
  const xref=len;
  push(`xref\n0 6\n0000000000 65535 f \n${[1,2,3,4,5].map(n=>String(offs[n]).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts,{type:"application/pdf"});
}
async function docPdf(d,style){
  const c=await docCanvas(d,style);
  const jb=await new Promise(r=>c.toBlob(r,"image/jpeg",0.92));if(!jb)return null;
  return jpegPdf(new Uint8Array(await jb.arrayBuffer()),c.width,c.height);
}
async function shareDoc(d,style="ivory"){
  if(ledgerFinExcluded()?.doc.has(d.id)||ledger?.on&&!ledger.ver.doc?.[d.id]){toast("المستند ينتظر تأكيد الدفتر.");return}
  const blob=await docPdf(d,style);if(!blob){toast("ما قدرت أسوي الـ PDF");return}
  const name=`${d.no}-${String(d.name||"").replace(/[^\p{L}\p{N}]+/gu,"-").slice(0,30)}${style==="print"?"-print":""}.pdf`.replace(/-+(-print)?\.pdf$/,"$1.pdf");
  const file=new File([blob],name,{type:"application/pdf"});
  try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:`${docTitle(d)} ${d.no}`});return}}catch(e){if(e&&e.name==="AbortError")return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);
}
function docRow(d,withName){
  const j=jobs.find(x=>x.id===d.job), sr=d.svc?svcById(d.svc):null;
  const amt=d.kind==="rcp"?d.amt:d.total, rest=d.kind==="inv"&&!d.void?(j?restOf(j):sr?svcRestOf(sr):d.total-d.paid):0;
  const chip=d.void?`<span class="due late">ملغاة</span>`:d.kind==="rcp"?`<span class="due ok">${esc(d.for)}</span>`:rest>0.005?`<span class="due soon">باقي <b class="num">${esc(fmt(rest,2))}</b></span>`:`<span class="due paid">مدفوعة ✓</span>`;
  return `<li data-doc="${esc(d.id)}"${d.void?' class="void"':""}><div><b><span class="num" dir="ltr">${esc(d.no)}</span> · ${esc(docTitle(d))}</b><small>${withName?esc(d.name)+" · ":""}<span class="num">${esc(d.t)}</span> · <b class="num">${esc(fmt(amt,2))}</b> ${esc(d.cur)}${d.kind==="inv"&&d.vat>0?` · ضريبة <span class="num">${esc(fmt(d.vat,2))}</span>`:""}</small><span>${chip}</span></div>
    <button type="button" class="btn2 sm" data-act="dpdf" aria-label="PDF عاجي للمشاركة">PDF</button><button type="button" class="btn2 sm" data-act="dprint" aria-label="PDF أبيض للطباعة">طباعة</button><button type="button" class="ib" data-act="dwa" aria-label="واتساب">${ICON.wa}</button>${d.void&&canFin("void.invoice")?`<button type="button" class="btn2 sm" data-act="dunvoid">استعادة</button>`:""}${d.void||!canFin("void.invoice")?"":`<button type="button" class="ib del" data-act="dvoid" aria-label="إلغاء">✕</button>`}</li>`;
}
async function onDocClick(e,after){
  const b=e.target.closest("button[data-act]");if(!b)return;const li=b.closest("[data-doc]");if(!li)return;
  const d=invs.find(x=>x.id===li.dataset.doc);if(!d)return;
  if(b.dataset.act==="dpdf"||b.dataset.act==="dprint"||b.dataset.act==="dwa"){if(!allowed("view.invoices","عرض المستندات المالية")||ledgerFinExcluded()?.doc.has(d.id)){toast("المستند ينتظر حسم التعارض.");return}}
  if(b.dataset.act==="dpdf")shopGate(()=>shareDoc(d,"ivory"));
  if(b.dataset.act==="dprint")shopGate(()=>shareDoc(d,"print"));
  if(b.dataset.act==="dwa")shopGate(()=>docWA(d));
  if(b.dataset.act==="dvoid"){
    if(!allowed("void.invoice","إلغاء فاتورة"))return;
    // Approved documents never change silently: a void is logged with who and when, and the number is never reused.
    try{if(!await ledgerCommitDocument(p=>voidDocument(d,p),"void",d.id))return}catch(e){toast("لم يكتمل إلغاء المستند؛ راجع الاتصال والدفتر.");return}
    after();renderInvs();renderJobs();
    toast(`انلغت \u2066${d.no}\u2069 (الرقم ما يتكرر)`,"تراجع",async()=>{const live=invs.find(x=>x.id===d.id);try{if(live&&await ledgerCommitDocument(p=>unvoidDocument(live,p),"restore",live.id)){after();renderInvs();renderJobs()}}catch(e){toast("لم تكتمل الاستعادة؛ راجع الدفتر.")}})}
  if(b.dataset.act==="dunvoid"){
    if(!allowed("void.invoice","استعادة مستند ملغي"))return;
    // Persistent undo (V8.5.3): a voided document can be restored from its
    // ledger row at any time — the exact inverse of the void, not only
    // while the toast is still on screen.
    if(!await ledgerCommitDocument(p=>unvoidDocument(d,p),"restore",d.id).catch(()=>false)){toast("تعذر استعادة المستند: تحقق من الصلاحية والمدفوع والسندات الحالية.");return;}
    after();renderInvs();renderJobs();
    toast(`رجعت \u2066${d.no}\u2069 سارية ✓`)}
}
function invSheet(j){
  const docs=jobDocs(j), inv=activeInv(j), unrec=Math.max(0,num(j.paid)-rcpSum(j)), rest=restOf(j);
  const changed=inv&&Math.abs(inv.total-j.R.total)>0.005;
  const defAmt=unrec>0.005?unrec:rest;
  const warn=vatPct()>0&&!String(S.trn||"").trim()?`<p class="note bad">الضريبة مفعّلة بس ما كتبت الرقم الضريبي. اكتبه في الإعدادات ← الفواتير والضريبة.</p>`:"";
  sheet(`فواتير: ${j.name}`,`${warn}
    ${!canFin("view.invoices")?`<p class="note">عرض المستندات المالية يحتاج صلاحية «المالية» أو المالك.</p>`:docs.length?`<ul class="clist docs">${docs.map(d=>docRow(d,false)).join("")}</ul>`:`<p class="note">ما فيه فواتير لهالطلب للحين.</p>`}
    ${changed&&canFin("view.invoices")?`<p class="note bad">الطلب تغيّر بعد الفاتورة ${esc(inv.no)}. ألغها (✕) وأصدر وحدة جديدة.</p>`:""}
    ${inv||!canFin("issue.invoice")?"":`<button type="button" class="btn2 pri2 full" data-o="inv" style="margin-top:12px">إصدار فاتورة · <span class="num">${esc(fmt(j.R.total,2))}</span> ${esc(j.R.cur)}</button>`}
    ${(defAmt>0.005||unrec>0.005)&&canFin("pay")?`<h3>سند قبض</h3><p class="note">${unrec>0.005?`فيه <b class="num">${esc(fmt(unrec,2))}</b> مدفوعة بدون سند.`:`الباقي على الزبون <b class="num">${esc(fmt(rest,2))}</b>.`} السند يحدّث المدفوع في الطلب.</p>
    <div class="grid"><div><label>المبلغ</label><div class="in"><input name="amt" type="number" inputmode="decimal" min="0" step="any" value="${esc(+defAmt.toFixed(2))}"><span>${esc(j.R.cur)}</span></div></div>
    <div><label>طريقة الدفع</label><div class="in"><select name="pm">${PAYM.map(p=>`<option>${p}</option>`).join("")}</select></div></div></div>
    <button type="button" class="btn2 full" data-o="rcp" style="margin-top:10px">إصدار سند قبض</button>`:""}`,body=>{
    body.querySelector(".docs")?.addEventListener("click",e=>onDocClick(e,()=>invSheet(j)));
    const bi=body.querySelector('[data-o="inv"]');
    if(bi)bi.onclick=async()=>{
      if(!allowed("issue.invoice","إصدار فاتورة"))return;
      if(bi.disabled)return;bi.disabled=true;
      let d;try{d=await issueInvSafe(j)}catch(e){if(!storageBlocked){bi.disabled=false;toast("تعذر حفظ الفاتورة — أعد المحاولة.")}return}
      invSheet(j);renderInvs();renderJobs();toast(`انحفظت \u2066${d.no}\u2069 ✓`,"مشاركة PDF",()=>{if(allowed("view.invoices","مشاركة المستند"))shopGate(()=>{if(canFin("view.invoices"))shareDoc(d)})});
    };
    const br=body.querySelector('[data-o="rcp"]');
    if(br)br.onclick=async()=>{
      if(!allowed("pay","إصدار سند قبض"))return;
      if(br.disabled)return;
      const amt=num(body.querySelector('[name="amt"]').value);
      if(!(amt>0)){toast("اكتب المبلغ");return}
      if(amt>j.R.total-rcpSum(j)+0.005){toast("المبلغ أكبر من قيمة الطلب");return}
      br.disabled=true;
      let d;try{d=await issueRcpSafe(j,amt,body.querySelector('[name="pm"]').value)}catch(e){if(!storageBlocked){br.disabled=false;toast("تعذر حفظ سند القبض — لم يتغير المدفوع. أعد المحاولة.")}return}
      if(draft.editId===j.id){fillTop();recalc()}
      invSheet(j);refreshAll();renderInvs();toast(`انحفظ \u2066${d.no}\u2069 ✓`,"مشاركة PDF",()=>{if(allowed("view.invoices","مشاركة المستند"))shopGate(()=>{if(canFin("view.invoices"))shareDoc(d)})});
    };
  });
}
let iFilter="all";
function renderInvs(){
  if(!$("invList"))return;
  if(!canFin("view.invoices")){
    $("invSum").textContent="";
    $("invVat").innerHTML="";
    $("invList").innerHTML=`<li class="note">عرض الفواتير والسندات يحتاج صلاحية «المالية» أو المالك.</li>`;
    return;
  }
  const ym=today().slice(0,7), mo=+ym.slice(5,7), qs=Math.floor((mo-1)/3)*3+1;
  const qKey=t=>{const y=t.slice(0,4),m=+t.slice(5,7);return y===ym.slice(0,4)&&m>=qs&&m<qs+3};
  const act=(typeof finDocs==="function"?finDocs():invs).filter(d=>d.kind==="inv"&&!d.void&&d.cur===S.cur);
  const vm=act.filter(d=>d.t.startsWith(ym)).reduce((s,d)=>s+d.vat,0), vq=act.filter(d=>qKey(d.t)).reduce((s,d)=>s+d.vat,0);
  $("invSum").textContent=invs.length?`${invs.filter(d=>d.kind==="inv").length} فاتورة · ${invs.filter(d=>d.kind==="rcp").length} سند`:"";
  $("invVat").innerHTML=act.some(d=>d.vat>0)||vatPct()>0?`<div class="stats s2"><div><small>ضريبة هالشهر (${esc(S.cur)})</small><b class="num">${esc(fmt(vm,2))}</b></div><div><small>ضريبة هالربع</small><b class="num">${esc(fmt(vq,2))}</b></div></div>`:"";
  let list=invs;
  if(iFilter==="inv")list=invs.filter(d=>d.kind==="inv");
  if(iFilter==="rcp")list=invs.filter(d=>d.kind==="rcp");
  if(iFilter==="unpaid")list=invs.filter(d=>{if(d.kind!=="inv"||d.void)return false;const j=jobs.find(x=>x.id===d.job),sr=d.svc?svcById(d.svc):null;return (j?restOf(j):sr?svcRestOf(sr):d.total-d.paid)>0.005});
  $("invList").innerHTML=list.length?list.slice(0,60).map(d=>docRow(d,true)).join(""):`<li class="note">${invs.length?"ما فيه شي هنا.":"افتح أي طلب واضغط زر الفاتورة 🧾 عشان تصدر أول فاتورة."}</li>`;
}
$("invList").addEventListener("click",e=>onDocClick(e,()=>{}));
const homeInvGo=$("homeInvGo");if(homeInvGo)homeInvGo.onclick=()=>{if(!canFin("view.invoices"))return;location.hash="finance";setTimeout(()=>{const c=$("invCard");if(c){c.open=true;c.scrollIntoView({block:"start"})}},80)};
$("iChips").addEventListener("click",e=>{const b=e.target.closest("button[data-i]");if(!b)return;iFilter=b.dataset.i;document.querySelectorAll("#iChips button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderInvs()});
$("invCsv").onclick=()=>{
  if(!allowed("view.invoices","تصدير الفواتير"))return;
  if(!invs.length){toast("ما فيه فواتير للتصدير");return}
  const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;
  const rows=[["الرقم","النوع","التاريخ","الزبون","الجوال","قبل الضريبة","الضريبة","الإجمالي","المبلغ المستلم","طريقة الدفع","الحالة","العملة"]]
    .concat(invs.slice().reverse().map(d=>[d.no,docTitle(d),d.t,d.name,d.phone,d.kind==="inv"?d.sub.toFixed(2):"",d.kind==="inv"?d.vat.toFixed(2):"",d.kind==="inv"?d.total.toFixed(2):"",d.kind==="rcp"?d.amt.toFixed(2):"",d.method||"",d.void?"ملغاة":"سارية",d.cur]));
  deliver(`print3d-invoices-${today()}.csv`,"text/csv","﻿"+rows.map(r=>r.map(q).join(",")).join("\r\n"));
};

/* ============ export / import / reset ============ */
async function deliver(name,type,text){
  const blob=new Blob([text],{type});
  try{const file=new File([blob],name,{type});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:name});return true}}catch(e){if(e&&e.name==="AbortError")return false}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
  return true;
}
$("expJson").onclick=async()=>{
  if(!allowed("export.backup","تصدير نسخة احتياطية كاملة"))return false;
  const ok=await deliver(`print3d-backup-${today()}.json`,"application/json",JSON.stringify({app:"print3d-calc",v:7,S,mats,printers,spools,logo,draft,jobs,log,shop,prods,exps,invs,pro,audit,webSync:typeof collectWebSyncBackup==="function"?collectWebSyncBackup():undefined,ideas:typeof collectIdeasBackup==="function"?collectIdeasBackup():undefined,shopifySync:typeof collectShopifySyncBackup==="function"?collectShopifySyncBackup():undefined}));
  if(ok){S.lastBackup=Date.now();writeLS(K.set,S);renderLastBk();renderHome();toast("تمام، أخذت نسخة احتياطية ✓")}
  return ok;
};
/* Weekly backup reminder (V8.7.7): shown when there is anything worth
   losing and no backup in the last 7 days. Service orders (invitations,
   styling, website/WhatsApp/Shopify drafts) and financial documents count
   as data too — before this, a device holding only service orders never
   showed the reminder. Pure: no DOM, no storage. */
function backupReminder({jobs,spools,exps,invs,serviceDrafts,ownerOps,lastBackup,now}){
  const n=a=>Array.isArray(a)?a.length:0;
  const hasData=n(jobs)+n(spools)+n(exps)+n(invs)+n(serviceDrafts)+n(ownerOps?.events)>0;
  const lb=Number(lastBackup)>0?Number(lastBackup):0;
  const ago=lb?Math.max(0,Math.floor((now-lb)/864e5)):null;
  return {show:hasData&&(ago==null||ago>=7),ago};
}
function renderLastBk(){const lb=num(S.lastBackup);$("lastBk").textContent=lb?`آخر نسخة: ${ymd(new Date(lb))}.`:"ما خذت نسخة للحين."}
$("expCsv").onclick=()=>{
  if(!allowed("view.finance","تصدير بيانات الطلبات المالية"))return;
  if(!jobs.length){toast("ما فيه طلبات للتصدير");return}
  const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;
  const rows=[["التاريخ","الطلب","الجوال","الحالة","موعد التسليم","القطع","عدد القطع","الوزن (g)","الوقت (ساعة)","التكلفة","السعر","الربح","المدفوع","الباقي","العملة"]]
    .concat(jobs.map(j=>{const R=j.R;return [j.date,j.name,j.phone||"",STATUS[j.st],j.due||"",R.items.map(i=>`${i.name||"قطعة"} ${i.mat}×${i.q}`).join(" | "),R.q,R.w.toFixed(0),R.h.toFixed(2),R.totalCost.toFixed(2),R.total.toFixed(2),(R.total-R.totalCost).toFixed(2),num(j.paid).toFixed(2),restOf(j).toFixed(2),R.cur]}));
  deliver(`print3d-orders-${today()}.csv`,"text/csv","﻿"+rows.map(r=>r.map(q).join(",")).join("\r\n"));
};

/* BEGIN BACKUP SAFETY HELPERS */
function inspectBackup(d){
  const record=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
  const owns=k=>Object.prototype.hasOwnProperty.call(d,k);
  const fail=msg=>{throw new Error(msg)};
  if(!record(d)||d.app!=="print3d-calc")fail("اختر ملف نسخة احتياطية JSON صادر من INCIRA");
  const v=d.v==null?1:Number(d.v);
  if(!Number.isInteger(v)||v<1||v>7)fail("إصدار النسخة غير مدعوم في هذا الإصدار من التطبيق");
  const arrays=["mats","printers","spools","log","shop","prods","exps","invs","jobs"];
  if(![...arrays,"S","settings","logo"].some(owns))fail("ملف النسخة ما يحتوي بيانات قابلة للاستعادة");
  for(const k of arrays)if(owns(k)&&(!Array.isArray(d[k])||!d[k].every(record)))fail("بيانات غير صالحة في قسم "+k);
  for(const k of ["S","settings"])if(owns(k)&&!record(d[k]))fail("إعدادات النسخة غير صالحة");
  if(owns("logo")&&typeof d.logo!=="string")fail("شعار النسخة غير صالح");
  if(owns("mats")&&(!d.mats.length||!d.mats.every(m=>typeof m.n==="string"&&m.n.trim()&&Number.isFinite(+m.p)&&+m.p>=0&&Number.isFinite(+m.d)&&+m.d>0)))fail("بيانات المواد غير صالحة");
  if(owns("printers")&&(!d.printers.length||!d.printers.every(p=>p.id&&typeof p.name==="string")))fail("بيانات الطابعات غير صالحة");
  if(owns("spools"))for(const [i,s] of d.spools.entries()){
    if(!s.id)fail("بيانات البكرات غير صالحة: معرّف البكرة رقم "+(i+1)+" مفقود");
    if(typeof s.mat!=="string"||!s.mat.trim())fail("بيانات البكرات غير صالحة: مادة البكرة رقم "+(i+1)+" مفقودة");
  }
  if(owns("jobs")&&!d.jobs.every(j=>j.id&&record(j.R)))fail("بيانات الطلبات غير صالحة");
  if(owns("invs")&&!d.invs.every(x=>x.id&&x.no&&(x.kind==="inv"||x.kind==="rcp")))fail("بيانات المستندات غير صالحة");
  if(owns("pro")&&(!record(d.pro)||d.pro.users!=null&&(!Array.isArray(d.pro.users)||!d.pro.users.every(u=>record(u)&&u.id&&typeof u.name==="string"))||d.pro.tasks!=null&&(!Array.isArray(d.pro.tasks)||!d.pro.tasks.every(t=>record(t)&&t.id))||d.pro.acc!=null&&(!Array.isArray(d.pro.acc)||!d.pro.acc.every(a=>record(a)&&a.id&&typeof a.name==="string"))))fail("بيانات المستخدمين أو المهام غير صالحة");
  if(owns("pro")&&d.pro.ownerOps!==undefined)IncOwnerCore.opsMerge(pro.ownerOps,d.pro.ownerOps);
  if(owns("audit")&&(!Array.isArray(d.audit)||!d.audit.every(a=>record(a)&&a.id)))fail("سجل العمليات غير صالح");
  if(owns("webSync")&&d.webSync!=null){
    if(!record(d.webSync)||!record(d.webSync.users))fail("بيانات مزامنة طلبات الموقع غير صالحة");
    for(const u of Object.values(d.webSync.users))if(!record(u)||!Array.isArray(u.refs)||u.refs.length>5000||!u.refs.every(r=>typeof r==="string"&&r&&r.length<=200))fail("بيانات مزامنة طلبات الموقع غير صالحة");
  }
  const replaces=[],merges=[];
  if(v>=4&&owns("S")||v<4&&owns("settings"))replaces.push("الإعدادات");
  if(v>=4&&owns("printers"))replaces.push("الطابعات");
  if(v>=4&&owns("spools"))replaces.push("البكرات ("+d.spools.length+")");
  if(v>=4&&typeof d.logo==="string"&&d.logo.startsWith("data:image/"))replaces.push("الشعار");
  for(const [k,label] of [["mats","المواد"],["log","سجل المخزون"],["shop","قائمة المشتريات"],["prods","المنتجات"]])if(owns(k))replaces.push(label);
  for(const [k,label] of [["jobs","الطلبات"],["exps","المصاريف"],["invs","الفواتير والسندات"],["audit","سجل العمليات"]])if(owns(k))merges.push(label+" ("+d[k].length+")");
  if(owns("pro")&&Array.isArray(d.pro.users)&&d.pro.users.length)replaces.push("المستخدمين ("+d.pro.users.length+")");
  if(owns("pro")&&d.pro.serviceDrafts!=null&&(!Array.isArray(d.pro.serviceDrafts)||!d.pro.serviceDrafts.every(x=>record(x)&&typeof x.id==="string"&&typeof x.name==="string"&&typeof x.user==="string"&&["event","invite","gift","design","other"].includes(x.type)&&Number.isFinite(x.price)&&Number.isFinite(x.paid)&&x.price>=0&&x.paid>=0&&x.paid<=x.price&&(x.cost==null||Number.isFinite(x.cost)&&x.cost>=0)&&Array.isArray(x.fields)&&x.fields.every(f=>record(f)&&typeof f.label==="string"&&typeof f.value==="string"))))fail("مسودات الخدمات غير صالحة");
  if(owns("pro")&&Array.isArray(d.pro.acc)&&d.pro.acc.length)replaces.push("الإكسسوارات ("+d.pro.acc.length+")");
  if(owns("pro")&&Array.isArray(d.pro.tasks)&&d.pro.tasks.length)merges.push("المهام ("+d.pro.tasks.length+")");
  if(owns("pro")&&d.pro.ownerOps!==undefined)merges.push("سجل تشغيل الورشة");
  if(owns("webSync")&&record(d.webSync)&&record(d.webSync.users)){const n=Object.values(d.webSync.users).reduce((s,u)=>s+(record(u)&&Array.isArray(u.refs)?u.refs.length:0),0);if(n)merges.push("مراجع طلبات الموقع ("+n+")")}
  if(!replaces.length&&!merges.length)fail("ملف النسخة ما يحتوي أقسام قابلة للاستعادة");
  return {version:v,replaces,merges};
}
function backupInventoryConflict(d){
  const localServices=Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[];
  const savedServices=Array.isArray(d.pro?.serviceDrafts)?d.pro.serviceDrafts:[];
  const localById=new Map(localServices.map(x=>[x.id,x]));
  const savedById=new Map(savedServices.map(x=>[x.id,x]));
  const replacesAcc=Array.isArray(d.pro?.acc);
  const conflict={name:"مخزون طلبات الخدمات"};
  const fulfilled=x=>!!x?.fulfilledAt;
  const serviceFootprint=x=>JSON.stringify([x.user,x.fulfilledAt,x.stockCost,x.stockUsage]);
  for(const saved of savedServices){
    const current=localById.get(saved.id);
    if(current&&(fulfilled(saved)||fulfilled(current))&&serviceFootprint(saved)!==serviceFootprint(current))return conflict;
    if(fulfilled(saved)&&!current&&!replacesAcc)return conflict;
  }
  if(replacesAcc&&localServices.some(fulfilled)){
    if(localServices.some(x=>fulfilled(x)&&(!savedById.has(x.id)||serviceFootprint(savedById.get(x.id))!==serviceFootprint(x))))return conflict;
    const signature=items=>JSON.stringify(items.map(a=>[String(a.id),num(a.qty),num(a.price),String(a.unit||"حبة")]).sort((a,b)=>a[0].localeCompare(b[0])));
    if(!Array.isArray(pro.acc)||signature(d.pro.acc)!==signature(pro.acc))return conflict;
  }
  // Replacing an older stock snapshot while keeping newer local orders would
  // disconnect delivered/printing orders from the grams they consumed.
  if(!Array.isArray(d.spools)&&!Array.isArray(d.log))return null;
  const incoming=new Map((Array.isArray(d.jobs)?d.jobs:[]).map(j=>[String(j.id),j]));
  const footprint=j=>JSON.stringify({
    used:!!j.used,
    ded:(Array.isArray(j.ded)?j.ded:[])
      .filter(x=>x&&x.id&&num(x.g)>0)
      .map(x=>[String(x.id),+num(x.g).toFixed(3)])
      .sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1])
  });
  const hasHistory=j=>!!j.used||Array.isArray(j.ded)&&j.ded.some(x=>num(x&&x.g)>0);
  const stockSignature=list=>JSON.stringify((Array.isArray(list)?list:[])
    .map(s=>[String(s.id),String(s.mat||""),+num(s.left).toFixed(3)])
    .sort((a,b)=>a[0].localeCompare(b[0])));
  const logSignature=list=>JSON.stringify(Array.isArray(list)?list:[]);
  const incomingSpoolIds=new Set((Array.isArray(d.spools)?d.spools:spools).map(s=>String(s.id)));
  for(const saved of incoming.values())if(hasHistory(saved)){
    if(!Array.isArray(saved.ded)||!saved.ded.length)return saved;
    if(saved.ded.some(x=>!incomingSpoolIds.has(String(x&&x.id))))return saved;
  }
  for(const current of jobs){
    if(!hasHistory(current))continue;
    const saved=incoming.get(String(current.id));
    if(!saved||footprint(saved)!==footprint(current))return current;
  }
  // When local consumed orders survive the merge, replacing their stock or
  // movement snapshot is safe only if the inventory-critical values match.
  if(jobs.some(hasHistory)){
    if(Array.isArray(d.spools)&&stockSignature(d.spools)!==stockSignature(spools))return {name:"المخزون الحالي"};
    if(Array.isArray(d.log)&&logSignature(d.log)!==logSignature(log))return {name:"سجل المخزون الحالي"};
  }
  return null;
}
function assertBackupInventoryTimeline(d){
  const conflict=backupInventoryConflict(d);
  if(conflict)throw new Error(`لا يمكن استعادة مخزون أقدم مع وجود طلب أحدث (${conflict.name||"طلب محفوظ"}). صدّر نسخة حالية أو استعد النسخة على جهاز فارغ.`);
}
// Prepare all serialized values before writing. If a write fails, restore keys changed so far.
function commitBackupStorage(storage,entries){
  const prepared=entries.map(([key,value])=>({key,previous:storage.getItem(key),next:JSON.stringify(value)}));
  const changed=[];
  function rollback(){
    const failures=[];
    for(const x of [...changed].reverse())try{
      if(x.previous===null)storage.removeItem(x.key);
      else storage.setItem(x.key,x.previous);
    }catch(e){failures.push(x)}
    // Retry after other keys have been restored/freed. Never delete original values.
    let failed=false;
    for(const x of failures)try{
      if(x.previous===null)storage.removeItem(x.key);
      else storage.setItem(x.key,x.previous);
    }catch(e){failed=true}
    if(failed){const err=new Error("تعذر التراجع عن الحفظ");err.rollbackFailed=true;throw err}
  }
  try{
    for(const x of prepared){if(x.next===x.previous)continue;storage.setItem(x.key,x.next);changed.push(x)}
  }catch(err){
    rollback();
    throw err;
  }
  return rollback;
}
function persistEntries(entries){
  if(storageBlocked)throw new Error("الحفظ متوقف لحماية البيانات");
  if(typeof ledgerWriteBlocked==="function"&&ledgerWriteBlocked()){ledgerBlockedNotice();return null}
  let out;
  try{out=commitBackupStorage(localStorage,entries)}
  catch(e){if(e.rollbackFailed)blockStorage("تعذر الحفظ واستعادة بعض القيم السابقة. احتفظ بنسخة إنقاذ الآن.");throw e}
  if(typeof ledgerSoon==="function")ledgerSoon();
  if(typeof ordNoSoon==="function")ordNoSoon();
  return out;
}
/* END BACKUP SAFETY HELPERS */
function captureBackupState(){return {S,mats,printers,spools,logo,draft,jobs,log,shop,prods,exps,invs,pro,audit}}
function assignBackupState(state){({S,mats,printers,spools,logo,draft,jobs,log,shop,prods,exps,invs,pro,audit}=state)}
function persistImportedState(){
  return persistEntries([[K.set,S],[K.mats,mats],[K.prn,printers],[K.spl,spools],[K.logo,logo],[K.draft,draft],[K.jobs,jobs],[K.log,log],[K.shop,shop],[K.prod,prods],[K.exp,exps],[K.inv,invs],[K.pro,pro],[K.audit,audit]]);
}
function renderImportedState(){fillSettings();fillTop();renderParts();recalc();refreshAll()}
let lastImportReconciled=0;
let lastImportDocConflicts=0;
/* ----- currency conversion + document-state conflicts on restore (V8.5.3) -----
   A backup carries the currency it was made in. Restoring it into a shop
   whose currency differs must CONVERT the incoming amounts at an explicit
   rate the owner supplies in the preview — never silently relabel them
   (the pre-V8.5.3 behaviour) and never guess a rate: without one the
   restore is refused before anything changes. Local records are already
   in the shop currency and are never touched by the conversion. */
function backupCurOf(d){
  if(!d||typeof d!=="object")return "";
  const c=(d.S&&d.S.cur)||(d.settings&&d.settings.cur);
  if(typeof c==="string"&&c.trim())return c.trim().slice(0,12);
  for(const x of (Array.isArray(d.invs)?d.invs:[]))if(x&&typeof x.cur==="string"&&x.cur.trim())return x.cur.trim().slice(0,12);
  for(const j of (Array.isArray(d.jobs)?d.jobs:[]))if(j&&j.R&&typeof j.R.cur==="string"&&j.R.cur.trim())return j.R.cur.trim().slice(0,12);
  for(const x of (Array.isArray(d.exps)?d.exps:[]))if(x&&typeof x.cur==="string"&&x.cur.trim())return x.cur.trim().slice(0,12);
  return "";
}
// Currency is a free-text label in this app (the shipped default is
// «درهم»), so one currency can arrive under several spellings — «AED»
// and «درهم» are the same money, not two currencies. Conversion (and
// its mandatory rate) applies only when the canonical currencies
// genuinely differ.
const CUR_ALIASES={"AED":"AED","درهم":"AED","د.إ":"AED","دإ":"AED","DIRHAM":"AED","DIRHAMS":"AED",
"SAR":"SAR","ر.س":"SAR","ريال":"SAR","ريال سعودي":"SAR","SAUDI RIYAL":"SAR",
"KWD":"KWD","د.ك":"KWD","دينار":"KWD","دينار كويتي":"KWD",
"QAR":"QAR","ر.ق":"QAR","ريال قطري":"QAR",
"OMR":"OMR","ر.ع":"OMR","ريال عماني":"OMR",
"BHD":"BHD","د.ب":"BHD","دينار بحريني":"BHD",
"USD":"USD","دولار":"USD","$":"USD","US DOLLAR":"USD",
"EUR":"EUR","يورو":"EUR","€":"EUR","GBP":"GBP","£":"GBP","جنيه إسترليني":"GBP"};
function curKey(c){const t=String(c||"").trim().replace(/\s+/g," ");return CUR_ALIASES[t]||CUR_ALIASES[t.toUpperCase()]||t.toUpperCase()}
function convBackupDoc(x,fx,cur){
  const c=clone(x), m=v=>v==null?v:+(((parseFloat(v)*fx)||0).toFixed(2));   // parseFloat keeps signed amounts (discount adjustments) and leading-number strings; non-numeric input converts to 0, never NaN (V8.5.4)
  for(const k of ["amt","total","paid","sub","vat","applied","paidDelta"])if(c[k]!=null)c[k]=m(c[k]);
  if(Array.isArray(c.lines))for(const l of c.lines)if(l&&l.amt!=null)l.amt=m(l.amt);
  if(Array.isArray(c.adj))for(const a of c.adj)if(a&&a.amt!=null)a.amt=m(a.amt);
  c.cur=cur;
  return c;
}
// Next free document number of a kind over an arbitrary list (the live
// nextNo reads the global ledger; a merge needs it over the working one).
function nextNoFor(kind,list){
  const pre=kind==="rcp"?"RCP":(String(S.invPrefix||"").trim().replace(/[^A-Za-z0-9]/g,"").toUpperCase().slice(0,8)||"INV");
  let n=0;for(const d of list)if(d&&d.kind===kind){const m=String(d.no).match(/(\d+)$/);if(m)n=Math.max(n,+m[1])}
  return `${pre}-${String(n+1).padStart(4,"0")}`;
}
function applyImportedBackup(d,fxRate){
  inspectBackup(d);
  assertBackupInventoryTimeline(d);
  // Currency conversion at import (V8.5.3): a backup made in another
  // currency is converted at the rate the owner entered in the preview.
  // No rate -> no restore: relabelling foreign amounts as shop currency
  // (the old behaviour) would silently falsify every financial record.
  const currencies=new Set([d.S?.cur,d.settings?.cur,...(d.invs||[]).map(x=>x?.cur),...(d.jobs||[]).map(x=>x?.R?.cur),...(d.exps||[]).map(x=>x?.cur),...(d.pro?.serviceDrafts||[]).map(x=>x?.cur)].filter(x=>typeof x==="string"&&x.trim()).map(curKey));
  if(currencies.size>1)throw new Error("النسخة تحتوي عملات مختلطة؛ لا يمكن تحويلها بسعر واحد");
  const shopCur=S.cur, bCur=backupCurOf(d), fxNeeded=!!(bCur&&shopCur&&curKey(bCur)!==curKey(shopCur));
  const fx=fxNeeded?num(fxRate):1;
  if(fxNeeded&&!(fx>0))throw new Error(`عملة النسخة (${bCur}) مختلفة عن عملة المتجر (${shopCur}) — حدّد سعر التحويل في معاينة الاستعادة حتى تُحوَّل المبالغ بدل ترحيلها بعملة خاطئة`);
  const before=captureBackupState();
  let rollback=null;
  try{
    // Work on a clone so an error never mutates the previous in-memory records.
    assignBackupState(clone(before));
    if(d.v>=4){
      if(d.S)S={...SET_DEF,...d.S};
      S.cur=shopCur;   // amounts are converted INTO the shop currency; the shop keeps its own
      if(Array.isArray(d.printers)&&d.printers.length)printers=d.printers;
      if(Array.isArray(d.spools))spools=d.spools;
      if(typeof d.logo==="string"&&d.logo.startsWith("data:image/"))logo=d.logo;
    }else if(d.settings){for(const k of Object.keys(SET_DEF))if(d.settings[k]!=null)S[k]=String(d.settings[k]);S.cur=shopCur}
    if(Array.isArray(d.mats)&&d.mats.every(m=>m&&typeof m.n==="string"&&isFinite(+m.p)&&isFinite(+m.d)))mats=d.mats.map(m=>({n:m.n,d:+m.d,p:fxNeeded?+(+m.p*fx).toFixed(2):+m.p,...(m.min!=null?{min:+m.min}:{})}));
    if(Array.isArray(d.log))log=d.log;
    if(Array.isArray(d.shop))shop=d.shop;
    if(Array.isArray(d.prods))prods=d.prods;
    if(Array.isArray(d.exps)){const have=new Set(exps.map(x=>x.id));for(const x of d.exps){if(x&&x.id&&!have.has(x.id)&&num(x.amt)>0&&typeof x.title==="string"){exps.push({id:String(x.id),t:/^\d{4}-\d{2}-\d{2}$/.test(x.t)?x.t:today(),ts:num(x.ts),title:x.title.slice(0,80),amt:fxNeeded?+(num(x.amt)*fx).toFixed(2):num(x.amt),cat:EXP_CATS.includes(x.cat)?x.cat:"أخرى",cur:typeof x.cur==="string"?x.cur.slice(0,12):S.cur});have.add(x.id)}}}
    // Document merge with state-conflict resolution (V8.5.3): documents
    // still merge by id, but when the two copies disagree about the void
    // state the CANCELLATION wins — in both directions. A void is a
    // deliberate, audited act: a restore must neither resurrect a locally
    // voided document (it would double-count its payment) nor silently
    // keep active a document the backup says was cancelled (its payment
    // is backed out below, once orders have merged). A brand-new document
    // whose number collides with an existing one is renumbered — numbers
    // are never reused — with the change recorded in its history.
    const adoptedVoidRcps=[]; let docConflicts=0;
    const touchedJobs=new Set(),touchedSvcs=new Set();   // records this backup actually carries — the over-total guard below is scoped to them (V8.5.4)
    if(Array.isArray(d.invs)){const byId=new Map(invs.map(x=>[x.id,x]));for(const raw of d.invs){
      if(!(raw&&raw.id&&raw.no&&(raw.kind==="inv"||raw.kind==="rcp")))continue;
      const x=fxNeeded?convBackupDoc(raw,fx,shopCur):raw, local=byId.get(x.id);
      if(x.job)touchedJobs.add(x.job);if(x.svc)touchedSvcs.add(x.svc);
      if(!local){
        if(invs.some(o=>o&&o.id!==x.id&&o.kind===x.kind&&o.no===x.no)){
          const nn=nextNoFor(x.kind,invs);
          x.hist=[...(Array.isArray(x.hist)?x.hist:[]),{t:Date.now(),by:"",text:`أعيد ترقيمها عند الاستيراد من ${x.no} إلى ${nn} لتفادي تعارض الرقم مع مستند موجود`}];
          x.no=nn; docConflicts++;
        }
        invs.push(x); byId.set(x.id,x); continue;
      }
      if(!!local.void===!!x.void)continue;   // same state: the local copy stands
      if(x.void){   // the backup's cancellation is adopted
        local.void=true;
        local.hist=[...(Array.isArray(local.hist)?local.hist:[]),...(Array.isArray(x.hist)?x.hist:[]),{t:Date.now(),by:"",text:"اعتُمد إلغاء المستند من النسخة الاحتياطية"}];
        if(local.kind==="rcp")adoptedVoidRcps.push(local);
        docConflicts++;
      }
      // local void + backup active: the local cancellation stands.
    }invs.sort((a,b)=>num(b.ts)-num(a.ts))}
    if(d.pro&&typeof d.pro==="object"){
      if(d.pro.ownerOps!==undefined)pro.ownerOps=IncOwnerCore.opsMerge(pro.ownerOps,d.pro.ownerOps);
      if(Array.isArray(d.pro.users)&&d.pro.users.length){pro.users=d.pro.users.map(u=>({id:String(u.id),name:String(u.name).slice(0,40),role:Object.hasOwn(PRO.ROLES,u.role)?u.role:"orders"}));if(!pro.users.some(u=>u.id===pro.cur))pro.cur=(pro.users.find(u=>u.role==="owner")||{}).id||""}
      if(isRecord(d.pro.cust)){for(const [k,v] of Object.entries(d.pro.cust))if(isRecord(v))pro.cust[String(k).slice(0,80)]={notes:String(v.notes||"").slice(0,300),prefs:String(v.prefs||"").slice(0,300),t:num(v.t)}}
      if(Array.isArray(d.pro.svc))pro.svc=d.pro.svc.filter(isRecord).map(PRO.cleanService);
      if(isRecord(d.pro.policy))pro.policy={deposit:String(d.pro.policy.deposit||"").slice(0,200),changes:String(d.pro.policy.changes||"").slice(0,200),delivery:String(d.pro.policy.delivery||"").slice(0,200)};
      if(Array.isArray(d.pro.serviceDrafts)){const have=new Set((pro.serviceDrafts||[]).map(x=>x.id));if(!Array.isArray(pro.serviceDrafts))pro.serviceDrafts=[];for(const x of d.pro.serviceDrafts)if(!have.has(x.id)){const rec=clone(x);if(fxNeeded){for(const k of ["price","paid","cost","stockCost"])if(rec[k]!=null)rec[k]=+(num(rec[k])*fx).toFixed(2);if(rec.cur)rec.cur=S.cur;}pro.serviceDrafts.push(rec);have.add(x.id);touchedSvcs.add(x.id)}}
      if(Array.isArray(d.pro.acc))pro.acc=d.pro.acc.map(a=>({id:String(a.id),name:String(a.name).slice(0,60),qty:num(a.qty),unit:String(a.unit||"حبة").slice(0,12),min:num(a.min),price:fxNeeded?+(num(a.price)*fx).toFixed(2):num(a.price)}));
      if(Array.isArray(d.pro.tasks)){const have=new Set(pro.tasks.map(t=>t.id));for(const t of d.pro.tasks)if(t&&t.id&&!have.has(t.id)&&typeof t.text==="string"){pro.tasks.push({id:String(t.id),text:t.text.slice(0,160),t:num(t.t),done:!!t.done});have.add(t.id)}}
    }
    if(Array.isArray(d.audit)){const have=new Set(audit.map(a=>a.id));for(const a of d.audit)if(a&&a.id&&!have.has(a.id)&&typeof a.text==="string"){audit.push({id:String(a.id),t:num(a.t),by:String(a.by||"").slice(0,40),role:String(a.role||""),...(typeof a.job==="string"&&a.job?{job:String(a.job).slice(0,40)}:{}),text:a.text.slice(0,300)});have.add(a.id)}audit.sort((a,b)=>num(b.t)-num(a.t));if(audit.length>1000)audit.length=1000}
    let added=0;
    if(Array.isArray(d.jobs)){const have=new Set(jobs.map(j=>j.id));for(const j of d.jobs){if(j&&j.id&&j.R&&!have.has(j.id)){migrateJob(j);if(fxNeeded){const m=v=>v==null?v:+(((parseFloat(v)*fx)||0).toFixed(2));j.R.total=m(j.R.total);j.R.totalCost=m(j.R.totalCost);if(Array.isArray(j.R.adj))j.R.adj=j.R.adj.map(a=>Array.isArray(a)?[a[0],m(a[1])]:a);if(Array.isArray(j.R.bd))j.R.bd=j.R.bd.map(p=>Array.isArray(p)?[p[0],+((num(p[1])*fx).toFixed(3))]:p);if(j.paid!=null)j.paid=m(j.paid);if(j.d&&j.d.paid){const pv=parseFloat(j.d.paid);if(isFinite(pv))j.d.paid=String(+(pv*fx).toFixed(2))}}jobs.push(j);touchedJobs.add(j.id);added++}}jobs.sort((a,b)=>String(b.date).localeCompare(String(a.date)))}
    // Adopted cancellations back their payment out (V8.5.3): a receipt the
    // backup voided no longer counts, so the linked order's paid drops by
    // exactly what that receipt applied — clamped to [0, total] — and the
    // moved amount is stored on the document as paidDelta, so a later
    // un-void from the ledger restores exactly the same amount. Runs after
    // orders merge and before the raise-to-cover reconciliation below.
    for(const doc of adoptedVoidRcps){
      const applied=doc.applied!=null?num(doc.applied):num(doc.amt);
      if(!(applied>0))continue;
      let rec=null,total=0;
      if(doc.job){rec=jobs.find(j=>j.id===doc.job);total=rec&&rec.R?num(rec.R.total):0}
      else if(doc.svc){rec=(Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[]).find(r=>r.id===doc.svc);total=rec?num(rec.price):0}
      if(!rec)continue;
      const before=num(rec.paid);
      rec.paid=+Math.min(total,Math.max(0,before-applied)).toFixed(2);
      const moved=+(before-num(rec.paid)).toFixed(2);
      if(moved>0){doc.paidDelta=moved;if(doc.job&&rec.d)rec.d.paid=String(num(rec.paid)||"")}
    }
    lastImportDocConflicts=docConflicts;
    // One currency everywhere (V8.5.2): documents and expenses take the
    // shop currency of the merged settings, exactly like orders do via
    // migrateJob. Since V8.5.3 a foreign-currency backup's amounts have
    // already been converted into that currency at merge time (above),
    // so this relabel never falsifies an amount.
    for(const x of invs)if(x)x.cur=S.cur;
    for(const x of exps)if(x)x.cur=S.cur;
    // Invoice/payment consistency after a merge (V8.5.2): documents merge by
    // id but an order that already existed locally keeps its own paid — so a
    // backup can bring active receipts for it that its paid does not cover.
    // Receipts are proof of payment: raise paid to cover them (never above
    // the order total), for print jobs and service orders alike. Re-importing
    // the same backup changes nothing (ids already merged, sums unchanged).
    // Over-total guard (ChatGPT's conflict guard, scoped by Sara in V8.5.4):
    // receipts a backup carries that exceed their order's total reject the
    // whole restore atomically — but only for records this backup actually
    // touches. A pre-existing local over-total state (e.g. a total reduced
    // after full payment) never blocks an unrelated import; the
    // reconciliation below still caps its paid at the total.
    const rcpTotal=(key,id)=>invs.reduce((s,x)=>s+(x&&x.kind==="rcp"&&!x.void&&x[key]===id?num(x.amt):0),0);
    for(const j of jobs)if(j&&j.R&&touchedJobs.has(j.id)&&(rcpTotal("job",j.id)>num(j.R.total)+0.005||num(j.paid)>num(j.R.total)+0.005))throw new Error("تعارض سندات القبض مع إجمالي الطلب");
    for(const r of (pro.serviceDrafts||[]))if(r&&touchedSvcs.has(r.id)&&(rcpTotal("svc",r.id)>num(r.price)+0.005||num(r.paid)>num(r.price)+0.005))throw new Error("تعارض سندات القبض مع إجمالي الخدمة");
    let reconciled=0;
    for(const j of jobs){if(!j||!j.R||!touchedJobs.has(j.id))continue;const want=+Math.min(Math.max(num(j.paid),rcpTotal("job",j.id)),num(j.R.total)).toFixed(2);if(Math.abs(want-num(j.paid))>0.005){j.paid=want;if(j.d)j.d.paid=String(want||"");if(draft.editId===j.id)draft.paid=String(want||"");reconciled++}}
    for(const r of (Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[])){if(!r||!touchedSvcs.has(r.id))continue;const want=+Math.min(Math.max(num(r.paid),rcpTotal("svc",r.id)),num(r.price)).toFixed(2);if(Math.abs(want-num(r.paid))>0.005){r.paid=want;reconciled++}}
    lastImportReconciled=reconciled;
    spools.forEach(s=>{if(s.empty==null)s.empty=num(S.emptyG,250)});
    if(!printers.some(p=>p.id===draft.printer))draft.printer=printers[0].id;
    rollback=persistImportedState();
    renderImportedState();
    // Web-sync tombstones (F2): merge the backup's refs into this device's
    // sync storage so an order deleted on the source device stays deleted
    // here. Best-effort and strictly after the state commit: a failure
    // here must never fail or roll back the restore itself.
    if(d.webSync&&typeof mergeWebSyncBackup==="function"){try{mergeWebSyncBackup(d.webSync)}catch(e){}}
    if(d.shopifySync&&typeof mergeShopifySyncBackup==="function"){try{mergeShopifySyncBackup(d.shopifySync)}catch(e){}}
    if(d.ideas&&typeof mergeIdeasBackup==="function"){try{mergeIdeasBackup(d.ideas)}catch(e){}}
    return added;
  }catch(err){
    let rollbackFailed=false;
    try{if(rollback)rollback()}catch(e){rollbackFailed=true}
    assignBackupState(before);
    try{renderImportedState()}catch(e){}
    if(rollbackFailed){blockStorage("تعذر التراجع عن الحفظ. احتفظ بنسخة إنقاذ الآن.");throw new Error("تعذر التراجع عن الحفظ؛ لا تعِد الاستيراد قبل مراجعة النسخة الاحتياطية")}
    throw err;
  }
}
$("impFile").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value="";if(!f)return;
  let d,summary;
  try{d=JSON.parse(await f.text());summary=inspectBackup(d);assertBackupInventoryTimeline(d)}
  catch(err){toast(err instanceof SyntaxError?"الملف ليس نسخة JSON صالحة":(err.message||"النسخة غير صالحة"));return}
  const row=(title,items)=>items.length?`<p class="note"><b>${esc(title)}</b> ${esc(items.join("، "))}</p>`:"";
  const bCur=backupCurOf(d), fxMismatch=!!(bCur&&S.cur&&bCur!==S.cur);
  sheet("معاينة استعادة النسخة",`
    <p class="note">${esc(f.name)} · إصدار ${summary.version}</p>
    <p class="note">لم تتغير بياناتك بعد. راجع ما سيحدث قبل الاستعادة.</p>
    ${row("ستتغير أو تُستبدل:",summary.replaces)}
    ${row("ستُدمج دون تكرار المعرّفات:",summary.merges)}
    ${fxMismatch?`<p class="note bad">عملة النسخة (${esc(bCur)}) مختلفة عن عملة متجرك (${esc(S.cur)}): ستُحوَّل مبالغ النسخة إلى عملة المتجر بسعر التحويل التالي، وبياناتك الحالية تبقى مبالغها كما هي. بدون سعر تحويل صحيح لن تتم الاستعادة.</p><div class="in"><input data-o="fx" type="number" inputmode="decimal" min="0" step="any" placeholder="سعر التحويل: 1 ${esc(bCur)} = ؟ ${esc(S.cur)}"></div>`:""}
    <p class="note">مسودة الحاسبة الحالية تبقى محفوظة. احفظ نسخة من بياناتك الحالية أولاً إذا عندك بيانات مهمة.</p>
    <div class="btnrow"><button type="button" class="btn2" data-o="save">حفظ نسخة حالية</button><button type="button" class="btn2" data-o="cancel">إلغاء</button></div>
    <button type="button" class="btn2 warn full" data-o="apply" style="margin-top:10px">تأكيد الاستعادة</button>
  `,body=>{
    body.querySelector('[data-o="save"]').onclick=()=>$("expJson").click();
    body.querySelector('[data-o="cancel"]').onclick=closeSheet;
    const apply=body.querySelector('[data-o="apply"]');
    apply.onclick=()=>{
      if(!allowed("restore.backup","استعادة نسخة احتياطية"))return;
      const fxEl=body.querySelector('[data-o="fx"]');
      const fxRate=fxEl?parseFloat(fxEl.value):undefined;
      if(fxMismatch&&!(fxRate>0)){toast(`حدّد سعر تحويل صحيح من ${bCur} إلى ${S.cur} قبل الاستعادة`);return}
      apply.disabled=true;
      try{const added=applyImportedBackup(d,fxRate);closeSheet();toast(`تم الاستيراد · ${added} طلب جديد${lastImportReconciled?` · صُحّحت مدفوعات ${lastImportReconciled} طلب لتطابق سنداتها`:""}${lastImportDocConflicts?` · حُسم تعارض ${lastImportDocConflicts} مستند (الإلغاء يسود دائمًا، والأرقام لا تتكرر)`:""}`)}
      catch(err){
        closeSheet();
        // A successfully rolled-back quota failure is recoverable; do not block
        // normal UI or claim data safety when rollback itself failed.
        if(storageBlocked)return; // blockStorage already displays the rescue overlay.
        const quota=err?.name==="QuotaExceededError"||err?.name==="NS_ERROR_DOM_QUOTA_REACHED"||err?.code===22||err?.code===1014;
        toast(quota?"مساحة التخزين ممتلئة — لم تتغير بياناتك السابقة. وفّر مساحة ثم أعد المحاولة.":"تعذرت استعادة النسخة — لم تتغير بياناتك السابقة. راجع الملف ثم أعد المحاولة.");
      }
    };
  });
});
$("reset").onclick=()=>{
  const prev={S:clone(S),mats:clone(mats),printers:clone(printers)};
  S={...SET_DEF,shopName:S.shopName,shopLine:S.shopLine,shopWa:S.shopWa,shopAddr:S.shopAddr,vat:S.vat,trn:S.trn,invPrefix:S.invPrefix,invNote:S.invNote,payInfo:S.payInfo,license:S.license,stamp:S.stamp,legalName:S.legalName,shopCity:S.shopCity,shopEmirate:S.shopEmirate,shopCountry:S.shopCountry,lastBackup:S.lastBackup};mats=MAT_DEF.map(m=>({n:m[0],d:m[1],p:m[2]}));
  const keep=printers[0];printers=PRN_DEF();printers[0].id=keep.id;printers[0].name=keep.name;
  saveAll();fillSettings();fillTop();renderParts();recalc();refreshAll();
  toast("رجعت الأسعار والإعدادات المبدئية (الطلبات والمخزون ما تأثروا)","تراجع",()=>{S=prev.S;mats=prev.mats;printers=prev.printers;saveAll();fillSettings();fillTop();renderParts();recalc();refreshAll()});
};

/* ============ INCIRA PRO (v8): assistant, production queue, reports, users ============ */
const savePro=()=>writeLS(K.pro,pro);
const lvlCls={bad:"late",warn:"soon",ok:"paid"};
function renderTips(){
  const tips=PRO.assistantTips({jobs,spools,mats,acc:pro.acc,settings:{minMargin:S.minMargin,lowG:S.lowG,cur:S.cur},need:reservedBy(""),stock:stockByMat(),today:today()});
  $("tips").innerHTML=tips.map(t=>`<li class="tip ${esc(t.level)}"><span class="due ${lvlCls[t.level]||"ok"}">${t.level==="bad"?"مهم":t.level==="warn"?"انتبه":"تمام"}</span><p>${esc(t.text)}</p>${t.task&&!pro.tasks.some(x=>!x.done&&x.text===t.task)?`<button type="button" class="lnk sm" data-task="${esc(t.task)}">+ مهمة</button>`:""}</li>`).join("");
  const open=pro.tasks.filter(x=>!x.done);
  $("tasksBox").innerHTML=open.length?`<h3 class="h3">المهام</h3><ul class="tasks">${open.map(x=>`<li><label class="ck sm"><input type="checkbox" data-tdone="${esc(x.id)}"><span>${esc(x.text)}</span></label></li>`).join("")}</ul>`:"";
}
$("tips").addEventListener("click",e=>{const b=e.target.closest("button[data-task]");if(!b||storageBlocked)return;
  const before=clone(pro);try{pro.tasks.unshift({id:uid(),text:b.dataset.task.slice(0,160),t:Date.now(),done:false});savePro()}catch(err){pro=before;return}renderTips();toast("انضافت للمهام")});
$("tasksBox").addEventListener("change",e=>{const id=e.target.dataset.tdone;if(!id||storageBlocked)return;const t=pro.tasks.find(x=>x.id===id);if(!t)return;
  const before=clone(pro);try{t.done=true;t.doneAt=Date.now();savePro()}catch(err){pro=before;return}renderTips();toast("تمت المهمة ✓","تراجع",()=>{const x=pro.tasks.find(y=>y.id===id);if(x){x.done=false;savePro();renderTips()}})});

const PRIOT={high:"عاجل",normal:"عادي",low:"مو مستعجل"};
function renderQueue(){
  const q=PRO.productionQueue(jobs,printers,Date.now());
  $("queueCard").hidden=!q.length;if(!q.length)return;
  const total=q.reduce((a,x)=>a+x.hours,0);
  $("queueSum").textContent=`${q.length} طلب · ${hm(total)}`;
  $("queue").innerHTML=q.map(x=>{const j=jobs.find(y=>y.id===x.id);const pr=printers.find(p=>p.id===x.pid);
    return `<li data-id="${esc(j.id)}"><div class="qh"><b>${esc(j.name)}</b><span class="due ${j.st==="printing"?"soon":"ok"}">${esc(STATUS[j.st])}</span>${x.late?`<span class="due late">بيتأخر عن الموعد</span>`:""}${j.prio&&j.prio!=="normal"?`<span class="due ${j.prio==="high"?"late":"ok"}">${esc(PRIOT[j.prio])}</span>`:""}</div>
      <div class="o-m"><span>${esc(pr?pr.name:"")}</span><span class="num">${esc(hm(x.hours))}</span><span>يخلص تقريباً <b class="num">${esc(new Date(x.eta).toLocaleString("en-GB",{weekday:"short",hour:"2-digit",minute:"2-digit"}))}</b></span>${j.due?`<span class="num">التسليم ${esc(j.due)}</span>`:""}</div>
      <div class="o-n">${j.st==="printing"?`<button type="button" class="next" data-q="ok">نجحت الطباعة ←</button><button type="button" class="next alt" data-q="fail">فشلت</button>`:`<button type="button" class="next" data-q="start">ابدأ الإنتاج ←</button>`}<button type="button" class="lnk sm" data-q="prio">الأولوية: ${esc(PRIOT[j.prio||"normal"])}</button></div></li>`}).join("");
}
$("queue").addEventListener("click",e=>{
  const b=e.target.closest("button[data-q]");if(!b||storageBlocked)return;
  const j=jobs.find(x=>x.id===b.closest("li").dataset.id);if(!j)return;
  const a=b.dataset.q;
  if(a==="start")setStatus(j,"printing");
  if(a==="ok")printResultSheet(j);
  if(a==="fail")failSheet(jobFailPref(j));
  if(a==="prio"){if(!allowed("status.production","الأولوية"))return;const order=["normal","high","low"],before=clone(j);
    try{j.prio=order[(order.indexOf(j.prio||"normal")+1)%3];histAdd(j,`الأولوية: ${PRIOT[j.prio]}`);persistEntries([[K.jobs,jobs],[K.audit,audit]])}
    catch(err){Object.assign(j,before);return}renderQueue()}
});
// Success log with actual grams and time (spec §15): estimated vs actual stays on the order.
function printResultSheet(j){
  const estG=num(j.R.w),estH=num(j.R.h);
  sheet("نتيجة الطباعة",`<p class="note">«${esc(j.name)}» · التقدير <b class="num">${esc(fmt(estG,0))} g · ${esc(hm(estH))}</b>. اكتب الفعلي إذا يختلف (اختياري).</p>
    <div class="grid"><div><label>الوزن الفعلي</label><div class="in"><input name="g" type="number" inputmode="decimal" min="0" step="any" placeholder="${esc(fmt(estG,0))}"><span>غرام</span></div></div>
    <div><label>الوقت الفعلي</label><div class="in"><input name="h" type="number" inputmode="decimal" min="0" step="any" placeholder="${esc(estH.toFixed(2))}"><span>ساعة</span></div></div>
    <div class="full"><label>ملاحظة أو إعدادات ناجحة</label><div class="in"><input name="n" type="text" maxlength="160" placeholder="مثلاً: 0.2 مم، حشوة 15%"></div></div></div>
    <button type="button" class="btn2 pri2 full" data-o="ok">جاهز ✓</button>`,body=>{
    const v=k=>body.querySelector(`[name="${k}"]`).value;
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const live=jobs.find(x=>x.id===j.id);if(!live)return closeSheet();
      const g=num(v("g")),h=num(v("h")),note=v("n").trim().slice(0,160),before=clone(live);
      try{live.actual={g:g||null,h:h||null,note,t:Date.now()};
        histAdd(live,`نتيجة الطباعة: ${g?fmt(g,0)+" g":"الوزن كما التقدير"}${h?" · "+hm(h):""}${note?" · "+note:""}`);
        persistEntries([[K.jobs,jobs],[K.audit,audit]])}
      catch(err){Object.assign(live,before);closeSheet();return}
      closeSheet();setStatus(live,"ready");
    };
  });
}

let repKind="month";
// Confirmed service orders normalised for the unified report: actual cost =
// direct cost (0 while unknown) + stock cost deducted once at fulfilment.
// costKnown carries whether the direct cost was ever recorded, so the report
// can label profits as estimates instead of counting an unknown cost as zero.
const svcRepRows=()=>{const ymd=ms=>{const d=new Date(ms||0);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
  return (Array.isArray(pro.serviceDrafts)?pro.serviceDrafts:[]).filter(r=>IncOwnerCore.committedService(r)).map(r=>({date:ymd(r.confirmedAt||r.created),total:num(r.price),cost:(r.cost==null?0:num(r.cost))+num(r.stockCost),costKnown:r.cost!=null,paid:num(r.paid),cur:r.cur||S.cur,name:r.name,type:r.type}))};
function repData(kind){const r=PRO.periodRange(kind,Date.now()),sv=svcRepRows(),fx=finExps();return {r,sv,cur:PRO.reportAll(jobs.filter(IncOwnerCore.committed),sv,fx,r.from,r.to,S.cur),prev:PRO.reportAll(jobs.filter(IncOwnerCore.committed),sv,fx,r.prevFrom,r.prevTo,S.cur)}}
function renderRep(){
  renderOwnerForecast();
  if(!canFin("view.finance")){$("repStats").innerHTML="";$("repBest").innerHTML="";return}
  const {cur:R,prev:P}=repData(repKind);
  const delta=(a,b)=>b>0.005?` <em class="${a>=b?"good":"bad"} num">${a>=b?"+":""}${Math.round((a-b)/b*100)}%</em>`:"";
  $("repStats").innerHTML=`<div class="acc"><small>المبيعات (${esc(S.cur)})</small><b class="num">${esc(fmt(R.revenue,0))}</b>${delta(R.revenue,P.revenue)}</div>
    <div class="${R.netProfit<0?"late":""}"><small>${R.costComplete?"صافي الربح المحسوب":"صافي الربح (تقديري)"}</small><b class="num">${esc(fmt(R.netProfit,0))}</b>${delta(R.netProfit,P.netProfit)}</div>
    <div><small>تكلفة الطلبات + المصاريف</small><b class="num">${esc(fmt(R.cost+R.expenses,0))}</b></div>
    <div><small>غير محصّل</small><b class="num">${esc(fmt(R.receivable,0))}</b></div>`;
  const estNote=R.costComplete?"":`<p class="note bad">تنبيه: ${esc(fmt(R.unknownCost,0))} طلب بدون تكلفة معروفة — أرباحه محسوبة بدون تكلفة، فالربح المعروض تقديري لين تكتمل تكاليفه.</p>`;
  const bd=estNote+(R.services&&(R.services.orders||R.print.orders)?`<h3 class="h3">حسب النوع</h3><ul class="legend2l"><li><span>طباعة ثلاثية الأبعاد</span><b class="num">${esc(fmt(R.print.revenue,0))}</b><em class="num">الربح${R.print.costComplete?"":" (تقديري)"} ${esc(fmt(R.print.grossProfit,0))}</em></li><li><span>الخدمات</span><b class="num">${esc(fmt(R.services.revenue,0))}</b><em class="num">الربح${R.services.costComplete?"":" (تقديري)"} ${esc(fmt(R.services.grossProfit,0))}</em></li></ul>`:"");
  $("repBest").innerHTML=bd+(R.best.length?`<h3 class="h3">الأكثر ربحاً</h3><ul class="legend2l">${R.best.map(b=>`<li><span>${esc(b.name)}</span><b class="num">${esc(fmt(b.profit,0))}</b><em class="num">× ${esc(fmt(b.q,0))}</em></li>`).join("")}</ul>`:R.services&&R.services.orders?"":`<p class="note">ما فيه طلبات في هالفترة.</p>`);
  document.querySelectorAll("#repSeg button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.r===repKind)));
}
$("repSeg").addEventListener("click",e=>{const b=e.target.closest("button[data-r]");if(!b)return;repKind=b.dataset.r;renderRep()});
$("repCsv").onclick=()=>{
  if(!allowed("view.finance","تصدير التقرير"))return;
  const {r,cur:R,sv}=repData(repKind);
  const inR=s=>String(s||"")>=r.from&&String(s||"")<=r.to;
  const rows=[["الفترة",r.from+" → "+r.to],["المبيعات",R.revenue.toFixed(2)],["تكلفة الطلبات",R.cost.toFixed(2)],["المصاريف",R.expenses.toFixed(2)],["صافي الربح",R.netProfit.toFixed(2)],["حالة التكلفة",R.costComplete?"مكتملة":"تقديرية — "+R.unknownCost+" طلب بدون تكلفة معروفة"],["غير محصّل",R.receivable.toFixed(2)],
    ["مبيعات الطباعة",R.print.revenue.toFixed(2)],["ربح الطباعة",R.print.grossProfit.toFixed(2)],["مبيعات الخدمات",R.services.revenue.toFixed(2)],["تكلفة الخدمات",R.services.cost.toFixed(2)],["ربح الخدمات",R.services.grossProfit.toFixed(2)],[],
    ["التاريخ","الطلب","الحالة","السعر","التكلفة","الربح","المدفوع"]]
    .concat(jobs.filter(j=>IncOwnerCore.committed(j)&&j.R.cur===S.cur&&inR(j.date)).map(j=>[j.date,j.name,STATUS[j.st],j.R.total.toFixed(2),j.R.totalCost.toFixed(2),(j.R.total-j.R.totalCost).toFixed(2),num(j.paid).toFixed(2)]))
    .concat([[],["التاريخ","طلب خدمة","النوع","السعر","التكلفة","الربح","المدفوع"]])
    .concat(sv.filter(x=>x.cur===S.cur&&inR(x.date)).map(x=>[x.date,x.name,SVC_TYPES[x.type]||x.type||"",x.total.toFixed(2),x.cost.toFixed(2),(x.total-x.cost).toFixed(2),x.paid.toFixed(2)]));
  deliver(`incira-report-${repKind}-${today()}.csv`,"text/csv",PRO.toCSV(rows));
};

/* ---------- users (local profiles, not security) ---------- */
function renderUsers(){
  const u=curUser();
  $("usersBox").innerHTML=pro.users.length?`<ul class="plist">${pro.users.map(x=>`<li><button type="button" data-uid="${esc(x.id)}"><b>${esc(x.name)}${x.id===pro.cur?" ✓":""}</b><span>${esc(PRO.ROLES[x.role]||x.role)}</span></button></li>`).join("")}</ul>`:`<p class="note">ما فيه مستخدمين. التطبيق يشتغل بصلاحية المالك كاملة.</p>`;
  $("userPill").hidden=!pro.users.length;
  $("userPill").textContent=u?`${u.name} · ${PRO.ROLES[u.role]}`:"";
  const role=curRole();document.body.dataset.role=role;
  financeCheckReset();
  if(role!=="owner")$("devBox").textContent="";
  document.querySelectorAll("[data-v]").forEach(a=>{a.hidden=roleBlocksView(a.dataset.v)});
  $("assistCard").hidden=role!=="owner";
  $("startNew").hidden=!canFin("view.calc");
  $("svcDraftsBtn").hidden=!canFin("view.calc");
  const ub=document.querySelector('#fChips [data-f="unpaid"]');if(ub)ub.hidden=!canFin("pay");
  if(filter==="unpaid"&&!canFin("pay")){filter="open";document.querySelectorAll("#fChips button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.f==="open")))}
}
function roleBlocksView(v){const hide={orders:["settings","finance","products"],production:["settings","calc","finance","clients","products"],finance:["settings","calc","stock","products","ideas"]}[curRole()]||[];return hide.includes(v)}
function switchUser(id){
  const before=pro.cur;
  try{pro.cur=id;savePro();audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),text:"تبديل المستخدم"});writeLS(K.audit,audit)}catch(e){pro.cur=before;return}
  renderUsers();closeSheet();refreshAll();route();
}
$("userPill").onclick=()=>{
  sheet("تبديل المستخدم",`<p class="note">التبديل ما يحتاج كلمة سر لأنه للتنظيم فقط، مو حماية.</p><ul class="plist">${pro.users.map(x=>`<li><button type="button" data-uid="${esc(x.id)}"><b>${esc(x.name)}</b><span>${esc(PRO.ROLES[x.role])}</span></button></li>`).join("")}</ul>`,body=>{
    body.querySelector(".plist").addEventListener("click",e=>{const b=e.target.closest("button[data-uid]");if(b)switchUser(b.dataset.uid)});
  });
};
$("usersBox").addEventListener("click",e=>{const b=e.target.closest("button[data-uid]");if(!b)return;const x=pro.users.find(y=>y.id===b.dataset.uid);if(!x)return;
  if(!allowed("edit.roles","تعديل المستخدمين"))return;
  sheet("المستخدم",`<div class="grid"><div class="full"><label>الاسم</label><div class="in"><input name="n" type="text" maxlength="40" value="${esc(x.name)}"></div></div>
    <div class="full"><label>الدور</label><div class="in"><select name="r">${Object.entries(PRO.ROLES).map(([k,v])=>`<option value="${k}"${k===x.role?" selected":""}>${v}</option>`).join("")}</select></div></div></div>
    <div class="btnrow"><button type="button" class="btn2 pri2" data-o="ok">حفظ</button><button type="button" class="btn2" data-o="use">استخدمه الحين</button><button type="button" class="btn2 warn" data-o="del">حذف</button></div>`,body=>{
    const v=k=>body.querySelector(`[name="${k}"]`).value;
    body.querySelector('[data-o="use"]').onclick=()=>switchUser(x.id);
    body.querySelector('[data-o="ok"]').onclick=()=>{const before=clone(pro);const name=v("n").trim().slice(0,40)||x.name,role=Object.hasOwn(PRO.ROLES,v("r"))?v("r"):x.role;
      if(x.role==="owner"&&role!=="owner"&&!pro.users.some(y=>y!==x&&y.role==="owner")){toast("لازم يبقى مالك واحد على الأقل");return}
      try{x.name=name;x.role=role;savePro()}catch(e){pro=before;return}closeSheet();renderUsers()};
    body.querySelector('[data-o="del"]').onclick=()=>{
      if(x.role==="owner"&&!pro.users.some(y=>y!==x&&y.role==="owner")){toast("ما تقدر تحذف آخر مالك");return}
      const before=clone(pro);try{pro.users=pro.users.filter(y=>y!==x);if(pro.cur===x.id)pro.cur=(pro.users.find(y=>y.role==="owner")||{}).id||"";savePro()}catch(e){pro=before;return}closeSheet();renderUsers();refreshAll()};
  });
});
$("addUser").onclick=()=>{
  if(!allowed("edit.roles","إضافة مستخدم"))return;
  sheet("مستخدم جديد",`<div class="grid"><div class="full"><label>الاسم</label><div class="in"><input name="n" type="text" maxlength="40" placeholder="مثلاً: سارة"></div></div>
    <div class="full"><label>الدور</label><div class="in"><select name="r">${Object.entries(PRO.ROLES).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></div></div></div>
    <p class="note">الطلبات: إنشاء وتعديل الطلبات والتسليم. الإنتاج: طابور الطباعة والمخزون. المالية: الفواتير والتقارير. المالك: كل شي.</p>
    <button type="button" class="btn2 pri2 full" data-o="ok">إضافة</button>`,body=>{
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const name=body.querySelector('[name="n"]').value.trim().slice(0,40),role=body.querySelector('[name="r"]').value;
      if(!name){toast("اكتب الاسم");return}
      const before=clone(pro);
      try{
        if(!pro.users.length){const owner={id:uid(),name:S.shopName?`المالك`:"المالك",role:"owner"};pro.users.push(owner);pro.cur=owner.id}
        pro.users.push({id:uid(),name,role:Object.hasOwn(PRO.ROLES,role)?role:"orders"});savePro();
      }catch(e){pro=before;return}
      closeSheet();renderUsers();toast(`انضاف ${name}`);
    };
  });
};
$("auditBtn").onclick=()=>{
  if(!allowed("view.finance","سجل العمليات"))return;
  sheet("سجل العمليات",`<p class="note">آخر ${Math.min(audit.length,200)} عملية على هالجهاز. السجل للمتابعة، ويقدر أي أحد معه الجهاز يغيّره.</p><ul class="logl">${audit.slice(0,200).map(a=>`<li><span class="num">${esc(new Date(a.t).toLocaleString("en-GB",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}))}</span><span>${esc(a.by||"المالك")}</span><p>${esc(a.text)}</p></li>`).join("")||`<li class="note">ما فيه عمليات بعد.</li>`}</ul>`);
};
function histSheet(j){
  const h=(j.hist||[]).slice().reverse();
  sheet("سجل تعديلات الطلب",`<p class="note">«${esc(j.name)}»</p><ul class="logl">${h.map(a=>`<li><span class="num">${esc(new Date(a.t).toLocaleString("en-GB",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}))}</span><span>${esc(a.by||"")}</span><p>${esc(a.text)}</p></li>`).join("")||`<li class="note">الطلب قديم، سجله يبدأ من أول تعديل بعد التحديث.</li>`}</ul>${j.actual?`<p class="note">الفعلي: ${j.actual.g?esc(fmt(j.actual.g,0))+" g":"—"} · ${j.actual.h?esc(hm(j.actual.h)):"—"} مقابل التقدير ${esc(fmt(j.R.w,0))} g · ${esc(hm(j.R.h))}</p>`:""}`);
}
/* ---------- accessories & packaging stock (spec §4) ---------- */
function renderAcc(){
  $("accList").innerHTML=pro.acc.length?`<ul class="plist static">${pro.acc.map(a=>`<li data-id="${esc(a.id)}"><div><b>${esc(a.name)}</b><span><span class="num">${esc(fmt(a.qty,0))}</span> ${esc(a.unit||"حبة")}${num(a.min)>0&&num(a.qty)<=num(a.min)?` · <span class="bad">تحت الحد (${esc(fmt(a.min,0))})</span>`:""}${num(a.price)>0?` · <span class="num">${esc(fmt(a.price,2))}</span> ${esc(S.cur)} للحبة`:""}</span></div><button type="button" class="delx" data-acc="move">حركة</button><button type="button" class="delx" data-acc="edit">تعديل</button></li>`).join("")}</ul>`:`<p class="note">ما فيه أصناف للحين.</p>`;
}
function accSheet(a){
  const isNew=!a;a=a||{id:uid(),name:"",qty:0,unit:"حبة",min:0,price:0};
  sheet(isNew?"صنف جديد":"تعديل الصنف",`<div class="grid">
    <div class="full"><label>الاسم</label><div class="in"><input name="name" type="text" maxlength="60" value="${esc(a.name)}" placeholder="مغناطيس 10 مم"></div></div>
    ${isNew?`<div><label>الكمية الحالية</label><div class="in"><input name="qty" type="number" inputmode="decimal" min="0" step="any" value="0"></div></div>`:""}
    <div><label>الوحدة</label><div class="in"><input name="unit" type="text" maxlength="12" value="${esc(a.unit||"حبة")}"></div></div>
    <div><label>الحد الأدنى للتنبيه</label><div class="in"><input name="min" type="number" inputmode="decimal" min="0" step="any" value="${esc(a.min||0)}"></div></div>
    <div><label>سعر الحبة</label><div class="in"><input name="price" type="number" inputmode="decimal" min="0" step="any" value="${esc(a.price||0)}"><span>${esc(S.cur)}</span></div></div>
    </div><div class="btnrow"><button type="button" class="btn2 pri2" data-o="ok">حفظ</button>${isNew?"":`<button type="button" class="btn2 warn" data-o="del">حذف الصنف</button>`}</div>`,body=>{
    const v=k=>body.querySelector(`[name="${k}"]`).value;
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const name=v("name").trim().slice(0,60);if(!name){toast("اكتب اسم الصنف");return}
      const before=clone(pro);
      try{Object.assign(a,{name,unit:v("unit").trim().slice(0,12)||"حبة",min:num(v("min")),price:num(v("price"))});if(isNew){a.qty=num(v("qty"));pro.acc.push(a)}savePro()}catch(e){pro=before;return}
      closeSheet();renderAcc();renderTips();
    };
    const del=body.querySelector('[data-o="del"]');
    if(del)del.onclick=()=>{if(!allowed("delete.spool","حذف صنف"))return;const before=clone(pro);try{pro.acc=pro.acc.filter(x=>x.id!==a.id);savePro()}catch(e){pro=before;return}closeSheet();renderAcc();renderTips()};
  });
}
// Every quantity change carries a reason and goes to the audit log.
function accMoveSheet(a){
  sheet("حركة صنف",`<p class="note">«${esc(a.name)}» · الحالي <b class="num">${esc(fmt(a.qty,0))}</b></p><div class="grid">
    <div><label>الكمية (+ إضافة، − صرف)</label><div class="in"><input name="d" type="number" inputmode="decimal" step="any" placeholder="-10"></div></div>
    <div><label>السبب</label><div class="in"><select name="r"><option>شراء</option><option>استخدام في طلب</option><option>تالف أو ضايع</option><option>جرد وتصحيح</option></select></div></div>
    </div><button type="button" class="btn2 pri2 full" data-o="ok">تسجيل</button>`,body=>{
    body.querySelector('[data-o="ok"]').onclick=()=>{
      const d=parseFloat(body.querySelector('[name="d"]').value),r=body.querySelector('[name="r"]').value;
      if(!isFinite(d)||!d){toast("اكتب الكمية");return}
      if(a.qty+d<0){toast("الكمية ما تكفي");return}
      const before=clone({pro,audit});
      try{a.qty=+(a.qty+d).toFixed(2);audit.unshift({id:uid(),t:Date.now(),by:(curUser()||{}).name||"",role:curRole(),text:`${a.name}: ${d>0?"+":""}${d} (${r})`});savePro();writeLS(K.audit,audit)}
      catch(e){({pro,audit}=before);return}
      closeSheet();renderAcc();renderTips();toast(`تسجّلت الحركة · الباقي ${fmt(a.qty,0)}`);
    };
  });
}
$("addAcc").onclick=()=>{if(allowed("edit.stock","إضافة صنف"))accSheet(null)};
$("accList").addEventListener("click",e=>{const b=e.target.closest("button[data-acc]");if(!b)return;const a=pro.acc.find(x=>x.id===b.closest("li").dataset.id);if(!a)return;
  if(!allowed("edit.stock","تعديل المخزون"))return;if(b.dataset.acc==="edit")accSheet(a);else accMoveSheet(a)});
/* ---------- services, prices, policy (spec §12) ---------- */
const services=()=>Array.isArray(pro.svc)?pro.svc:PRO.SERVICES_DEF;
const policy=()=>({...PRO.POLICY_DEF,...(isRecord(pro.policy)?pro.policy:{})});
function renderSvc(){
  $("svcList").innerHTML=`<ul class="plist static">${services().map(x=>`<li data-id="${esc(x.id)}"><div><b>${esc(x.name)}</b><span>${x.max>0?`<span class="num">${esc(x.min>0&&x.min!==x.max?`${fmt(x.min,0)}–${fmt(x.max,0)}`:fmt(x.max,0))}</span> ${esc(S.cur)} ${esc(x.unit)}`:"حسب الطلب"}${x.note?` · ${esc(x.note)}`:""}</span></div><button type="button" class="delx" data-svc="edit">تعديل</button></li>`).join("")}</ul>`;
}
function svcSheet(x){
  const isNew=!x;x=x||{id:"",name:"",min:0,max:0,unit:"",note:""};
  sheet(isNew?"خدمة جديدة":"تعديل الخدمة",`<div class="grid"><div class="full"><label>الخدمة</label><div class="in"><input name="name" type="text" maxlength="60" value="${esc(x.name)}"></div></div>
    <div><label>من</label><div class="in"><input name="min" type="number" inputmode="decimal" min="0" step="any" value="${esc(x.min||"")}"><span>${esc(S.cur)}</span></div></div>
    <div><label>إلى</label><div class="in"><input name="max" type="number" inputmode="decimal" min="0" step="any" value="${esc(x.max||"")}"><span>${esc(S.cur)}</span></div></div>
    <div><label>الوحدة</label><div class="in"><input name="unit" type="text" maxlength="24" value="${esc(x.unit)}" placeholder="للفعالية"></div></div>
    <div><label>ملاحظة</label><div class="in"><input name="note" type="text" maxlength="120" value="${esc(x.note)}"></div></div></div>
    <p class="note">اترك السعر صفر إذا السعر حسب الطلب.</p>
    <div class="btnrow"><button type="button" class="btn2 pri2" data-o="ok">حفظ</button>${isNew?"":`<button type="button" class="btn2 warn" data-o="del">حذف</button>`}</div>`,body=>{
    const v=k=>body.querySelector(`[name="${k}"]`).value;
    const save=list=>{const before=clone(pro);try{pro.svc=list;savePro()}catch(e){pro=before;return false}closeSheet();renderSvc();return true};
    body.querySelector('[data-o="ok"]').onclick=()=>{const n=PRO.cleanService({id:x.id,name:v("name"),min:v("min"),max:v("max"),unit:v("unit"),note:v("note")});if(!n.name){toast("اكتب اسم الخدمة");return}
      const list=clone(services());const i=list.findIndex(y=>y.id===n.id);if(i>=0)list[i]=n;else list.push(n);save(list)};
    const del=body.querySelector('[data-o="del"]');if(del)del.onclick=()=>save(clone(services()).filter(y=>y.id!==x.id));
  });
}
$("svcAdd").onclick=()=>{if(allowed("edit.settings","تعديل الخدمات"))svcSheet(null)};
$("svcList").addEventListener("click",e=>{const b=e.target.closest("button[data-svc]");if(!b)return;const x=services().find(y=>y.id===b.closest("li").dataset.id);if(x&&allowed("edit.settings","تعديل الخدمات"))svcSheet(x)});
$("polEdit").onclick=()=>{
  if(!allowed("edit.settings","تعديل السياسة"))return;const P=policy();
  sheet("السياسة",`<div class="grid">${[["deposit","العربون"],["changes","التعديلات"],["delivery","التسليم والتوصيل"]].map(([k,l])=>`<div class="full"><label>${l}</label><div class="in"><input name="${k}" type="text" maxlength="200" value="${esc(P[k])}"></div></div>`).join("")}</div><button type="button" class="btn2 pri2 full" data-o="ok">حفظ</button>`,body=>{
    body.querySelector('[data-o="ok"]').onclick=()=>{const v=k=>body.querySelector(`[name="${k}"]`).value.trim().slice(0,200);const before=clone(pro);
      try{pro.policy={deposit:v("deposit"),changes:v("changes"),delivery:v("delivery")};savePro()}catch(e){pro=before;return}closeSheet();toast("انحفظت السياسة")};
  });
};
const svcText=()=>PRO.servicesText(services(),policy(),S.shopName||"INCIRA",S.cur);
$("svcCopy").onclick=()=>copyText(svcText());
$("svcWa").onclick=()=>openUrl(`https://wa.me/?text=${encodeURIComponent(svcText())}`);

/* ---------- marketing plan (spec §13): suggestions only, nothing is posted ---------- */
const KIND={post:"منشور",reel:"ريل",story:"ستوري"};
function renderPlan(){
  const t=today(),next=pro.plan.filter(x=>x.date>=t&&!x.done).slice(0,7);
  $("planList").innerHTML=next.length?next.map(x=>`<li data-d="${esc(x.date)}"><div class="qh"><b>${esc(x.title)}</b><span class="due ok">${esc(KIND[x.kind]||x.kind)}</span><span class="num">${esc(x.date)}</span></div><p class="note">${esc(x.script)}</p><div class="o-n"><button type="button" class="lnk sm" data-p="copy">نسخ النص</button><button type="button" class="lnk sm" data-p="done">انتشر ✓</button></div></li>`).join(""):`<li class="note">${pro.plan.length?"خلصت الخطة. اضغط «خطة 30 يوم» لخطة جديدة.":"اضغط «خطة 30 يوم» وتطلع لك أفكار لكل يوم."}</li>`;
}
$("planNew").onclick=()=>{
  const occ=seasons().map(o=>({n:o.n,ymd:ymd(o.d),idea:o.idea}));
  const plan=PRO.contentPlan(today(),occ,prods);const before=clone(pro);
  try{pro.plan=plan;savePro()}catch(e){pro=before;return}renderPlan();toast("جهزت خطة 30 يوم. راجعها قبل النشر");
};
$("planList").addEventListener("click",e=>{const b=e.target.closest("button[data-p]");if(!b)return;const x=pro.plan.find(y=>y.date===b.closest("li").dataset.d);if(!x)return;
  if(b.dataset.p==="copy")copyText(`${x.title}\n\n${x.script}\n\n@incira.ae`);
  if(b.dataset.p==="done"){const before=clone(pro);try{x.done=true;savePro()}catch(err){pro=before;return}renderPlan()}});
function renderPro(){renderTips();renderQueue();renderRep();renderUsers();renderAcc();renderSvc();renderPlan()}

/* ============ ideas tab (أفكار الطباعة) ============ */
let ideasFilter="all",ideaFileTarget=null;
const ideaStageLabel=k=>(IDEA_STAGES.find(s=>s[0]===k)||IDEA_STAGES[0])[1];
function ideaSpecsLine(i){
  const bits=[];
  if(i.material)bits.push(esc(i.material));
  if(i.dimX!=null&&i.dimY!=null&&i.dimZ!=null)bits.push(`${fmt(i.dimX,i.dimX<10?1:0)}×${fmt(i.dimY,i.dimY<10?1:0)}×${fmt(i.dimZ,i.dimZ<10?1:0)} مم`);
  if(i.volumeCm3!=null)bits.push(`${fmt(i.volumeCm3,2)} سم³`);
  if(i.weightG!=null)bits.push(`${fmt(i.weightG,1)} g`);
  if(i.timeHours!=null)bits.push(hm(i.timeHours));
  return bits.join(" · ");
}
function renderIdeas(){
  const box=$("ideasBox");if(!box)return;
  if(!ideasAllowed()){box.innerHTML='<section class="card"><p class="note">أفكار الطباعة للمالك بس.</p></section>';return}
  const token=proDeviceToken();
  if(!token){
    box.innerHTML=`<section class="card"><div class="ch"><h2>أفكار الطباعة</h2></div>
      <p class="note">أفكارك تنحفظ في حسابك وتتزامن بين أجهزتك: الفكرة اللي تضيفها من الآيفون أو الآيباد تطلع عندك في الكمبيوتر من نفسها. عشان كذا التبويب يحتاج دخول «أجهزتي» أول — بدون الدخول ما تنحفظ الأفكار على هالجهاز بس عشان ما تتفرع نسختين.</p>
      <div class="btnrow"><button type="button" class="btn2 pri2" id="ideasSignIn">دخول «أجهزتي»</button></div></section>`;
    $("ideasSignIn").onclick=()=>{location.hash="settings"};
    return;
  }
  const cache=ideasCacheRead(),vis=ideasVisible(cache);
  const counts=Object.fromEntries(IDEA_STAGES.map(([k])=>[k,vis.filter(i=>i.stage===k).length]));
  const pending=cache.dirty.length+cache.deleted.length;
  const list=vis.filter(i=>ideasFilter==="all"||i.stage===ideasFilter);
  box.innerHTML=`
    <section class="card">
      <div class="ch"><h2>أفكار الطباعة</h2><span class="note">${fmt(vis.length,0)} فكرة${pending?` · ${fmt(pending,0)} بانتظار المزامنة`:" · مزامنة ✓"}</span></div>
      <div class="btnrow">
        <button type="button" class="btn2 pri2" id="ideaAddFile">أضف فكرة بملف طباعة (STL / 3MF)</button>
        <button type="button" class="btn2" id="ideaAddManual">أضف فكرة يدويًا</button>
        <button type="button" class="btn2" id="ideaSyncNow">مزامنة الآن</button>
      </div>
      <p class="note">الأفكار ليست طلبات: حساباتها موسومة «تجربة» ولا تدخل المبيعات ولا المخزون أبدًا. الرقم الأدق للوزن والوقت يطلع من السلايسر قبل الطباعة الفعلية.</p>
      <div class="chips">${[["all","الكل",vis.length],...IDEA_STAGES.map(([k,l])=>[k,l,counts[k]])].map(([k,l,n])=>`<button type="button" class="chip${ideasFilter===k?" on":""}" data-ifilter="${k}">${l} · ${fmt(n,0)}</button>`).join("")}</div>
    </section>
    ${list.length?list.map(i=>`<section class="card idea">
      <div class="ch"><h3>${esc(i.name)}</h3><span class="tag">${ideaStageLabel(i.stage)}</span></div>
      ${ideaSpecsLine(i)?`<p class="note">${ideaSpecsLine(i)}</p>`:""}
      ${i.lastCalc?`<p class="note">آخر حساب (تجربة): تكلفة ${fmt(i.lastCalc.cost||0,2)} · سعر مقترح ${fmt(i.lastCalc.price||0,2)} ${S.cur}${i.lastCalc.at?` · ${esc(i.lastCalc.at)}`:""}</p>`:""}
      ${i.note?`<p class="note">${esc(i.note)}</p>`:""}
      <div class="btnrow">
        <button type="button" class="btn2" data-icalc="${esc(i.id)}">احسب (تجربة)</button>
        <button type="button" class="btn2" data-iborrow="${esc(i.id)}">استعِر للحاسبة</button>
        <button type="button" class="btn2" data-iedit="${esc(i.id)}">تعديل</button>
        <button type="button" class="btn2 danger" data-idelete="${esc(i.id)}">حذف</button>
      </div>
    </section>`).join(""):`<section class="card"><p class="note">${ideasFilter==="all"?"ما فيه أفكار للحين. أضف أول فكرة بملف طباعة أو يدويًا.":"ما فيه أفكار في هالمرحلة."}</p></section>`}`;
  box.querySelectorAll("[data-ifilter]").forEach(b=>b.onclick=()=>{ideasFilter=b.dataset.ifilter;renderIdeas()});
  $("ideaAddFile").onclick=()=>{ideaFileTarget={mode:"new"};$("ideaFile").click()};
  $("ideaAddManual").onclick=()=>ideaSheet(null);
  $("ideaSyncNow").onclick=async()=>{const r=await ideasSync();renderIdeas();if(r.ok&&r.restorable){askIdeasRestore(r.restorable);return}toast(r.ok?(r.conflicts?"تمت المزامنة ✓ — "+fmt(r.conflicts,0)+" تعديل انعدل من جهاز ثاني، فانحفظ تعديلك كنسخة ثانية":r.full?"تمت المزامنة، بس وصلت للحد الأقصى (500 فكرة)":"تمت المزامنة ✓"):r.reason==="expired"?"انتهى دخول هالجهاز، ادخل من جديد من الإعدادات":"تعذرت المزامنة — الأفكار محفوظة وبتنرفع لاحقًا")};
  box.querySelectorAll("[data-iedit]").forEach(b=>b.onclick=()=>{const i=vis.find(x=>x.id===b.dataset.iedit);if(i)ideaSheet(i)});
  box.querySelectorAll("[data-idelete]").forEach(b=>b.onclick=async()=>{const i=vis.find(x=>x.id===b.dataset.idelete);if(!i)return;const r=await ideaRemove(i.id,undefined,i.version);renderIdeas();toast(r.ok?"انحذفت الفكرة":r.reason==="conflict"?"انعدلت الفكرة من جهاز ثاني، فما انحذفت. شوف آخر نسخة":r.reason==="expired"?"انتهى دخول هالجهاز، ادخل من جديد من الإعدادات":"ما قدرت أحذفها")});
  box.querySelectorAll("[data-icalc]").forEach(b=>b.onclick=()=>{const i=vis.find(x=>x.id===b.dataset.icalc);if(i)ideaCalcSheet(i,null)});
  box.querySelectorAll("[data-iborrow]").forEach(b=>b.onclick=()=>{const i=vis.find(x=>x.id===b.dataset.iborrow);if(i)borrowIdeaToCalc(i)});
}
/* Backup ideas the server no longer has come back only on the owner's yes. */
function askIdeasRestore(n){
  if(!ideasAllowed()||!n)return;
  const yes=confirm(`النسخة الاحتياطية فيها ${fmt(n,0)} فكرة مو موجودة الحين. يمكن انحذفت عمدًا من هالجهاز أو من جهاز ثاني. ترجعها؟`);
  const got=ideasRestoreDecide(yes);
  if(yes){renderIdeas();toast(`رجعت ${fmt(got,0)} فكرة، وبتنرفع مع المزامنة`);ideasSync().then(r=>{if(r.ok)renderIdeas()}).catch(()=>{})}
  else toast("ما رجعت شي من النسخة الاحتياطية");
}
function ideaSheet(idea){
  const isNew=!idea;
  const v=idea||{name:"",stage:"idea",material:"",note:"",dimX:null,dimY:null,dimZ:null,volumeCm3:null,weightG:null,timeHours:null,fileName:"",fileKind:""};
  sheet(isNew?"فكرة جديدة":"تعديل الفكرة",`
    <label>اسم الفكرة<input data-f="name" type="text" maxlength="80" value="${esc(v.name)}"></label>
    <div class="grid">
      <div><label>المرحلة</label><div class="in"><select data-f="stage">${IDEA_STAGES.map(([k,l])=>`<option value="${k}"${k===v.stage?" selected":""}>${l}</option>`).join("")}</select></div></div>
      <div><label>المادة</label><div class="in"><select data-f="material"><option value="">—</option>${mats.map(m=>`<option value="${esc(m.n)}"${m.n===v.material?" selected":""}>${esc(m.n)}</option>`).join("")}</select></div></div>
      <div><label>الطول (مم)</label><div class="in"><input data-f="dimX" type="number" min="0" step="any" value="${v.dimX??""}"></div></div>
      <div><label>العرض (مم)</label><div class="in"><input data-f="dimY" type="number" min="0" step="any" value="${v.dimY??""}"></div></div>
      <div><label>الارتفاع (مم)</label><div class="in"><input data-f="dimZ" type="number" min="0" step="any" value="${v.dimZ??""}"></div></div>
      <div><label>الحجم (سم³)</label><div class="in"><input data-f="volumeCm3" type="number" min="0" step="any" value="${v.volumeCm3??""}"></div></div>
      <div><label>الوزن التقديري (g)</label><div class="in"><input data-f="weightG" type="number" min="0" step="any" value="${v.weightG??""}"></div></div>
      <div><label>الوقت التقديري (ساعة)</label><div class="in"><input data-f="timeHours" type="number" min="0" step="any" value="${v.timeHours??""}"></div></div>
    </div>
    <label>ملاحظة<textarea data-f="note" rows="2" maxlength="1000">${esc(v.note||"")}</textarea></label>
    <p class="form-err" data-form-err role="alert" hidden></p>
    <button type="button" class="btn2 pri2" data-save>حفظ الفكرة</button>`,body=>{
    body.querySelector("[data-save]").onclick=async()=>{
      const get=k=>body.querySelector(`[data-f="${k}"]`).value;
      const raw={...(idea||{}),name:get("name"),stage:get("stage"),material:get("material"),note:get("note"),
        dimX:get("dimX"),dimY:get("dimY"),dimZ:get("dimZ"),volumeCm3:get("volumeCm3"),weightG:get("weightG"),timeHours:get("timeHours")};
      const r=await ideaSave(raw);
      if(!r.ok){const e=body.querySelector("[data-form-err]");e.hidden=false;e.textContent=r.reason==="expired"?"انتهى دخول هالجهاز، ادخل من جديد من الإعدادات":r.reason==="full"?"وصلت للحد الأقصى (500 فكرة)، احذف فكرة قديمة أول":"اكتب اسم الفكرة أول";return}
      closeSheet();renderIdeas();toast(r.conflict?"في تعديل أحدث من جهاز ثاني، فحفظت تعديلك كنسخة ثانية":r.synced?"انحفظت الفكرة ✓":"انحفظت الفكرة وبتنرفع مع أول مزامنة");
    };
  });
}
/* Trial calculation for one idea (or for a freshly parsed file): the
   centre's estimator with PRO's material/settings values. The result is
   tagged «تجربة» and saving writes it onto the idea only — never an order. */
function ideaCalcSheet(idea,parsed){
  const base=idea?{...idea}:(parsed?{name:parsed.fileName.replace(/\.[^.]+$/,"").slice(0,80),stage:"idea",material:"",note:"",fileName:parsed.fileName,fileKind:parsed.kind,dimX:parsed.dimX,dimY:parsed.dimY,dimZ:parsed.dimZ,volumeCm3:parsed.volumeCm3,weightG:null,timeHours:null,lastCalc:null}:{});
  const startMat=Math.max(0,mats.findIndex(m=>m.n===base.material));
  sheet("حساب تجريبي — «تجربة»",`
    <p class="note"><b>${esc(base.name||"فكرة")}</b>${base.volumeCm3!=null?` · ${fmt(base.volumeCm3,2)} سم³`:""} — حساب الفكرة موسوم «تجربة»: ما ينشئ طلب ولا يغيّر مخزون ولا مبيعات.</p>
    <div class="grid">
      <div><label>المادة</label><div class="in"><select data-c="mat">${mats.map((m,i)=>`<option value="${i}"${i===startMat?" selected":""}>${esc(m.n)}</option>`).join("")}</select></div></div>
      <div><label>الحشو %</label><div class="in"><input data-c="infill" type="number" min="0" max="100" step="any" value="20"></div></div>
      <div><label>نسبة الربح %</label><div class="in"><input data-c="profit" type="number" min="0" step="any" value="40"></div></div>
      <div><label>الحجم (سم³)</label><div class="in"><input data-c="vol" type="number" min="0" step="any" value="${base.volumeCm3??""}"></div></div>
    </div>
    <p class="note" data-c="out">اكتب الحجم واضغط «احسب».</p>
    <div class="btnrow"><button type="button" class="btn2" data-calc>احسب</button>
    <button type="button" class="btn2 pri2" data-save disabled>${idea?"احفظ على الفكرة":"احفظ كفكرة جديدة"}</button></div>`,body=>{
    let result=null;
    const out=body.querySelector('[data-c="out"]'),saveBtn=body.querySelector("[data-save]");
    body.querySelector("[data-calc]").onclick=()=>{
      const m=mats[+body.querySelector('[data-c="mat"]').value]||mats[0];
      result=ideaEstimate({volumeCm3:num(body.querySelector('[data-c="vol"]').value),infill:num(body.querySelector('[data-c="infill"]').value,20),
        density:m.d,pricePerKg:m.p,flowKgH:num(S.flow,8)||8,elecRate:num(S.kwh,0.38),failPct:num(S.fail,10),profitPct:num(body.querySelector('[data-c="profit"]').value,40)});
      if(!result){out.textContent="ما قدرت أحسب — راجع الحجم.";saveBtn.disabled=true;return}
      out.innerHTML=`الوزن التقديري: <b>${fmt(result.weightG,1)} g</b> · الوقت: <b>${hm(result.timeHours)}</b> · التكلفة: <b>${fmt(result.cost,2)} ${esc(S.cur)}</b> · السعر المقترح: <b>${fmt(result.price,2)} ${esc(S.cur)}</b> (تجربة)`;
      saveBtn.disabled=false;
    };
    saveBtn.onclick=async()=>{
      if(!result)return;
      const m=mats[+body.querySelector('[data-c="mat"]').value]||mats[0];
      const merged={...base,material:m.n,volumeCm3:num(body.querySelector('[data-c="vol"]').value)||base.volumeCm3,
        weightG:result.weightG,timeHours:result.timeHours,
        lastCalc:{cost:result.cost,price:result.price,at:today()}};
      const r=await ideaSave(merged);
      if(!r.ok){out.textContent=r.reason==="full"?"وصلت للحد الأقصى (500 فكرة)":"تعذر الحفظ — جرّب مرة ثانية";return}
      closeSheet();renderIdeas();toast(r.conflict?"في تعديل أحدث من جهاز ثاني، فحفظت الحساب كنسخة ثانية":r.synced?"انحفظ الحساب على الفكرة ✓":"انحفظ وبينرفع مع أول مزامنة");
    };
  });
}
/* One reader for both doors: an idea file is read by the calculator's own
   Model3D reader (model3d.js), never a separate parser — the old lightweight
   ideas reader read only one .model file inside a 3MF and returned 0.00 for
   production-layout files (Bambu/Orca/Creality) and for the <vertex> dialect.
   A sliced file has no mesh to estimate from: its exact grams/hours belong to
   the calculator, so the ideas sheet is not opened for it. */
async function useIdeaFile(f){
  if(!f)return;
  if(f.size>400*1024*1024){toast("الملف أكبر من 400 ميغا");return}
  toast("أقرأ الملف…");
  try{await loadScript("fflate.min.js");await loadScript("model3d.js")}
  catch(e){toast("ما قدرت أحمّل قارئ الملفات. افتح التطبيق مرة وهو متصل بالنت");return}
  let r;
  try{r=await self.Model3D.read(f)}
  catch(e){const m=String(e&&e.message);toast(m==="type"?"ارفع ملف STL أو 3MF أو G-code":m==="nodata"?"الملف ما فيه وزن ولا وقت من السلايسر":m==="ambiguousplates"?"الملف فيه لوحات غير واضحة أو مكررة. صدّرها من السلايسر بأسماء لوحات محددة.":m==="incompleteplates"?"بيانات الوزن أو الوقت لبعض اللوحات ناقصة أو غير متوافقة. صدّر الملف المقطّع مع معلومات جميع اللوحات.":m==="empty"||m==="nomodel"?"ما لقيت مجسم داخل الملف":"ما قدرت أقرأ الملف");return}
  if(r.kind==="sliced"){toast("هذا ملف مقطّع جاهز — أرقامه الدقيقة (الوزن والوقت) تطلع بالحاسبة");return}
  if(!(r.volCm3>0.001)){toast("المجسم مو مقفول، ما قدرت أحسب حجمه");return}
  const kind=String(r.format||"").toLowerCase().indexOf("stl")===0?"stl":"3mf";
  ideaCalcSheet(null,{fileName:f.name,kind,dimX:+r.size[0].toFixed(1),dimY:+r.size[1].toFixed(1),dimZ:+r.size[2].toFixed(1),volumeCm3:+r.volCm3.toFixed(2)});
}
$("ideaFile").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0];e.target.value="";ideaFileTarget=null;if(f)useIdeaFile(f)});
/* Borrow into the calculator: fills a part's inputs from the idea and
   switches to the calculator. Only the draft changes. */
function borrowIdeaToCalc(idea){
  const filled=partFromIdea(idea,mats);if(!filled){toast("الفكرة ناقصة البيانات");return}
  const part={...newPart(filled.mat),name:filled.name,est:filled.est,src:filled.src};
  const e=estimate(part);part.w=String(Math.round(e.w));part.h=String(+e.h.toFixed(2));
  const only=draft.parts.length===1&&!draft.parts[0].name&&!num(draft.parts[0].w);
  if(only)draft.parts[0]=part;else draft.parts.push(part);
  saveDraft();fillTop();renderParts();recalc();closeSheet();location.hash="calc";
  toast(`استعرت «${idea.name}» للحاسبة (تجربة) — راجع الأرقام قبل حفظ أي طلب`);
}
$("fromIdea").onclick=()=>{
  if(!ideasAllowed()){toast("أفكار الطباعة للمالك بس.");return}
  if(!proDeviceToken()){toast("الأفكار تحتاج دخول «أجهزتي» — من الإعدادات");location.hash="ideas";return}
  const vis=ideasVisible(ideasCacheRead());
  if(!vis.length){toast("ما عندك أفكار محفوظة. أضفها من تبويب «أفكار الطباعة»");location.hash="ideas";return}
  sheet("استعارة من فكرة",`<ul class="plist">${vis.map(i=>`<li><button type="button" data-id="${esc(i.id)}"><b>${esc(i.name)}</b><span>${ideaStageLabel(i.stage)}${ideaSpecsLine(i)?" · "+ideaSpecsLine(i):""}</span></button></li>`).join("")}</ul>`,body=>{
    body.querySelector(".plist").addEventListener("click",e=>{const b=e.target.closest("button[data-id]");if(!b)return;const i=vis.find(x=>x.id===b.dataset.id);if(i)borrowIdeaToCalc(i)});
  });
};

/* ============ routing ============ */
function route(){
  if(spoolVisionReturn(location.hash))return;
  if(storageBlocked)return;
  let v=location.hash.slice(1);
  if(/^s(p)?-/.test(v)){const s=codeToSpool("#"+v,{allowBareHash:true});history.replaceState(null,"","#stock");route();if(s)resolveSpoolCode(s,spoolSheet);return}
  // 8.12.5 (ChatGPT review): an old #label=… link fills nothing. It is
  // only removed from the address; label text comes in by paste, «مسح النص»
  // or the shortcut's one-time return.
  // 8.12.6: and it never closes an open sheet, so nothing typed by hand is lost.
  if(/^label=/.test(v)){
    const open=!$("sheet").hidden, shown=Object.keys(TITLES).find(k=>!$("v-"+k).hidden);
    history.replaceState(null,"",open&&shown?"#"+shown:"#stock");
    if(!open)route();
    toast("هالرابط ما يعبّي شي. افتح «اشتريت بكرات» واضغط «لصق نص الملصق».");return}
  // V8.7: a notification opens the order card itself (#order/<reference>).
  const om=v.match(/^order\/([A-Za-z0-9-]{1,64})$/);
  if(om){history.replaceState(null,"","#home");route();if(!roleBlocksView("calc"))openInboxOrder(om[1]);return}
  if(!TITLES[v]||roleBlocksView(v))v="home";
  for(const k in TITLES)$("v-"+k).hidden=k!==v;
  document.querySelectorAll("[data-v]").forEach(a=>{if(a.dataset.v===v)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  $("viewTitle").textContent=TITLES[v];
  if(v==="orders"||v==="finance"||v==="clients")renderJobs();
  if(v==="stock"){renderStock();renderPrintInbox();renderQueue()}
  if(v==="home"){renderHome();renderInbox();renderPrintInbox()}
  if(v==="settings"){renderProDevices();renderLedger()}
  if(v==="ideas"){renderIdeas();if(ideasAllowed())ideasSync().then(r=>{if(r.ok){renderIdeas();if(r.restorable)askIdeasRestore(r.restorable)}}).catch(()=>{})}
  if(!$("sheet").hidden)closeSheet();
  window.scrollTo(0,0);
}
window.addEventListener("hashchange",route);

/* ---------- language (device preference, not part of backups) ---------- */
const LANG_KEY="p3dcalc_lang_v1";
function curLang(){try{return localStorage.getItem(LANG_KEY)==="en"?"en":"ar"}catch(e){return "ar"}}
$("langSeg").addEventListener("click",e=>{const b=e.target.closest("button[data-lang]");if(!b)return;const next=b.dataset.lang;if(next===curLang())return;
  try{localStorage.setItem(LANG_KEY,next)}catch(err){toast("ما قدرت أحفظ اختيار اللغة");return}
  location.reload()});
/* ============ start ============ */
try{
  load();
  $("ver").textContent="v"+APP_VERSION;
  fillSettings();fillTop();renderParts();recalc();refreshAll();route();
  saveAll();
  $("inboxList").addEventListener("click",e=>{const b=e.target.closest("[data-inbox]");if(b)openInboxOrder(b.dataset.inbox)});
  $("inboxSync").onclick=()=>autoSyncInbox(true);
  $("printInboxOpen").onclick=()=>openPrintInbox();
  if($("inboxAll"))$("inboxAll").onclick=()=>openWebInbox();
  $("inboxPush").onclick=()=>pushOn()?disableOrderPush():enableOrderPush();
  // A tap on a notification while the app is open: open that order's card.
  if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",e=>{const d=e.data;if(d&&d.type==="open-order"&&typeof d.ref==="string"&&/^[A-Za-z0-9-]{1,64}$/.test(d.ref))location.hash="order/"+d.ref});
  // New website orders arrive by themselves while the app is open (owner, key in memory or remembered).
  setTimeout(()=>autoSyncInbox(false),1500);
  ledgerStart();
  ordNoStart();
  setInterval(()=>{if(document.visibilityState==="visible")autoSyncInbox(false)},180000);
  clearIconBadge();
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){clearIconBadge();autoSyncInbox(false)}});
  const lang=curLang();document.querySelectorAll("#langSeg button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.lang===lang)));
  if(lang==="en"&&globalThis.IncI18n)IncI18n.start(document,"en");
}catch(e){blockStorage("تعذر قراءة أو تهيئة البيانات المحلية. أوقفنا التطبيق حتى لا يستبدل بياناتك بقيم فارغة.")}

/* ============ offline support ============ */
if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
}

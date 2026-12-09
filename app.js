"use strict";
{
const APP_VERSION="4.2";
const APP_URL="https://talalalshamsi.github.io/print3d-calc/";
const CREDIT="حاسبة 3D مجانية من ترف";
/* ============ constants ============ */
const MAT_DEF=[["PLA",1.24,85],["PETG",1.27,95],["ABS",1.04,90],["ASA",1.07,110],["TPU",1.21,140],["Nylon",1.14,180],["PLA+",1.24,95],["Resin",1.10,160]];
const COLS=["var(--acc)","var(--teal)","var(--ylw)","var(--blu)","var(--pur)","var(--red)"];
const K={old:"p3dcalc_v1",set:"p3dcalc_set_v4",mats:"p3dcalc_mats_v1",prn:"p3dcalc_printers_v1",spl:"p3dcalc_spools_v1",logo:"p3dcalc_logo_v1",draft:"p3dcalc_draft_v1",jobs:"p3dcalc_jobs_v1"};
const SET_DEF={kwh:"0.38",labRate:"40",fail:"10",flow:"8",cur:"درهم",round:"1",lowG:"150",shopName:"",shopLine:""};
const SET_IDS=Object.keys(SET_DEF);
const PRN_DEF=()=>[{id:uid(),name:"الطابعة الأساسية",watt:150,price:2500,life:5000,maint:0.2}];
const STATUS={new:"جديد",printing:"قيد الطباعة",done:"تم التسليم"};
const TITLES={calc:"الحاسبة",orders:"الطلبات",settings:"الإعدادات"};

/* ============ helpers ============ */
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d)=>(isFinite(v)?+v:0).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const hm=h=>{const t=Math.round((h||0)*60);return `${Math.floor(t/60)}h ${String(t%60).padStart(2,"0")}m`};
const num=(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def};
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const today=()=>ymd(new Date());
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function readLS(k,f){try{const v=JSON.parse(localStorage.getItem(k)||"null");return v??f}catch(e){return f}}
function writeLS(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){toast("ما قدرت أحفظ — الذاكرة ممتلئة")}}
const clone=o=>JSON.parse(JSON.stringify(o));
const daysTo=s=>{if(!s)return null;const [y,m,d]=s.split("-").map(Number);const a=new Date(y,m-1,d),b=new Date();b.setHours(0,0,0,0);return Math.round((a-b)/864e5)};

/* ============ state ============ */
let S={...SET_DEF}, mats=MAT_DEF.map(m=>({n:m[0],d:m[1],p:m[2]})), printers=[], spools=[], logo="", draft=null, jobs=[], filter="open";

function newPart(mat=0){return {id:uid(),name:"",mat,spool:"",w:"",h:"",qty:1,est:{vol:"",infill:"20",shell:"30",supp:"10"}}}
function newDraft(){const prev=draft||{};return {editId:"",name:"",phone:"",due:"",printer:prev.printer||(printers[0]&&printers[0].id)||"",parts:[newPart()],labMin:prev.labMin??"20",extra:prev.extra??"5",margin:prev.margin??"60"}}

/* ============ load + migrate ============ */
function load(){
  const old=readLS(K.old,null);
  const ss=readLS(K.set,null);
  if(ss)S={...SET_DEF,...ss};
  else if(old){for(const k of SET_IDS)if(old[k]!=null)S[k]=String(old[k])}
  const m=readLS(K.mats,null); if(Array.isArray(m)&&m.length)mats=m;
  else if(old&&old.spool!=null){const i=+old.mat||0,p=parseFloat(old.spool),kg=parseFloat(old.spoolKg)||1;if(mats[i]&&isFinite(p))mats[i].p=+(p/kg).toFixed(2)}
  printers=readLS(K.prn,null);
  if(!Array.isArray(printers)||!printers.length){
    printers=PRN_DEF();
    if(old)Object.assign(printers[0],{watt:num(old.watt,150),price:num(old.pPrice,2500),life:num(old.life,5000)||5000,maint:num(old.maint,0.2)});
  }
  spools=readLS(K.spl,[]); if(!Array.isArray(spools))spools=[];
  logo=readLS(K.logo,"")||"";
  jobs=readLS(K.jobs,[]); if(!Array.isArray(jobs))jobs=[];
  jobs.forEach(migrateJob);
  draft=readLS(K.draft,null);
  if(!draft||!Array.isArray(draft.parts)){
    draft=newDraft();
    if(old){ // carry the last v1–v3 calculator inputs over
      const p=draft.parts[0];p.mat=+old.mat||0;p.w=old.weight??"";p.h=old.hours??"";p.qty=+old.qty||1;
      p.est={vol:old.vol??"",infill:old.infill??"20",shell:old.shell??"30",supp:old.supp??"10"};
      draft.labMin=old.labMin??draft.labMin;draft.extra=old.extra??draft.extra;draft.margin=old.margin??draft.margin;
    }
  }
  if(!draft.parts.length)draft.parts=[newPart()];
  if(!printers.some(p=>p.id===draft.printer))draft.printer=printers[0].id;
  saveAll();
}
function migrateJob(j){
  if(!j||!j.R)return;
  if(j.R.total==null){ // v1–v3 job: price/cost were per piece
    const R=j.R,q=R.q||1;
    j.R={total:R.price*q,totalCost:R.cost*q,w:R.w*q,h:R.h*q,q,cur:R.cur,mat:R.mat,items:[{name:"",mat:R.mat,q,w:R.w,h:R.h}]};
    const i=j.inputs||{}, mi=Math.max(0,mats.findIndex(m=>m.n===R.mat));
    j.d={editId:j.id,name:j.name,phone:"",due:"",printer:"",labMin:i.labMin??"20",extra:i.extra??"5",margin:i.margin??"60",
      parts:[{id:uid(),name:"",mat:mi,spool:"",w:String(+R.w.toFixed(1)),h:String(+R.h.toFixed(2)),qty:q,est:{vol:"",infill:"20",shell:"30",supp:"10"}}]};
    delete j.inputs;
  }
  j.st=j.st||"new";
}
function saveAll(){writeLS(K.set,S);writeLS(K.mats,mats);writeLS(K.prn,printers);writeLS(K.spl,spools);writeLS(K.draft,draft);writeLS(K.jobs,jobs)}
const saveDraft=()=>writeLS(K.draft,draft);
const saveJobs=()=>writeLS(K.jobs,jobs);

/* ============ calculation ============ */
function estimate(part){
  const m=mats[part.mat]||mats[0], e=part.est||{};
  const sh=Math.min(num(e.shell),100)/100, inf=Math.min(num(e.infill),100)/100;
  const vol=num(e.vol)*(sh+(1-sh)*inf)*(1+num(e.supp)/100);         // cm³ of plastic
  const flow=num(S.flow,8)||8;
  return {w:vol*m.d,h:vol*1000/flow/3600*1.25};                         // +25% travel/overhead
}
function compute(d=draft){
  const pr=printers.find(p=>p.id===d.printer)||printers[0];
  let fil=0,hours=0,grams=0,q=0;const items=[];
  for(const p of d.parts){
    const m=mats[p.mat]||mats[0], qty=Math.max(1,Math.round(num(p.qty,1))||1), w=num(p.w), h=num(p.h);
    fil+=w/1000*m.p*qty; hours+=h*qty; grams+=w*qty; q+=qty;
    items.push({name:p.name.trim(),mat:m.n,q:qty,w,h});
  }
  const elec=num(pr.watt)/1000*hours*num(S.kwh);
  const dep=(num(pr.life)>0?num(pr.price)/num(pr.life):0)*hours+num(pr.maint)*hours;
  const lab=num(d.labMin)/60*num(S.labRate);
  const f=Math.min(num(S.fail),90);
  const failC=(fil+elec+dep)*f/(100-f);                                 // reprints spread over good parts
  const parts=[["الفلامنت",fil],["الكهرباء",elec],["استهلاك الطابعة والصيانة",dep],["هامش الفشل",failC],["التجهيز والتشطيب",lab],["إضافات",num(d.extra)]];
  const cost=parts.reduce((a,p)=>a+p[1],0);
  let total=cost*(1+num(d.margin)/100);
  const r=+S.round; if(r>0)total=Math.ceil(total/r-1e-9)*r;
  const matsUsed=[...new Set(items.map(i=>i.mat))].join("، ");
  return {total,totalCost:cost,w:grams,h:hours,q,cur:S.cur,mat:matsUsed,items,parts,printer:pr.name};
}

/* ============ filament need vs stock ============ */
const failBuf=()=>1+Math.min(num(S.fail),90)/100;
function stockByMat(){const s={};for(const x of spools)s[x.mat]=(s[x.mat]||0)+num(x.left);return s}
function needOf(d){const n={};for(const p of (d&&d.parts)||[]){const m=mats[p.mat]||mats[0],g=num(p.w)*Math.max(1,Math.round(num(p.qty,1))||1);if(g>0)n[m.n]=(n[m.n]||0)+g*failBuf()}return n}
const pending=j=>j.st==="new"&&!j.used;
function reservedBy(exclId){const r={};for(const j of jobs){if(j.id===exclId||!pending(j))continue;const n=needOf(j.d);for(const k in n)r[k]=(r[k]||0)+n[k]}return r}
const gtxt=g=>g>=1000?fmt(g/1000,2)+" kg":fmt(g,0)+" g";
function needRows(need,reserved){
  const st=stockByMat(), keys=Object.keys(need);
  if(!keys.length)return {html:"",short:0};
  let short=0;
  const html=keys.map(k=>{
    const has=spools.some(s=>s.mat===k), stock=st[k]||0, res=reserved?reserved[k]||0:0, avail=Math.max(0,stock-res), lack=need[k]-avail;
    let chip;
    if(!has)chip=`<span class="nchip none">ما فيه بكرة ${esc(k)}</span>`;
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
  if(!spools.length){box.innerHTML=`<div class="nhead">الفلامنت المطلوب</div>`+Object.entries(need).map(([k,g])=>`<div class="nrow"><b>${esc(k)}</b><span>تحتاج <b class="num">${gtxt(g)}</b></span></div>`).join("")+`<p class="note">أضف بكراتك في <a href="#settings">الإعدادات</a> عشان أقول لك إذا المخزون يكفي.</p>`;return}
  const r=needRows(need,reservedBy(draft.editId));
  box.innerHTML=`<div class="nhead">الفلامنت المطلوب <small>يشمل ${esc(fmt(num(S.fail),0))}% احتياط للفشل</small></div>`+r.html+(r.short?`<p class="note bad">المخزون ما يكفي هالطلب — تحتاج تشتري فلامنت.</p>`:"");
}
function renderNeedAll(){
  const need={};for(const j of jobs){if(!pending(j))continue;const n=needOf(j.d);for(const k in n)need[k]=(need[k]||0)+n[k]}
  const card=$("needCard");
  if(!Object.keys(need).length){card.hidden=true;return}
  card.hidden=false;
  const r=needRows(need,null);
  $("needAll").innerHTML=r.html+(!spools.length?`<p class="note">أضف بكراتك في <a href="#settings">الإعدادات</a> عشان تشوف إذا المخزون يكفي.</p>`:"");
  const n=jobs.filter(pending).length;
  $("needSum").textContent=`${n} طلب جديد`+(r.short?` · ${r.short} مادة ناقصة`:"");
}

/* ============ calculator UI ============ */
function matOptions(sel,val){sel.innerHTML=mats.map((m,i)=>`<option value="${i}">${esc(m.n)}</option>`).join("");sel.value=String(+val<mats.length?+val:0)}
function spoolOpts(part){
  const m=mats[part.mat]||mats[0], list=spools.filter(s=>s.mat===m.n);
  if(!list.length)return "";
  return `<option value="">تلقائي</option>`+list.map(s=>`<option value="${esc(s.id)}"${s.id===part.spool?" selected":""}>${esc(s.color||m.n)} · ${esc(fmt(s.left,0))}g</option>`).join("");
}
function renderParts(){
  const many=draft.parts.length>1;
  $("parts").innerHTML=draft.parts.map((p,i)=>{const so=spoolOpts(p);return `<div class="part" data-pid="${esc(p.id)}">
    <div class="part-h"><span class="no num">${i+1}</span><div class="in"><input data-k="name" type="text" value="${esc(p.name)}" placeholder="اسم القطعة (اختياري)" aria-label="اسم القطعة ${i+1}"></div>${many?`<button type="button" class="ib del" data-act="rmPart" aria-label="حذف القطعة"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button>`:""}</div>
    <div class="grid">
      <div><label>المادة <small data-o="mp"></small></label><div class="in"><select data-k="mat" aria-label="مادة القطعة ${i+1}"></select></div></div>
      <div><label>الكمية</label><div class="in"><input data-k="qty" type="number" inputmode="numeric" min="1" step="1" value="${esc(p.qty)}"><span>قطعة</span></div></div>
      <div><label>الوزن للقطعة</label><div class="in"><input data-k="w" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.w)}" placeholder="0"><span>غرام</span></div></div>
      <div><label>الوقت للقطعة</label><div class="in"><input data-k="h" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.h)}" placeholder="0"><span>ساعة</span></div></div>
      ${so?`<div class="full"><label>البكرة</label><div class="in"><select data-k="spool">${so}</select></div></div>`:""}
    </div>
    <details><summary>ما عندك أرقام السلايسر؟ قدّرها من الحجم</summary><div class="estbox">
      <div class="grid">
        <div><label>حجم الموديل</label><div class="in"><input data-e="vol" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.est.vol)}" placeholder="0"><span>سم³</span></div></div>
        <div><label>الحشوة</label><div class="in"><input data-e="infill" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(p.est.infill)}"><span>%</span></div></div>
        <div><label>الجدران والقشرة</label><div class="in"><input data-e="shell" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(p.est.shell)}"><span>%</span></div></div>
        <div><label>الدعامات</label><div class="in"><input data-e="supp" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.est.supp)}"><span>%</span></div></div>
      </div>
      <p class="estp" data-o="est"></p>
      <button type="button" class="use" data-act="useEst">استخدم التقدير</button>
    </div></details>
  </div>`}).join("");
  $("parts").querySelectorAll(".part").forEach((el,i)=>{matOptions(el.querySelector('[data-k="mat"]'),draft.parts[i].mat);partInfo(el,draft.parts[i])});
}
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
  if(k)p[k]=e.target.value;
  if(ek)p.est[ek]=e.target.value;
  partInfo(box,p);saveDraft();recalc();
});
$("parts").addEventListener("change",e=>{if(e.target.dataset.k==="spool"){const [,p]=partOf(e.target);if(p){p.spool=e.target.value;saveDraft()}}});
$("parts").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act]");if(!b)return;
  const [box,p]=partOf(b);if(!p)return;
  if(b.dataset.act==="rmPart"){const i=draft.parts.indexOf(p);draft.parts.splice(i,1);saveDraft();renderParts();recalc();toast("انحذفت القطعة","تراجع",()=>{draft.parts.splice(i,0,p);saveDraft();renderParts();recalc()})}
  if(b.dataset.act==="useEst"){if(!(num(p.est.vol)>0)){toast("اكتب حجم الموديل أول");return}const r=estimate(p);p.w=String(Math.round(r.w));p.h=String(+r.h.toFixed(2));saveDraft();renderParts();recalc();toast("انحط التقدير في الوزن والوقت")}
});
$("addPart").onclick=()=>{const last=draft.parts[draft.parts.length-1];draft.parts.push(newPart(last?last.mat:0));saveDraft();renderParts();recalc();const ps=$("parts").querySelectorAll(".part");ps[ps.length-1].querySelector('[data-k="w"]').focus()};

function fillTop(){
  $("jobName").value=draft.name;$("phone").value=draft.phone;$("due").value=draft.due;
  $("labMin").value=draft.labMin;$("extra").value=draft.extra;$("margin").value=Math.min(300,num(draft.margin,60));
  $("printer").innerHTML=printers.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
  $("printer").value=draft.printer;$("printerWrap").hidden=printers.length<2;
  const ed=draft.editId&&jobs.some(j=>j.id===draft.editId);
  $("editPill").hidden=!ed;$("save").textContent=ed?"حفظ التعديل":"حفظ الطلب";
}
for(const id of ["jobName","phone","due","printer","labMin","extra","margin"]){
  const key={jobName:"name"}[id]||id;
  $(id).addEventListener("input",()=>{draft[key]=$(id).value;saveDraft();recalc()});
}
$("mChips").addEventListener("click",e=>{const b=e.target.closest("button[data-m]");if(!b)return;$("margin").value=b.dataset.m;draft.margin=b.dataset.m;saveDraft();recalc()});
$("newOrder").onclick=()=>{const prev=clone(draft);draft=newDraft();saveDraft();fillTop();renderParts();recalc();toast("طلب جديد","تراجع",()=>{draft=prev;saveDraft();fillTop();renderParts();recalc()})};

function recalc(){
  const cur=S.cur;
  document.querySelectorAll(".cur").forEach(e=>e.textContent=cur);
  document.querySelectorAll(".cur-k").forEach(e=>e.textContent=cur+"/ك.و.س");
  document.querySelectorAll(".cur-h").forEach(e=>e.textContent=cur+"/ساعة");
  const R=compute(), money=v=>fmt(v,2)+" "+cur;
  $("price").textContent=money(R.total);
  $("priceSub").textContent=R.q>1?`${R.q} قطع · متوسط القطعة ${money(R.total/R.q)}`:"";
  $("cost").textContent=fmt(R.totalCost,2);
  $("profit").textContent=fmt(R.total-R.totalCost,2);
  $("pm").textContent=R.total>0?Math.round((R.total-R.totalCost)/R.total*100)+"%":"—";
  $("wt").textContent=`${fmt(R.w,0)}g · ${hm(R.h)}`;
  $("cost2").textContent=money(R.totalCost);
  $("marginV").textContent=$("margin").value+"%";
  document.querySelectorAll("#mChips button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===String($("margin").value)));
  $("bar").innerHTML=R.parts.map((p,i)=>R.totalCost>0&&p[1]>0?`<i style="width:${p[1]/R.totalCost*100}%;background:${COLS[i]}"></i>`:"").join("");
  $("legend").innerHTML=R.parts.map((p,i)=>`<li><i style="background:${COLS[i]}"></i><span>${p[0]}</span><b class="num">${fmt(p[1],2)}</b><em class="num">${R.totalCost>0?Math.round(p[1]/R.totalCost*100):0}%</em></li>`).join("");
  renderNeed();
  $("partsSum").textContent=draft.parts.length>1?`${draft.parts.length} أنواع · ${R.q} قطعة`:"";
}

/* ============ quote: text, WhatsApp, image ============ */
function quoteText(j){
  const R=j.R, m=v=>fmt(v,2)+" "+R.cur;
  const lines=[`عرض سعر — طباعة ثلاثية الأبعاد`+(S.shopName?`\n${S.shopName}`:"")];
  if(j.name)lines.push(`الطلب: ${j.name}`);
  lines.push("");
  R.items.forEach((it,i)=>lines.push(`${R.items.length>1?(i+1)+". ":""}${it.name||"قطعة"} — ${it.mat} × ${it.q}`));
  lines.push("",`الإجمالي: ${m(R.total)}`);
  if(j.due)lines.push(`موعد التسليم: ${j.due}`);
  if(S.shopLine)lines.push("",S.shopLine);
  lines.push("",`— ${CREDIT}: ${APP_URL}`);
  return lines.join("\n");
}
const draftJob=()=>({name:draft.name.trim(),phone:draft.phone,due:draft.due,date:today(),R:compute()});
function waNumber(ph){
  let d=String(ph||"").replace(/\D/g,"");
  if(d.startsWith("00"))d=d.slice(2);
  if(/^05\d{8}$/.test(d))d="971"+d.slice(1);       // UAE mobile 05xxxxxxxx
  else if(/^5\d{8}$/.test(d))d="971"+d;
  return d;
}
function openWA(j){
  const n=waNumber(j.phone), url=`https://wa.me/${n}?text=${encodeURIComponent(quoteText(j))}`;
  const w=window.open(url,"_blank"); if(!w)location.href=url;
  if(!n)toast("ما فيه رقم — اختر الزبون من واتساب");
}
async function copyText(txt){
  const box=$("quoteBox");
  try{await navigator.clipboard.writeText(txt);box.hidden=true;toast("تم النسخ — الصقه في رسالة للزبون")}
  catch(e){box.value=txt;box.hidden=false;box.focus();box.select();toast("انسخ النص من المربع")}
}
function loadImg(src){return new Promise(r=>{if(!src)return r(null);const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src})}
async function quoteImage(j){
  try{await Promise.all([400,600,700].map(w=>document.fonts.load(`${w} 20px "Plex Ar"`,"عرض")))}catch(e){}
  const R=j.R, W=1080, F='"Plex Ar", system-ui, sans-serif', P=72;
  const rows=R.items.length, H=588+rows*84+(j.due?60:0)+(S.shopLine?44:0)+80;
  const c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");
  x.direction="rtl";x.textBaseline="alphabetic";
  x.fillStyle="#ffffff";x.fillRect(0,0,W,H);
  // header band
  x.fillStyle="#1f2a31";x.fillRect(0,0,W,210);
  const lg=await loadImg(logo); let tx=W-P;
  if(lg){const s=120,r=Math.min(s/lg.width,s/lg.height),w=lg.width*r,h=lg.height*r;x.fillStyle="#ffffff";roundRect(x,W-P-136,45,136,120,22);x.fill();x.drawImage(lg,W-P-136+(136-w)/2,45+(120-h)/2,w,h);tx=W-P-136-28}
  x.textAlign="right";x.fillStyle="#ffffff";x.font=`700 46px ${F}`;x.fillText(S.shopName||"عرض سعر",tx,112);
  x.fillStyle="#9fb0b8";x.font=`400 28px ${F}`;x.fillText(S.shopName?"عرض سعر · طباعة ثلاثية الأبعاد":"طباعة ثلاثية الأبعاد",tx,158);
  x.textAlign="left";x.fillStyle="#9fb0b8";x.font=`400 26px ${F}`;x.direction="ltr";x.fillText(j.date||today(),P,112);x.direction="rtl";
  // order title
  let y=290;x.textAlign="right";x.fillStyle="#172026";x.font=`700 40px ${F}`;x.fillText(j.name||"طلب طباعة",W-P,y);
  y+=36;x.strokeStyle="#e2e7ea";x.lineWidth=2;
  // rows
  x.fillStyle="#5f6b72";x.font=`400 24px ${F}`;y+=40;x.fillText("القطعة",W-P,y);x.textAlign="left";x.fillText("الكمية",P,y);
  y+=22;x.beginPath();x.moveTo(P,y);x.lineTo(W-P,y);x.stroke();
  for(const it of R.items){
    y+=56;x.textAlign="right";x.fillStyle="#172026";x.font=`600 32px ${F}`;x.fillText(it.name||"قطعة",W-P,y);
    x.fillStyle="#5f6b72";x.font=`400 24px ${F}`;x.fillText(it.mat,W-P,y+30);
    x.textAlign="left";x.direction="ltr";x.fillStyle="#172026";x.font=`600 32px ${F}`;x.fillText("× "+it.q,P,y);x.direction="rtl";
    y+=28;x.beginPath();x.moveTo(P,y+12);x.lineTo(W-P,y+12);x.stroke();
  }
  // total
  y+=70;x.fillStyle="#fff4ec";roundRect(x,P,y,W-2*P,130,24);x.fill();
  x.textAlign="right";x.fillStyle="#5f6b72";x.font=`400 28px ${F}`;x.fillText("الإجمالي",W-P-32,y+76);
  x.textAlign="left";x.fillStyle="#e85a0c";x.font=`700 60px ${F}`;x.fillText(`${fmt(R.total,2)} ${R.cur}`,P+32,y+86);
  y+=130;
  if(j.due){y+=60;x.textAlign="right";x.fillStyle="#172026";x.font=`600 28px ${F}`;x.fillText("موعد التسليم: "+j.due,W-P,y)}
  if(S.shopLine){x.textAlign="center";x.fillStyle="#5f6b72";x.font=`400 24px ${F}`;x.fillText(S.shopLine,W/2,H-80)}
  x.textAlign="center";x.fillStyle="#9aa6ac";x.font=`400 20px ${F}`;x.fillText(CREDIT+" — انستقرام tarafdesign9",W/2,H-34);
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
$("wa").onclick=()=>openWA(draftJob());
$("img").onclick=()=>shareImage(draftJob());
$("copy").onclick=()=>copyText(quoteText(draftJob()));

/* ============ share the app ============ */
async function shareApp(){
  const data={title:"حاسبة الطباعة الثلاثية",text:"حاسبة مجانية لتكلفة وسعر بيع الطباعة الثلاثية الأبعاد، تشتغل على الجوال وبدون نت:",url:APP_URL};
  try{if(navigator.share){await navigator.share(data);return}}catch(e){if(e&&e.name==="AbortError")return}
  copyText(data.text+"\n"+APP_URL);
}
$("shareApp").onclick=shareApp;
$("shareWa").onclick=()=>{const t="حاسبة مجانية لتكلفة وسعر بيع الطباعة الثلاثية الأبعاد 👇\n"+APP_URL;const u="https://wa.me/?text="+encodeURIComponent(t);const w=window.open(u,"_blank");if(!w)location.href=u};

/* ============ toast ============ */
let tTimer;
function toast(text,action,fn){
  const t=$("toast");t.textContent="";const s=document.createElement("span");s.textContent=text;t.append(s);
  if(action){const b=document.createElement("button");b.type="button";b.textContent=action;b.onclick=()=>{fn();t.classList.remove("on")};t.append(b)}
  t.classList.add("on");clearTimeout(tTimer);tTimer=setTimeout(()=>t.classList.remove("on"),action?5000:2400);
}

/* ============ orders ============ */
function saveJob(){
  const R=compute();
  if(!(R.w>0)&&!(R.h>0)){toast("اكتب وزن ووقت القطعة أول");return}
  const ex=draft.editId&&jobs.find(j=>j.id===draft.editId);
  const name=draft.name.trim()||`طلب ${jobs.length+1}`;
  if(ex){
    const wasUsed=ex.used; if(wasUsed)restoreStock(ex);
    Object.assign(ex,{name,phone:draft.phone,due:draft.due,d:clone(draft),R:strip(R)});
    if(wasUsed)useStock(ex);
    saveJobs();toast("انحفظ التعديل ✓");
  }else{
    const id=uid();draft.editId=id;
    jobs.unshift({id,name,phone:draft.phone,due:draft.due,date:today(),st:"new",d:clone(draft),R:strip(R)});
    saveJobs();toast("انحفظ الطلب ✓","عرض الطلبات",()=>{location.hash="orders"});
  }
  saveDraft();fillTop();renderJobs();
}
const strip=R=>({total:R.total,totalCost:R.totalCost,w:R.w,h:R.h,q:R.q,cur:R.cur,mat:R.mat,items:R.items});
function dueChip(j){
  if(!j.due||j.st==="done")return "";
  const d=daysTo(j.due);
  const [c,t]=d<0?["late",`متأخر ${-d} يوم`]:d===0?["soon","التسليم اليوم"]:d===1?["soon","التسليم بكرة"]:d<=3?["soon",`بعد ${d} أيام`]:["ok",`التسليم ${j.due}`];
  return `<span class="due ${c}">${t}</span>`;
}
function shortChip(j){
  if(!pending(j)||!spools.length)return "";
  const n=needOf(j.d),st=stockByMat();
  return Object.keys(n).some(k=>n[k]>(st[k]||0))?`<span class="due late">المخزون ما يكفي</span>`:"";
}
const ICON={
  open:'<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  wa:'<svg viewBox="0 0 24 24"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.6-2-.9-.8.8a4 4 0 0 1-2-2l.8-.8-.9-2z"/></svg>',
  img:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>',
  del:'<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>'
};
function sortJobs(list){
  const key=j=>j.st!=="done"&&j.due?j.due:"9999";
  return list.slice().sort((a,b)=>key(a).localeCompare(key(b))||String(b.date).localeCompare(String(a.date)));
}
function renderJobs(){
  const q=$("search").value.trim().toLowerCase(), cur=S.cur;
  let list=jobs.filter(j=>(!q||j.name.toLowerCase().includes(q)||String(j.phone||"").includes(q))&&(filter==="all"||(filter==="open"?j.st!=="done":j.st===filter)));
  if(filter!=="done"&&filter!=="all")list=sortJobs(list);
  $("empty").hidden=jobs.length>0;
  $("saved").innerHTML=list.length||!jobs.length?list.map(j=>{const R=j.R;return `<li data-id="${esc(j.id)}">
    <div class="o-h"><b>${esc(j.name)}${j.phone?`<small>${esc(j.phone)}</small>`:""}</b><span class="num">${esc(fmt(R.total,2))} ${esc(R.cur)}</span></div>
    <div class="o-p">${R.items.map(it=>`<div>${esc(it.name||"قطعة")} <span>· ${esc(it.mat)} × ${esc(it.q)}</span></div>`).join("")}</div>
    <div class="o-m"><span class="num">${esc(j.date)}</span><span class="num">${esc(fmt(R.w,0))}g · ${esc(hm(R.h))}</span><span>ربح <b class="num">${esc(fmt(R.total-R.totalCost,2))}</b></span>${dueChip(j)}${shortChip(j)}</div>
    <div class="o-f"><select class="st" data-s="${j.st}" aria-label="حالة الطلب">${Object.entries(STATUS).map(([k,v])=>`<option value="${k}"${k===j.st?" selected":""}>${v}</option>`).join("")}</select><span class="gap1"></span>
      <button type="button" class="ib" data-act="open" aria-label="فتح في الحاسبة">${ICON.open}</button>
      <button type="button" class="ib" data-act="wa" aria-label="إرسال واتساب">${ICON.wa}</button>
      <button type="button" class="ib" data-act="img" aria-label="صورة عرض السعر">${ICON.img}</button>
      <button type="button" class="ib del" data-act="del" aria-label="حذف">${ICON.del}</button></div>
  </li>`}).join(""):`<li class="empty" style="grid-column:1/-1"><b>ما فيه نتائج</b><span>جرّب بحث أو تصفية ثانية.</span></li>`;
  // stats (current currency)
  const mine=jobs.filter(j=>j.R.cur===cur), mo=today().slice(0,7);
  const sum=(a,f)=>a.reduce((s,j)=>s+f(j),0);
  const thisMo=mine.filter(j=>String(j.date).startsWith(mo));
  const open=jobs.filter(j=>j.st!=="done");
  const late=open.filter(j=>j.due&&daysTo(j.due)<0).length, soon=open.filter(j=>j.due&&daysTo(j.due)>=0&&daysTo(j.due)<=2).length;
  $("stats").innerHTML=`<div><small>طلبات مفتوحة</small><b class="num">${open.length}</b></div>
    <div class="${late?"late":""}"><small>${late?"متأخرة":"تسليم خلال يومين"}</small><b class="num">${late||soon}</b></div>
    <div class="acc"><small>مبيعات هالشهر (${esc(cur)})</small><b class="num">${esc(fmt(sum(thisMo,j=>j.R.total),0))}</b></div>
    <div><small>ربح هالشهر</small><b class="num">${esc(fmt(sum(thisMo,j=>j.R.total-j.R.totalCost),0))}</b></div>`;
  const bd=$("badge");bd.textContent=open.length;bd.hidden=!open.length;bd.classList.toggle("warn",late>0);
  renderReport(mine);
  renderNeedAll();
}
function renderReport(mine){
  const months=[];const d=new Date();d.setDate(1);
  for(let i=5;i>=0;i--){const m=new Date(d.getFullYear(),d.getMonth()-i,1);months.push({k:ymd(m).slice(0,7),l:m.toLocaleString("ar",{month:"short"}),s:0,p:0})}
  for(const j of mine){const m=months.find(x=>String(j.date).startsWith(x.k));if(m){m.s+=j.R.total;m.p+=j.R.total-j.R.totalCost}}
  const mx=Math.max(1,...months.map(m=>m.s));
  $("chart").innerHTML=months.map(m=>`<div class="col"><i class="s" style="height:${m.s/mx*100}%"></i><i class="p" style="height:${Math.max(0,m.p)/mx*100}%"></i>${m.s?`<em class="num" style="bottom:calc(${m.s/mx*100}% + 4px)">${esc(fmt(m.s,0))}</em>`:""}<b>${esc(m.l)}</b></div>`).join("");
  const tot=months.reduce((a,m)=>a+m.s,0);
  $("repSum").textContent=tot?`آخر ٦ شهور: ${fmt(tot,0)} ${S.cur}`:"";
  const g={};for(const j of jobs)for(const it of j.R.items||[])g[it.mat]=(g[it.mat]||0)+it.w*it.q;
  const top=Object.entries(g).sort((a,b)=>b[1]-a[1]).slice(0,5), gm=Math.max(1,...top.map(t=>t[1]));
  $("matUse").innerHTML=top.length?top.map(([m,w])=>`<div class="mu"><span>${esc(m)}</span><div class="tr"><i style="width:${w/gm*100}%"></i></div><span class="num">${esc(w>=1000?fmt(w/1000,2)+" kg":fmt(w,0)+" g")}</span></div>`).join(""):`<p class="note">ما فيه بيانات للحين.</p>`;
}
function setStatus(j,st){
  const prev=j.st;j.st=st;
  if(st!=="new"&&!j.used)useStock(j);
  if(st==="new"&&j.used)restoreStock(j);
  saveJobs();renderJobs();renderSpools();renderNeed();
  const low=spools.filter(s=>s.left<num(S.lowG,150));
  toast(low.length&&st!=="new"&&prev==="new"?`الحالة: ${STATUS[st]} · انتبه: ${low.length} بكرة قربت تخلص`:`الحالة: ${STATUS[st]}`);
}
function useStock(j){
  const ded=[];
  for(const p of (j.d&&j.d.parts)||[]){
    const m=mats[p.mat]||mats[0], g=num(p.w)*Math.max(1,num(p.qty,1));
    if(!(g>0))continue;
    let s=spools.find(x=>x.id===p.spool)||spools.filter(x=>x.mat===m.n).sort((a,b)=>b.left-a.left)[0];
    if(!s)continue;
    const take=Math.min(s.left,g);s.left=+(s.left-take).toFixed(1);ded.push({id:s.id,g:take});
  }
  j.used=true;j.ded=ded;writeLS(K.spl,spools);
}
function restoreStock(j){
  for(const d of j.ded||[]){const s=spools.find(x=>x.id===d.id);if(s)s.left=+(s.left+d.g).toFixed(1)}
  j.used=false;j.ded=[];writeLS(K.spl,spools);
}
$("saved").addEventListener("change",e=>{
  const s=e.target.closest("select.st");if(!s)return;
  const j=jobs.find(x=>x.id===s.closest("li").dataset.id);if(j)setStatus(j,s.value);
});
$("saved").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act]");if(!b)return;
  const id=b.closest("li").dataset.id, i=jobs.findIndex(j=>j.id===id); if(i<0)return;
  const j=jobs[i];
  if(b.dataset.act==="open"){draft=clone(j.d);draft.editId=j.id;if(!printers.some(p=>p.id===draft.printer))draft.printer=printers[0].id;saveDraft();fillTop();renderParts();recalc();location.hash="calc";toast("انفتح الطلب للتعديل")}
  if(b.dataset.act==="wa")openWA(j);
  if(b.dataset.act==="img")shareImage(j);
  if(b.dataset.act==="del"){jobs.splice(i,1);saveJobs();renderJobs();toast("انحذف الطلب","تراجع",()=>{jobs.splice(i,0,j);saveJobs();renderJobs()})}
});
$("fChips").addEventListener("click",e=>{const b=e.target.closest("button[data-f]");if(!b)return;filter=b.dataset.f;document.querySelectorAll("#fChips button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderJobs()});
$("search").addEventListener("input",renderJobs);
$("save").onclick=saveJob;

/* ============ settings ============ */
function fillSettings(){
  for(const k of SET_IDS)$(k).value=S[k];
  $("shopSub").textContent=S.shopName||"طباعة ثلاثية الأبعاد";
  renderLogo();renderMats();renderSpools();renderPrinters();
}
for(const k of SET_IDS)$(k).addEventListener("input",()=>{
  S[k]=$(k).value;writeLS(K.set,S);
  if(k==="cur"){renderMats();renderJobs()}
  if(k==="shopName")$("shopSub").textContent=S.shopName||"طباعة ثلاثية الأبعاد";
  if(k==="lowG")renderSpools();
  if(k==="flow")renderParts();
  recalc();
});
function renderLogo(){
  const b=$("logoBox");b.innerHTML=logo?`<img alt="الشعار">`:"<span>بدون شعار</span>";if(logo)b.querySelector("img").src=logo;$("logoDel").hidden=!logo;
}
$("logoFile").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value="";if(!f)return;
  const img=await loadImg(URL.createObjectURL(f));if(!img){toast("الصورة ما انفتحت");return}
  const s=Math.min(1,320/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);
  c.getContext("2d").drawImage(img,0,0,c.width,c.height);logo=c.toDataURL("image/png");writeLS(K.logo,logo);renderLogo();toast("انحفظ الشعار");
});
$("logoDel").onclick=()=>{const prev=logo;logo="";writeLS(K.logo,"");renderLogo();toast("انشال الشعار","تراجع",()=>{logo=prev;writeLS(K.logo,logo);renderLogo()})};

function renderMats(){
  $("matRows").innerHTML=mats.map((m,i)=>`<tr><td>${esc(m.n)}</td><td class="num">${esc(m.d)} g/cm³</td><td><div class="in"><input type="number" inputmode="decimal" min="0" step="any" data-mi="${i}" value="${esc(m.p)}" aria-label="سعر كيلو ${esc(m.n)}"><span>${esc(S.cur)}</span></div></td></tr>`).join("");
}
$("matRows").addEventListener("input",e=>{const i=e.target.dataset.mi;if(i==null)return;mats[+i].p=num(e.target.value);writeLS(K.mats,mats);document.querySelectorAll(".part").forEach((el,k)=>partInfo(el,draft.parts[k]));recalc()});

function renderSpools(){
  const low=num(S.lowG,150);
  $("spools").innerHTML=spools.length?spools.map(s=>{const pct=s.size>0?Math.max(0,Math.min(100,s.left/s.size*100)):0, isLow=s.left<low;return `<div class="sp${isLow?" low":""}" data-sid="${esc(s.id)}">
    <div class="grid">
      <div><label>المادة</label><div class="in"><select data-k="mat">${mats.map(m=>`<option${m.n===s.mat?" selected":""}>${esc(m.n)}</option>`).join("")}</select></div></div>
      <div><label>اللون أو الاسم</label><div class="in"><input data-k="color" type="text" value="${esc(s.color)}" placeholder="مثلاً: أسود"></div></div>
      <div><label>الباقي</label><div class="in"><input data-k="left" type="number" inputmode="decimal" min="0" step="any" value="${esc(s.left)}"><span>غرام</span></div></div>
      <div><label>حجم البكرة</label><div class="in"><input data-k="size" type="number" inputmode="decimal" min="1" step="any" value="${esc(s.size)}"><span>غرام</span></div></div>
    </div>
    <div class="meter"><i style="width:${pct}%"></i></div>
    <div class="sf"><b>${isLow?"قربت تخلص":Math.round(pct)+"% باقي"}</b><button type="button" class="delx" data-act="rmSpool">حذف البكرة</button></div>
  </div>`}).join(""):`<p class="note">ما فيه بكرات. أضف بكراتك عشان يتابع المخزون.</p>`;
  const lowN=spools.filter(s=>s.left<low).length;
  $("stockSum").textContent=spools.length?`${spools.length} بكرة · ${fmt(spools.reduce((a,s)=>a+s.left,0)/1000,2)} kg`+(lowN?` · ${lowN} قربت تخلص`:""):"";
  $("badge2").hidden=!lowN;
  if(draft)renderNeed();
}
$("spools").addEventListener("input",e=>{
  const box=e.target.closest(".sp");if(!box)return;const s=spools.find(x=>x.id===box.dataset.sid);if(!s)return;
  const k=e.target.dataset.k;if(!k)return;
  s[k]=k==="left"||k==="size"?num(e.target.value):e.target.value;writeLS(K.spl,spools);
  if(k==="mat"||k==="color"){renderParts()}
  const low=num(S.lowG,150),pct=s.size>0?Math.max(0,Math.min(100,s.left/s.size*100)):0;
  box.classList.toggle("low",s.left<low);box.querySelector(".meter i").style.width=pct+"%";box.querySelector(".sf b").textContent=s.left<low?"قربت تخلص":Math.round(pct)+"% باقي";
  const lowN=spools.filter(x=>x.left<low).length;$("badge2").hidden=!lowN;
  renderNeed();
});
$("spools").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act=rmSpool]");if(!b)return;
  const i=spools.findIndex(x=>x.id===b.closest(".sp").dataset.sid);if(i<0)return;const s=spools[i];
  spools.splice(i,1);writeLS(K.spl,spools);renderSpools();renderParts();
  toast("انحذفت البكرة","تراجع",()=>{spools.splice(i,0,s);writeLS(K.spl,spools);renderSpools();renderParts()});
});
$("addSpool").onclick=()=>{spools.push({id:uid(),mat:(mats[0]||{}).n||"PLA",color:"",left:1000,size:1000});writeLS(K.spl,spools);renderSpools();renderParts();const l=$("spools").querySelectorAll(".sp");l[l.length-1].querySelector('[data-k="color"]').focus()};

function renderPrinters(){
  $("printers").innerHTML=printers.map(p=>`<div class="pr" data-prid="${esc(p.id)}">
    <div class="grid">
      <div class="full"><label>الاسم</label><div class="in"><input data-k="name" type="text" value="${esc(p.name)}"></div></div>
      <div><label>الاستهلاك</label><div class="in"><input data-k="watt" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.watt)}"><span>واط</span></div></div>
      <div><label>سعر الطابعة</label><div class="in"><input data-k="price" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.price)}"><span class="cur">${esc(S.cur)}</span></div></div>
      <div><label>العمر المتوقع</label><div class="in"><input data-k="life" type="number" inputmode="decimal" min="1" step="any" value="${esc(p.life)}"><span>ساعة</span></div></div>
      <div><label>الصيانة</label><div class="in"><input data-k="maint" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.maint)}"><span class="cur-h">${esc(S.cur)}/ساعة</span></div></div>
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

/* ============ export / import / reset ============ */
async function deliver(name,type,text){
  const blob=new Blob([text],{type});
  try{const file=new File([blob],name,{type});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:name});return}}catch(e){if(e&&e.name==="AbortError")return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
}
$("expJson").onclick=()=>deliver(`print3d-backup-${today()}.json`,"application/json",JSON.stringify({app:"print3d-calc",v:4,S,mats,printers,spools,logo,draft,jobs}));
$("expCsv").onclick=()=>{
  if(!jobs.length){toast("ما فيه طلبات للتصدير");return}
  const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;
  const rows=[["التاريخ","الطلب","الجوال","الحالة","موعد التسليم","القطع","عدد القطع","الوزن (g)","الوقت (ساعة)","التكلفة","السعر","الربح","العملة"]]
    .concat(jobs.map(j=>{const R=j.R;return [j.date,j.name,j.phone||"",STATUS[j.st],j.due||"",R.items.map(i=>`${i.name||"قطعة"} ${i.mat}×${i.q}`).join(" | "),R.q,R.w.toFixed(0),R.h.toFixed(2),R.totalCost.toFixed(2),R.total.toFixed(2),(R.total-R.totalCost).toFixed(2),R.cur]}));
  deliver(`print3d-orders-${today()}.csv`,"text/csv","﻿"+rows.map(r=>r.map(q).join(",")).join("\r\n"));
};
$("impFile").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value="";if(!f)return;
  try{
    const d=JSON.parse(await f.text());if(!d||d.app!=="print3d-calc")throw 0;
    if(d.v>=4){
      if(d.S)S={...SET_DEF,...d.S};
      if(Array.isArray(d.printers)&&d.printers.length)printers=d.printers;
      if(Array.isArray(d.spools))spools=d.spools;
      if(typeof d.logo==="string"&&d.logo.startsWith("data:image/"))logo=d.logo;
    }else if(d.settings){for(const k of SET_IDS)if(d.settings[k]!=null)S[k]=String(d.settings[k])}
    if(Array.isArray(d.mats)&&d.mats.every(m=>m&&typeof m.n==="string"&&isFinite(+m.p)&&isFinite(+m.d)))mats=d.mats.map(m=>({n:m.n,d:+m.d,p:+m.p}));
    let added=0;
    if(Array.isArray(d.jobs)){const have=new Set(jobs.map(j=>j.id));for(const j of d.jobs){if(j&&j.id&&j.R&&!have.has(j.id)){migrateJob(j);jobs.push(j);added++}}jobs.sort((a,b)=>String(b.date).localeCompare(String(a.date)))}
    writeLS(K.logo,logo);saveAll();fillSettings();fillTop();renderParts();recalc();renderJobs();
    toast(`تم الاستيراد · ${added} طلب جديد`);
  }catch(err){toast("الملف غير صالح")}
});
$("reset").onclick=()=>{
  const prev={S:clone(S),mats:clone(mats),printers:clone(printers)};
  S={...SET_DEF,shopName:S.shopName,shopLine:S.shopLine};mats=MAT_DEF.map(m=>({n:m[0],d:m[1],p:m[2]}));
  const keep=printers[0];printers=PRN_DEF();printers[0].id=keep.id;printers[0].name=keep.name;
  saveAll();fillSettings();fillTop();renderParts();recalc();renderJobs();
  toast("رجعت الأسعار والإعدادات المبدئية (الطلبات والمخزون ما تأثروا)","تراجع",()=>{S=prev.S;mats=prev.mats;printers=prev.printers;saveAll();fillSettings();fillTop();renderParts();recalc();renderJobs()});
};

/* ============ routing ============ */
function route(){
  let v=location.hash.slice(1);if(!TITLES[v])v="calc";
  for(const k in TITLES)$("v-"+k).hidden=k!==v;
  document.querySelectorAll("[data-v]").forEach(a=>{if(a.dataset.v===v)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  $("viewTitle").textContent=TITLES[v];
  if(v==="orders")renderJobs();
  window.scrollTo(0,0);
}
window.addEventListener("hashchange",route);

/* ============ start ============ */
load();
$("ver").textContent="v"+APP_VERSION;
fillSettings();fillTop();renderParts();recalc();renderJobs();route();

/* ============ offline support ============ */
if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
}

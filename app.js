"use strict";
{
const APP_VERSION="3.0";
/* name, density g/cm³, default price per kg */
const MAT_DEF=[["PLA",1.24,85],["PETG",1.27,95],["ABS",1.04,90],["ASA",1.07,110],["TPU",1.21,140],["Nylon",1.14,180],["PLA+",1.24,95],["Resin",1.10,160]];
const COLS=["var(--acc)","var(--teal)","var(--ylw)","var(--blu)","var(--pur)","var(--red)"];
const IDS=["weight","hours","vol","infill","shell","supp","flow","qty","mat","watt","kwh","pPrice","life","maint","fail","labMin","labRate","extra","margin","cur","round"];
const SETTING_IDS=["flow","watt","kwh","pPrice","life","maint","fail","labRate","cur","round"];
const KEY="p3dcalc_v1", JOBS="p3dcalc_jobs_v1", MKEY="p3dcalc_mats_v1";
const STATUS={new:"جديد",printing:"قيد الطباعة",done:"تم التسليم"};
const TITLES={calc:"الحاسبة",orders:"الطلبات",settings:"الإعدادات"};

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d)=>(isFinite(v)?v:0).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const hm=h=>{const t=Math.round((h||0)*60);return `${Math.floor(t/60)}h ${String(t%60).padStart(2,"0")}m`};
const n=k=>{const v=parseFloat($(k).value);return isFinite(v)&&v>=0?v:0};
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};

function readLS(k,f){try{const v=JSON.parse(localStorage.getItem(k)||"null");return v??f}catch(e){return f}}
function writeLS(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}

const DEF={};
let mode="sl", jobs=[], mats=MAT_DEF.map(m=>({n:m[0],d:m[1],p:m[2]})), filter="all";

/* ---------- materials ---------- */
function matOptions(){
  const sel=$("mat"), v=sel.value||"0", cur=$("cur").value;
  sel.innerHTML=mats.map((m,i)=>`<option value="${i}">${esc(m.n)}</option>`).join("");
  sel.value=+v<mats.length?v:"0";
}
function matRows(){
  $("matRows").innerHTML=mats.map((m,i)=>`<tr><td>${esc(m.n)}</td><td class="num">${esc(m.d)} g/cm³</td><td><div class="in"><input type="number" inputmode="decimal" min="0" step="any" data-mi="${i}" value="${esc(m.p)}" aria-label="سعر كيلو ${esc(m.n)}"><span class="cur"></span></div></td></tr>`).join("");
}
$("matRows").addEventListener("input",e=>{
  const i=e.target.dataset.mi; if(i==null)return;
  const v=parseFloat(e.target.value); mats[+i].p=isFinite(v)&&v>=0?v:0;
  writeLS(MKEY,mats); matOptions(); render();
});

/* ---------- state in/out ---------- */
function snapshot(){const s={mode};IDS.forEach(k=>s[k]=$(k).value);return s}
function apply(s){if(!s)return;IDS.forEach(k=>{if(s[k]!=null&&$(k))$(k).value=s[k]});setMode(s.mode==="es"?"es":"sl")}
function setMode(m){mode=m;$("mSl").setAttribute("aria-pressed",m==="sl");$("mEs").setAttribute("aria-pressed",m==="es");$("slicer").hidden=m!=="sl";$("estim").hidden=m!=="es"}

/* ---------- calculation ---------- */
function compute(){
  const mat=mats[+$("mat").value]||mats[0];
  let w,h;
  if(mode==="es"){
    const sh=Math.min(n("shell"),100)/100, inf=Math.min(n("infill"),100)/100;
    const matVol=n("vol")*(sh+(1-sh)*inf)*(1+n("supp")/100);   // cm³ of plastic
    w=matVol*mat.d;
    h=n("flow")>0?matVol*1000/n("flow")/3600*1.25:0;             // +25% travel/overhead
  }else{w=n("weight");h=n("hours")}
  const fil=w/1000*mat.p;
  const elec=n("watt")/1000*h*n("kwh");
  const dep=(n("life")>0?n("pPrice")/n("life"):0)*h+n("maint")*h;
  const lab=n("labMin")/60*n("labRate");
  const f=Math.min(n("fail"),90);
  const failC=(fil+elec+dep)*f/(100-f);                          // reprints spread over good parts
  const parts=[["الفلامنت",fil],["الكهرباء",elec],["استهلاك الطابعة والصيانة",dep],["هامش الفشل",failC],["التجهيز والتشطيب",lab],["إضافات",n("extra")]];
  const cost=parts.reduce((a,p)=>a+p[1],0);
  let price=cost*(1+n("margin")/100);
  const r=+$("round").value; if(r>0)price=Math.ceil(price/r-1e-9)*r;
  const q=Math.max(1,Math.round(n("qty"))||1);
  return {mat:mat.n,w,h,q,cost,price,cur:$("cur").value,parts};
}

function render(){
  const cur=$("cur").value;
  document.querySelectorAll(".cur").forEach(e=>e.textContent=cur);
  document.querySelectorAll(".cur-k").forEach(e=>e.textContent=cur+"/ك.و.س");
  document.querySelectorAll(".cur-h").forEach(e=>e.textContent=cur+"/ساعة");
  const R=compute(), money=v=>fmt(v,2)+" "+cur;
  $("estOut").innerHTML=mode==="es"?`التقدير: <b class="num">${fmt(R.w,0)} g</b> فلامنت و<b class="num">${hm(R.h)}</b> طباعة. للدقة استخدم أرقام السلايسر.`:"";
  $("price").textContent=money(R.price);
  $("priceAll").textContent=R.q>1?`${R.q} قطع · الإجمالي ${money(R.price*R.q)}`:"";
  $("matPill").textContent=R.mat;
  {const m=mats[+$("mat").value]||mats[0];$("matPrice").textContent=`${fmt(m.p,0)} ${cur}/كغ`;}
  $("cost").textContent=fmt(R.cost,2);
  $("profit").textContent=fmt(R.price-R.cost,2);
  $("pm").textContent=R.price>0?Math.round((R.price-R.cost)/R.price*100)+"%":"—";
  $("wt").textContent=`${fmt(R.w,0)}g · ${hm(R.h)}`;
  $("cost2").textContent=money(R.cost);
  $("marginV").textContent=$("margin").value+"%";
  document.querySelectorAll("#mChips button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===$("margin").value));
  $("bar").innerHTML=R.parts.map((p,i)=>R.cost>0&&p[1]>0?`<i style="width:${p[1]/R.cost*100}%;background:${COLS[i]}"></i>`:"").join("");
  $("legend").innerHTML=R.parts.map((p,i)=>`<li><i style="background:${COLS[i]}"></i><span>${p[0]}</span><b class="num">${fmt(p[1],2)}</b><em class="num">${R.cost>0?Math.round(p[1]/R.cost*100):0}%</em></li>`).join("");
  writeLS(KEY,snapshot());
}

/* ---------- quote / clipboard / toast ---------- */
function quoteText(R,name){
  const m=v=>fmt(v,2)+" "+R.cur;
  return `عرض سعر طباعة ثلاثية الأبعاد`+(name?`\nالطلب: ${name}`:"")+
    `\nالمادة: ${R.mat}\nالوزن: ${fmt(R.w,0)} غرام · وقت الطباعة: ${hm(R.h)}\nسعر القطعة: ${m(R.price)}`+
    (R.q>1?`\nالكمية: ${R.q} · الإجمالي: ${m(R.price*R.q)}`:"");
}
async function copyText(txt){
  const box=$("quoteBox");
  try{await navigator.clipboard.writeText(txt);box.hidden=true;toast("تم النسخ — الصقه في رسالة للزبون")}
  catch(e){box.value=txt;box.hidden=false;box.focus();box.select();toast("انسخ النص من المربع")}
}
let tTimer;
function toast(text,action,fn){
  const t=$("toast");t.textContent="";const s=document.createElement("span");s.textContent=text;t.append(s);
  if(action){const b=document.createElement("button");b.type="button";b.textContent=action;b.onclick=()=>{fn();t.classList.remove("on")};t.append(b)}
  t.classList.add("on");clearTimeout(tTimer);tTimer=setTimeout(()=>t.classList.remove("on"),action?5000:2200);
}

/* ---------- orders ---------- */
function saveJob(){
  const R=compute(), name=$("jobName").value.trim()||`طلب ${jobs.length+1}`;
  jobs.unshift({id:Date.now()+"",name,date:today(),st:"new",inputs:snapshot(),R:{mat:R.mat,w:R.w,h:R.h,q:R.q,cost:R.cost,price:R.price,cur:R.cur}});
  writeLS(JOBS,jobs); renderJobs(); toast("انحفظ الطلب ✓","عرض الطلبات",()=>{location.hash="orders"});
}
const ICON={
  open:'<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  copy:'<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  del:'<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>'
};
function renderJobs(){
  const q=$("search").value.trim().toLowerCase(), cur=$("cur").value;
  const list=jobs.filter(j=>(!q||j.name.toLowerCase().includes(q))&&(filter==="all"||(j.st||"new")===filter));
  $("empty").hidden=jobs.length>0;
  $("saved").innerHTML=list.length||!jobs.length?list.map(j=>{const R=j.R,st=j.st||"new";return `<li data-id="${esc(j.id)}">
    <div class="o-h"><b>${esc(j.name)}</b><span class="num">${esc(fmt(R.price*R.q,2))} ${esc(R.cur)}</span></div>
    <div class="o-m"><span class="num">${esc(j.date)}</span><span>${esc(R.mat)}</span><span class="num">${esc(fmt(R.w,0))}g · ${esc(hm(R.h))}</span>${R.q>1?`<bdi>${esc(R.q)} × ${esc(fmt(R.price,2))}</bdi>`:""}<span>ربح <b class="num">${esc(fmt((R.price-R.cost)*R.q,2))}</b></span></div>
    <div class="o-f"><select class="st" data-s="${st}" aria-label="حالة الطلب">${Object.entries(STATUS).map(([k,v])=>`<option value="${k}"${k===st?" selected":""}>${v}</option>`).join("")}</select><span class="sp"></span>
      <button type="button" class="ib" data-act="open" aria-label="فتح في الحاسبة">${ICON.open}</button>
      <button type="button" class="ib" data-act="copy" aria-label="نسخ عرض السعر">${ICON.copy}</button>
      <button type="button" class="ib del" data-act="del" aria-label="حذف">${ICON.del}</button></div>
  </li>`}).join(""):`<li class="empty" style="grid-column:1/-1"><b>ما فيه نتائج</b><span>جرّب بحث أو تصفية ثانية.</span></li>`;
  // stats in current currency
  const mine=jobs.filter(j=>j.R.cur===cur), mo=today().slice(0,7);
  const sum=(a,f)=>a.reduce((s,j)=>s+f(j),0);
  const sales=sum(mine,j=>j.R.price*j.R.q), prof=sum(mine,j=>(j.R.price-j.R.cost)*j.R.q);
  const moSales=sum(mine.filter(j=>String(j.date).startsWith(mo)),j=>j.R.price*j.R.q);
  const open=jobs.filter(j=>(j.st||"new")!=="done").length;
  $("stats").innerHTML=`<div><small>الطلبات</small><b class="num">${jobs.length}</b></div><div class="acc"><small>مبيعات هالشهر</small><b class="num">${esc(fmt(moSales,0))}</b></div><div><small>إجمالي المبيعات (${esc(cur)})</small><b class="num">${esc(fmt(sales,0))}</b></div><div><small>إجمالي الربح</small><b class="num">${esc(fmt(prof,0))}</b></div>`;
  const bd=$("badge"); bd.textContent=open; bd.hidden=!open;
}
$("saved").addEventListener("change",e=>{
  const s=e.target.closest("select.st");if(!s)return;
  const j=jobs.find(x=>x.id===s.closest("li").dataset.id);if(!j)return;
  j.st=s.value;s.dataset.s=s.value;writeLS(JOBS,jobs);renderJobs();toast("الحالة: "+STATUS[j.st]);
});
$("saved").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act]");if(!b)return;
  const id=b.closest("li").dataset.id, i=jobs.findIndex(j=>j.id===id); if(i<0)return;
  const j=jobs[i];
  if(b.dataset.act==="open"){apply(j.inputs);$("jobName").value=j.name;render();location.hash="calc";toast("انفتح الطلب في الحاسبة")}
  if(b.dataset.act==="copy")copyText(quoteText(j.R,j.name));
  if(b.dataset.act==="del"){jobs.splice(i,1);writeLS(JOBS,jobs);renderJobs();toast("انحذف الطلب","تراجع",()=>{jobs.splice(i,0,j);writeLS(JOBS,jobs);renderJobs()})}
});
$("fChips").addEventListener("click",e=>{const b=e.target.closest("button[data-f]");if(!b)return;filter=b.dataset.f;document.querySelectorAll("#fChips button").forEach(x=>x.setAttribute("aria-pressed",x===b));renderJobs()});

/* ---------- export / import ---------- */
async function deliver(name,type,text){
  const blob=new Blob([text],{type});
  try{
    const file=new File([blob],name,{type});
    if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:name});return}
  }catch(e){if(e&&e.name==="AbortError")return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
}
$("expJson").onclick=()=>deliver(`print3d-backup-${today()}.json`,"application/json",JSON.stringify({app:"print3d-calc",v:3,settings:snapshot(),mats,jobs},null,1));
$("expCsv").onclick=()=>{
  if(!jobs.length){toast("ما فيه طلبات للتصدير");return}
  const q=v=>`"${String(v).replace(/"/g,'""')}"`;
  const rows=[["التاريخ","الطلب","الحالة","المادة","الوزن (g)","الوقت (ساعة)","الكمية","تكلفة القطعة","سعر القطعة","الإجمالي","الربح","العملة"]]
    .concat(jobs.map(j=>{const R=j.R;return [j.date,j.name,STATUS[j.st||"new"],R.mat,R.w.toFixed(0),R.h.toFixed(2),R.q,R.cost.toFixed(2),R.price.toFixed(2),(R.price*R.q).toFixed(2),((R.price-R.cost)*R.q).toFixed(2),R.cur]}));
  deliver(`print3d-orders-${today()}.csv`,"text/csv","﻿"+rows.map(r=>r.map(q).join(",")).join("\r\n"));
};
$("impFile").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0]; e.target.value=""; if(!f)return;
  try{
    const d=JSON.parse(await f.text());
    if(!d||d.app!=="print3d-calc")throw 0;
    if(Array.isArray(d.mats)&&d.mats.every(m=>m&&typeof m.n==="string"&&isFinite(+m.p)&&isFinite(+m.d)))mats=d.mats.map(m=>({n:m.n,d:+m.d,p:+m.p}));
    if(d.settings&&typeof d.settings==="object"){matOptions();apply(d.settings)}
    let added=0;
    if(Array.isArray(d.jobs)){const have=new Set(jobs.map(j=>j.id));for(const j of d.jobs){if(j&&j.id&&j.R&&!have.has(j.id)){jobs.push(j);added++}}jobs.sort((a,b)=>String(b.id).localeCompare(String(a.id)))}
    writeLS(MKEY,mats);writeLS(JOBS,jobs);matOptions();matRows();render();renderJobs();
    toast(`تم الاستيراد · ${added} طلب جديد`);
  }catch(err){toast("الملف غير صالح")}
});
$("reset").onclick=()=>{
  const prevS=snapshot(), prevM=JSON.parse(JSON.stringify(mats));
  mats=MAT_DEF.map(m=>({n:m[0],d:m[1],p:m[2]}));
  IDS.forEach(k=>{if(DEF[k]!=null)$(k).value=DEF[k]});
  writeLS(MKEY,mats);matOptions();matRows();setMode("sl");render();renderJobs();
  toast("رجعت الإعدادات المبدئية (الطلبات ما تأثرت)","تراجع",()=>{mats=prevM;writeLS(MKEY,mats);matOptions();apply(prevS);matRows();render();renderJobs()});
};

/* ---------- routing ---------- */
function route(){
  let v=location.hash.slice(1); if(!TITLES[v])v="calc";
  for(const k in TITLES)$("v-"+k).hidden=k!==v;
  document.querySelectorAll("[data-v]").forEach(a=>{if(a.dataset.v===v)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  $("viewTitle").textContent=TITLES[v];
  if(v==="orders")renderJobs();
  window.scrollTo(0,0);
}
window.addEventListener("hashchange",route);

/* ---------- events ---------- */
document.querySelectorAll("#v-calc input:not(#jobName),#v-calc select,#v-settings .grid input,#v-settings .grid select").forEach(e=>{e.addEventListener("input",render);e.addEventListener("change",render)});
$("cur").addEventListener("change",()=>{matOptions();renderJobs()});
$("mSl").onclick=()=>{setMode("sl");render()};
$("mEs").onclick=()=>{setMode("es");render()};
$("mChips").addEventListener("click",e=>{const b=e.target.closest("button[data-m]");if(!b)return;$("margin").value=b.dataset.m;render()});
$("copy").onclick=()=>copyText(quoteText(compute(),$("jobName").value.trim()));
$("save").onclick=saveJob;
$("search").addEventListener("input",renderJobs);

/* ---------- start ---------- */
IDS.forEach(k=>DEF[k]=$(k).value); DEF.mat="0";
const saved=readLS(KEY,null);
const savedMats=readLS(MKEY,null);
if(Array.isArray(savedMats)&&savedMats.length)mats=savedMats;
else if(saved&&saved.spool!=null){                       // migrate v1/v2 spool price
  const i=+saved.mat||0, kg=parseFloat(saved.spoolKg)||1, p=parseFloat(saved.spool);
  if(mats[i]&&isFinite(p))mats[i].p=+(p/kg).toFixed(2);
}
$("mat").innerHTML="<option value='0'></option>";
matOptions(); matRows();
apply(saved);
jobs=readLS(JOBS,[]); if(!Array.isArray(jobs))jobs=[];
$("ver").textContent="v"+APP_VERSION;
render(); renderJobs(); route();

window.P3D={compute,apply,setMode,render,quoteText,copyText,toast,get MATS(){return mats.map(m=>[m.n,m.d,m.p])},getMode:()=>mode};

/* ---------- offline support ---------- */
if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
}

"use strict";
{
const MATS=[["PLA",1.24,85],["PETG",1.27,95],["ABS",1.04,90],["ASA",1.07,110],["TPU",1.21,140],["Nylon",1.14,180],["PLA+",1.24,95],["Resin",1.10,160]];
const COLS=["var(--acc)","var(--teal)","var(--ylw)","var(--blu)","var(--pur)","#e05a6a"];
const IDS=["weight","hours","vol","infill","shell","supp","flow","qty","mat","spool","spoolKg","watt","kwh","pPrice","life","maint","fail","labMin","labRate","extra","margin","cur","round"];
const KEY="p3dcalc_v1", JOBS="p3dcalc_jobs_v1";
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d)=>(isFinite(v)?v:0).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const hm=h=>{const t=Math.round((h||0)*60);return `${Math.floor(t/60)}h ${String(t%60).padStart(2,"0")}m`};
const n=k=>{const v=parseFloat($(k).value);return isFinite(v)&&v>=0?v:0};

$("mat").innerHTML=MATS.map((m,i)=>`<option value="${i}">${m[0]} — كثافة ${m[1]}</option>`).join("");
const DEF={};IDS.forEach(k=>DEF[k]=$(k).value);
let mode="sl", last=null, jobs=[];

/* ---------- storage ---------- */
function readLS(k,f){try{const v=JSON.parse(localStorage.getItem(k)||"null");return v??f}catch(e){return f}}
function writeLS(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function snapshot(){const s={mode};IDS.forEach(k=>s[k]=$(k).value);return s}
function apply(s){if(!s)return;IDS.forEach(k=>{if(s[k]!=null)$(k).value=s[k]});setMode(s.mode||"sl")}

function setMode(m){mode=m;$("mSl").setAttribute("aria-pressed",m==="sl");$("mEs").setAttribute("aria-pressed",m==="es");$("slicer").hidden=m!=="sl";$("estim").hidden=m!=="es"}

/* ---------- core calculation ---------- */
function compute(){
  const mat=MATS[+$("mat").value]||MATS[0];
  let w,h;
  if(mode==="es"){
    const sh=Math.min(n("shell"),100)/100, inf=Math.min(n("infill"),100)/100;
    const matVol=n("vol")*(sh+(1-sh)*inf)*(1+n("supp")/100);   // cm³ of plastic
    w=matVol*mat[1];
    h=n("flow")>0?matVol*1000/n("flow")/3600*1.25:0;             // +25% travel/overhead
  }else{w=n("weight");h=n("hours")}
  const fil=w/1000*(n("spoolKg")>0?n("spool")/n("spoolKg"):0);
  const elec=n("watt")/1000*h*n("kwh");
  const dep=(n("life")>0?n("pPrice")/n("life"):0)*h+n("maint")*h;
  const lab=n("labMin")/60*n("labRate");
  const f=Math.min(n("fail"),90);
  const failC=(fil+elec+dep)*f/(100-f);                          // reprints spread over good parts
  const parts=[["الفلامنت",fil],["الكهرباء",elec],["استهلاك الطابعة والصيانة",dep],["هامش الفشل",failC],["التجهيز والتشطيب",lab],["إضافات ثابتة",n("extra")]];
  const cost=parts.reduce((a,p)=>a+p[1],0);
  let price=cost*(1+n("margin")/100);
  const r=+$("round").value; if(r>0)price=Math.ceil(price/r-1e-9)*r;
  const q=Math.max(1,Math.round(n("qty"))||1);
  return {mat:mat[0],w,h,q,cost,price,cur:$("cur").value,parts};
}

function render(){
  const cur=$("cur").value;
  document.querySelectorAll(".cur").forEach(e=>e.textContent=cur);
  document.querySelectorAll(".cur-k").forEach(e=>e.textContent=cur+"/كيلوواط·س");
  document.querySelectorAll(".cur-h").forEach(e=>e.textContent=cur+"/ساعة");
  const R=compute(); last=R;
  const money=v=>fmt(v,2)+" "+cur;
  if(mode==="es")$("estOut").innerHTML=`التقدير: <b class="num">${fmt(R.w,0)} g</b> فلامنت، وحوالي <b class="num">${hm(R.h)}</b> طباعة`;
  $("price").textContent=money(R.price); $("mPrice").textContent=money(R.price);
  $("priceAll").textContent=R.q>1?`الإجمالي لـ ${R.q} قطع: ${money(R.price*R.q)} · الربح الكلي ${money((R.price-R.cost)*R.q)}`:"";
  $("cost").textContent=fmt(R.cost,2); $("cost2").textContent=money(R.cost);
  $("profit").textContent=fmt(R.price-R.cost,2);
  $("wt").textContent=`${fmt(R.w,0)}g · ${hm(R.h)}`;
  $("bar").innerHTML=R.parts.map((p,i)=>`<i style="width:${R.cost>0?p[1]/R.cost*100:0}%;background:${COLS[i]}" title="${p[0]}"></i>`).join("");
  $("legend").innerHTML=R.parts.map((p,i)=>`<li><i style="background:${COLS[i]}"></i><span>${p[0]}</span><b class="num">${fmt(p[1],2)}</b><em class="p num">${R.cost>0?Math.round(p[1]/R.cost*100):0}%</em></li>`).join("");
  drawLayers(Math.min(1,R.h/12));
  writeLS(KEY,snapshot());
}

function drawLayers(f){
  const L=Math.max(2,Math.round(4+f*14));let s="";
  for(let i=0;i<L;i++){const y=96-(i+1)*3.2,wd=70-i*1.4;s+=`<rect x="${75-wd/2}" y="${y}" width="${wd}" height="2.6" rx="1.2" fill="${i===L-1?"#ff8a45":"#ff6a13"}" opacity="${.7+.3*(i/L)}"/>`}
  $("layers").innerHTML=s;
}

/* ---------- quote text + clipboard ---------- */
function quoteText(R,name){
  const m=v=>fmt(v,2)+" "+R.cur;
  return `عرض سعر طباعة ثلاثية الأبعاد`+(name?`\nالطلب: ${name}`:"")+
    `\nالمادة: ${R.mat}\nالوزن: ${fmt(R.w,0)} غرام · وقت الطباعة: ${hm(R.h)}\nسعر القطعة: ${m(R.price)}`+
    (R.q>1?`\nالكمية: ${R.q} · الإجمالي: ${m(R.price*R.q)}`:"");
}
async function copyText(txt){
  const box=$("quoteBox");
  try{await navigator.clipboard.writeText(txt);box.hidden=true;toast("تم النسخ — الصقه في رسالة للزبون")}
  catch(e){box.value=txt;box.hidden=false;box.select();$("msg").textContent="انسخ النص من المربع"}
}

/* ---------- toast ---------- */
let tTimer;
function toast(text,action,fn){
  const t=$("toast");t.innerHTML="";const s=document.createElement("span");s.textContent=text;t.append(s);
  if(action){const b=document.createElement("button");b.type="button";b.textContent=action;b.onclick=()=>{fn();t.classList.remove("on")};t.append(b)}
  t.classList.add("on");clearTimeout(tTimer);tTimer=setTimeout(()=>t.classList.remove("on"),action?5000:2200);
}

/* ---------- saved jobs ---------- */
function saveJob(){
  const R=compute(), name=$("jobName").value.trim()||`طلب ${jobs.length+1}`;
  const d=new Date();
  jobs.unshift({id:Date.now()+"",name,date:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`,inputs:snapshot(),R:{mat:R.mat,w:R.w,h:R.h,q:R.q,cost:R.cost,price:R.price,cur:R.cur}});
  writeLS(JOBS,jobs); renderJobs(); toast("انحفظ الطلب ✓");
}
function renderJobs(){
  const q=$("search").value.trim().toLowerCase();
  const list=jobs.filter(j=>!q||j.name.toLowerCase().includes(q));
  $("empty").hidden=jobs.length>0;
  $("saved").innerHTML=list.map(j=>{const R=j.R;return `<li data-id="${esc(j.id)}">
    <div class="t"><b>${esc(j.name)}</b><span class="num">${esc(fmt(R.price,2))} ${esc(R.cur)}</span></div>
    <div class="m">${esc(j.date)} · ${esc(R.mat)} · <span class="num">${esc(fmt(R.w,0))}g · ${esc(hm(R.h))}</span>${R.q>1?` · <bdi>${esc(R.q)} قطع</bdi>`:""}</div>
    <div class="m">التكلفة <span class="num">${esc(fmt(R.cost,2))}</span> · الربح <span class="num">${esc(fmt(R.price-R.cost,2))}</span> للقطعة</div>
    <div class="a"><button type="button" data-act="open">فتح</button><button type="button" data-act="copy">نسخ العرض</button><button type="button" class="del" data-act="del" aria-label="حذف">حذف</button></div>
  </li>`}).join("");
  const byCur={};jobs.forEach(j=>{const c=j.R.cur;byCur[c]=byCur[c]||{s:0,p:0};byCur[c].s+=j.R.price*j.R.q;byCur[c].p+=(j.R.price-j.R.cost)*j.R.q});
  $("sumRow").innerHTML=jobs.length?`<div>عدد الطلبات <b class="num">${jobs.length}</b></div>`+Object.entries(byCur).map(([c,v])=>`<div>المبيعات <b class="num">${esc(fmt(v.s,2))}</b> ${esc(c)} · الربح <b class="num">${esc(fmt(v.p,2))}</b></div>`).join(""):"";
}
$("saved").addEventListener("click",e=>{
  const b=e.target.closest("button[data-act]");if(!b)return;
  const id=b.closest("li").dataset.id, i=jobs.findIndex(j=>j.id===id); if(i<0)return;
  const j=jobs[i];
  if(b.dataset.act==="open"){apply(j.inputs);$("jobName").value=j.name;render();window.scrollTo({top:0,behavior:"smooth"});toast("انفتح الطلب للتعديل")}
  if(b.dataset.act==="copy")copyText(quoteText(j.R,j.name));
  if(b.dataset.act==="del"){jobs.splice(i,1);writeLS(JOBS,jobs);renderJobs();toast("انحذف الطلب","تراجع",()=>{jobs.splice(i,0,j);writeLS(JOBS,jobs);renderJobs()})}
});

/* ---------- events ---------- */
document.querySelectorAll(".main input:not(#jobName),.main select").forEach(e=>{e.addEventListener("input",render);e.addEventListener("change",render)});
$("mat").addEventListener("change",()=>{$("spool").value=MATS[+$("mat").value][2];render()});
$("mSl").addEventListener("click",()=>{setMode("sl");render()});
$("mEs").addEventListener("click",()=>{setMode("es");render()});
$("reset").addEventListener("click",()=>{IDS.forEach(k=>$(k).value=DEF[k]);setMode("sl");render()});
$("copy").addEventListener("click",()=>copyText(quoteText(compute(),$("jobName").value.trim())));
$("save").addEventListener("click",saveJob);
$("search").addEventListener("input",renderJobs);

const mbar=$("mbar");
if("IntersectionObserver" in window){const io=new IntersectionObserver(es=>{for(const e of es)mbar.classList.toggle("on",!e.isIntersecting)});io.observe(document.querySelector(".panel"))}

/* ---------- start ---------- */
apply(readLS(KEY,null));
jobs=readLS(JOBS,[]); if(!Array.isArray(jobs))jobs=[];
render(); renderJobs();

/* ---------- offline support ---------- */
if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
}

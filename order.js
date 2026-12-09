"use strict";
/* Customer order page. The shop's catalog travels in the link (#c=…), nothing is stored on a server. */
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d)=>(isFinite(v)?+v:0).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
function b64dec(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";const bin=atob(s);return new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0)))}
function b64enc(s){const b=new TextEncoder().encode(s);let bin="";b.forEach(x=>bin+=String.fromCharCode(x));return btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function colorOf(c){
  const t=String(c||"").toLowerCase(),map=[["أسود|black","#1d1d1d"],["أبيض|white","#f4f4f4"],["أحمر|red","#d63b3b"],["أزرق|blue","#3a6fd8"],["أخضر|green","#2f9e57"],["أصفر|yellow","#f2c230"],["برتقالي|orange","#ff6a13"],["رمادي|grey|gray","#8a949a"],["وردي|pink","#ec7fb0"],["بنفسجي|purple","#8a5ad8"],["ذهبي|gold","#c9a23a"],["فضي|silver","#bfc6ca"],["بني|brown","#8a5a3a"],["شفاف|clear","#dfe9ee"]];
  for(const [re,col] of map)if(new RegExp(re).test(t))return col;return "#9aa6ac";
}
let C=null;
try{const m=location.hash.match(/c=([A-Za-z0-9_-]+)/);if(m)C=JSON.parse(b64dec(m[1]))}catch(e){C=null}
if(!C||!Array.isArray(C.p)||!C.p.length){$("bad").hidden=false;$("form").hidden=true;$("bar").hidden=true}
else{
  const cur=C.c||"درهم", fee=+C.f||0, colors=Array.isArray(C.k)?C.k:[], base=+C.b||0, minO=+C.m||0, rush=Array.isArray(C.r)?C.r:[0,0], tiers=(Array.isArray(C.t)?C.t:[]).slice().sort((a,b)=>b[0]-a[0]);
  if(C.n){$("shop").textContent=C.n;document.title="اطلب من "+C.n}
  if(C.l)$("line").textContent=C.l;
  const sel=C.p.map(()=>({q:0,color:colors[0]||"",txt:""}));
  $("prods").innerHTML=C.p.map(([n,price,mat],i)=>`<div class="pc" data-i="${i}">
    <div class="pc-h"><b>${esc(n)}</b><span class="num">${esc(fmt(price,0))} ${esc(cur)}</span></div>
    ${mat?`<small>${esc(mat)}</small>`:""}
    <small>للقطعة${base?` · ورسوم تجهيز الطلب ${esc(fmt(base,0))} ${esc(cur)} مرة وحدة`:""}</small>
    <div class="step"><button type="button" data-d="-1" aria-label="أقل">−</button><output class="num">0</output><button type="button" data-d="1" aria-label="أكثر">+</button></div>
    <div class="opts" hidden>
      ${colors.length?`<div class="full"><label>اللون</label><div class="colors">${colors.map((c,k)=>`<button type="button" data-c="${esc(c)}" aria-pressed="${k===0}"><i style="--c:${colorOf(c)}"></i>${esc(c)}</button>`).join("")}</div></div>`:""}
      <div class="full"><label>اسم أو كلمة تنطبع عليها (اختياري)${fee?` <small>+${esc(fmt(fee,0))} ${esc(cur)} للطلب</small>`:""}</label><div class="in"><input type="text" data-t="1" placeholder="مثلاً: طلال"></div></div>
    </div>
  </div>`).join("");
  const daysTo=s=>{if(!s)return null;const [y,m,d]=s.split("-").map(Number);const a=new Date(y,m-1,d),b=new Date();b.setHours(0,0,0,0);return Math.round((a-b)/864e5)};
  const total=()=>{
    let s=0,n=0,custom=false;sel.forEach((x,i)=>{s+=x.q*(+C.p[i][1]||0);n+=x.q;if(x.q&&x.txt.trim())custom=true});
    if(!n)return {s:0,n,custom,notes:[]};
    const notes=[];s+=base;
    const tier=tiers.find(([a])=>n>=a);if(tier){s*=1-tier[1]/100;notes.push(`خصم كمية ${tier[1]}%`)}
    const dd=daysTo($("cdue").value);if(rush[0]>0&&dd!=null&&dd>=0&&dd<=rush[1]){s*=1+rush[0]/100;notes.push(`استعجال +${rush[0]}%`)}
    if(custom&&fee){s+=fee;notes.push("شامل التخصيص")}
    s=Math.ceil(s);if(minO&&s<minO){s=minO}
    return {s,n,custom,notes};
  };
  const draw=()=>{const t=total();$("sum").textContent=`${fmt(t.s,0)} ${cur}`;$("cnt").textContent=t.n?`${t.n} قطعة${t.notes.length?" · "+t.notes.join(" · "):""}`:"ما اخترت شي";$("send").disabled=!t.n};
  $("cdue").addEventListener("input",draw);
  $("prods").addEventListener("click",e=>{
    const card=e.target.closest(".pc");if(!card)return;const i=+card.dataset.i,s=sel[i];
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.d){s.q=Math.max(0,Math.min(999,s.q+ +b.dataset.d));card.querySelector("output").textContent=s.q;card.classList.toggle("on",s.q>0);card.querySelector(".opts").hidden=!s.q}
    if(b.dataset.c!=null){s.color=b.dataset.c;card.querySelectorAll(".colors button").forEach(x=>x.setAttribute("aria-pressed",x===b))}
    draw();
  });
  $("prods").addEventListener("input",e=>{if(!e.target.dataset.t)return;sel[+e.target.closest(".pc").dataset.i].txt=e.target.value;draw()});
  try{const n=localStorage.getItem("p3d_order_name");if(n)$("cname").value=n}catch(e){}
  $("send").onclick=()=>{
    const t=total();if(!t.n)return;
    const name=$("cname").value.trim();if(!name){$("cname").focus();toast("اكتب اسمك عشان نعرفك");return}
    try{localStorage.setItem("p3d_order_name",name)}catch(e){}
    const items=[];const lines=["طلب جديد 🛒",`الاسم: ${name}`,""];
    sel.forEach((x,i)=>{if(!x.q)return;const n=C.p[i][0];lines.push(`• ${n} × ${x.q}${x.color?` (${x.color})`:""}${x.txt.trim()?` — يكتب: "${x.txt.trim()}"`:""}`);items.push([n,x.q,x.color,x.txt.trim()])});
    lines.push("",`المجموع التقريبي: ${fmt(t.s,0)} ${cur}`);
    if($("cdue").value)lines.push(`أبيه قبل: ${$("cdue").value}`);
    lines.push(`الاستلام: ${$("cdel").value}`);
    if($("cnote").value.trim())lines.push(`ملاحظات: ${$("cnote").value.trim()}`);
    lines.push("",`#P3D:${b64enc(JSON.stringify({n:name,i:items,d:$("cdue").value,v:$("cdel").value,m:$("cnote").value.trim()}))}`);
    const url=`https://wa.me/${String(C.w||"").replace(/\D/g,"")}?text=${encodeURIComponent(lines.join("\n"))}`;
    const w=window.open(url,"_blank");if(!w)location.href=url;
  };
  draw();
}
let tt;function toast(t){const e=$("toast");e.textContent=t;e.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>e.classList.remove("on"),2400)}
}

/* INCIRA PRO — pure business rules (no DOM, no storage).
   Loaded by index.html before app.js and by the node tests.
   Everything here runs on the device: no network, no AI service. */
"use strict";
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.IncProCore=api;
})(typeof self!=="undefined"?self:this,function(){
  const n=(v,d=0)=>{const x=parseFloat(v);return isFinite(x)?x:d};
  const pos=(v,d=0)=>Math.max(0,n(v,d));

  /* ---------- order statuses (spec §6) ---------- */
  // Keys new/printing/done are kept from v7 so stored orders keep working.
  const STATUS={new:"جديد",await:"بانتظار الموافقة",confirmed:"مؤكد",design:"قيد التصميم",printing:"قيد الإنتاج",ready:"جاهز",done:"تم التسليم",cancel:"ملغى"};
  const STATUS_EN={new:"New",await:"Awaiting approval",confirmed:"Confirmed",design:"In design",printing:"In production",ready:"Ready",done:"Delivered",cancel:"Cancelled"};
  const NEXT={new:["confirmed","تأكيد الطلب"],await:["confirmed","العميل وافق"],confirmed:["printing","ابدأ الإنتاج"],design:["printing","ابدأ الإنتاج"],printing:["ready","جاهز"],ready:["done","تم التسليم"]};
  const PRE=new Set(["new","await","confirmed","design"]);       // filament reserved, not deducted
  const MADE=new Set(["printing","ready","done"]);               // filament deducted once
  const isOpen=st=>st!=="done"&&st!=="cancel";
  const isPre=st=>PRE.has(st);
  const consumes=st=>MADE.has(st);
  /* What a status change must do to stock. Never deducts twice, never returns twice.
     printed: for a cancel after production started, did material really get used? */
  function stockMove(prev,next,used,printed){
    if(next==="cancel"){
      if(!used)return "none";
      if(prev==="printing")return printed===false?"restore":printed===true?"keep":"ask";
      return "keep";                     // ready/delivered: the material is gone
    }
    if(consumes(next)&&!used)return "use";
    if(isPre(next)&&used)return "restore";
    return "none";
  }

  /* ---------- multicolour 3MF (spec §3) ---------- */
  // Merge per-plate filament slots into one entry per slot, keep colour.
  function mergeFilaments(plates){
    const by=new Map();
    for(const p of plates||[])for(const f of p.fil||[]){
      const key=String(f.id||"")+"|"+String(f.color||"").toLowerCase()+"|"+String(f.type||"");
      const cur=by.get(key)||{id:f.id||"",type:f.type||"",color:f.color||"",g:0};
      cur.g+=pos(f.g);by.set(key,cur);
    }
    return [...by.values()].filter(f=>f.g>0).map(f=>({...f,g:+f.g.toFixed(2)}));
  }
  const hexRgb=h=>{const m=String(h||"").trim().match(/^#?([0-9a-f]{6})/i);if(!m)return null;const v=parseInt(m[1],16);return [v>>16&255,v>>8&255,v&255]};
  function colorDistance(a,b){const x=hexRgb(a),y=hexRgb(b);if(!x||!y)return Infinity;return Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2])}
  // Pick the spool whose colour is closest; only when it is clearly the same colour.
  function nearestSpool(hex,list,colorOf,max=90){
    let best=null,bd=Infinity;
    for(const s of list||[]){
      const c=s.hex||colorOf(s.color);const d=colorDistance(hex,c);
      if(d<bd&&pos(s.left)>0){bd=d;best=s}
    }
    return bd<=max?best:null;
  }
  // Colour-change waste: grams per change × changes per piece × pieces.
  const purgeGrams=(changes,perChange,qty)=>pos(changes)*pos(perChange)*Math.max(1,Math.round(pos(qty,1))||1);

  /* ---------- pricing guard (spec §3, §9) ---------- */
  function priceWarnings(total,cost,minMarginPct){
    const w=[];
    if(cost>0&&total+0.005<cost)w.push({level:"bad",text:"السعر أقل من التكلفة: هذا الطلب خسارة"});
    else if(total>0&&cost>0){const m=(total-cost)/total*100;if(m<pos(minMarginPct))w.push({level:"warn",text:`هامش الربح ${Math.round(m)}% أقل من الحد اللي حددته (${Math.round(pos(minMarginPct))}%)`})}
    return w;
  }

  /* ---------- production queue (spec §15) ---------- */
  const PRIO={high:0,normal:1,low:2};
  function productionQueue(jobs,printers,nowMs){
    const live=(jobs||[]).filter(j=>j&&["confirmed","design","printing"].includes(j.st));
    const byP=new Map();
    const sorted=live.slice().sort((a,b)=>
      (a.st==="printing"?0:1)-(b.st==="printing"?0:1)||
      (PRIO[a.prio]??1)-(PRIO[b.prio]??1)||
      String(a.due||"9999").localeCompare(String(b.due||"9999"))||
      String(a.date||"").localeCompare(String(b.date||"")));
    const pids=(printers||[]).map(p=>p.id);
    const out=[];
    for(const j of sorted){
      const pid=pids.includes(j.d&&j.d.printer)?j.d.printer:(pids[0]||"");
      const start=byP.get(pid)??0;
      const h=pos(j.R&&j.R.h);
      const left=j.st==="printing"&&j.startedAt?Math.max(0,h-(nowMs-j.startedAt)/36e5):h;
      byP.set(pid,start+left);
      out.push({id:j.id,pid,startH:start,hours:left,endH:start+left,eta:nowMs+(start+left)*36e5,late:!!(j.due&&new Date(j.due+"T23:59:59").getTime()<nowMs+(start+left)*36e5)});
    }
    return out;
  }

  /* ---------- reports (spec §2, §9) ---------- */
  function periodRange(kind,now){
    const d=new Date(now);d.setHours(0,0,0,0);
    const ymd=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`;
    let from=new Date(d);
    if(kind==="week")from.setDate(d.getDate()-6);
    else if(kind==="month")from=new Date(d.getFullYear(),d.getMonth(),1);
    const len=Math.round((d-from)/864e5)+1;
    const pTo=new Date(from);pTo.setDate(pTo.getDate()-1);const pFrom=new Date(pTo);pFrom.setDate(pTo.getDate()-len+1);
    return {from:ymd(from),to:ymd(d),prevFrom:ymd(pFrom),prevTo:ymd(pTo)};
  }
  // Revenue = delivered/active orders by order date; real profit = revenue − order cost − other expenses.
  // A sold order whose cost was never recorded (total > 0 but no positive cost)
  // has an UNKNOWN cost — it is never silently treated as a zero cost: the
  // profit figures are then estimates, flagged via costComplete/unknownCost.
  const costUnknown=r=>pos(r.total)>0&&!(pos(r.totalCost)>0);
  function report(jobs,exps,from,to,cur){
    const inR=s=>String(s||"")>=from&&String(s||"")<=to;
    const sold=(jobs||[]).filter(j=>j.st!=="cancel"&&inR(j.date)&&(!cur||!j.R.cur||j.R.cur===cur));
    const revenue=sold.reduce((a,j)=>a+pos(j.R.total),0);
    const cost=sold.reduce((a,j)=>a+pos(j.R.totalCost),0);
    const unknownCost=sold.filter(j=>costUnknown(j.R)).length;
    const expenses=(exps||[]).filter(e=>inR(e.t||e.date)&&(!cur||!e.cur||e.cur===cur)).reduce((a,e)=>a+pos(e.amt),0);
    const received=sold.reduce((a,j)=>a+Math.min(pos(j.paid),pos(j.R.total)),0);
    const items=new Map();
    for(const j of sold){
      const its=j.R.items||[];const share=its.length?1/its.length:1;
      for(const it of its){const k=String(it.name||"").trim()||"بدون اسم";const r=items.get(k)||{name:k,q:0,revenue:0,profit:0};
        r.q+=pos(it.q,1);r.revenue+=pos(j.R.total)*share;r.profit+=(pos(j.R.total)-pos(j.R.totalCost))*share;items.set(k,r)}
    }
    const best=[...items.values()].sort((a,b)=>b.profit-a.profit).slice(0,5);
    return {orders:sold.length,revenue,cost,grossProfit:revenue-cost,expenses,netProfit:revenue-cost-expenses,received,receivable:revenue-received,best,costComplete:unknownCost===0,unknownCost};
  }
  // Unified finance (V8.5): print jobs + confirmed service orders in one report.
  // services rows are pre-normalised by the caller: {date,total,cost,paid,cur,costKnown}.
  // cost is the actual cost (direct cost + deducted stock cost). A service whose
  // direct cost is unknown (costKnown === false) never counts as a zero cost:
  // its profit is an estimate and the report flags it, exactly like print jobs.
  // Rows without a costKnown flag fall back to the print rule (total > 0 with
  // no positive cost = unknown); an explicit costKnown:true with cost 0 is a
  // real, known zero cost.
  function reportAll(jobs,services,exps,from,to,cur){
    const base=report(jobs,exps,from,to,cur);
    const inR=s=>String(s||"")>=from&&String(s||"")<=to;
    const sold=(services||[]).filter(r=>r&&inR(r.date)&&(!cur||!r.cur||r.cur===cur));
    const sRevenue=sold.reduce((a,r)=>a+pos(r.total),0);
    const sCost=sold.reduce((a,r)=>a+pos(r.cost),0);
    const sReceived=sold.reduce((a,r)=>a+Math.min(pos(r.paid),pos(r.total)),0);
    const sUnknown=sold.filter(r=>r.costKnown===false||(r.costKnown==null&&pos(r.total)>0&&!(pos(r.cost)>0))).length;
    const svc={orders:sold.length,revenue:sRevenue,cost:sCost,grossProfit:sRevenue-sCost,received:sReceived,receivable:sRevenue-sReceived,costComplete:sUnknown===0,unknownCost:sUnknown};
    return {...base,print:{orders:base.orders,revenue:base.revenue,cost:base.cost,grossProfit:base.grossProfit,received:base.received,receivable:base.receivable,costComplete:base.costComplete,unknownCost:base.unknownCost},services:svc,
      orders:base.orders+svc.orders,revenue:base.revenue+sRevenue,cost:base.cost+sCost,grossProfit:base.grossProfit+svc.grossProfit,
      received:base.received+sReceived,receivable:base.receivable+svc.receivable,netProfit:base.netProfit+svc.grossProfit,
      costComplete:base.costComplete&&svc.costComplete,unknownCost:base.unknownCost+sUnknown};
  }
  function toCSV(rows){return "\ufeff"+rows.map(r=>r.map(c=>{const s=String(c??"");return /[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(",")).join("\r\n")}

  /* ---------- local assistant (spec §14): only facts from local data ---------- */
  function assistantTips(st){
    const tips=[],{jobs=[],spools=[],mats=[],settings={},need={},stock={},today:td}=st;
    const daysTo=s=>s?Math.round((new Date(s+"T00:00:00")-new Date(td+"T00:00:00"))/864e5):null;
    const open=jobs.filter(j=>isOpen(j.st));
    const late=open.filter(j=>j.due&&daysTo(j.due)<0);
    if(late.length)tips.push({id:"late",level:"bad",text:`${late.length} طلب متأخر عن موعد التسليم: ${late.slice(0,3).map(j=>j.name).join("، ")}`,task:`تواصل مع العملاء المتأخرة طلباتهم (${late.length})`});
    const soon=open.filter(j=>j.due&&daysTo(j.due)>=0&&daysTo(j.due)<=1&&isPre(j.st));
    if(soon.length)tips.push({id:"soon",level:"warn",text:`${soon.length} طلب تسليمه اليوم أو بكرة وما بدأ إنتاجه`,task:`ابدأ إنتاج: ${soon.map(j=>j.name).join("، ")}`});
    const loss=open.filter(j=>pos(j.R.totalCost)>0&&pos(j.R.total)+0.005<pos(j.R.totalCost));
    if(loss.length)tips.push({id:"loss",level:"bad",text:`${loss.length} طلب سعره أقل من تكلفته: ${loss.slice(0,3).map(j=>j.name).join("، ")}`,task:"راجع أسعار الطلبات الخاسرة"});
    const minM=pos(settings.minMargin);
    const thin=minM?open.filter(j=>pos(j.R.total)>0&&pos(j.R.total)>=pos(j.R.totalCost)&&(j.R.total-j.R.totalCost)/j.R.total*100<minM):[];
    if(thin.length)tips.push({id:"thin",level:"warn",text:`${thin.length} طلب هامشه أقل من ${Math.round(minM)}%`,task:"راجع الطلبات قليلة الهامش"});
    const zero=jobs.filter(j=>j.st!=="cancel"&&pos(j.R.total)>0&&!(pos(j.R.totalCost)>0));
    if(zero.length)tips.push({id:"nocost",level:"warn",text:`${zero.length} طلب تكلفته صفر، غالباً الوزن أو سعر المادة ناقص`,task:"صحّح تكلفة الطلبات اللي تكلفتها صفر"});
    for(const m of Object.keys(need)){
      const have=pos(stock[m]),want=pos(need[m]);
      if(want>have+0.5)tips.push({id:"short-"+m,level:"bad",text:`${m}: الطلبات المحجوزة تحتاج ${Math.round(want)} غ والمخزون ${Math.round(have)} غ`,task:`اشترِ ${m} (ناقص ${Math.ceil(want-have)} غ)`});
    }
    const low=pos(settings.lowG,300);
    for(const m of mats){const have=spools.filter(s=>s.mat===m.n).reduce((a,s)=>a+pos(s.left),0);
      if(spools.some(s=>s.mat===m.n)&&have<low&&!need[m.n])tips.push({id:"low-"+m.n,level:"warn",text:`${m.n} قرب يخلص: باقي ${Math.round(have)} غ`,task:`أعد طلب ${m.n}`})}
    const owed=jobs.filter(j=>j.st!=="cancel"&&pos(j.R.total)-pos(j.paid)>0.005&&(j.st==="done"||j.st==="ready"));
    if(owed.length){const sum=owed.reduce((a,j)=>a+pos(j.R.total)-pos(j.paid),0);tips.push({id:"owed",level:"warn",text:`${owed.length} طلب جاهز أو مسلّم وعليه ${Math.round(sum)} ${settings.cur||""} غير محصّلة`,task:"حصّل المبالغ المتبقية من العملاء"})}
    const lowAcc=(st.acc||[]).filter(a=>pos(a.min)>0&&pos(a.qty)<=pos(a.min));
    if(lowAcc.length)tips.push({id:"acc",level:"warn",text:`إكسسوارات قربت تخلص: ${lowAcc.slice(0,4).map(a=>`${a.name} (${Math.round(pos(a.qty))})`).join("، ")}`,task:`اشترِ: ${lowAcc.map(a=>a.name).join("، ")}`});
    const qd=jobs.filter(j=>j.st==="done").length;
    if(!tips.length)tips.push({id:"ok",level:"ok",text:qd?"كل شي تمام: ما فيه تأخير ولا نقص مخزون ولا طلبات خاسرة.":"ما فيه بيانات كافية بعد. أضف طلبات ومخزون وتطلع النصائح هنا."});
    return tips;
  }

  /* ---------- users & roles (spec §16) ----------
     Local profiles on ONE device. This hides screens and blocks buttons to avoid mistakes;
     it is NOT security: anyone holding the device or a backup file can read all data. */
  const ROLES={owner:"المالك",orders:"الطلبات",production:"الإنتاج",finance:"المالية"};
  const PERMS={
    owner:["*"],
    orders:["view.orders","edit.orders","view.calc","view.stock","view.customers","status.pre","status.done","pay"],
    production:["view.orders","view.stock","view.queue","status.production","edit.stock"],
    finance:["view.orders","view.finance","view.invoices","pay","issue.invoice","view.customers"]
  };
  function can(role,action){const p=PERMS[role]||[];return p.includes("*")||p.includes(action)}
  function statusPerm(st){return isPre(st)||st==="cancel"?"status.pre":st==="done"?"status.done":"status.production"}
  const sensitive=new Set(["delete.order","delete.spool","restore.backup","edit.settings","void.invoice","edit.roles","edit.service.gates"]);
  function canDo(role,action){if(sensitive.has(action))return role==="owner";return can(role,action)}

  /* ---------- products & designs library (spec §5) ---------- */
  const OCCASIONS=["رمضان","العيد","حق الليلة","اليوم الوطني","مواليد","تخرج","زواج","أعياد ميلاد","شركات","عام"];
  const PTYPES=["ميدالية","تعليقة جوال","تعليقة سيارة","مغناطيس","ختم","هدية توزيعات","ديكور","أخرى"];
  function cleanProductMeta(m){
    const s=(v,l)=>String(v??"").trim().slice(0,l);
    return {en:s(m.en,60),sku:s(m.sku,32).toUpperCase().replace(/[^A-Z0-9_-]/g,""),type:PTYPES.includes(m.type)?m.type:"",occ:OCCASIONS.includes(m.occ)?m.occ:"",
      stage:m.stage==="exp"?"exp":"ready",ver:s(m.ver,20),files:s(m.files,200),dims:s(m.dims,40),colors:s(m.colors,80),good:s(m.good,200),test:s(m.test,200)};
  }
  function skuTaken(prods,sku,exceptId){return !!sku&&(prods||[]).some(p=>p.id!==exceptId&&String(p.sku||"").toUpperCase()===sku)}

  /* ---------- invoices (spec §8) ---------- */
  // Two looks of the same document: ivory for sharing on phones, white for printing (low ink).
  const INVOICE_THEMES={
    ivory:{bg:"#FCF5EE",hd:"#F9EAE1",line:"#F2C4AA",ink:"#7A1322",text:"#2a1418",mut:"#76585c",box:"#F9EAE1",tot:"#7A1322",gold:"#b8955a"},
    print:{bg:"#FFFFFF",hd:"#FFFFFF",line:"#7A1322",ink:"#7A1322",text:"#111111",mut:"#555555",box:"#FFFFFF",tot:"#111111",gold:"#7A1322"}
  };
  // Plain text in the QR so any phone camera can read and check it; no link, no tracking.
  function invoiceQRText(d,shop){
    const money=v=>(Math.round((+v||0)*100)/100).toFixed(2);
    const parts=[String(shop||"INCIRA").slice(0,40),d.no,d.t,`${d.cur||""} ${money(d.kind==="rcp"?d.amt:d.total)}`.trim()];
    if(d.kind!=="rcp"&&+d.vat>0)parts.push(`VAT ${money(d.vat)}`);
    if(d.kind!=="rcp"&&d.trn)parts.push(`TRN ${d.trn}`);
    if(d.void)parts.push("VOID");
    return parts.join(" | ");
  }

  /* ---------- services, prices and policies (spec §12) ---------- */
  const SERVICES_DEF=[
    {id:"styling",name:"تنسيق الفعاليات (داخل العين فقط)",min:350,max:750,unit:"للفعالية",note:"حسب الحجم والطلبات الخاصة"},
    {id:"invites",name:"الدعوات الرقمية",min:20,max:65,unit:"للتصميم",note:"صورة أو فيديو، مع تعديل واحد"},
    {id:"giveaways",name:"التوزيعات والطباعة الثلاثية",min:0,max:0,unit:"",note:"السعر حسب التصميم والكمية والتكلفة"}
  ];
  const POLICY_DEF={deposit:"عربون 50% لتأكيد الطلب، والباقي عند الاستلام.",changes:"التعديل مجاني قبل بدء الإنتاج؛ بعده قد تنطبق رسوم.",delivery:"التسليم في الموعد المتفق عليه، والتوصيل حسب المنطقة."};
  function cleanService(x){const s=(v,l)=>String(v??"").trim().slice(0,l);return {id:s(x.id,24)||"s"+Math.random().toString(36).slice(2,8),name:s(x.name,60),min:pos(x.min),max:Math.max(pos(x.min),pos(x.max)),unit:s(x.unit,24),note:s(x.note,120)}}
  function servicesText(services,policy,shop,cur){
    const L=[shop?`${shop} — الخدمات والأسعار`:"الخدمات والأسعار",""];
    for(const x of services||[]){
      const price=x.max>0?(x.min>0&&x.min!==x.max?`${x.min}–${x.max} ${cur}`:`${x.max} ${cur}`):"حسب الطلب";
      L.push(`• ${x.name}: ${price}${x.unit&&x.max>0?" "+x.unit:""}${x.note?` (${x.note})`:""}`);
    }
    const P=policy||{};const pol=[P.deposit,P.changes,P.delivery].filter(Boolean);
    if(pol.length){L.push("","السياسة:");for(const t of pol)L.push("• "+t)}
    return L.join("\n");
  }

  /* ---------- service-order workflow (V8.7 candidate) ----------
     Kept separate from the stored legacy `status` field so old backups and
     the existing draft/quote/confirmed filters remain compatible. The stage
     only controls fulfilment gates; it never sends a message automatically. */
  const SERVICE_STAGES={
    new:"جديد",review:"قيد المراجعة",information:"بانتظار المعلومات",quote:"عرض سعر",deposit:"بانتظار العربون",
    confirmed:"معتمد",design:"قيد التصميم",production:"قيد التنفيذ",
    quality:"فحص الجودة",ready:"جاهز للتسليم",delivered:"تم التسليم",
    aftercare:"معالجة ما بعد التسليم",complete:"مكتمل",cancelled:"ملغى"
  };
  const SERVICE_NEXT={new:"review",review:"quote",information:"review",quote:"deposit",deposit:"confirmed",confirmed:"design",design:"production",production:"quality",quality:"ready",ready:"delivered",delivered:"complete",aftercare:"complete"};
  function serviceStage(r){
    if(!r)return "";
    if(Object.hasOwn(SERVICE_STAGES,r.workflowStage))return r.workflowStage;
    if(r.cancelledAt||r.status==="cancelled")return "cancelled";
    if(r.completedAt)return "complete";
    if(r.aftercareAt)return "aftercare";
    if(r.deliveredAt)return "delivered";
    if(r.readyAt)return "ready";
    if(r.qualityAt||r.fulfilledAt)return "quality";
    if(r.productionAt)return "production";
    if(r.designAt)return "design";
    if(r.status==="quoted")return "quote";
    if(r.status==="web-pending")return "new";
    return r.status==="confirmed"?"confirmed":"";
  }
  // Business gates are mandatory by default for new and legacy orders.
  // Only an explicit false on the order waives that gate; never coerce malformed values.
  const SERVICE_GATES={deposit:"العربون قبل التصميم",preview:"اعتماد المعاينة قبل التنفيذ",fullPay:"سداد كامل المبلغ قبل التسليم"};
  function serviceGates(r){
    const g=r&&r.workflowGates&&typeof r.workflowGates==="object"&&!Array.isArray(r.workflowGates)?r.workflowGates:{};
    const enabled=k=>!(Object.hasOwn(g,k)&&g[k]===false);
    return {deposit:enabled("deposit"),preview:enabled("preview"),fullPay:enabled("fullPay")};
  }
  function setServiceGate(record,key,enabled,{role,actor="",at=Date.now()}={}){
    if(!canDo(role,"edit.service.gates"))throw new Error("المالك فقط يغيّر شروط الطلب");
    if(!Object.hasOwn(SERVICE_GATES,key)||typeof enabled!=="boolean")throw new Error("شرط غير صالح");
    const cur=serviceStage(record);if(!cur||cur==="complete"||cur==="cancelled")throw new Error("لا يمكن تغيير شروط الطلب المغلق");
    const gates=serviceGates(record);
    if(gates[key]===enabled)return {...record};
    const history=Array.isArray(record.workflowHistory)?record.workflowHistory:[];
    return {...record,workflowGates:{...gates,[key]:enabled},workflowHistory:[...history,{
      from:cur,to:cur,at,reason:(enabled?"تشغيل شرط: ":"إيقاف شرط: ")+SERVICE_GATES[key],
      gate:key,enabled,by:String(actor||"").slice(0,40),role
    }]};
  }
  // V8.7.4 (Talal, 22 Dec 2026: «العربون يكون نص القيمه»): the deposit is half the order total.
  // Orders with no price yet keep the old rule (any recorded payment).
  const DEPOSIT_PCT=50;
  function depositRequired(r){const p=pos(r&&r.price);return p>0?Math.round(p*DEPOSIT_PCT)/100:0}
  function depositMet(r){const req=depositRequired(r),paid=pos(r&&r.paid);return req>0?paid+0.005>=req:paid>0}
  function serviceGate(r,next){
    const cur=serviceStage(r),expected=SERVICE_NEXT[cur],gates=serviceGates(r);
    // Builds before V8.7 stored `confirmedAt` as the approval evidence and
    // had no workflowStage/clientApprovedAt fields. Honour that exact legacy
    // shape without weakening the explicit approval gate for new records.
    const legacyApproved=r.status==="confirmed"&&!!r.confirmedAt&&!Object.hasOwn(r,"workflowStage")&&!Object.hasOwn(r,"clientApprovedAt");
    const clientApproved=!!r.clientApprovedAt||legacyApproved;
    if(next==="cancelled")return cur&&cur!=="complete"?{ok:true}:{ok:false,reason:"الطلب المغلق لا يُلغى"};
    if(cur==="delivered"&&next==="aftercare")return {ok:true};
    if(cur==="review"&&next==="information")return {ok:true};
    if(next!==expected)return {ok:false,reason:"المرحلة التالية غير صحيحة"};
    if(cur==="deposit"&&(!clientApproved||(gates.deposit&&!depositMet(r))))return {ok:false,reason:"اعتماد العميل والعربون ("+DEPOSIT_PCT+"%) مطلوبان لاعتماد الطلب"};
    if(cur==="confirmed"&&(!clientApproved||(gates.deposit&&!depositMet(r))))return {ok:false,reason:"اعتماد العميل والعربون ("+DEPOSIT_PCT+"%) مطلوبان قبل التصميم"};
    if(cur==="design"&&gates.preview&&!r.previewApprovedAt)return {ok:false,reason:"اعتماد المعاينة مطلوب قبل التنفيذ"};
    if(cur==="ready"&&gates.fullPay&&pos(r.paid)+0.005<pos(r.price))return {ok:false,reason:"تحصيل الرصيد مطلوب قبل التسليم"};
    if(next==="complete"&&r.type==="event"){const dep=securityDeposit(r).state;if(dep==="none")return {ok:false,reason:"سجّل التأمين أو إعفاء المالك قبل إغلاق الطلب"};if(dep==="held"||dep==="returned")return {ok:false,reason:"سجّل رجوع الأغراض واسترداد التأمين قبل إغلاق الطلب"}}
    return {ok:true};
  }
  function serviceTransition(record,next,{at=Date.now(),reason=""}={}){
    const gate=serviceGate(record,next);if(!gate.ok)throw new Error(gate.reason);
    const r={...record},cur=serviceStage(r),hist=Array.isArray(r.workflowHistory)?r.workflowHistory.slice():[];
    if(next==="cancelled"){const why=String(reason||"").trim();if(why.length<3)throw new Error("سبب الإلغاء مطلوب");r.cancelledAt=at;r.cancelReason=why}
    else if(next==="design")r.designAt=at;
    else if(next==="production")r.productionAt=at;
    else if(next==="quality")r.qualityAt=at;
    else if(next==="ready")r.readyAt=at;
    else if(next==="delivered")r.deliveredAt=at;
    else if(next==="aftercare")r.aftercareAt=at;
    else if(next==="complete")r.completedAt=at;
    r.workflowStage=next;r.workflowHistory=[...hist,{from:cur,to:next,at,reason:String(reason||"").trim()}];return r;
  }
  /* ---------- styling security deposit (تأمين), V8.7 ----------
     A refundable amount held while the styling items are with the customer.
     It is not revenue: it never touches price, paid, invoices or reports.
     Collected → items returned → refunded (in full, or part kept with a
     reason). A styling order holding a deposit cannot close until then. */
  const SECURITY_DEPOSIT_DEFAULT=200;
  function securityDeposit(r){
    const d=r&&r.securityDeposit&&typeof r.securityDeposit==="object"&&!Array.isArray(r.securityDeposit)?r.securityDeposit:null;
    if(d&&d.waivedAt)return {state:"waived",amount:0,waivedAt:d.waivedAt,reason:d.waiveReason||"",by:d.waivedBy||""};
    if(!d||!(pos(d.amount)>0)||!d.collectedAt)return {state:"none",amount:0};
    const amount=pos(d.amount),refund=pos(d.refundAmount),kept=pos(d.keptAmount);
    if(d.refundedAt)return {state:kept>0&&refund<=0?"kept":"refunded",amount,refund,kept,reason:d.keptReason||"",collectedAt:d.collectedAt,itemsReturnedAt:d.itemsReturnedAt||0,refundedAt:d.refundedAt};
    if(d.itemsReturnedAt)return {state:"returned",amount,collectedAt:d.collectedAt,itemsReturnedAt:d.itemsReturnedAt};
    return {state:"held",amount,collectedAt:d.collectedAt};
  }
  function recordSecurityDeposit(record,action,{amount,refund,reason="",at=Date.now(),actor="",role=""}={}){
    if(!record||record.type!=="event")throw new Error("التأمين لطلبات التنسيق فقط");
    const cur=serviceStage(record);
    if(!cur||cur==="cancelled")throw new Error("الطلب ملغى");
    const st=securityDeposit(record),d={...(record.securityDeposit||{})};
    let line="";
    if(action==="collect"){
      if(st.state!=="none")throw new Error("التأمين مسجّل من قبل");
      if(cur==="complete")throw new Error("الطلب مغلق");
      // Fixed at 200 (Talal, 22 Dec 2026: «مثبت التامين»); any other amount is refused.
      if(amount!==undefined&&!(Math.abs(Number(amount)-SECURITY_DEPOSIT_DEFAULT)<=0.005))throw new Error("مبلغ التأمين ثابت "+SECURITY_DEPOSIT_DEFAULT);
      const a=SECURITY_DEPOSIT_DEFAULT;
      Object.assign(d,{amount:a,collectedAt:at});line="التأمين: استلام "+a.toFixed(2);
    }else if(action==="waive"){
      // Owner-only per-order waiver (Talal: «خلي زر اعفاء صاحب المشروع»), with a reason, logged.
      if(!canDo(role,"edit.service.gates"))throw new Error("إعفاء التأمين للمالك فقط");
      if(st.state!=="none")throw new Error("الإعفاء قبل استلام التأمين فقط");
      if(cur==="complete")throw new Error("الطلب مغلق");
      const why=String(reason||"").trim();if(why.length<3)throw new Error("اكتب سبب الإعفاء");
      Object.assign(d,{waivedAt:at,waiveReason:why.slice(0,200),waivedBy:String(actor||"").slice(0,40),waivedRole:String(role||"")});line="التأمين: إعفاء من المالك ("+why.slice(0,60)+")";
    }else if(action==="itemsReturned"){
      if(st.state!=="held")throw new Error("لا يوجد تأمين بانتظار رجوع الأغراض");
      d.itemsReturnedAt=at;line="التأمين: رجعت الأغراض";
    }else if(action==="refund"){
      if(st.state!=="returned")throw new Error("سجّل رجوع الأغراض قبل استرداد التأمين");
      const r=refund===undefined?st.amount:Number(refund);
      if(!Number.isFinite(r)||r<0||r>st.amount+0.005)throw new Error("مبلغ الاسترداد غير صالح");
      const kept=+(st.amount-r).toFixed(2),why=String(reason||"").trim();
      if(kept>0.005&&why.length<3)throw new Error("اكتب سبب خصم جزء من التأمين");
      Object.assign(d,{refundAmount:+r.toFixed(2),keptAmount:kept>0.005?kept:0,keptReason:kept>0.005?why.slice(0,200):"",refundedAt:at});
      line=kept>0.005?"التأمين: استرداد "+r.toFixed(2)+" وخصم "+kept.toFixed(2)+" ("+why.slice(0,60)+")":"التأمين: استرداد كامل "+r.toFixed(2);
    }else throw new Error("إجراء تأمين غير معروف");
    const hist=Array.isArray(record.workflowHistory)?record.workflowHistory:[];
    return {...record,securityDeposit:d,workflowHistory:[...hist,{from:cur,to:cur,at,reason:line,...(actor?{by:String(actor).slice(0,40)}:{}),...(role?{role:String(role)}:{})}]};
  }
  // V8.7.3 ready WhatsApp payment request: plain text only, no payment link or gateway.
  // Transfer details come only from the owner's own settings; nothing is sent from here.
  const PAY_REQUEST_KINDS={deposit:"العربون",rest:"المبلغ المتبقي",security:"التأمين"};
  // Wording approved by Talal on 22 Dec 2026 («تمام مشها»); styling orders add the تأمين line.
  const STYLING_DEPOSIT_LINE="والتأمين "+SECURITY_DEPOSIT_DEFAULT+" درهم يرجع لك بعد إعادة الأغراض";
  function paymentRequestText({kind="rest",amount,cur="درهم",name="",ref="",service="",payInfo="",price=0,styling=false}={}){
    if(!PAY_REQUEST_KINDS[kind])throw new Error("نوع الدفعة غير معروف");
    const info=String(payInfo||"").trim();
    if(!info)throw new Error("اكتب بيانات التحويل في الإعدادات أول");
    const a=Number(amount);
    if(!Number.isFinite(a)||a<=0||a>1000000)throw new Error("اكتب مبلغًا صحيحًا");
    const m=x=>{const n=+Number(x).toFixed(2);return (Number.isInteger(n)?String(n):n.toFixed(2))+" "+cur};
    const who=String(name||"").trim(),hi="هلا"+(who?" "+who:"");
    const order="طلبك"+(ref?" رقم "+ref:"");
    let lines;
    if(kind==="deposit"){
      const detail=[service,Number(price)>0?"الإجمالي "+m(price):""].filter(Boolean).join("، ");
      lines=[hi+"، شكراً لطلبك من إنسيرا INCIRA 🌿",order+(detail?": "+detail:"")+".","لتأكيد الطلب نرجو تحويل العربون "+m(a)+" على:",info,"وأرسل لنا صورة التحويل هنا."];
      if(styling)lines.push(STYLING_DEPOSIT_LINE+".");
    }else if(kind==="rest"){
      lines=[hi+"، "+order+" جاهز للتسليم 🌿","المتبقي "+m(a)+" على نفس بيانات التحويل:",info,"وأرسل صورة التحويل عشان نرتب موعد التسليم."];
      if(styling)lines.push(STYLING_DEPOSIT_LINE+".");
    }else{
      lines=[hi+"، بخصوص "+order+" من إنسيرا INCIRA 🌿","نرجو تحويل التأمين "+m(a)+" على:",info,"والتأمين يرجع لك بعد إعادة الأغراض بحالتها.","وأرسل لنا صورة التحويل هنا."];
    }
    return lines.join("\n");
  }
  function servicePreview(record,{at=Date.now(),approved=false,note=""}={}){
    if(serviceStage(record)!=="design")throw new Error("المعاينات تسجل في مرحلة التصميم فقط");
    const r={...record},list=Array.isArray(r.previews)?r.previews.slice():[];
    const item={no:list.length+1,at,note:String(note||"").trim().slice(0,200),approved:!!approved};
    r.previews=[...list,item];if(approved)r.previewApprovedAt=at;return r;
  }

  /* ---------- marketing: 30-day content plan (spec §13) ----------
     A plan to review, never posted automatically. Built only from your occasions and products. */
  function contentPlan(startYmd,occasions,products,days=30){
    const d0=new Date(startYmd+"T00:00:00"),ymd=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`;
    const ready=(products||[]).filter(p=>p&&p.name&&p.stage!=="exp"),exp=(products||[]).filter(p=>p&&p.name&&p.stage==="exp");
    const occ=(occasions||[]).filter(o=>o&&o.ymd).sort((a,b)=>a.ymd.localeCompare(b.ymd));
    const out=[];let pi=0;
    for(let i=0;i<days;i++){
      const dt=new Date(d0);dt.setDate(d0.getDate()+i);const day=ymd(dt);
      const near=occ.find(o=>{const left=Math.round((new Date(o.ymd+"T00:00:00")-dt)/864e5);return left>=0&&left<=21});
      const left=near?Math.round((new Date(near.ymd+"T00:00:00")-dt)/864e5):null;
      const prod=ready.length?ready[pi%ready.length]:null;
      let e;
      if(near&&left===0)e={kind:"story",title:`${near.n} اليوم`,script:`تهنئة بمناسبة ${near.n} من فريق INCIRA، مع صورة لأجمل قطعة طلبتوها لهالمناسبة.`};
      else if(near&&(left===21||left===14||left===7||left===3))e={kind:"reel",title:`باقي ${left} ${left<=10?"أيام":"يوم"} على ${near.n}`,script:`فيديو قصير لأفكار ${near.n}: ${near.idea||"هدايا وتوزيعات"}. اختم بـ: احجز طلبك قبل الزحمة، الرابط في البايو.`};
      else if(i%7===1&&prod){e={kind:"post",title:`منتج الأسبوع: ${prod.name}`,script:`صورة واضحة لـ«${prod.name}»${prod.colors?` بألوان ${prod.colors}`:""}${prod.occ?`، مناسبة لـ${prod.occ}`:""}. اذكر إنه يتخصص بالاسم، والطلب واتساب.`};pi++}
      else if(i%7===3)e={kind:"reel",title:"خلف الكواليس",script:"تايم لابس للطابعة وهي تطبع طلب حقيقي (بدون اسم العميل)، مع موسيقى هادية وجملة: فخامة التفاصيل… تبدأ بهدوء."};
      else if(i%7===5&&exp.length)e={kind:"story",title:"رأيكم يهمنا",script:`استفتاء ستوري: نطلق «${exp[i%exp.length].name}»؟ نعم / لا.`};
      else if(i%7===5)e={kind:"story",title:"آراء العملاء",script:"شارك رأي عميل (بعد إذنه) أو صورة استلام طلب، واشكره."};
      else if(i%14===6)e={kind:"post",title:"عرض الأسبوع",script:"عرض محدود: خصم الكمية للتوزيعات. اذكر أقل كمية وآخر موعد بوضوح، بدون مبالغة."};
      else if(prod&&i%2===0){e={kind:"story",title:`تخصيص ${prod.name}`,script:`ستوري يبيّن خطوات تخصيص «${prod.name}» بالاسم أو الشعار، من التصميم للتغليف.`};pi++}
      else e={kind:"story",title:"معلومة سريعة",script:"وش الفرق بين الطباعة بالـ PLA والهدايا التقليدية؟ خفيفة، تتخصص، وتنطبع بألوان متعددة."};
      out.push({date:day,...e,occ:near?near.n:""});
    }
    return out;
  }

  /* ---------- A4 label sheets (spec §4): 2 × 6 spool labels per page at 150 dpi ---------- */
  function a4LabelLayout(count,{W=1240,H=1754,M=60,G=20,cols=2,rows=6}={}){
    const lw=Math.floor((W-2*M-(cols-1)*G)/cols),lh=Math.floor((H-2*M-(rows-1)*G)/rows),per=cols*rows,pages=[];
    for(let i=0;i<count;i++){const pi=Math.floor(i/per),k=i%per;(pages[pi]=pages[pi]||[]).push({i,x:M+(k%cols)*(lw+G),y:M+Math.floor(k/cols)*(lh+G),w:lw,h:lh})}
    return {W,H,per,pages};
  }

  /* Smart WhatsApp: a stable INTERNAL key per order for the local WhatsApp
     log (which stage was opened or confirmed), without changing order
     identity, ledger state or backups. FNV-1a 64-bit, not a secret. It is
     never shown to the customer: messages carry the server's order number
     (INC-101) when the order has one (Talal, 31 Dec 2026: «#80 على رقم السيرفر»). */
  function smartWARef(order){
    const key=order&&String(order.webId||order.id||"");
    if(!key)return "";
    let h=14695981039346656037n;
    for(const ch of key){h=BigInt.asUintN(64,(h^BigInt(ch.codePointAt(0)))*1099511628211n)}
    return "INC-"+h.toString(16).toUpperCase().padStart(16,"0").match(/.{4}/g).join("-");
  }
  function smartWAPhone(phone,internationalOnly=false){
    const raw=String(phone||"").trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
    if(!/^(?:\+)?[\d\s().-]+$/.test(raw))return null;
    let digits=raw.replace(/\D/g,"");
    const intl=raw.startsWith("+")||digits.startsWith("00");
    if(digits.startsWith("00")&&!raw.startsWith("+"))digits=digits.slice(2);
    if(!intl){
      if(internationalOnly)return null;
      if(/^05\d{8}$/.test(digits))digits="971"+digits.slice(1);
      else if(/^5\d{8}$/.test(digits))digits="971"+digits;
      else if(!/^9715\d{8}$/.test(digits))return null;
    }
    return /^[1-9]\d{7,14}$/.test(digits)?digits:null;
  }
  const WA_STAGES={
    received:["استلام الطلب","Order received","استلمنا طلبك، وسنتواصل معك لمراجعة التفاصيل.","We have received your order and will be in touch to review the details."],
    review:["مراجعة الطلب","Order review","نعمل على مراجعة تفاصيل طلبك.","We are reviewing your order details."],
    information:["معلومات إضافية","More information","نحتاج بعض التفاصيل الإضافية لاستكمال طلبك. يرجى التواصل معنا.","We need a few more details to proceed. Please get in touch."],
    quote:["عرض السعر","Quotation","جهزنا عرض السعر لطلبك. يرجى مراجعته معنا قبل التأكيد.","Your quotation is ready. Please review it with us before confirmation."],
    awaiting:["بانتظار الموافقة","Awaiting approval","طلبك بانتظار موافقتك لاستكمال الإجراءات.","Your order is awaiting your approval before we proceed."],
    deposit:["بانتظار العربون","Awaiting deposit","طلبك بانتظار استكمال العربون وفق الاتفاق.","Your order is awaiting the agreed deposit."],
    depositReceived:["استلام العربون","Deposit received","نؤكد استلام العربون المسجل لطلبك.","We confirm receipt of the recorded deposit for your order."],
    confirmed:["اعتماد الطلب","Order confirmed","تم اعتماد طلبك، وسنبقيك على اطلاع بالمراحل التالية.","Your order is confirmed. We will keep you updated on the next steps."],
    design:["التصميم","Design","نعمل حالياً على تصميم طلبك، وسنتواصل معك لاعتماد المعاينة عند جاهزيتها.","We are working on your design and will contact you for approval when the preview is ready."],
    preview:["اعتماد المعاينة","Preview approval","معاينة التصميم جاهزة للمراجعة. يرجى التواصل معنا لاعتمادها قبل التنفيذ.","Your design preview is ready for review. Please contact us to approve it before production."],
    production:["بدء التنفيذ","Production","بدأنا تنفيذ طلبك.","Production of your order has started."],
    printing:["بدء الطباعة","Printing","بدأنا طباعة طلبك.","Printing of your order has started."],
    quality:["فحص الجودة","Quality check","طلبك في مرحلة فحص الجودة قبل التسليم.","Your order is undergoing quality checks before handover."],
    ready:["جاهز للتسليم","Ready for handover","طلبك جاهز. يرجى التواصل معنا لترتيب الاستلام أو التسليم.","Your order is ready. Please contact us to arrange collection or delivery."],
    delivered:["تم التسليم","Delivered","تم تسجيل تسليم طلبك. نتمنى أن ينال رضاك.","Your order has been recorded as delivered. We hope you enjoy it."],
    aftercare:["متابعة بعد التسليم","Aftercare","نتابع طلبك بعد التسليم ويسعدنا مساعدتك.","We are following up after delivery and are happy to help."],
    complete:["إغلاق الطلب","Order completed","تم إغلاق طلبك. يسعدنا خدمتك مجدداً.","Your order has been completed. We look forward to serving you again."],
    cancelled:["إلغاء الطلب","Order cancelled","تم تسجيل إلغاء طلبك. يرجى التواصل معنا إذا كانت لديك أي استفسارات.","Your order has been recorded as cancelled. Please contact us with any questions."]
  };
  function smartWAOptions(order,kind,{receiptTotal=0,canViewPayment=false}={}){
    const s=kind==="job"?order.st:serviceStage(order);
    const key=kind==="job"?({new:"received",await:"awaiting",confirmed:"confirmed",design:"design",printing:"printing",ready:"ready",done:"delivered",cancel:"cancelled"})[s]:({new:"received",review:"review",information:"information",quote:"quote",deposit:"deposit",confirmed:"confirmed",design:"design",production:"production",quality:"quality",ready:"ready",delivered:"delivered",aftercare:"aftercare",complete:"complete",cancelled:"cancelled"})[s];
    if(!key)return [];
    const keys=[key];
    if(kind==="service"&&s==="design"&&Array.isArray(order.previews)&&order.previews.at(-1)&&!order.previews.at(-1).approved)keys.push("preview");
    const total=kind==="job"?Number(order.R?.total):Number(order.price);
    const required=depositRequired({price:total});
    if(canViewPayment&&required>0&&Number(order.paid)+0.005>=required&&receiptTotal+0.005>=required&&!["new","received","cancel","cancelled","complete","done","delivered"].includes(s))keys.push("depositReceived");
    return keys;
  }
  function smartWAText({name,ref,stage,lang="ar",invoiceNo=""}){
    if(!Object.hasOwn(WA_STAGES,stage))throw Error("مرحلة غير صالحة");
    const en=lang==="en",clean=v=>String(v||"").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,120);
    const customer=clean(name),inv=clean(invoiceNo);
    // Only the server's order number (INC-101) is shown; an order without one yet gets no number line.
    const num=/^INC-[1-9]\d{2,}$/.test(String(ref||""))?String(ref):"";
    return [en?"Hello"+(customer?" "+customer:"")+",":"مرحباً"+(customer?" "+customer:"")+"،",...(num?[en?"Order number: "+num:"رقم طلبك: "+num]:[]),WA_STAGES[stage][en?3:2],...(inv?[en?"Invoice: "+inv:"الفاتورة: "+inv]:[]),en?"Thank you for choosing INCIRA.":"شكراً لاختيارك INCIRA."].join("\n\n");
  }
  function smartWALabel(stage,lang="ar"){return Object.hasOwn(WA_STAGES,stage)?WA_STAGES[stage][lang==="en"?1:0]:""}
  function smartWAUrl(phone,text){
    if(!/^[1-9]\d{7,14}$/.test(phone||"")||typeof text!=="string"||!text.trim()||text.length>1500)return null;
    try{return "https://wa.me/"+phone+"?text="+encodeURIComponent(text.trim())}catch(e){return null}
  }
  return {smartWARef,smartWAPhone,smartWAOptions,smartWAText,smartWALabel,smartWAUrl,a4LabelLayout,SERVICES_DEF,POLICY_DEF,cleanService,servicesText,SERVICE_STAGES,SERVICE_NEXT,SERVICE_GATES,serviceGates,setServiceGate,SECURITY_DEPOSIT_DEFAULT,securityDeposit,recordSecurityDeposit,DEPOSIT_PCT,depositRequired,depositMet,PAY_REQUEST_KINDS,paymentRequestText,serviceStage,serviceGate,serviceTransition,servicePreview,contentPlan,INVOICE_THEMES,invoiceQRText,OCCASIONS,PTYPES,cleanProductMeta,skuTaken,STATUS,STATUS_EN,NEXT,isOpen,isPre,consumes,stockMove,mergeFilaments,colorDistance,nearestSpool,purgeGrams,priceWarnings,productionQueue,periodRange,report,reportAll,toCSV,assistantTips,ROLES,PERMS,can,canDo,statusPerm};
});

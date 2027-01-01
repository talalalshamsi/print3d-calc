// Run: npm i jsdom (anywhere), then: JSDOM_PATH=/path/node_modules/jsdom node qa/jsdom-smoke.cjs .
// Simulation only: it does not replace a real iPhone/Safari test.
// jsdom smoke: load the real index.html with its real scripts, click through the v8 features.
const {JSDOM,VirtualConsole,ResourceLoader}=require(process.env.JSDOM_PATH||"jsdom");
// Serve the repo's own files for scripts the app loads on demand (QR generator); nothing from the network.
class LocalLoader extends ResourceLoader{fetch(url,opts){const m=url.match(/\/print3d-calc\/([\w.-]+\.js)$/);if(!m)return Promise.resolve(Buffer.from(""));return Promise.resolve(fs.readFileSync(path.join(process.argv[2],m[1])))}}
const fs=require("fs"),path=require("path");
const root=process.argv[2];
const errors=[];
const vc=new VirtualConsole();vc.on("jsdomError",e=>{const m=String(e.message||e);if(/Not implemented: navigation/.test(m))return; /* download links: jsdom limit */errors.push("jsdom: "+m)});vc.on("error",e=>errors.push("console.error: "+e));
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace('<link rel="stylesheet" href="styles.css">',()=>"<style>"+fs.readFileSync(path.join(root,"styles.css"),"utf8").replace(/@font-face\{[^}]*\}/g,"")+"</style>").replace(/<script src="([^"]+)"><\/script>/g,(m,src)=>`<script>${(src==="app.js"?fs.readFileSync(path.join(root,src),"utf8").replace('catch(e){blockStorage("تعذر قراءة أو تهيئة البيانات المحلية.','catch(e){console.error(e.stack||String(e));blockStorage("تعذر قراءة أو تهيئة البيانات المحلية.').replace(/}\s*$/,"window.__printTestEval=code=>eval(code);\n}"):fs.readFileSync(path.join(root,src),"utf8"))}<\/script>`);
const dom=new JSDOM(html,{url:"https://talalalshamsi.github.io/print3d-calc/#home",runScripts:"dangerously",resources:new LocalLoader(),pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.__draw={text:[],rects:0};w.HTMLCanvasElement.prototype.getContext=function(){const rec=w.__draw;return new Proxy({},{get(t,k){if(k==="measureText")return s=>({width:String(s).length*10});if(k==="fillText")return s=>rec.text.push(String(s));if(k==="fillRect")return ()=>{rec.rects++};if(k in t)return t[k];return ()=>{}},set(t,k,v){t[k]=v;return true}})};w.HTMLCanvasElement.prototype.toBlob=function(cb){cb({arrayBuffer:async()=>new Uint8Array([255,216,255,217]).buffer})};w.document.fonts={load:async()=>[]};w.TextEncoder=TextEncoder;w.navigator.canShare=()=>false;w.URL.createObjectURL=()=>"blob:x";w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.localStorage.setItem("p3dcalc_spools_v1",JSON.stringify([{id:"s1",mat:"PLA",color:"أبيض",left:1000,size:1000,empty:250,price:120}]));w.localStorage.setItem("p3dcalc_set_v4",JSON.stringify({shopName:"INCIRA",shopWa:"971507538825"}));}});
const w=dom.window,d=w.document,$=id=>d.getElementById(id);
(async()=>{
const ok=(c,m)=>{if(!c){errors.push("FAIL: "+m)}else console.log("ok -",m)};
const nav=h=>{w.location.hash=h;w.dispatchEvent(new w.HashChangeEvent("hashchange"))};
const type=(el,v)=>{el.value=v;el.dispatchEvent(new w.Event("input",{bubbles:true}))};
ok($("ver").textContent==="v9.0.6","version shows v9.0.6");
ok(d.title.startsWith("INCIRA PRO"),"title INCIRA PRO");
ok(!$("assistCard").hidden&&$("tips").children.length>0,"assistant card renders a tip on empty data");
// add a spool
// calculator: one part, loss warning
nav("calc");
const part=d.querySelector(".part");type(part.querySelector('[data-k="w"]'),"100");type(part.querySelector('[data-k="h"]'),"2");
type($("jobName"),"Synthetic smoke");type($("purge"),"4");
ok(/درهم|AED/.test($("price").textContent),"price renders: "+$("price").textContent);
$("margin").value="0";$("margin").dispatchEvent(new w.Event("input",{bubbles:true}));type($("disc"),"50");
ok(!$("priceWarn").hidden&&/خسارة/.test($("priceWarn").textContent),"loss warning shows when price < cost");
type($("disc"),"");$("margin").value="60";$("margin").dispatchEvent(new w.Event("input",{bubbles:true}));
ok($("priceWarn").hidden,"warning clears at 60% margin");
$("save").click();
const jobs=()=>JSON.parse(w.localStorage.getItem("p3dcalc_jobs_v1")||"[]");
ok(jobs().length===1&&jobs()[0].hist.length===1,"order saved with history");
ok(jobs()[0].d.purge==="4","colour waste stored on the order");
nav("orders");
const sel=d.querySelector("#saved select.st");ok(sel&&sel.options.length===8,"status select has 8 statuses");
sel.value="confirmed";sel.dispatchEvent(new w.Event("change",{bubbles:true}));
ok(jobs()[0].st==="confirmed","status → confirmed");
nav("stock");
ok(!$("queueCard").hidden&&$("queue").children.length===1,"production queue shows the confirmed order");
$("queue").querySelector('[data-q="start"]').click();
ok(jobs()[0].st==="printing","queue start → printing");
const sp=()=>JSON.parse(w.localStorage.getItem("p3dcalc_spools_v1"))[0].left;
w.location.reload; // n/a
ok(true,"(stock is read from memory; checking storage)");
ok(Math.abs(sp()-896)<0.01,"start deducts 100 g + 4 g colour waste once: "+sp());
$("queue").querySelector('[data-q="ok"]').click();
d.querySelector('#sheetBody [name="g"]').value="98";d.querySelector('#sheetBody [data-o="ok"]').click();
ok(jobs()[0].st==="ready"&&jobs()[0].actual.g===98,"print result recorded, order ready");ok(Math.abs(sp()-896)<0.01,"ready does not deduct again");
nav("orders");d.querySelector('#saved [data-act="hist"]').click();
ok(/نتيجة الطباعة/.test($("sheetBody").textContent),"order history sheet lists the print result");
$("sheetX").click();
nav("finance");
ok(/\d/.test($("repStats").textContent),"report card renders numbers");
d.querySelector('#repSeg [data-r="week"]').click();ok(d.querySelector('#repSeg [data-r="week"]').getAttribute("aria-pressed")==="true","report period switch");
// users
nav("settings");$("addUser").click();d.querySelector('#sheetBody [name="n"]').value="Synthetic worker";d.querySelector('#sheetBody [name="r"]').value="production";d.querySelector('#sheetBody [data-o="ok"]').click();
const pro=()=>JSON.parse(w.localStorage.getItem("p3dcalc_pro_v1"));
ok(pro().users.length===2&&pro().users[0].role==="owner","adding first staff user also creates the owner");
ok(!$("userPill").hidden,"user pill appears");
$("userPill").click();const btns=[...d.querySelectorAll("#sheetBody button[data-uid]")];btns[1].click();
ok(d.body.dataset.role==="production","switched to production role");
ok(d.querySelector('#v-more [data-v="settings"]').hidden&&d.querySelector('.tabbar [data-v="calc"]').hidden,"settings and calculator hidden for production");
nav("settings");ok($("v-settings").hidden&&!$("v-home").hidden,"blocked route falls back to home");
ok(w.getComputedStyle($("repCard")).display==="none","finance report hidden for production");
$("userPill").click();[...d.querySelectorAll("#sheetBody button[data-uid]")][0].click();
ok(d.body.dataset.role==="owner","back to owner");
// accessories with reason
nav("stock");$("addAcc").click();d.querySelector('#sheetBody [name="name"]').value="Synthetic magnet";d.querySelector('#sheetBody [name="qty"]').value="12";d.querySelector('#sheetBody [name="min"]').value="10";d.querySelector('#sheetBody [data-o="ok"]').click();
d.querySelector('#accList [data-acc="move"]').click();d.querySelector('#sheetBody [name="d"]').value="-5";d.querySelector('#sheetBody [data-o="ok"]').click();
ok(pro().acc[0].qty===7,"accessory movement recorded");ok(/Synthetic magnet/.test($("tips").textContent),"assistant warns low accessory");
ok(JSON.parse(w.localStorage.getItem("p3dcalc_audit_v1")).some(a=>/Synthetic magnet: -5/.test(a.text)),"movement reason in audit log");
// product details
nav("calc");d.querySelector('.part [data-k="name"]').value="Synthetic keychain";d.querySelector('.part [data-k="name"]').dispatchEvent(new w.Event("input",{bubbles:true}));d.querySelector('.part [data-act="saveProd"]').click();
nav("products");d.querySelector('#prodList [data-act="prodMeta"]').click();d.querySelector('#sheetBody [name="sku"]').value="kc-1";d.querySelector('#sheetBody [name="occ"]').value="العيد";d.querySelector('#sheetBody [data-o="ok"]').click();
const prods=JSON.parse(w.localStorage.getItem("p3dcalc_products_v1"));ok(prods[0].sku==="KC-1"&&prods[0].occ==="العيد","product details saved");
// invoices: issue, void is logged and owner-only, two PDF buttons
nav("orders");d.querySelector('#saved [data-act="inv"]').click();d.querySelector('#sheetBody [data-o="inv"]').click();
ok(d.querySelector('#sheetBody [data-act="dpdf"]')&&d.querySelector('#sheetBody [data-act="dprint"]'),"invoice has ivory PDF and print PDF buttons");
w.__draw.text=[];w.__draw.rects=0;d.querySelector('#sheetBody [data-act="dpdf"]').click();
await new Promise(r=>setTimeout(r,300));
if(process.env.DEBUG)console.log("DRAW",w.__draw.rects,JSON.stringify(w.__draw.text),"SHEET",!!d.querySelector('#sheetBody [data-act="dprint"]'),$("sheet").hidden,errors);
ok(w.__draw.text.includes("INCIRA")&&w.__draw.text.includes("ختم إلكتروني")&&w.__draw.rects>200,"ivory invoice draws stamp and QR ("+w.__draw.rects+" rects)");
if($("sheet").hidden){d.querySelector('#saved [data-act="inv"]').click()} // jsdom treats the download link as a navigation
w.__draw.text=[];d.querySelector('#sheetBody [data-act="dprint"]').click();await new Promise(r=>setTimeout(r,300));
ok(w.__draw.text.some(t=>/INV-0001/.test(t)),"print invoice draws the document number");
if($("sheet").hidden){d.querySelector('#saved [data-act="inv"]').click()}
d.querySelector('#sheetBody [data-act="dvoid"]').click();
const invs=JSON.parse(w.localStorage.getItem("p3dcalc_invoices_v1"));ok(invs[0].void&&invs[0].hist.length===1,"void is stored with its own log");
ok(JSON.parse(w.localStorage.getItem("p3dcalc_audit_v1")).some(a=>/INV-0001: إلغاء المستند/.test(a.text)),"void in activity log");
$("sheetX").click();
ok(w.__draw.text.some(t=>/INVOICE/.test(t))&&w.__draw.text.some(t=>/Bill to/.test(t)),"invoice labels are bilingual");
// customer notes + search
nav("clients");d.querySelector('#custList2 [data-act="cinfo"]').click();d.querySelector('#sheetBody [name="notes"]').value="Synthetic: evening pickup";d.querySelector('#sheetBody [data-o="ok"]').click();
ok(Object.values(pro().cust).some(c=>/evening pickup/.test(c.notes)),"customer note saved");
$("custQ").value="evening";$("custQ").dispatchEvent(new w.Event("input"));ok(d.querySelectorAll("#custList2 li[data-key]").length===1,"customer search finds the note");
$("custQ").value="zzz";$("custQ").dispatchEvent(new w.Event("input"));ok(d.querySelectorAll("#custList2 li[data-key]").length===0,"customer search filters");
// services + policy + plan
nav("settings");ok(/350/.test($("svcList").textContent)&&/العين/.test($("svcList").textContent),"default services listed");
d.querySelector('#svcList [data-svc="edit"]').click();d.querySelector('#sheetBody [name="max"]').value="800";d.querySelector('#sheetBody [data-o="ok"]').click();
ok(pro().svc[0].max===800,"service price edited");
nav("products");$("planNew").click();ok(pro().plan.length===30&&$("planList").children.length===7,"30-day plan made, next 7 shown");
d.querySelector('#planList [data-p="done"]').click();ok(pro().plan.filter(x=>x.done).length===1,"plan item marked posted (manually)");
nav("stock");w.__draw.rects=0;$("a4Labels").click();await new Promise(r=>setTimeout(r,400));
ok(w.__draw.rects>100&&w.__draw.text.length>0,"A4 label sheet draws the spool QR labels");
// currency change is blocked while financial records exist (ChatGPT guard, acceptance b)
nav("settings");
const curSel=$("cur"),curWas=curSel.value;
type(curSel,curWas==="درهم"?"ريال":"درهم");
ok(curSel.value===curWas,"currency change blocked while financial records exist");
// v8.5.5: a rejected service-draft save shows a persistent, specific,
// field-highlighted error inside the form (it used to be a transient
// toast only, with no hint which field was wrong)
nav("home");
await new Promise(r=>setTimeout(r,50)); // flush jsdom's native hashchange first: route() closes open sheets
$("startNew").click();
d.querySelector('#sheetBody [data-service="event"]').click();
const sDrafts=()=>(pro().serviceDrafts||[]).length;
const sBefore=sDrafts();
const fld=k=>d.querySelector('#sheetBody [data-'+k+']');
const setF=(k,v2)=>{const el=fld(k);el.value=v2;el.dispatchEvent(new w.Event("input",{bubbles:true}))};
const errEl=()=>d.querySelector("#sheetBody [data-form-err]");
const clickSave=()=>d.querySelector("#sheetBody [data-save]").click();
setF("price","100");clickSave();
ok(!errEl().hidden&&/اسم العميل/.test(errEl().textContent)&&fld("name").classList.contains("field-err"),"empty name: persistent error names the case and highlights the name field");
ok(sDrafts()===sBefore,"empty name: nothing saved");
setF("name","عميلة اختبار");setF("paid","150");clickSave();
ok(!errEl().hidden&&/العربون أكبر من السعر/.test(errEl().textContent)&&fld("paid").classList.contains("field-err"),"deposit > price: persistent error names the case and highlights the deposit field");
ok(sDrafts()===sBefore,"deposit > price: nothing saved");
setF("price","");setF("paid","50");clickSave();
ok(!errEl().hidden&&/اكتب السعر أولًا/.test(errEl().textContent)&&fld("price").classList.contains("field-err"),"deposit with empty price: persistent error names the case and highlights the price field");
ok(sDrafts()===sBefore,"deposit with empty price: nothing saved");
await new Promise(r=>setTimeout(r,2700));
ok(!errEl().hidden,"validation error still visible after the old toast window");
setF("price","200");
ok(!errEl().hidden&&/بسند قبض/.test(errEl().textContent),"positive deposit still requires a receipt");
setF("paid","0");
ok(errEl().hidden,"clearing unsustained payment clears the error");
clickSave();
ok(sDrafts()===sBefore+1,"corrected service draft saved");
const savedSvc=pro().serviceDrafts.at(-1);
ok(savedSvc.name==="عميلة اختبار"&&savedSvc.price===200&&savedSvc.paid===0,"saved draft carries the corrected values");
// v8.6.3: all gates default on; an exemption is explicit, individual, and audited.
ok(!!d.querySelector("#sheetBody [data-confirm-now]"),"post-save sheet offers confirm now");
d.querySelector("#sheetBody [data-confirm-now]").click();
const receiptAmount=d.querySelector("#sheetBody [data-svc-amt]");receiptAmount.value="100";d.querySelector("#sheetBody [data-svc-rcp]").click();
const gateBoxes=()=>[...d.querySelectorAll("#sheetBody [data-svc-gate]")];
ok(gateBoxes().length===3&&gateBoxes().every(b=>b.checked),"confirmed summary shows three mandatory gates");
ok(/العربون المطلوب \(50%\): 100\.00/.test(d.querySelector("#sheetBody").textContent)&&/المستلم: 100\.00/.test(d.querySelector("#sheetBody").textContent),"summary shows the 50% deposit required and the amount received");
const svcNow=()=>pro().serviceDrafts.find(x=>x.id===savedSvc.id);
ok(!svcNow().workflowGates,"old/default gate state has no storage rewrite");
d.querySelector('#sheetBody [data-svc-next="design"]').click();
ok(svcNow().workflowStage==="design","paid and approved: design starts from summary");
d.querySelector('#sheetBody [data-svc-next="production"]').click();
ok(svcNow().workflowStage==="design"&&!svcNow().previewApprovedAt,"default preview gate blocks production");
const previewBox=d.querySelector('#sheetBody [data-svc-gate="preview"]');previewBox.checked=false;previewBox.dispatchEvent(new w.Event("change",{bubbles:true}));
ok(svcNow().workflowGates.preview===false&&svcNow().workflowGates.deposit===true&&svcNow().workflowGates.fullPay===true&&svcNow().workflowStage==="design","owner explicitly waives only preview, stage unchanged");
ok(/إيقاف شرط/.test(svcNow().workflowHistory.at(-1).reason)&&svcNow().workflowHistory.at(-1).role==="owner"&&!d.querySelector('#sheetBody [data-svc-gate="preview"]').checked,"exemption logged and shown unchecked");
d.querySelector('#sheetBody [data-svc-next="production"]').click();
ok(svcNow().workflowStage==="production"&&!svcNow().previewApprovedAt,"explicit preview exemption permits production");
const fullPayBox=d.querySelector('#sheetBody [data-svc-gate="fullPay"]');fullPayBox.checked=false;fullPayBox.dispatchEvent(new w.Event("change",{bubbles:true}));
ok(svcNow().workflowGates.fullPay===false&&svcNow().workflowGates.deposit===true&&svcNow().workflowStage==="production","second owner exemption preserves other setting and stage");
const reenable=d.querySelector('#sheetBody [data-svc-gate="fullPay"]');reenable.checked=true;reenable.dispatchEvent(new w.Event("change",{bubbles:true}));
ok(svcNow().workflowGates.fullPay===true&&/تشغيل شرط/.test(svcNow().workflowHistory.at(-1).reason),"re-enabling gate saves and records action");
// V8.7.2: styling تأمين — 200 by default, kept apart from price/paid, refunded only after the items return.
{
  const depBtn=a=>d.querySelector('#sheetBody [data-dep="'+a+'"]');
  ok(!!depBtn("collect")&&!d.querySelector("#sheetBody [data-dep-amt]")&&/المبلغ ثابت: 200/.test(d.querySelector("#sheetBody").textContent),"styling summary shows the تأمين fixed at 200, no amount field");
  ok(!!depBtn("waive"),"the owner sees the تأمين waiver button");
  const paidBefore=svcNow().paid,priceBefore=svcNow().price;
  depBtn("collect").click();
  ok(svcNow().securityDeposit.amount===200&&svcNow().paid===paidBefore&&svcNow().price===priceBefore,"تأمين recorded apart from paid and price");
  ok(!depBtn("refund")&&!!depBtn("itemsReturned"),"refund waits for the items to come back");
  depBtn("itemsReturned").click();
  d.querySelector("#sheetBody [data-dep-refund]").value="150";depBtn("partial").click();
  ok(svcNow().securityDeposit.refundedAt===undefined&&/سبب/.test($("toast").textContent),"a partial refund without a reason is refused");
  depBtn("refund").click();
  ok(svcNow().securityDeposit.refundAmount===200&&/استرداد كامل/.test(svcNow().workflowHistory.at(-1).reason)&&/تم استرداد/.test(d.querySelector("#sheetBody").textContent),"full refund recorded in the order history");
}
// V8.7.3: ready WhatsApp payment request — needs the owner's transfer details, opens WhatsApp only on his press.
{
  ok(!d.querySelector("#sheetBody [data-pay-kind]")&&/اكتب بيانات التحويل في الإعدادات/.test(d.querySelector("#sheetBody").textContent),"no transfer details: the card asks for them instead of inventing any");
  $("payInfo").value="بنك تجريبي\nIBAN AE00 TEST";$("payInfo").dispatchEvent(new w.Event("input"));
  d.querySelector("#sheetBody [data-back-services]").click();
  d.querySelector('#sheetBody [data-summary-service="'+savedSvc.id+'"]').click();
  const kind=d.querySelector("#sheetBody [data-pay-kind]"),amt=d.querySelector("#sheetBody [data-pay-amt]");
  ok(kind&&kind.value==="rest"&&amt.value===String(+(svcNow().price-svcNow().paid).toFixed(2)),"payment request defaults to the remaining amount");
  const opened=[];const wOpen=w.open;w.open=u=>{opened.push(u);return {}};
  d.querySelector("#sheetBody [data-pay-preview]").click();
  const text=d.querySelector("#sheetBody [data-pay-text]").value;
  ok(/جاهز للتسليم/.test(text)&&/المتبقي .* على نفس بيانات التحويل:/.test(text)&&/والتأمين 200 درهم يرجع لك بعد إعادة الأغراض\.$/.test(text)&&text.includes("بنك تجريبي\nIBAN AE00 TEST")&&opened.length===0,"preview shows the message with the transfer details and sends nothing");
  d.querySelector("#sheetBody [data-pay-send]").click();
  ok(opened.length===1&&opened[0].startsWith("https://wa.me/")&&decodeURIComponent(opened[0].split("?text=")[1])===text,"WhatsApp opens with exactly the reviewed text");
  w.open=wOpen;
}
d.querySelector("#sheetBody [data-back-services]").click();
// print-job form: the same persistent treatment for its save guard
nav("orders");
await new Promise(r=>setTimeout(r,50)); // flush jsdom's native hashchange (see above)
$("custQ").value="";$("custQ").dispatchEvent(new w.Event("input"));
d.querySelector('#custList2 [data-act="cnew"]').click();
const part0=d.querySelector(".part");
const jobsBefore=jobs().length;
$("save").click();
ok(!$("jobErr").hidden&&/وزن القطعة أو وقتها/.test($("jobErr").textContent),"print save with no weight/time: persistent error shows");
ok(part0.querySelector('[data-k="w"]').closest(".in").classList.contains("field-err")&&part0.querySelector('[data-k="h"]').closest(".in").classList.contains("field-err"),"print save: weight and time fields highlighted");
ok(jobs().length===jobsBefore,"print save rejected: no order saved");
type(part0.querySelector('[data-k="w"]'),"50");
ok($("jobErr").hidden,"entering a weight clears the print error");
$("save").click();
ok(jobs().length===jobsBefore+1,"print order saves after the correction");
// v8.6.0: website-order sync — CSP allows exactly the orders Worker origin,
// the sync sheet renders unconfigured (no token anywhere), the sync entry
// point sits next to manual import, and the manual fallback still opens.
// V8.11.1 moved the doors: sync/import now open from the «وارد الموقع» sheet
// (home inbox card → «عرض الكل»), and service drafts from #svcDraftsBtn in
// the orders tab — the sheets behind the doors are unchanged.
ok(/connect-src[^"]*https:\/\/incira-orders-api\.almazaji-ad\.workers\.dev/.test(d.querySelector('meta[http-equiv="Content-Security-Policy"]').content),"CSP connect-src allows the orders Worker origin");
nav("home");
await new Promise(r=>setTimeout(r,50)); // flush jsdom's native hashchange (see above)
$("inboxAll").click();
ok(!!d.querySelector('#sheetBody [data-inbox-sync]')&&!!d.querySelector('#sheetBody [data-inbox-import]'),"website inbox sheet offers website-order sync next to manual import");
d.querySelector('#sheetBody [data-inbox-sync]').click();
ok(!!d.querySelector('#sheetBody [data-sync-token]')&&!!d.querySelector('#sheetBody [data-sync-now]')&&!!d.querySelector('#sheetBody [data-sync-api]'),"sync sheet renders key field, endpoint field and sync button");
ok(!w.localStorage.getItem("p3dcalc_websync_v1"),"no sync state stored or shipped by default (the key itself is memory-only)");
d.querySelector('#sheetBody [data-sync-now]').click();
ok(/ادخل «أجهزتي» من الإعدادات، أو أدخل مفتاح القراءة/.test($("toast").textContent),"sync without a session key or a signed-in device asks for one and calls nothing");
d.querySelector('#sheetBody [data-sync-manual]').click();
ok(!!d.querySelector('#sheetBody [data-web-file]')&&!!d.querySelector('#sheetBody [data-web-sync-open]'),"manual file import fallback preserved, with a route back to sync");
// V8.8.1 («أجهزتي تكفي»): a device signed in through «أجهزتي» syncs with its device key, no read key.
{
  const DEV_SMOKE="pd1."+"S".repeat(16)+"."+"m".repeat(43),seen=[];
  w.localStorage.setItem("p3dcalc_pro_device_v1",DEV_SMOKE);
  w.fetch=async(url,opts)=>{seen.push({url,opts});return {ok:true,status:200,json:async()=>({ok:true,scope:"inbox:read",requests:[],nextCursor:null})}};
  if(!$("sheet").hidden)$("sheetX").click();
  $("inboxAll").click();d.querySelector('#sheetBody [data-inbox-sync]').click();
  ok(/هالجهاز داخل «أجهزتي»/.test($("sheetBody").textContent),"sync sheet says a signed-in device needs no read key");
  d.querySelector('#sheetBody [data-sync-now]').click();
  await new Promise(r=>setTimeout(r,60));
  ok(seen.length===1&&/\/admin\/inbox$/.test(seen[0].url)&&seen[0].opts.headers.Authorization==="Bearer "+DEV_SMOKE&&seen[0].opts.headers["X-INCIRA-SYNC"]==="1"&&(seen[0].opts.method||"GET")==="GET","device-only sync sends one read-only GET with the device key");
  ok(/لا توجد طلبات جديدة/.test($("toast").textContent),"device-only sync completes");
  w.localStorage.removeItem("p3dcalc_pro_device_v1");
  if(!$("sheet").hidden)$("sheetX").click();
}
// V8.7: «الوارد» — website orders arrive with price, type and reference; a 3D request opens the calculator
// linked to the same reference; #order/<ref> opens that order's card. fetch is mocked (synthetic rows only).
{
  const RO_SMOKE=["SMOKE","READ","KEY","0000000000000000000000"].join("-");
  const inboxRows=[
    {id:"aaaaaaaa-1111-4111-8111-111111111111",name:"زبونة تنسيق",phone:"0501111111",service:"تنسيق مناسبة",occasion:"مولود",delivery:"2030-03-01",emirate:"العين",quantity:"",details:"تفاصيل",status:"new",meta:{v:1,kind:"coordination",package:"coord-2",packageLabel:"الباقة الثانية",price:550,currency:"AED",eventDate:"2030-03-01",emirate:"العين",area:"الجيمي",venueAddress:"قاعة الورد"}},
    {id:"bbbbbbbb-2222-4222-8222-222222222222",name:"زبون طباعة",phone:"0502222222",service:"طباعة ثلاثية الأبعاد",occasion:"",delivery:"",emirate:"دبي",quantity:"24",details:"تفاصيل",status:"new",meta:{v:1,kind:"print3d",quantity:24,emirate:"دبي",area:"البرشاء",address:"شارع 1"}}
  ];
  w.fetch=async()=>({ok:true,status:200,json:async()=>({ok:true,scope:"inbox:read",requests:inboxRows,nextCursor:null})});
  $("inboxAll").click();d.querySelector('#sheetBody [data-inbox-sync]').click();
  d.querySelector('#sheetBody [data-sync-token]').value=RO_SMOKE;
  ok(!!d.querySelector('#sheetBody [data-sync-remember]')&&!d.querySelector('#sheetBody [data-sync-remember]').checked,"remember-key option exists and is off by default");
  d.querySelector('#sheetBody [data-sync-remember]').checked=true;
  d.querySelector('#sheetBody [data-sync-now]').click();
  await new Promise(r=>setTimeout(r,60));
  nav("home");await new Promise(r=>setTimeout(r,50));
  ok(!$("inboxCard").hidden&&$("inboxCount").textContent==="2","inbox card shows 2 new website orders");
  ok(/550/.test($("inboxList").textContent)&&/بانتظار التسعير/.test($("inboxList").textContent),"package price arrives; the 3D request waits for pricing");
  ok(w.localStorage.getItem("p3dcalc_websync_remember_v1:"+encodeURIComponent(pro().cur))===RO_SMOKE,"remembered key stored only under its own key when ticked");
  w.location.hash="order/aaaaaaaa-1111-4111-8111-111111111111";await new Promise(r=>setTimeout(r,80)); // native hashchange only, as in a browser
  ok($("sheetTitle").textContent==="تسعير طلب الموقع"&&d.querySelector('#sheetBody [data-price]').value==="550"&&/زبونة تنسيق/.test($("sheetBody").textContent)&&/aaaaaaaa/.test($("sheetBody").textContent),"#order/<ref> opens that order's card with the price filled in");
  // V8.7.5: the pricing sheet shows the required deposit only; no received-amount field.
  ok(!d.querySelector('#sheetBody [data-paid]')&&/العربون المطلوب \(50%\): 275\.00/.test(d.querySelector('#sheetBody [data-dep-req]').textContent),"pricing sheet shows the 50% deposit due (275.00) and has no received-amount field");
  { const pr=d.querySelector('#sheetBody [data-price]');pr.value="600";pr.dispatchEvent(new w.Event("input",{bubbles:true})); }
  ok(/300\.00/.test(d.querySelector('#sheetBody [data-dep-req]').textContent),"the deposit due follows the price as it is typed (600 -> 300.00)");
  if(!$("sheet").hidden)$("sheetX").click();
  const printRow=[...d.querySelectorAll('#inboxList [data-inbox]')].find(b=>/زبون طباعة/.test(b.textContent));
  printRow.click();
  ok(!!d.querySelector('#sheetBody [data-web-print]'),"3D request offers pricing in the calculator");
  d.querySelector('#sheetBody [data-web-print]').click();await new Promise(r=>setTimeout(r,50));
  ok(!$("v-calc").hidden&&$("jobName").value==="زبون طباعة","calculator opens with the customer filled in");
  type(d.querySelector('.part [data-k="w"]'),"30");
  $("save").click();
  const linked=jobs().find(j=>j.webId==="bbbbbbbb-2222-4222-8222-222222222222");
  ok(!!linked,"the saved print order carries the website reference");
  nav("home");await new Promise(r=>setTimeout(r,50));
  ok($("inboxCount").textContent==="1"&&!/زبون طباعة/.test($("inboxList").textContent),"the converted 3D request leaves the inbox");
  // V8.7.5: saving the quote records no received amount; the order waits at the deposit stage.
  w.location.hash="order/aaaaaaaa-1111-4111-8111-111111111111";await new Promise(r=>setTimeout(r,80));
  { const c=d.querySelector('#sheetBody [data-cost]');c.value="200";c.dispatchEvent(new w.Event("input",{bubbles:true})); }
  d.querySelector('#sheetBody [data-save-quote]').click();await new Promise(r=>setTimeout(r,30));
  { const q=(pro().serviceDrafts||[]).find(x=>x.webId==="aaaaaaaa-1111-4111-8111-111111111111"||x.id==="aaaaaaaa-1111-4111-8111-111111111111");
    ok(!!q&&q.status==="quoted"&&Number(q.price)===550&&Number(q.paid||0)===0,"saved quote: price 550, received amount stays 0 until the customer pays"); }
  // V8.7.6: the owner deletes a test order that has no invoice or receipt; the sync never brings it back.
  {
    const AREF="aaaaaaaa-1111-4111-8111-111111111111";
    const qRec=()=>(pro().serviceDrafts||[]).find(x=>x.webId===AREF||x.id===AREF);
    const delBtn=d.querySelector('#sheetBody [data-svc-del="'+qRec().id+'"]');
    ok(!!delBtn&&/حذف طلب تجربة/.test(delBtn.textContent),"a test order with no invoice or receipt offers «حذف طلب تجربة» to the owner");
    delBtn.click();
    ok($("sheetTitle").textContent==="حذف طلب تجربة"&&/نهائي وما ينرد/.test($("sheetBody").textContent),"delete asks first and says it is permanent");
    d.querySelector('#sheetBody [data-svc-del-no]').click();
    ok(!!qRec()&&$("sheetTitle").textContent==="مسودات وطلبات الخدمات","«رجوع» keeps the order");
    d.querySelector('#sheetBody [data-svc-del="'+qRec().id+'"]').click();
    d.querySelector('#sheetBody [data-svc-del-yes]').click();await new Promise(r=>setTimeout(r,30));
    ok(!qRec(),"«حذف نهائي» removes the order");
    const cfgRaw=w.localStorage.getItem("p3dcalc_websync_v1:"+encodeURIComponent(pro().cur))||"";
    ok(cfgRaw.includes(AREF),"the deleted order's reference is kept so the sync skips it");
    if(!$("sheet").hidden)$("sheetX").click();
    $("inboxAll").click();d.querySelector('#sheetBody [data-inbox-sync]').click();
    d.querySelector('#sheetBody [data-sync-token]').value=RO_SMOKE;
    d.querySelector('#sheetBody [data-sync-now]').click();await new Promise(r=>setTimeout(r,60));
    ok(!qRec(),"a new sync does not bring the deleted order back");
  }
  if(!$("sheet").hidden)$("sheetX").click();
  w.localStorage.removeItem("p3dcalc_websync_remember_v1:"+encodeURIComponent(pro().cur));
}
// V8.7.1: turning on new-order notifications registers this device with the read-only key (stubs only).
{
  const calls=[];
  w.fetch=async(url,o={})=>{calls.push({url,method:o.method||"GET",auth:(o.headers||{}).Authorization,body:o.body?JSON.parse(o.body):null});
    if(url.endsWith("/admin/push-key"))return {ok:true,status:200,json:async()=>({ok:true,key:"BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"})};
    return {ok:true,status:200,json:async()=>({ok:true})}};
  const sub={endpoint:"https://web.push.apple.com/QSmoke",toJSON(){return {endpoint:this.endpoint,keys:{p256dh:"P".repeat(87),auth:"A".repeat(22)}}},unsubscribe:async()=>true};
  let subscribed=null;
  const reg={pushManager:{getSubscription:async()=>subscribed,subscribe:async()=>{subscribed=sub;return sub}}};
  Object.defineProperty(w.navigator,"serviceWorker",{configurable:true,value:{ready:Promise.resolve(reg),addEventListener(){},register:async()=>reg}});
  Object.defineProperty(w.navigator,"standalone",{configurable:true,value:true});
  w.PushManager=function(){};w.Notification={requestPermission:async()=>"granted"};
  nav("orders");await new Promise(r=>setTimeout(r,50));nav("home");await new Promise(r=>setTimeout(r,50));
  ok(!$("inboxPush").hidden&&$("inboxPush").textContent==="تفعيل الإشعارات","notification button shows when push is supported");
  $("inboxPush").click();await new Promise(r=>setTimeout(r,80));
  const sc=calls.find(c=>c.url.endsWith("/admin/push-subscribe"));
  ok(calls.some(c=>c.url.endsWith("/admin/push-key")&&c.auth&&c.auth.startsWith("Bearer "))&&sc&&sc.method==="POST"&&sc.body.endpoint==="https://web.push.apple.com/QSmoke"&&sc.body.p256dh.length===87,"device registered with the read-only key");
  ok($("inboxPush").textContent==="إيقاف الإشعارات","button switches to turn off");
  $("inboxPush").click();await new Promise(r=>setTimeout(r,80));
  ok(calls.some(c=>c.url.endsWith("/admin/push-subscribe")&&c.body&&c.body.remove===true)&&$("inboxPush").textContent==="تفعيل الإشعارات","turning off removes the device");
}
// V8.7.6: an order with an invoice cannot be deleted, only cancelled with a reason.
{
  nav("orders");await new Promise(r=>setTimeout(r,50));
  $("svcDraftsBtn").click();
  d.querySelector('#sheetBody [data-summary-service="'+savedSvc.id+'"]').click();
  const invBtn=d.querySelector('#sheetBody [data-svc-inv]');if(invBtn)invBtn.click();
  await new Promise(r=>setTimeout(r,30));
  if(!$("sheet").hidden)$("sheetX").click();
  $("svcDraftsBtn").click();
  ok(!d.querySelector('#sheetBody [data-svc-del="'+savedSvc.id+'"]')&&!!d.querySelector('#sheetBody [data-svc-cancel="'+savedSvc.id+'"]'),"an order with an invoice offers cancel only, never delete");
  d.querySelector('#sheetBody [data-svc-cancel="'+savedSvc.id+'"]').click();
  d.querySelector('#sheetBody [data-svc-cancel-yes]').click();
  ok(svcNow().workflowStage!=="cancelled"&&!d.querySelector('#sheetBody [data-form-err]').hidden,"cancel without a reason is refused");
  d.querySelector('#sheetBody [data-svc-cancel-why]').value="طلب تجربة";
  d.querySelector('#sheetBody [data-svc-cancel-yes]').click();
  ok(svcNow().workflowStage==="cancelled"&&svcNow().cancelReason==="طلب تجربة"&&!!svcNow(),"cancel with a reason keeps the order, marked cancelled");
  if(!$("sheet").hidden)$("sheetX").click();
}
// ideas tab (V8.9.0): signed out, the tab explains that ideas sync through
// «أجهزتي» instead of forking a device-only copy; the borrow button exists.
nav("ideas");
ok(!$("v-ideas").hidden,"ideas view opens");
ok($("ideasBox").textContent.includes("أجهزتي"),"ideas tab explains «أجهزتي» sign-in when signed out");
ok(!!$("ideasSignIn"),"ideas sign-in button renders");
ok(!!$("fromIdea"),"calculator has the borrow-from-ideas button");
ok(!w.localStorage.getItem("p3dcalc_ideas_cache_v1"),"no ideas cache is written while signed out");
nav("home");
// ChatGPT F03 on #60: the real home «backup now» button. The owner's backup
// carries the ideas; another profile's backup never does.
{
  const blobs=[];const realURL=w.URL.createObjectURL;
  w.URL.createObjectURL=b=>{blobs.push(b);return "blob:x"};
  w.localStorage.setItem("p3dcalc_ideas_cache_v1",JSON.stringify({ideas:[{id:"srv0000000000001",name:"فكرة سرية",stage:"idea",material:"",note:"",version:1,lastCalc:{cost:9,price:20,at:"2026-12-26"}}],dirty:[],deleted:[],restore:[]}));
  const lastBackup=async()=>{await new Promise(r=>setTimeout(r,30));const b=blobs.at(-1);if(!b)return null;const t=await new Promise(r=>{const fr=new w.FileReader();fr.onload=()=>r(fr.result);fr.readAsText(b)});return JSON.parse(t)};
  $("backupNow").click();
  let bk=await lastBackup();
  ok(bk&&Array.isArray(bk.ideas)&&bk.ideas[0].name==="فكرة سرية","owner backup from the home button carries the ideas");
  $("userPill").click();[...d.querySelectorAll("#sheetBody button[data-uid]")][1].click();
  ok(d.body.dataset.role==="production","switched to production for the backup check");
  const before=blobs.length;
  $("backupNow").click();
  await new Promise(r=>setTimeout(r,30));
  ok(blobs.length===before&&$("backupCard").hidden,"production cannot export a full backup or private records even by invoking the hidden button");
  $("userPill").click();[...d.querySelectorAll("#sheetBody button[data-uid]")][0].click();
  ok(d.body.dataset.role==="owner","back to owner after the backup check");
  w.localStorage.removeItem("p3dcalc_ideas_cache_v1");
  w.URL.createObjectURL=realURL;
}
// English pass on a fresh page with the same storage
const store={};for(let i=0;i<w.localStorage.length;i++){const k=w.localStorage.key(i);store[k]=w.localStorage.getItem(k)}
store.p3dcalc_lang_v1="en";
const dom2=new JSDOM(html,{url:"https://talalalshamsi.github.io/print3d-calc/#orders",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w2){w2.scrollTo=()=>{};w2.matchMedia=()=>({matches:false,addEventListener(){}});w2.HTMLCanvasElement.prototype.getContext=()=>null;w2.TextEncoder=TextEncoder;w2.document.fonts={load:async()=>[]};w2.URL.createObjectURL=()=>"blob:qa";w2.URL.revokeObjectURL=()=>{};for(const k in store)w2.localStorage.setItem(k,store[k])}});
const w2=dom2.window,d2=w2.document;
ok(d2.documentElement.dir==="ltr"&&d2.documentElement.lang==="en","English switches to LTR");
ok(d2.querySelector('.tabbar [data-v="orders"]').textContent.includes("Orders"),"tab bar in English");
const st=d2.querySelector("#saved select.st");ok(st&&[...st.options].some(o=>o.textContent==="In production"),"dynamic status list in English");
d2.querySelector('#fChips [data-f="all"]').click();
ok(!/[\u0600-\u06FF]/.test(d2.querySelector("#fChips").textContent),"filter chips fully English after re-render");
ok(d2.querySelector("#saved").textContent.includes("Synthetic smoke"),"user data unchanged");
// Print inbox: real view with a synthetic, read-only API and ledger response.
w.__printTestEval(`jobs=[{...jobs[0],id:"print-order",name:"Synthetic print order",st:"confirmed",hist:[],R:{...jobs[0].R},d:{...jobs[0].d,parts:[{...jobs[0].d.parts[0],w:"30",qty:1,spool:"s1"}]}}];
spools=[{id:"s1",mat:"PLA",left:100,size:1000}];
setProDeviceToken("pd1."+ "a".repeat(16)+"."+ "b".repeat(43));
ledger=LG.emptyState();ledger.on=true;ledgerSecondary=false;ledgerStoreFailed=false;
ledger.ver.job={"print-order":1};ledger.ver.spool={s1:1};
ledger.sh.job={"print-order":LG.hashOf(jobs[0])};ledger.sh.spool={s1:LG.hashOf(spools[0])};
for(const op of LG.diff(ledger,ledgerCols).ops){if(op.op==="put"){(ledger.ver[op.kind]??={})[op.id]=1;(ledger.sh[op.kind]??={})[op.id]=LG.hashOf(op.data)}}
window.printCalls=[];window.printApplied=false;ledgerSync=async()=>({ok:true});
proDeviceCall=async(path,o)=>{window.printCalls.push({path,body:o.body});
if(path.endsWith("/apply")){window.printApplied=true;return {ok:true,data:{grams:30}}}
return {ok:true,data:{enabled:true,jobs:[{id:"test-print",snapshotHash:"a".repeat(64),filename:"<img src=x onerror=alert(1)>",ended:1798480800,grams:30,applied:window.printApplied,orderId:"print-order"}]}}};`);
const pause=()=>new Promise(r=>setTimeout(r,30));
nav("home");ok(! $("printInboxCard").hidden,"owner sees print inbox");
$("printInboxOpen").click();await pause();
ok(!!d.querySelector("[data-print-row]")&&!d.querySelector("[data-print-row] img"),"inbox renders filename as text (not markup)");
d.querySelector("[data-print-apply]").click();await pause();
ok(!w.printCalls.some(x=>x.path.endsWith("/apply")),"no debit without manually selecting an order");
d.querySelector("[data-print-order]").value="print-order";
d.querySelector("[data-print-apply]").click();await pause();
const printPost=w.printCalls.find(x=>x.path.endsWith("/apply"));
ok(printPost&&printPost.body.orderId==="print-order"&&printPost.body.spoolId==="s1"&&printPost.body.snapshotHash==="a".repeat(64),"one owner confirmation sends exact job, spool and snapshot");
ok(w.printCalls.filter(x=>x.path.endsWith("/apply")).length===1&&w.__printTestEval("spools[0].left")===100,"one server apply; no direct local deduction");
ok(d.querySelector("[data-print-row]").textContent.includes("تم الربط والخصم"),"applied print displays without another apply button");
// 8.12.5: an old #label= link fills nothing; label text comes in through the sheet.
if(!$("sheet").hidden)$("sheetX").click();
const spoolsBefore=w.__printTestEval("spools.length");
w.location.hash="label="+encodeURIComponent("Product Name Hyper ABS\nColor White\n1.0kg");await pause();
ok($("sheet").hidden&&w.location.hash==="#stock","#label= link opens no sheet and is cleared from the address");
ok(w.__printTestEval("spools.length")===spoolsBefore,"#label= link adds nothing");
$("buyBtn").click();
const sb=q=>d.querySelector("#sheetBody "+q);
type(sb('[data-o="spoolText"]'),"Product Name Hyper ABS\nColor White\nDiameter 1.75mm\nN.W. 1.0kg\nPrint Temp 230-270°C\nHyper-ABS5C526500239\nMADE IN CHINA");await new Promise(r=>setTimeout(r,450));
ok(sb('[name="mat"]').value==="ABS"&&sb('[name="size"]').value==="1000"&&sb('[name="color"]').value==="White"&&sb('[name="brand"]').value==="Creality","scanned/pasted label text fills material, weight, colour and brand (9.0.5)");
ok(d.querySelectorAll("#sheetBody .in.filled").length===4,"filled fields are highlighted");
ok(/Creality/.test(sb('[data-o="spoolHint"]').textContent)&&/1\.75/.test(sb('[data-o="spoolHint"]').textContent),"brand and diameter shown in the hint");
ok(w.__printTestEval("spools.length")===spoolsBefore,"nothing added to stock without the add button");
type(sb('[name="color"]'),"أبيض حليبي");
type(sb('[data-o="spoolText"]'),"PLA 750g Black");await new Promise(r=>setTimeout(r,450));
ok(sb('[name="color"]').value==="أبيض حليبي","hand-edited colour is kept when new text arrives");
ok(sb('[name="mat"]').value==="PLA"&&sb('[name="size"]').value==="750","typed/scanned text fills untouched fields by itself");
type(sb('[data-o="spoolText"]'),"<img src=x onerror=window.__xss=1> PLA");await new Promise(r=>setTimeout(r,450));
ok(!w.__xss&&!d.querySelector("#sheetBody img[src='x']"),"label text is never rendered as markup");
sb('[data-o="ok"]').click();await pause();
ok(w.__printTestEval("spools.length")===spoolsBefore,"partial scan cannot save implicit weight");
type(sb('[name="size"]'),"750");
sb('[data-o="ok"]').click();await pause();
ok(w.__printTestEval("spools.length")===spoolsBefore+1,"add button adds one spool");
// 8.12.6: an old link does not close an open sheet; weight alone rescales the price.
$("buyBtn").click();
sb('[name="mat"]').value="PLA";sb('[name="mat"]').dispatchEvent(new w.Event("change",{bubbles:true}));
const plaKg=w.__printTestEval('matByName("PLA").p');
type(sb('[name="color"]'),"لون كتبته بيدي");
w.location.hash="label=PETG";await pause();
ok(!$("sheet").hidden&&sb('[name="color"]').value==="لون كتبته بيدي","old link keeps the open sheet and the hand-typed field");
ok(!/label=/.test(w.location.hash),"old link cleared from the address with the sheet open");
type(sb('[data-o="spoolText"]'),"Net weight: 500g");await new Promise(r=>setTimeout(r,450));
ok(sb('[name="size"]').value==="500"&&Math.abs(Number(sb('[name="price"]').value)-Math.round(plaKg/2))<=1,"500 g without material: price "+sb('[name="price"]').value+" = half of "+plaKg+"/kg");
type(sb('[name="price"]'),"33");type(sb('[data-o="spoolText"]'),"Net weight: 250g");await new Promise(r=>setTimeout(r,450));
ok(sb('[name="size"]').value==="250"&&sb('[name="price"]').value==="33","hand-typed price is kept when the weight changes");
$("sheetX").click();
ok(!!$("buyPasteBtn"),"stock screen has «لصق ملصق بكرة»");
console.log(errors.length?"\n"+errors.join("\n"):"\nALL OK");
process.exit(errors.length?1:0);
})().catch(e=>{console.error(e);process.exit(1)});

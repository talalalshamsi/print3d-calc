"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const PRO=require("../pro.js");
const app=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const code=app.slice(app.indexOf("// Smart WhatsApp is manual only."),app.indexOf("// V8.9.0: stage key"));
const web=(extra={})=>({id:"local-1",webId:"synthetic-web-id",name:"عميل تجريبي",phone:"+971500000000",user:"u1",status:"web-pending",price:200,paid:0,...extra});
const ORD_LABEL=vm.runInNewContext("("+app.match(/const ordLabel=(r=>[^;]+);/)[1]+")");
const job=(extra={})=>({id:"job-1",name:"Test client",phone:"0500000000",st:"new",paid:0,R:{total:200},...extra});
test("internal log key stable across conversion, rename, backup, and order stage",()=>{
 const a=web(),ref=PRO.smartWARef(a);
 assert.match(ref,/^INC-(?:[A-F0-9]{4}-){3}[A-F0-9]{4}$/);
 assert.equal(PRO.smartWARef(job({webId:a.webId})),ref);
 assert.equal(PRO.smartWARef(JSON.parse(JSON.stringify({...a,name:"changed",workflowStage:"design"}))),ref);
 assert.notEqual(PRO.smartWARef(web({webId:"another"})),ref);
 assert.notEqual(PRO.smartWARef(job()),ref);
 assert.equal(PRO.smartWARef({}),"");
});
test("phone validation keeps international-only website policy and accepts UAE local print numbers",()=>{
 for(const input of ["+971 50 000 0000","00971500000000","+٩٧١٥٠٠٠٠٠٠٠٠","+۹۷۱۵۰۰۰۰۰۰۰۰"])assert.equal(PRO.smartWAPhone(input,true),"971500000000");
 for(const input of ["0500000000","500000000","971500000000"])assert.equal(PRO.smartWAPhone(input),"971500000000");
 for(const input of ["0500000000","971500000000","","+0000000000","+12345","+971x500000000","https://wa.me/971500000000","+971500000000123456"])assert.equal(PRO.smartWAPhone(input,true),null);
 assert.equal(PRO.smartWAPhone("1234567890"),null);
});
test("all supported service and print stages have bilingual distinct messages",()=>{
 for(const stage of Object.keys(PRO.SERVICE_STAGES)){
  const opts=PRO.smartWAOptions(web({workflowStage:stage}),"service");
  assert.equal(opts.length,1,stage);
  for(const lang of ["ar","en"]){const text=PRO.smartWAText({name:"Test",ref:"INC-101",stage:opts[0],lang});assert.match(text,/INC-101/);assert.match(text,/INCIRA/);assert.equal(text.includes("synthetic-web-id"),false)}
 }
 for(const st of Object.keys(PRO.STATUS))assert.equal(PRO.smartWAOptions(job({st}),"job").length,1,st);
 const ready=PRO.smartWAText({name:"Test",ref:"INC-101",stage:"ready",lang:"en"});
 assert.match(ready,/ready/);assert.doesNotMatch(ready,/printed|deposit received/i);
 assert.match(PRO.smartWAText({name:"Test",ref:"INC-101",stage:"ready",lang:"ar"}),/جاهز/);
});
test("deposit confirmation requires recorded receipt and payment threshold; not just approval or financial restriction",()=>{
 const a=web({status:"confirmed",workflowStage:"confirmed",paid:100});
 assert.ok(PRO.smartWAOptions(a,"service",{receiptTotal:100,canViewPayment:true}).includes("depositReceived"));
 for(const [paid,receipts,permission] of [[99,100,true],[100,99,true],[100,100,false],[0,0,true]])
  assert.ok(!PRO.smartWAOptions({...a,paid},"service",{receiptTotal:receipts,canViewPayment:permission}).includes("depositReceived"));
 assert.ok(!PRO.smartWAOptions({...a,workflowStage:"cancelled"},"service",{receiptTotal:100,canViewPayment:true}).includes("depositReceived"));
});
test("approval template offered only when latest design preview is pending",()=>{
 const a=web({status:"confirmed",workflowStage:"design",previews:[{approved:false}]});
 assert.deepEqual(PRO.smartWAOptions(a,"service"),["design","preview"]);
 assert.deepEqual(PRO.smartWAOptions({...a,previews:[{approved:false},{approved:true}]},"service"),["design"]);
});
test("message sanitizes control characters, no fabricated invoice URL or payment data",()=>{
 const t=PRO.smartWAText({name:"Test\n\u202eName",ref:"INC-101",stage:"received",invoiceNo:"INV-001",lang:"en"});
 assert.match(t,/Hello Test  Name/);assert.match(t,/Invoice: INV-001/);assert.doesNotMatch(t,/https?:\/\/|IBAN|\u202e/);
 const u=PRO.smartWAUrl("971500000000",t);assert.equal(new URL(u).searchParams.get("text"),t);
 for(const bad of ["", "  ","x".repeat(1501),"\ud800"])assert.equal(PRO.smartWAUrl("971500000000",bad),null);
 assert.equal(PRO.smartWAUrl("","ok"),null);
});
function harness({records=[web()],jobs=[],role="owner",store=new Map(),blocked=false,failWrite=false,invoice=null,receipt=0}={}){
 const opened=[],toasts=[];
 const el=()=>({value:"",checked:false,hidden:false,disabled:false,style:{},innerHTML:"",textContent:""});
 const elements=new Map(),body={querySelector(s){if(!elements.has(s))elements.set(s,el());return elements.get(s)}};
 body.querySelector("[data-wa-lang]").value="ar";
 const c=vm.createContext({PRO,ordLabel:ORD_LABEL,pro:{cur:"u1",serviceDrafts:records},jobs,storageBlocked:blocked,curRole:()=>role,roleBlocksView:()=>role==="production"||role==="finance",
  activeInv:()=>invoice,activeSvcInv:()=>invoice,rcpSum:()=>receipt,svcRcpSum:()=>receipt,
  esc:String,toast:s=>toasts.push(s),localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem(k,v){if(failWrite)throw Error("quota");store.set(k,v)}},
  document:{createElement(){return {click(){opened.push({url:this.href,rel:this.rel,target:this.target})}}}},
  sheet(t,h,m){if(m)m(body)}});
 vm.runInContext(code,c);
 return {c,body,store,opened,toasts,q:s=>body.querySelector(s)};
}
test("actual composer: no network until explicit click, editable preview, safe launch, local confirmation and repeat guard",()=>{
 const h=harness({records:[web({ordNo:105})]});h.c.openSmartWA("service","local-1");
 assert.equal(h.opened.length,0);assert.equal(h.store.size,0);
 const lang=h.q("[data-wa-lang]"),msg=h.q("[data-stage-message]"),send=h.q("[data-stage-send]"),confirm=h.q("[data-wa-confirm]");
 lang.value="en";lang.onchange();assert.match(msg.value,/Order number: INC-105/);
 msg.value+="\nEdited";
 send.onclick();assert.equal(h.opened.length,1);assert.equal(new URL(h.opened[0].url).searchParams.get("text"),msg.value);
 assert.equal(h.opened[0].rel,"noopener noreferrer");
 let r=h.c.smartWARead("u1")[0];assert.equal(r.status,"opened");assert.equal(r.count,1);
 assert.equal(confirm.disabled,false);
 confirm.onclick();r=h.c.smartWARead("u1")[0];assert.equal(r.status,"confirmed");
 assert.equal(confirm.disabled,true);
 send.onclick();assert.equal(h.opened.length,1);
 h.q("[data-wa-repeat]").checked=true;send.onclick();assert.equal(h.opened.length,2);
 assert.equal(h.c.smartWARead("u1")[0].count,2);
 const persisted=[...h.store.values()].join("");assert.doesNotMatch(persisted,/Test|عميل|971500|Edited|synthetic-web-id/);
});
test("history survives refresh, manual confirmation is never inferred and duplicate remains blocked",()=>{
 const h=harness();h.c.openSmartWA("service","local-1");h.q("[data-stage-send]").onclick();
 const next=harness({store:h.store});next.c.openSmartWA("service","local-1");
 assert.equal(next.q("[data-wa-confirm]").disabled,false);
 next.q("[data-stage-send]").onclick();assert.equal(next.opened.length,0);
 next.q("[data-wa-confirm]").onclick();assert.equal(next.c.smartWARead("u1")[0].status,"confirmed");
 assert.equal(next.c.smartWARead("u2").length,0);
});
test("changed number, stage, user or revoked permission prevents stale launch",()=>{
 for(const mutate of [h=>h.c.pro.serviceDrafts[0].phone="+971511111111",h=>h.c.pro.serviceDrafts[0].workflowStage="review",h=>h.c.pro.cur="u2",h=>h.c.storageBlocked=true,h=>h.c.pro.serviceDrafts=[]]){
  const h=harness();h.c.openSmartWA("service","local-1");mutate(h);
  h.q("[data-stage-send]").onclick();assert.equal(h.opened.length,0);assert.equal(h.store.size,0);
 }
});
test("storage failure or corrupt history prevents opening without recording",()=>{
 const h=harness({failWrite:true});h.c.openSmartWA("service","local-1");h.q("[data-stage-send]").onclick();assert.equal(h.opened.length,0);
 const c=harness();c.store.set(c.c.smartWAHistoryKey("u1"),"bad json");c.c.openSmartWA("service","local-1");
 assert.equal(c.q("[data-stage-send]").disabled,true);c.q("[data-stage-send]").onclick();assert.equal(c.opened.length,0);
});
test("financial data not exposed to orders role and converted service not reopened",()=>{
 const h=harness({role:"orders",records:[web({status:"confirmed",paid:100})],receipt:100,invoice:{no:"INV-SECRET"}});
 assert.equal(h.c.smartWAContext("service","local-1","u1").invoiceNo,"");
 assert.ok(!h.c.smartWAContext("service","local-1","u1").options.includes("depositReceived"));
 const c=harness({records:[web()],jobs:[job({webId:"synthetic-web-id"})]});
 assert.equal(c.c.smartWAContext("service","local-1","u1"),null);
 assert.equal(c.c.smartWAContext("job","job-1","u1").ref,PRO.smartWARef(web()));
});
test("pricing keeps inline preview instead of navigating away; search uses the server order number",()=>{
 assert.match(app,/webWhatsAppHtml\(record,"تواصل واتساب"\).*data-wa-inline hidden/);
 assert.match(app,/inlineSmartWA\(body,id\)/);
 assert.match(app,/x\.name,x\.phone,x\.webId,x\.id,ordLabel\(x\),x\.ordNo\|\|""/);
 assert.match(app,/q===ordLabel\(j\)\.toLowerCase\(\)/);
});
/* Talal, 31 Dec 2026: «#80 على رقم السيرفر» — the customer only ever sees
   the server's number (INC-101); the internal hash key never leaves the device. */
test("server number only: messages carry INC-101 style numbers, never the internal key; no number yet means no number line",()=>{
 for(const lang of ["ar","en"]){
  const none=PRO.smartWAText({name:"Test",ref:"",stage:"received",lang});
  assert.doesNotMatch(none,/INC-|Order number|رقم طلبك/);
  const hash=PRO.smartWAText({name:"Test",ref:PRO.smartWARef(web()),stage:"received",lang});
  assert.doesNotMatch(hash,/INC-|Order number|رقم طلبك/,"the internal key is refused as a number");
  assert.doesNotMatch(PRO.smartWAText({name:"Test",ref:"INC-TEST",stage:"received",lang}),/INC-TEST/);
  assert.match(PRO.smartWAText({name:"Test",ref:"INC-1234",stage:"received",lang}),/INC-1234/);
 }
 const h=harness();h.c.openSmartWA("service","local-1");
 const msg=h.q("[data-stage-message]");
 assert.doesNotMatch(msg.value,/INC-|رقم طلبك/,"a website order with no server number yet");
 h.q("[data-stage-send]").onclick();assert.equal(h.opened.length,1);
 assert.doesNotMatch(new URL(h.opened[0].url).searchParams.get("text"),/INC-/);
 const j=harness({records:[],jobs:[job({st:"confirmed",ordNo:131})]});j.c.openSmartWA("job","job-1");
 assert.match(j.q("[data-stage-message]").value,/رقم طلبك: INC-131/);
 assert.equal(j.c.smartWAContext("job","job-1","u1").label,"INC-131");
});
test("no surface shows the internal key; server number displays are kept",()=>{
 const uses=(app.match(/PRO\.smartWARef\(/g)||[]).length;
 assert.equal(uses,2,"only the log key and the log storage key use it");
 assert.match(app,/const ref=PRO\.smartWARef\(order\)/);
 assert.match(app,/function smartWAHistoryKey\(profile\)\{return "incira-smart-wa-v1:"\+PRO\.smartWARef/);
 assert.match(app,/ref:initial\.label/);
 assert.match(app,/ref:ordLabel\(record\)\|\|\(record\.webId\|\|record\.id\)/,"payment text keeps main's INC number path");
});

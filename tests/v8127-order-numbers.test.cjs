"use strict";
// V8.12.7 — order numbers «INC-101» (Talal, 31 Dec 2026: the hex order
// reference «ما يصير»). The server assigns one shared sequence to
// confirmed service orders and print jobs; the app stamps the number
// from the push answer onto its copy, displays it on cards, details,
// WhatsApp texts and search, and prints it as a reference line on
// invoices and receipts — whose own numbers stay primary and unchanged.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const L=require("../ledger-core.js");
const PRO=require("../pro.js");

/* ---------- A. ledger-core: the push answer stamps the number ---------- */
const clone=x=>JSON.parse(JSON.stringify(x));
function device(data={}){
  const d={jobs:[],svc:[],spools:[],acc:[],log:[],shop:[],cust:{},...clone(data)};
  const cols={get:k=>({job:d.jobs,svc:d.svc,spool:d.spools,acc:d.acc,stock:d.log,shop:d.shop,cust:d.cust})[k]};
  const s=L.emptyState();s.on=true;L.ensureClient(s);
  return {d,cols,s};
}
const job=(id,extra={})=>({id,name:"طلب "+id,st:"confirmed",paid:0,R:{total:10,totalCost:3,q:1,w:40,h:2,cur:"درهم",mat:"PLA",adj:[],bd:[],items:[{name:"قطعة",mat:"PLA",q:1,w:40,h:2}]},d:{parts:[]},date:"2026-12-31",due:"",phone:"",hist:[],ded:[],...extra});
const svc=(id,extra={})=>({id,status:"confirmed",name:"خدمة "+id,type:"invite",user:"u1",price:100,paid:0,cost:10,fields:[],...extra});
function pushOne(dev,op,res){
  L.markSent(dev.s,[op]);
  return L.applyResult(dev.s,dev.cols,op,res);
}
const okRes=(op,extra={})=>({status:"ok",record:{kind:op.kind,id:op.id,version:(op.baseVersion||0)+1,deleted:false,opId:op.opId},...extra});

test("a push answer with ordNo stamps the job; the stamp then syncs as an ordinary field",()=>{
  const dev=device({jobs:[job("a1")]});
  const {ops}=L.diff(dev.s,dev.cols);assert.equal(ops.length,1);
  const out=pushOne(dev,ops[0],okRes(ops[0],{ordNo:101}));
  assert.equal(dev.d.jobs[0].ordNo,101);
  assert.equal(out.changed,true,"the stamp is a change the driver must save");
  const again=L.diff(dev.s,dev.cols).ops.filter(o=>o.kind==="job"&&o.id==="a1");
  assert.equal(again.length,1,"the stamped copy goes up once more");
  assert.equal(again[0].data.ordNo,101,"carrying the number as an ordinary field");
  const out2=pushOne(dev,again[0],okRes(again[0],{ordNo:101}));
  assert.equal(out2.changed,false,"the same number again is not a change");
  assert.equal(L.diff(dev.s,dev.cols).ops.length,0,"and then the record is settled");
});

test("a push answer with ordNo stamps a service order the same way",()=>{
  const dev=device({svc:[svc("s1")]});
  const {ops}=L.diff(dev.s,dev.cols);assert.equal(ops.length,1);
  pushOne(dev,ops[0],okRes(ops[0],{ordNo:102}));
  assert.equal(dev.d.svc[0].ordNo,102);
});

test("no ordNo in the answer, a bogus ordNo, or another kind: nothing is stamped",()=>{
  const dev=device({jobs:[job("a1")],spools:[{id:"p1",mat:"PLA",color:"أسود",left:900,size:1000,empty:250,price:120}]});
  const ops=L.diff(dev.s,dev.cols).ops;
  const jobOp=ops.find(o=>o.kind==="job"),spoolOp=ops.find(o=>o.kind==="spool");
  const o1=pushOne(dev,jobOp,okRes(jobOp));assert.equal(dev.d.jobs[0].ordNo,undefined);assert.equal(o1.changed,false);
  const o2=pushOne(dev,spoolOp,okRes(spoolOp,{ordNo:101}));assert.equal(dev.d.spools[0].ordNo,undefined,"spools never carry an order number");assert.equal(o2.changed,false);
  const dev2=device({jobs:[job("b1")]});
  const op2=L.diff(dev2.s,dev2.cols).ops[0];
  pushOne(dev2,op2,okRes(op2,{ordNo:50}));assert.equal(dev2.d.jobs[0].ordNo,undefined,"numbers below the sequence start are refused");
});

test("a pulled record keeps the number the server stored in its data",()=>{
  const dev=device();
  const rec={kind:"svc",id:"s9",version:1,deleted:false,seq:1,opId:"opx",data:svc("s9",{ordNo:103})};
  const r=L.applyPull(dev.s,dev.cols,[rec]);
  assert.equal(dev.d.svc.length,1);assert.equal(dev.d.svc[0].ordNo,103);
  assert.equal(r.skipped,0,"a record carrying ordNo is not quarantined");
  const rec2={kind:"job",id:"j9",version:1,deleted:false,seq:2,opId:"opy",data:job("j9",{ordNo:104})};
  L.applyPull(dev.s,dev.cols,[rec2]);
  assert.equal(dev.d.jobs[0].ordNo,104);
});

/* ---------- B. invoices & receipts: reference line, own number first ---------- */
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const dStart=source.indexOf("const saveInvs=");
const dEnd=source.indexOf("function docWA",dStart);
assert.ok(dStart>=0&&dEnd>dStart,"invoices block found");
function docSetup(){
  let seq=0;
  const sandbox={
    invs:[],
    draft:{},
    jobs:[
      {id:"j1",name:"ميدالية",phone:"0501234567",due:"",paid:20,ordNo:107,R:{total:100,totalCost:30,q:1,w:50,h:2,cur:"AED",items:[{name:"ميدالية",mat:"PLA",q:1,w:50,h:2}]},d:{parts:[]}},
      {id:"j2",name:"تعليقة",phone:"",due:"",paid:0,R:{total:60,totalCost:10,q:1,w:20,h:1,cur:"AED",items:[{name:"تعليقة",mat:"PLA",q:1,w:20,h:1}]},d:{parts:[]}},
    ],
    pro:{cur:"u1",serviceDrafts:[
      {id:"svc1",user:"u1",type:"invite",name:"دعوة زفاف",phone:"0501234567",due:"",price:200,paid:50,cost:80,status:"confirmed",confirmedAt:1767225600000,ordNo:101,fields:[{label:"المناسبة",value:"زفاف"}]},
      {id:"svc2",user:"u1",type:"gift",name:"هدية",phone:"",due:"",price:90,paid:0,cost:5,status:"confirmed",confirmedAt:1767225600000,fields:[]},
    ]},
    S:{vat:0,invPrefix:"",trn:"",cur:"AED",shopName:"INCIRA",shopLine:""},
    K:{inv:"inv",pro:"pro",jobs:"jobs"},
    storageBlocked:false,
    clone:x=>JSON.parse(JSON.stringify(x)),
    uid:()=>"id"+(++seq),
    today:()=>"2026-12-31",
    num:(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def},
    fmt:(v,d=2)=>Number(v).toFixed(d),
    writeLS(){},persistEntries(){},
  };
  vm.createContext(sandbox);
  // ordLabel is defined with the services code in app.js; eval its real
  // definition too, since docText reaches it through docOrdRef.
  const ordDef=source.match(/const ordLabel=[^\n]*/);
  assert.ok(ordDef,"ordLabel definition found");
  vm.runInContext(ordDef[0]+"\n"+source.slice(dStart,dEnd),sandbox);
  return sandbox;
}

test("invoice for a numbered job shows the order reference; its own number is first and unchanged",()=>{
  const c=docSetup();
  const j=c.jobs.find(x=>x.id==="j1");
  const d=c.issueInv(j);
  assert.equal(d.no,"INV-0001","the invoice keeps its own number");
  assert.ok(!("ordNo" in d),"the document itself is not stamped — the reference is resolved at render");
  const text=c.docText(d);
  assert.ok(text.startsWith("فاتورة INV-0001"),"own number stays the headline: "+text.split("\n")[0]);
  assert.match(text,/مرجع الطلب: INC-107/);
});

test("invoice for an order with no number renders exactly as before",()=>{
  const c=docSetup();
  const d=c.issueInv(c.jobs.find(x=>x.id==="j2"));
  assert.equal(d.no,"INV-0001");
  const text=c.docText(d);
  assert.ok(!/مرجع الطلب/.test(text),"no reference line and no placeholder");
  assert.ok(text.startsWith("فاتورة INV-0001"));
});

test("receipt shows the reference too, under its own RCP number",()=>{
  const c=docSetup();
  const d=c.issueRcp(c.jobs.find(x=>x.id==="j1"),50,"كاش");
  assert.equal(d.no,"RCP-0001");
  const text=c.docText(d);
  assert.ok(text.startsWith("سند قبض RCP-0001"));
  assert.match(text,/مرجع الطلب: INC-107/);
});

test("service invoice carries the service order's number; a numberless one renders unchanged",()=>{
  const c=docSetup();
  const d1=c.issueSvcInv(c.pro.serviceDrafts.find(x=>x.id==="svc1"));
  assert.equal(d1.no,"INV-0001");
  assert.match(c.docText(d1),/مرجع الطلب: INC-101/);
  const d2=c.issueSvcInv(c.pro.serviceDrafts.find(x=>x.id==="svc2"));
  assert.equal(d2.no,"INV-0002","document numbering is its own sequence, untouched");
  assert.ok(!/مرجع الطلب/.test(c.docText(d2)));
});

/* ---------- C. the customer-facing surfaces are wired to the number ---------- */
test("display surfaces use ordLabel and never the hex ref for a numbered order",()=>{
  assert.match(source,/const APP_VERSION="8\.12\.13";/);
  assert.match(fs.readFileSync(path.join(__dirname,"../sw.js"),"utf8"),/const VERSION = "v79";/);
  assert.match(source,/\$\{ordLabel\(j\)\?`<span class="num">\$\{esc\(ordLabel\(j\)\)\}<\/span>`:""\}/,"job card shows the number");
  assert.match(source,/ordLabel\(record\)\?'<p>رقم الطلب:/,"service summary leads with the number");
  assert.match(source,/ref:ordLabel\(record\)\|\|\(record\.webId\|\|record\.id\)/,"payment request prefers the number over the hex ref");
  assert.match(source,/رقم الطلب: \$\{ordLabel\(j\)\}/,"quote text carries the number");
  assert.match(source,/if\(oref\)strip\.push\(\["مرجع الطلب",oref,1\]\)/,"printed document carries the reference (info strip box, V8.12.9 layout)");
  assert.match(source,/q===String\(j\.ordNo\)\|\|q===ordLabel\(j\)\.toLowerCase\(\)/,"job search matches 101 and INC-101");
  assert.match(source,/ordLabel\(x\),x\.ordNo\|\|""/,"service search hay carries the number");
  assert.match(source,/ordLabel\(j\)\?' · '\+esc\(ordLabel\(j\)\):''/,"print-inbox picker labels the order with its number");
});

test("payment request text speaks the number, and stays silent without one",()=>{
  const withNo=PRO.paymentRequestText({kind:"deposit",amount:50,cur:"درهم",name:"سعود",ref:"INC-101",service:"دعوات إلكترونية",payInfo:"AE00 0000",price:100});
  assert.match(withNo,/طلبك رقم INC-101/);
  const without=PRO.paymentRequestText({kind:"deposit",amount:50,cur:"درهم",name:"سعود",ref:"",service:"دعوات إلكترونية",payInfo:"AE00 0000",price:100});
  assert.ok(!/رقم/.test(without.split("\n")[1]||""),"no placeholder number is invented");
});

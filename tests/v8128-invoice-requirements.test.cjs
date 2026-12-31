"use strict";
// V8.12.8 — UAE e-invoice document completeness (Talal, 31 Dec 2026:
// «طبق هالشي ع فاتورتي»). Three render-time additions, all optional-when-
// empty so a document with none of the new data renders exactly as in
// 8.12.7: (1) the seller legal line from settings (registered name ·
// city · emirate · country) under the shop name, (2) the buyer address
// lines from the order record (custAddr / custEmirate, captured beside
// name and phone) in the Bill-to block, (3) the payment-means line on
// an invoice, resolved from the order's live receipts. No TRN/VAT work:
// the business is not tax-registered.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const indexHtml=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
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
    // No legalName/shopCity/... keys at all: an install that predates
    // 8.12.8 must behave exactly like the base until the defaults land.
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
  const ordDef=source.match(/const ordLabel=[^\n]*/);
  assert.ok(ordDef,"ordLabel definition found");
  vm.runInContext(ordDef[0]+"\n"+source.slice(dStart,dEnd),sandbox);
  return sandbox;
}
// The V8.12.8 helpers are const arrows inside the block: they do not
// attach to the sandbox, so call them inside the context.
const ev=(c,code)=>vm.runInContext(code,c);

/* ---------- regression: no new data -> byte-identical to 8.12.7 ---------- */
// Golden strings captured from the base (bb31a57) docText with this
// exact fixture and issue order.
test("with none of the new data, docText is byte-identical to the base",()=>{
  const c=docSetup();
  const j1=c.jobs.find(x=>x.id==="j1"),j2=c.jobs.find(x=>x.id==="j2");
  assert.equal(c.docText(c.issueInv(j1)),
    "فاتورة INV-0001\nINCIRA\nالتاريخ: 2026-12-31\nالزبون: ميدالية\nمرجع الطلب: INC-107\n\nميدالية — PLA × 1: 100.00 AED\n\nالإجمالي: 100.00 AED\nالمدفوع: 20.00 AED · الباقي: 80.00 AED");
  assert.equal(c.docText(c.issueInv(j2)),
    "فاتورة INV-0002\nINCIRA\nالتاريخ: 2026-12-31\nالزبون: تعليقة\n\nتعليقة — PLA × 1: 60.00 AED\n\nالإجمالي: 60.00 AED");
  assert.equal(c.docText(c.issueSvcInv(c.pro.serviceDrafts.find(x=>x.id==="svc1"))),
    "فاتورة INV-0003\nINCIRA\nالتاريخ: 2026-12-31\nالزبون: دعوة زفاف\nمرجع الطلب: INC-101\n\nدعوات إلكترونية — زفاف —  × 1: 200.00 AED\n\nالإجمالي: 200.00 AED\nالمدفوع: 50.00 AED · الباقي: 150.00 AED");
});

/* ---------- 1. seller legal line ---------- */
test("seller line renders with the shipped defaults, right under the shop name",()=>{
  const c=docSetup();
  Object.assign(c.S,{legalName:"INCIRA FOR DESIGN SERVICES",shopCity:"Al Ain",shopEmirate:"Abu Dhabi",shopCountry:"الإمارات"});
  const text=c.docText(c.issueInv(c.jobs.find(x=>x.id==="j2")));
  const lines=text.split("\n");
  assert.equal(lines[0],"فاتورة INV-0001");
  assert.equal(lines[1],"INCIRA");
  assert.equal(lines[2],"INCIRA FOR DESIGN SERVICES");
  assert.equal(lines[3],"Abu Dhabi - Al Ain","the location sits on its own line under the project name");
  assert.equal(ev(c,"sellerLine()"),"INCIRA FOR DESIGN SERVICES\nAbu Dhabi - Al Ain");
});

test("seller line joins only the parts that are set (legal name alone, city alone)",()=>{
  const c=docSetup();
  c.S.legalName="INCIRA FOR DESIGN SERVICES";
  assert.equal(ev(c,"sellerLine()"),"INCIRA FOR DESIGN SERVICES");
  const c2=docSetup();
  c2.S.shopCity="Al Ain";
  assert.equal(ev(c2,"sellerLine()"),"Al Ain","city alone is enough to show the line");
  const text=c2.docText(c2.issueInv(c2.jobs.find(x=>x.id==="j2")));
  assert.equal(text.split("\n")[2],"Al Ain");
});

test("seller line disappears when all four fields are cleared",()=>{
  const c=docSetup();
  Object.assign(c.S,{legalName:"",shopCity:"",shopEmirate:"",shopCountry:""});
  assert.equal(ev(c,"sellerLine()"),"");
  const text=c.docText(c.issueInv(c.jobs.find(x=>x.id==="j2")));
  assert.ok(!/DESIGN SERVICES|Abu Dhabi|Al Ain/.test(text));
  assert.equal(text.split("\n")[2],"التاريخ: 2026-12-31","the date follows the shop name directly, as before");
});

test("seller defaults and settings wiring are in the shipped sources",()=>{
  assert.match(source,/legalName:"INCIRA FOR DESIGN SERVICES",shopCity:"Al Ain",shopEmirate:"Abu Dhabi",shopCountry:"الإمارات"/,"SET_DEF carries the defaults");
  assert.match(source,/"legalName","shopCity","shopEmirate","shopCountry"\]/,"IN_IDS binds the four inputs");
  for(const id of ["legalName","shopCity","shopEmirate","shopCountry"])
    assert.ok(indexHtml.includes(`id="${id}"`),`settings form has #${id}`);
  assert.match(source,/for\(const ln of sl\.split\("\\n"\)\)/,"canvas prints each seller line on its own row under the shop address");
});

/* ---------- 2. buyer address lines ---------- */
test("buyer address lines render after the customer line, before the order reference",()=>{
  const c=docSetup();
  const j=c.jobs.find(x=>x.id==="j1");
  j.custAddr="شارع الجيمي، بجوار الحديقة";
  j.custEmirate="أبوظبي";
  const text=c.docText(c.issueInv(j));
  const lines=text.split("\n");
  const zi=lines.findIndex(l=>l.startsWith("الزبون:"));
  assert.equal(lines[zi+1],"شارع الجيمي، بجوار الحديقة");
  assert.equal(lines[zi+2],"أبوظبي");
  assert.equal(lines[zi+3],"مرجع الطلب: INC-107");
  assert.deepEqual(Array.from(ev(c,"docBuyerAddr(invs[0])")),["شارع الجيمي، بجوار الحديقة","أبوظبي"]);
});

test("buyer address renders for a service invoice too; unset fields add no lines",()=>{
  const c=docSetup();
  const r=c.pro.serviceDrafts.find(x=>x.id==="svc1");
  r.custAddr="منطقة الهيلي";
  const text=c.docText(c.issueSvcInv(r));
  assert.ok(text.includes("الزبون: دعوة زفاف\nمنطقة الهيلي\nمرجع الطلب: INC-101"),"one set field, one line: "+text);
  const plain=c.docText(c.issueSvcInv(c.pro.serviceDrafts.find(x=>x.id==="svc2")));
  assert.ok(!/منطقة الهيلي/.test(plain));
  assert.deepEqual(Array.from(ev(c,'docBuyerAddr({kind:"inv",job:"nope"})')),[],"an unlinked document has no buyer lines");
});

test("buyer fields are captured beside name and phone in both order flows",()=>{
  assert.ok(indexHtml.includes('id="custAddr"')&&indexHtml.includes('id="custEmirate"'),"calculator order card has the two inputs");
  assert.match(source,/custAddr:draft\.custAddr\|\|"",custEmirate:draft\.custEmirate\|\|""/,"job save copies them onto the record");
  assert.match(source,/data-custaddr/,"service draft sheet asks for the address");
  assert.match(source,/custAddr:v\("custaddr"\),custEmirate:v\("custemirate"\)/,"service record stores them");
});

/* ---------- 3. payment means on the invoice ---------- */
test("payment-means line appears only once a receipt with a method exists",()=>{
  const c=docSetup();
  const j=c.jobs.find(x=>x.id==="j1");
  const d=c.issueInv(j);
  assert.ok(!/طريقة الدفع/.test(c.docText(d)),"no receipts yet, no line");
  c.issueRcp(j,50,"تحويل بنكي");
  assert.match(c.docText(d),/طريقة الدفع: تحويل بنكي/,"resolved at render time from the live receipts");
});

test("methods are joined uniquely, oldest first; void receipts do not count",()=>{
  const c=docSetup();
  const j=c.jobs.find(x=>x.id==="j1");
  const d=c.issueInv(j);
  c.issueRcp(j,30,"كاش");
  c.issueRcp(j,20,"تحويل بنكي");
  c.issueRcp(j,10,"كاش");
  c.invs.unshift({id:"voided",kind:"rcp",job:j.id,amt:5,method:"شيك",void:true});
  c.__d=d;
  assert.equal(ev(c,"docPayMethods(__d)"),"كاش، تحويل بنكي");
  assert.match(c.docText(d),/طريقة الدفع: كاش، تحويل بنكي/);
});

test("payment means resolve for service invoices; receipts keep their own method line only",()=>{
  const c=docSetup();
  const r=c.pro.serviceDrafts.find(x=>x.id==="svc1");
  const d=c.issueSvcInv(r);
  assert.ok(!/طريقة الدفع/.test(c.docText(d)));
  const rcp=c.issueSvcRcp(r,50,"تحويل بنكي");
  assert.match(c.docText(d),/طريقة الدفع: تحويل بنكي/);
  c.__rcp=rcp;
  assert.equal(ev(c,"docPayMethods(__rcp)"),"","the helper never fires for a receipt document");
});

/* ---------- version pins ---------- */
test("version pins: 8.12.14 / sw v80",()=>{
  assert.match(source,/const APP_VERSION="8\.12\.14";/);
  assert.match(fs.readFileSync(path.join(__dirname,"../sw.js"),"utf8"),/const VERSION = "v80";/);
});

/* ---------- 4. licence line: only under the drawn e-stamp ---------- */
test("no licence line under an uploaded stamp (it carries its own); the line stays for the drawn e-stamp",()=>{
  const prints=source.split("\"رقم الرخصة: \"+lic").length-1;
  assert.equal(prints,1,"exactly one licence print remains in app.js");
  const up=source.indexOf("drawImage(st,"),cap=source.indexOf("\"ختم إلكتروني\""),licAt=source.indexOf("\"رقم الرخصة: \"+lic");
  assert.ok(up>-1&&cap>up&&licAt>cap,"the remaining licence print sits in the drawn-stamp path, after its caption");
});

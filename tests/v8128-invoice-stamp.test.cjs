"use strict";
// V8.12.8 — the document stamp moves to the centre (Talal, 31 Dec 2026,
// from the INC-101 invoice preview: «خلي الختم في النص»). Only the
// stamp's anchor changes in docStampQR (sx = W/2 instead of the right
// side); the QR block stays at the left margin. (Merged with #83: the
// licence line renders only under the drawn e-stamp — an uploaded stamp
// carries its own number, per the owner's «موجود فالختم وتحت الختم».)
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const PRO=require("../pro.js");

const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const dStart=source.indexOf("const docOrdRef=");
const dEnd=source.indexOf("function jpegPdf",dStart);
assert.ok(dStart>=0&&dEnd>dStart,"documents canvas block found");

function makeCtx(){
  const calls={arc:[],fillRect:[],fillText:[],drawImage:[]};
  const ctx={
    calls,
    fillStyle:"",strokeStyle:"",font:"",textAlign:"",direction:"",lineWidth:1,globalAlpha:1,
    fillRect(x,y,w,h){calls.fillRect.push({x,y,w,h})},
    strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},
    arc(x,y,r){calls.arc.push({x,y,r})},
    save(){},restore(){},translate(){},rotate(){},
    measureText:()=>({width:12}),
    fillText(s,x,y){calls.fillText.push({s:String(s),x,y})},
    drawImage(img,x,y,w,h){calls.drawImage.push({x,y,w,h})},
  };
  return ctx;
}
function docSetup(opts={}){
  let lastCtx=null;
  const sandbox={
    PRO,
    S:{shopName:"INCIRA",shopAddr:"",shopLine:"",invNote:"",license:opts.license??"CN-0000000",stamp:opts.stamp||""},
    jobs:[{id:"j1",name:"طلب",phone:"",ordNo:101}],
    invs:[],
    svcById:()=>null,
    fmt:(v,d=2)=>Number(v).toFixed(d),
    docTitle:d=>d.kind==="rcp"?"سند قبض":"فاتورة",
    logo:null,logoInk:()=>null,logoTint:()=>null,
    loadImg:opts.loadImg||(async()=>null),
    loadScript:async()=>{},
    qrcode:()=>({addData(){},make(){},getModuleCount:()=>25,isDark:()=>false}),
    roundRect(x){x.beginPath()},
    document:{
      fonts:{load:async()=>{}},
      createElement(){const ctx=makeCtx();lastCtx=ctx;return {width:0,height:0,getContext:()=>ctx,toDataURL:()=>"data:,"}},
    },
  };
  vm.createContext(sandbox);
  const ordDef=source.match(/const ordLabel=[^\n]*/);
  assert.ok(ordDef,"ordLabel definition found");
  vm.runInContext(ordDef[0]+"\n"+source.slice(dStart,dEnd),sandbox);
  return {sandbox,ctx:()=>lastCtx};
}
const invDoc={kind:"inv",no:"INV-0001",t:"2026-12-31",name:"عميل تجريبي",phone:"0500000000",job:"j1",cur:"درهم",lines:[{d:"دعوة رقمية مخصصة",m:"تصميم إلكتروني",q:1,amt:65}],adj:[],vatPct:0,sub:65,vat:0,total:65,paid:20};
const rcpDoc=(()=>{const r={kind:"rcp",no:"RCP-0001",t:"2026-12-31",name:"عميل تجريبي",phone:"0500000000",job:"j1",cur:"درهم",amt:20,method:"تحويل بنكي",total:65,paid:20};r["for"]="عربون طلب";return r})();

test("drawn stamp: both stamp circles are centred at W/2 on an invoice",async()=>{
  const {sandbox,ctx}=docSetup();
  await sandbox.docCanvas(invDoc);
  const arcs=ctx().calls.arc;
  assert.ok(arcs.some(a=>a.x===620&&a.r===118),"outer stamp circle at x=620 (W/2), got "+JSON.stringify(arcs));
  assert.ok(arcs.some(a=>a.x===620&&a.r===104),"inner stamp circle at x=620");
  assert.ok(!arcs.some(a=>a.x===1020),"no stamp circle left at the old right-side anchor (W-P-130=1020)");
});

test("drawn stamp: captions and licence line follow the stamp to the centre; QR stays at the left",async()=>{
  const {sandbox,ctx}=docSetup();
  await sandbox.docCanvas(invDoc);
  const texts=ctx().calls.fillText;
  assert.ok(texts.some(t=>t.s==="ختم إلكتروني"&&t.x===620),"«ختم إلكتروني» centred under the stamp");
  assert.ok(texts.some(t=>t.s==="رقم الرخصة: CN-0000000"&&t.x===620),"licence line from S.license, centred");
  assert.ok(ctx().calls.fillRect.some(r=>r.x===90),"QR white block still starts at the left margin (qx=P=90)");
});

test("receipt: the stamp is centred the same way",async()=>{
  const {sandbox,ctx}=docSetup();
  await sandbox.docCanvas(rcpDoc);
  assert.ok(ctx().calls.arc.some(a=>a.x===620&&a.r===118),"receipt stamp circle at x=620");
});

test("uploaded stamp image: drawn centred, NO licence line under it (owner's later rule: the stamp carries its own)",async()=>{
  const {sandbox,ctx}=docSetup({stamp:"data:image/png;base64,AAAA",loadImg:async src=>typeof src==="string"&&src.startsWith("data:image/")?{width:200,height:200}:null});
  await sandbox.docCanvas(invDoc);
  const imgs=ctx().calls.drawImage;
  assert.equal(imgs.length,1,"only the stamp image is drawn (no logo in this setup)");
  assert.equal(imgs[0].x,620-imgs[0].w/2,"stamp image horizontally centred on W/2");
  assert.ok(!ctx().calls.fillText.some(t=>/رقم الرخصة/.test(t.s)),"no licence line under an uploaded stamp");
});

test("no licence in settings: no licence line is invented",async()=>{
  const {sandbox,ctx}=docSetup({license:""});
  await sandbox.docCanvas(invDoc);
  assert.ok(!ctx().calls.fillText.some(t=>/رقم الرخصة/.test(t.s)),"empty S.license renders no licence line");
});

test("source pins: stamp anchor is W/2 and the version moved to 8.12.14 / sw v80",()=>{
  assert.match(source,/const sx=W\/2,cy=topY\+150,r=118/);
  assert.match(source,/const APP_VERSION="8\.12\.14";/);
  assert.match(fs.readFileSync(path.join(__dirname,"../sw.js"),"utf8"),/const VERSION = "v80";/);
});

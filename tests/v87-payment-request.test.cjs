"use strict";
// V8.7.3 ready WhatsApp payment request: plain text, transfer details only from the owner's settings.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const P=require("../pro.js");
const base={name:"مريم علي",ref:"INC-AB12",service:"تنسيق مناسبات",payInfo:"بنك المثال\nIBAN AE00 0000",cur:"درهم",price:350};

test("deposit request matches the approved wording, with the owner's transfer details",()=>{
  const t=P.paymentRequestText({...base,kind:"deposit",amount:175});
  assert.equal(t,["هلا مريم علي، شكراً لطلبك من إنسيرا INCIRA 🌿","طلبك رقم INC-AB12: تنسيق مناسبات، الإجمالي 350 درهم.","لتأكيد الطلب نرجو تحويل العربون 175 درهم على:","بنك المثال","IBAN AE00 0000","وأرسل لنا صورة التحويل هنا."].join("\n"));
  assert.doesNotMatch(t,/https?:\/\//,"no payment link or gateway");
});
test("remainder request matches the approved wording",()=>{
  assert.equal(P.paymentRequestText({...base,kind:"rest",amount:175.5}),["هلا مريم علي، طلبك رقم INC-AB12 جاهز للتسليم 🌿","المتبقي 175.50 درهم على نفس بيانات التحويل:","بنك المثال","IBAN AE00 0000","وأرسل صورة التحويل عشان نرتب موعد التسليم."].join("\n"));
});
test("styling orders add the تأمين line; the تأمين request says it comes back",()=>{
  for(const kind of ["deposit","rest"])assert.ok(P.paymentRequestText({...base,kind,amount:100,styling:true}).endsWith("\nوالتأمين 200 درهم يرجع لك بعد إعادة الأغراض."),kind);
  assert.doesNotMatch(P.paymentRequestText({...base,kind:"deposit",amount:100}),/التأمين/);
  const sec=P.paymentRequestText({...base,kind:"security",amount:200});
  assert.match(sec,/نرجو تحويل التأمين 200 درهم على:/);assert.match(sec,/يرجع لك بعد إعادة الأغراض/);assert.doesNotMatch(sec,/الإجمالي/);
});
test("refuses without transfer details or a valid amount, never inventing them",()=>{
  assert.throws(()=>P.paymentRequestText({...base,payInfo:"  ",amount:10}),/بيانات التحويل/);
  for(const amount of [0,-5,NaN,"x"])assert.throws(()=>P.paymentRequestText({...base,amount}),/مبلغ/);
  assert.throws(()=>P.paymentRequestText({...base,kind:"tip",amount:10}),/غير معروف/);
});
test("missing name, reference, service or total still reads cleanly",()=>{
  const t=P.paymentRequestText({...base,name:"",ref:"",service:"",price:0,kind:"deposit",amount:50});
  assert.equal(t.split("\n").slice(0,2).join("\n"),"هلا، شكراً لطلبك من إنسيرا INCIRA 🌿\nطلبك.");
});
test("transfer details are a setting kept across a reset, not shipped with a value",()=>{
  const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
  assert.match(app,/payInfo:""\}/);
  assert.match(app,/"payInfo"\];/);
  assert.match(app,/payInfo:S\.payInfo,lastBackup/);
  assert.match(app,/openUrl\("https:\/\/wa\.me\/"\+n\+"\?text="\+encodeURIComponent\(payText\.value\)\)/,"only opens WhatsApp with the reviewed text");
});

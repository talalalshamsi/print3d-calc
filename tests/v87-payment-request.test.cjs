"use strict";
// V8.7.3 ready WhatsApp payment request: plain text, transfer details only from the owner's settings.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const P=require("../pro.js");
const base={name:"مريم علي",ref:"INC-AB12",service:"تنسيق مناسبات",shopName:"INCIRA",payInfo:"بنك المثال\nIBAN AE00 0000",cur:"درهم",price:350,paid:0};

test("deposit request carries the amount, reference, totals and the owner's transfer details",()=>{
  const t=P.paymentRequestText({...base,kind:"deposit",amount:175});
  assert.match(t,/^هلا مريم 👋/);
  assert.match(t,/رقم INC-AB12/);
  assert.match(t,/المطلوب الحين: العربون 175 درهم/);
  assert.match(t,/الإجمالي 350 درهم · المدفوع 0 درهم/);
  assert.ok(t.includes("بيانات التحويل:\nبنك المثال\nIBAN AE00 0000"));
  assert.doesNotMatch(t,/https?:\/\//,"no payment link or gateway");
});
test("remainder and security deposit wording",()=>{
  assert.match(P.paymentRequestText({...base,kind:"rest",amount:175.5,paid:174.5}),/المبلغ المتبقي 175.50 درهم[\s\S]*المدفوع 174.50 درهم/);
  const sec=P.paymentRequestText({...base,kind:"security",amount:200});
  assert.match(sec,/التأمين 200 درهم/);assert.match(sec,/يرجع لك بعد ما ترجع الأغراض/);assert.doesNotMatch(sec,/الإجمالي/);
});
test("refuses without transfer details or a valid amount, never inventing them",()=>{
  assert.throws(()=>P.paymentRequestText({...base,payInfo:"  ",amount:10}),/بيانات التحويل/);
  for(const amount of [0,-5,NaN,"x"])assert.throws(()=>P.paymentRequestText({...base,amount}),/مبلغ/);
  assert.throws(()=>P.paymentRequestText({...base,kind:"tip",amount:10}),/غير معروف/);
});
test("no shop name or customer name still reads cleanly",()=>{
  const t=P.paymentRequestText({...base,name:"",shopName:"",ref:"",service:"",kind:"rest",amount:50,price:0});
  assert.equal(t.split("\n")[0],"هلا 👋");assert.doesNotMatch(t,/معك/);assert.match(t,/^بخصوص طلبك:$/m);
});
test("transfer details are a setting kept across a reset, not shipped with a value",()=>{
  const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
  assert.match(app,/payInfo:""\}/);
  assert.match(app,/"payInfo"\];/);
  assert.match(app,/payInfo:S\.payInfo,lastBackup/);
  assert.match(app,/openUrl\("https:\/\/wa\.me\/"\+n\+"\?text="\+encodeURIComponent\(payText\.value\)\)/,"only opens WhatsApp with the reviewed text");
});

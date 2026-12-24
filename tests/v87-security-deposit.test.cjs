"use strict";
// V8.7 styling security deposit (تأمين): 200 AED by default (Talal, 22 Dec 2026),
// refundable after the items come back; never revenue; blocks closing until settled.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const P=require("../pro.js");
const delivered=(extra={})=>({id:"e1",type:"event",status:"confirmed",workflowStage:"delivered",price:550,paid:550,clientApprovedAt:1,deliveredAt:5,workflowHistory:[],...extra});

test("default deposit is 200 and it is not revenue",()=>{
  assert.equal(P.SECURITY_DEPOSIT_DEFAULT,200);
  const r=P.recordSecurityDeposit(delivered(),"collect",{at:10,actor:"طلال"});
  assert.deepEqual(P.securityDeposit(r).state,"held");assert.equal(P.securityDeposit(r).amount,200);
  assert.equal(r.price,550);assert.equal(r.paid,550,"paid and price are untouched");
  assert.match(r.workflowHistory.at(-1).reason,/التأمين: استلام 200/);assert.equal(r.workflowHistory.at(-1).by,"طلال");
});
test("a held deposit blocks closing until items return and it is refunded in full",()=>{
  let r=P.recordSecurityDeposit(delivered(),"collect",{at:10});
  assert.equal(P.serviceGate(r,"complete").ok,false);
  assert.throws(()=>P.recordSecurityDeposit(r,"refund",{at:11}),/رجوع الأغراض/);
  r=P.recordSecurityDeposit(r,"itemsReturned",{at:12});
  assert.equal(P.securityDeposit(r).state,"returned");assert.equal(P.serviceGate(r,"complete").ok,false);
  r=P.recordSecurityDeposit(r,"refund",{at:13});
  const d=P.securityDeposit(r);assert.equal(d.state,"refunded");assert.equal(d.refund,200);assert.equal(d.kept,0);
  assert.equal(P.serviceGate(r,"complete").ok,true);
  r=P.serviceTransition(r,"complete",{at:14});assert.equal(P.serviceStage(r),"complete");
});
test("part kept needs a reason and is recorded",()=>{
  let r=P.recordSecurityDeposit(delivered(),"collect",{at:10});
  r=P.recordSecurityDeposit(r,"itemsReturned",{at:11});
  assert.throws(()=>P.recordSecurityDeposit(r,"refund",{refund:150,at:12}),/سبب/);
  r=P.recordSecurityDeposit(r,"refund",{refund:150,reason:"كسر مزهرية",at:12});
  const d=P.securityDeposit(r);assert.equal(d.refund,150);assert.equal(d.kept,50);assert.equal(d.reason,"كسر مزهرية");
  assert.match(r.workflowHistory.at(-1).reason,/خصم 50/);
  assert.throws(()=>P.recordSecurityDeposit(r,"refund",{at:13}));
});
test("whole deposit kept with a reason",()=>{
  let r=P.recordSecurityDeposit(delivered(),"collect",{at:10});
  r=P.recordSecurityDeposit(r,"itemsReturned",{at:11});
  r=P.recordSecurityDeposit(r,"refund",{refund:0,reason:"ما رجعت الأغراض كاملة",at:12});
  assert.equal(P.securityDeposit(r).state,"kept");assert.equal(P.securityDeposit(r).kept,200);assert.equal(P.serviceGate(r,"complete").ok,true);
});
test("the amount is fixed at 200; other amounts and non-styling orders are refused",()=>{
  assert.throws(()=>P.recordSecurityDeposit(delivered({type:"invite"}),"collect"),/التنسيق/);
  for(const amount of [300,150,-5,"x"])assert.throws(()=>P.recordSecurityDeposit(delivered(),"collect",{amount}),/ثابت 200/);
  assert.equal(P.securityDeposit(P.recordSecurityDeposit(delivered(),"collect",{amount:200,at:1})).amount,200);
  let r=P.recordSecurityDeposit(delivered(),"collect",{at:1});
  assert.throws(()=>P.recordSecurityDeposit(r,"collect"),/من قبل/);
  r=P.recordSecurityDeposit(r,"itemsReturned",{at:2});
  assert.throws(()=>P.recordSecurityDeposit(r,"refund",{refund:250}),/غير صالح/);
  assert.throws(()=>P.recordSecurityDeposit(delivered({workflowStage:"cancelled",cancelledAt:3}),"collect"),/ملغى/);
});
test("a styling order can't close without the تأمين settled or an owner waiver; other services close as before",()=>{
  assert.equal(P.serviceGate(delivered(),"complete").ok,false);
  assert.match(P.serviceGate(delivered(),"complete").reason,/إعفاء المالك/);
  assert.equal(P.securityDeposit(delivered()).state,"none");
  assert.equal(P.securityDeposit({...delivered(),securityDeposit:{amount:"x"}}).state,"none","malformed data counts as none");
  assert.equal(P.serviceGate(delivered({type:"invite"}),"complete").ok,true);
});
test("owner-only waiver with a reason, logged with actor, role and time; never revenue",()=>{
  assert.throws(()=>P.recordSecurityDeposit(delivered(),"waive",{reason:"عميل دائم",role:"orders"}),/للمالك فقط/);
  assert.throws(()=>P.recordSecurityDeposit(delivered(),"waive",{reason:"",role:"owner"}),/سبب/);
  const r=P.recordSecurityDeposit(delivered(),"waive",{reason:"عميل دائم",role:"owner",actor:"طلال",at:20});
  const d=P.securityDeposit(r);assert.equal(d.state,"waived");assert.equal(d.reason,"عميل دائم");assert.equal(d.by,"طلال");
  const h=r.workflowHistory.at(-1);assert.match(h.reason,/التأمين: إعفاء من المالك \(عميل دائم\)/);assert.equal(h.by,"طلال");assert.equal(h.role,"owner");assert.equal(h.at,20);
  assert.equal(r.price,550);assert.equal(r.paid,550);
  assert.equal(P.serviceGate(r,"complete").ok,true);
  assert.throws(()=>P.recordSecurityDeposit(r,"collect"),/من قبل/);
  const held=P.recordSecurityDeposit(delivered(),"collect",{at:1});
  assert.throws(()=>P.recordSecurityDeposit(held,"waive",{reason:"عميل دائم",role:"owner"}),/قبل استلام/);
});
test("deposit is 50% of the total: 65 needs 32.50, 1 AED is not enough",()=>{
  const r={id:"i1",type:"invite",status:"confirmed",workflowStage:"deposit",price:65,paid:1,clientApprovedAt:1,workflowHistory:[]};
  assert.equal(P.DEPOSIT_PCT,50);assert.equal(P.depositRequired(r),32.5);
  assert.equal(P.depositMet(r),false);
  assert.throws(()=>P.serviceTransition(r,"confirmed"),/العربون \(50%\)/);
  assert.throws(()=>P.serviceTransition({...r,paid:32.49},"confirmed"),/العربون/);
  assert.equal(P.serviceTransition({...r,paid:32.5},"confirmed").workflowStage,"confirmed");
  assert.equal(P.serviceTransition({...r,workflowStage:"confirmed",paid:40},"design").workflowStage,"design");
  assert.throws(()=>P.serviceTransition({...r,workflowStage:"confirmed",paid:10},"design"),/العربون/);
});
test("the owner's per-order deposit waiver still applies; an order with no price keeps the any-payment rule",()=>{
  const r={id:"i2",type:"invite",status:"confirmed",workflowStage:"deposit",price:65,paid:1,clientApprovedAt:1,workflowHistory:[]};
  const w=P.setServiceGate(r,"deposit",false,{role:"owner",actor:"طلال",at:5});
  assert.equal(P.serviceTransition(w,"confirmed").workflowStage,"confirmed");
  const noPrice={...r,price:0,paid:0};assert.equal(P.depositRequired(noPrice),0);assert.equal(P.depositMet(noPrice),false);
  assert.equal(P.depositMet({...noPrice,paid:5}),true);
});

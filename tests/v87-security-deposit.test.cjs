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
  let r=P.recordSecurityDeposit(delivered(),"collect",{amount:300,at:10});
  r=P.recordSecurityDeposit(r,"itemsReturned",{at:11});
  r=P.recordSecurityDeposit(r,"refund",{refund:0,reason:"ما رجعت الأغراض كاملة",at:12});
  assert.equal(P.securityDeposit(r).state,"kept");assert.equal(P.serviceGate(r,"complete").ok,true);
});
test("invalid amounts and non-styling orders are refused",()=>{
  assert.throws(()=>P.recordSecurityDeposit(delivered({type:"invite"}),"collect"),/التنسيق/);
  assert.throws(()=>P.recordSecurityDeposit(delivered(),"collect",{amount:-5}),/غير صالح/);
  let r=P.recordSecurityDeposit(delivered(),"collect",{at:1});
  assert.throws(()=>P.recordSecurityDeposit(r,"collect"),/من قبل/);
  r=P.recordSecurityDeposit(r,"itemsReturned",{at:2});
  assert.throws(()=>P.recordSecurityDeposit(r,"refund",{refund:250}),/غير صالح/);
  assert.throws(()=>P.recordSecurityDeposit(delivered({workflowStage:"cancelled",cancelledAt:3}),"collect"),/ملغى/);
});
test("styling orders without a deposit, and other services, close as before",()=>{
  assert.equal(P.serviceGate(delivered(),"complete").ok,true);
  assert.equal(P.securityDeposit(delivered()).state,"none");
  assert.equal(P.securityDeposit({...delivered(),securityDeposit:{amount:"x"}}).state,"none","malformed data counts as none");
});

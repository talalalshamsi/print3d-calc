"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const P=require("../pro.js");
const order=(extra={})=>({id:"o1",status:"confirmed",workflowStage:"confirmed",price:100,paid:0,clientApprovedAt:1,workflowHistory:[],...extra});
const all={deposit:true,preview:true,fullPay:true};
const waive=(r,key,on=false)=>P.setServiceGate(r,key,on,{role:"owner",actor:"Synthetic owner",at:22});

test("three gates fail closed unless the order has an explicit own false",()=>{
  for(const g of [undefined,null,{},[false],{deposit:0,preview:"false",fullPay:null},Object.create({deposit:false})]){
    assert.deepEqual(P.serviceGates({workflowGates:g}),all);
  }
  assert.deepEqual(P.serviceGates({workflowGates:{deposit:false}}),{deposit:false,preview:true,fullPay:true});
  assert.deepEqual(Object.keys(P.SERVICE_GATES),["deposit","preview","fullPay"]);
});
test("new and legacy orders keep their default deposit protection",()=>{
  const legacy=Object.freeze({status:"confirmed",price:100,paid:0,confirmedAt:50});
  assert.throws(()=>P.serviceTransition(legacy,"design"),/العربون/);
  assert.throws(()=>P.serviceTransition(order(),"design"),/العربون/);
  assert.equal(P.serviceTransition({...legacy,paid:50},"design").workflowStage,"design");
  assert.equal(legacy.workflowStage,undefined);
  assert.equal(legacy.workflowGates,undefined);
  assert.equal(legacy.paid,0);
});
test("deposit exemption is per-order and cannot waive explicit client approval",()=>{
  const r=waive(order(),"deposit");
  assert.equal(P.serviceTransition(r,"design").workflowStage,"design");
  assert.throws(()=>P.serviceTransition({...r,clientApprovedAt:0},"design"),/اعتماد العميل/);
  assert.throws(()=>P.serviceTransition(order(),"design"),/العربون/);
  assert.throws(()=>P.serviceTransition({...r,workflowStage:"deposit",clientApprovedAt:0},"confirmed"),/اعتماد العميل/);
  assert.equal(P.serviceTransition({...r,workflowStage:"deposit"},"confirmed").workflowStage,"confirmed");
});
test("preview and full-payment checks remain mandatory until their own exemption",()=>{
  const d=P.serviceTransition(waive(order(),"deposit"),"design");
  assert.throws(()=>P.serviceTransition(d,"production"),/المعاينة/);
  assert.equal(P.serviceTransition({...d,previewApprovedAt:5},"production").workflowStage,"production");
  assert.equal(P.serviceTransition(waive(d,"preview"),"production").workflowStage,"production");
  const ready=order({workflowStage:"ready",paid:40});
  assert.throws(()=>P.serviceTransition(ready,"delivered"),/الرصيد/);
  assert.equal(P.serviceTransition({...ready,paid:100},"delivered").workflowStage,"delivered");
  assert.equal(P.serviceTransition(waive(ready,"fullPay"),"delivered").workflowStage,"delivered");
});
test("only owner can change an individual known gate, with audit evidence and no mutation",()=>{
  const original=Object.freeze(order());
  for(const role of ["orders","production","finance","",undefined])assert.throws(()=>P.setServiceGate(original,"deposit",false,{role}),/المالك/);
  assert.throws(()=>P.setServiceGate(original,"bad",false,{role:"owner"}),/غير صالح/);
  assert.throws(()=>P.setServiceGate(original,"deposit","false",{role:"owner"}),/غير صالح/);
  const r=waive(original,"deposit");
  assert.equal(original.workflowGates,undefined);
  assert.deepEqual(r.workflowGates,{deposit:false,preview:true,fullPay:true});
  const h=r.workflowHistory.at(-1);
  assert.deepEqual({from:h.from,to:h.to,by:h.by,role:h.role,gate:h.gate,enabled:h.enabled,at:h.at},{from:"confirmed",to:"confirmed",by:"Synthetic owner",role:"owner",gate:"deposit",enabled:false,at:22});
  assert.equal(r.paid,original.paid);
  assert.equal(r.workflowStage,original.workflowStage);
  assert.equal(waive(r,"deposit",true).workflowGates.deposit,true);
  assert.throws(()=>waive({...r,workflowStage:"complete"},"deposit"),/المغلق/);
  assert.throws(()=>waive({...r,workflowStage:"cancelled"},"deposit"),/المغلق/);
});
test("explicitly exempted all-three order still obeys stage sequence and preserves money",()=>{
  let r=order();for(const key of Object.keys(all))r=waive(r,key);
  assert.throws(()=>P.serviceTransition(r,"production"),/المرحلة التالية/);
  assert.throws(()=>P.serviceTransition(r,"delivered"),/المرحلة التالية/);
  for(const next of ["design","production","quality","ready","delivered","complete"])r=P.serviceTransition(r,next);
  assert.equal(r.workflowStage,"complete");assert.equal(r.paid,0);
  assert.equal(r.workflowHistory.filter(h=>h.gate).length,3);
});

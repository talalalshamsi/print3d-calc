"use strict";
// V8.6.3 — the three service-order gates are optional per order and off by default.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const P=require("../pro.js");

const order=(extra={})=>({id:"o1",status:"confirmed",workflowStage:"confirmed",price:100,paid:0,clientApprovedAt:1,workflowHistory:[],...extra});

test("gates are off by default and only explicit true turns one on",()=>{
  assert.deepEqual(P.serviceGates({}),{deposit:false,preview:false,fullPay:false});
  assert.deepEqual(P.serviceGates({workflowGates:{deposit:"yes",preview:1,fullPay:true}}),{deposit:false,preview:false,fullPay:true});
  assert.deepEqual(P.serviceGates({workflowGates:[true]}),{deposit:false,preview:false,fullPay:false});
  assert.deepEqual(Object.keys(P.SERVICE_GATES),["deposit","preview","fullPay"]);
});

test("with gates off an unpaid order goes all the way to delivered (pay on delivery)",()=>{
  let r=order();
  for(const next of ["design","production","quality","ready","delivered","complete"])r=P.serviceTransition(r,next);
  assert.equal(r.workflowStage,"complete");
  assert.equal(r.paid,0,"no money field is touched");
});

test("each gate blocks only its own step when turned on",()=>{
  assert.equal(P.serviceGate(order({workflowGates:{deposit:true}}),"design").ok,false);
  assert.equal(P.serviceGate(order({workflowGates:{preview:true}}),"design").ok,true);
  const design=order({workflowStage:"design",workflowGates:{preview:true}});
  assert.equal(P.serviceGate(design,"production").ok,false);
  assert.equal(P.serviceGate({...design,previewApprovedAt:5},"production").ok,true);
  const ready=order({workflowStage:"ready",paid:40,workflowGates:{fullPay:true}});
  assert.equal(P.serviceGate(ready,"delivered").ok,false);
  assert.equal(P.serviceGate({...ready,paid:100},"delivered").ok,true);
  assert.equal(P.serviceGate({...ready,workflowGates:{}},"delivered").ok,true);
});

test("legacy confirmed orders (no workflow fields) are not blocked and stay unchanged",()=>{
  const legacy=Object.freeze({status:"confirmed",price:100,paid:0,confirmedAt:50});
  const d=P.serviceTransition(legacy,"design");
  assert.equal(d.workflowStage,"design");
  assert.equal(legacy.workflowStage,undefined);
  assert.equal(P.serviceTransition(d,"production").workflowStage,"production","no preview needed when the gate is off");
});

test("an order waiting for a deposit can be approved by hand once its deposit gate is off",()=>{
  const waiting=order({workflowStage:"deposit",workflowGates:{deposit:true}});
  assert.throws(()=>P.serviceTransition(waiting,"confirmed"),/العربون/);
  assert.equal(P.serviceTransition({...waiting,workflowGates:{deposit:false}},"confirmed").workflowStage,"confirmed");
});

test("stage order still holds with gates off",()=>{
  assert.throws(()=>P.serviceTransition(order(),"production"),/المرحلة التالية/);
  assert.throws(()=>P.serviceTransition(order(),"delivered"),/المرحلة التالية/);
});

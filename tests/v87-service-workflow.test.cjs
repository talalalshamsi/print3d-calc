"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const P=require("../pro.js");

const ALL={deposit:true,preview:true,fullPay:true};
// The gate tests below run with every optional gate switched on for the order.
const base=()=>({id:"s1",status:"confirmed",workflowStage:"confirmed",price:100,paid:0,clientApprovedAt:100,workflowHistory:[],workflowGates:ALL});

test("website request can pause for information and resume review",()=>{
  let r={id:"w1",status:"web-pending",workflowHistory:[]};
  r=P.serviceTransition(r,"review",{at:10});
  r=P.serviceTransition(r,"information",{at:20});
  r=P.serviceTransition(r,"review",{at:30});
  assert.deepEqual(r.workflowHistory.map(x=>x.to),["review","information","review"]);
});

test("service workflow blocks design until a deposit is recorded",()=>{
  const r=base();
  assert.equal(P.serviceGate(r,"design").ok,false);
  r.paid=50;
  const d=P.serviceTransition(r,"design",{at:200});
  assert.equal(d.workflowStage,"design");assert.equal(d.designAt,200);
  assert.equal(r.workflowStage,"confirmed","transition never mutates the source");
});

test("awaiting-deposit stage becomes confirmed only after approval and payment",()=>{
  const r={...base(),workflowStage:"deposit"};
  assert.throws(()=>P.serviceTransition(r,"confirmed"),/العربون/);
  const confirmed=P.serviceTransition({...r,paid:50},"confirmed",{at:150,reason:"تسجيل العربون"});
  assert.equal(confirmed.workflowStage,"confirmed");
  assert.equal(confirmed.workflowHistory.at(-1).reason,"تسجيل العربون");
});

test("preview approval gates production and keeps an ordered preview log",()=>{
  let r=P.serviceTransition({...base(),paid:50},"design",{at:200});
  r=P.servicePreview(r,{at:210,note:"ألوان أولية"});
  assert.equal(r.previews[0].no,1);assert.equal(P.serviceGate(r,"production").ok,false);
  r=P.servicePreview(r,{at:220,approved:true,note:"اعتماد العميل"});
  assert.equal(r.previews[1].no,2);assert.equal(r.previewApprovedAt,220);
  r=P.serviceTransition(r,"production",{at:230});assert.equal(r.workflowStage,"production");
});

test("quality and readiness work, but delivery is blocked until fully paid",()=>{
  let r={...base(),paid:50,workflowStage:"production",productionAt:230};
  r=P.serviceTransition(r,"quality",{at:240});
  r=P.serviceTransition(r,"ready",{at:250});
  assert.throws(()=>P.serviceTransition(r,"delivered",{at:260}),/الرصيد/);
  r={...r,paid:100};r=P.serviceTransition(r,"delivered",{at:270});
  r=P.serviceTransition(r,"complete",{at:280});
  assert.equal(r.workflowStage,"complete");assert.equal(r.completedAt,280);
});

test("aftercare is an explicit branch and cancellation requires a reason",()=>{
  let r={...base(),paid:100,workflowStage:"delivered",deliveredAt:300};
  r=P.serviceTransition(r,"aftercare",{at:310});assert.equal(r.workflowStage,"aftercare");
  r=P.serviceTransition(r,"complete",{at:320});assert.equal(r.workflowStage,"complete");
  assert.throws(()=>P.serviceTransition(base(),"cancelled"),/سبب الإلغاء/);
  const c=P.serviceTransition(base(),"cancelled",{at:400,reason:"طلب العميل"});
  assert.equal(c.cancelReason,"طلب العميل");
});

test("legacy confirmed service records infer the confirmed stage",()=>{
  assert.equal(P.serviceStage({status:"confirmed",price:10,paid:5}),"confirmed");
  assert.equal(P.serviceStage({status:"confirmed",fulfilledAt:1}),"quality");
});

test("legacy confirmed records use confirmedAt as approval evidence",()=>{
  const legacy={status:"confirmed",price:100,paid:100,confirmedAt:50};
  const design=P.serviceTransition(legacy,"design",{at:60});
  assert.equal(design.workflowStage,"design");
  assert.equal(legacy.workflowStage,undefined,"compatibility check does not mutate stored legacy data");
});

test("legacy confirmed records still require a deposit when the deposit gate is on",()=>{
  const legacy={status:"confirmed",price:100,paid:0,confirmedAt:50,workflowGates:ALL};
  assert.throws(()=>P.serviceTransition(legacy,"design"),/العربون/);
  assert.equal(P.serviceTransition({...legacy,paid:50},"design").workflowStage,"design");
});

test("new confirmed records cannot fall back to confirmedAt when explicit approval is missing",()=>{
  const invalidNew={status:"confirmed",workflowStage:"confirmed",price:100,paid:100,confirmedAt:50,workflowGates:ALL};
  assert.throws(()=>P.serviceTransition(invalidNew,"design"),/اعتماد العميل/);
});

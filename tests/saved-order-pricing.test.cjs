const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const slice=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const pricing=slice("/* BEGIN ORDER PRICE SAFETY */","/* END ORDER PRICE SAFETY */");
const compute=slice("function compute(","/* BEGIN ORDER PRICE SAFETY */");
const strip=slice("const strip=R=>","const pphOf=");
const save=slice("function saveJob(){","\nfunction dueChip(");
function setup(){
  const draft={editId:"j",name:"Synthetic",phone:"",paid:"0",due:"2026-12-18",printer:"p",parts:[{name:"Part",mat:0,spool:"s",w:"100",h:"2",qty:1}],labMin:"20",extra:"5",margin:"60"};
  const old={total:52,totalCost:32,w:100,h:2,q:1,cur:"AED",mat:"PLA",items:[{name:"Part",mat:"PLA",q:1,w:100,h:2}],adj:[["خصم سابق",-2]],bd:[["خامات",32]],kwh:1,pid:"p"};
  const state={draft:structuredClone(draft),jobs:[{id:"j",name:"Synthetic",d:structuredClone(draft),R:structuredClone(old),used:true,ded:[{id:"s",g:100}]}],spools:[{id:"s",left:900}],log:[]};
  const writes=[],messages=[],confirmations=[],stockCalls=[];
  const document={activeElement:null};
  const button=()=>({disabled:false,focus(){document.activeElement=this}});
  const cancel=button(),confirm=button(),close=button(),saveControl=button();
  const modal={hidden:true,addEventListener(type,fn){this[type]=fn},removeEventListener(type,fn){if(this[type]===fn)delete this[type]}};
  let cleanup=null;
  const controls={sheet:modal,sheetX:close,save:saveControl};
  const sheet=(title,html,mount)=>{confirmations.push(title+" "+html);modal.hidden=false;confirm.disabled=false;cleanup=mount({querySelector:sel=>sel.includes("cancel")?cancel:confirm})};
  const closeSheet=()=>{modal.hidden=true;const end=cleanup;cleanup=null;if(end)end()};
  close.onclick=closeSheet;
  const sandbox={...state,audit:[],histAdd(){},storageBlocked:false,rcpSum:()=>0,printers:[{id:"p",name:"Test",watt:0,price:0,life:1,maint:0}],mats:[{n:"PLA",p:200,d:1.24}],S:{kwh:0,labRate:60,fail:0,round:1,minOrder:20,q1:0,q2:0,q3:0,rushPct:25,rushDays:2,customFee:10,cur:"AED"},num:(v,f=0)=>{const n=parseFloat(v);return Number.isFinite(n)&&n>=0?n:f},daysTo:()=>1,fmt:(v,n)=>Number(v).toFixed(n),clone:x=>JSON.parse(JSON.stringify(x)),uid:()=>"new",today:()=>"2026-12-17",window:{confirm(){throw Error("native dialog must not be used")}},document,$:id=>controls[id],esc:String,sheet,closeSheet,toast:m=>messages.push(m),fillTop(){},recalc(){},refreshAll(){},persistEntries(entries){writes.push(JSON.parse(JSON.stringify(entries)))},K:{jobs:"jobs",draft:"draft",spl:"spl",log:"log",audit:"audit"},restoreStock(j){stockCalls.push("restore");j.used=false;sandbox.spools[0].left+=100},useStock(j){stockCalls.push("use");j.used=true;sandbox.spools[0].left-=120}};
  vm.createContext(sandbox);vm.runInContext(compute+"\n"+pricing+"\n"+strip+"\n"+save,sandbox);
  return {sandbox,old,writes,messages,confirmations,stockCalls,document,modal,cancel,confirm,close,saveControl};
}
const snap=x=>JSON.stringify([x.sandbox.jobs,x.sandbox.draft,x.sandbox.spools,x.sandbox.log]);
test("contact-only edit preserves agreed price, cost, currency and historic adjustments when rush/settings change",()=>{
  const x=setup();x.sandbox.draft.phone="synthetic-new";x.sandbox.draft.name="Edited name";
  assert.equal(x.sandbox.compute(x.sandbox.draft).total,90);
  const q=x.sandbox.quoteState();assert.equal(q.preserved,true);assert.equal(q.R.total,52);assert.equal(q.R.totalCost,32);assert.equal(q.R.adj[0][1],-2);assert.equal(q.R.parts[0][1],32);
  x.sandbox.saveJob();assert.equal(x.sandbox.jobs[0].R.total,52);assert.equal(x.sandbox.jobs[0].phone,"synthetic-new");assert.equal(x.confirmations.length,0);assert.equal(x.stockCalls.length,0);assert.deepEqual(x.writes[0].map(e=>e[0]),["jobs","draft","audit"]);
});
test("payment-only edit is rejected without changing saved price or stock",()=>{const x=setup();x.sandbox.draft.paid="20";x.sandbox.saveJob();assert.equal(Number(x.sandbox.jobs[0].paid||0),0);assert.equal(x.sandbox.jobs[0].R.total,52);assert.equal(x.sandbox.spools[0].left,900);assert.equal(x.stockCalls.length,0)});
test("historical currency stays unchanged when current currency changes",()=>{const x=setup();x.sandbox.S.cur="SAR";const q=x.sandbox.quoteState();assert.equal(q.R.cur,"AED");assert.equal(x.sandbox.quoteMoney(q.R,q.R.total),"52.00 AED");x.sandbox.saveJob();assert.equal(x.sandbox.jobs[0].R.cur,"AED")});
test("intentional reprice prompts user; cancelling writes nothing",()=>{const x=setup();x.sandbox.draft.reprice=true;const before=snap(x);x.sandbox.saveJob();assert.equal(x.writes.length,0);assert.equal(x.document.activeElement,x.cancel);x.cancel.onclick();assert.equal(snap(x),before);assert.equal(x.writes.length,0);assert.equal(x.confirmations.length,1);assert.match(x.confirmations[0],/52\.00 AED/);assert.match(x.confirmations[0],/90\.00 AED/);assert.equal(x.document.activeElement,x.saveControl)});
test("accepted reprice stores new amount, clears transient flag, preserves stock",()=>{const x=setup();x.sandbox.draft.reprice=true;x.sandbox.saveJob();assert.equal(x.writes.length,0);x.confirm.onclick();assert.equal(x.confirmations.length,1);assert.equal(x.sandbox.jobs[0].R.total,90);assert.equal(x.sandbox.draft.reprice,undefined);assert.equal(x.sandbox.jobs[0].d.reprice,undefined);assert.equal(x.stockCalls.length,0);assert.equal(x.sandbox.quoteState().preserved,true)});
test("changed quantity requires confirmation and updates stock transactionally",()=>{const x=setup();x.sandbox.draft.parts[0].qty=2;assert.equal(x.sandbox.quoteState().preserved,false);x.sandbox.saveJob();assert.equal(x.stockCalls.length,0);x.confirm.onclick();assert.equal(x.confirmations.length,1);assert.deepEqual(x.stockCalls,["restore","use"]);assert.deepEqual(x.writes[0].map(e=>e[0]),["jobs","draft","spl","log","audit"])});
test("changing only display name of part preserves pricing and updates stored item name",()=>{const x=setup();x.sandbox.draft.parts[0].name="Renamed";x.sandbox.saveJob();assert.equal(x.sandbox.jobs[0].R.total,52);assert.equal(x.sandbox.jobs[0].R.items[0].name,"Renamed");assert.equal(x.stockCalls.length,0)});
test("allocating another spool retains price but updates material deduction",()=>{const x=setup();x.sandbox.draft.parts[0].spool="other";x.sandbox.saveJob();assert.equal(x.sandbox.jobs[0].R.total,52);assert.deepEqual(x.stockCalls,["restore","use"]);assert.equal(x.confirmations.length,0)});
test("deposit and equivalent numeric strings do not trigger repricing",()=>{const x=setup();x.sandbox.draft.parts[0].w="100.0";x.sandbox.draft.margin=60;x.sandbox.draft.disc="0";x.sandbox.draft.paid="10";assert.equal(x.sandbox.quoteState().preserved,true)});
test("changed due date recalculates and requires consent when amounts differ",()=>{const x=setup();x.sandbox.draft.due="2026-12-25";assert.equal(x.sandbox.quoteState().preserved,false);x.sandbox.saveJob();assert.equal(x.confirmations.length,1)});
test("failed save rolls back pending repricing and remains available for retry",()=>{const x=setup();x.sandbox.draft.reprice=true;x.sandbox.persistEntries=()=>{throw Error("quota")};const before=snap(x);x.sandbox.saveJob();x.confirm.onclick();assert.equal(snap(x),before);assert.equal(x.sandbox.draft.reprice,true);assert.match(x.messages.at(-1),/ما انحفظ/);assert.equal(x.stockCalls.length,0)});

test("repricing modal detects changed input and requires fresh consent",()=>{const x=setup();x.sandbox.draft.reprice=true;x.sandbox.saveJob();x.sandbox.draft.parts[0].w="130";x.confirm.onclick();assert.equal(x.writes.length,0);assert.equal(x.sandbox.jobs[0].R.total,52);assert.match(x.messages.at(-1),/اعتمدها من جديد/);x.sandbox.saveJob();x.confirm.onclick();assert.equal(x.writes.length,1);assert.notEqual(x.sandbox.jobs[0].R.total,52)});
test("closing dialog invalidates captured approval even if stale callback is called",()=>{const x=setup();x.sandbox.draft.reprice=true;x.sandbox.saveJob();const stale=x.confirm.onclick;x.close.onclick();stale();assert.equal(x.writes.length,0);assert.equal(x.modal.hidden,true)});
test("double acceptance cannot commit or deduct stock twice",()=>{const x=setup();x.sandbox.draft.parts[0].qty=2;x.sandbox.saveJob();const click=x.confirm.onclick;click();click();assert.equal(x.writes.length,1);assert.deepEqual(x.stockCalls,["restore","use"])});
test("confirmation shows old and new cost; keyboard focus is contained",()=>{const x=setup();x.sandbox.draft.reprice=true;x.sandbox.saveJob();assert.match(x.confirmations[0],/32\.00 AED/);assert.match(x.confirmations[0],/التكلفة الجديدة/);x.confirm.focus();let prevented=false;x.modal.keydown({key:"Tab",shiftKey:false,preventDefault(){prevented=true}});assert.equal(prevented,true);assert.equal(x.document.activeElement,x.close);x.modal.keydown({key:"Tab",shiftKey:true,preventDefault(){}});assert.equal(x.document.activeElement,x.confirm);x.cancel.onclick();assert.equal(x.modal.keydown,undefined)});

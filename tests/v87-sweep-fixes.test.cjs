// Regression tests for the 2026-12-22 completion-sweep fixes:
//  1) useStock reports shortages to its caller (setStatus surfaces them in its
//     own toast — previously the shortage toast was replaced in the same tick
//     and could never be seen), including colour-purge shortages, which were
//     entirely silent.
//  2) Restoring a backup keeps the `job` link on audit entries (the merge
//     used to rebuild entries as {id,t,by,role,text} and drop it).
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");

/* ---------- 1) useStock shortage reporting ---------- */
const stockSrc=app.slice(app.indexOf("function useStock(j,silent){"),app.indexOf("\nfunction restoreStock"));
assert.ok(stockSrc.includes("return short"));
function stockSetup(spools){
  const toasts=[],logs=[];
  const sandbox={
    mats:[{n:"PLA",d:1.24,p:120},{n:"PETG",d:1.27,p:95}],
    spools:JSON.parse(JSON.stringify(spools)),
    num:(v,def=0)=>{const x=parseFloat(v);return isFinite(x)&&x>=0?x:def},
    purgeOf:d=>d&&d.purge!=null&&d.purge!==""?sandbox.num(d.purge):0,
    addLog:e=>logs.push(e),
    toast:t=>toasts.push(t),
    gtxt:g=>g+" g",
  };
  vm.createContext(sandbox);
  vm.runInContext(stockSrc+"\nthis.useStock=useStock;",sandbox);
  return {sandbox,toasts,logs};
}
const job=(parts,purge)=>({id:"j1",name:"Sweep",d:{parts,purge}});
test("shortage is returned to the caller and not toasted when silent",()=>{
  const {sandbox,toasts}=stockSetup([{id:"s1",mat:"PLA",color:"",left:150,size:1000}]);
  const j=job([{mat:0,spool:"",w:"200",qty:1}]);
  const short=sandbox.useStock(j,true);
  assert.equal(JSON.stringify(short),JSON.stringify([{mat:"PLA",g:50}]));
  assert.equal(sandbox.spools[0].left,0);
  assert.equal(j.ded.reduce((a,d)=>a+d.g,0),150);
  assert.equal(toasts.length,0);
});
test("shortage still toasts when not silent (direct callers)",()=>{
  const {sandbox,toasts}=stockSetup([{id:"s1",mat:"PLA",color:"",left:150,size:1000}]);
  sandbox.useStock(job([{mat:0,spool:"",w:"200",qty:1}]),false);
  assert.equal(toasts.length,1);
  assert.match(toasts[0],/ناقص/);
});
test("sufficient stock returns no shortages and deducts fully",()=>{
  const {sandbox}=stockSetup([{id:"s1",mat:"PLA",color:"",left:500,size:1000}]);
  const j=job([{mat:0,spool:"",w:"200",qty:2}]);
  assert.equal(JSON.stringify(sandbox.useStock(j,true)),"[]");
  assert.equal(sandbox.spools[0].left,100);
});
test("purge shortage is reported too (was completely silent)",()=>{
  const {sandbox}=stockSetup([{id:"s1",mat:"PLA",color:"",left:12,size:1000}]);
  const j=job([{mat:0,spool:"",w:"10",qty:1}],"20");
  const short=sandbox.useStock(j,true);
  assert.equal(JSON.stringify(short),JSON.stringify([{mat:"PLA",g:18,purge:1}]));
  assert.equal(sandbox.spools[0].left,0);
});

/* ---------- 2) audit job link survives a restore ---------- */
const block=app.slice(app.indexOf("/* BEGIN BACKUP SAFETY HELPERS */"),app.indexOf('\n$("reset").onclick='));
assert.ok(block.includes("function applyImportedBackup"));
function backupSetup(){
  const keys=["set","mats","prn","spl","logo","draft","jobs","log","shop","prod","exp","inv","pro","audit"];
  const elements={};
  const values=new Map();
  const storage={getItem:k=>values.has(k)?values.get(k):null,setItem(k,v){values.set(k,v)},removeItem:k=>values.delete(k)};
  const state={S:{emptyG:250,cur:"AED"},mats:[{n:"PLA",d:1.24,p:100}],printers:[{id:"p",name:"Test"}],spools:[{id:"s1",mat:"PLA",left:100}],logo:"",draft:{printer:"p",parts:[]},jobs:[],log:[],shop:[],prods:[],exps:[],invs:[],pro:{users:[],cur:"",tasks:[]},audit:[]};
  const sandbox={PRO:require("../pro.js"),storageBlocked:false,blockStorage(){sandbox.storageBlocked=true},...JSON.parse(JSON.stringify(state)),SET_DEF:JSON.parse(JSON.stringify(state.S)),K:Object.fromEntries(keys.map(k=>[k,k])),localStorage:storage,clone:x=>JSON.parse(JSON.stringify(x)),num:(x,def=0)=>Number.isFinite(parseFloat(x))&&parseFloat(x)>=0?parseFloat(x):def,today:()=>"2026-01-01",EXP_CATS:[],migrateJob:()=>{},esc:x=>String(x).replace(/</g,"&lt;"),fillSettings(){},fillTop(){},renderParts(){},recalc(){},refreshAll(){},toast:()=>{},closeSheet:()=>{},sheet:()=>{},$:(id)=>elements[id]??(elements[id]={addEventListener(){}})};
  vm.createContext(sandbox);
  vm.runInContext(block+"\nthis.apply=applyImportedBackup;",sandbox);
  const map={set:"S",mats:"mats",prn:"printers",spl:"spools",logo:"logo",draft:"draft",jobs:"jobs",log:"log",shop:"shop",prod:"prods",exp:"exps",inv:"invs",pro:"pro",audit:"audit"};
  for(const [k,v] of Object.entries(map))storage.setItem(k,JSON.stringify(state[v]));
  return {sandbox,storage};
}
test("restored audit entries keep their job link; entries without one stay without",()=>{
  const {sandbox}=backupSetup();
  const d={app:"print3d-calc",v:7,S:{emptyG:250,cur:"AED"},mats:[{n:"PLA",d:1.24,p:100}],printers:[{id:"p",name:"Test"}],spools:[{id:"s1",mat:"PLA",left:100}],jobs:[],exps:[],invs:[],
    audit:[{id:"a1",t:200,by:"Sara",role:"owner",job:"job-42",text:"job-42: إنشاء الطلب"},{id:"a2",t:100,by:"",role:"owner",text:"عملية عامة"}]};
  sandbox.apply(d);
  const a1=sandbox.audit.find(a=>a.id==="a1"), a2=sandbox.audit.find(a=>a.id==="a2");
  assert.equal(a1.job,"job-42");
  assert.equal(a1.text,"job-42: إنشاء الطلب");
  assert.ok(!("job" in a2));
});

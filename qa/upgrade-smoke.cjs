// Upgrade check: data written by an older release must open in this build
// without loss. Run: JSDOM_PATH=.../jsdom node qa/upgrade-smoke.cjs <old-release-dir> <this-repo-dir>
// BASELINE NOTE (V8.6.1): the seeding flow below drives the smart-order sheet
// ([data-service="3d"]), which exists from V8.5.x onward — so <old-release-dir>
// must be a V8.5.5 tree (the PR #37 base), NOT v7.4/main (v7.4 has no such
// sheet and the seeding step cannot run against it). v7.4-format DATA opening
// in this build is covered separately by driving v7.4's own save flow.
// Simulation only (jsdom); a real iPhone over real data is still needed.
"use strict";
const {JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||"jsdom");
const fs=require("fs"),path=require("path");
const [oldDir,newDir]=process.argv.slice(2);
const errors=[];const ok=(c,m)=>{if(!c)errors.push("FAIL: "+m);else console.log("ok -",m)};
function page(dir,store,hash){
  const vc=new VirtualConsole();vc.on("jsdomError",e=>{const m=String(e.message||e);if(!/Not implemented: navigation/.test(m))errors.push(path.basename(dir)+" jsdom: "+m)});
  const html=fs.readFileSync(path.join(dir,"index.html"),"utf8").replace(/<script src="([^"]+)"><\/script>/g,(m,src)=>`<script>${fs.readFileSync(path.join(dir,src),"utf8")}<\/script>`);
  const dom=new JSDOM(html,{url:"https://talalalshamsi.github.io/print3d-calc/#"+(hash||"home"),runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.HTMLCanvasElement.prototype.getContext=()=>null;for(const k in store)w.localStorage.setItem(k,store[k])}});
  return dom.window;
}
const dump=w=>{const o={};for(let i=0;i<w.localStorage.length;i++){const k=w.localStorage.key(i);o[k]=w.localStorage.getItem(k)}return o};
const type=(w,el,v)=>{el.value=v;el.dispatchEvent(new w.Event("input",{bubbles:true}))};
// 1) old release: spool, two orders, one moved to printing (stock deducted), one paid deposit
const seed={"p3dcalc_spools_v1":JSON.stringify([{id:"s1",mat:"PLA",color:"أبيض",left:1000,size:1000,empty:250}])};
let w=page(oldDir,seed,"calc"),d=w.document;
const ver=d.getElementById("ver").textContent;
const seedOrders=[["Synthetic old A","100"],["Synthetic old B","40"]];
for(const [index,[name,g]] of seedOrders.entries()){
  const p=d.querySelector(".part");type(w,p.querySelector('[data-k="w"]'),g);type(w,p.querySelector('[data-k="h"]'),"1");type(w,d.getElementById("jobName"),name);
  if(name.endsWith("B"))type(w,d.getElementById("paid"),"10");
  d.getElementById("save").click();
  if(index<seedOrders.length-1){
    d.getElementById("newOrder").click();
    d.querySelector('#sheetBody [data-service="3d"]').click();
    type(w,d.querySelector('#sheetBody [data-customer]'),"Synthetic next order");
    d.querySelector('#sheetBody [data-next]').click();
  }
}
w.location.hash="orders";w.dispatchEvent(new w.HashChangeEvent("hashchange"));
const sel=[...d.querySelectorAll("#saved li")].find(li=>/Synthetic old A/.test(li.textContent)).querySelector("select.st");
sel.value="printing";sel.dispatchEvent(new w.Event("change",{bubbles:true}));
const old=dump(w);const oldJobs=JSON.parse(old.p3dcalc_jobs_v1),oldSp=JSON.parse(old.p3dcalc_spools_v1);
ok(oldJobs.length===2,`old release ${ver} saved 2 orders`);ok(oldSp[0].left===900,"old release deducted 100 g when printing");
// 2) this build opens the same storage
const w2=page(newDir,old,"orders"),d2=w2.document;
ok(!d2.getElementById("storageRecovery"),"new build opens old data without the rescue screen");
const after=dump(w2),jobs=JSON.parse(after.p3dcalc_jobs_v1),sp=JSON.parse(after.p3dcalc_spools_v1);
ok(jobs.length===2&&jobs.every(j=>oldJobs.some(o=>o.id===j.id&&o.R.total===j.R.total&&o.paid===j.paid&&o.st===j.st)),"orders, prices, payments and statuses unchanged");
ok(sp[0].left===900,"stock not deducted again on upgrade");
ok(d2.querySelectorAll("#saved li[data-id]").length===2,"both orders visible in the new build");
for(const k of Object.keys(old))ok(k in after,"key kept: "+k);
// 3) continue the old printing order in the new build: no double deduction
const li=[...d2.querySelectorAll("#saved li")].find(x=>/Synthetic old A/.test(x.textContent));
const s2=li.querySelector("select.st");s2.value="ready";s2.dispatchEvent(new w2.Event("change",{bubbles:true}));
ok(JSON.parse(w2.localStorage.getItem("p3dcalc_spools_v1"))[0].left===900,"old printing order → ready: no second deduction");
console.log(errors.length?"\n"+errors.join("\n"):"\nALL OK");process.exit(errors.length?1:0);

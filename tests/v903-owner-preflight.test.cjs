"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,".."),src=fs.readFileSync(path.join(root,"app.js"),"utf8");
const helper=src.slice(src.indexOf("function hasPricingInput("),src.indexOf("\nfunction showJobErr("));
const gate=src.slice(src.indexOf("function shopGate(done){"),src.indexOf("\nfunction openWA("));
const ready=vm.runInNewContext(helper+";hasPricingInput",{num:v=>{const x=parseFloat(v);return Number.isFinite(x)&&x>=0?x:0}});
test("empty, waste and overhead-only drafts cannot constitute pricing inputs",()=>{
 for(const d of [null,{}, {parts:[]}, {parts:[{}]}, {purge:"200",labMin:"20",extra:"50",parts:[{w:"0",h:"0"}]},{parts:[{w:"-1",h:"Infinity"}]}])assert.equal(ready(d),false);
});
test("weight-only, time-only and split multicolour inputs remain accepted",()=>{
 for(const parts of [[{w:"20"}],[{h:"1.5"}],[{w:"20",h:"1"},{w:"10",h:"0"}]])assert.equal(ready({parts}),true);
});
test("identity consent is consumed once and a dismissed or replaced gate cannot run",()=>{
 let clean=null,buttons={},calls=0;
 const ctx={S:{shopName:"",shopWa:""},location:{hash:""},closeSheet(){if(clean)clean();clean=null},sheet(title,html,mount){ctx.closeSheet();buttons={setup:{},once:{}};clean=mount({querySelector:s=>s.includes("setup")?buttons.setup:buttons.once})}};
 vm.createContext(ctx);vm.runInContext(gate,ctx);
 const request=()=>ctx.shopGate(()=>calls++);
 request();const held=buttons.once;held.onclick();held.onclick();assert.equal(calls,1);
 request();const cancelled=buttons.once;ctx.closeSheet();cancelled.onclick();assert.equal(calls,1);
 request();const replaced=buttons.once;request();replaced.onclick();assert.equal(calls,1);buttons.once.onclick();assert.equal(calls,2);
 request();const setup=buttons.setup,expired=buttons.once;setup.onclick();expired.onclick();assert.equal(ctx.location.hash,"settings");assert.equal(calls,2);
 ctx.S.shopName="Synthetic";ctx.S.shopWa="971500000000";request();assert.equal(calls,3);
});
let jsdom;try{jsdom=require(process.env.JSDOM_PATH||"jsdom")}catch{}
test("real application DOM: empty quote, all exits, stock states, permission and old-date save",{skip:!jsdom},async()=>{
 const {JSDOM,ResourceLoader,VirtualConsole}=jsdom;
 class Loader extends ResourceLoader{fetch(url){const m=url.match(/\/print3d-calc\/([\w.-]+\.js)$/);return Promise.resolve(m?fs.readFileSync(path.join(root,m[1])):Buffer.from(""))}}
 const errors=[],vc=new VirtualConsole();vc.on("jsdomError",e=>{if(!/Not implemented: navigation/.test(e.message))errors.push(e.message)});
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script src="([^"]+)"><\/script>/g,(_,f)=>`<script>${f==="app.js"?src.replace(/}\s*$/,"window.__preflight=code=>eval(code);\n}"):fs.readFileSync(path.join(root,f),"utf8")}</script>`);
 const dom=new JSDOM(html,{url:"https://talalalshamsi.github.io/print3d-calc/#home",runScripts:"dangerously",resources:new Loader(),pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.TextEncoder=TextEncoder;w.document.fonts={load:async()=>[]};w.__opened=[];w.open=u=>{w.__opened.push(u);return{}};Object.defineProperty(w.navigator,"clipboard",{value:{writeText:async t=>w.__copied.push(t)}});w.__copied=[]}});
 const w=dom.window,d=w.document,$=id=>d.getElementById(id),ev=code=>w.__preflight(code),nav=h=>{w.location.hash=h;w.dispatchEvent(new w.HashChangeEvent("hashchange"))},type=(e,v)=>{e.value=v;e.dispatchEvent(new w.Event("input",{bubbles:true}))},jobs=()=>JSON.parse(w.localStorage.getItem("p3dcalc_jobs_v1")||"[]");
 try{
  nav("calc");const part=d.querySelector(".part");
  for(const id of ["price","cost","profit","pph","cost2"])assert.equal($(id).textContent,"—",id);
  assert.equal($("legend").children.length,0);assert.equal($("priceSub").textContent,"أدخل وزن القطعة أو وقتها لعرض السعر");
  type($("jobName"),"Synthetic");type($("purge"),"200");type($("extra"),"50");type($("labMin"),"60");
  assert.equal($("price").textContent,"—");
  for(const id of ["wa","img","copy","save"]){$(id).click();assert.ok($("sheet").hidden,id+" no identity prompt for empty calculation");assert.ok(!$("jobErr").hidden,id+" gives corrective error");assert.match($("jobErr").textContent,id==="save"?/حفظ الطلب/:/مشاركة العرض/);assert.equal(jobs().length,0)}
  assert.equal(w.__opened.length,0);assert.equal(w.__copied.length,0);assert.ok($("imgModal").hidden);
  nav("home");assert.match($("resumeBtn").textContent,/بيانات التسعير ناقصة/);
  nav("stock");assert.match($("stockStats").textContent,/غير مسجل/);assert.match($("shopAuto").textContent,/المخزون غير مسجل/);assert.equal($("shopAuto").querySelectorAll(".good").length,0);
  ev('spools=[{id:"s",mat:"PLA",color:"Synthetic",left:0,size:1000}];S.minStock=0;mats.forEach(m=>m.min=0);renderStock()');
  assert.match($("shopAuto").textContent,/لا يوجد فلامنت متبقٍ|لازم تشتري|تحت الحد/);assert.equal($("shopAuto").querySelectorAll(".good").length,0);
  ev('spools[0].left=1000;renderStock()');assert.match($("shopAuto").textContent,/لا توجد تنبيهات شراء للبكرات المسجلة/);
  nav("calc");type(part.querySelector('[data-k="w"]'),"100");
  assert.notEqual($("price").textContent,"—");assert.match($("priceSub").textContent,/تقدير مبدئي/);assert.ok($("jobErr").hidden);
  $("copy").click();const once=d.querySelector("[data-gate-once]");assert.ok(once);once.click();once.click();await Promise.resolve();assert.equal(w.__copied.length,1);
  $("copy").click();const stale=d.querySelector("[data-gate-once]");assert.ok(stale);type(part.querySelector('[data-k="w"]'),"101");stale.click();assert.equal(w.__copied.length,1,"changed quote requires a new decision");
  $("copy").click();const denied=d.querySelector("[data-gate-once]");ev('pro.users.push({id:"qa-prod",name:"QA production",role:"production"});pro.cur="qa-prod"');denied.click();assert.equal(w.__copied.length,1,"role rechecked after consent");
  $("save").click();$("wa").click();assert.equal(jobs().length,0);assert.equal(w.__opened.length,0);
  ev('pro.cur=""');nav("calc");type(part.querySelector('[data-k="h"]'),"1");type($("due"),"2020-01-01");assert.ok(!$("dueWarn").hidden);$("save").click();assert.equal(jobs().length,1);assert.equal(jobs()[0].due,"2020-01-01");
  ev('spools=[];renderStock()');assert.match($("shopAuto").textContent,/المخزون غير مسجل/);assert.ok($("shopAuto").querySelector(".srow"),"real order shortage retained when inventory unregistered");
  await new Promise(r=>setTimeout(r,800)); // allow queued UI refreshes before closing the DOM
  assert.deepEqual(errors,[]);
 }finally{w.close()}
});

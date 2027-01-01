// Real Chromium + real Worker on a synthetic in-memory D1 adapter.
// The adapter translates localhost Origin to the Worker app origin.
// No production call, token, database, or real device is used.
"use strict";
const {chromium}=require("playwright"),{DatabaseSync}=require("node:sqlite"),fs=require("node:fs"),http=require("node:http"),path=require("node:path"),{pathToFileURL}=require("node:url"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,".."),workerDir=process.env.WORKER_DIR;
if(!workerDir)throw Error("Set WORKER_DIR to the isolated worker source checkout");
const K={expenses:"p3dcalc_expenses_v1",jobs:"p3dcalc_jobs_v1",docs:"p3dcalc_invoices_v1",pro:"p3dcalc_pro_v1",device:"p3dcalc_pro_device_v1"};
let n=0;function ok(c,m){assert.ok(c,m);console.log("ok - "+m);n++}
function database(){
 const raw=new DatabaseSync(":memory:");
 return {raw,prepare(sql){let a=[];const s={bind(...v){a=v;return s},async first(){return raw.prepare(sql).get(...a)||null},async all(){return {results:raw.prepare(sql).all(...a)}},async run(){const q=raw.prepare(sql).run(...a);return {meta:{changes:Number(q.changes)}}}};return s},async batch(stmts){raw.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());raw.exec("COMMIT");return out}catch(e){raw.exec("ROLLBACK");throw e}}};
}
(async()=>{
 const {default:worker}=await import(pathToFileURL(path.resolve(workerDir,"worker-final.js")).href);
 const {makeHash}=await import(pathToFileURL(path.resolve(workerDir,"tools/hash-password.mjs")).href),password="synthetic-e2e-password-0123456789";
 const env={DB:database(),ADMIN_TOKEN:"synthetic-admin-token-0123456789",SYNC_READ_TOKEN:"synthetic-read-token-0123456789",ADMIN_PASSWORD_HASH:makeHash(password),ADMIN_SESSION_SECRET:"synthetic-session-secret-0123456789",PRO_FINANCE_CHECK_ENABLED:"1"};
 env.DB.raw.exec(fs.readFileSync(path.resolve(workerDir,"migrations/finance-check-v1.sql"),"utf8"));
 let calls=0;const posted=[];
 const server=http.createServer((req,res)=>{try{const u=new URL(req.url,"http://localhost"),f=path.resolve(root,"."+decodeURIComponent(u.pathname)+(u.pathname.endsWith("/")?"index.html":""));if(!f.startsWith(root+path.sep)||f.includes(path.sep+".git"+path.sep))return res.writeHead(403).end();const mime={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".webmanifest":"application/manifest+json",".woff2":"font/woff2"};res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream"}).end(fs.readFileSync(f))}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
 try{
  async function device(name,amount,extra){
   const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
   await context.route("**/*",async route=>{
    const req=route.request(),u=new URL(req.url());if(req.url().startsWith(base+"/"))return route.continue();
    if(u.hostname!=="incira-orders-api.almazaji-ad.workers.dev"||!["/pro/login","/pro/devices","/pro/finance-check"].includes(u.pathname))return route.abort();
    if(u.pathname==="/pro/finance-check"&&req.method()!=="OPTIONS"){calls++;if(req.method()==="POST")posted.push(JSON.parse(req.postData()))}
    const h=new Headers(req.headers());h.set("Origin","https://talalalshamsi.github.io");h.set("CF-Connecting-IP","203.0.113.9");
    const r=await worker.fetch(new Request("https://example.invalid"+u.pathname+u.search,{method:req.method(),headers:h,body:req.postData()??undefined}),env,{waitUntil(){}});
    const headers=Object.fromEntries(r.headers.entries());headers["access-control-allow-origin"]=base;
    await route.fulfill({status:r.status,headers,body:r.status===204?"":await r.text()});
   });
   await context.addInitScript(({K,name,amount,extra})=>{
    if(localStorage.getItem("qa-fin-seed"))return;localStorage.setItem("qa-fin-seed","1");
    localStorage.setItem(K.expenses,JSON.stringify([{id:"same-expense",title:"Private test "+name,amt:amount,cur:"AED",t:"2027-01-01"},...(extra?[{id:"remote-only",title:"Synthetic",amt:2,cur:"AED",t:"2027-01-01"}]:[])]));
    localStorage.setItem(K.pro,JSON.stringify({cur:"owner",users:[{id:"owner",name:"QA owner",role:"owner"},{id:"production",name:"QA production",role:"production"}],serviceDrafts:[]}));
   },{K,name,amount,extra});
   const p=await context.newPage();p.setDefaultTimeout(9000);p.on("dialog",d=>d.accept());
   await p.goto(base+"/#settings");await p.locator("#devPass").fill(password);await p.locator("#devName").fill(name);await p.locator("#devLogin").click();await p.locator("#devLogout").waitFor();
   ok(/^pd1\./.test(await p.evaluate(K=>localStorage.getItem(K.device),K)),"real Worker authenticated "+name);
   await p.evaluate(()=>location.hash="finance");await p.locator("#v-finance").waitFor();await p.locator("#financeCheckCard").evaluate(x=>x.open=true);
   return {p,context};
  }
  const a=await device("QA phone",10,false),b=await device("QA desktop",12,true);
  ok(calls===0,"no automatic finance requests from startup, navigation or login");
  const snapshot=async p=>p.evaluate(K=>[K.expenses,K.jobs,K.docs].map(k=>localStorage.getItem(k)),K),beforeA=await snapshot(a.p),beforeB=await snapshot(b.p);
  for(const {p} of [a,b]){await p.locator("#financeCheckPublish").click();await p.waitForFunction(()=>document.getElementById("financeCheckStatus").textContent.includes("تم رفع بصمة"))}
  ok(posted.length===2&&posted.every(x=>x.manifest.records.every(r=>Object.keys(r).sort().join(",")==="digest,id,kind")),"upload contains only bounded fingerprints");
  await a.p.locator("#financeCheckList").click();await a.p.waitForFunction(()=>document.querySelector("#financeCheckDevices button[data-fin-check]"));
  await a.p.locator("#financeCheckDevices button[data-fin-check]").click();await a.p.waitForFunction(()=>document.getElementById("financeCheckStatus").textContent.includes("تمت المقارنة"));
  const totals=await a.p.locator("#financeCheckResult .kgrid b").allTextContents();ok(JSON.stringify(totals)===JSON.stringify(["0","0","1","1"]),"detects remote-only expense and changed amount");
  ok(JSON.stringify(await snapshot(a.p))===JSON.stringify(beforeA)&&JSON.stringify(await snapshot(b.p))===JSON.stringify(beforeB),"both devices' financial storage remains byte-for-byte unchanged");
  await a.p.locator("#userPill").click();await a.p.locator('#sheetBody [data-uid="production"]').click();await a.p.waitForFunction(()=>document.body.dataset.role==="production");
  ok(await a.p.locator("#financeCheckCard").evaluate(e=>e.hidden)&&!(await a.p.locator("#financeCheckResult").textContent()),"production role hides and clears finance comparison");
  const beforeCalls=calls;await a.p.evaluate(()=>document.getElementById("financeCheckPublish").click());await a.p.waitForTimeout(100);ok(calls===beforeCalls,"direct non-owner UI action sends nothing");
  env.PRO_FINANCE_CHECK_ENABLED="0";await b.p.locator("#financeCheckList").click();await b.p.waitForFunction(()=>document.getElementById("financeCheckStatus").textContent.includes("ليست متاحة"));
  ok(JSON.stringify(await snapshot(b.p))===JSON.stringify(beforeB),"server feature disabled reports unavailable without local mutations");
  ok(env.DB.raw.prepare("SELECT count(*) n FROM pro_finance_check").get().n===2,"only one manifest per owner device stored");
  await a.context.close();await b.context.close();
 }finally{await browser.close();await new Promise(r=>server.close(r))}
 console.log("ALL OK — "+n+" integrated browser assertions");
})().catch(e=>{console.error(e);process.exit(1)});

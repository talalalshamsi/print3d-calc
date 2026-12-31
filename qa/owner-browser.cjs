// Real Chromium test. Run with playwright installed in an isolated QA environment:
// NODE_PATH=/path/node_modules CHROMIUM_PATH=/path/chromium node qa/owner-browser.cjs
"use strict";
const {chromium}=require("playwright"),fs=require("node:fs"),path=require("node:path"),http=require("node:http"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,".."),mime={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".webmanifest":"application/manifest+json",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".wasm":"application/wasm",".gz":"application/gzip"};
const K={jobs:"p3dcalc_jobs_v1",docs:"p3dcalc_invoices_v1",pro:"p3dcalc_pro_v1",stock:"p3dcalc_spools_v1",products:"p3dcalc_products_v1",expenses:"p3dcalc_expenses_v1",audit:"p3dcalc_audit_v1"};
let count=0;
const ok=(c,m)=>{assert.ok(c,m);console.log("ok - "+m);count++};
async function run(){
 const server=http.createServer((req,res)=>{try{const u=new URL(req.url,"http://localhost"),f=path.resolve(root,"."+decodeURIComponent(u.pathname)+(u.pathname.endsWith("/")?"index.html":""));if(!f.startsWith(root+path.sep)||f.includes(path.sep+".git"+path.sep))return res.writeHead(403).end();const b=fs.readFileSync(f);res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream","Cache-Control":"no-cache"}).end(b)}catch{return res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:["--no-sandbox"]});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:"allow",locale:"ar-AE"});
  // All live services are unavailable by design. Never use real credentials or data.
  await context.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  await context.addInitScript(({K})=>{
   if(localStorage.getItem("owner-qa-seeded"))return;
   localStorage.setItem("owner-qa-seeded","1");
   localStorage.setItem(K.stock,JSON.stringify([{id:"qa-sp",mat:"PLA",color:"Synthetic blue",left:1000,size:1000,empty:250}]));
   localStorage.setItem(K.products,JSON.stringify([{id:"qa-prod",name:"QA finished keychain",mat:"PLA",w:10,h:0.5}]));
   localStorage.setItem(K.pro,JSON.stringify({cur:"owner",users:[{id:"owner",name:"QA Owner",role:"owner"},{id:"production",name:"QA Production",role:"production"},{id:"orders",name:"QA Orders",role:"orders"},{id:"finance",name:"QA Finance",role:"finance"}],serviceDrafts:[]}));
  },{K});
  const page=await context.newPage();page.setDefaultTimeout(7000);const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
  const el=s=>page.locator(s),read=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"null"),k);
  const click=async s=>{await el(s).click();await page.waitForTimeout(60)};
  const nav=async v=>{await page.evaluate(v=>location.hash=v,v);await el("#v-"+v).waitFor({state:"visible"});await page.waitForTimeout(100)};
  const close=async()=>{if(await el("#sheet").isVisible())await click("#sheetX")};
  const role=async r=>{await close();await click("#userPill");await click('#sheetBody [data-uid="'+r+'"]');await page.waitForFunction(r=>document.body.dataset.role===r,r)};
  const download=async s=>{const pending=page.waitForEvent("download");await click(s);return await pending};
  await page.goto(base+"/#home");await el("#homeHello").waitFor();ok(!(await el("#storageRecovery").count()),"mobile boot without recovery block");
  ok((await el("#ver").textContent()).startsWith("v9."),"Owner Edition starts");
  await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  ok((await page.evaluate(()=>caches.keys())).some(x=>x.startsWith("p3dcalc-")),"service worker installed and cache populated");
  for(const v of ["home","orders","stock","finance","clients","products","more","settings"]){await nav(v);ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"mobile layout "+v+" stays within viewport")}
  await nav("stock");await el("#ownerOpsCard").evaluate(e=>e.open=true);
  await click("#opsStockAdd");await el('#sheetBody [name="qty"]').fill("5");await el('#sheetBody [name="note"]').fill("QA made 5 units");await click("#sheetBody [data-ops-save]");
  let ops=(await read(K.pro)).ownerOps;ok(ops.events.length===1&&ops.events[0].delta===5&&(await read(K.stock))[0].left===1000,"finished stock recorded independently from filament");
  await click("#opsStockAdd");await el('#sheetBody [name="direction"]').selectOption("out");await el('#sheetBody [name="qty"]').fill("6");await el('#sheetBody [name="note"]').fill("QA oversell blocked");await click("#sheetBody [data-ops-save]");
  ok((await read(K.pro)).ownerOps.events.length===1,"finished stock cannot oversell");await close();
  await click("#opsStockAdd");await el('#sheetBody [name="direction"]').selectOption("out");await el('#sheetBody [name="qty"]').fill("2");await el('#sheetBody [name="note"]').fill("QA issued 2");await click("#sheetBody [data-ops-save]");
  ok((await el("#opsStock").textContent()).includes("3 حبة"),"finished stock quantity follows movements");
  await click("#opsSupplierAdd");await el('#sheetBody [name="name"]').fill("QA supplier");await el('#sheetBody [name="category"]').fill("Packaging");await el('#sheetBody [name="contact"]').fill("Synthetic contact");await click("#sheetBody [data-ops-save]");
  ops=(await read(K.pro)).ownerOps;const supplier=ops.events.find(x=>x.type==="supplier");ok(supplier.name==="QA supplier","supplier recorded");
  await click("#opsSupplierAdd");await el('#sheetBody [name="ref"]').selectOption(supplier.ref);await el('#sheetBody [name="archived"]').selectOption("1");await click("#sheetBody [data-ops-save]");ok((await el("#opsSuppliers").textContent()).includes("مؤرشف"),"supplier archived without deleting its history");
  await click("#opsMaintenanceAdd");await el('#sheetBody [name="hours"]').fill("438.2");await el('#sheetBody [name="interval"]').fill("50");await click("#sheetBody [data-ops-save]");ok((await el("#opsMaintenance").textContent()).includes("آخر صيانة غير معروفة"),"manual reading does not invent a previous service");
  await click("#opsMaintenanceAdd");await el('#sheetBody [name="action"]').selectOption("service");await el('#sheetBody [name="hours"]').fill("500");await click("#sheetBody [data-ops-save]");
  ok((await read(K.pro)).ownerOps.events.at(-1).action==="service"&&(await el("#opsMaintenance").textContent()).includes("50.0"),"actual manual service establishes next interval");
  await nav("calc");await el("#jobName").fill("QA print");await el(".part [data-k=w]").fill("100");await el(".part [data-k=h]").fill("2");await el("#due").fill("2020-01-01");
  ok(await el("#dueWarn").isVisible(),"past date warning rendered");ok(await el("#paid").evaluate(e=>e.readOnly),"calculator payment field is read only");
  await click("#save");let jobs=await read(K.jobs);ok(jobs.length===1&&jobs[0].due==="2020-01-01"&&jobs[0].paid===0,"past date saves without collecting money");
  const id=jobs[0].id;await nav("orders");const card='#saved [data-id="'+id+'"]';
  await el(card+" select.st").selectOption("confirmed");await page.waitForTimeout(100);
  await click(card+' [data-act="paid"]');ok((await read(K.jobs))[0].paid===0&&!(await read(K.docs)).length,"payment shortcut opens receipt form without writes");
  await el('#sheetBody [name="amt"]').fill("10");await click('#sheetBody [data-o="rcp"]');
  let docs=await read(K.docs);ok(docs.length===1&&docs[0].amt===10&&(await read(K.jobs))[0].paid===10,"partial receipt changes paid exactly once");
  const receipt=docs[0].id;
  await click('#sheetBody [data-o="inv"]');docs=await read(K.docs);ok(docs.length===2&&docs.some(x=>x.kind==="inv"),"invoice issued exactly once");
  const invoice=docs.find(x=>x.kind==="inv").id;
  await click('#sheetBody [data-doc="'+invoice+'"] [data-act="dpdf"]');
  ok(await el('#sheetBody [data-gate-once]').isVisible(),"incomplete shop identity intercepts actual PDF");
  const pdf=await download('#sheetBody [data-gate-once]');const pdfBytes=fs.readFileSync(await pdf.path());ok(pdfBytes.subarray(0,5).toString()==="%PDF-"&&pdfBytes.length>10000,"one-time continuation downloads real PDF");
  await click(card+' [data-act="inv"]');await click('#sheetBody [data-doc="'+invoice+'"] [data-act="dprint"]');
  ok(await el('#sheetBody [data-gate-once]').isVisible(),"next print PDF is intercepted again (no persistent exemption)");
  await close();await nav("home");ok((await el("#homeInvCount").textContent()).includes("1 فاتورة"),"home counts invoice and receipt");
  await click("#homeInvGo");await el("#v-finance").waitFor({state:"visible"});await page.waitForTimeout(150);ok(await el("#invCard").evaluate(e=>e.open),"home invoice card deep links with invoices expanded");
  ok((await el("#cashMonth").textContent()).includes("10.00"),"cash recognises received 10, not order value");
  await el("#ownerForecastCard").evaluate(e=>e.open=true);ok((await el("#ownerForecast").textContent()).includes("تسليم متأخر"),"owner sees outstanding amounts grouped by delivery");
  await el("#cashCard").evaluate(e=>e.open=true);await click("#spendAdd");await el('#sheetBody [name="title"]').fill("QA packaging");await el('#sheetBody [name="amt"]').fill("5.25");await click('#sheetBody [data-o="ok"]');
  ok((await read(K.expenses)).some(e=>e.title==="QA packaging"&&e.amt===5.25),"expense saved with precise cents");
  ok((await read(K.audit)).some(e=>e.text.includes("QA packaging")),"expense audit accompanies transaction");
  const priorExpense=await read(K.expenses),priorAudit=await read(K.audit);
  await click("#spendAdd");await el('#sheetBody [name="title"]').fill("QA rejected write");await el('#sheetBody [name="amt"]').fill("8");
  await page.evaluate(K=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===K.audit){Storage.prototype.setItem=original;throw new Error("synthetic one-time quota fault")}return original.call(this,k,v)}},K);
  await click('#sheetBody [data-o="ok"]');
  ok(JSON.stringify(await read(K.expenses))===JSON.stringify(priorExpense)&&JSON.stringify(await read(K.audit))===JSON.stringify(priorAudit),"expense and audit roll back together on storage failure");
  await close();


  // Void and persistent restoration both use the existing document ledger.
  await click('#invList [data-doc="'+receipt+'"] [data-act="dvoid"]');ok((await read(K.jobs))[0].paid===0&&(await read(K.docs)).find(x=>x.id===receipt).void,"void reverses recorded collection");
  await click('#invList [data-doc="'+receipt+'"] [data-act="dunvoid"]');ok((await read(K.jobs))[0].paid===10&&!(await read(K.docs)).find(x=>x.id===receipt).void,"restore collection applies exact amount once");
  await nav("orders");await click(card+' [data-act="del"]');ok((await read(K.jobs)).some(x=>x.id===id),"linked order cannot be deleted");
  await nav("home");await click("#startNew");await click('#sheetBody [data-service="event"]');
  await el('#sheetBody [data-name]').fill("QA service");await el('#sheetBody [data-price]').fill("200");await el('#sheetBody [data-cost]').fill("50");
  await click('#sheetBody [data-save]');await click('#sheetBody [data-confirm-now]');
  const svc=(await read(K.pro)).serviceDrafts.find(x=>x.name==="QA service");ok(svc&&svc.status==="confirmed"&&svc.paid===0,"service confirmed without implicit deposit");
  await close();await nav("orders");await el("#ownerType").selectOption("services");ok(await el("#ownerServices").isVisible()&&!(await el("#saved").isVisible()),"shared type filter shows service only");
  await role("finance");await nav("orders");await click('#ownerServices [data-svc-open="'+svc.id+'"]');
  await el('#sheetBody [data-owner-amt]').fill("100");await click('#sheetBody [data-owner-rcp]');ok((await read(K.pro)).serviceDrafts.find(x=>x.id===svc.id).paid===100,"finance issues receipt on another local profile's confirmed service");
  await click('#sheetBody [data-owner-inv]');ok((await read(K.docs)).some(x=>x.svc===svc.id&&x.kind==="inv"),"finance invoices confirmed service");
  await close();await role("production");await nav("home");ok(!(await el("#homeInvCard").isVisible())&&!(await el("#homeInvCount").textContent()),"production sees no invoice counter");
  ok(!(await el("#backupCard").isVisible()),"full backup hidden for production");
  ok(!(await el("#ownerOpsCard").isVisible())&&!(await el("#opsSuppliers").textContent()),"production does not see owner's private supplier data");
  await page.evaluate(()=>document.getElementById("opsSupplierAdd").click());ok(!(await el("#sheet").isVisible()),"non-owner cannot open supplier edit by direct click");
  await page.evaluate(()=>document.getElementById("spendAdd").click());ok(!(await el("#sheet").isVisible()),"non-finance cannot open expense form by direct click");

  let unauthorizedDownloads=0;const denied=()=>unauthorizedDownloads++;page.on("download",denied);await page.evaluate(()=>document.getElementById("expJson").click());await page.waitForTimeout(200);page.off("download",denied);ok(unauthorizedDownloads===0,"direct export handler refuses non-owner full backup");
  await nav("orders");await el("#ownerType").selectOption("all");ok(!(await el(card+' [data-act="open"]').count())&&!(await el(card+' [data-act="paid"]').count()),"production cannot edit or collect from order card");
  ok(!(await el("#homeMonth").textContent()).includes("القبض"),"production dashboard does not expose collection values");
  await page.evaluate(()=>location.hash="finance");await el("#v-home").waitFor();ok(!(await el("#v-finance").isVisible()),"production cannot navigate to finance");
  await role("orders");await nav("home");ok(!(await el("#homeInvCard").isVisible()),"orders role has no invoice card");
  await role("owner");await nav("clients");await el("#custCard").evaluate(e=>e.open=true);ok((await el("#custList2").textContent()).includes("QA print")&&(await el("#custList2").textContent()).includes("QA service"),"customer listing unifies print and services");
  await nav("settings");const backup=await download("#expJson");const backupFile=await backup.path();const contents=JSON.parse(fs.readFileSync(backupFile,"utf8"));ok(contents.jobs.some(x=>x.id===id)&&contents.invs.length>=4,"owner downloads actual data backup");
  await context.setOffline(true);await page.reload({waitUntil:"domcontentloaded"});await el("#ver").waitFor({state:"attached"});ok((await read(K.jobs))[0].id===id,"offline reload preserves existing orders");
  await context.setOffline(false);await nav("settings");await click('#langSeg [data-lang="en"]');await page.waitForFunction(()=>document.documentElement.dir==="ltr");ok((await el('.tabbar [data-v="orders"]').textContent()).includes("Orders"),"fresh English page is LTR and navigation translated");
  ok(errors.length===0,"no uncaught application exceptions in Chromium: "+errors.join(";"));
  await context.close();
  // Separate desktop storage. Restore the downloaded synthetic file into a fresh local profile.
  const desk=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
  await desk.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());const p=await desk.newPage();await p.goto(base+"/#settings");
  await p.locator("#impFile").setInputFiles({name:"synthetic-backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(contents))});
  await p.locator('#sheetBody [data-o="apply"]').waitFor();ok(JSON.parse(await p.evaluate(K=>localStorage.getItem(K.jobs),K)||"[]").length===0,"restore preview does not change data");
  await p.locator('#sheetBody [data-o="apply"]').click();await p.waitForTimeout(150);const restored=await p.evaluate(K=>({jobs:JSON.parse(localStorage.getItem(K.jobs)||"[]"),docs:JSON.parse(localStorage.getItem(K.docs)||"[]")}),K);
  ok(restored.jobs.some(x=>x.id===id&&x.paid===10)&&restored.docs.length===contents.invs.length,"fresh desktop restore preserves IDs, payments and documents");
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"desktop layout stays within viewport");
  const restoredOps=await p.evaluate(K=>JSON.parse(localStorage.getItem(K.pro)).ownerOps,K);
  ok(JSON.stringify(restoredOps)===JSON.stringify(contents.pro.ownerOps),"desktop backup restores operation journal exactly");
  await desk.close();
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
 console.log("ALL OK — "+count+" browser assertions");
}
run().catch(e=>{console.error(e);process.exit(1)});

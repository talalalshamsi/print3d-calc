"use strict";
// Dependency-free real Chromium smoke test. Localhost only, disposable browser profile,
// synthetic records, intercepted WhatsApp intents; never installs packages or deploys.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const http=require("node:http");
const {spawn,spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const bin=[process.env.CHROME_BIN,"google-chrome","google-chrome-stable","chromium","chromium-browser"].filter(Boolean).map(x=>{
  if(x.includes("/"))return fs.existsSync(x)?x:null;
  const r=spawnSync("which",[x],{encoding:"utf8"});return r.status===0?r.stdout.trim():null;
}).find(Boolean);
assert.ok(bin,"No preinstalled Chrome/Chromium — real browser test cannot run (no automatic installation)");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"incira-browser-")),downloads=path.join(tmp,"downloads");
fs.mkdirSync(downloads);
const mime={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".webmanifest":"application/manifest+json",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
let unavailable=false;
const server=http.createServer((req,res)=>{
  if(unavailable){res.destroy();return}
  const url=new URL(req.url,"http://127.0.0.1");
  if(url.pathname==="/__fixture"){res.setHeader("Content-Type","text/html");res.end("<!doctype html><title>INCIRA synthetic fixture</title>");return}
  const filename=path.resolve(root,"."+decodeURIComponent(url.pathname==="/"?"/index.html":url.pathname));
  if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){res.writeHead(404);res.end("missing");return}
  res.setHeader("Content-Type",mime[path.extname(filename)]||"application/octet-stream");res.setHeader("Cache-Control","no-store");fs.createReadStream(filename).pipe(res);
});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,ms=12000){let last;const end=Date.now()+ms;while(Date.now()<end){try{last=await fn();if(last)return last}catch(e){last=e.message}await pause(100)}throw Error(label+" timed out: "+String(last))}
async function connect(url){
  const ws=new WebSocket(url);await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
  let n=0;const pending=new Map(),errors=[];
  ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)}else if(m.method==="Runtime.exceptionThrown"){errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)}});
  return {ws,errors,call(method,params={}){return new Promise((resolve,reject)=>{const id=++n,timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timed out"))},12000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}))})}};
}
let browser,cdp;
const key={set:"p3dcalc_set_v4",mats:"p3dcalc_mats_v1",prn:"p3dcalc_printers_v1",spl:"p3dcalc_spools_v1",prod:"p3dcalc_products_v1",jobs:"p3dcalc_jobs_v1",draft:"p3dcalc_draft_v1",inv:"p3dcalc_invoices_v1",log:"p3dcalc_log_v1"};
async function run(){
  await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
  browser=spawn(bin,["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--no-first-run","--disable-default-apps","--disable-background-networking","--disable-component-update","--disable-sync","--metrics-recording-only","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--remote-debugging-port=0","--user-data-dir="+path.join(tmp,"profile"),"about:blank"],{stdio:["ignore","ignore","pipe"]});
  let stderr="";browser.stderr.on("data",d=>{stderr=(stderr+String(d)).slice(-4000)});browser.on("error",e=>{stderr+=String(e)});
  const portFile=path.join(tmp,"profile","DevToolsActivePort");
  let port;try{port=await until(()=>fs.existsSync(portFile)&&fs.readFileSync(portFile,"utf8").split("\n")[0],"Chrome startup")}catch(e){throw Error(e.message+"\n"+stderr)}
  const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
  const page=pages.find(x=>x.type==="page");assert.ok(page?.webSocketDebuggerUrl,"CDP page available");cdp=await connect(page.webSocketDebuggerUrl);
  const call=(m,p)=>cdp.call(m,p);
  const evalJS=async(expression)=>{const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  const js=JSON.stringify;
  const wait=(expr,label)=>until(()=>evalJS(expr),label);
  const click=async selector=>evalJS(`(()=>{const el=[...document.querySelectorAll(${js(selector)})].find(x=>!x.disabled&&x.getClientRects().length&&getComputedStyle(x).visibility!=="hidden");if(!el)throw Error("not interactable: "+${js(selector)});el.scrollIntoView({block:"center"});el.click();return true})()`);
  const set=async(selector,value,event="input")=>evalJS(`(()=>{const el=document.querySelector(${js(selector)});if(!el||el.disabled)throw Error("not available: "+${js(selector)});el.value=${js(value)};el.dispatchEvent(new Event(${js(event)},{bubbles:true}));return el.value})()`);
  const read=k=>evalJS(`JSON.parse(localStorage.getItem(${js(key[k])})||"null")`);
  const go=async(url,ready)=>{await call("Page.navigate",{url});await wait(`location.href===${js(url)}&&document.readyState==="complete"&&(${ready})`,"navigate "+url)};
  const route=async name=>{await click(`[data-v="${name}"]`);await wait(`location.hash===${js("#"+name)}&&!document.getElementById(${js("v-"+name)}).hidden`,"route "+name)};
  const appReady='document.querySelector("#ver")?.textContent==="v7.5.8"&&!document.querySelector("#storageRecovery")';
  const reload=async()=>{const epoch=await evalJS("performance.timeOrigin");await call("Page.reload");await wait('performance.timeOrigin!=='+epoch+'&&document.readyState==="complete"&&'+appReady,"application reload");await pause(200)};
  const mark=m=>console.log("BROWSER PASS:",m);
  await call("Page.enable");await call("Runtime.enable");await call("Network.enable");await call("DOM.enable");
  await call("Emulation.setDeviceMetricsOverride",{width:430,height:932,deviceScaleFactor:3,mobile:true,screenWidth:430,screenHeight:932});
  await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
  await call("Page.addScriptToEvaluateOnNewDocument",{source:'window.__inciraIntents=[];window.open=(url)=>{window.__inciraIntents.push(String(url));return {closed:false}};'});
  await call("Page.setDownloadBehavior",{behavior:"allow",downloadPath:downloads});
  const version=await call("Browser.getVersion");console.log("REAL BROWSER:",version.product,"| mobile viewport 430 × 932 | synthetic profile");
  await go(origin+"/__fixture",'document.title==="INCIRA synthetic fixture"');
  const fixtures={[key.set]:{shopName:"Synthetic shop",shopWa:"",cur:"AED",labRate:0,kwh:0,fail:0,vat:5,minOrder:0,rushPct:0},[key.mats]:[{n:"PLA",p:120,d:1.24}],[key.prn]:[{id:"p",name:"Synthetic",watt:0,price:0,life:1,maint:0}],[key.spl]:[{id:"blue",mat:"PLA",color:"Blue",left:1000,size:1000,empty:250},{id:"red",mat:"PLA",color:"Red",left:1000,size:1000,empty:250}],[key.prod]:[{name:"Synthetic charm",mat:"PLA",w:40,h:.5}]};
  await evalJS(`Object.entries(${js(fixtures)}).forEach(([k,v])=>localStorage.setItem(k,JSON.stringify(v)));true`);
  await go(origin+"/index.html#settings",appReady);
  assert.equal(await evalJS('innerWidth'),430);
  assert.equal(await evalJS('document.querySelectorAll("#shopWa").length'),1);
  await set("#shopWa","0500000000");assert.equal((await read("set")).shopWa,"0500000000");
  await reload();assert.equal(await evalJS('document.querySelector("#shopWa").value'),"0500000000");
  const link=await evalJS('document.querySelector("#olOpen").href');assert.ok(link.startsWith(origin+"/order.html#c="));mark("WhatsApp setting persisted across reload; order link enabled");
  await go(link,'!document.querySelector("#form").hidden&&document.querySelector(".pc")!==null');
  for(let i=0;i<3;i++)await click('.pc [data-d="1"]');
  assert.equal(await evalJS('document.querySelector("#sum").textContent'),"32.00 AED");
  await set("#cname","Synthetic buyer");await click("#send");
  const intents=await evalJS("window.__inciraIntents");assert.equal(intents.length,1);
  const wa=new URL(intents[0]);assert.equal(wa.hostname,"wa.me");assert.equal(wa.pathname,"/971500000000");const message=wa.searchParams.get("text");assert.match(message,/#P3D:/);mark("real customer page cart and intercepted WhatsApp order message (not sent)");
  await go(origin+"/index.html#calc",appReady);
  await click("#pasteOrder");await set('#sheetBody [name="t"]',message);await click('#sheetBody [data-o="ok"]');
  await click("#save");let jobs=await read("jobs");assert.equal(jobs.length,1);assert.equal(jobs[0].R.total,32);assert.equal(jobs[0].R.w,120);
  await set('#parts [data-k="qty"]',"4");await click("#save");
  assert.match(await evalJS('document.querySelector("#sheetTitle").textContent'),/اعتماد تغيير التسعير/);
  assert.equal((await read("jobs"))[0].R.q,3);await click('#sheetBody [data-o="cancel"]');assert.equal((await read("jobs"))[0].R.q,3);
  await click("#save");await click('#sheetBody [data-o="confirm"]');assert.equal((await read("jobs"))[0].R.q,4);
  await set('#parts [data-k="qty"]',"3");await click("#save");await click('#sheetBody [data-o="confirm"]');assert.equal((await read("jobs"))[0].R.total,32);mark("order import, save, repricing cancel and explicit confirmation");
  await route("orders");
  // Simulate a one-shot browser quota failure after the order write, before inventory write.
  const fault=async k=>evalJS(`(()=>{const proto=Storage.prototype,orig=proto.setItem;proto.setItem=function(key,value){if(key===${js(k)}){proto.setItem=orig;throw new DOMException("synthetic full storage","QuotaExceededError")}return orig.call(this,key,value)};return true})()`);
  const snapshot=()=>evalJS(`JSON.stringify(${js([key.jobs,key.spl,key.log,key.draft,key.inv])}.map(k=>localStorage.getItem(k)))`);
  let before=await snapshot();await fault(key.spl);await click('#saved [data-act="next"]');
  assert.equal(await snapshot(),before);assert.equal(await evalJS('document.querySelector("#storageRecovery")===null'),true);
  await click('#saved [data-act="next"]');assert.equal((await read("jobs"))[0].st,"printing");assert.equal((await read("spl"))[0].left,880);
  await click('#saved [data-act="next"]');assert.equal((await read("jobs"))[0].st,"done");assert.equal((await read("spl"))[0].left,880);
  await click('#fChips [data-f="all"]');mark("printing transition rollback on real Storage quota fault, retry and delivery deduct exactly once");
  await click('#saved [data-act="inv"]');await click('#sheetBody [data-o="inv"]');assert.equal((await read("inv")).filter(d=>d.kind==="inv").length,1);
  await set('#sheetBody [name="amt"]',"12");before=await snapshot();await fault(key.jobs);await click('#sheetBody [data-o="rcp"]');
  assert.equal(await snapshot(),before);await click('#sheetBody [data-o="rcp"]');
  assert.equal((await read("jobs"))[0].paid,12);assert.equal(Number((await read("draft")).paid),12);assert.equal((await read("inv")).length,2);
  // Download both PDF documents through the real UI, verify PDF xref and embedded JPEG.
  const docs=await read("inv");
  for(const d of docs){
    await click(`#sheetBody [data-doc="${d.id}"] [data-act="dpdf"]`);
    const name=await until(()=>fs.readdirSync(downloads).find(f=>f.startsWith(d.no+"-")&&f.endsWith(".pdf")),d.no+" PDF download");
    const buffer=fs.readFileSync(path.join(downloads,name)),pdf=buffer.toString("latin1");
    assert.ok(buffer.length>10000&&pdf.startsWith("%PDF-1.4"),"real PDF produced");
    assert.match(pdf,/\/Type \/Page\b/);assert.match(pdf,/\/Filter \/DCTDecode/);
    const offset=Number(pdf.match(/startxref\s+(\d+)\s+%%EOF/)[1]);assert.equal(pdf.slice(offset,offset+4),"xref");
    const rows=pdf.slice(offset).split("\n").slice(3,8);
    assert.equal(rows.length,5);
    for(let i=0;i<rows.length;i++)assert.equal(pdf.slice(Number(rows[i].slice(0,10)),Number(rows[i].slice(0,10))+7),`${i+1} 0 obj`);
    const jpeg=pdf.indexOf("stream\n",pdf.indexOf("/DCTDecode"))+7;assert.equal(buffer[jpeg],0xff);assert.equal(buffer[jpeg+1],0xd8);
    const info=spawnSync("pdfinfo",[path.join(downloads,name)],{encoding:"utf8"});
    if(!info.error){assert.equal(info.status,0,info.stderr);assert.match(info.stdout,/Pages:\s+1/);console.log("PDF parser:",d.no,"one page")}
  }
  mark("actual invoice and receipt PDF downloads, PDF object references and embedded image validated");
  await click("#sheetX");await route("calc");assert.equal(await evalJS('document.querySelector("#paid").value'),"12");
  await click("#save");assert.equal((await read("jobs"))[0].paid,12);mark("invoice + receipt quota rollback, retry and draft payment persistence");
  await route("stock");await click('[data-sid="blue"] [data-act="label"]');
  await wait('document.querySelector("#sheetBody img.lbl")?.naturalWidth>0',"actual spool label image");
  // Rasterize the exact generated label. Load the same shipped QR decoder used on Safari.
  const qr=await evalJS(`(async()=>{const im=document.querySelector("#sheetBody img.lbl");const c=document.createElement("canvas");c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext("2d").drawImage(im,0,0);window.__labelCanvas=c;
    if(!window.jsQR)await new Promise((ok,no)=>{const s=document.createElement("script");s.src="jsqr.min.js";s.onload=ok;s.onerror=no;document.head.append(s)});
    const x=c.getContext("2d");return jsQR(x.getImageData(0,0,c.width,c.height).data,c.width,c.height)?.data})()`);
  assert.match(qr,/#s-blue$/);await click("#sheetX");
  // No physical camera. Feed the original label through an actual MediaStream into the
  // app's video/canvas decoder, then verify the scanner releases its track.
  await evalJS(`(()=>{Object.defineProperty(window,"BarcodeDetector",{value:undefined,configurable:true});const c=document.createElement("canvas");c.width=640;c.height=Math.round(640*window.__labelCanvas.height/window.__labelCanvas.width);
    const x=c.getContext("2d");const draw=()=>x.drawImage(window.__labelCanvas,0,0,c.width,c.height);draw();window.__syntheticTimer=setInterval(draw,75);const stream=c.captureStream(15);window.__fixtureStream=stream;
    Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>stream,configurable:true});return true})()`);
  await click("#scanBtn");await wait('document.querySelector("#sheetTitle").textContent==="PLA · Blue"&&!document.querySelector("#sheet").hidden',"QR scanner recognized actual label via synthetic camera");
  assert.equal(await evalJS('window.__fixtureStream.getTracks().every(t=>t.readyState==="ended")'),true);await evalJS("clearInterval(window.__syntheticTimer);true");
  await click("#sheetX");
  await evalJS(`Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>{throw new DOMException("synthetic denial","NotAllowedError")},configurable:true});true`);
  await click("#scanBtn");await wait('document.querySelector("#sheetBody [data-o=msg]")?.textContent.includes("اسمح للتطبيق")',"camera permission denied message");await click("#sheetX");
  mark("actual QR label decoded by shipped jsQR and scanner via synthetic camera stream; tracks released; permission denial handled");
  await click("#allLabels");await wait('!document.querySelector("#imgModal").hidden&&document.querySelector("#imgOut").naturalWidth>0',"batch labels image");
  const batch=await evalJS(`(()=>{const img=document.querySelector("#imgOut"),c=document.createElement("canvas");c.width=900;c.height=400;const x=c.getContext("2d");return [0,1].map(i=>{x.clearRect(0,0,900,400);x.drawImage(img,24+i*924,24,900,400,0,0,900,400);return jsQR(x.getImageData(0,0,900,400).data,900,400)?.data})})()`);
  assert.equal(batch.length,2);assert.match(batch[0],/#s-blue$/);assert.match(batch[1],/#s-red$/);await click("#imgClose");mark("two QR labels generated in batch and independently decoded");
  await route("settings");await click("#expJson");
  const file=await until(()=>fs.readdirSync(downloads).find(x=>x.endsWith(".json")),"real backup download");const backupPath=path.join(downloads,file);
  const data=JSON.parse(fs.readFileSync(backupPath,"utf8"));assert.equal(data.jobs[0].paid,12);assert.equal(data.spools[0].left,880);assert.equal(data.invs.length,2);
  // Exact PR #23 regression: an older stock snapshot must be rejected before preview
  // when the live profile contains a newer consumed/delivered order.
  const older=JSON.parse(JSON.stringify(data));older.jobs=[];older.invs=[];older.spools.forEach(s=>{if(s.id==="blue")s.left=1000});older.log=[];
  const olderPath=path.join(downloads,"older-stock-snapshot.json");fs.writeFileSync(olderPath,JSON.stringify(older));
  before=await snapshot();
  const olderDoc=await call("DOM.getDocument");\n  const oldNode=await call("DOM.querySelector",{nodeId:olderDoc.root.nodeId,selector:"#impFile"});
  await call("DOM.setFileInputFiles",{nodeId:oldNode.nodeId,files:[olderPath]});
  await wait('document.querySelector("#toast").textContent.includes("لا يمكن استعادة مخزون أقدم")',"older inventory snapshot refusal");
  assert.equal(await snapshot(),before);assert.equal(await evalJS('document.querySelector("#sheet").hidden'),true);
  mark("older inventory snapshot rejected before preview; live order and stock unchanged");
  // Clear only this disposable synthetic browser profile; never an user's origin.
  await evalJS("localStorage.clear();true");await reload();
  assert.equal((await read("jobs")).length,0);
  const doc=await call("DOM.getDocument");const node=await call("DOM.querySelector",{nodeId:doc.root.nodeId,selector:"#impFile"});
  await call("DOM.setFileInputFiles",{nodeId:node.nodeId,files:[backupPath]});
  await wait('!document.querySelector("#sheet").hidden&&document.querySelector("#sheetTitle").textContent.includes("استعادة")',"restore preview");
  assert.equal((await read("jobs")).length,0);await click('#sheetBody [data-o="apply"]');
  assert.equal((await read("jobs"))[0].paid,12);assert.equal((await read("spl"))[0].left,880);assert.equal((await read("inv")).length,2);
  await reload();assert.equal((await read("jobs"))[0].paid,12);mark("actual backup file downloaded, previewed, restored in fresh local storage and reloaded");
  await wait('!!navigator.serviceWorker.controller',"PWA service worker controls page");
  assert.equal(await evalJS('caches.keys().then(k=>k.includes("p3dcalc-v26"))'),true);
  unavailable=true;await reload();assert.equal((await read("jobs"))[0].paid,12);assert.equal((await read("spl"))[0].left,880);
  mark("PWA reload with localhost server unavailable retained restored records");
  assert.deepEqual(cdp.errors,[],"no uncaught page JS errors");
  console.log("REAL BROWSER SMOKE: ALL 10 CHECKPOINTS PASSED");
}
run().catch(e=>{console.error("REAL BROWSER SMOKE FAILED:",e.stack||e);if(cdp?.errors.length)console.error("PAGE EXCEPTIONS:",cdp.errors);process.exitCode=1}).finally(async()=>{cdp?.ws.close();if(browser){browser.kill("SIGTERM");await pause(500);if(browser.exitCode===null)browser.kill("SIGKILL")}server.close();fs.rmSync(tmp,{recursive:true,force:true})});

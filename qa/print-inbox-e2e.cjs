// Run: JSDOM_PATH=/path/node_modules/jsdom WORKER_DIR=/path/incira-orders-worker node qa/print-inbox-e2e.cjs .
// Completed print end to end: actual app in jsdom, actual Worker, in-memory
// SQLite D1 substitute. Only the SimplyPrint provider response is synthetic.
// No network calls, live account, physical printer or real device.
const {JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||"jsdom");
const fs=require("fs"),path=require("path"),{DatabaseSync}=require("node:sqlite");
const root=process.argv[2]||".",workerDir=process.env.WORKER_DIR;
if(!workerDir){console.error("set WORKER_DIR");process.exit(2)}
const SITE="https://talalalshamsi.github.io",API=fs.readFileSync(path.join(root,"app.js"),"utf8").match(/const WEB_SYNC_API_DEFAULT="([^"]+)"/)[1];
const errors=[];const ok=(c,m)=>{if(!c)errors.push("FAIL: "+m);else console.log("ok -",m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function makeDB(){
  const db=new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE requests (id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT (datetime('now')), name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', service TEXT NOT NULL, occasion TEXT NOT NULL DEFAULT '', delivery TEXT NOT NULL DEFAULT '', emirate TEXT NOT NULL DEFAULT '', quantity TEXT NOT NULL DEFAULT '', details TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', ip_hash TEXT NOT NULL)`);
  return {raw:db,
    batch:async stmts=>{db.exec("BEGIN");try{const o=stmts.map(s=>s._exec());db.exec("COMMIT");return o}catch(e){db.exec("ROLLBACK");throw e}},
    // Like D1: meta.changes is the total_changes() delta (trigger writes count), RETURNING rows in results.
    prepare(sql){let a=[];const st={_sql:sql,bind(...x){a=x;return st},async first(){const r=db.prepare(sql).get(...a);return r===undefined?null:r},_exec(){const t0=db.prepare("SELECT total_changes() n").get().n;let results=[];if(/\bRETURNING\b/i.test(sql))results=db.prepare(sql).all(...a);else db.prepare(sql).run(...a);return {results,meta:{changes:db.prepare("SELECT total_changes() n").get().n-t0}}},async run(){return st._exec()},async all(){return {results:db.prepare(sql).all(...a)}}};return st}};
}
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace('<link rel="stylesheet" href="styles.css">',"").replace(/<script src="([^"]+)"><\/script>/g,(m,src)=>`<script>${fs.readFileSync(path.join(root,src),"utf8")}<\/script>`);
(async()=>{
  const tmp=path.join(workerDir,".worker-under-test-print-e2e.mjs");fs.copyFileSync(path.join(workerDir,"worker-final.js"),tmp);
  const {default:worker}=await import(tmp);
  const {makeHash}=await import(path.join(workerDir,"tools","hash-password.mjs"));
  const PASSWORD="test-admin-password-0123456789";
  const env={DB:makeDB(),ADMIN_TOKEN:"test-admin-token-0123456789",SYNC_READ_TOKEN:"test-sync-read-token-0123456789abcdef",ADMIN_PASSWORD_HASH:makeHash(PASSWORD),ADMIN_SESSION_SECRET:"test-session-secret-0123456789abcdef"};
  let calls=0;const urls=[];
  const toWorker=async(url,o={})=>{
    calls++;urls.push(String(url));
    const h=new Headers(o.headers||{});h.set("Origin",SITE);h.set("CF-Connecting-IP","203.0.113.9");
    if(!String(url).startsWith(API+"/"))throw Error("unexpected test URL");
    const u=String(url).replace(API,"https://incira-orders-api.example");
    return worker.fetch(new Request(u,{method:o.method||"GET",headers:h,body:o.body}),env,{waitUntil(){}});
  };
  const login=async name=>(await (await toWorker(API+"/pro/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:PASSWORD,device:name})})).json()).token;
  const job=(id,name,extra={})=>({id,name,phone:"",date:"2026-12-2"+id.slice(-1),st:"new",paid:0,R:{total:20,totalCost:6,w:40,h:2,q:1,cur:"درهم",mat:"PLA",items:[{name,mat:"PLA",q:1,w:40,h:2}]},d:{editId:id,name,phone:"",due:"",paid:"",printer:"",labMin:"20",extra:"5",margin:"60",parts:[]},...extra});
  function open(name,store){
    const vc=new VirtualConsole();vc.on("jsdomError",e=>{const m=String(e.message||e);if(/Not implemented: navigation|Not implemented: HTMLCanvasElement/.test(m))return;errors.push(name+" jsdom: "+m)});
    const dom=new JSDOM(html,{url:SITE+"/print3d-calc/#settings",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
      w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.HTMLCanvasElement.prototype.getContext=()=>null;w.document.fonts={load:async()=>[]};
      w.navigator.canShare=()=>false;w.URL.createObjectURL=()=>"blob:x";w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;w.__confirmCalls=0;{const c=w.confirm;w.confirm=(...a)=>{w.__confirmCalls++;return c(...a)}}
      w.fetch=toWorker;for(const [k,v] of Object.entries(store))w.localStorage.setItem(k,v);
    }});
    return dom.window;
  }
  const dump=w=>{const o={};for(let i=0;i<w.localStorage.length;i++){const k=w.localStorage.key(i);o[k]=w.localStorage.getItem(k)}return o};
  const LS=(w,k)=>JSON.parse(w.localStorage.getItem(k)||"null");
  const until=async(fn,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(fn())return true;await sleep(50)}return false};

  // Real app -> real Worker -> SQLite: the provider alone is a fixture.
  // Fresh database and a separate device to avoid preexisting conflicts.
  const rows=()=>env.DB.raw.prepare("SELECT kind,id,version,deleted,data FROM pro_ledger ORDER BY seq").all();
  Object.assign(env,{SP_SYNC_ENABLED:"1",SP_ACCOUNT_ID:"12345",SP_API_KEY:"synthetic-test-only",SP_SYNC_FROM:String(Math.floor(Date.now()/1000)-3600)});
  const ptok=await login("print-test");
  const printJob=job("print-order","Synthetic print plate",{st:"confirmed",paid:5});
  printJob.d.parts=[{name:"plate",mat:0,w:"30",qty:1,spool:"print-spool"}];printJob.d.paid="5";
  const printSpool={id:"print-spool",mat:"PLA",color:"أبيض",left:100,size:1000,empty:250,price:120};
  const pw=open("print-owner",{p3dcalc_pro_device_v1:ptok,p3dcalc_jobs_v1:JSON.stringify([printJob]),p3dcalc_spools_v1:JSON.stringify([printSpool])});
  await sleep(300);pw.document.getElementById("ledgerOn").click();await sleep(50);pw.document.getElementById("ledgerBackup").click();
  ok(await until(()=>!!pw.document.getElementById("ledgerGo")),"print: ledger backup gate");
  pw.document.getElementById("ledgerGo").click();
  ok(await until(()=>LS(pw,"p3dcalc_ledger_v1")?.lastOk>0),"print: synthetic owner synced");
  const printUid="30a0a0a0-1234-4234-8234-111111111111";
  const item={uid:printUid,printer:55,status:"done",filename:"fixture.gcode",startDate:new Date(Date.now()-1800000).toISOString(),endDate:new Date(Date.now()-60000).toISOString(),filament:JSON.stringify({e0:{usage:10000}}),filUsage:10000,filUsageGram:30};
  const oldFetch=globalThis.fetch;
  let pulls=0;
  globalThis.fetch=async(u,o)=>{pulls++;if(u!=="https://api.simplyprint.io/12345/jobs/GetPaginatedPrintJobs"||o.headers["X-API-KEY"]!=="synthetic-test-only")throw Error("unexpected provider path");return new Response(JSON.stringify({status:true,data:[item],page_amount:1}),{status:200})};
  try{const tasks=[];await worker.scheduled({},env,{waitUntil:p=>tasks.push(p)});await Promise.all(tasks)}finally{globalThis.fetch=oldFetch}
  ok(pulls===1&&env.DB.raw.prepare("SELECT count(*) n FROM print_sync_jobs").get().n===1,"print: scheduled pull persisted one completed print");
  pw.location.hash="home";await sleep(100);
  pw.document.getElementById("printInboxOpen").click();
  const pd=pw.document;
  ok(await until(()=>!!pd.querySelector("[data-print-row]")),"print: provider record appears in actual inbox");
  if(!pd.querySelector("[data-print-apply]"))throw Error("inbox rendered: "+pd.getElementById("sheetBody").textContent+"; requests: "+urls.map(u=>u.split("?")[0]).join(",")+"; direct inbox status: "+(await toWorker(API+"/pro/print-inbox",{headers:{Authorization:"Bearer "+ptok}})).status);
  pd.querySelector("[data-print-apply]").click();await sleep(100);
  ok(!env.DB.raw.prepare("SELECT applied FROM print_sync_jobs").get().applied,"print: unselected order does not post");
  pd.querySelector("[data-print-order]").value="print-order";
  pd.querySelector("[data-print-apply]").click();
  const ledgerRow=(kind,id)=>JSON.parse(env.DB.raw.prepare("SELECT data FROM pro_ledger WHERE kind=? AND id=?").get(kind,id).data);
  ok(await until(()=>env.DB.raw.prepare("SELECT applied FROM print_sync_jobs").get().applied===1),"print: owner confirm commits in real Worker");
  ok(await until(()=>LS(pw,"p3dcalc_spools_v1").find(s=>s.id==="print-spool").left===70),"print: actual device receives 70 g, no second debit");
  const savedPrint=ledgerRow("job","print-order");
  ok(savedPrint.st==="ready"&&savedPrint.paid===5&&savedPrint.d.paid==="5"&&savedPrint.R.total===20,"print: ready, paid/price unchanged");
  ok(rows().filter(r=>r.kind==="stock"&&JSON.parse(r.data).printUid===printUid).length===1,"print: single server movement");
  ok(await until(()=>pd.querySelector("[data-print-row]")?.textContent.includes("تم الربط والخصم")&&!pd.querySelector("[data-print-apply]")),"print: applied entry no longer offers confirmation");
  pw.close();
  try{fs.unlinkSync(tmp)}catch(e){}
  if(errors.length){console.log(errors.join("\n"));process.exit(1)}
  console.log("\nALL OK");process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

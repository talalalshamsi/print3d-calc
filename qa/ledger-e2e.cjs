// Run: JSDOM_PATH=/path/node_modules/jsdom WORKER_DIR=/path/incira-orders-worker node qa/ledger-e2e.cjs .
// «الدفتر الواحد» end to end: the REAL app (index.html and its scripts) in two
// jsdom "devices", each with its own localStorage, talking to the REAL
// worker-final.js on an in-memory SQLite database. Simulation only: it does
// not replace a test on the real iPhone, iPad and computer.
const {JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||"jsdom");
const fs=require("fs"),path=require("path"),{DatabaseSync}=require("node:sqlite");
const root=process.argv[2]||".",workerDir=process.env.WORKER_DIR;
if(!workerDir){console.error("set WORKER_DIR");process.exit(2)}
const SITE="https://talalalshamsi.github.io",API="https://incira-orders-api.talal-alshamsi92.workers.dev";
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
  const tmp=path.join(workerDir,".worker-under-test-ledger-e2e.mjs");fs.copyFileSync(path.join(workerDir,"worker-final.js"),tmp);
  const {default:worker}=await import(tmp);
  const {makeHash}=await import(path.join(workerDir,"tools","hash-password.mjs"));
  const PASSWORD="test-admin-password-0123456789";
  const env={DB:makeDB(),ADMIN_TOKEN:"test-admin-token-0123456789",SYNC_READ_TOKEN:"test-sync-read-token-0123456789abcdef",ADMIN_PASSWORD_HASH:makeHash(PASSWORD),ADMIN_SESSION_SECRET:"test-session-secret-0123456789abcdef"};
  let calls=0;const urls=[];
  const toWorker=async(url,o={})=>{
    calls++;urls.push(String(url));
    const h=new Headers(o.headers||{});h.set("Origin",SITE);h.set("CF-Connecting-IP","203.0.113.9");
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

  // Two devices that already have their own data.
  const phoneTok=await login("آيفون"),pcTok=await login("كمبيوتر");
  // The phone has an owner profile (its own id), a service order made by it,
  // an accessory, and a website draft also fetched by the pc before syncing.
  const web=(id,webId,user,created)=>({id,webId,type:"invite",name:"عميل موقع",phone:"",due:"",price:0,paid:0,fields:[],status:"web-pending",created,user});
  const phonePro={users:[{id:"own1",name:"المالك",role:"owner"}],cur:"own1",tasks:[],acc:[{id:"a1",name:"علب هدايا",qty:20,price:2}],cust:{},plan:[],serviceDrafts:[{id:"sv1",type:"styling",name:"تنسيق ملكة",phone:"",due:"",price:500,paid:0,fields:[],status:"confirmed",created:1,user:"own1"},web("wb-z","REQ-1","own1",5)]};
  const phone=open("phone",{p3dcalc_pro_device_v1:phoneTok,p3dcalc_pro_v1:JSON.stringify(phonePro),p3dcalc_jobs_v1:JSON.stringify([job("j1","ميدالية"),job("j2","ميدالية ثانية")]),p3dcalc_spools_v1:JSON.stringify([{id:"s1",mat:"PLA",color:"أبيض",left:1000,size:1000,empty:250,price:120}])});
  await sleep(300);
  ok(phone.document.getElementById("ledgerBox").textContent.includes("شغّل الدفتر الواحد"),"phone: off by default, owner sees the button");
  ok(!urls.some(u=>u.includes("/pro/ledger")),"phone: no ledger call while it is off");
  const callsBefore=calls;
  phone.document.getElementById("ledgerOn").click();await sleep(50);
  ok(!phone.document.getElementById("ledgerGo")&&!!phone.document.getElementById("ledgerBackup"),"phone: the backup step comes first, in the card (no confirm box)");
  ok(LS(phone,"p3dcalc_ledger_v1")?.on!==true,"phone: still off after the first tap");
  phone.document.getElementById("ledgerBackup").click();
  ok(await until(()=>!!phone.document.getElementById("ledgerGo")),"phone: after the backup, the second step shows");
  phone.document.getElementById("ledgerGo").click();
  ok(await until(()=>LS(phone,"p3dcalc_ledger_v1")?.on===true&&LS(phone,"p3dcalc_ledger_v1")?.lastOk>0),"phone: turned on and synced");
  ok(LS(phone,"p3dcalc_set_v4").lastBackup>0,"phone: a full backup was made before turning on");
  ok(phone.__confirmCalls===0,"phone: turning on used no confirm box (an installed iPhone app may not show one)");
  const rows=()=>env.DB.raw.prepare("SELECT kind,id,version,deleted,data FROM pro_ledger ORDER BY seq").all();
  ok(rows().filter(r=>r.kind==="job").length===2&&rows().some(r=>r.kind==="spool"&&r.id==="s1"),"server: the phone's orders and spool went up once");
  ok(LS(phone,"p3dcalc_jobs_v1").length===2,"phone: nothing deleted from the device");
  ok(calls>callsBefore,"phone: talked to the Worker after turning on");

  ok(rows().some(r=>r.kind==="svc"&&r.id==="sv1"&&JSON.parse(r.data).user==="@owner"),"server: the owner's service order is stored for the owner, not a device profile");
  ok(LS(phone,"p3dcalc_pro_v1").serviceDrafts.find(x=>x.id==="sv1").user==="own1","phone: its own copy keeps its profile id");
  const pc=open("pc",{p3dcalc_pro_device_v1:pcTok,p3dcalc_jobs_v1:JSON.stringify([job("j3","مجسم بيت")]),p3dcalc_pro_v1:JSON.stringify({users:[],cur:"",tasks:[],acc:[],cust:{},plan:[],serviceDrafts:[web("wb-a","REQ-1","",7)]})});
  await sleep(300);
  pc.document.getElementById("ledgerOn").click();await sleep(50);
  pc.document.getElementById("ledgerBackup").click();
  await until(()=>!!pc.document.getElementById("ledgerGo"));
  pc.document.getElementById("ledgerGo").click();
  ok(await until(()=>LS(pc,"p3dcalc_ledger_v1")?.lastOk>0),"pc: turned on and synced");
  ok(LS(pc,"p3dcalc_jobs_v1").map(j=>j.id).sort().join()==="j1,j2,j3","pc: has the phone's orders and its own");
  ok(LS(pc,"p3dcalc_spools_v1").some(s=>s.id==="s1"),"pc: has the phone's spool");
  const pcSvc=LS(pc,"p3dcalc_pro_v1").serviceDrafts;
  ok(pcSvc.some(x=>x.id==="sv1"&&x.user===""),"pc: the phone's service order is the owner's here too (visible)");
  ok(pcSvc.filter(x=>x.webId==="REQ-1").length===1&&pcSvc.find(x=>x.webId==="REQ-1").id==="wb-a","pc: one draft per website order, the same one on every device");
  ok(LS(pc,"p3dcalc_pro_v1").acc.some(a=>a.id==="a1"&&a.qty===20),"pc: has the phone's accessories");
  phone.document.getElementById("ledgerNow").click();
  ok(await until(()=>(LS(phone,"p3dcalc_jobs_v1")||[]).length===3),"phone: sees the pc's order after a sync");
  phone.document.getElementById("ledgerNow").click();
  ok(await until(()=>LS(phone,"p3dcalc_pro_v1").serviceDrafts.filter(x=>x.webId==="REQ-1").map(x=>x.id).join()==="wb-a"),"phone: the duplicate website draft is gone, the same one kept");
  ok(rows().find(r=>r.kind==="svc"&&r.id==="wb-z")?.deleted===1,"server: the duplicate is a tombstone (its content stays in history)");

  // A shopping-list item added through the real form on the pc reaches the phone.
  pc.document.getElementById("shopInput").value="بكرة PETG سوداء";
  pc.document.getElementById("shopForm").dispatchEvent(new pc.Event("submit",{bubbles:true,cancelable:true}));
  ok(await until(()=>rows().some(r=>r.kind==="shop"&&JSON.parse(r.data).text==="بكرة PETG سوداء"),5000),"pc: a new shopping item goes up by itself after saving");
  phone.document.getElementById("ledgerNow").click();
  ok(await until(()=>(LS(phone,"p3dcalc_shop_v1")||[]).some(s=>s.text==="بكرة PETG سوداء")),"phone: gets the shopping item");

  // Same item ticked on the phone and removed on the pc at the same time.
  phone.location.hash="#stock";await sleep(100);
  const box=phone.document.querySelector("#shopManual input[type=checkbox]");
  ok(!!box,"phone: the item shows in the stock view");
  if(box){box.checked=true;box.dispatchEvent(new phone.Event("change",{bubbles:true}))}
  pc.location.hash="#stock";await sleep(100);
  const rm=pc.document.querySelector("#shopManual button[data-act=rmShop]");
  if(rm)rm.click();
  await sleep(2600);
  phone.document.getElementById("ledgerNow").click();pc.document.getElementById("ledgerNow").click();
  await sleep(800);
  phone.document.getElementById("ledgerNow").click();pc.document.getElementById("ledgerNow").click();
  await sleep(800);
  const shopRow=rows().find(r=>r.kind==="shop");
  ok(shopRow&&shopRow.deleted===0&&JSON.parse(shopRow.data).done===true,"server: the tick wins over the delete (a change is never lost to a delete)");
  ok((LS(pc,"p3dcalc_shop_v1")||[]).some(s=>s.done===true),"pc: the ticked item came back");
  ok(env.DB.raw.prepare("SELECT count(*) n FROM pro_ledger_history").get().n>=1,"server: replaced versions kept in history");

  // The pc opens order j1 for editing; meanwhile the phone records a payment
  // on it. The pc's save is stopped so the newer payment is not undone.
  pc.location.hash="#orders";await sleep(150);
  const openBtn=pc.document.querySelector('[data-id="j1"] button[data-act="open"]');
  ok(!!openBtn,"pc: order j1 has an edit button");
  if(openBtn)openBtn.click();
  await sleep(100);
  ok(LS(pc,"p3dcalc_draft_v1").editId==="j1","pc: j1 is open in the calculator");
  const cur=rows().find(r=>r.kind==="job"&&r.id==="j1");
  const paidData={...JSON.parse(cur.data),paid:15};
  const pr=await (await toWorker(API+"/pro/ledger/push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+phoneTok},body:JSON.stringify({ops:[{op:"put",kind:"job",id:"j1",baseVersion:cur.version,opId:"ope2e0000001",data:paidData}]})})).json();
  ok(pr.results[0].status==="ok","phone (direct): payment of 15 recorded on j1");
  pc.document.getElementById("ledgerNow").click();
  ok(await until(()=>LS(pc,"p3dcalc_jobs_v1").find(j=>j.id==="j1").paid===15),"pc: gets the payment");
  ok(LS(pc,"p3dcalc_draft_v1").ledgerStale===true,"pc: the open edit is marked as out of date");
  pc.document.getElementById("save").click();await sleep(200);
  ok(LS(pc,"p3dcalc_jobs_v1").find(j=>j.id==="j1").paid===15,"pc: saving the old edit is stopped, the payment stays");
  await sleep(2300);pc.document.getElementById("ledgerNow").click();await sleep(400);
  ok(JSON.parse(rows().find(r=>r.kind==="job"&&r.id==="j1").data).paid===15,"server: the payment stays");
  pc.location.hash="#orders";await sleep(150);
  pc.document.querySelector('[data-id="j1"] button[data-act="open"]').click();await sleep(100);
  ok(!LS(pc,"p3dcalc_draft_v1").ledgerStale,"pc: opening the order again clears the warning");

  // Reload the phone: it starts with its saved data, the ledger stays on, nothing to send.
  const phoneStore=dump(phone);phone.close();
  const phone2=open("phone2",phoneStore);
  await sleep(400);
  ok(phone2.document.getElementById("storageRecovery")===null,"phone: reloads without the storage rescue screen");
  phone2.document.getElementById("ledgerNow").click();
  ok(await until(()=>!/تغيير بيرتفع/.test(phone2.document.getElementById("ledgerBox").textContent)&&/شغّال/.test(phone2.document.getElementById("ledgerBox").textContent)),"phone: after reload nothing is waiting to go up");

  // Pause row: writes stop, the change stays on the device, then goes up.
  env.DB.raw.exec("INSERT INTO pro_ledger_state(k,v) VALUES('paused','1')");
  pc.document.getElementById("shopInput").value="غراء";
  pc.document.getElementById("shopForm").dispatchEvent(new pc.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(2600);
  ok(!rows().some(r=>r.kind==="shop"&&JSON.parse(r.data).text==="غراء"),"paused: nothing written");
  ok((LS(pc,"p3dcalc_shop_v1")||[]).some(s=>s.text==="غراء"),"paused: the item is safe on the device");
  ok(/موقوف/.test(pc.document.getElementById("ledgerBox").textContent),"paused: the settings card says so");
  env.DB.raw.exec("DELETE FROM pro_ledger_state WHERE k='paused'");
  pc.document.getElementById("ledgerNow").click();
  ok(await until(()=>rows().some(r=>r.kind==="shop"&&JSON.parse(r.data).text==="غراء")),"after the pause: the item goes up");

  // F11: when the device cannot save the ledger state, nothing goes up.
  {
    const proto=phone2.Storage.prototype,real=proto.setItem;
    proto.setItem=function(k,v){if(k==="p3dcalc_ledger_v1")throw new phone2.DOMException("full","QuotaExceededError");return real.call(this,k,v)};
    const pushesBefore=urls.filter(u=>u.includes("/pro/ledger/push")).length;
    phone2.document.getElementById("shopInput").value="شريط";
    phone2.document.getElementById("shopForm").dispatchEvent(new phone2.Event("submit",{bubbles:true,cancelable:true}));
    await sleep(2600);phone2.document.getElementById("ledgerNow").click();await sleep(500);
    ok(urls.filter(u=>u.includes("/pro/ledger/push")).length===pushesBefore,"storage refused: no push is sent");
    ok(!rows().some(r=>r.kind==="shop"&&JSON.parse(r.data).text==="شريط"),"storage refused: nothing reached the ledger");
    ok((LS(phone2,"p3dcalc_shop_v1")||[]).some(x=>x.text==="شريط"),"storage refused: the item is safe on the device");
    ok(/ما قدرت أحفظ على هالجهاز/.test(phone2.document.getElementById("ledgerBox").textContent),"storage refused: the settings card says so");
    proto.setItem=real;
    phone2.document.getElementById("ledgerNow").click();
    ok(await until(()=>rows().some(r=>r.kind==="shop"&&JSON.parse(r.data).text==="شريط")),"storage back: the item goes up");
  }

  // F14: pulled data that cannot be saved moves no cursor or version.
  {
    const cur=rows().find(r=>r.kind==="job"&&r.id==="j2");
    const pr=await (await toWorker(API+"/pro/ledger/push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+pcTok},body:JSON.stringify({ops:[{op:"put",kind:"job",id:"j2",baseVersion:cur.version,opId:"ope2e0000014",data:{...JSON.parse(cur.data),paid:50}}]})})).json();
    ok(pr.results[0].status==="ok","pc (direct): payment of 50 recorded on j2");
    const before=LS(phone2,"p3dcalc_ledger_v1");
    const proto=phone2.Storage.prototype,real=proto.setItem;let refused=0;
    proto.setItem=function(k,v){if(k==="p3dcalc_jobs_v1"&&!refused){refused++;throw new phone2.DOMException("full","QuotaExceededError")}return real.call(this,k,v)};
    phone2.document.getElementById("ledgerNow").click();await sleep(600);
    proto.setItem=real;
    const after=LS(phone2,"p3dcalc_ledger_v1");
    ok(refused===1,"storage refused the pulled order once");
    ok(after.cursor===before.cursor&&after.ver.job.j2===before.ver.job.j2,"storage refused: cursor and version stay where the saved data is");
    ok(LS(phone2,"p3dcalc_jobs_v1").find(j=>j.id==="j2").paid!==50,"storage refused: the saved order is the old one (nothing half-saved)");
    phone2.document.getElementById("ledgerNow").click();
    ok(await until(()=>LS(phone2,"p3dcalc_jobs_v1").find(j=>j.id==="j2").paid===50&&LS(phone2,"p3dcalc_ledger_v1").ver.job.j2===cur.version+1),"storage back: the payment is saved, then the state");
  }

  // F14 (reverse order): the records save but the ledger state does not.
  // Records and state are saved together, so neither lands; the pulled
  // amount is never counted again as a use on this device.
  const spool=()=>rows().find(r=>r.kind==="spool"&&r.id==="s1");
  const pcUse=async(g,opId)=>{const c=spool();const d=JSON.parse(c.data);const r=await (await toWorker(API+"/pro/ledger/push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+pcTok},body:JSON.stringify({ops:[{op:"put",kind:"spool",id:"s1",baseVersion:c.version,opId,data:{...d,left:d.left-g}}]})})).json();return r.results[0].status==="ok"?d.left-g:null};
  let phone3=phone2;
  {
    const want=await pcUse(100,"ope2e0000021");
    ok(want!==null,"pc (direct): used 100 g of spool s1");
    const proto=phone3.Storage.prototype,real=proto.setItem;let refused=0;
    proto.setItem=function(k,v){if(k==="p3dcalc_ledger_v1"&&!refused){refused++;throw new phone3.DOMException("full","QuotaExceededError")}return real.call(this,k,v)};
    phone3.document.getElementById("ledgerNow").click();await sleep(700);
    proto.setItem=real;
    ok(refused===1,"state save refused once while the spool was being saved");
    ok(LS(phone3,"p3dcalc_spools_v1").find(x=>x.id==="s1").left!==want,"state refused: the spool is not saved either (undone together)");
    ok(phone3.localStorage.getItem("p3dcalc_ledger_journal_v1")===null,"state refused: no journal left behind");
    phone3.document.getElementById("ledgerNow").click();
    ok(await until(()=>LS(phone3,"p3dcalc_spools_v1").find(x=>x.id==="s1").left===want),"storage back: the spool shows the pulled amount");
    await sleep(2700);phone3.document.getElementById("ledgerNow").click();await sleep(700);
    ok(JSON.parse(spool().data).left===want,"server: the pulled amount is not taken again ("+want+", not "+(want-100)+")");
  }
  // F14 (stopped half way): the spool is on disk, the state is not, and the
  // journal is left (as when the app is closed mid-save). On the next open
  // the journal keeps only the marks the saved records back up.
  {
    const want=await pcUse(100,"ope2e0000022");
    const proto=phone3.Storage.prototype,real=proto.setItem;
    // The state write fails and so does putting the spool back: what a stop
    // in the middle leaves on disk.
    proto.setItem=function(k,v){if(k==="p3dcalc_ledger_v1"||(k==="p3dcalc_spools_v1"&&JSON.parse(v).find(x=>x.id==="s1").left!==want))throw new phone3.DOMException("full","QuotaExceededError");return real.call(this,k,v)};
    phone3.document.getElementById("ledgerNow").click();await sleep(700);
    proto.setItem=real;
    ok(LS(phone3,"p3dcalc_spools_v1").find(x=>x.id==="s1").left===want&&phone3.localStorage.getItem("p3dcalc_ledger_journal_v1")!==null,"half way: the spool is on disk, the state is old, the journal is there");
    const store=dump(phone3);phone3.close();
    phone3=open("phone3",store);await sleep(400);
    ok(phone3.localStorage.getItem("p3dcalc_ledger_journal_v1")===null,"reopened: the journal was used and removed");
    phone3.document.getElementById("ledgerNow").click();await sleep(800);
    await sleep(2700);phone3.document.getElementById("ledgerNow").click();await sleep(700);
    ok(JSON.parse(spool().data).left===want&&LS(phone3,"p3dcalc_spools_v1").find(x=>x.id==="s1").left===want,"reopened: the spool stays at "+want+" on the server and the device");
  }

  // Turning it off on the pc keeps all its data.
  const before=LS(pc,"p3dcalc_jobs_v1").length;
  pc.document.getElementById("ledgerOff").click();
  ok(LS(pc,"p3dcalc_ledger_v1").on===false&&LS(pc,"p3dcalc_jobs_v1").length===before,"pc: turned off, its data stays");
  const c0=urls.filter(u=>u.includes("/pro/ledger")).length;pc.document.getElementById("shopInput").value="أكياس";pc.document.getElementById("shopForm").dispatchEvent(new pc.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(2600);
  ok(urls.filter(u=>u.includes("/pro/ledger")).length===c0&&!rows().some(r=>r.kind==="shop"&&JSON.parse(r.data).text==="أكياس"),"pc: off means no ledger call and nothing goes up");

  // Invoices stay on the device.
  ok(!rows().some(r=>r.kind==="invoice"||r.kind==="inv"),"server: no invoices in the ledger");
  try{fs.unlinkSync(tmp)}catch(e){}
  if(errors.length){console.log(errors.join("\n"));process.exit(1)}
  console.log("\nALL OK");process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

// Run: JSDOM_PATH=/path/node_modules/jsdom WORKER_DIR=/path/incira-orders-worker node qa/ordno-e2e.cjs .
// Order numbers «INC-101» end to end: the REAL app in two jsdom "devices"
// talking to the REAL worker-final.js on in-memory SQLite. A confirmed
// service order and a confirmed print job get numbers from the server's
// one shared sequence; a draft and an unconfirmed job get none; the
// second device recovers the same numbers by pulling; the job card and
// the invoice text show the number as a reference. Simulation only: it
// does not replace a test on the real iPhone and computer.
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
    prepare(sql){let a=[];const st={_sql:sql,bind(...x){a=x;return st},async first(){const r=db.prepare(sql).get(...a);return r===undefined?null:r},_exec(){const t0=db.prepare("SELECT total_changes() n").get().n;let results=[];if(/\bRETURNING\b/i.test(sql))results=db.prepare(sql).all(...a);else db.prepare(sql).run(...a);return {results,meta:{changes:db.prepare("SELECT total_changes() n").get().n-t0}}},async run(){return st._exec()},async all(){return {results:db.prepare(sql).all(...a)}}};return st}};
}
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace('<link rel="stylesheet" href="styles.css">',"").replace(/<script src="([^"]+)"><\/script>/g,(m,src)=>`<script>${src==="app.js"?fs.readFileSync(path.join(root,src),"utf8").replace(/}\s*$/,"window.__t=c=>eval(c);\n}"):fs.readFileSync(path.join(root,src),"utf8")}<\/script>`);
(async()=>{
  const tmp=path.join(workerDir,".worker-under-test-ordno-e2e.mjs");fs.copyFileSync(path.join(workerDir,"worker-final.js"),tmp);
  const {default:worker}=await import(tmp);
  const {makeHash}=await import(path.join(workerDir,"tools","hash-password.mjs"));
  const PASSWORD=["test","pass","word","long"].join("-");
  const env={DB:makeDB(),ADMIN_TOKEN:"test-admin-token-0123456789",SYNC_READ_TOKEN:"test-sync-read-token-0123456789abcdef",ADMIN_PASSWORD_HASH:makeHash(PASSWORD),ADMIN_SESSION_SECRET:"test-session-secret-0123456789abcdef"};
  const toWorker=async(url,o={})=>{
    const h=new Headers(o.headers||{});h.set("Origin",SITE);h.set("CF-Connecting-IP","203.0.113.9");
    const u=String(url).replace(API,"https://incira-orders-api.example");
    return worker.fetch(new Request(u,{method:o.method||"GET",headers:h,body:o.body}),env,{waitUntil(){}});
  };
  const login=async name=>(await (await toWorker(API+"/pro/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:PASSWORD,device:name})})).json()).token;
  const job=(id,name,st)=>({id,name,phone:"",date:"2026-12-31",st,paid:0,R:{total:20,totalCost:6,w:40,h:2,q:1,cur:"درهم",mat:"PLA",adj:[],bd:[],items:[{name,mat:"PLA",q:1,w:40,h:2}]},d:{parts:[]},hist:[],ded:[]});
  function open(name,store){
    const vc=new VirtualConsole();vc.on("jsdomError",e=>{const m=String(e.message||e);if(/Not implemented: navigation|Not implemented: HTMLCanvasElement/.test(m))return;errors.push(name+" jsdom: "+m)});
    const dom=new JSDOM(html,{url:SITE+"/print3d-calc/#settings",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
      w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.HTMLCanvasElement.prototype.getContext=()=>null;w.document.fonts={load:async()=>[]};
      w.navigator.canShare=()=>false;w.URL.createObjectURL=()=>"blob:x";w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
      w.fetch=toWorker;for(const [k,v] of Object.entries(store))w.localStorage.setItem(k,v);
    }});
    return dom.window;
  }
  const LS=(w,k)=>JSON.parse(w.localStorage.getItem(k)||"null");
  const until=async(fn,ms=12000)=>{const t=Date.now();while(Date.now()-t<ms){if(fn())return true;await sleep(50)}return false};
  const enable=async w=>{
    w.document.getElementById("ledgerOn").click();await sleep(50);
    w.document.getElementById("ledgerBackup").click();
    if(!await until(()=>!!w.document.getElementById("ledgerGo")))return false;
    w.document.getElementById("ledgerGo").click();
    return until(()=>LS(w,"p3dcalc_ledger_v1")?.on===true&&LS(w,"p3dcalc_ledger_v1")?.lastOk>0);
  };
  const ordOf=(kind,id)=>{const r=env.DB.raw.prepare("SELECT ord_no FROM pro_ledger_ord WHERE kind=? AND id=?").get(kind,id);return r?r.ord_no:null};

  // Phone: an owner, one confirmed + one draft service order, one
  // confirmed + one still-new print job.
  const phoneTok=await login("آيفون"),pcTok=await login("كمبيوتر");
  const phonePro={users:[{id:"own1",name:"المالك",role:"owner"}],cur:"own1",tasks:[],acc:[],cust:{},plan:[],serviceDrafts:[
    {id:"sv1",type:"invite",name:"دعوة مؤكدة",phone:"",due:"",price:200,paid:0,cost:10,fields:[],status:"confirmed",confirmedAt:1767225600000,created:1,user:"own1"},
    {id:"sv2",type:"invite",name:"مسودة خدمة",phone:"",due:"",price:100,paid:0,cost:5,fields:[],status:"draft",created:2,user:"own1"},
  ]};
  const phone=open("phone",{p3dcalc_pro_device_v1:phoneTok,p3dcalc_pro_v1:JSON.stringify(phonePro),p3dcalc_jobs_v1:JSON.stringify([job("j1","طلب جديد","new"),job("j2","طلب مؤكد","confirmed")])});
  await sleep(300);
  ok(await enable(phone),"phone: ledger turned on and synced");
  ok(await until(()=>{const j=LS(phone,"p3dcalc_jobs_v1").find(x=>x.id==="j2");return j&&Number.isSafeInteger(j.ordNo)}),"phone: the confirmed job carries its number on the device");
  const phoneJobs=LS(phone,"p3dcalc_jobs_v1"),phoneSvc=LS(phone,"p3dcalc_pro_v1").serviceDrafts;
  const j2=phoneJobs.find(x=>x.id==="j2"),j1=phoneJobs.find(x=>x.id==="j1"),sv1=phoneSvc.find(x=>x.id==="sv1"),sv2=phoneSvc.find(x=>x.id==="sv2");
  ok(j2.ordNo===ordOf("job","j2")&&j2.ordNo>=101,"phone: job number matches the server's ("+j2.ordNo+")");
  ok(sv1.ordNo===ordOf("svc","sv1")&&sv1.ordNo>=101,"phone: service number matches the server's ("+sv1.ordNo+")");
  ok(j2.ordNo!==sv1.ordNo,"one shared sequence: the two numbers differ");
  ok(Math.max(j2.ordNo,sv1.ordNo)-Math.min(j2.ordNo,sv1.ordNo)===1,"the first two numbers handed out are consecutive from 101");
  ok(j1.ordNo===undefined&&ordOf("job","j1")===null,"the still-new job got no number anywhere");
  ok(sv2.ordNo===undefined&&ordOf("svc","sv2")===null,"the draft service order got no number anywhere");

  // The job card on screen shows the number; the invoice text carries it
  // as a reference under the invoice's own number.
  phone.location.hash="orders";phone.dispatchEvent(new phone.HashChangeEvent("hashchange"));await sleep(200);
  ok(phone.document.getElementById("saved").innerHTML.includes("INC-"+j2.ordNo),"phone: the job card shows INC-"+j2.ordNo);
  const invText=phone.__t("docText(issueInv(jobs.find(x=>x.id==='j2')))");
  ok(invText.startsWith("فاتورة INV-0001"),"invoice keeps its own number first: "+invText.split("\n")[0]);
  ok(invText.includes("مرجع الطلب: INC-"+j2.ordNo),"invoice text carries the order reference");
  const invText2=phone.__t("docText(issueInv(jobs.find(x=>x.id==='j1')))");
  ok(!invText2.includes("مرجع الطلب"),"invoice for the numberless job renders with no reference line");

  // A second device with nothing on it recovers the same numbers by
  // pulling — it never asks for new ones.
  const pc=open("pc",{p3dcalc_pro_device_v1:pcTok,p3dcalc_pro_v1:JSON.stringify({users:[{id:"own2",name:"المالك",role:"owner"}],cur:"own2",tasks:[],acc:[],cust:{},plan:[],serviceDrafts:[]}),p3dcalc_jobs_v1:JSON.stringify([])});
  await sleep(300);
  ok(await enable(pc),"pc: ledger turned on and synced");
  ok(await until(()=>{const j=(LS(pc,"p3dcalc_jobs_v1")||[]).find(x=>x.id==="j2");return j&&j.ordNo===j2.ordNo}),"pc: pulled the job with the SAME number "+j2.ordNo);
  const pcSvc=LS(pc,"p3dcalc_pro_v1").serviceDrafts;
  ok(pcSvc.find(x=>x.id==="sv1")?.ordNo===sv1.ordNo,"pc: pulled the service order with the SAME number "+sv1.ordNo);
  ok(env.DB.raw.prepare("SELECT count(*) n FROM pro_ledger_ord").get().n===2,"server: still exactly two numbers exist — none re-issued");

  console.log(errors.length?("\n"+errors.join("\n")):"\nALL OK");
  process.exit(errors.length?1:0);
})().catch(e=>{console.error(e);process.exit(1)});

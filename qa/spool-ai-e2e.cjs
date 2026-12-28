// Run: JSDOM_PATH=/path/node_modules/jsdom WORKER_DIR=/path/incira-orders-worker node qa/spool-ai-e2e.cjs .
// Spool label photo, end to end: actual app in jsdom -> actual Worker
// (/pro/label-read) -> a FAKE Anthropic API. jsdom has no image decoder or
// canvas, so <img>/canvas are stubbed to a 4032x3024 photo. No network,
// no real key, no real device. Simulation only, not a real iPhone test.
const {JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||"jsdom");
const fs=require("fs"),path=require("path"),{DatabaseSync}=require("node:sqlite");
const root=process.argv[2]||".",workerDir=process.env.WORKER_DIR;
if(!workerDir){console.error("set WORKER_DIR");process.exit(2)}
const SITE="https://talalalshamsi.github.io",API=fs.readFileSync(path.join(root,"app.js"),"utf8").match(/const WEB_SYNC_API_DEFAULT="([^"]+)"/)[1];
const errors=[];const ok=(c,m)=>{if(!c)errors.push("FAIL: "+m);else console.log("ok -",m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=6000)=>{const t=Date.now();while(Date.now()-t<ms){if(fn())return true;await sleep(40)}return false};
function makeDB(){
  const db=new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE requests (id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT (datetime('now')), name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', service TEXT NOT NULL, occasion TEXT NOT NULL DEFAULT '', delivery TEXT NOT NULL DEFAULT '', emirate TEXT NOT NULL DEFAULT '', quantity TEXT NOT NULL DEFAULT '', details TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', ip_hash TEXT NOT NULL)`);
  return {raw:db,prepare(sql){let a=[];const st={bind(...x){a=x;return st},async first(){const r=db.prepare(sql).get(...a);return r===undefined?null:r},async run(){const r=db.prepare(sql).run(...a);return {meta:{changes:r.changes}}},async all(){return {results:db.prepare(sql).all(...a)}}};return st}};
}
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace('<link rel="stylesheet" href="styles.css">',"").replace(/<script src="([^"]+)"><\/script>/g,(m,src)=>`<script>${fs.readFileSync(path.join(root,src),"utf8")}<\/script>`);
const JPEG=Buffer.from([0xFF,0xD8,0xFF,0xE0,...new Array(300).fill(9)]).toString("base64");
const LABEL={isSpoolLabel:true,material:"ABS",brand:null,product:"Hyper ABS",colorEn:"White",colorAr:"أبيض",netWeightG:1000,diameterMm:1.75,printTempMinC:230,printTempMaxC:270,confidence:{material:"high",color:"high",netWeight:"high",diameter:"high",printTemp:"high"}};
(async()=>{
  const tmp=path.join(workerDir,".worker-under-test-spool-ai-e2e.mjs");fs.copyFileSync(path.join(workerDir,"worker-final.js"),tmp);
  const {default:worker}=await import(tmp);
  const {makeHash}=await import(path.join(workerDir,"tools","hash-password.mjs"));
  const PASSWORD="test-admin-password-0123456789";
  const baseEnv=extra=>({DB:makeDB(),ADMIN_TOKEN:"test-admin-token-0123456789",SYNC_READ_TOKEN:"test-sync-read-token-0123456789abcdef",ADMIN_PASSWORD_HASH:makeHash(PASSWORD),ADMIN_SESSION_SECRET:"test-session-secret-0123456789abcdef",...extra});
  // The Worker's own outbound fetch: only the fake Anthropic API answers.
  let provider=null;const sent=[];
  globalThis.fetch=async(u,o={})=>{if(String(u)!=="https://api.anthropic.com/v1/messages")throw Error("unexpected outbound "+u);const b=JSON.parse(o.body);sent.push({headers:o.headers,body:b});return provider(b)};
  const msg=fields=>new Response(JSON.stringify({id:"msg_t",type:"message",model:"claude-opus-5-6",stop_reason:"end_turn",content:[{type:"thinking",thinking:"",signature:"s"},{type:"text",text:JSON.stringify(fields)}]}),{status:200});
  function setup(env){
    const urls=[];
    const toWorker=async(url,o={})=>{
      urls.push((o.method||"GET")+" "+String(url).replace(API,""));
      const h=new Headers(o.headers||{});h.set("Origin",SITE);h.set("CF-Connecting-IP","203.0.113.9");
      if(!String(url).startsWith(API+"/"))throw Error("unexpected test URL "+url);
      return worker.fetch(new Request(String(url).replace(API,"https://incira-orders-api.example"),{method:o.method||"GET",headers:h,body:o.body}),env,{waitUntil(){}});
    };
    const login=async name=>(await (await toWorker(API+"/pro/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:PASSWORD,device:name})})).json()).token;
    function open(store){
      const canvas=[];
      const vc=new VirtualConsole();vc.on("jsdomError",e=>{const m=String(e.message||e);if(/Not implemented: navigation|Not implemented: HTMLCanvasElement|Could not load script/.test(m))return;errors.push("jsdom: "+m)});
      const dom=new JSDOM(html,{url:SITE+"/print3d-calc/#stock",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
        w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.document.fonts={load:async()=>[]};
        w.URL.createObjectURL=()=>"blob:photo";w.URL.revokeObjectURL=()=>{};w.confirm=()=>true;
        w.HTMLCanvasElement.prototype.getContext=function(){return {drawImage(){},fillRect(){},clearRect(){},measureText:()=>({width:0}),fillText(){},beginPath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){},save(){},restore(){},translate(){},scale(){}}};
        w.HTMLCanvasElement.prototype.toDataURL=function(type,q){canvas.push({w:this.width,h:this.height,type,q});return "data:image/jpeg;base64,"+JPEG};
        // A phone photo: <img> "decodes" to 4032x3024.
        Object.defineProperty(w.HTMLImageElement.prototype,"naturalWidth",{get(){return 4032}});
        Object.defineProperty(w.HTMLImageElement.prototype,"naturalHeight",{get(){return 3024}});
        const desc=Object.getOwnPropertyDescriptor(w.HTMLImageElement.prototype,"src");
        Object.defineProperty(w.HTMLImageElement.prototype,"src",{get(){return desc.get.call(this)},set(v){desc.set.call(this,v);if(String(v).startsWith("blob:"))setTimeout(()=>this.onload&&this.onload(),5)}});
        w.fetch=toWorker;for(const [k,v] of Object.entries(store))w.localStorage.setItem(k,v);
      }});
      return {w:dom.window,canvas};
    }
    return {toWorker,login,open,urls};
  }
  const pickPhoto=async(w)=>{
    const d=w.document;d.getElementById("buyBtn").click();await sleep(50);
    const input=d.querySelector('[data-o="spoolPhoto"]');
    const file=new w.File([Buffer.from(JPEG,"base64")],"IMG_5011.jpeg",{type:"image/jpeg"});
    Object.defineProperty(input,"files",{value:[file],configurable:true});
    input.dispatchEvent(new w.Event("change"));
    return d;
  };
  const field=(d,k)=>d.querySelector(`#sheetBody [name="${k}"]`);
  const spools=w=>JSON.parse(w.localStorage.getItem("p3dcalc_spools_v1")||"[]");

  // A. Feature on: the label photo fills the fields; owner reviews and adds.
  let env=baseEnv({ANTHROPIC_API_KEY:"sk-ant-test-"+"x".repeat(40)});
  let s=setup(env);let tok=await s.login("آيفون طلال");
  provider=()=>msg(LABEL);
  let {w,canvas}=s.open({p3dcalc_pro_device_v1:tok});await sleep(250);
  w.document.getElementById("buyBtn").click();
  const noteNow=w.document.querySelector('#sheetBody [data-o="spoolAINote"]');
  ok(noteNow&&!noteNow.hidden&&/Anthropic ممكن تحتفظ فيها لين 30 يوم/.test(noteNow.textContent)&&!s.urls.includes("POST /pro/label-read"),"A line shown at open, before any photo (F03)");
  w.document.getElementById("sheetX").click();
  let d=await pickPhoto(w);
  const hint=()=>d.querySelector('[data-o="spoolHint"]').textContent;
  ok(await until(()=>/عبّيت/.test(hint())),"A hint reports the filled fields");
  ok(field(d,"mat").value==="ABS","A material ABS (was PLA)");
  ok(field(d,"color").value==="أبيض","A colour أبيض");
  ok(field(d,"size").value==="1000","A net weight 1000 g");
  ok(d.querySelectorAll("#sheetBody .aiFilled").length===4&&field(d,"price").value==="90","A material, colour, weight and the ABS price (90) marked for review");
  ok(/230–270°م/.test(hint())&&/1\.75 مم/.test(hint()),"A temp and diameter shown in the hint");
  ok(spools(w).length===0,"A nothing added before the button");
  const note=d.querySelector('[data-o="spoolAINote"]');
  ok(note&&!note.hidden&&/Anthropic ممكن تحتفظ فيها لين 30 يوم/.test(note.textContent),"A one plain line says where the photo goes (F03)");
  ok(!w.__asked,"A no question asked before reading");
  ok(sent.length===1,"A one provider call");
  ok(canvas.length===1&&canvas[0].w===1568&&canvas[0].h===1176&&canvas[0].type==="image/jpeg","A photo downscaled on device to 1568x1176 JPEG");
  ok(sent[0].body.messages[0].content[0].source.data===JPEG&&sent[0].body.messages[0].content[0].source.media_type==="image/jpeg","A Worker forwarded the downscaled JPEG");
  ok(s.urls.filter(u=>u==="POST /pro/label-read").length===1&&s.urls.includes("GET /pro/label-read"),"A app asked status then read once");
  const tables=env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name);
  ok(tables.includes("pro_label_usage")&&!tables.some(t=>/image|photo/i.test(t)),"A Worker kept only a counter");
  field(d,"color").value="أبيض مطفي";field(d,"color").dispatchEvent(new w.Event("input"));
  ok(d.querySelectorAll("#sheetBody .aiFilled").length===3,"A editing a field removes its mark");
  d.querySelector('#sheetBody [data-o="ok"]').click();await sleep(50);
  const sp=spools(w);
  ok(sp.length===1&&sp[0].mat==="ABS"&&sp[0].color==="أبيض مطفي"&&sp[0].size===1000,"A owner's add saves the reviewed spool");
  w.close();

  // B. Feature off (no key): no photo leaves the device; on-device path runs.
  env=baseEnv();s=setup(env);tok=await s.login("آيفون");sent.length=0;
  ({w,canvas}=s.open({p3dcalc_pro_device_v1:tok}));await sleep(250);
  d=await pickPhoto(w);
  ok(await until(()=>/أقرأ الصورة|تعذّرت|ما قدرت/.test(hint())),"B on-device reading starts");
  ok(!s.urls.includes("POST /pro/label-read")&&sent.length===0&&canvas.length===0,"B no upload while off");
  ok(field(d,"mat").value==="PLA"&&d.querySelectorAll("#sheetBody .aiFilled").length===0,"B fields untouched by AI");
  ok(!d.querySelector('[data-o="spoolAINote"]').hidden&&/^إذا كانت/.test(d.querySelector('[data-o="spoolAINote"]').textContent),"B line is conditional and always visible");
  w.close();

  // C. Not signed in to «أجهزتي»: same as off, no Worker call at all.
  env=baseEnv({ANTHROPIC_API_KEY:"sk-ant-test-"+"x".repeat(40)});s=setup(env);sent.length=0;
  ({w}=s.open({}));await sleep(250);
  d=await pickPhoto(w);await sleep(200);
  ok(!s.urls.some(u=>u.includes("/pro/label-read"))&&sent.length===0,"C signed-out device never calls the reader");
  w.close();

  // D. Provider says out of credit: clear message, falls back on device, nothing filled.
  env=baseEnv({ANTHROPIC_API_KEY:"sk-ant-test-"+"x".repeat(40)});s=setup(env);tok=await s.login("آيفون");sent.length=0;
  provider=()=>new Response(JSON.stringify({type:"error",error:{type:"invalid_request_error",message:"Your credit balance is too low to access the Anthropic API."}}),{status:400});
  ({w}=s.open({p3dcalc_pro_device_v1:tok}));await sleep(250);
  d=await pickPhoto(w);
  ok(await until(()=>/رصيد الذكاء الاصطناعي خلص|أقرأ الصورة|تعذّرت|ما قدرت/.test(hint())&&sent.length===1),"D credit error shown, then on-device fallback");
  ok(field(d,"mat").value==="PLA"&&d.querySelectorAll("#sheetBody .aiFilled").length===0&&spools(w).length===0,"D nothing filled or added");
  w.close();

  // E. F04: two photos in a row; the first (slow) answer must not fill the
  // second photo's sheet. And a field he edits while it reads is kept.
  env=baseEnv({ANTHROPIC_API_KEY:"sk-ant-test-"+"x".repeat(40)});s=setup(env);tok=await s.login("آيفون");sent.length=0;
  let releaseFirst;const firstGate=new Promise(r=>releaseFirst=r);
  provider=async()=>{if(sent.length===1){await firstGate;return msg(LABEL)}return msg({...LABEL,material:"PETG",product:"PETG Basic",colorEn:"Black",colorAr:"أسود",netWeightG:750})};
  ({w}=s.open({p3dcalc_pro_device_v1:tok}));await sleep(250);
  d=await pickPhoto(w);
  await until(()=>sent.length===1);
  const input=d.querySelector('[data-o="spoolPhoto"]');
  const file2=new w.File([Buffer.from(JPEG,"base64")],"IMG_5012.jpeg",{type:"image/jpeg"});
  Object.defineProperty(input,"files",{value:[file2],configurable:true});input.dispatchEvent(new w.Event("change"));
  ok(await until(()=>/عبّيت/.test(hint())),"E second photo read");
  ok(field(d,"mat").value==="PETG"&&field(d,"color").value==="أسود"&&field(d,"size").value==="750","E fields are the second photo's");
  releaseFirst();await sleep(200);
  ok(field(d,"mat").value==="PETG"&&field(d,"color").value==="أسود"&&field(d,"size").value==="750","E late first answer dropped");
  w.close();
  // Edit while reading.
  let releaseOne;const oneGate=new Promise(r=>releaseOne=r);sent.length=0;
  provider=async()=>{await oneGate;return msg(LABEL)};
  ({w}=s.open({p3dcalc_pro_device_v1:tok}));await sleep(250);
  d=await pickPhoto(w);await until(()=>sent.length===1);
  field(d,"color").value="أبيض حليبي";field(d,"color").dispatchEvent(new w.Event("input"));
  releaseOne();
  ok(await until(()=>/عبّيت/.test(hint())),"E read finished");
  ok(field(d,"color").value==="أبيض حليبي"&&field(d,"mat").value==="ABS","E his edit kept, other fields filled");
  ok(/خليت اللي عدّلته بنفسك: اللون/.test(hint()),"E hint says his edit was kept");
  w.close();

  // E2. F04 round 2: reply A arrives after close + reopen; his colour and price stay.
  let relA;const gA=new Promise(r=>relA=r);sent.length=0;
  provider=async()=>{await gA;return msg({...LABEL,colorAr:"أحمر",netWeightG:500})};
  ({w}=s.open({p3dcalc_pro_device_v1:tok}));await sleep(250);
  d=await pickPhoto(w);await until(()=>sent.length===1);
  d.getElementById("sheetX").click();await sleep(20);
  d.getElementById("buyBtn").click();await sleep(30);
  field(d,"color").value="أزرق";field(d,"color").dispatchEvent(new w.Event("input"));
  field(d,"price").value="77";field(d,"price").dispatchEvent(new w.Event("input"));
  relA();await sleep(300);
  ok(field(d,"color").value==="أزرق"&&field(d,"price").value==="77"&&field(d,"mat").value==="PLA"&&d.querySelectorAll("#sheetBody .aiFilled").length===0,"E2 reply A after close+reopen fills nothing in the new sheet");
  w.close();

  // F. F05: 500 g ABS label -> price for 500 g, per-kg reference unchanged.
  sent.length=0;provider=()=>msg({...LABEL,netWeightG:500});
  ({w}=s.open({p3dcalc_pro_device_v1:tok}));await sleep(250);
  d=await pickPhoto(w);
  ok(await until(()=>/عبّيت/.test(hint())),"F read finished");
  const absKg=90; // MAT_DEF default for ABS (AED per kg)
  ok(field(d,"size").value==="500"&&Number(field(d,"price").value)===Math.round(absKg/2),"F price follows 500 g ("+field(d,"price").value+" for "+absKg+"/kg)");
  ok(field(d,"price").closest(".in").classList.contains("aiFilled"),"F suggested price marked");
  d.querySelector('#sheetBody [data-o="ok"]').click();await sleep(50);
  const savedAbs=(JSON.parse(w.localStorage.getItem("p3dcalc_mats_v1")||"[]").find(m=>m.n==="ABS")||{}).p;
  ok(savedAbs===absKg,"F per-kg price saved as "+savedAbs+" (no doubling to "+absKg*2+")");
  w.close();
  // Typed price is never replaced.
  sent.length=0;let rel;const g3=new Promise(r=>rel=r);provider=async()=>{await g3;return msg({...LABEL,netWeightG:500})};
  ({w}=s.open({p3dcalc_pro_device_v1:tok}));await sleep(250);
  d=await pickPhoto(w);await until(()=>sent.length===1);
  field(d,"price").value="70";field(d,"price").dispatchEvent(new w.Event("input"));rel();
  ok(await until(()=>/عبّيت/.test(hint())),"F read finished (typed price)");
  ok(field(d,"price").value==="70"&&field(d,"size").value==="500","F typed price kept");
  w.close();

  try{fs.unlinkSync(tmp)}catch(e){}
  if(errors.length){console.log(errors.join("\n"));process.exit(1)}
  console.log("\nALL OK");process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

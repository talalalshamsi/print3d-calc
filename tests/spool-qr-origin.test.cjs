const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const qr=app.slice(app.indexOf("function portableSpool("),app.indexOf("function resolveSpoolCode("));
const codec=app.slice(app.indexOf("function b64enc("),app.indexOf("const shopColors="));

function runtime(initial=[]){
  const sandbox={URL,TextEncoder,TextDecoder,btoa:s=>Buffer.from(s,"binary").toString("base64"),atob:s=>Buffer.from(s,"base64").toString("binary"),spools:structuredClone(initial),num:(v,d=0)=>{const n=parseFloat(v);return Number.isFinite(n)&&n>=0?n:d}};
  vm.createContext(sandbox);
  vm.runInContext('const APP_URL="https://talalalshamsi.github.io/print3d-calc/";'+codec+qr+"\nthis.encode=spoolCode;this.decode=codeToSpool;",sandbox);
  return sandbox;
}

const spool={id:"abc123",mat:"PLA",color:"أسود",left:720,size:1000,empty:250,price:85,bought:"2026-12-17"};

test("portable QR round-trips through the one official app",()=>{
  const x=runtime(),url=x.encode(spool),decoded=x.decode(url);
  assert.match(url,/^https:\/\/talalalshamsi\.github\.io\/print3d-calc\/#sp-/);
  assert.equal(decoded.missing,true);
  assert.deepEqual(structuredClone(decoded.portable),spool);
});

test("foreign, malformed and query-bearing QR URLs are rejected",()=>{
  const x=runtime(),url=x.encode(spool),hash=new URL(url).hash;
  assert.equal(x.decode("https://evil.example/"+hash),null);
  assert.equal(x.decode("https://talalalshamsi.github.io/print3d-calc/?x=1"+hash),null);
  assert.equal(x.decode("garbage "+url),null);
  assert.equal(x.decode("#sp-not-base64"),null);
  assert.equal(x.decode(hash),null);
  assert.equal(x.decode(hash,{allowBareHash:true}).missing,true);
});

test("existing portable spool resolves without creating a duplicate",()=>{
  const x=runtime([spool]),result=x.decode(x.encode(spool));
  assert.equal(result.id,spool.id);
  assert.equal(result.missing,undefined);
  assert.equal(x.spools.length,1);
});

test("legacy labels remain readable but cannot silently create stock",()=>{
  const found=runtime([spool]).decode("#s-abc123",{allowBareHash:true});
  const missing=runtime().decode("https://talalalshamsi.github.io/print3d-calc/#s-abc123");
  assert.equal(found.id,"abc123");
  assert.deepEqual(structuredClone(missing),{missing:true});
});

test("portable fields are bounded before confirmation",()=>{
  const x=runtime(),bad={...spool,id:"!",mat:"",left:999999};
  const payload=Buffer.from(JSON.stringify(bad)).toString("base64url");
  assert.equal(x.decode("#sp-"+payload,{allowBareHash:true}),null);
  const huge={v:1,...spool,left:999999,size:999999,color:"x".repeat(100)};
  const value=x.decode("#sp-"+Buffer.from(JSON.stringify(huge)).toString("base64url"),{allowBareHash:true}).portable;
  assert.equal(value.size,100000);assert.equal(value.left,100000);assert.equal(value.color.length,60);
});

test("registration requires confirmation and rolls memory back on save failure",()=>{
  const body=app.slice(app.indexOf("function resolveSpoolCode("),app.indexOf("async function drawLabel("));
  assert.match(body,/تأكد من المادة والوزن الحالي/);
  assert.match(body,/beforeSpools=clone\(spools\),beforeLog=clone\(log\)/);
  assert.match(body,/catch\(e\)\{spools=beforeSpools;log=beforeLog/);
});

function registrationHarness({fail=false,existing=[]}={}){
  const source=app.slice(app.indexOf("function resolveSpoolCode("),app.indexOf("async function drawLabel("));
  const controls={
    '[data-o="ok"]':{},'[name="mat"]':{value:"PLA"},'[name="color"]':{value:"أسود"},'[name="left"]':{value:"640"}
  };
  const events=[];
  const sandbox={
    spools:structuredClone(existing),log:[],mats:[{n:"PLA"}],storageBlocked:false,
    matByName:n=>n==="PLA"?{n:"PLA"}:null,matSelect:()=>"",esc:String,num:(v,d=0)=>Number(v)>=0?Number(v):d,
    clone:structuredClone,addLog(e){sandbox.log.unshift(e)},uid:()=>"log1",today:()=>"2026-12-17",
    saveStock(){if(fail)throw Error("quota")},refreshAll(){},renderParts(){},closeSheet(){events.push("closed")},toast:m=>events.push(m),
    sheet(title,html,mount){events.push({title,html});mount({querySelector:s=>controls[s]})}
  };
  vm.createContext(sandbox);vm.runInContext(source+"\nthis.resolve=resolveSpoolCode;",sandbox);
  let ready=null;sandbox.resolve({missing:true,portable:structuredClone(spool)},s=>{ready=structuredClone(s)});
  return {sandbox,controls,events,click:()=>controls['[data-o="ok"]'].onclick(),ready:()=>ready};
}

test("confirmed portable spool saves once and uses the confirmed remaining weight",()=>{
  const h=registrationHarness();h.click();
  assert.equal(h.sandbox.spools.length,1);assert.equal(h.sandbox.spools[0].left,640);
  assert.equal(h.sandbox.log.length,1);assert.equal(h.ready().id,"abc123");
});

test("quota failure restores spool and log memory without reporting success",()=>{
  const h=registrationHarness({fail:true});h.click();
  assert.equal(h.sandbox.spools.length,0);assert.equal(h.sandbox.log.length,0);assert.equal(h.ready(),null);
  assert.ok(h.events.every(x=>typeof x!=="string"||!x.includes("تسجلت")));
});

test("duplicate id discovered at confirmation resolves existing spool without another write",()=>{
  const h=registrationHarness({existing:[spool]});h.click();
  assert.equal(h.sandbox.spools.length,1);assert.equal(h.sandbox.log.length,0);assert.equal(h.ready().id,"abc123");
});

test("public app sharing remains pinned to the official production URL",()=>{
  assert.match(app,/const APP_URL="https:\/\/talalalshamsi\.github\.io\/print3d-calc\/"/);
});

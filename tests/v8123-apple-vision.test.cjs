const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const src=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const code=src.slice(src.indexOf("const SPOOL_VISION_SHORTCUT="),src.indexOf("/* قراءة ملصق البكرة من الصورة نفسها"));
const token="1234".repeat(8);
function harness(){
  const applied=[],replaced=[],messages=[];
  const c={URL,Date,storageBlocked:false,history:{replaceState:(_a,_b,h)=>replaced.push(h)},$:(id)=>({hidden:false}),route:()=>{},toast:m=>messages.push(m),applied};
  vm.createContext(c);
  vm.runInContext(code+';globalThis.setPending=(p)=>spoolVisionPending=p;globalThis.getPending=()=>spoolVisionPending;',c);
  function pending(nonce=token,expires=Date.now()+10000){c.setPending({nonce,expires,returnHash:"#stock",apply:x=>applied.push(x)})}
  return {c,applied,replaced,messages,pending};
}
test("shortcut launch passes a fixed-origin fragment prefix and no query or label text",()=>{
  const {c}=harness(), u=new URL(c.spoolVisionLaunch("https://owner.example/app/?secret=never#stock",token));
  assert.equal(u.protocol,"shortcuts:");assert.equal(u.hostname,"run-shortcut");
  assert.equal(u.searchParams.get("name"),"INCIRA Label Scanner");
  assert.equal(u.searchParams.get("input"),"text");
  assert.equal(u.searchParams.get("text"),"https://owner.example/app/#vision/"+token+"/");
});
test("normalizes bounded plain text and rejects empty, missing or oversized input",()=>{
  const {c}=harness();assert.equal(c.spoolVisionText(" \u0000ABS\nWhite\u202e 1kg "),"ABS\nWhite 1kg");
  for(const x of [null,{},42," ", "x".repeat(4097)])assert.equal(c.spoolVisionText(x),"");
});
test("matching callback decodes once, clears hash and is one-shot",()=>{
  const h=harness();h.pending();const hash="#vision/"+token+"/"+encodeURIComponent("Hyper ABS\nWhite\n1.0kg");
  assert.equal(h.c.spoolVisionReturn(hash),true);assert.deepEqual(h.applied,["Hyper ABS\nWhite\n1.0kg"]);assert.deepEqual(h.replaced,["#stock"]);
  assert.equal(h.c.getPending(),null);h.c.spoolVisionReturn(hash);assert.equal(h.applied.length,1);
});
test("unsolicited, wrong, expired, blocked and malformed returns do not fill",()=>{
  const h=harness();const hash="#vision/"+token+"/ABS";
  h.c.spoolVisionReturn(hash);h.pending("a".repeat(32));h.c.spoolVisionReturn(hash);h.pending(token,Date.now()-1000);h.c.spoolVisionReturn(hash);
  h.pending();h.c.storageBlocked=true;h.c.spoolVisionReturn(hash);h.c.storageBlocked=false;h.pending();h.c.spoolVisionReturn("#vision/"+token);
  assert.deepEqual(h.applied,[]);assert.equal(h.replaced.length,5);
});
test("bad encoding or oversized text cannot become a successful candidate",()=>{
  const h=harness();h.pending();h.c.spoolVisionReturn("#vision/"+token+"/%E0%A4");h.pending();h.c.spoolVisionReturn("#vision/"+token+"/"+("x".repeat(4097)));
  assert.deepEqual(h.applied,["",""]);assert.equal(h.c.getPending(),null);
});
test("unrelated routes are untouched and no hosted API is used",()=>{
  const h=harness();assert.equal(h.c.spoolVisionReturn("#order/1"),false);assert.deepEqual(h.replaced,[]);
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage/.test(code));assert.ok(!src.includes("/pro/label-read"));
});

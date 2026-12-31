// 8.12.4: Apple Vision shortcut launch + one-time return (from PR #77, ChatGPT),
// joined with the 8.11.8 label reader. Real code from app.js, run in a VM.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const src=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const code=src.slice(src.indexOf("const SPOOL_VISION_SHORTCUT="),src.indexOf("/* قراءة ملصق البكرة من الصورة نفسها"));
const token="1234".repeat(8);
function harness(){
  const applied=[],replaced=[],messages=[];let routed=0;
  const c={URL,Date,storageBlocked:false,IncSpoolLabel:{MAX:4000},history:{replaceState:(_a,_b,h)=>replaced.push(h)},$:()=>({hidden:true}),route:()=>{routed++},toast:m=>messages.push(m)};
  vm.createContext(c);
  vm.runInContext(code+";globalThis.setPending=p=>spoolVisionPending=p;globalThis.getPending=()=>spoolVisionPending;",c);
  const pending=(nonce=token,expires=Date.now()+10000)=>c.setPending({nonce,expires,returnHash:"#stock",apply:x=>applied.push(x)});
  return {c,applied,replaced,messages,pending,routed:()=>routed};
}
test("launch: shortcuts:// with the shortcut name and only the app address plus nonce, no query or label",()=>{
  const {c}=harness(),u=new URL(c.spoolVisionLaunch("https://owner.example/app/?secret=never#stock",token));
  assert.equal(u.protocol,"shortcuts:");assert.equal(u.hostname,"run-shortcut");
  assert.equal(u.searchParams.get("name"),"INCIRA Label Scanner");
  assert.equal(u.searchParams.get("input"),"text");
  assert.equal(u.searchParams.get("text"),"https://owner.example/app/#vision/"+token+"/");
});
test("matching return decodes once, clears the address and is single use",()=>{
  const h=harness();h.pending();const hash="#vision/"+token+"/"+encodeURIComponent("Hyper ABS\nWhite\n1.0kg");
  assert.equal(h.c.spoolVisionReturn(hash),true);assert.deepEqual(h.applied,["Hyper ABS\nWhite\n1.0kg"]);assert.deepEqual(h.replaced,["#stock"]);
  assert.equal(h.c.getPending(),null);h.c.spoolVisionReturn(hash);assert.equal(h.applied.length,1,"replay refused");
});
test("unsolicited, wrong, expired, blocked and malformed returns never fill and are always cleared",()=>{
  const h=harness();const hash="#vision/"+token+"/ABS";
  h.c.spoolVisionReturn(hash);h.pending("a".repeat(32));h.c.spoolVisionReturn(hash);h.pending(token,Date.now()-1000);h.c.spoolVisionReturn(hash);
  h.pending();h.c.storageBlocked=true;h.c.spoolVisionReturn(hash);h.c.storageBlocked=false;h.pending();h.c.spoolVisionReturn("#vision/"+token);
  assert.deepEqual(h.applied,[]);assert.equal(h.replaced.length,5);
});
test("a return in another window (Safari) tells him to go back to the app and paste",()=>{
  const h=harness();h.c.spoolVisionReturn("#vision/"+token+"/ABS");
  assert.match(h.messages[0],/Safari/);assert.match(h.messages[0],/لصق نص الملصق/);assert.equal(h.routed(),1);
});
test("bad encoding, control characters and oversized text are handled",()=>{
  const h=harness();h.pending();h.c.spoolVisionReturn("#vision/"+token+"/%E0%A4");
  h.pending();h.c.spoolVisionReturn("#vision/"+token+"/"+encodeURIComponent("AB\u0000S"));
  h.pending();h.c.spoolVisionReturn("#vision/"+token+"/"+"x".repeat(13000));
  assert.deepEqual(h.applied,["","ABS"]);
  const h2=harness();h2.pending();h2.c.spoolVisionReturn("#vision/"+token+"/"+encodeURIComponent("y".repeat(5000)));
  assert.equal(h2.applied[0].length,4000);
});
test("other routes untouched; no network, storage or paid API in the shortcut path",()=>{
  const h=harness();assert.equal(h.c.spoolVisionReturn("#order/1"),false);assert.equal(h.c.spoolVisionReturn("#label=ABS"),false);assert.deepEqual(h.replaced,[]);
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage/.test(code));assert.ok(!src.includes("/pro/label-read"));
});
test("route checks the shortcut return first; the sheet clears its nonce on close and ignores late results",()=>{
  const r=src.slice(src.indexOf("function route(){"));assert.ok(r.indexOf("spoolVisionReturn(location.hash)")<r.indexOf("if(storageBlocked)return;"));
  const seg=src.slice(src.indexOf("function buySheet"),src.indexOf("function failSheet"));
  assert.ok(seg.includes('return ()=>{open=false;invalidate();stop();document.removeEventListener("visibilitychange",onVis);if(photoURL)URL.revokeObjectURL(photoURL)};'));
  assert.ok(seg.includes("if(!current(c))return;area.value=r.text;apply()"));
  assert.ok(seg.includes("spoolPasteInto(area,hint,applyText,()=>live(id))"));
  assert.ok(seg.includes("crypto.getRandomValues(new Uint8Array(16))"));
});

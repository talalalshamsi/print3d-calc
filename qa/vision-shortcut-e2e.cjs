// Real app DOM, synthetic labels and clipboard. Does not simulate iOS itself.
const {JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||"jsdom");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=process.argv[2]||".", errors=[];
const vc=new VirtualConsole();vc.on("jsdomError",e=>{if(!/Not implemented: navigation/.test(e.message))errors.push(e.message)});vc.on("error",e=>errors.push(String(e)));
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script src="([^"]+)"><\/script>/g,(_,src)=>`<script>${src==="app.js"?fs.readFileSync(path.join(root,src),"utf8").replace(/}\s*$/,"window.__visionEval=code=>eval(code);\n}"):fs.readFileSync(path.join(root,src),"utf8")}</script>`);
let clipboard=async()=>sample;
const sample="Product Name\n产品名称\nHyper ABS\nColor\n颜色\nWhite\nDiameter\n1.75mm\nN.W.\n重量\n1.0kg\nPrint Temp\n230-270°C", half="ABS White 500g";
const dom=new JSDOM(html,{url:"https://talalalshamsi.github.io/print3d-calc/#stock",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.TextEncoder=TextEncoder;w.document.fonts={load:async()=>[]};w.navigator.canShare=()=>false;w.URL.createObjectURL=()=>"blob:x";w.URL.revokeObjectURL=()=>{};w.open=()=>({});
  Object.defineProperty(w.navigator,"clipboard",{value:{readText:()=>clipboard()},configurable:true});
  w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get(t,k){return k==="measureText"?s=>({width:String(s).length*10}):()=>{}},set(){return true}});
}});
const w=dom.window,d=w.document,ev=x=>w.__visionEval(x),$=id=>d.getElementById(id),q=s=>d.querySelector("#sheetBody "+s),btn=s=>q('[data-o="'+s+'"]'),field=s=>q('[name="'+s+'"]');
const stock=()=>JSON.parse(w.localStorage.getItem("p3dcalc_spools_v1")||"[]");
const open=()=>{$("buyBtn").click();assert.ok(btn("visionLaunch"))};
const edit=(k,v)=>{field(k).value=v;field(k).dispatchEvent(new w.Event("input",{bubbles:true}))};
const tick=()=>new Promise(r=>setTimeout(r,0));
let count=0;
function check(v,m){assert.ok(v,m);console.log("ok -",m);count++}
(async()=>{
 const initial=stock().length;open();
 check(btn("visionLaunch").textContent.includes("Apple Vision"),"scan button in existing stock sheet");
 btn("visionPaste").click();await tick();
 check(field("mat").value==="ABS"&&field("color").value==="White"&&field("size").value==="1000","actual Apple Vision sample populates three fields");
 check(Number(field("price").value)===90,"suggested ABS price recalculated");
 check(stock().length===initial,"no automatic saving");
 $("sheetX").click();open();clipboard=async()=>half;edit("price","77");edit("color","أحمر");btn("visionPaste").click();await tick();
 check(field("mat").value==="ABS"&&field("size").value==="500"&&field("price").value==="77"&&field("color").value==="أحمر","manual edits survive import");
 $("sheetX").click();open();clipboard=async()=>half;btn("visionPaste").click();await tick();
 check(Number(field("price").value)===45,"500g suggested price scales once");
 $("sheetX").click();open();clipboard=async()=>{throw Error("denied")};btn("visionPaste").click();await tick();
 check(btn("spoolHint").textContent.includes("الصق النص"),"permission denied provides manual fallback");
 $("sheetX").click();open();let resolveOld;clipboard=()=>new Promise(r=>resolveOld=r);btn("visionPaste").click();$("sheetX").click();open();resolveOld(sample);await tick();
 check(field("mat").value!=="ABS"&&field("color").value==="","late clipboard result cannot fill reopened sheet");
 btn("visionLaunch").click();const token=ev("spoolVisionPending&&spoolVisionPending.nonce");
 check(/^[a-f0-9]{32}$/.test(token),"shortcut launches with one-time nonce");
 const hash="#vision/"+token+"/"+encodeURIComponent(sample);w.history.replaceState(null,"",hash);ev("route()");
 check(field("mat").value==="ABS"&&field("color").value==="White","return fragment fills open sheet");
 check(w.location.hash==="#stock"&&ev("spoolVisionPending")===null,"return fragment scrubbed and nonce consumed");
 edit("color","Black");w.history.replaceState(null,"",hash);ev("route()");
 check(field("color").value==="Black","replayed result does not overwrite");
 check(stock().length===initial,"both paths require explicit confirmation");
 btn("ok").click();
 check(stock().length===initial+1&&stock().at(-1).mat==="ABS","only explicit Add to stock saves");
 check(errors.length===0,"no unexpected DOM errors: "+errors.join("; "));
 console.log(count+"/"+count+" checks passed");
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});

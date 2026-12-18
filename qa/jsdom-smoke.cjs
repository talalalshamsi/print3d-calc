// Run: npm i jsdom (anywhere), then: JSDOM_PATH=/path/node_modules/jsdom node qa/jsdom-smoke.cjs .
// Simulation only: it does not replace a real iPhone/Safari test.
// jsdom smoke: load the real index.html with its real scripts, click through the v8 features.
const {JSDOM,VirtualConsole}=require(process.env.JSDOM_PATH||"jsdom");
const fs=require("fs"),path=require("path");
const root=process.argv[2];
const errors=[];
const vc=new VirtualConsole();vc.on("jsdomError",e=>errors.push("jsdom: "+(e.message||e)));vc.on("error",e=>errors.push("console.error: "+e));
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace('<link rel="stylesheet" href="styles.css">',()=>"<style>"+fs.readFileSync(path.join(root,"styles.css"),"utf8").replace(/@font-face\{[^}]*\}/g,"")+"</style>").replace(/<script src="([^"]+)"><\/script>/g,(m,src)=>`<script>${fs.readFileSync(path.join(root,src),"utf8")}<\/script>`);
const dom=new JSDOM(html,{url:"https://talalalshamsi.github.io/print3d-calc/#home",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.HTMLCanvasElement.prototype.getContext=()=>null;w.URL.createObjectURL=()=>"blob:x";w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.localStorage.setItem("p3dcalc_spools_v1",JSON.stringify([{id:"s1",mat:"PLA",color:"أبيض",left:1000,size:1000,empty:250,price:120}]));}});
const w=dom.window,d=w.document,$=id=>d.getElementById(id);
const ok=(c,m)=>{if(!c){errors.push("FAIL: "+m)}else console.log("ok -",m)};
const nav=h=>{w.location.hash=h;w.dispatchEvent(new w.HashChangeEvent("hashchange"))};
const type=(el,v)=>{el.value=v;el.dispatchEvent(new w.Event("input",{bubbles:true}))};
ok($("ver").textContent==="v8.0","version shows v8.0");
ok(d.title.startsWith("INCIRA PRO"),"title INCIRA PRO");
ok(!$("assistCard").hidden&&$("tips").children.length>0,"assistant card renders a tip on empty data");
// add a spool
// calculator: one part, loss warning
nav("calc");
const part=d.querySelector(".part");type(part.querySelector('[data-k="w"]'),"100");type(part.querySelector('[data-k="h"]'),"2");
type($("jobName"),"Synthetic smoke");type($("purge"),"4");
ok(/درهم|AED/.test($("price").textContent),"price renders: "+$("price").textContent);
$("margin").value="0";$("margin").dispatchEvent(new w.Event("input",{bubbles:true}));type($("disc"),"50");
ok(!$("priceWarn").hidden&&/خسارة/.test($("priceWarn").textContent),"loss warning shows when price < cost");
type($("disc"),"");$("margin").value="60";$("margin").dispatchEvent(new w.Event("input",{bubbles:true}));
ok($("priceWarn").hidden,"warning clears at 60% margin");
$("save").click();
const jobs=()=>JSON.parse(w.localStorage.getItem("p3dcalc_jobs_v1")||"[]");
ok(jobs().length===1&&jobs()[0].hist.length===1,"order saved with history");
ok(jobs()[0].d.purge==="4","colour waste stored on the order");
nav("orders");
const sel=d.querySelector("#saved select.st");ok(sel&&sel.options.length===8,"status select has 8 statuses");
sel.value="confirmed";sel.dispatchEvent(new w.Event("change",{bubbles:true}));
ok(jobs()[0].st==="confirmed","status → confirmed");
nav("home");
ok(!$("queueCard").hidden&&$("queue").children.length===1,"production queue shows the confirmed order");
$("queue").querySelector('[data-q="start"]').click();
ok(jobs()[0].st==="printing","queue start → printing");
const sp=()=>JSON.parse(w.localStorage.getItem("p3dcalc_spools_v1"))[0].left;
w.location.reload; // n/a
ok(true,"(stock is read from memory; checking storage)");
ok(Math.abs(sp()-896)<0.01,"start deducts 100 g + 4 g colour waste once: "+sp());
$("queue").querySelector('[data-q="ok"]').click();
d.querySelector('#sheetBody [name="g"]').value="98";d.querySelector('#sheetBody [data-o="ok"]').click();
ok(jobs()[0].st==="ready"&&jobs()[0].actual.g===98,"print result recorded, order ready");ok(Math.abs(sp()-896)<0.01,"ready does not deduct again");
nav("orders");d.querySelector('#saved [data-act="hist"]').click();
ok(/نتيجة الطباعة/.test($("sheetBody").textContent),"order history sheet lists the print result");
$("sheetX").click();
nav("home");
ok(/\d/.test($("repStats").textContent),"report card renders numbers");
d.querySelector('#repSeg [data-r="week"]').click();ok(d.querySelector('#repSeg [data-r="week"]').getAttribute("aria-pressed")==="true","report period switch");
// users
nav("settings");$("addUser").click();d.querySelector('#sheetBody [name="n"]').value="Synthetic worker";d.querySelector('#sheetBody [name="r"]').value="production";d.querySelector('#sheetBody [data-o="ok"]').click();
const pro=()=>JSON.parse(w.localStorage.getItem("p3dcalc_pro_v1"));
ok(pro().users.length===2&&pro().users[0].role==="owner","adding first staff user also creates the owner");
ok(!$("userPill").hidden,"user pill appears");
$("userPill").click();const btns=[...d.querySelectorAll("#sheetBody button[data-uid]")];btns[1].click();
ok(d.body.dataset.role==="production","switched to production role");
ok(d.querySelector('.tabbar [data-v="settings"]').hidden&&d.querySelector('.tabbar [data-v="calc"]').hidden,"settings and calculator hidden for production");
nav("settings");ok($("v-settings").hidden&&!$("v-home").hidden,"blocked route falls back to home");
ok(w.getComputedStyle($("repCard")).display==="none","finance report hidden for production");
$("userPill").click();[...d.querySelectorAll("#sheetBody button[data-uid]")][0].click();
ok(d.body.dataset.role==="owner","back to owner");
// accessories with reason
nav("stock");$("addAcc").click();d.querySelector('#sheetBody [name="name"]').value="Synthetic magnet";d.querySelector('#sheetBody [name="qty"]').value="12";d.querySelector('#sheetBody [name="min"]').value="10";d.querySelector('#sheetBody [data-o="ok"]').click();
d.querySelector('#accList [data-acc="move"]').click();d.querySelector('#sheetBody [name="d"]').value="-5";d.querySelector('#sheetBody [data-o="ok"]').click();
ok(pro().acc[0].qty===7,"accessory movement recorded");ok(/Synthetic magnet/.test($("tips").textContent),"assistant warns low accessory");
ok(JSON.parse(w.localStorage.getItem("p3dcalc_audit_v1")).some(a=>/Synthetic magnet: -5/.test(a.text)),"movement reason in audit log");
// product details
nav("calc");d.querySelector('.part [data-k="name"]').value="Synthetic keychain";d.querySelector('.part [data-k="name"]').dispatchEvent(new w.Event("input",{bubbles:true}));d.querySelector('.part [data-act="saveProd"]').click();
nav("settings");d.querySelector('#prodList [data-act="prodMeta"]').click();d.querySelector('#sheetBody [name="sku"]').value="kc-1";d.querySelector('#sheetBody [name="occ"]').value="العيد";d.querySelector('#sheetBody [data-o="ok"]').click();
const prods=JSON.parse(w.localStorage.getItem("p3dcalc_products_v1"));ok(prods[0].sku==="KC-1"&&prods[0].occ==="العيد","product details saved");
console.log(errors.length?"\n"+errors.join("\n"):"\nALL OK");
process.exit(errors.length?1:0);

const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const Pricing=require("../catalog-pricing.js");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const order=fs.readFileSync(path.join(__dirname,"..","order.js"),"utf8");
const section=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const compute=section("function compute(","/* BEGIN ORDER PRICE SAFETY */");
const catalog=section("/* BEGIN CATALOG PRICING */","/* END CATALOG PRICING */");
const prods=section("function prodCalc(p){","function renderProds(){");
const defaults=section("const QUOTE_DEFAULTS=","function newDraft()");
function setup(){
  const product={name:"Synthetic",mat:"PLA",w:100,h:1};
  const sandbox={CatalogPricing:Pricing,printers:[{id:"p",name:"Primary",watt:0,price:0,life:1,maint:0},{id:"expensive",name:"Other",watt:1000,price:999,life:1,maint:4}],mats:[{n:"PLA",p:100,d:1.24}],prods:[product],draft:{printer:"p",labMin:"20",extra:"5",margin:"60"},S:{shopName:"Fixture",shopLine:"",shopWa:"",cur:"AED",kwh:1,labRate:0,fail:0,round:1,minOrder:0,q1:10,d1:5,q2:25,d2:10,q3:50,d3:15,rushPct:25,rushDays:2,customFee:10},num:(v,f=0)=>{const n=parseFloat(v);return Number.isFinite(n)&&n>=0?n:f},daysTo:()=>null,fmt:String,waNumber:()=>"",shopColors:()=>[],location:{href:"https://example.invalid/"},b64enc:s=>Buffer.from(s).toString("base64url"),URL};
  vm.createContext(sandbox);vm.runInContext(defaults+"\n"+compute+"\n"+catalog+"\n"+prods+"\nthis.price=prodPrice;",sandbox);
  return {sandbox,product};
}
const cart=(c,q,days=null,custom=false)=>Pricing.total(c,[{unit:c.p[0][1],qty:q,custom}],days).s;
test("active order margin, labor, extras and printer cannot change the published catalog",()=>{
  const {sandbox:s,product}=setup();const before=JSON.stringify(s.buildCatalog()),one=s.price(product),five=s.catalogProductTotal(product,5);
  s.draft={printer:"expensive",labMin:"99",extra:"70",margin:"0",due:"2026-12-17",custom:true,disc:90};
  assert.equal(JSON.stringify(s.buildCatalog()),before);assert.equal(s.price(product),one);assert.equal(s.catalogProductTotal(product,5),five);
  assert.equal(one,24);assert.equal(five,88);
});
test("one-piece catalog, suggested price and customer cart use same calculation",()=>{const {sandbox:s,product}=setup();const c=s.buildCatalog();assert.equal(s.prodCalc(product).total,24);assert.equal(s.price(product),cart(c,1));assert.equal(s.catalogProductTotal(product,5),cart(c,5))});
test("catalog price reflects actual business settings rather than the draft",()=>{const {sandbox:s,product}=setup();s.mats[0].p=120;assert.equal(s.price(product),28);assert.equal(s.price(product),cart(s.buildCatalog(),1))});
test("manual one-piece target and calculated floor match visible catalog and cart",()=>{const {sandbox:s,product}=setup();product.price=40;assert.equal(s.price(product),40);assert.equal(cart(s.buildCatalog(),1),40);product.price=1;assert.equal(s.price(product),24);assert.equal(cart(s.buildCatalog(),1),24)});
test("rounding to configured step and min order stay consistent",()=>{const {sandbox:s,product}=setup();s.S.round=5;s.S.minOrder=31;assert.equal(s.price(product),31);assert.equal(cart(s.buildCatalog(),1),31);s.S.minOrder=0;assert.equal(s.price(product),25)});
test("new link carries fractional unit/base and exact shared rounding",()=>{const {sandbox:s,product}=setup();s.S.round=0;s.S.labRate=10;s.mats[0].p=101;const c=s.buildCatalog();assert.equal(c.b,13.33);assert.equal(c.p[0][1],16.16);assert.equal(s.price(product),29.49);assert.equal(cart(c,1),29.49);assert.equal(c.round,0)});
test("shared cart adds order setup only once, then quantity discount, rush and customization",()=>{const c={b:5,f:10,m:0,round:1,r:[25,2],t:[[10,10],[5,5]]};const t=Pricing.total(c,[{qty:6,unit:10,custom:true},{qty:4,unit:5,custom:true}],1);assert.equal(t.n,10);assert.equal(t.s,106);assert.equal(t.notes.length,3)});
test("legacy links retain default whole-unit rounding and zero quantity costs nothing",()=>{assert.equal(Pricing.total({b:5},[{qty:1,unit:1.1}]).s,7);assert.equal(Pricing.total({b:9,m:20},[{qty:0,unit:10}]).s,0)});
test("malformed negative prices, extreme discount and overflow cannot produce a negative or infinite total",()=>{assert.equal(Pricing.total({t:[[1,500]],round:0},[{qty:1,unit:100}]).s,10);assert.equal(Pricing.total({b:-99},[{qty:1,unit:-99}]).s,0);assert.equal(Pricing.total({b:1e308},[{qty:999,unit:1e308}]).n,0)});
function customer(c,available=true){
  const elements={},listeners={},opened=[];
  const element=id=>elements[id]??(elements[id]={value:"",hidden:false,addEventListener(type,fn){listeners[id+":"+type]=fn},focus(){},classList:{add(){},remove(){}}});
  const sandbox={document:{getElementById:element},location:{hash:"#c="+Buffer.from(JSON.stringify(c)).toString("base64url")},CatalogPricing:available?Pricing:undefined,TextDecoder,TextEncoder,atob,btoa,localStorage:{getItem:()=>null,setItem(){}},window:{open:url=>{opened.push(url);return {}}},setTimeout,clearTimeout};
  vm.createContext(sandbox);vm.runInContext(order,sandbox);
  return {elements,element,opened,click(){const card={dataset:{i:"0"},querySelector:()=>({}),classList:{toggle(){}}};listeners["prods:click"]({target:{closest:selector=>selector===".pc"?card:{dataset:{d:"1"}}}})}};
}
test("customer page renders the shared total and WhatsApp estimate consistently (mock DOM, no network)",()=>{const {sandbox:s}=setup();const c=s.buildCatalog();const page=customer(c);for(let i=0;i<5;i++)page.click();assert.equal(page.element("sum").textContent,"88.00 AED");page.element("cname").value="Synthetic";page.element("send").onclick();assert.equal(page.opened.length,1);assert.match(decodeURIComponent(page.opened[0]),/88\.00 AED/)});
test("missing shared pricing module safely disables customer page",()=>{const page=customer({p:[["Synthetic",5]]},false);assert.equal(page.element("form").hidden,true);assert.equal(page.element("bar").hidden,true)});
test("both pages load shared script first and precache it",()=>{for(const [page,script] of [["index.html","app.js"],["order.html","order.js"]]){const html=fs.readFileSync(path.join(__dirname,"..",page),"utf8");assert.ok(html.indexOf('src="catalog-pricing.js"')>=0&&html.indexOf('src="catalog-pricing.js"')<html.indexOf('src="'+script+'"'))}assert.match(fs.readFileSync(path.join(__dirname,"..","sw.js"),"utf8"),/"\.\/catalog-pricing\.js"/)});

test("HTML IDs are unique; settings IDs refer exclusively to real form controls",()=>{
  const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
  const ids=new Map();
  for(const [,tag,id] of html.matchAll(/<([a-z][\w-]*)\b[^>]*\s+id="([^"]+)"/gi)){assert.ok(!ids.has(id),"duplicate ID: "+id);ids.set(id,tag.toLowerCase())}
  const settings=JSON.parse(app.match(/const IN_IDS=(\[[^\n]+\]);/)[1]);
  for(const id of settings)assert.ok(["input","select","textarea"].includes(ids.get(id)),id);
  assert.equal(ids.get("shopWa"),"input");assert.equal(ids.get("shopListWa"),"button");assert.match(app,/\$\("shopListWa"\)\.onclick=/);
});
test("settings WhatsApp input persists and activates a customer order link after reload",()=>{
  const {sandbox:s}=setup();
  const elems={}, saved={};
  Object.assign(s,{$:id=>elems[id]??(elems[id]={value:"",addEventListener(type,fn){this.listener=fn},removeAttribute(k){delete this[k]}}),K:{set:"set"},writeLS:(k,v)=>{saved[k]=JSON.stringify(v)},esc:String,renderLogo(){},renderMats(){},renderPrinters(){},renderProds(){},renderFailHint(){},renderLastBk(){},renderParts(){},recalc(){},refreshAll(){}});
  vm.runInContext(section("const IN_IDS=","const PRN_DEF=")+"\n"+section("function waNumber(","function openWA(")+"\n"+section("function renderOL(){",'$("olCopy").onclick')+"\n"+section("function fillSettings(){","function renderFailHint(){"),s);
  s.fillSettings();assert.equal(elems.olShare.disabled,true);
  elems.shopWa.value="0501234567";elems.shopWa.listener();
  assert.equal(JSON.parse(saved.set).shopWa,"0501234567");assert.equal(elems.olShare.disabled,false);
  const encoded=new URL(elems.olOpen.href).hash.slice(3);assert.equal(JSON.parse(Buffer.from(encoded,"base64url")).w,"971501234567");
  s.S=JSON.parse(saved.set);elems.shopWa.value="";s.fillSettings();assert.equal(elems.shopWa.value,"0501234567");assert.equal(elems.olShare.disabled,false);
  elems.shopWa.value="";elems.shopWa.listener();assert.equal(elems.olShare.disabled,true);assert.equal(elems.olOpen.href,undefined);
});
test("synthetic customer WhatsApp message imports into a clean order with current defaults",()=>{
  const {sandbox:s}=setup();s.waNumber=()=>"971501234567";const page=customer(s.buildCatalog());for(let i=0;i<5;i++)page.click();
  page.element("cname").value="Synthetic buyer";page.element("send").onclick();
  const message=new URL(page.opened[0]).searchParams.get("text");assert.match(message,/#P3D:/);
  const button={},input={value:message};let stored=null;
  Object.assign(s,{spools:[],uid:()=>"synthetic",clone:x=>JSON.parse(JSON.stringify(x)),b64dec:x=>Buffer.from(x,"base64url").toString("utf8"),sheet:(title,html,mount)=>mount({querySelector:q=>q.includes("data-o")?button:input}),saveDraft:()=>{stored=JSON.parse(JSON.stringify(s.draft))},fillTop(){},renderParts(){},recalc(){},closeSheet(){},toast(){}});
  s.draft={printer:"expensive",labMin:"99",extra:"70",margin:"0"};
  vm.runInContext(section("function newPart(","const QUOTE_DEFAULTS=")+"\n"+section("function newDraft(","const matMin=")+"\n"+section("function pasteSheet(){",'$("pasteOrder").onclick'),s);
  s.pasteSheet();button.onclick();
  assert.equal(stored.name,"Synthetic buyer");assert.equal(stored.parts[0].qty,5);assert.equal(stored.parts[0].w,"100");assert.equal(stored.labMin,"20");assert.equal(stored.extra,"5");assert.equal(stored.margin,"60");assert.equal(stored.catalogEstimate.total,88);
});

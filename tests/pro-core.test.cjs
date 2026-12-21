"use strict";
// INCIRA PRO v8 business rules. Synthetic data only.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const P=require("../pro.js");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

test("eight statuses exist and the next-step flow ends at delivered",()=>{
  assert.deepEqual(Object.keys(P.STATUS),["new","await","confirmed","design","printing","ready","done","cancel"]);
  let st="new",seen=[st];while(P.NEXT[st]){st=P.NEXT[st][0];seen.push(st)}
  assert.deepEqual(seen,["new","confirmed","printing","ready","done"]);
  assert.equal(P.isOpen("done"),false);assert.equal(P.isOpen("cancel"),false);assert.equal(P.isOpen("ready"),true);
});
test("stock moves never deduct twice and never return twice",()=>{
  assert.equal(P.stockMove("confirmed","printing",false),"use");
  assert.equal(P.stockMove("printing","ready",true),"none");
  assert.equal(P.stockMove("ready","done",true),"none");
  assert.equal(P.stockMove("done","printing",true),"none");
  assert.equal(P.stockMove("printing","design",true),"restore");
  assert.equal(P.stockMove("design","confirmed",false),"none");
  assert.equal(P.stockMove("new","cancel",false),"none");
  assert.equal(P.stockMove("printing","cancel",true),"ask");
  assert.equal(P.stockMove("printing","cancel",true,false),"restore");
  assert.equal(P.stockMove("printing","cancel",true,true),"keep");
  assert.equal(P.stockMove("ready","cancel",true),"keep");
  assert.equal(P.stockMove("cancel","printing",true),"none");
  assert.equal(P.stockMove("cancel","printing",false),"use");
});
test("multicolour slots merge across plates and spool colours match only when close",()=>{
  const f=P.mergeFilaments([{fil:[{id:"1",type:"PLA",color:"#FFFFFF",g:10},{id:"2",type:"PLA",color:"#7A1322",g:4}]},{fil:[{id:"1",type:"PLA",color:"#ffffff",g:5},{id:"3",type:"PLA",color:"#000000",g:0}]}]);
  assert.deepEqual(f.map(x=>[x.id,x.g]),[["1",15],["2",4]]);
  const colorOf=c=>({white:"#f4f4f4",red:"#d63b3b",black:"#1d1d1d"})[c]||"var(--mut)";
  const spools=[{id:"w",color:"white",left:500},{id:"r",color:"red",left:0},{id:"k",color:"black",left:900}];
  assert.equal(P.nearestSpool("#FFFFFF",spools,colorOf).id,"w");
  assert.equal(P.nearestSpool("#d63b3b",spools,colorOf),null,"an empty spool is never picked");
  assert.equal(P.nearestSpool("#00ff00",spools,colorOf),null,"no guess for a colour that isn't in stock");
  assert.equal(P.purgeGrams(3,1.5,2),9);
});
test("loss and low margin warnings",()=>{
  assert.equal(P.priceWarnings(9,10,25)[0].level,"bad");
  assert.equal(P.priceWarnings(11,10,25)[0].level,"warn");
  assert.deepEqual(P.priceWarnings(20,10,25),[]);
});
test("production queue: printing first, then priority, then due date; ETA stacks per printer",()=>{
  const now=Date.parse("2026-12-18T08:00:00");
  const jobs=[
    {id:"a",st:"confirmed",due:"2026-12-25",date:"2026-12-01",R:{h:2},d:{printer:"p1"}},
    {id:"b",st:"confirmed",due:"2026-12-19",date:"2026-12-02",R:{h:3},d:{printer:"p1"}},
    {id:"c",st:"printing",startedAt:now-36e5,R:{h:4},d:{printer:"p1"}},
    {id:"d",st:"design",prio:"high",due:"2026-12-30",R:{h:1},d:{printer:"p1"}},
    {id:"e",st:"done",R:{h:9},d:{printer:"p1"}},{id:"f",st:"new",R:{h:9},d:{printer:"p1"}}];
  const q=P.productionQueue(jobs,[{id:"p1"}],now);
  assert.deepEqual(q.map(x=>x.id),["c","d","b","a"]);
  assert.equal(q[0].hours,3);assert.equal(q[1].startH,3);assert.equal(q[3].endH,9);
});
test("report separates revenue from real profit and ignores cancelled orders",()=>{
  const jobs=[{st:"done",date:"2026-12-10",paid:50,R:{total:100,totalCost:40,cur:"AED",items:[{name:"Keychain",q:10}]}},
    {st:"ready",date:"2026-12-12",paid:0,R:{total:60,totalCost:70,cur:"AED",items:[{name:"Stamp",q:1}]}},
    {st:"cancel",date:"2026-12-12",paid:0,R:{total:500,totalCost:10,cur:"AED",items:[]}},
    {st:"done",date:"2026-11-30",paid:0,R:{total:999,totalCost:1,cur:"AED",items:[]}}];
  const r=P.report(jobs,[{t:"2026-12-05",amt:15,cur:"AED"},{t:"2026-11-05",amt:99}],"2026-12-01","2026-12-31","AED");
  assert.equal(r.orders,2);assert.equal(r.revenue,160);assert.equal(r.cost,110);assert.equal(r.expenses,15);
  assert.equal(r.netProfit,35);assert.equal(r.receivable,110);assert.equal(r.best[0].name,"Keychain");
  const w=P.periodRange("week",Date.parse("2026-12-18T10:00:00"));assert.equal(w.from,"2026-12-12");assert.equal(w.prevTo,"2026-12-11");assert.equal(w.prevFrom,"2026-12-05");
  assert.match(P.toCSV([["a,b",'q"x']]),/^\ufeff"a,b","q""x"$/);
});
test("assistant uses only local facts and says so when there is nothing",()=>{
  assert.equal(P.assistantTips({jobs:[],today:"2026-12-18"})[0].id,"ok");
  const t=P.assistantTips({today:"2026-12-18",settings:{minMargin:25,lowG:300,cur:"AED"},
    jobs:[{name:"Late",st:"confirmed",due:"2026-12-10",paid:0,R:{total:10,totalCost:12}},{name:"Owed",st:"done",paid:0,R:{total:30,totalCost:10}}],
    spools:[{mat:"PETG",left:100}],mats:[{n:"PLA"},{n:"PETG"}],need:{PLA:500},stock:{PLA:200}});
  const ids=t.map(x=>x.id);
  for(const id of ["late","loss","short-PLA","low-PETG","owed"])assert.ok(ids.includes(id),id);
  assert.ok(!ids.includes("low-PLA"),"no reorder tip for a material without spools");
});
test("roles: owner can do everything; staff cannot delete, restore or change settings",()=>{
  assert.ok(P.canDo("owner","delete.order"));
  for(const r of ["orders","production","finance"])for(const a of ["delete.order","restore.backup","edit.settings","edit.roles"])assert.equal(P.canDo(r,a),false,r+" "+a);
  assert.ok(P.canDo("production",P.statusPerm("printing")));assert.equal(P.canDo("production",P.statusPerm("done")),false);
  assert.ok(P.canDo("orders",P.statusPerm("cancel")));assert.equal(P.canDo("orders",P.statusPerm("ready")),false);
});
test("multicolour sliced 3MF returns one entry per colour",async()=>{
  const zip=require("../fflate.min.js");const ctx={fflate:zip,TextDecoder,Uint8Array,Float64Array,Uint32Array,DataView,ArrayBuffer};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","model3d.js"),"utf8"),ctx);
  const cfg='<config><plate><metadata key="index" value="1"/><metadata key="prediction" value="7200"/><metadata key="weight" value="30"/><filament id="1" type="PLA" color="#FFFFFF" used_m="8" used_g="20"/><filament id="2" type="PLA" color="#7A1322" used_m="4" used_g="10"/></plate></config>';
  const bin=zip.zipSync({"Metadata/slice_info.config":zip.strToU8(cfg)});
  const r=await ctx.Model3D.read3MF(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength));
  assert.equal(r.grams,30);assert.equal(r.hours,2);
  assert.equal(JSON.stringify(r.filaments.map(f=>[f.color,f.g])),JSON.stringify([["#FFFFFF",20],["#7A1322",10]]));
});
test("brand: app name, fonts and colours are wired and cached offline",()=>{
  const root=path.join(__dirname,"..");const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),css=fs.readFileSync(path.join(root,"styles.css"),"utf8"),sw=fs.readFileSync(path.join(root,"sw.js"),"utf8");
  assert.match(html,/<title>INCIRA PRO/);assert.match(css,/--acc:#7A1322/);assert.match(css,/#F2C4AA/);assert.match(css,/#F9EAE1/);assert.match(css,/#FCF5EE/);
  for(const f of ["tajawal-400.woff2","tajawal-500.woff2","tajawal-700.woff2","amiri-700.woff2","pro.js"]){assert.ok(fs.existsSync(path.join(root,f)),f);assert.ok(sw.includes("./"+f),f+" cached")}
  assert.ok(html.indexOf('src="pro.js"')<html.indexOf('src="app.js"'));
  assert.ok(fs.existsSync(path.join(root,"logo-incira.webp")),"original logo kept");
});
test("product meta is cleaned, SKU unique, accessories alert when low",()=>{
  const m=P.cleanProductMeta({sku:" kc-001 !",occ:"العيد",type:"ميدالية",stage:"exp",en:"Keychain",occFake:1});
  assert.equal(m.sku,"KC-001");assert.equal(m.occ,"العيد");assert.equal(m.stage,"exp");
  assert.equal(P.cleanProductMeta({occ:"غير موجود"}).occ,"");
  assert.ok(P.skuTaken([{id:"a",sku:"KC-001"}],"KC-001","b"));assert.ok(!P.skuTaken([{id:"a",sku:"KC-001"}],"KC-001","a"));
  const t=P.assistantTips({jobs:[{name:"x",st:"done",paid:5,R:{total:5,totalCost:1}}],today:"2026-12-18",acc:[{name:"مغناطيس",qty:5,min:10},{name:"علب",qty:50,min:10}]});
  assert.ok(t.some(x=>x.id==="acc"&&/مغناطيس/.test(x.text)&&!/علب/.test(x.text)));
});
test("invoice QR: the code the invoice draws decodes back to the same facts (qrcode + jsQR, Arabic shop name)",()=>{
  const ctx={};vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","qrcode.min.js"),"utf8"),ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","jsqr.min.js"),"utf8"),ctx);
  const d={kind:"inv",no:"INV-0007",t:"2026-12-19",cur:"AED",total:157.5,vat:7.5,trn:"100000000000003"};
  const text=P.invoiceQRText(d,"إنسيرا INCIRA");
  assert.equal(text,"إنسيرا INCIRA | INV-0007 | 2026-12-19 | AED 157.50 | VAT 7.50 | TRN 100000000000003");
  ctx.text=text;
  const out=vm.runInContext(`(()=>{const q=qrcode(0,"M");q.addData(unescape(encodeURIComponent(text)),"Byte");q.make();const n=q.getModuleCount(),cell=6,size=(n+8)*cell;
    const data=new Uint8ClampedArray(size*size*4).fill(255);
    for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){const i=(((r+4)*cell+y)*size+(c+4)*cell+x)*4;data[i]=data[i+1]=data[i+2]=0}
    const res=(typeof jsQR!=="undefined"?jsQR:this.jsQR)(data,size,size);return res&&res.data})()`,ctx);
  assert.equal(out,text);
  assert.match(P.invoiceQRText({...d,void:true}),/VOID$/);
  assert.equal(P.invoiceQRText({kind:"rcp",no:"RCP-0001",t:"2026-12-19",cur:"AED",amt:20}),"INCIRA | RCP-0001 | 2026-12-19 | AED 20.00");
  for(const k of ["ivory","print"])assert.ok(P.INVOICE_THEMES[k].bg&&P.INVOICE_THEMES[k].ink==="#7A1322");
  assert.equal(P.INVOICE_THEMES.print.bg,"#FFFFFF");assert.equal(P.INVOICE_THEMES.ivory.bg,"#FCF5EE");
});
test("English interface: every Arabic text and label in index.html has a translation; user text is left alone",()=>{
  const I=require("../i18n.js");
  const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
  const body=html.slice(html.indexOf("<body>")).replace(/<script[\s\S]*?<\/script>/g,"").replace(/<[^>]*data-noi18n[^>]*>[^<]*<\/[^>]+>/g,"");
  const texts=[...body.matchAll(/>([^<]+)</g)].map(m=>m[1].replace(/\s+/g," ").trim()).filter(t=>/[\u0600-\u06FF]/.test(t));
  const attrs=[...body.matchAll(/(?:placeholder|aria-label|title)="([^"]*[\u0600-\u06FF][^"]*)"/g)].map(m=>m[1].trim());
  const missing=[...new Set([...texts,...attrs])].filter(t=>I.translate(t)==null);
  assert.deepEqual(missing,[]);
  assert.equal(I.translate("متأخر 4 يوم"),"Late 4 days");assert.equal(I.translate("55.00 درهم"),"55.00 AED");
  assert.equal(I.translate("محمد"),null);assert.equal(I.translate("Keychain"),null);
  for(const k of Object.keys(P.STATUS))assert.ok(I.translate(P.STATUS[k]),k);
});
test("services text keeps Al Ain styling and invitation ranges, policy and on-request pricing",()=>{
  const t=P.servicesText(P.SERVICES_DEF,P.POLICY_DEF,"INCIRA","AED");
  assert.match(t,/داخل العين فقط\): 350–750 AED/);assert.match(t,/الدعوات الرقمية: 20–65 AED/);assert.match(t,/التوزيعات والطباعة الثلاثية: حسب الطلب/);assert.match(t,/عربون 50%/);
  const c=P.cleanService({name:"  باقة  ",min:"500",max:"100"});assert.equal(c.name,"باقة");assert.equal(c.max,500,"max never below min");
});
test("30-day plan: one entry per day, occasion countdown, never claims to post",()=>{
  const plan=P.contentPlan("2026-11-11",[{n:"اليوم الوطني",ymd:"2026-12-02",idea:"أعلام"}],[{name:"Keychain",stage:"ready"},{name:"Stamp",stage:"exp"}]);
  assert.equal(plan.length,30);assert.equal(new Set(plan.map(x=>x.date)).size,30);
  assert.ok(plan.some(x=>x.title==="باقي 21 يوم على اليوم الوطني"));assert.ok(plan.some(x=>x.title==="باقي 7 أيام على اليوم الوطني"));
  assert.ok(plan.some(x=>x.title==="اليوم الوطني اليوم"));assert.ok(plan.some(x=>/Keychain/.test(x.title)));assert.ok(plan.some(x=>/Stamp/.test(x.script)),"experimental product goes to a poll, not a sale");
  assert.ok(!plan.some(x=>/Stamp/.test(x.title)&&/منتج الأسبوع/.test(x.title)));
  assert.deepEqual(P.contentPlan("2026-11-11",[],[]).map(x=>x.kind).filter(k=>!["post","reel","story"].includes(k)),[]);
});
test("A4 label sheets: 12 per page, inside the page, no overlap, all spools placed",()=>{
  const L=P.a4LabelLayout(25);
  assert.equal(L.pages.length,3);assert.deepEqual(L.pages.map(p=>p.length),[12,12,1]);
  for(const page of L.pages){for(const r of page){assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=L.W&&r.y+r.h<=L.H)}
    for(const a of page)for(const b of page)if(a!==b)assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,"no overlap")}
  assert.deepEqual(L.pages.flat().map(r=>r.i),[...Array(25).keys()]);
  // the generated PDF has one page object per sheet (checked through the app's own writer)
  const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");const src=app.slice(app.indexOf("function a4Pdf("),app.indexOf("function spoolSheet("));
  const ctx={TextEncoder,Blob,Uint8Array,String,Array};vm.createContext(ctx);vm.runInContext(src+";this.a4Pdf=a4Pdf",ctx);
  return ctx.a4Pdf([new Uint8Array([255,216,255,217]),new Uint8Array([255,216,255,217])],1240,1754).text().then(t=>{
    assert.equal((t.match(/\/Type \/Page /g)||[]).length,2);assert.match(t,/\/Count 2/);assert.match(t,/MediaBox \[0 0 595.28 841.89\]/);
    const off=+t.match(/startxref\n(\d+)/)[1];assert.equal(t.slice(off,off+4),"xref","xref offset points at the table");
  });
});
test("security: every page has a strict CSP (no inline scripts, no eval) and no inline event handlers",()=>{
  for(const f of ["index.html","order.html","about.html"]){
    const html=fs.readFileSync(path.join(__dirname,"..",f),"utf8");
    const m=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);assert.ok(m,f+" has CSP");
    assert.match(m[1],/script-src 'self';/);assert.doesNotMatch(m[1],/script-src[^;]*unsafe/);assert.match(m[1],/object-src 'none'/);
    assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>/,f+" no inline script");
    assert.doesNotMatch(html,/\son[a-z]+\s*=\s*["']/i,f+" no inline handlers");
  }
  for(const f of ["app.js","pro.js","i18n.js","order.js","model3d.js","catalog-pricing.js"]){
    const js=fs.readFileSync(path.join(__dirname,"..",f),"utf8");
    assert.doesNotMatch(js,/\beval\(|new Function\(/,f+" no eval");
  }
});

// 8.11.8: spool label text from Apple's on-device reading (iPhone Shortcut or
// «مسح النص» in the field) fills the «اشتريت بكرات» sheet. Real parser, real wiring.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const H=require('./spool-label-harness.cjs');
const L=require('../spool-label.js');
const root=H.root,app=H.app;
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const indexHtml=fs.readFileSync(path.join(root,'index.html'),'utf8');
const MY_MATS=['PLA','PETG','ABS','ASA','TPU','Nylon','PLA+','Resin'];

// Talal's real label (Creality Hyper ABS), as Apple's text reader returns it.
const HIS_LABEL='Product Name Hyper ABS\nColor White\nDiameter 1.75mm\nN.W. 1.0kg\nPrint Temp 230-270°C\nHyper-ABS5C526500239\nMADE IN CHINA';
// The same label read with OCR noise and the Chinese lines mixed in.
const HIS_LABEL_NOISY='CREALITY\n产品名称 Product Name：Hyper ABS\n颜色 Color：白色 White\n直径 Diameter：l.75mm\n净重 N.W.:1.Okg\n打印温度 Print Temp：230-270℃\n热床温度 Bed Temp：80-100℃\nHyper-ABS5C526500239\n中国制造 MADE IN CHINA';

test('his Hyper ABS label: material, weight, colour, diameter, temperature, brand',()=>{
  const r=L.parse(HIS_LABEL,MY_MATS);
  assert.equal(r.mat,'ABS');assert.equal(r.grams,1000);assert.equal(r.color,'White');
  assert.equal(r.diameter,'1.75');assert.deepEqual(r.temp,[230,270]);assert.equal(r.brand,'Creality');
  assert.equal(r.weightUnclear,false);
});
test('the serial number Hyper-ABS5C526500239 is not read as a material or a weight',()=>{
  const r=L.parse('Hyper-ABS5C526500239',MY_MATS);
  assert.equal(r.mat,'');assert.equal(r.grams,0);
});
test('noisy OCR with Chinese lines, full-width colons, ℃, l.75 and 1.Okg still reads right',()=>{
  const r=L.parse(HIS_LABEL_NOISY,MY_MATS);
  assert.equal(r.mat,'ABS');assert.equal(r.grams,1000);assert.equal(r.color,'White');
  assert.equal(r.diameter,'1.75');assert.deepEqual(r.temp,[230,270]);assert.deepEqual(r.bed,[80,100]);
});
test('Chinese-only colour and net weight 净重 are understood',()=>{
  const r=L.parse('PLA 颜色：黑色 净重：1kg',MY_MATS);
  assert.equal(r.color,'Black');assert.equal(r.grams,1000);assert.equal(r.mat,'PLA');
});
test('other common labels: PLA+ / PLA Plus, PETG-CF, 2.85 mm, two colour words, ºC',()=>{
  assert.equal(L.parse('Hyper PLA+ Matte Light Blue 1KG 190-230ºC',MY_MATS).mat,'PLA+');
  assert.equal(L.parse('eSUN PLA PLUS 1kg Black',MY_MATS).mat,'PLA+');
  const a=L.parse('Hyper PLA+ Matte Light Blue 1KG 190-230ºC',MY_MATS);
  assert.equal(a.color,'Light Blue');assert.deepEqual(a.temp,[190,230]);
  const b=L.parse('PETG-CF Color: Carbon 1kg 2.85mm',MY_MATS);
  assert.equal(b.mat,'PETG');assert.equal(b.diameter,'2.85');assert.equal(b.color,'Carbon');
  assert.equal(L.parse('eSUN PLA 1kg',MY_MATS).brand,'eSUN');
  assert.equal(L.parse('Bambu Lab PLA Basic 1kg',MY_MATS).brand,'Bambu Lab');
});
test('the Product Name line wins over other materials on the label',()=>{
  const r=L.parse('Product Name: PETG\nAlso works where PLA prints\n1kg',MY_MATS);
  assert.equal(r.mat,'PETG');
});
test('1kg and 1000g on one label agree, so the weight is used',()=>{
  assert.equal(L.parse('PLA 1kg (1000g) Black',MY_MATS).grams,1000);
});
test('a material that is not in his list is named, not guessed',()=>{
  const r=L.parse('PC Polycarbonate 1kg',['PLA','PETG']);
  assert.equal(r.mat,'');assert.equal(r.matUnknown,'PC');
  const w=H.parse('PC Polycarbonate 1kg',{mats:[{n:'PLA'},{n:'PETG'}]});
  assert.match(w.hint,/المادة PC مب موجودة في موادك/);
  assert.equal(w.fields.mat.value,'');
});
test('wiring: the sheet fields fill, each filled field is marked, extras show in the hint',()=>{
  const r=H.parse(HIS_LABEL,{mats:MY_MATS.map(n=>({n}))});
  assert.equal(r.fields.mat.value,'ABS');assert.equal(r.fields.size.value,'1000');assert.equal(r.fields.color.value,'White');
  assert.deepEqual(r.marked.sort(),['color','mat','size']);
  assert.match(r.hint,/^تم اقتراح: المادة، الوزن، اللون/);
  assert.match(r.hint,/Creality/);assert.match(r.hint,/القطر 1\.75 مم/);assert.match(r.hint,/230–270°/);
  assert.equal(r.matHook,1,'material change refreshes the suggested price');
});
test('wiring: fields he changed by hand keep his value',()=>{
  const r=H.parse(HIS_LABEL,{mats:MY_MATS.map(n=>({n})),touched:new Set(['color','size']),fields:{color:{value:'أبيض مطفي'},size:{value:'750'}}});
  assert.equal(r.fields.color.value,'أبيض مطفي');assert.equal(r.fields.size.value,'750');
  assert.equal(r.fields.mat.value,'ABS');
  assert.deepEqual(r.marked,['mat']);
});
test('2.85 mm is flagged so a wrong-size spool is noticed',()=>{
  assert.match(H.parse('PLA 1kg 2.85mm').hint,/انتبه: قطر 2\.85 مم/);
});
test('untrusted text: markup stays plain text and is capped in length',()=>{
  const evil='<img src=x onerror=alert(1)> PLA 1kg Black';
  const r=H.parse(evil);
  assert.equal(r.fields.mat.value,'PLA');assert.equal(r.fields.color.value,'Black');
  const long=L.parse('x'.repeat(50000)+' PLA 1kg',MY_MATS);
  assert.equal(long.mat,'','text past the cap is ignored');
  const seg=app.slice(app.indexOf('const SPOOL_EMPTY_HINT'),app.indexOf('function buySheet'));
  assert.ok(!/innerHTML/.test(seg),'the label path never writes HTML');
  assert.ok(seg.includes('hint.textContent=msg'));
});
test('#label= from the Shortcut: decoded, capped, junk rejected',()=>{
  assert.equal(L.fromHash('#label='+encodeURIComponent(HIS_LABEL)),HIS_LABEL);
  assert.equal(L.fromHash('#label='+encodeURIComponent('PLA+ 1kg')),'PLA+ 1kg','a plus sign survives');
  assert.equal(L.fromHash('#label=%E0%A4%A'),'','broken encoding gives empty text, no crash');
  assert.equal(L.fromHash('#stock'),null);
  assert.equal(L.fromHash('#label='+'a'.repeat(20000)),'','oversized address is refused');
  assert.ok(L.fromHash('#label='+encodeURIComponent('y'.repeat(6000))).length<=L.MAX);
});
test('route: #label= opens the filled sheet once and removes the text from the address',()=>{
  const seg=app.slice(app.indexOf('function route(){'),app.indexOf('window.addEventListener("hashchange",route)'));
  const line=seg.split('\n').find(l=>l.includes('/^label=/'));
  assert.ok(line,'route handles #label=');
  assert.ok(line.indexOf('history.replaceState')<line.indexOf('buySheet('),'address cleared before the sheet opens');
  assert.ok(line.includes('#stock"'));
  assert.ok(line.indexOf('route();')<line.indexOf('buySheet('),'sheet opens after the view renders (route closes sheets)');
  assert.ok(seg.indexOf('/^label=/')<seg.indexOf('if(!TITLES[v]'),'handled before unknown views fall back to home');
});
test('never adds by itself: only the «إضافة للمخزون» button writes spools',()=>{
  const seg=app.slice(app.indexOf('const SPOOL_EMPTY_HINT'),app.indexOf('function failSheet'));
  const pushes=seg.split('spools.push(').length-1;
  assert.equal(pushes,1);
  const okAt=seg.indexOf(`body.querySelector('[data-o="ok"]').onclick=`);
  assert.ok(okAt>0&&seg.indexOf('spools.push(')>okAt,'the one write sits inside the add button');
});
test('typed, pasted or scanned text fills the fields by itself; the paste button reads the clipboard',()=>{
  const seg=app.slice(app.indexOf('function buySheet'),app.indexOf('function failSheet'));
  assert.ok(seg.includes('area.addEventListener("input"'),'auto-fill on input (Scan Text inserts text)');
  assert.ok(app.includes('navigator.clipboard.readText()'),'clipboard paste for the Shortcut');
  assert.ok(app.includes('$("buyPasteBtn").onclick'),'stock screen button opens the sheet and pastes');
  assert.ok(indexHtml.includes('id="buyPasteBtn"'));
});
test('the misleading «يُقرأ من الصورة تلقائيًا» text is gone; Safari note exists',()=>{
  assert.ok(!app.includes('يُقرأ من الصورة تلقائيًا'));
  assert.ok(!app.includes('صوّر الملصق وسيقرأ التطبيق نصّه ويعبّي الحقول تلقائيًا'));
  assert.ok(app.includes('«مسح النص»'));
  assert.ok(app.includes('data-o="spoolSafari"'),'warns when the text landed in Safari, not the installed app');
});
test('spool-label.js is loaded before app.js and cached offline; version pins 8.12.4 / sw v70',()=>{
  assert.ok(indexHtml.indexOf('<script src="spool-label.js"></script>')>0);
  assert.ok(indexHtml.indexOf('spool-label.js')<indexHtml.indexOf('<script src="app.js">'));
  assert.ok(sw.includes('"./spool-label.js"'));
  assert.match(app,/const APP_VERSION="8\.12\.4";/);
  assert.match(sw,/const VERSION = "v70";/);
});

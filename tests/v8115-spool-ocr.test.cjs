const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const app=read('app.js'),sw=read('sw.js'),html=read('index.html'),scanner=require('../smart-scanner.js'),parser=require('../spool-label.js');
const names=['PLA','ABS','PETG'];
const sample='Product Name\n\n5 2 ah Hyper ABS\n\nColor White\nDiameter\nBA =p az 1.75mm\nNW. Print Temp °\na 1.0kg sensene --230-270°C\nHyper-ABS5C526500239\nons |';
test('actual iPhone transcript decodes all label fields',()=>{
 const r=scanner.parseLabel(sample,parser,names);assert.equal(r.mat,'ABS');assert.equal(r.color,'White');assert.equal(r.grams,1000);assert.equal(r.diameter,'1.75');assert.deepEqual(r.temp,[230,270]);assert.equal(r.brand,'Creality');
});
test('successful first recognition does not repeat',async()=>{
 const calls=[];const r=await scanner.bestRead(async(i,psm)=>{calls.push([i,psm]);return sample},'processed','original',parser,names);
 assert.deepEqual(calls,[['processed','3']]);assert.equal(scanner.score(r.parsed),5);
});
test('second pass uses sparse-text mode and picks stronger result',async()=>{
 const calls=[];const r=await scanner.bestRead(async(i,psm)=>{calls.push([i,psm]);return psm==='3'?'Hyper ABS White':sample},'processed','original',parser,names);
 assert.deepEqual(calls,[['processed','3'],['processed','11']]);assert.equal(r.parsed.grams,1000);
});
test('fallback is the original photo, only when cleaned passes are weak',async()=>{
 const calls=[];const r=await scanner.bestRead(async(i,psm)=>{calls.push([i,psm]);return i==='original'?'EN-PLA Red Net Weight 1000g 1.75mm':'White'},'processed','original',parser,names);
 assert.deepEqual(calls,[['processed','3'],['processed','11'],['original','3']]);assert.equal(r.parsed.mat,'PLA');assert.equal(r.parsed.color,'Red');
});
test('empty and ambiguous results are not invented',async()=>{
 const r=await scanner.bestRead(async()=>'',{}, {},parser,names);assert.equal(r.text,'');assert.equal(scanner.score(r.parsed),0);assert.equal(parser.parse('PLA Gross Weight 1kg',names).grams,0)
});
test('unsupported material is not silently mapped',()=>{
 const r=parser.parse('ASA White 1kg',names);assert.equal(r.mat,'');assert.equal(r.matUnknown,'ASA');
});
test('camera and gallery run OCR automatically and no worker starts on page load',()=>{
 assert.match(app,/IncSmartScanner\.read\(f,/);assert.match(app,/\["spoolPhoto","spoolGallery"\].*readPhoto\(f\)/);
 assert.ok(!html.includes('tesseract.min.js'));assert.match(read('smart-scanner.js'),/loadScript\("smart-ocr\/tesseract.min.js"\)/);
 assert.match(app,/save\.onclick=\(\)=>\{/);assert.match(app,/if\(!open\|\|busy\|\|saving\|\|storageBlocked\)return/);
});
test('exact tested OCR engine and preprocessing assets are local and service-worker cached',()=>{
 const hashes={
 'smart-ocr/eng.traineddata.gz':'4c2eca50c078bff5714711eec96f229a5ee4d1eeae063bb67409a0e214d6e376',
 'smart-ocr/preprocess.js':'bdb7ce34680a5ed573bd6fa7cc612059da22e2af8c087e33a7de3dd54bde4d58',
 'smart-ocr/tesseract-core-lstm.js':'6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85',
 'smart-ocr/tesseract-core-lstm.wasm':'66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3',
 'smart-ocr/tesseract.min.js':'000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e',
 'smart-ocr/worker.min.js':'576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d',
 'spool-label.js':'055512273db7f3a16f27ba7387f3bd2d0e015dc27fdf7926dadbe542936a4b4f'};
 for(const [p,hash] of Object.entries(hashes)){assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex'),hash,p);assert.ok(sw.includes('./'+p),p+' cached')}
 assert.match(sw,/const VERSION = "v89"/);
});
test('preprocess worker removes broad horizontal rules and returns valid pixels',()=>{
 const n=100,w=n,h=n,gray=new Uint8Array(w*h).fill(255);for(let x=8;x<92;x++)gray[50*w+x]=0;
 const self={};vm.runInNewContext(read('smart-ocr/preprocess.js'),{self,Uint8Array,Float32Array,Int32Array,Math});
 let out;self.postMessage=r=>out=r;self.onmessage({data:{gray:gray.buffer,w,h}});
 assert.equal(out.width,w);assert.equal(out.height,h);assert.equal(out.data[50*w+50],255);
});
test('scan adapter only resolves same-origin URLs, contains no storage or upload',()=>{
 const s=read('smart-scanner.js');assert.match(s,/new URL\("smart-ocr\/",location.href\)/);
 assert.doesNotMatch(s,/https?:\/\/|fetch\(|localStorage|sessionStorage|XMLHttpRequest/);
 assert.doesNotMatch(app,/\/pro\/label-read/); assert.match(app,/spoolVisionLaunch/);
});

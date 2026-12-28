const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const indexHtml=fs.readFileSync(path.join(root,'index.html'),'utf8');

// ---- Extract the real OCR block from app.js (from the lazy-lib marker to buySheet) ----
const blockStart=app.indexOf('let spoolOcrLib=null;');
const blockEnd=app.indexOf('function buySheet');
assert.ok(blockStart>0&&blockEnd>blockStart,'OCR block found in app.js');
const ocrBlock=app.slice(blockStart,blockEnd);

// ---- Run the REAL parseSpool onclick line (same harness pattern as v892) ----
function runRealParse(text,fields,hint){
  const line=app.split('\n').find(l=>l.includes('parseSpool')&&l.includes('.onclick='));
  assert.ok(line,'parseSpool line found');
  const button={};
  const body={querySelector:s=>s.includes('parseSpool')?button:{value:text}};
  vm.runInNewContext(line,{body,mats:[{n:'PLA'},{n:'PETG'}],g:k=>fields[k],upd:()=>{},hint,touched:new Set(),priceAuto:()=>false});
  button.onclick();
}

const flush=async()=>{for(let i=0;i<30;i++)await new Promise(r=>setTimeout(r,0))};

function makeHarness(recognizeImpl){
  const calls={loadScript:[],createWorker:[]};
  const fields={mat:{value:''},size:{value:'1000'},color:{value:''}};
  const hint={textContent:''};
  const textArea={value:''};
  let parseClicks=0;
  const body={querySelector:s=>{
    if(s.includes('spoolText'))return textArea;
    if(s.includes('parseSpool'))return {click:()=>{parseClicks++;runRealParse(textArea.value,fields,hint)}};
    throw new Error('unexpected selector '+s);
  }};
  const Tesseract={
    OEM:{LSTM_ONLY:1},
    createWorker:async(lang,oem,opts)=>{
      calls.createWorker.push({lang,oem,opts});
      return {recognize:recognizeImpl,terminate:async()=>{calls.terminated=true}};
    }
  };
  const ctx={
    loadScript:src=>{calls.loadScript.push(src);return Promise.resolve()},
    Tesseract,location:{href:'https://example.test/app/index.html'},URL,console
  };
  vm.runInNewContext(ocrBlock,ctx);
  return {ctx,calls,fields,hint,textArea,body,parseClicks:()=>parseClicks};
}

test('photo selection wires into OCR; engine is lazy (not loaded at startup)',()=>{
  assert.ok(app.includes('spoolPhotoRead(f,body,hint,')&&app.includes('return spoolPhotoOCR(file,body,hint,cur)'),'buySheet photo handler starts reading; on-device OCR stays the fallback');
  assert.ok(!indexHtml.includes('tesseract'),'index.html loads no OCR script at startup');
  const hits=app.split('ocr/tesseract.min.js').length-1;
  assert.equal(hits,1,'tesseract lib referenced once — inside the lazy loader path');
  assert.ok(app.indexOf('loadScript("ocr/tesseract.min.js")')>blockStart,'the reference sits inside the OCR block');
});

test('stub OCR text lands in the field verbatim, then the real parseSpool fills EN-PLA Black 1000g',async()=>{
  const label='Ender PLA Value Pack\nColor EN-PLA Black\nDiameter 1.75mm\nNet Weight 1000g';
  const h=makeHarness(async()=>({data:{text:label}}));
  h.ctx.spoolPhotoOCR({name:'label.jpg'},h.body,h.hint);
  assert.equal(h.hint.textContent,'أقرأ الصورة…','progress hint while reading');
  await flush();
  assert.equal(h.textArea.value,label,'recognized text is placed in the field exactly as read');
  assert.equal(h.parseClicks(),1,'existing parseSpool logic was triggered');
  assert.equal(h.fields.mat.value,'PLA','EN-PLA resolves to PLA');
  assert.equal(h.fields.size.value,'1000');
  assert.equal(h.fields.color.value,'Black');
  assert.match(h.hint.textContent,/تم اقتراح: المادة، الوزن، اللون/,'hint reports what was actually recognized');
  assert.deepEqual(h.calls.loadScript,['ocr/tesseract.min.js'],'engine library lazy-loaded on first photo');
  const w=h.calls.createWorker[0];
  assert.equal(w.lang,'eng');
  assert.ok(w.opts.workerPath.endsWith('ocr/ocr-worker.js'),'wrapper worker used');
  assert.ok(w.opts.corePath.endsWith('ocr/'),'local core path');
  assert.ok(w.opts.langPath.endsWith('ocr/lang'),'local language path');
  assert.ok(h.calls.terminated,'worker terminated after the run');
});

test('engine failure falls back to the manual path and blocks nothing',async()=>{
  const h=makeHarness(async()=>{throw new Error('boom')});
  h.ctx.spoolPhotoOCR({name:'x.jpg'},h.body,h.hint);
  await flush();
  assert.match(h.hint.textContent,/تعذّرت قراءة الصورة/);
  assert.match(h.hint.textContent,/الصق النص يدويًا/,'manual paste path is offered');
  assert.equal(h.textArea.value,'','field untouched on failure');
  assert.equal(h.parseClicks(),0,'no parse attempted');
});

test('empty OCR result asks for a closer/brighter photo or manual paste',async()=>{
  const h=makeHarness(async()=>({data:{text:'  \n '}}));
  h.ctx.spoolPhotoOCR({name:'x.jpg'},h.body,h.hint);
  await flush();
  assert.match(h.hint.textContent,/ما قدرت أقرأ نصًا واضحًا/);
  assert.match(h.hint.textContent,/إضاءة أفضل/);
  assert.equal(h.parseClicks(),0);
});

test('parseSpool rules are untouched by the OCR wiring (no market clause, EN-PLA logic intact)',()=>{
  const line=app.split('\n').find(l=>l.includes('parseSpool')&&l.includes('.onclick='));
  assert.ok(line.includes('lastIndexOf'),'EN-PLA hyphen logic still in the parse line');
  assert.ok(!line.includes('سوق'),'no market-price wording in the parse line');
  assert.ok(app.includes('الصورة وحدها ما تكفي'),'manual empty-field guidance from #64 stays');
});

test('OCR assets are bundled locally and exposed in sw.js',()=>{
  const must=[
    'ocr/tesseract.min.js','ocr/tesseract-worker.min.js','ocr/ocr-worker.js',
    'ocr/tesseract-core-simd-lstm.wasm.js','ocr/tesseract-core-lstm.wasm.js',
    'ocr/lang/eng.traineddata.gz.b64'
  ];
  for(const rel of must){
    assert.ok(fs.existsSync(path.join(root,rel)),rel+' exists');
    assert.ok(sw.includes('./'+rel),'sw.js exposes '+rel);
  }
  assert.match(sw,/const VERSION = "v69";/);
  const wrapper=fs.readFileSync(path.join(root,'ocr/ocr-worker.js'),'utf8');
  assert.ok(wrapper.includes('eng.traineddata.gz'),'wrapper answers the traineddata fetch');
  assert.ok(wrapper.includes('eng.traineddata.gz.b64'),'wrapper decodes the bundled base64 data');
  assert.ok(wrapper.includes('importScripts("tesseract-worker.min.js")'),'wrapper boots the stock worker');
  const b64=fs.readFileSync(path.join(root,'ocr/lang/eng.traineddata.gz.b64'),'utf8');
  const bytes=Buffer.from(b64,'base64');
  assert.ok(bytes.length>1500000,'traineddata payload is real size, got '+bytes.length);
  assert.equal(bytes[0],0x1f);assert.equal(bytes[1],0x8b);assert.equal(bytes[2],0x08); // gzip header
});

test('worker wrapper decodes the bundled data and answers the traineddata fetch locally',async()=>{
  const wrapper=fs.readFileSync(path.join(root,'ocr/ocr-worker.js'),'utf8');
  const b64OnDisk=fs.readFileSync(path.join(root,'ocr/lang/eng.traineddata.gz.b64'),'utf8');
  const gzOnDisk=Buffer.from(b64OnDisk,'base64');
  const imported=[];
  const self={
    location:{href:'https://example.test/app/ocr/ocr-worker.js'},
    fetch:async url=>{
      assert.ok(String(url).endsWith('ocr/lang/eng.traineddata.gz.b64'),'wrapper fetches only the bundled b64 data');
      return {ok:true,text:async()=>b64OnDisk};
    }
  };
  const ctx={self,URL,atob,Uint8Array,Response,Promise,Error,RegExp};
  ctx.importScripts=name=>{imported.push(name)};
  vm.runInNewContext(wrapper,ctx);
  assert.deepEqual(imported,['tesseract-worker.min.js'],'wrapper boots the stock worker after installing the fetch answer');
  const res=await self.fetch('https://example.test/app/ocr/lang/eng.traineddata.gz');
  const got=Buffer.from(await res.arrayBuffer());
  assert.ok(got.equals(gzOnDisk),'intercepted fetch returns the exact gzip bytes of the bundled data');
  assert.equal(got[0],0x1f);assert.equal(got[1],0x8b);
});

test('no external OCR endpoint anywhere in the app wiring',()=>{
  assert.ok(!ocrBlock.includes('http://')&&!ocrBlock.includes('https://'),'OCR block builds only local URLs');
  assert.ok(!app.includes('ocr.space')&&!app.includes('googleapis.com/vision'),'no hosted OCR API referenced');
});

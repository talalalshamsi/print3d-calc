const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const indexHtml=fs.readFileSync(path.join(root,'index.html'),'utf8');

// ---- Extract the real spool-read block from app.js (downscale -> server read -> sheet wiring) ----
const blockStart=app.indexOf('function spoolDownscale');
const blockEnd=app.indexOf('function buySheet');
assert.ok(blockStart>0&&blockEnd>blockStart,'spool-read block found in app.js');
const readBlock=app.slice(blockStart,blockEnd);

// ---- Run the REAL parseSpool onclick line (same harness pattern as v892/v8115) ----
function runRealParse(text,fields,hint){
  const line=app.split('\n').find(l=>l.includes('parseSpool')&&l.includes('.onclick='));
  assert.ok(line,'parseSpool line found');
  const button={};
  const body={querySelector:s=>s.includes('parseSpool')?button:{value:text}};
  vm.runInNewContext(line,{body,mats:[{n:'PLA'},{n:'PETG'}],g:k=>fields[k],upd:()=>{},hint});
  button.onclick();
}

const flush=async()=>{for(let i=0;i<30;i++)await new Promise(r=>setTimeout(r,0))};

const DEVICE_TOKEN=['pd1','test','token'].join('.');
function makeHarness({callResult,token=DEVICE_TOKEN}={}){
  const calls={device:[]};
  const canvasRec={};
  const fields={mat:{value:''},size:{value:'1000'},color:{value:''}};
  const hint={textContent:''};
  const textArea={value:''};
  let parseClicks=0;
  const body={querySelector:s=>{
    if(s.includes('spoolText'))return textArea;
    if(s.includes('parseSpool'))return {click:()=>{parseClicks++;runRealParse(textArea.value,fields,hint)}};
    throw new Error('unexpected selector '+s);
  }};
  class FakeImage{
    constructor(){this.naturalWidth=3000;this.naturalHeight=2000}
    set src(v){this._src=v;queueMicrotask(()=>this.onload&&this.onload())}
    get src(){return this._src}
  }
  const documentStub={createElement:tag=>{
    assert.equal(tag,'canvas');
    const c={width:0,height:0,getContext:()=>({drawImage:()=>{}}),
      toDataURL:(mime,q)=>{canvasRec.mime=mime;canvasRec.q=q;canvasRec.w=c.width;canvasRec.h=c.height;return 'data:image/jpeg;base64,QUJD'}};
    return c;
  }};
  const ctx={
    URL:{createObjectURL:()=>'blob:fake',revokeObjectURL:()=>{}},
    Image:FakeImage,document:documentStub,
    proDeviceToken:()=>token,
    proDeviceCall:async(path,opts)=>{calls.device.push({path,opts});return typeof callResult==='function'?callResult(path,opts):callResult},
    console
  };
  vm.runInNewContext(readBlock,ctx);
  return {ctx,calls,canvasRec,fields,hint,textArea,body,parseClicks:()=>parseClicks};
}

test('photo selection wires into the server read; the endpoint and device key are used',()=>{
  assert.ok(app.includes('spoolPhotoRead(f,body,hint)'),'buySheet photo handler starts the server read');
  assert.ok(readBlock.includes('"/pro/spool-read"'),'block posts to /pro/spool-read');
  assert.ok(readBlock.includes('proDeviceToken()'),'device key comes from the existing store');
  assert.ok(readBlock.includes('proDeviceCall'),'existing device-call channel is reused');
});

test('server text lands in the field verbatim, then the real parseSpool fills EN-PLA Black 1000g',async()=>{
  const label='Ender PLA Value Pack\nColor EN-PLA Black\nDiameter 1.75mm\nNet Weight 1000g';
  const h=makeHarness({callResult:{ok:true,status:200,data:{ok:true,text:label}}});
  h.ctx.spoolPhotoRead({name:'label.jpg'},h.body,h.hint);
  assert.equal(h.hint.textContent,'أقرأ الصورة…','progress hint while reading');
  await flush();
  assert.equal(h.calls.device.length,1,'exactly one server call');
  const call=h.calls.device[0];
  assert.equal(call.path,'/pro/spool-read');
  assert.equal(call.opts.method,'POST');
  assert.equal(call.opts.token,DEVICE_TOKEN);
  assert.equal(call.opts.body.mime,'image/jpeg');
  assert.equal(call.opts.body.image,'QUJD','base64 payload without the data: prefix');
  assert.equal(h.canvasRec.w,1600,'longest side downscaled to 1600');
  assert.equal(h.canvasRec.h,1067,'aspect ratio preserved');
  assert.equal(h.canvasRec.mime,'image/jpeg');
  assert.equal(h.canvasRec.q,0.85);
  assert.equal(h.textArea.value,label,'server text is placed in the field exactly as returned');
  assert.equal(h.parseClicks(),1,'existing parseSpool logic was triggered');
  assert.equal(h.fields.mat.value,'PLA','EN-PLA resolves to PLA');
  assert.equal(h.fields.size.value,'1000');
  assert.equal(h.fields.color.value,'Black');
  assert.match(h.hint.textContent,/تم اقتراح: المادة، الوزن، اللون/,'hint reports what was actually recognized');
});

test('server failure falls back to the manual path and blocks nothing',async()=>{
  const h=makeHarness({callResult:{ok:false,status:503,data:{error:'unconfigured'}}});
  h.ctx.spoolPhotoRead({name:'x.jpg'},h.body,h.hint);
  await flush();
  assert.match(h.hint.textContent,/تعذّرت قراءة الصورة/);
  assert.match(h.hint.textContent,/يدويًا/,'manual paste path is offered');
  assert.equal(h.textArea.value,'','field untouched on failure');
  assert.equal(h.parseClicks(),0,'no parse attempted');
});

test('signed-out device never calls the server and falls back the same way',async()=>{
  const h=makeHarness({callResult:{ok:true,status:200,data:{ok:true,text:'PLA 1kg Black'}},token:''});
  h.ctx.spoolPhotoRead({name:'x.jpg'},h.body,h.hint);
  await flush();
  assert.equal(h.calls.device.length,0,'no server call without a device key');
  assert.match(h.hint.textContent,/تعذّرت قراءة الصورة/);
  assert.equal(h.parseClicks(),0);
});

test('empty server text is treated as failure, not as a label',async()=>{
  const h=makeHarness({callResult:{ok:true,status:200,data:{ok:true,text:'   '}}});
  h.ctx.spoolPhotoRead({name:'x.jpg'},h.body,h.hint);
  await flush();
  assert.match(h.hint.textContent,/تعذّرت قراءة الصورة/);
  assert.equal(h.textArea.value,'');
  assert.equal(h.parseClicks(),0);
});

test('parseSpool rules are untouched by the new wiring (no market clause, EN-PLA logic intact)',()=>{
  const line=app.split('\n').find(l=>l.includes('parseSpool')&&l.includes('.onclick='));
  assert.ok(line.includes('lastIndexOf'),'EN-PLA hyphen logic still in the parse line');
  assert.ok(!line.includes('سوق'),'no market-price wording in the parse line');
  assert.ok(app.includes('الصورة وحدها ما تكفي'),'manual empty-field guidance from #64 stays');
});

test('Tesseract is fully removed: no engine, no assets, no references',()=>{
  assert.ok(!fs.existsSync(path.join(root,'ocr')),'ocr/ directory is gone');
  for(const [name,text] of [['app.js',app],['sw.js',sw],['index.html',indexHtml]]){
    assert.ok(!text.includes('ocr/'),name+' has no ocr/ reference');
    assert.ok(!/tesseract/i.test(text),name+' has no tesseract reference');
  }
  assert.ok(!app.includes('spoolOCRRecognize'),'old on-device recognizer is gone');
  assert.ok(!sw.includes('OCR_ASSETS'),'sw.js has no OCR asset list');
  assert.match(app,/const APP_VERSION="8\.11\.8";/);
  assert.match(sw,/const VERSION = "v67";/);
});

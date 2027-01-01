/* INCIRA Smart Scanner: local OCR pipeline from the iPhone-tested v2.
   Same preprocessing worker, trained data, core, engine and recognition passes.
   This adapter has no access to application storage or network APIs. */
(function(root){
  "use strict";
  function parseLabel(text,parser,names){
    const p=parser.parse(text,names);
    return {...p,mat:p.mat||p.matUnknown||""};
  }
  function score(r){return Number(!!r.mat)+Number(!!r.color)+Number(!!r.grams)+Number(!!r.diameter)+Number(!!r.temp)}
  async function bestRead(recogn,cleaned,source,parser,names){
    const pass=async(img,psm)=>{const text=String(await recogn(img,psm)||"").trim().slice(0,parser.MAX);return {text,parsed:parseLabel(text,parser,names)}};
    let best=await pass(cleaned,"3");
    if(score(best.parsed)<5){const b=await pass(cleaned,"11");if(score(b.parsed)>score(best.parsed))best=b}
    if(score(best.parsed)<3){const b=await pass(source,"3");if(score(b.parsed)>score(best.parsed))best=b}
    return best;
  }
  function stopped(signal){if(signal&&signal.aborted)throw new Error("scan cancelled")}
  function bounded(p,ms,signal){
    return new Promise((resolve,reject)=>{
      let timer;
      const cancel=()=>end(reject,new Error("scan cancelled"));
      const end=(fn,v)=>{clearTimeout(timer);if(signal)signal.removeEventListener("abort",cancel);fn(v)};
      if(signal&&signal.aborted){reject(new Error("scan cancelled"));return}
      if(signal)signal.addEventListener("abort",cancel,{once:true});
      timer=setTimeout(()=>end(reject,new Error("scan timeout")),ms);
      Promise.resolve(p).then(v=>end(resolve,v),e=>end(reject,e));
    });
  }
  const canvas=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
  async function process(gray,w,h,base,signal){
    let worker;
    try{
      worker=new Worker(base+"preprocess.js");
      return await bounded(new Promise((resolve,reject)=>{
        worker.onmessage=e=>{e.data.error?reject(new Error(e.data.error)):resolve(e.data)};
        worker.onerror=e=>reject(new Error(e.message||"processing failed"));
        worker.postMessage({gray:gray.buffer,w,h},[gray.buffer]);
      }),30000,signal);
    }finally{if(worker)worker.terminate()}
  }
  const ENLARGE_MAX_PX=4000000; // 2x enlargement stays under 16,000,000 pixels
  async function read(file,{loadScript,names=[],signal,onProgress=()=>{}}){
    stopped(signal);
    if(!file||file.size>30*1024*1024)throw new Error("file too large");
    const base=new URL("smart-ocr/",location.href).href;
    const progress=(message,value)=>{if(!signal||!signal.aborted)onProgress(message,value)};
    const url=URL.createObjectURL(file);
    let worker,done=false;
    try{
      progress("أجهّز الصورة…",5);
      const img=await bounded(new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error("unsupported image"));image.src=url}),15000,signal);
      // 9.0.5: this reader serves the spool label only, so its photo keeps
      // up to 2560px (was 1440): a label photographed small in the frame
      // reaches the engine with roughly twice the pixels per line.
      const scale=Math.min(1,2560/Math.max(img.naturalWidth,img.naturalHeight));
      const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
      if(w<37||h<37)throw new Error("image too small");
      const source=canvas(w,h),ctx=source.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(img,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h).data,gray=new Uint8Array(w*h);
      for(let i=0;i<gray.length;i++)gray[i]=Math.round(.299*pixels[i*4]+.587*pixels[i*4+1]+.114*pixels[i*4+2]);
      const r=await process(gray,w,h,base,signal);stopped(signal);
      const cleaned=canvas(r.width,r.height),cx=cleaned.getContext("2d"),d=cx.createImageData(r.width,r.height);
      for(let i=0;i<r.data.length;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=r.data[i];d.data[i*4+3]=255}
      cx.putImageData(d,0,0);
      // Past 1800px wide the cleaned image already hands the engine more
      // pixels than the old pipeline's 2x enlargement of a 1440px photo
      // did, so it is recognised as-is instead of being enlarged further.
      let enlarged=cleaned;
      // 9.0.7: also cap by area, so a tall photo (1800x2560) never asks for
      // a 2x canvas over 16 million pixels, which iPhone Safari draws blank.
      if(r.width<=1800&&r.width*r.height<=ENLARGE_MAX_PX){enlarged=canvas(r.width*2,r.height*2);const ec=enlarged.getContext("2d");ec.imageSmoothingEnabled=true;ec.drawImage(cleaned,0,0,enlarged.width,enlarged.height)}
      progress("أحمّل محرك القراءة المجاني على جهازك…",25);
      await bounded(loadScript("smart-ocr/tesseract.min.js"),30000,signal);
      stopped(signal);
      const start=root.Tesseract.createWorker("eng",root.Tesseract.OEM.LSTM_ONLY,{workerPath:base+"worker.min.js",corePath:base+"tesseract-core-lstm.js",langPath:base,workerBlobURL:false,cacheMethod:"none",logger:m=>{if(m.status==="recognizing text")progress("أقرأ الملصق…",40+Math.round(m.progress*55))}});
      start.then(w=>{if(done)w.terminate().catch(()=>{})}).catch(()=>{});
      worker=await bounded(start,90000,signal);
      const recogn=async(image,psm)=>{
        stopped(signal);await bounded(worker.setParameters({tessedit_pageseg_mode:psm}),15000,signal);
        const result=await bounded(worker.recognize(image),90000,signal);
        return result.data.text;
      };
      return await bestRead(recogn,enlarged,source,root.IncSpoolLabel,names);
    }finally{done=true;URL.revokeObjectURL(url);if(worker)await worker.terminate().catch(()=>{})}
  }
  const api={parseLabel,score,bestRead,read,ENLARGE_MAX_PX};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.IncSmartScanner=api;
})(typeof globalThis!=="undefined"?globalThis:this);

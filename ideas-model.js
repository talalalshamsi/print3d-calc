/* قراءة ملفات الطباعة (STL / 3MF) لقسم «أفكار الطباعة» — منقولة بأمانة من
   مركز الطباعة ثلاثية الأبعاد المستقل (model-parse) حتى تطلع نفس الأرقام:
   أبعاد بالمليمتر (منزلة عشرية وحدة)، حجم المجسّم بسم³ (منزلتان)، وعدد
   المثلثات. القراءة على الجهاز نفسه؛ ما يرتفع شي للخادم.
   ملفات 3MF مضغوطة zip وتنفك بمكتبة fflate (fflate.min.js) المحمّلة قبلها. */
(function(root){
"use strict";
const round2=n=>Math.round(n*100)/100;
const round1=n=>Math.round(n*10)/10;
function metricsFromTriangles(kind,tris,triCount){
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity,vol6=0;
  for(let t=0;t<triCount;t++){
    const o=t*9;
    const ax=tris[o],ay=tris[o+1],az=tris[o+2],bx=tris[o+3],by=tris[o+4],bz=tris[o+5],cx=tris[o+6],cy=tris[o+7],cz=tris[o+8];
    for(const p of [[ax,ay,az],[bx,by,bz],[cx,cy,cz]]){
      if(p[0]<minX)minX=p[0]; if(p[1]<minY)minY=p[1]; if(p[2]<minZ)minZ=p[2];
      if(p[0]>maxX)maxX=p[0]; if(p[1]>maxY)maxY=p[1]; if(p[2]>maxZ)maxZ=p[2];
    }
    vol6+=ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx);
  }
  const volumeMm3=Math.abs(vol6)/6;
  return {kind,dimX:round1(maxX-minX),dimY:round1(maxY-minY),dimZ:round1(maxZ-minZ),volumeCm3:round2(volumeMm3/1000),triangles:triCount};
}
function parseBinaryStl(buf){
  if(buf.byteLength<84)return null;
  const view=new DataView(buf);
  const count=view.getUint32(80,true);
  if(count===0||84+count*50!==buf.byteLength)return null;
  const tris=new Float32Array(count*9);
  for(let t=0;t<count;t++){
    const base=84+t*50+12;
    for(let v=0;v<9;v++)tris[t*9+v]=view.getFloat32(base+v*4,true);
  }
  return metricsFromTriangles("stl",tris,count);
}
function parseAsciiStl(text){
  const verts=[];
  const re=/vertex\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)/g;
  let m;
  while((m=re.exec(text))!==null)verts.push(Number(m[1]),Number(m[2]),Number(m[3]));
  if(verts.length<9||verts.length%9!==0)return null;
  return metricsFromTriangles("stl",new Float32Array(verts),verts.length/9);
}
function parseStl(buf){
  const binary=parseBinaryStl(buf);
  if(binary)return binary;
  const head=new TextDecoder().decode(buf.slice(0,Math.min(buf.byteLength,4000000)));
  if(head.trimStart().startsWith("solid")){
    const ascii=parseAsciiStl(new TextDecoder().decode(buf));
    if(ascii)return ascii;
  }
  throw new Error("تعذّرت قراءة ملف STL — تأكد أن الملف سليم وغير مضغوط.");
}
const UNIT_TO_MM={micron:0.001,millimeter:1,centimeter:10,meter:1000,inch:25.4,foot:304.8};
function parse3mfXml(xmlText,DOMParserImpl){
  const doc=new DOMParserImpl().parseFromString(xmlText,"application/xml");
  if(doc.querySelector("parsererror"))throw new Error("ملف 3MF تالف — تعذّرت قراءة محتواه.");
  const modelEl=doc.querySelector("model");
  const unit=((modelEl&&modelEl.getAttribute("unit"))||"millimeter").toLowerCase();
  const scale=UNIT_TO_MM[unit]!=null?UNIT_TO_MM[unit]:1;
  const meshes=new Map();
  const objects=new Map();
  doc.querySelectorAll("object").forEach(obj=>{
    const id=obj.getAttribute("id");
    if(!id)return;
    objects.set(id,obj);
    const mesh=obj.querySelector("mesh");
    if(!mesh)return;
    const vEls=mesh.querySelectorAll("vertices > v");
    const verts=new Float32Array(vEls.length*3);
    vEls.forEach((v,i)=>{verts[i*3]=Number(v.getAttribute("x")||0)*scale;verts[i*3+1]=Number(v.getAttribute("y")||0)*scale;verts[i*3+2]=Number(v.getAttribute("z")||0)*scale});
    const tEls=mesh.querySelectorAll("triangles > triangle");
    const tris=new Uint32Array(tEls.length*3);
    tEls.forEach((t,i)=>{tris[i*3]=Number(t.getAttribute("v1")||0);tris[i*3+1]=Number(t.getAttribute("v2")||0);tris[i*3+2]=Number(t.getAttribute("v3")||0)});
    meshes.set(id,{verts,tris});
  });
  if(!meshes.size)throw new Error("ما وجدنا مجسّمًا (mesh) داخل ملف 3MF.");
  const IDENTITY=[1,0,0,0,0,1,0,0,0,0,1,0];
  const parseTransform=s=>{
    if(!s)return IDENTITY;
    const nums=s.trim().split(/\s+/).map(Number);
    return nums.length===12&&nums.every(Number.isFinite)?nums:IDENTITY;
  };
  const mul=(a,b)=>{
    const r=new Array(12).fill(0);
    for(let row=0;row<3;row++)for(let col=0;col<4;col++){
      let sum=col===3?a[row*4+3]:0;
      for(let k=0;k<3;k++)sum+=a[row*4+k]*b[k*4+col];
      r[row*4+col]=sum;
    }
    return r;
  };
  const apply=(m,x,y,z)=>[m[0]*x+m[1]*y+m[2]*z+m[3],m[4]*x+m[5]*y+m[6]*z+m[7],m[8]*x+m[9]*y+m[10]*z+m[11]];
  const out={verts:[],tris:[]};
  const resolve=(objectId,mat,depth)=>{
    if(depth>6)return;
    const mesh=meshes.get(objectId);
    if(mesh){
      const base=out.verts.length/3;
      for(let i=0;i<mesh.verts.length;i+=3){const p=apply(mat,mesh.verts[i],mesh.verts[i+1],mesh.verts[i+2]);out.verts.push(p[0],p[1],p[2])}
      for(let i=0;i<mesh.tris.length;i++)out.tris.push(base+mesh.tris[i]);
      return;
    }
    const obj=objects.get(objectId);
    if(!obj)return;
    obj.querySelectorAll("components > component").forEach(comp=>{
      const childId=comp.getAttribute("objectid");
      if(childId)resolve(childId,mul(mat,parseTransform(comp.getAttribute("transform"))),depth+1);
    });
  };
  const items=doc.querySelectorAll("build > item");
  if(items.length)items.forEach(item=>{const id=item.getAttribute("objectid");if(id)resolve(id,parseTransform(item.getAttribute("transform")),0)});
  if(!out.tris.length)meshes.forEach((_mesh,id)=>resolve(id,IDENTITY,0));
  if(!out.tris.length)throw new Error("ما وجدنا مثلثات قابلة للقراءة داخل ملف 3MF.");
  const vertArr=new Float32Array(out.verts);
  const tris=new Float32Array(out.tris.length*3);
  for(let i=0;i<out.tris.length;i++){
    const vi=out.tris[i]*3;
    tris[i*3]=vertArr[vi];tris[i*3+1]=vertArr[vi+1];tris[i*3+2]=vertArr[vi+2];
  }
  return metricsFromTriangles("3mf",tris,out.tris.length/3);
}
function parse3mf(buf,unzip,DOMParserImpl){
  let files;
  try{files=unzip(new Uint8Array(buf))}catch(e){throw new Error("تعذّر فكّ ضغط ملف 3MF — تأكد أنه ملف 3MF سليم.")}
  const names=Object.keys(files);
  const modelName=names.find(n=>n.toLowerCase()==="3d/3dmodel.model")||names.find(n=>n.toLowerCase().endsWith(".model"));
  if(!modelName)throw new Error("ملف 3MF لا يحتوي نموذجًا ثلاثي الأبعاد.");
  return parse3mfXml(new TextDecoder().decode(files[modelName]),DOMParserImpl);
}
function parseModel(buf,name,opts){
  opts=opts||{};
  const unzip=opts.unzip||(root.fflate&&root.fflate.unzipSync);
  const DOMParserImpl=opts.DOMParser||root.DOMParser;
  const n=String(name||"").toLowerCase();
  if(n.endsWith(".stl"))return parseStl(buf);
  if(n.endsWith(".3mf")){
    if(!unzip)throw new Error("قارئ فكّ الضغط مو محمّل للحين.");
    if(!DOMParserImpl)throw new Error("قارئ XML مو متاح.");
    return parse3mf(buf,unzip,DOMParserImpl);
  }
  throw new Error("صيغة غير مدعومة — اختر ملف STL أو 3MF.");
}
root.IdeasModel={parseModel,parseStl,parse3mf};
})(typeof self!=="undefined"?self:this);

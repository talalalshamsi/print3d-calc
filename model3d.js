/* قراءة ملفات المجسمات على الجهاز نفسه (ما يرتفع شي للنت)
   STL (ثنائي ونصي) و 3MF (مقطّع أو غير مقطّع) و G-code
   - المقطّع (Creality Print / Orca / Bambu Studio): الوزن ووقت الطباعة من السلايسر نفسه
   - غير المقطّع و STL: الحجم والمساحة والمقاسات، والحاسبة تقدّر الوزن منها
   ملفات 3MF مضغوطة zip، وتنفك بمكتبة fflate (fflate.min.js) لازم تكون محمّلة قبل */
(function(root){
"use strict";
const UNIT={micron:0.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000};

/* ---------- mesh math ---------- */
function newAcc(){return {vol:0,area:0,tris:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]}}
function addTri(a,ax,ay,az,bx,by,bz,cx,cy,cz){
  a.vol+=(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx))/6;
  const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  a.area+=Math.sqrt(nx*nx+ny*ny+nz*nz)/2;a.tris++;
  const mn=a.min,mx=a.max;
  if(ax<mn[0])mn[0]=ax;if(bx<mn[0])mn[0]=bx;if(cx<mn[0])mn[0]=cx;
  if(ay<mn[1])mn[1]=ay;if(by<mn[1])mn[1]=by;if(cy<mn[1])mn[1]=cy;
  if(az<mn[2])mn[2]=az;if(bz<mn[2])mn[2]=bz;if(cz<mn[2])mn[2]=cz;
  if(ax>mx[0])mx[0]=ax;if(bx>mx[0])mx[0]=bx;if(cx>mx[0])mx[0]=cx;
  if(ay>mx[1])mx[1]=ay;if(by>mx[1])mx[1]=by;if(cy>mx[1])mx[1]=cy;
  if(az>mx[2])mx[2]=az;if(bz>mx[2])mx[2]=bz;if(cz>mx[2])mx[2]=cz;
}
// Merge complete mesh instances, not individual signed triangles. A reflective
// transform or a reversed object must not cancel the volume of another object.
// Keep signs within each mesh so oppositely wound inner cavity shells subtract.
function mergeMesh(acc,mesh){
  if(!mesh.tris)return;
  acc.vol+=Math.abs(mesh.vol);acc.area+=mesh.area;acc.tris+=mesh.tris;
  for(let i=0;i<3;i++){acc.min[i]=Math.min(acc.min[i],mesh.min[i]);acc.max[i]=Math.max(acc.max[i],mesh.max[i])}
}
function meshResult(a,extra){
  const size=a.tris?a.max.map((v,i)=>v-a.min[i]):[0,0,0];
  return Object.assign({kind:"mesh",volCm3:Math.abs(a.vol)/1000,areaCm2:a.area/100,size,tris:a.tris},extra||{});
}

/* ---------- STL ---------- */
function readSTL(buf){
  const dv=new DataView(buf), len=buf.byteLength;
  const n=len>=84?dv.getUint32(80,true):0;
  const head=new TextDecoder().decode(new Uint8Array(buf,0,Math.min(len,512))).trimStart().toLowerCase();
  const looksText=head.startsWith("solid")&&/facet|endsolid/.test(new TextDecoder().decode(new Uint8Array(buf,0,Math.min(len,4096))).toLowerCase());
  const exact=len>=84&&84+n*50===len, fits=len>=84&&n>0&&84+n*50<=len;
  const binary=exact||(!looksText&&fits);
  const a=newAcc();
  if(binary){
    for(let i=0,o=84;i<n;i++,o+=50){
      addTri(a,dv.getFloat32(o+12,true),dv.getFloat32(o+16,true),dv.getFloat32(o+20,true),
               dv.getFloat32(o+24,true),dv.getFloat32(o+28,true),dv.getFloat32(o+32,true),
               dv.getFloat32(o+36,true),dv.getFloat32(o+40,true),dv.getFloat32(o+44,true));
    }
  }else{
    const txt=new TextDecoder().decode(buf), re=/vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
    const v=[];let m;
    while((m=re.exec(txt))){v.push(+m[1],+m[2],+m[3]);if(v.length===9){addTri(a,...v);v.length=0}}
  }
  if(!a.tris)throw new Error("empty");
  return meshResult(a,{format:binary?"STL":"STL (نص)"});
}

/* ---------- G-code (رأس وذيل الملف فيهم أرقام السلايسر) ---------- */
function dur(s){
  s=String(s||"").trim();if(!s)return 0;
  if(/^\d+(\.\d+)?$/.test(s))return +s;
  const c=s.match(/^(\d+):(\d{1,2}):(\d{1,2})$/);if(c)return +c[1]*3600+ +c[2]*60+ +c[3];
  let t=0,ok=false;
  for(const [re,k] of [[/(\d+(?:\.\d+)?)\s*d(?:ays?)?\b/i,86400],[/(\d+(?:\.\d+)?)\s*h(?:ours?)?\b/i,3600],[/(\d+(?:\.\d+)?)\s*m(?:in(?:ute)?s?)?\b/i,60],[/(\d+(?:\.\d+)?)\s*s(?:ec(?:ond)?s?)?\b/i,1]]){const m=s.match(re);if(m){t+=m[1]*k;ok=true}}
  return ok?t:0;
}
const sumList=s=>String(s).split(/[,\s]+/).map(parseFloat).filter(x=>isFinite(x)&&x>0).reduce((a,b)=>a+b,0);
function readGcodeText(txt){
  let g=0,sec=0,lenM=0,m;
  if((m=txt.match(/;\s*total filament weight\s*\[g\]\s*[:=]\s*([\d.]+)/i)))g=+m[1];
  else if((m=txt.match(/;\s*(?:total\s+)?filament used\s*\[g\]\s*[:=]\s*([\d.,\s]+)/i)))g=sumList(m[1]);
  else if((m=txt.match(/;\s*(?:filament|plastic) weight\s*[:=]\s*([\d.]+)\s*g?/i)))g=+m[1];
  if((m=txt.match(/;\s*total estimated time\s*[:=]\s*([^;\n]+)/i)))sec=dur(m[1]);
  if(!sec&&(m=txt.match(/;\s*estimated printing time(?:\s*\(normal mode\))?\s*[:=]\s*([^;\n]+)/i)))sec=dur(m[1]);
  if(!sec&&(m=txt.match(/;\s*model printing time\s*[:=]\s*([^;\n]+)/i)))sec=dur(m[1]);
  if(!sec&&(m=txt.match(/^;TIME:\s*(\d+(?:\.\d+)?)\s*$/m)))sec=+m[1];
  if(!sec&&(m=txt.match(/;\s*build time\s*[:=]\s*([^\n]+)/i)))sec=dur(m[1]);
  if(!g&&(m=txt.match(/;\s*filament used\s*:\s*([\d.,\sm]+)/i)))lenM=sumList(m[1].replace(/m/g," "));     // Cura: بالمتر
  if(!g&&!lenM&&(m=txt.match(/;\s*(?:total\s+)?filament used\s*\[mm\]\s*[:=]\s*([\d.,\s]+)/i)))lenM=sumList(m[1])/1000;
  let type="";if((m=txt.match(/;\s*filament_type\s*=\s*([^\n;]+)/i)))type=m[1].split(/[;,]/)[0].trim();
  return {g,sec,lenM,type};
}
const HT=262144;
function headTail(u8){
  const d=new TextDecoder();
  if(u8.length<=HT*2)return d.decode(u8);
  return d.decode(u8.subarray(0,HT))+"\n"+d.decode(u8.subarray(u8.length-HT));
}
function gcodeResult(r,fmt){
  if(!(r.g>0||r.lenM>0)&&!(r.sec>0))throw new Error("nodata");
  return {kind:"sliced",format:fmt,grams:r.g,lengthM:r.lenM,hours:r.sec/3600,types:r.type?[r.type]:[],plates:1};
}

/* ---------- 3MF ---------- */
const attr=(s,k)=>{const m=s.match(new RegExp("(?:^|\\s)(?:[\\w-]+:)?"+k+'\\s*=\\s*"([^"]*)"'));return m?m[1]:null};
function mat(t){
  const v=String(t||"").trim().split(/\s+/).map(Number);
  return v.length===12&&v.every(isFinite)?v:[1,0,0,0,1,0,0,0,1,0,0,0];
}
function mul(a,b){ // apply a then b (3MF row-vector convention)
  const r=new Array(12);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)r[i*3+j]=a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j];
  for(let j=0;j<3;j++)r[9+j]=a[9]*b[j]+a[10]*b[3+j]+a[11]*b[6+j]+b[9+j];
  return r;
}
function parseModel(xml,path,objs){
  const unit=UNIT[(attr((xml.match(/<(?:\w+:)?model\b[^>]*>/)||[""])[0],"unit")||"millimeter").toLowerCase()]||1;
  const reObj=/<(?:\w+:)?object\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?object>/g;let m;
  while((m=reObj.exec(xml))){
    const id=attr(m[1],"id"),body=m[2],o={type:(attr(m[1],"type")||"model").toLowerCase(),name:attr(m[1],"name")||"",unit,verts:null,tris:null,comps:[]};
    const vs=body.match(/<(?:\w+:)?vertices\b[^>]*>([\s\S]*?)<\/(?:\w+:)?vertices>/);
    if(vs){
      // Vertex element has two dialects in the wild: <vertex> (slicers/CAD) and
      // the short <v> (the old ideas reader's files). Accept both — one reader
      // for every door. Triangles are <triangle v1/v2/v3> in both dialects.
      const v=[];const rv=/<(?:\w+:)?(?:vertex|v)\b([^>]*)\/?>/g;let x;
      while((x=rv.exec(vs[1]))){const a=x[1];v.push(+attr(a,"x"),+attr(a,"y"),+attr(a,"z"))}
      const t=[];const rt=/<(?:\w+:)?triangle\b([^>]*)\/?>/g;
      while((x=rt.exec(body))){const a=x[1];t.push(+attr(a,"v1"),+attr(a,"v2"),+attr(a,"v3"))}
      o.verts=Float64Array.from(v);o.tris=Uint32Array.from(t);
    }
    const rc=/<(?:\w+:)?component\b([^>]*)\/?>/g;let c;
    while((c=rc.exec(body))){const p=attr(c[1],"path");o.comps.push({key:norm(p||path)+"#"+attr(c[1],"objectid"),tf:mat(attr(c[1],"transform"))})}
    objs[norm(path)+"#"+id]=o;
  }
  const items=[];const bi=xml.match(/<(?:\w+:)?build\b[^>]*>([\s\S]*?)<\/(?:\w+:)?build>/);
  if(bi){const ri=/<(?:\w+:)?item\b([^>]*)\/?>/g;let it;while((it=ri.exec(bi[1]))){if(attr(it[1],"printable")==="0")continue;items.push({key:norm(path)+"#"+attr(it[1],"objectid"),tf:mat(attr(it[1],"transform"))})}}
  return items;
}
const norm=p=>String(p||"").replace(/^\/+/,"").toLowerCase();
function addObj(acc,objs,key,tf,depth){
  const o=objs[key];if(!o||depth>16)return 0;
  if(o.type==="support"||o.type==="other")return 0;
  let n=0;
  if(o.verts&&o.tris){
    const v=o.verts,t=o.tris,s=o.unit,M=tf,P=new Float64Array(v.length);
    for(let i=0;i<v.length;i+=3){const x=v[i]*s,y=v[i+1]*s,z=v[i+2]*s;
      P[i]=x*M[0]+y*M[3]+z*M[6]+M[9];P[i+1]=x*M[1]+y*M[4]+z*M[7]+M[10];P[i+2]=x*M[2]+y*M[5]+z*M[8]+M[11]}
    const mesh=newAcc();
    for(let i=0;i+2<t.length;i+=3){const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
      if(c+2>=P.length||a+2>=P.length||b+2>=P.length)continue;
      addTri(mesh,P[a],P[a+1],P[a+2],P[b],P[b+1],P[b+2],P[c],P[c+1],P[c+2])}
    if(mesh.tris){mergeMesh(acc,mesh);n=1;}
  }
  for(const c of o.comps)n=Math.max(n,addObj(acc,objs,c.key,mul(c.tf,tf),depth+1)?1:0);
  return n;
}
// One entry per AMS/CFS slot across all plates, with its colour (multicolour prints).
function mergeSlots(plates){
  const by=new Map();
  for(const p of plates)for(const f of p.fil){if(!(f.g>0))continue;const k=f.id+"|"+f.color.toLowerCase()+"|"+f.type;const c=by.get(k)||{id:f.id,type:f.type,color:f.color,g:0};c.g+=f.g;by.set(k,c)}
  return [...by.values()].map(f=>({...f,g:+f.g.toFixed(2)}));
}
function readSliceInfo(xml){
  const plates=[];const rp=/<plate\b[^>]*>([\s\S]*?)<\/plate>/g;let m;
  while((m=rp.exec(xml))){
    const b=m[1],meta=k=>{const r=b.match(new RegExp('<metadata\\s+key="'+k+'"\\s+value="([^"]*)"'));return r?r[1]:""};
    let g=parseFloat(meta("weight"))||0;const fil=[];const rf=/<filament\b([^>]*)\/?>/g;let f;
    while((f=rf.exec(b))){const used=parseFloat(attr(f[1],"used_g"))||0;fil.push({id:attr(f[1],"id")||"",type:attr(f[1],"type")||"",color:attr(f[1],"color")||"",g:used});}
    if(!g)g=fil.reduce((a,x)=>a+x.g,0);
    const objects=(b.match(/<object\b[^>]*>/g)||[]).filter(o=>attr(o,"skipped")!=="true").length;
    plates.push({g,sec:parseFloat(meta("prediction"))||0,fil,objects});
  }
  return plates;
}
async function read3MF(buf){
  const fl=root.fflate;if(!fl)throw new Error("nozip");
  const u8=new Uint8Array(buf);
  const names=[];fl.unzipSync(u8,{filter:f=>{names.push(f.name);return false}});
  const want=n=>/\.model$/i.test(n)||/(^|\/)_rels\/\.rels$/i.test(n)||/metadata\/(slice_info|project_settings)\.config$/i.test(n);
  const files=fl.unzipSync(u8,{filter:f=>want(f.name)});
  const txt=n=>new TextDecoder().decode(files[n]);
  const find=re=>Object.keys(files).find(n=>re.test(n));

  let infill=null,type="";
  const ps=find(/metadata\/project_settings\.config$/i);
  if(ps){try{const j=JSON.parse(txt(ps));const v=[].concat(j.sparse_infill_density??j.fill_density??[])[0];if(v!=null&&isFinite(parseFloat(v)))infill=parseFloat(v);type=[].concat(j.filament_type||[])[0]||""}catch(e){}}

  // 1) مقطّع: slice_info فيه الوزن والوقت لكل لوحة
  const si=find(/metadata\/slice_info\.config$/i);
  if(si){
    const plates=readSliceInfo(txt(si)).filter(p=>p.g>0||p.sec>0);
    if(plates.length){
      const all=plates.flatMap(p=>p.fil), used=all.filter(f=>f.g>0);
      const types=[...new Set((used.length?used:all).map(f=>f.type).filter(Boolean))];
      return {kind:"sliced",format:"3MF مقطّع",grams:plates.reduce((a,p)=>a+p.g,0),hours:plates.reduce((a,p)=>a+p.sec,0)/3600,
        plates:plates.length,objects:plates.reduce((a,p)=>a+p.objects,0),types:types.length?types:(type?[type]:[]),lengthM:0,filaments:mergeSlots(plates)};
    }
  }
  // 2) مقطّع بدون slice_info: لا نحسب أول لوحة فقط.
  const gnames=names.filter(n=>/\.gcode$/i.test(n)).sort();
  if(gnames.length===1){
    const gname=gnames[0],gc=fl.unzipSync(u8,{filter:f=>f.name===gname})[gname];
    try{const r=gcodeResult(readGcodeText(headTail(gc)),"3MF مقطّع");if(!r.types.length&&type)r.types=[type];return r}catch(e){}
  }else if(gnames.length>1){
    // Only sum unambiguously numbered plate files. Don't guess duplicate or
    // auxiliary G-code entries; fail safely instead of under/over-quoting.
    const ids=gnames.map(n=>n.match(/(?:^|\/)plate[_-]?(\d+)\.gcode$/i)?.[1]).map(x=>x==null?null:Number(x));
    if(gnames.length>64||ids.some(x=>!Number.isSafeInteger(x)||x<1)||new Set(ids).size!==ids.length)throw new Error("ambiguousplates");
    const plates=[];
    for(const gname of gnames){
      const gc=fl.unzipSync(u8,{filter:f=>f.name===gname})[gname];
      const r=readGcodeText(headTail(gc));
      if(!(r.sec>0&&(r.g>0||r.lenM>0)))throw new Error("incompleteplates");
      plates.push(r);
    }
    const allWeight=plates.every(p=>p.g>0),allLength=plates.every(p=>!(p.g>0)&&p.lenM>0);
    const types=[...new Set(plates.map(p=>p.type||type).filter(Boolean))];
    if(!allWeight&&(!allLength||types.length>1))throw new Error("incompleteplates");
    return {kind:"sliced",format:"3MF مقطّع",grams:allWeight?plates.reduce((a,p)=>a+p.g,0):0,
      lengthM:allLength?plates.reduce((a,p)=>a+p.lenM,0):0,hours:plates.reduce((a,p)=>a+p.sec,0)/3600,types,plates:plates.length};
  }
  // 3) غير مقطّع: المجسم نفسه
  const rels=find(/(^|\/)_rels\/\.rels$/i);
  let rootPath=norm("3D/3dmodel.model");
  if(rels){const t=txt(rels).match(/Target="([^"]+\.model)"/i);if(t)rootPath=norm(t[1])}
  const modelNames=Object.keys(files).filter(n=>/\.model$/i.test(n));
  const rootName=modelNames.find(n=>norm(n)===rootPath)||modelNames[0];
  if(!rootName)throw new Error("nomodel");
  const objs={};let items=[];
  for(const n of modelNames){const it=parseModel(txt(n),n,objs);if(n===rootName)items=it}
  if(!items.length)items=Object.keys(objs).filter(k=>k.startsWith(norm(rootName)+"#")).map(k=>({key:k,tf:mat()}));
  const acc=newAcc();let count=0;
  for(const it of items)count+=addObj(acc,objs,it.key,it.tf,0)?1:0;
  if(!acc.tris)throw new Error("empty");
  return meshResult(acc,{format:"3MF",objects:count,infill,types:type?[type]:[]});
}

/* ---------- المدخل ---------- */
async function read(file){
  const name=file.name||"", ext=(name.match(/\.([a-z0-9]+)$/i)||["",""])[1].toLowerCase();
  if(ext==="gcode"||ext==="gco"||ext==="g"){
    const head=new Uint8Array(await file.slice(0,HT).arrayBuffer());
    const tail=file.size>HT?new Uint8Array(await file.slice(Math.max(HT,file.size-HT)).arrayBuffer()):new Uint8Array(0);
    const d=new TextDecoder();
    return gcodeResult(readGcodeText(d.decode(head)+"\n"+d.decode(tail)),"G-code");
  }
  const buf=await file.arrayBuffer();
  const u8=new Uint8Array(buf,0,Math.min(4,buf.byteLength));
  const isZip=u8[0]===0x50&&u8[1]===0x4b;
  if(ext==="3mf"||isZip)return read3MF(buf);
  if(ext==="stl"||!ext)return readSTL(buf);
  throw new Error("type");
}

root.Model3D={read,readSTL,read3MF,readGcodeText,dur};
})(typeof self!=="undefined"?self:globalThis);

// V8.11.1 (Talal, 28 Dec 2026): «قارئ واحد للبابين» — one reader for both
// doors. An idea added from a print file is now read by the calculator's own
// Model3D reader (model3d.js); the separate lightweight ideas reader
// (ideas-model.js) is deleted. It read only ONE .model file inside a 3MF, so
// production-layout files (Bambu/Orca/Creality: the mesh lives in a separate
// object file referenced by a component p:path) came back with no mesh, and
// files written with <vertex> elements came back with a NaN volume that the
// sheet showed as 0.00 with an empty volume field — Talal's Eid gate plate.
// The unification also had to cover the opposite dialect: the old ideas
// reader accepted the short <v> vertex element, which Model3D used to reject
// ("empty"), so model3d.js now accepts BOTH <vertex> and <v> (triangles are
// <triangle v1/v2/v3> in both dialects). A sliced file (slice_info / gcode)
// opens no ideas sheet: its exact grams/hours belong to the calculator.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const plain=o=>JSON.parse(JSON.stringify(o));
const repo=p=>path.join(__dirname,'..',p);
const app=fs.readFileSync(repo('app.js'),'utf8');
const sw=fs.readFileSync(repo('sw.js'),'utf8');

test('version 8.11.1 or later with service worker v60 or later',()=>{
  const v=app.match(/const APP_VERSION="(\d+)\.(\d+)\.(\d+)";/);
  assert.ok(v&&( +v[1]>8||+v[1]===8&&+v[2]>11||+v[1]===8&&+v[2]===11&&+v[3]>=1),v&&v[0]);
  const c=sw.match(/const VERSION = "v(\d+)";/);
  assert.ok(c&&+c[1]>=60,c&&c[1]);
});

test('useIdeaFile reads through Model3D — the one reader — and nothing else',()=>{
  const body=app.slice(app.indexOf('async function useIdeaFile'),app.indexOf('/* Borrow into the calculator'));
  assert.ok(body.length>200,'useIdeaFile present');
  assert.match(body,/loadScript\("fflate\.min\.js"\);await loadScript\("model3d\.js"\)/);
  assert.match(body,/await self\.Model3D\.read\(f\)/);
  assert.doesNotMatch(body,/ideas-model|IdeasModel/);
  // The calculator's own error wording is reused for read failures.
  assert.match(body,/ارفع ملف STL أو 3MF أو G-code/);
  assert.match(body,/ما لقيت مجسم داخل الملف/);
  // A mesh that is not closed never opens a sheet with a zero volume.
  assert.match(body,/المجسم مو مقفول، ما قدرت أحسب حجمه/);
  assert.match(body,/ideaCalcSheet\(null,/);
});

test('a sliced idea file is pointed at the calculator and opens no sheet',()=>{
  const body=app.slice(app.indexOf('async function useIdeaFile'),app.indexOf('/* Borrow into the calculator'));
  const slicedAt=body.indexOf('r.kind==="sliced"');
  const sheetAt=body.indexOf('ideaCalcSheet(null,');
  assert.ok(slicedAt>0&&sheetAt>slicedAt,'sliced is handled before the sheet can open');
  assert.match(body,/هذا ملف مقطّع جاهز — أرقامه الدقيقة \(الوزن والوقت\) تطلع بالحاسبة/);
});

test('the separate ideas reader is gone: no file, no cache entry, no caller',()=>{
  assert.equal(fs.existsSync(repo('ideas-model.js')),false);
  assert.doesNotMatch(sw,/ideas-model\.js/);
  assert.doesNotMatch(app,/IdeasModel|ideas-model\.js/);
  assert.match(sw,/"\.\/model3d\.js"/);
});

/* ---------- fixtures: hand-built files with hand-computed answers ---------- */
function loadReader(){
  const ctx={self:{},console,TextDecoder,TextEncoder};
  ctx.self=ctx;ctx.globalThis=ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(repo('fflate.min.js'),'utf8'),ctx);
  vm.runInContext(fs.readFileSync(repo('model3d.js'),'utf8'),ctx);
  return ctx;
}
const CUBE_IDX=[[0,3,2],[0,2,1],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[2,3,7],[2,7,6],[1,2,6],[1,6,5],[3,0,4],[3,4,7]];
const cubeVerts=s=>[[0,0,0],[s,0,0],[s,s,0],[0,s,0],[0,0,s],[s,0,s],[s,s,s],[0,s,s]];
function meshXml(vertTag,s){
  const verts=cubeVerts(s);
  return `<vertices>${verts.map(v=>`<${vertTag} x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('')}</vertices>`+
    `<triangles>${CUBE_IDX.map(t=>`<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('')}</triangles>`;
}
const HEAD=`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06">`;
const inline3mf=(vertTag,s=20)=>`${HEAD}<resources><object id="1" type="model"><mesh>${meshXml(vertTag,s)}</mesh></object></resources><build><item objectid="1"/></build></model>`;
function zip(ctx,files){
  const VMU8=vm.runInContext('Uint8Array',ctx);
  const enc=new TextEncoder();
  const input={};
  for(const [k,v] of Object.entries(files))input[k]=VMU8.from(enc.encode(v));
  const z=ctx.fflate.zipSync(input);
  return z.buffer.slice(z.byteOffset,z.byteOffset+z.byteLength);
}
const fakeFile=(name,buf)=>({name,size:buf.byteLength,arrayBuffer:async()=>buf});
// The parsed object useIdeaFile hands to ideaCalcSheet for a mesh result.
const ideaParsed=r=>({kind:String(r.format||'').toLowerCase().indexOf('stl')===0?'stl':'3mf',
  dimX:+r.size[0].toFixed(1),dimY:+r.size[1].toFixed(1),dimZ:+r.size[2].toFixed(1),volumeCm3:+r.volCm3.toFixed(2)});

test('production 3MF (component p:path to a separate object file): full volume and dimensions',async()=>{
  const ctx=loadReader();
  const root=`${HEAD}<resources><object id="2" type="model"><components><component objectid="1" p:path="/3D/Objects/object_1.model"/></components></object></resources><build><item objectid="2"/></build></model>`;
  const obj=`${HEAD}<resources><object id="1" type="model"><mesh>${meshXml('vertex',20)}</mesh></object></resources><build/></model>`;
  const buf=zip(ctx,{'3D/3dmodel.model':root,'3D/Objects/object_1.model':obj});
  const r=await ctx.Model3D.read(fakeFile('Eid_House_Gate_Plate.3mf',buf));
  assert.equal(r.kind,'mesh');
  assert.equal(r.format,'3MF');
  // Hand-computed: a 20 mm cube is 8000 mm³ = 8 cm³, 20 mm on every side.
  assert.deepEqual(plain(ideaParsed(r)),{kind:'3mf',dimX:20,dimY:20,dimZ:20,volumeCm3:8});
});

test('3MF in the <vertex> dialect (Talal\'s file shape): full volume and dimensions',async()=>{
  const ctx=loadReader();
  const buf=zip(ctx,{'3D/3dmodel.model':inline3mf('vertex')});
  const r=await ctx.Model3D.read(fakeFile('gate.3mf',buf));
  assert.equal(r.kind,'mesh');
  assert.deepEqual(plain(ideaParsed(r)),{kind:'3mf',dimX:20,dimY:20,dimZ:20,volumeCm3:8});
});

test('3MF in the short <v> dialect (the old ideas reader\'s files): still reads — no regression',async()=>{
  const ctx=loadReader();
  const buf=zip(ctx,{'3D/3dmodel.model':inline3mf('v')});
  const r=await ctx.Model3D.read(fakeFile('cube.3mf',buf));
  assert.equal(r.kind,'mesh');
  assert.deepEqual(plain(ideaParsed(r)),{kind:'3mf',dimX:20,dimY:20,dimZ:20,volumeCm3:8});
});

test('binary STL through the new path: the same numbers the ideas sheet has always stored',async()=>{
  const ctx=loadReader();
  const verts=cubeVerts(20);
  const buf=new ArrayBuffer(84+12*50);
  const dv=new DataView(buf);
  dv.setUint32(80,12,true);
  CUBE_IDX.forEach((t,ti)=>{const off=84+ti*50+12;t.forEach((vi,k)=>{
    dv.setFloat32(off+k*12,verts[vi][0],true);
    dv.setFloat32(off+k*12+4,verts[vi][1],true);
    dv.setFloat32(off+k*12+8,verts[vi][2],true);});});
  const r=await ctx.Model3D.read(fakeFile('plane-ornament.stl',buf));
  assert.equal(r.kind,'mesh');
  assert.equal(r.format,'STL');
  assert.equal(r.tris,12);
  assert.deepEqual(plain(ideaParsed(r)),{kind:'stl',dimX:20,dimY:20,dimZ:20,volumeCm3:8});
});

test('a sliced 3MF reads as sliced (weight/time from the slicer), never as a mesh',async()=>{
  const ctx=loadReader();
  const si=`<?xml version="1.0" encoding="UTF-8"?><config><plate><metadata key="index" value="1"/><metadata key="weight" value="12.5"/><metadata key="prediction" value="3600"/><filament id="1" type="PLA" color="#FFFFFF" used_g="12.5"/><object id="1" name="cube" skipped="false"/></plate></config>`;
  const buf=zip(ctx,{'3D/3dmodel.model':inline3mf('vertex'),'Metadata/slice_info.config':si});
  const r=await ctx.Model3D.read(fakeFile('sliced.3mf',buf));
  assert.equal(r.kind,'sliced');
  assert.equal(r.grams,12.5);
  assert.equal(r.hours,1);
});

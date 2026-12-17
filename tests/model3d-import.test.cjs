const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const zip=require("../fflate.min.js");
const source=fs.readFileSync(path.join(__dirname,"..","model3d.js"),"utf8");
const context={fflate:zip,TextDecoder,Uint8Array,Float64Array,Uint32Array,DataView,ArrayBuffer};
vm.createContext(context);vm.runInContext(source,context);
const model=context.Model3D;
const faces=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
function cube(size,offset=[0,0,0],reversed=false){
  const verts=[[0,0,0],[size,0,0],[size,size,0],[0,size,0],[0,0,size],[size,0,size],[size,size,size],[0,size,size]].map(v=>v.map((x,i)=>x+offset[i]));
  return {verts,faces:faces.map(t=>reversed?[t[0],t[2],t[1]]:t)};
}
function object(id,mesh){return `<object id="${id}" type="model"><mesh><vertices>${mesh.verts.map(([x,y,z])=>`<vertex x="${x}" y="${y}" z="${z}"/>`).join("")}</vertices><triangles>${mesh.faces.map(([a,b,c])=>`<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join("")}</triangles></mesh></object>`}
const xml=(objects,items)=>`<model unit="millimeter"><resources>${objects}</resources><build>${items}</build></model>`;
const item=(id,t="")=>`<item objectid="${id}"${t?` transform="${t}"`:""}/>`;
function archive(files){const binary=zip.zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,zip.strToU8(v)])));return binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength)}
const read=files=>model.read3MF(archive(files));
function near(a,b){assert.ok(Math.abs(a-b)<1e-8,`${a} not near ${b}`)}
test("separate outward/reversed 20mm cubes produce 16 cm³ instead of canceling",async()=>{const r=await read({"3D/3dmodel.model":xml(object(1,cube(20))+object(2,cube(20,[40,0,0],true)),item(1)+item(2))});near(r.volCm3,16);near(r.areaCm2,48);assert.equal(r.objects,2);assert.deepEqual(Array.from(r.size),[60,20,20])});
test("mirrored instance contributes positive volume and expands bounding box",async()=>{const r=await read({"3D/3dmodel.model":xml(object(1,cube(20)),item(1)+item(1,"-1 0 0 0 1 0 0 0 1 60 0 0"))});near(r.volCm3,16);assert.equal(r.objects,2);assert.deepEqual(Array.from(r.size),[60,20,20])});
test("a reversed inner cavity within a single mesh still subtracts volume",async()=>{const outer=cube(20),inner=cube(10,[5,5,5],true);const mesh={verts:[...outer.verts,...inner.verts],faces:[...outer.faces,...inner.faces.map(t=>t.map(i=>i+8))]};const r=await read({"3D/3dmodel.model":xml(object(1,mesh),item(1))});near(r.volCm3,7);assert.equal(r.objects,1)});
test("single ordinary 3MF remains unchanged",async()=>{const r=await read({"3D/3dmodel.model":xml(object(1,cube(20)),item(1))});near(r.volCm3,8);near(r.areaCm2,24)});
const gc=(g,h)=>`; total filament weight [g] = ${g}\n; total estimated time: ${h}h\n`;
test("two numbered plates use all G-code weights and times, not only the first",async()=>{const r=await read({"Metadata/plate_1.gcode":gc(10,1),"Metadata/plate_2.gcode":gc(20,2)});assert.equal(r.grams,30);assert.equal(r.hours,3);assert.equal(r.plates,2)});
test("single G-code fallback remains compatible",async()=>{const r=await read({"print.gcode":gc(10,1)});assert.equal(r.grams,10);assert.equal(r.hours,1);assert.equal(r.plates,1)});
test("known two plates with filament-length metadata sum lengths",async()=>{const r=await read({"Metadata/plate_1.gcode":"; filament used [mm] = 1000\n; total estimated time: 1h\n","Metadata/plate_2.gcode":"; filament used [mm] = 2000\n; total estimated time: 2h\n"});assert.equal(r.grams,0);assert.equal(r.lengthM,3);assert.equal(r.hours,3);assert.equal(r.plates,2)});
test("ambiguous filenames or duplicate numbered plates do not silently underquote",async()=>{await assert.rejects(()=>read({"a.gcode":gc(10,1),"b.gcode":gc(20,2)}),/ambiguousplates/);await assert.rejects(()=>read({"a/plate_1.gcode":gc(10,1),"b/plate_01.gcode":gc(20,2)}),/ambiguousplates/)});
test("missing or incompatible per-plate data fail closed",async()=>{await assert.rejects(()=>read({"Metadata/plate_1.gcode":gc(10,1),"Metadata/plate_2.gcode":"; total estimated time: 2h"}),/incompleteplates/);await assert.rejects(()=>read({"Metadata/plate_1.gcode":gc(10,1),"Metadata/plate_2.gcode":"; filament used [mm] = 2000\n; total estimated time: 2h"}),/incompleteplates/)});
test("complete slice_info still takes precedence over G-code fallback",async()=>{const r=await read({"Metadata/slice_info.config":'<root><plate><metadata key="weight" value="12"/><metadata key="prediction" value="3600"/></plate><plate><metadata key="weight" value="13"/><metadata key="prediction" value="7200"/></plate></root>',"Metadata/plate_1.gcode":gc(999,9)});assert.equal(r.grams,25);assert.equal(r.hours,3);assert.equal(r.plates,2)});

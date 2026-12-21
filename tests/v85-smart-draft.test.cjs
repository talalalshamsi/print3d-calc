const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const start=source.indexOf("const prev=clone(draft), candidate={...newDraft(),...values};");
const end=source.indexOf("\n        };",start);
assert.ok(start>=0&&end>start);
const code=source.slice(start,end);
function run(fail){
 const old={name:"old"},ctx={draft:old,values:{name:"new"},smartOrderPending:{name:"new"},clone:x=>({...x}),newDraft:()=>({name:""}),K:{draft:"draft"},location:{},closeSheet(){},fillTop(){},renderParts(){},recalc(){},hasContent:()=>true,toast(...a){if(a[2])ctx.undo=a[2]},persistEntries(entries){if(fail)throw Error("storage");ctx.saved=entries[0][1]}};
 vm.runInNewContext("(function(){"+code+"})()",ctx);
 return ctx;
}
test("smart order preserves prior draft on storage failure",()=>{const c=run(true);assert.equal(c.draft.name,"old");assert.equal(c.smartOrderPending.name,"new");assert.equal(c.saved,undefined)});
test("smart order persists before replacement and supports undo",()=>{const c=run(false);assert.equal(c.saved.name,"new");assert.equal(c.draft.name,"new");assert.equal(c.smartOrderPending,null);c.undo();assert.equal(c.saved.name,"old");assert.equal(c.draft.name,"old")});

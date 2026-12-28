"use strict";
const {test}=require("node:test"), assert=require("node:assert/strict"), L=require("../ledger-core.js");
const marker={source:"simplyprint",uid:"test-print",grams:30};
function setup(kind,initial){
  const rows={[kind]:[]},cols={get:k=>rows[k]||(rows[k]=[])},state=L.emptyState();
  const pull=(data,version)=>L.applyPull(state,cols,[{kind,id:initial.id,version,data,deleted:false}]);
  pull(initial,1);return {rows,cols,state,pull};
}
test("print transaction wins over stale duplicate spool deduction; review cannot restore stale amount",()=>{
  const initial={id:"s",mat:"PLA",left:100,size:1000};
  const {rows,cols,state,pull}=setup("spool",initial);
  rows.spool[0].left=70;
  pull({...initial,left:70,printSync:marker},2);
  assert.equal(rows.spool[0].left,70);
  assert.equal(L.openConflicts(state),1);assert.equal(state.conflicts[0].note,"print-sync-review");
  assert.equal(L.restoreMine(state,cols,state.conflicts[0].id),false);
  assert.equal(L.diff(state,cols).ops.length,0);
});
test("clean device receives posted print without conflicts",()=>{
  const initial={id:"s",mat:"PLA",left:100,size:1000};
  const {rows,state,pull}=setup("spool",initial);
  pull({...initial,left:70,printSync:marker},2);
  assert.equal(rows.spool[0].left,70);assert.equal(L.openConflicts(state),0);
});
test("manual independent amount merge still counts both uses",()=>{
  const initial={id:"s",mat:"PLA",left:100,size:1000};
  const {rows,pull}=setup("spool",initial);
  rows.spool[0].left=90;pull({...initial,left:80},2);
  assert.equal(rows.spool[0].left,70);
});

// Shared harness (8.11.8): run the REAL spoolLabelApply block from app.js
// with the REAL spool-label.js parser, against stub form fields.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const parser=fs.readFileSync(path.join(root,'spool-label.js'),'utf8');
const a=app.indexOf('const SPOOL_EMPTY_HINT=');
const b=app.indexOf('// The Shortcut leaves the label text in the clipboard');
assert.ok(a>0&&b>a,'spoolLabelApply block found in app.js');
const block=app.slice(a,b);
function makeCtx(){const ctx={};vm.createContext(ctx);vm.runInContext(parser,ctx);vm.runInContext(block+'\nthis.spoolLabelApply=spoolLabelApply;this.SPOOL_EMPTY_HINT=SPOOL_EMPTY_HINT;',ctx);return ctx}
function parse(t,opts={}){
  const ctx=makeCtx();
  const fields={mat:{value:''},size:{value:'1000'},color:{value:''},brand:{value:''},...(opts.fields||{})};
  const hint={textContent:''},marked=[];let matHook=0;
  const r=ctx.spoolLabelApply(t,{g:k=>fields[k],mats:opts.mats||[{n:'PLA'},{n:'PETG'}],hint,upd:()=>{},touched:opts.touched,mark:k=>marked.push(k),onMat:()=>{matHook++}});
  return {fields,hint:hint.textContent,marked,matHook,r,EMPTY:ctx.SPOOL_EMPTY_HINT};
}
module.exports={app,parse,makeCtx,root};

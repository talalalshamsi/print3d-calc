const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
function setup({blocked=false,fail=false,role=false}={}){
 const start=source.indexOf('const SERVICE_FIELDS='),end=source.indexOf('let smartOrderPending',start);
 assert.ok(start>=0&&end>start);
 const values={name:'Customer',phone:'0501234567',due:'2026-12-30',price:'100',paid:'25',cost:'40'};
 const save={},body={querySelector(sel){if(sel==='[data-save]')return save;const k=sel.match(/^\[data-(.+)\]$/)[1];return {value:values[k]??'detail'}},addEventListener(_,fn){this.click=fn}};
 const c=vm.createContext({pro:{cur:'u1',serviceDrafts:[]},storageBlocked:blocked,roleBlocksView:()=>role,clone:x=>JSON.parse(JSON.stringify(x)),uid:()=> 'id1',savePro(){if(fail)throw Error('storage')},sheet(t,h,m){body.html=h;m(body)},closeSheet(){},toast(){},esc:String});
 vm.runInContext(source.slice(start,end),c);
 return {c,values,save,body};
}
test('service draft saves direct cost and owner',()=>{const {c,save}=setup();c.openServiceDraft('gift','Gift');save.onclick();assert.equal(c.pro.serviceDrafts.length,1);assert.equal(c.pro.serviceDrafts[0].cost,40);assert.equal(c.pro.serviceDrafts[0].user,'u1')});
test('invalid deposit or negative cost rejected',()=>{const {c,save,values}=setup();c.openServiceDraft('gift','Gift');values.paid='101';save.onclick();values.paid='25';values.cost='-1';save.onclick();assert.equal(c.pro.serviceDrafts.length,0)});
test('storage failure rolls back service draft',()=>{const {c,save}=setup({fail:true});c.openServiceDraft('gift','Gift');save.onclick();assert.equal(c.pro.serviceDrafts.length,0)});
test('restricted role and blocked storage cannot open service form',()=>{for(const opts of [{role:true},{blocked:true}]){const {c,save}=setup(opts);c.openServiceDraft('gift','Gift');assert.equal(save.onclick,undefined)}});
test('confirmation is owner scoped and idempotent',()=>{const {c,save,body}=setup();c.openServiceDraft('gift','Gift');save.onclick();c.pro.cur='u2';c.openServiceDrafts();const event={target:{closest:selector=>selector==='[data-confirm-service]'?({dataset:{confirmService:'id1'}}):null}};body.click(event);assert.equal(c.pro.serviceDrafts[0].status,undefined);c.pro.cur='u1';c.openServiceDrafts();body.click(event);assert.equal(c.pro.serviceDrafts[0].status,'confirmed');const stamp=c.pro.serviceDrafts[0].confirmedAt;body.click(event);assert.equal(c.pro.serviceDrafts[0].confirmedAt,stamp)});

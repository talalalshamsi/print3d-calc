const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
function setup(fail=false,permission=true){
 const c=vm.createContext({pro:{cur:'u',acc:[{id:'a',name:'Box',qty:10,price:2}],serviceDrafts:[{id:'o',user:'u',status:'confirmed',cost:20}]},storageBlocked:false,roleBlocksView:()=>false,allowed:()=>permission,clone:x=>JSON.parse(JSON.stringify(x)),savePro(){if(fail)throw Error('storage')}});
 vm.runInContext(source.slice(source.indexOf('function completeServiceOrder('),source.indexOf('function openServiceFulfillment(')),c);return c;
}
test('stock completion deducts once and records cost',()=>{const c=setup();assert.equal(c.completeServiceOrder('o','u',[{id:'a',qty:3}]),true);assert.equal(c.pro.acc[0].qty,7);assert.equal(c.pro.serviceDrafts[0].stockCost,6);assert.equal(c.completeServiceOrder('o','u',[{id:'a',qty:3}]),false);assert.equal(c.pro.acc[0].qty,7)});
test('reject invalid stock, duplicates, owner and permission',()=>{const c=setup();for(const u of [[{id:'a',qty:11}],[{id:'a',qty:-1}],[{id:'a',qty:1},{id:'a',qty:1}],[{id:'missing',qty:1}]])assert.equal(c.completeServiceOrder('o','u',u),false);assert.equal(c.completeServiceOrder('o','other',[]),false);assert.equal(setup(false,false).completeServiceOrder('o','u',[]),false);assert.equal(c.pro.acc[0].qty,10)});
test('storage failure restores stock and order',()=>{const c=setup(true);assert.equal(c.completeServiceOrder('o','u',[{id:'a',qty:3}]),false);assert.equal(c.pro.acc[0].qty,10);assert.equal(c.pro.serviceDrafts[0].fulfilledAt,undefined)});
test('digital service completes without stock',()=>{const c=setup();assert.equal(c.completeServiceOrder('o','u',[]),true);assert.equal(c.pro.serviceDrafts[0].stockCost,0);assert.equal(c.pro.acc[0].qty,10)});

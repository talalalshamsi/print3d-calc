// V8.7.5 (Talal, 24 Dec 2026: «النظام يسجل العربون … يوم يدف اسجل المستلم»):
// the website-order pricing sheet shows the deposit due and never records
// the amount received; ticked order gates are not shown crossed out.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'../styles.css'),'utf8');
const quote=app.slice(app.indexOf('function openWebQuote('),app.indexOf('function completeServiceOrder('));

test('pricing sheet has no received-amount field and shows the deposit due',()=>{
  assert.ok(quote.length>0);
  assert.doesNotMatch(quote,/data-paid/);
  assert.match(quote,/data-dep-req/);
  assert.match(app,/function webQuoteDepositText\(price\)\{[\s\S]*?PRO\.depositRequired\(\{price:p\}\)[\s\S]*?العربون المطلوب/);
});
test('saving a quote keeps the received amount as it was (0 for a new website order)',()=>{
  assert.match(quote,/paid:Math\.max\(0,num\(current\.paid\)\)/);
  assert.doesNotMatch(quote,/Number\(v\("paid"\)\)/);
});
test('ticked order gates are not crossed out; other checklists still are',()=>{
  assert.match(app,/<label class="ck sm gate"><input type="checkbox" data-svc-gate=/);
  assert.match(css,/\.ck\.gate input:checked\+span\{text-decoration:none;color:inherit\}/);
  assert.match(css,/\.ck input:checked\+span\{text-decoration:line-through;color:var\(--mut\)\}/);
});

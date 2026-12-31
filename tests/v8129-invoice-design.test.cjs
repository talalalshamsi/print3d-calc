"use strict";
// V8.12.9 design — the organized Arabic invoice layout (Talal, 31 Dec 2026:
// «تصميم يديد بأسلوب الفاتورة العربية المنظمة», chosen after a side-by-side
// comparison). docCanvas is restructured into flowing zones — header band,
// info strip, buyer box, items table, totals, stamp/QR zone — and NOTHING
// is anchored to the page bottom anymore, so a short document no longer
// leaves a dead void between the totals and the stamp. These pins hold
// the new structure; behaviour (amounts, void, QR content, licence rules,
// order reference, payment means, buyer/seller content) stays pinned by
// the v8127/v8128 suites, and docText is untouched.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");

const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const canvasStart=source.indexOf("async function docCanvas");
const canvasEnd=source.indexOf("function jpegPdf",canvasStart);
assert.ok(canvasStart>=0&&canvasEnd>canvasStart,"docCanvas block found");
const canvas=source.slice(canvasStart,canvasEnd);

/* ---------- zones flow: nothing is pinned to the page bottom ---------- */
test("the stamp/QR zone follows the totals — no bottom-anchored drawing remains",()=>{
  assert.ok(!/H-360|H-150|H-50/.test(canvas),"no H-anchored stamp, footer or thanks line");
  assert.match(canvas,/await docStampQR\(x,d,B,W,P,T,bottomY\)/,"the zone is drawn at the flow position after the totals");
  assert.match(canvas,/const bottomY=\(isR\?tableBottom:tableBottom\+40\+totalsH\)\+56/,"bottomY is derived from the totals, not from H");
  assert.match(source,/async function docStampQR\(x,d,B,W,P,T,topY\)/,"docStampQR takes the zone top from the flow");
});

test("the page height is measured from the flow (content-sized canvas)",()=>{
  assert.match(canvas,/const H=endY\+40;/,"H comes from the measured flow end");
  assert.ok(!/Math\.max\(1754/.test(canvas),"the old fixed A4 minimum with its dead void is gone");
});

/* ---------- header band ---------- */
test("header band: filled band, seller lines inside it, document box on the left",()=>{
  assert.match(canvas,/x\.fillStyle=th\.hd;x\.fillRect\(0,0,W,HH\)/,"the band is filled with the theme header colour");
  const band=canvas.indexOf("fillRect(0,0,W,HH)"),stripAt=canvas.indexOf("strip.forEach");
  const loop=canvas.indexOf('for(const ln of sl.split("\\n"))');
  assert.ok(band>-1&&loop>band&&loop<stripAt,"seller lines print inside the band, before the strip");
  assert.match(canvas,/roundRect\(x,P,30,340,HH-60,16\)/,"a light document box sits on the left of the band");
  assert.match(canvas,/T\(docTitle\(d\),P\+24,bc0\+50/,"the box carries the document title");
  assert.match(canvas,/T\(d\.no,P\+24,bc0\+94/,"the box carries the document number");
  assert.match(canvas,/T\(d\.t,P\+24,bc0\+132/,"the box carries the date");
  assert.match(canvas,/const HH=\(ink&&wide\?290:250\)\+\(hdExtra\?38\*hdExtra\+18:0\)/,"the band grows only with real header lines — no phantom gap");
});

/* ---------- info strip ---------- */
test("info strip: boxes only for values that exist",()=>{
  assert.match(canvas,/const strip=\[\["رقم المستند",d\.no,1\],\["التاريخ",d\.t,1\]\]/,"document number and date always have a box");
  assert.match(canvas,/if\(oref\)strip\.push\(\["مرجع الطلب",oref,1\]\)/,"order reference box only when the order is numbered");
  assert.match(canvas,/if\(pm\)strip\.push\(\["طريقة الدفع",pm,0\]\)/,"payment-means box only when a method exists");
  assert.match(canvas,/strip\.forEach\(\(\[k,v,ltr\],i\)/,"the strip draws one bordered box per entry");
});

/* ---------- buyer box ---------- */
test("buyer box: one bordered box with title, name, phone and address lines",()=>{
  assert.match(canvas,/roundRect\(x,P,buyerY,W-2\*P,buyerH,18\);x\.stroke\(\)/,"a single bordered box");
  assert.match(canvas,/"إلى · Bill to"/,"invoice title inside the box");
  assert.match(canvas,/"استلمنا من · Received from"/,"receipt title inside the box");
  assert.match(canvas,/const buyerH=96\+\(d\.phone\?44:0\)\+ba\.length\*36\+26/,"the box is exactly as tall as its content");
});

/* ---------- items table ---------- */
test("items table: burgundy filled header with white bold text, alternating rows",()=>{
  assert.match(canvas,/x\.fillStyle=B\.ink;x\.fillRect\(P,tableY,W-2\*P,58\)/,"the header row is filled with the burgundy ink");
  assert.match(canvas,/T\("الوصف · Item",W-P-20,tableY\+40,\{w:700,s:23,c:"#fff"\}\)/,"white bold header text");
  assert.match(canvas,/if\(i%2\)\{x\.fillStyle=th\.box;x\.fillRect\(P,ry,W-2\*P,86\)\}/,"soft alternating row fill");
  assert.match(canvas,/T\(l\.m,W-P-20,ry\+80,\{s:22,c:"#5f6b72"\}\)/,"the per-line note stays muted under the item name");
  assert.match(canvas,/x\.strokeRect\(P,tableY,W-2\*P,tableH\)/,"the table is framed");
});

test("receipts keep their single-amount presentation inside the same table frame",()=>{
  assert.match(canvas,/T\("بيان · Details",W-P-20,tableY\+40/,"receipt header row in the frame");
  assert.match(canvas,/T\(M\(d\.amt\),P\+20,ry\+62,\{w:700,s:46,c:th\.tot,a:"left",ltr:true\}\)/,"the amount stays big, in the total colour");
  assert.match(canvas,/\["طريقة الدفع",d\.method\]/,"receipt rows keep method, order total, paid and remaining");
});

/* ---------- totals ---------- */
test("totals: right-aligned column, total first as a filled burgundy bar with white text",()=>{
  assert.match(canvas,/const colX=W-P-560/,"the totals column is right-aligned");
  assert.match(canvas,/x\.fillStyle=B\.ink;roundRect\(x,colX-24,ty,584,96,16\);x\.fill\(\)/,"the total is a filled burgundy bar");
  assert.match(canvas,/T\(M\(d\.total\),colX-4,ty\+66,\{w:700,s:44,c:"#fff",a:"left",ltr:true\}\)/,"the total value is white and bold inside the bar");
  assert.match(canvas,/"الإجمالي شامل الضريبة · Total incl\. VAT"/,"the VAT-inclusive label is kept");
});

/* ---------- stamp zone ---------- */
test("stamp is centered in its zone; QR keeps its caption and content source",()=>{
  assert.match(source,/const sx=W\/2,cy=topY\+150/,"sx is the page centre — the owner's standing order");
  assert.match(source,/PRO\.invoiceQRText\(d,S\.shopName\|\|"INCIRA"\)/,"QR content still comes from invoiceQRText, unchanged");
  assert.match(source,/"امسح للتحقق من الرقم والمبلغ"/,"the QR caption is kept");
});

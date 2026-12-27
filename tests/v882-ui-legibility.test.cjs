// V8.8.2 (Talal, 27 Dec 2026: «أبدا» on HIG audit batch 1): contrast, money direction, field labels.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const css=read('styles.css'),app=read('app.js');
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const lum=c=>c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};
const tint=(c,bg,p)=>c.map((v,i)=>v*p+bg[i]*(1-p));
const pair=n=>{const m=css.match(new RegExp('--'+n+':light-dark\\((#\\w{6}|#\\w{3}),(#\\w{6})\\)'));assert.ok(m,n);return [rgb(m[1]),rgb(m[2])]};

test('status text is at least 4.5:1 on the card and on its own tint, light and dark',()=>{
  const card=pair('card');
  for(const [ink,base,p] of [['ok-ink','#2e9e6a',.26],['bad-ink','#d23b3b',.14],['blu-ink','#5a8de0',.16],['pur-ink','#a06ad8',.16],['ylw-ink','#f2b630',.22]]){
    pair(ink).forEach((c,i)=>{
      assert.ok(ratio(c,card[i])>=4.5,`${ink} on card ${i}: ${ratio(c,card[i])}`);
      assert.ok(ratio(c,tint(rgb(base),card[i],p))>=4.5,`${ink} on tint ${i}: ${ratio(c,tint(rgb(base),card[i],p))}`);
    });
  }
});
test('toast action and the calculator plus sign are visible',()=>{
  const m=css.match(/\.toast button\{[^}]*color:light-dark\((#\w{6}),(#\w{6})\)/);assert.ok(m);
  pair('ink').forEach((bg,i)=>assert.ok(ratio(rgb(m[i+1]),bg)>=4.5));
  assert.match(css,/\.tabbar a\.fab span svg\{stroke:#fff/);
});
test('numbers take their direction from their own text and sit under their label',()=>{
  const rule=css.match(/\n\.num\{[^}]*\}/)[0];
  assert.match(rule,/unicode-bidi:plaintext/);assert.match(rule,/text-align:match-parent/);assert.doesNotMatch(rule,/direction:ltr/);
});
test('every field in the parts and printers forms has a linked label',()=>{
  for(const [fn,end,keys] of [['function renderParts(){','openEst="";',['qty','w','h','vol','infill','shell','supp']],['function renderPrinters(){','.join("")',['name','watt','price','life','maint']]]){
    const i=app.indexOf(fn),src=app.slice(i,app.indexOf(end,i)),pre=fn.includes('Parts')?'part':'prn';
    for(const k of keys){const id=`${pre}-${k}-\${esc(p.id)}`;assert.ok(src.includes(`<label for="${id}">`)&&src.includes(` id="${id}"`),id)}
    assert.doesNotMatch(src,/<label>[^<]+<\/label><div class="in"><input/);
  }
});
test('a loss beside Arabic text keeps its minus sign on the left; other numbers are untouched',()=>{
  const line=n=>app.split('\n').find(l=>l.startsWith('const '+n+'='));
  const f=new Function(line('fmt')+line('fmtLoss')+'return fmtLoss')();
  assert.equal(f(-0.9,1),'\u2066-0.9\u2069');assert.equal(f(13.8,2),'13.80');
  assert.equal(app.match(/esc\(fmtLoss\(/g).length,4);
});

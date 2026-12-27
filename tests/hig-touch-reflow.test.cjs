const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const css=fs.readFileSync(path.join(__dirname,'../styles.css'),'utf8').split('/* TALAL PRO HIG batch 2:')[1]??'';
test('HIG touch sizes cover toast, delete, compact action, details and range',()=>{
 assert.match(css,/\.toast button,\.delx,\.lnk\.sm,\.btn2\.sm[^}]*min-height:44px/);
 assert.match(css,/\.toast button,\.delx,\.ib[^}]*min-width:44px/);
 assert.match(css,/\.range input\{height:44px\}/);
});
test('result and forms have relative text and a wrapping price',()=>{
 assert.match(css,/body\{font-size:1rem\}/);
 assert.match(css,/\.res \.big\{font-size:clamp\(2\.5rem,10vw,3\.5rem\);white-space:normal;overflow-wrap:anywhere/);
 assert.match(css,/\.grid,\.kpis,\.kgrid,\.tiers,\.stats\.s2\{grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,max\(9rem/);
});
test('modal remains scrollable and bounded by safe area; keyboard focus is visible',()=>{
 assert.match(css,/\.modal\{grid-template-rows:minmax\(0,1fr\);overflow:auto;padding-bottom:calc\(16px \+ env\(safe-area-inset-bottom\)\)/);
 assert.match(css,/\.sbox\{max-width:560px;max-height:88vh;max-height:88dvh\}/);
 assert.match(css,/summary:focus-visible,input:focus-visible,textarea:focus-visible\{outline:3px solid var\(--acc-ink\)/);
});

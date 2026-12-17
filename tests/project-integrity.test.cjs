const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
function localFile(file){
  const clean=file.replace(/^\.\//,'');
  if(!clean)return; // root navigation
  assert.ok(!clean.includes('..')&&!/^[a-z]+:/i.test(clean), 'Non-local asset: '+file);
  const info=fs.statSync(path.join(root,clean));
  assert.ok(info.isFile()&&info.size>0,'Missing or empty asset: '+clean);
}
test('PWA precache references only local, present, nonempty files',()=>{
  const source=read('sw.js');
  const match=source.match(/const CORE\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(match,'Missing CORE list');
  const files=Array.from(match[1].matchAll(/"([^"]+)"/g),m=>m[1]);
  assert.ok(files.length>=10,'Suspiciously incomplete offline asset list');
  assert.equal(new Set(files).size,files.length,'Duplicate offline asset');
  for(const file of files)localFile(file);
  for(const critical of ['./index.html','./app.js','./styles.css','./order.html','./order.js','./model3d.js','./manifest.webmanifest'])assert.ok(files.includes(critical),'Missing offline asset '+critical);
});
test('manifest is valid, has local icons and installation metadata',()=>{
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.ok(manifest.name&&manifest.short_name);
  assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');
  assert.equal(manifest.display,'standalone');
  assert.ok(manifest.icons.some(i=>i.sizes==='192x192'));
  assert.ok(manifest.icons.some(i=>i.sizes==='512x512'));
  for(const icon of manifest.icons)localFile(icon.src);
});
test('all first-party scripts linked from app pages exist locally',()=>{
  for(const page of ['index.html','order.html','about.html']){
    const html=read(page);
    for(const [,src] of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)){
      if(/^https?:\/\//i.test(src))continue; // external scripts are not downloaded in CI
      localFile(src.split(/[?#]/)[0]);
    }
  }
});
test('application cache and displayed versions are explicitly declared',()=>{
  assert.match(read('app.js'),/const APP_VERSION="\d+\.\d+(?:\.\d+)?"/);
  assert.match(read('sw.js'),/const VERSION\s*=\s*"v\d+"/);
});

// V8.7.7 (Talal, 26 Dec 2026: «إيه أصلحه»): the home screen icon kept showing
// 18 after the test orders were gone. The app now clears the number when it
// opens and whenever it comes back to the screen.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
const src=(()=>{const i=app.indexOf('function clearIconBadge(');assert.ok(i>=0);return app.slice(i,app.indexOf('\n',i))})();
function run(navigator){const ctx={navigator};vm.createContext(ctx);vm.runInContext(src+';this.f=clearIconBadge;',ctx);return ctx.f}

test('clears the icon number where the browser supports it',async()=>{
  let n=0;const f=run({clearAppBadge:()=>{n++;return Promise.resolve()}});
  f();assert.equal(n,1);
});
test('a browser without badges, or a refusal, never breaks the app',async()=>{
  assert.doesNotThrow(()=>run({})());
  assert.doesNotThrow(()=>run({clearAppBadge:()=>Promise.reject(new Error('denied'))})());
  assert.doesNotThrow(()=>run({clearAppBadge:()=>{throw new Error('sync')}})());
  await new Promise(r=>setTimeout(r,0)); // a rejected promise must be caught, not left unhandled
});
test('runs at start and every time the app comes back to the screen',()=>{
  const start=app.slice(app.indexOf('setTimeout(()=>autoSyncInbox(false),1500);'),app.indexOf('const lang=curLang();'));
  assert.match(start,/\n  clearIconBadge\(\);\n/);
  assert.match(start,/visibilityState==="visible"\)\{clearIconBadge\(\);autoSyncInbox\(false\)\}/);
});
test('the push still sets the number; only opening the app clears it',()=>{
  assert.match(sw,/setAppBadge\(p\.count\)/);
  assert.ok(!/clearAppBadge/.test(sw));
});
test('version 8.7.7 or later with service worker cache v54 or later',()=>{
  const v=app.match(/const APP_VERSION="(\d+\.\d+\.\d+)";/);assert.ok(v);
  const a=v[1].split('.').map(Number);assert.ok(a[0]>8||a[0]===8&&(a[1]>7||a[1]===7&&a[2]>=7),v[1]);
  const c=sw.match(/const VERSION = "v(\d+)";/);assert.ok(c&&Number(c[1])>=54,c&&c[1]);
});

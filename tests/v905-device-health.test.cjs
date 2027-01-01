// V9.0.6: persistent storage request + visible line when automatic
// website-order sync keeps failing. Synthetic data only, no network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('../device-health.js');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const nav = (persisted, persist, opts = {}) => ({ storage: {
  persisted: async () => { if (opts.throw) throw new Error('x'); return persisted; },
  persist: async () => { opts.asked = (opts.asked || 0) + 1; return persist; } } });

test('persistStorage: already protected device is not asked again', async () => {
  const o = {}; assert.equal(await H.persistStorage(nav(true, true, o)), 'persisted'); assert.equal(o.asked, undefined);
});
test('persistStorage: granted, denied, error and unsupported', async () => {
  assert.equal(await H.persistStorage(nav(false, true)), 'granted');
  assert.equal(await H.persistStorage(nav(false, false)), 'denied');
  assert.equal(await H.persistStorage(nav(false, true, { throw: true })), 'error');
  assert.equal(await H.persistStorage({}), 'unsupported');
  assert.equal(await H.persistStorage(undefined), 'unsupported');
});
test('storageLine: protected is ok; a browser tab is told to install to the home screen', () => {
  assert.equal(H.storageLine('granted', true).ok, true);
  assert.equal(H.storageLine('persisted', false).ok, true);
  assert.match(H.storageLine('denied', false).text, /الشاشة الرئيسية/);
  assert.doesNotMatch(H.storageLine('denied', true).text, /ثبّت/);
  assert.equal(H.storageLine('unsupported', true).ok, false);
});

const T0 = 1_800_000_000_000, MIN = 60_000;
function run(results, step = 3 * MIN) {
  let s = null, t = T0;
  for (const r of results) { s = H.noteSync(s, r, t); t += step; }
  return { s, t: t - step };
}
const fail = reason => ({ ok: false, reason });
test('one or two failed tries never show a line', () => {
  const { s, t } = run([fail('connection'), fail('connection')], 20 * MIN);
  assert.equal(H.syncAlert(s, t + 60 * MIN), null);
});
test('three failures inside 30 minutes wait; after 30 minutes the line shows with the reason', () => {
  let { s, t } = run([fail('connection'), fail('connection'), fail('connection')]);
  assert.equal(H.syncAlert(s, t), null);
  const a = H.syncAlert(s, T0 + 31 * MIN);
  assert.ok(a); assert.equal(a.reason, 'connection'); assert.match(a.text, /ما وصلت لهالجهاز من 31 دقيقة/); assert.match(a.text, /مزامنة الآن/);
});
test('the time counts from the last success when there was one', () => {
  let s = H.noteSync(null, { ok: true, added: 0 }, T0);
  for (let i = 1; i <= 12; i++) s = H.noteSync(s, fail('device'), T0 + i * 10 * MIN);
  const a = H.syncAlert(s, T0 + 3 * 60 * MIN);
  assert.match(a.text, /من 3 ساعة/); assert.match(a.text, /أجهزتي/);
});
test('the first success clears the line; permission/unconfigured are not failures', () => {
  let { s } = run([fail('connection'), fail('connection'), fail('connection'), fail('connection')]);
  s = H.noteSync(s, { ok: true }, T0 + 60 * MIN);
  assert.equal(s.fails, 0); assert.equal(H.syncAlert(s, T0 + 200 * MIN), null);
  const before = H.noteSync(null, fail('connection'), T0);
  assert.deepEqual(H.noteSync(before, fail('permission'), T0 + MIN), before);
  assert.deepEqual(H.noteSync(before, fail('unconfigured'), T0 + MIN), before);
});
test('stored state is cleaned: junk never throws or shows a line', () => {
  for (const junk of [null, 'x', [], { fails: 'lots', firstFailAt: -5 }, { fails: 1e20 }]) {
    assert.doesNotThrow(() => H.syncAlert(junk, T0)); assert.equal(H.syncAlert(junk, T0), null);
  }
  assert.equal(H.clean({ reason: 'x'.repeat(99) }).reason.length, 20);
});
test('wiring: loaded before app.js, cached offline, app tracks every automatic sync', () => {
  assert.ok(html.indexOf('<script src="device-health.js">') > 0 && html.indexOf('<script src="device-health.js">') < html.indexOf('<script src="app.js">'));
  assert.match(sw, /"\.\/device-health\.js"/);
  assert.match(html, /id="inboxAlert"/); assert.match(html, /id="storageSafe"/);
  const s = app.indexOf('async function autoSyncInbox'), e = app.indexOf('/* ============ settings', s);
  assert.match(app.slice(s, e), /inboxSyncing=false;\n  noteSyncHealth\(res\);/);
  assert.match(app, /requestStorageSafe\(\);/);
  assert.match(app, /const APP_VERSION="9\.0\.6";/); assert.match(sw, /const VERSION = "v90";/);
});
test('device-health.js sends nothing and holds no customer fields', () => {
  const src = fs.readFileSync(path.join(root, 'device-health.js'), 'utf8');
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
  assert.doesNotMatch(src, /phone|name:|customer/i);
});

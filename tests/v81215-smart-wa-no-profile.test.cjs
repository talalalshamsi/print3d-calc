// V8.12.15 (Talal, 31 Dec 2026: «ابنه وأرسله للمراجعة"). On a device with no
// named users (pro.cur === ""), the Smart WhatsApp guard refused every order
// because it requires a non-empty profile, and the red message blamed the
// stage or the phone. Now:
//  - with no named user the guard gets a fixed internal key ("local-owner");
//    the guard itself is unchanged, named profiles keep their own journals;
//  - each refusal has its own plain reason;
//  - the website-order pricing screen shows the INC number, or 8 characters,
//    instead of the full internal id.
// Synthetic data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PRO = require('../pro.js');
const GUARD = require('./guard.cjs');
const appSource = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8');

const s = appSource.indexOf('function webWhatsAppHtml'), e = appSource.indexOf('// V8.9.0: stage key', s);
assert.ok(s >= 0 && e > s, 'WhatsApp slice present');
const WA_SLICE = appSource.slice(s, e);

function makeEl() {
  return { value: '', checked: false, innerHTML: '', textContent: '', hidden: false, disabled: false,
    classList: { add() {}, remove() {}, contains: () => false },
    addEventListener(ev, fn) { this['on' + ev] = fn; },
    querySelector: () => null, querySelectorAll: () => [], closest: () => null };
}
function makeBody() {
  return { els: {}, querySelector(sel) { return this.els[sel] ??= makeEl(); }, querySelectorAll() { return []; },
    addEventListener(ev, fn) { this['on' + ev] = fn; } };
}
function setup({ cur = '', users = [], drafts = [], jobs = [] } = {}) {
  const store = new Map(), sheets = [], opened = [], toasts = [];
  const body = makeBody();
  const c = vm.createContext({
    pro: { cur, serviceDrafts: drafts, users },
    jobs, storageBlocked: false, roleBlocksView: () => false, curRole: () => 'owner',
    esc: v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    PRO, SmartWAGuard: GUARD,
    rcpSum: () => 0, svcRcpSum: () => 0, activeInv: () => null, activeSvcInv: () => null,
    toast: m => toasts.push(m),
    sheet(t, h, m) { sheets.push({ title: t, html: h }); if (m) m(body); },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { createElement: () => ({ href: '', target: '', rel: '', click() { opened.push(this.href); } }) },
    console: { log() {}, error() {}, warn() {} },
  });
  vm.runInContext(WA_SLICE, c);
  return { c, sheets, body, store, opened, toasts };
}
const q = (body, sel) => body.querySelector(sel);
const webSvc = (over = {}) => ({ id: '3c9915a0-42c4-4daf-a2e0-c0f901a915d2', webId: 'aaaaaaaa-1111-4111-8111-111111111111', user: '',
  name: 'عميل تجريبي', phone: '+971500000000', type: 'print3d', price: 0, paid: 0,
  fields: [{ label: 'الخدمة المطلوبة', value: 'طباعة ثلاثية الأبعاد' }], status: 'web-pending', created: 1000, ...over });
const job = (over = {}) => ({ id: 'j1', name: 'Test', phone: '0500000000', st: 'new', paid: 0, R: { total: 100, items: [] }, ...over });
const ID = '3c9915a0-42c4-4daf-a2e0-c0f901a915d2';

test('no named user (pro.cur ""): a valid website order opens the composer instead of the red refusal', () => {
  const { c, body, opened } = setup({ drafts: [webSvc()] });
  c.openSmartWA('service', ID);
  const msg = q(body, '[data-stage-message]').value;
  assert.match(msg, /مرجع الاستلام: aaaaaaaa/);
  assert.equal(body.innerHTML || '', '', 'no refusal written over the composer');
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 1);
  assert.match(opened[0], /^https:\/\/wa\.me\/971500000000\?text=/);
});

test('no named user: the journal lives under the fixed internal key and still blocks duplicates', () => {
  const { c, body, opened, store } = setup({ drafts: [webSvc()] });
  c.openSmartWA('service', ID);
  q(body, '[data-stage-send]').onclick();
  const keys = [...store.keys()];
  const want = 'incira-smart-wa-v2:' + GUARD.legacyKey('local-owner');
  assert.deepEqual(JSON.parse(JSON.stringify(keys)), [want]);
  c.openSmartWA('service', ID);
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 1, 'second open of the same stage blocked without consent');
  const raw = [...store.values()].join(' ');
  assert.doesNotMatch(raw, /عميل|971500000000|مرجع الاستلام/);
});

test('no named user: print orders work too', () => {
  const { c, body, opened } = setup({ jobs: [job({ st: 'confirmed', ordNo: 131 })] });
  c.openSmartWA('job', 'j1');
  assert.match(q(body, '[data-stage-message]').value, /رقم طلبك: INC-131/);
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 1);
});

test('named profiles keep their own journal key (unchanged)', () => {
  const { c, body, store } = setup({ cur: 'u1', users: [{ id: 'u1', role: 'owner' }], drafts: [webSvc({ user: 'u1' })] });
  c.openSmartWA('service', ID);
  q(body, '[data-stage-send]').onclick();
  assert.deepEqual(JSON.parse(JSON.stringify([...store.keys()])), ['incira-smart-wa-v2:' + GUARD.legacyKey('u1')]);
});

test('each refusal names its own reason', () => {
  const phone = setup({ drafts: [webSvc({ phone: '0500000000' })] });
  phone.c.openSmartWA('service', ID);
  assert.match(phone.toasts.at(-1), /رقم الواتساب ناقص أو غير صحيح/);
  const conv = setup({ drafts: [webSvc()], jobs: [job({ webId: 'aaaaaaaa-1111-4111-8111-111111111111' })] });
  conv.c.openSmartWA('service', ID);
  assert.match(conv.toasts.at(-1), /تحوّل لطلب طباعة/);
  const stage = setup({ drafts: [webSvc({ webId: undefined, status: 'draft', phone: '0500000000' })] });
  stage.c.openSmartWA('service', ID);
  assert.match(stage.toasts.at(-1), /ما في مرحلة لهذا الطلب/);
  const missing = setup({ drafts: [webSvc()] });
  missing.c.openSmartWA('service', 'nope');
  assert.match(missing.toasts.at(-1), /ما لقيت هذا الطلب/);
  for (const t of [phone, conv, stage, missing]) assert.doesNotMatch(t.toasts.join(' '), /لا توجد مرحلة قابلة للإشعار أو رقم واتساب دولي صحيح/);
});

test('inline composer (pricing sheet) shows the specific reason in place of the old combined message', () => {
  const { c, body } = setup({ drafts: [webSvc({ phone: '0500000000' })] });
  const panel = makeEl(), button = makeEl();
  panel.hidden = true;
  const host = { querySelector: sel => sel === '[data-smart-wa]' ? button : sel === '[data-wa-inline]' ? panel : null };
  c.inlineSmartWA(host, ID);
  button.onclick({ stopPropagation() {} });
  assert.equal(panel.hidden, false);
  assert.match(panel.innerHTML, /رقم الواتساب ناقص أو غير صحيح/);
  void body;
  assert.doesNotMatch(appSource, /لا توجد مرحلة قابلة للإشعار أو رقم واتساب دولي صحيح/);
});

test('pricing screen: INC number when assigned, otherwise 8 characters, never the full internal id', () => {
  const start = appSource.indexOf('sheet("تسعير طلب الموقع"');
  const line = appSource.slice(start, appSource.indexOf('\n', start));
  assert.match(line, /ordLabel\(record\)\?'<p class="note">رقم الطلب: <span class="num">'\+esc\(ordLabel\(record\)\)/);
  assert.match(line, /String\(record\.webId\|\|record\.id\)\.slice\(0,8\)/);
  assert.doesNotMatch(line, /مرجع الطلب: '\+esc\(record\.webId\|\|record\.id\)\+'/);
});

test('the guard component is unchanged', () => {
  const crypto = require('node:crypto');
  const h = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f))).digest('hex');
  assert.equal(h('guard.cjs'), '76b30bc8546bf3d3e2f3a27ce922278aaa73b33699ba4e95219b98aa1999251b');
  assert.equal(h('guard.test.cjs'), 'eb0b80b2b388282a868f5aa09a354dee909655a203f4608a029784ef09a8cab3');
  assert.equal(h('../whatsapp-guard.js'), '8b95b7c284cb5455716e7c6c73bbfe8d699d3eb2cb7aefbe271fbce2c566557f');
});

test('version pins: 8.12.15 / sw v81', () => {
  assert.match(appSource, /const APP_VERSION="8\.12\.15";/);
  assert.match(sw, /const VERSION = "v81";/);
});

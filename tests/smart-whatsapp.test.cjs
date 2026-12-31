// Smart WhatsApp restack (8.12.14) — restacked from PR #80 onto 8.12.12 with
// the independently reviewed guard component (team issue #18). Contract:
//  - the ONLY customer-facing order number is the server ordNo (INC-101…),
//    rendered by the guard's referenceLine; the journal key is internal
//    ("wa:"-prefixed) and must never appear in any customer-facing text;
//  - the legacy FNV form survives only as the read path for v1 journals;
//  - opening WhatsApp is manual, and only after the journal write succeeds;
//  - a stale preview (number assigned, amount/items/phone/name/invoice or
//    permission changed) blocks opening; duplicates need explicit consent;
//  - malformed guard inputs fail closed, never throw into the UI;
//  - the composer never mutates orders, invoices, stock or the ledger.
// Synthetic data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PRO = require('../pro.js');
const GUARD = require('./guard.cjs');
const BROWSER_GUARD = require('../whatsapp-guard.js');
const appSource = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');

function slice(from, to) {
  const s = appSource.indexOf(from), e = appSource.indexOf(to, s);
  assert.ok(s >= 0 && e > s, 'slice ' + from);
  return appSource.slice(s, e);
}
const WA_SLICE = slice('function webWhatsAppHtml', '// V8.9.0: stage key');

function makeEl() {
  return { value: '', checked: false, innerHTML: '', textContent: '', hidden: false, disabled: false,
    classList: { add() {}, remove() {}, contains: () => false },
    addEventListener(ev, fn) { this['on' + ev] = fn; },
    querySelector: () => null, querySelectorAll: () => [], closest: () => null };
}
function makeBody() {
  return { els: {},
    querySelector(sel) { return this.els[sel] ??= makeEl(); },
    querySelectorAll() { return []; },
    addEventListener(ev, fn) { this['on' + ev] = fn; } };
}
function setup({ drafts = [], jobs = [], failSet = false } = {}) {
  const store = new Map();
  const sheets = [], opened = [], toasts = [];
  const body = makeBody();
  const c = vm.createContext({
    pro: { cur: 'u1', serviceDrafts: drafts, users: [{ id: 'u1', role: 'owner' }] },
    jobs, storageBlocked: false, roleBlocksView: () => false, curRole: () => 'owner',
    esc: s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    PRO, SmartWAGuard: GUARD,
    rcpSum: j => j._rcp || 0, svcRcpSum: r => r._rcp || 0,
    activeInv: j => j._inv || null, activeSvcInv: r => r._inv || null,
    toast: m => toasts.push(m),
    sheet(t, h, m) { sheets.push({ title: t, html: h }); if (m) m(body); },
    localStorage: {
      getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => { if (failSet) throw Error('quota'); store.set(k, String(v)); },
      removeItem: k => store.delete(k) },
    document: { createElement: () => ({ href: '', target: '', rel: '', click() { opened.push(this.href); } }) },
    console: { log() {}, error() {}, warn() {} },
  });
  vm.runInContext(WA_SLICE, c);
  return { c, sheets, body, store, opened, toasts };
}
const webSvc = (over = {}) => ({ id: 'd1', webId: 'aaaaaaaa-1111-4111-8111-111111111111', user: 'u1',
  name: 'عميلة', phone: '+971501234567', type: 'invite', price: 350, paid: 0,
  fields: [{ label: 'الاسم', value: 'سارة' }, { label: 'الإمارة', value: 'أبوظبي' }, { label: 'العنوان', value: 'شارع الكورنيش' }],
  status: 'web-pending', created: 1000, ...over });
const q = (body, sel) => body.querySelector(sel);

/* ---------- pro.js: phone, options, text, url ---------- */

test('smartWAPhone validates UAE local and international forms', () => {
  assert.equal(PRO.smartWAPhone('0501234567'), '971501234567');
  assert.equal(PRO.smartWAPhone('501234567'), '971501234567');
  assert.equal(PRO.smartWAPhone('971501234567'), '971501234567');
  assert.equal(PRO.smartWAPhone('+971 50 123 4567'), '971501234567');
  assert.equal(PRO.smartWAPhone('00971501234567'), '971501234567');
  assert.equal(PRO.smartWAPhone('0501234567', true), null);
  assert.equal(PRO.smartWAPhone('+96591234567', true), '96591234567');
  assert.equal(PRO.smartWAPhone('1234567', true), null);
  assert.equal(PRO.smartWAPhone('call me'), null);
});

test('smartWAOptions gates depositReceived on non-voided receipts and payment permission', () => {
  const svc = { workflowStage: 'design', price: 200, paid: 100, previews: [] };
  assert.ok(PRO.smartWAOptions(svc, 'service', { receiptTotal: 100, canViewPayment: true }).includes('depositReceived'));
  assert.ok(!PRO.smartWAOptions(svc, 'service', { receiptTotal: 0, canViewPayment: true }).includes('depositReceived'));
  assert.ok(!PRO.smartWAOptions(svc, 'service', { receiptTotal: 100, canViewPayment: false }).includes('depositReceived'));
  const job = { st: 'confirmed', R: { total: 200 }, paid: 100 };
  assert.ok(PRO.smartWAOptions(job, 'job', { receiptTotal: 100, canViewPayment: true }).includes('depositReceived'));
  assert.ok(!PRO.smartWAOptions(job, 'job', { receiptTotal: 99, canViewPayment: true }).includes('depositReceived'));
});

test('smartWAOptions offers preview approval only for an unapproved latest preview', () => {
  const base = { workflowStage: 'design', price: 100, paid: 0 };
  assert.ok(PRO.smartWAOptions({ ...base, previews: [{ approved: false }] }, 'service', {}).includes('preview'));
  assert.ok(!PRO.smartWAOptions({ ...base, previews: [{ approved: true }] }, 'service', {}).includes('preview'));
  assert.ok(!PRO.smartWAOptions({ ...base, previews: [] }, 'service', {}).includes('preview'));
});

test('smartWAText renders the guard reference line and sanitizes fields', () => {
  const text = PRO.smartWAText({ name: 'A\u202EB', refLine: 'رقم طلبك: INC-101', stage: 'received', invoiceNo: 'INV-1' });
  assert.match(text, /رقم طلبك: INC-101/);
  assert.match(text, /الفاتورة: INV-1/);
  assert.doesNotMatch(text, /[\u202a-\u202e\u2066-\u2069]/);
  assert.throws(() => PRO.smartWAText({ stage: 'bogus' }));
  const en = PRO.smartWAText({ name: 'Sara', refLine: 'Order number: INC-101', stage: 'ready', lang: 'en' });
  assert.match(en, /Order number: INC-101/);
});

test('smartWAUrl only builds wa.me links for valid digits', () => {
  assert.match(PRO.smartWAUrl('971501234567', 'مرحباً'), /^https:\/\/wa\.me\/971501234567\?text=/);
  assert.equal(PRO.smartWAUrl('0501234567', 'x'), null);
  assert.equal(PRO.smartWAUrl('971501234567', '  '), null);
});

/* ---------- guard packaging: browser build == approved component ---------- */

test('whatsapp-guard.js exposes the same API and fixtures as the approved guard.cjs', () => {
  assert.deepEqual(Object.keys(BROWSER_GUARD).sort(), Object.keys(GUARD).sort());
  assert.equal(BROWSER_GUARD.legacyKey('a'), 'INC-AF63-DC4C-8601-EC8C');
  assert.equal(BROWSER_GUARD.legacyKey('order-42'), GUARD.legacyKey('order-42'));
  assert.deepEqual(BROWSER_GUARD.orderKeys({ id: 'x', webId: 'w' }), GUARD.orderKeys({ id: 'x', webId: 'w' }));
  assert.ok(BROWSER_GUARD.orderKeys({ id: 'x' })[0].startsWith('wa:'));
});

test('whatsapp-guard.js runs the same journal scenario identically', () => {
  const scenario = G => {
    const mem = new Map();
    const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
    const ctx = { order: { id: 'o1' }, profile: 'p', allowed: true, options: ['received'],
      phone: '971501234567', name: 'n', invoiceNo: '', financialFingerprint: 'f', existingWebReceipt: false };
    const j = G.journal(storage, 'p', () => 1700000000000);
    const out = [];
    out.push(j.recordOpen(G.snapshot(ctx), ctx, 'received', 'ar'));
    out.push(j.recordOpen(G.snapshot(ctx), ctx, 'received', 'ar'));
    out.push(j.recordOpen(G.snapshot(ctx), ctx, 'received', 'ar', true));
    out.push(j.confirm(G.snapshot(ctx), ctx, 'received', 'ar'));
    out.push(j.history(ctx, 'received'));
    return JSON.stringify(out);
  };
  assert.equal(scenario(BROWSER_GUARD), scenario(GUARD));
});

test('no hash-reference helper survives anywhere customer-facing', () => {
  assert.equal('smartWARef' in PRO, false);
  assert.doesNotMatch(appSource, /smartWARef/);
  const proSource = fs.readFileSync(path.join(__dirname, '../pro.js'), 'utf8');
  assert.doesNotMatch(proSource, /smartWARef/);
});

/* ---------- composer: context, references, staleness, duplicates ---------- */

test('web order preview shows the existing receipt reference, never a fabricated number', () => {
  const { c, sheets, body } = setup({ drafts: [webSvc()] });
  c.openSmartWA('service', 'd1');
  assert.equal(sheets.length, 1);
  const msg = q(body, '[data-stage-message]').value;
  assert.match(msg, /مرجع الاستلام: aaaaaaaa/);
  assert.doesNotMatch(msg, /رقم طلبك/);
  assert.doesNotMatch(msg, /INC-[0-9A-F]{4}-/);
});

test('confirmed order with ordNo shows INC-101 identically in the message', () => {
  const rec = webSvc({ status: 'confirmed', workflowStage: 'confirmed', ordNo: 101 });
  const { c, body } = setup({ drafts: [rec] });
  c.openSmartWA('service', 'd1');
  assert.match(q(body, '[data-stage-message]').value, /رقم طلبك: INC-101/);
});

test('send opens WhatsApp once, then duplicates need explicit re-open consent', () => {
  const { c, body, opened, store } = setup({ drafts: [webSvc()] });
  c.openSmartWA('service', 'd1');
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 1);
  assert.match(opened[0], /^https:\/\/wa\.me\/971501234567\?text=/);
  // journal stores no private content
  const raw = [...store.values()].join(' ');
  assert.doesNotMatch(raw, /عميلة|971501234567|مرجع الاستلام/);
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 1, 'duplicate blocked without consent');
  q(body, '[data-wa-repeat]').checked = true;
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 2, 'explicit consent re-opens');
});

test('manual confirmation is recorded only after an open, and survives a remount', () => {
  const { c, body } = setup({ drafts: [webSvc()] });
  c.openSmartWA('service', 'd1');
  assert.equal(q(body, '[data-wa-confirm]').disabled, true);
  q(body, '[data-stage-send]').onclick();
  assert.equal(q(body, '[data-wa-confirm]').disabled, false);
  q(body, '[data-wa-confirm]').onclick();
  assert.match(q(body, '[data-wa-status]').textContent, /تأكيدك اليدوي/);
  c.openSmartWA('service', 'd1'); // remount: the journal is re-read from storage
  assert.match(q(body, '[data-wa-history]').textContent, /أكد المستخدم الإرسال/);
  assert.equal(q(body, '[data-wa-confirm]').disabled, true, 'already confirmed');
});

test('number assigned while the preview is open makes the preview stale (real composer path)', () => {
  const rec = webSvc({ status: 'quoted' });
  const { c, body, opened } = setup({ drafts: [rec] });
  c.openSmartWA('service', 'd1');
  rec.ordNo = 101; // server assigns the official number mid-preview
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 0);
  assert.match(q(body, '[data-wa-status]').textContent, /تغير الطلب/);
});

test('amount change while the preview is open makes the preview stale', () => {
  const rec = webSvc();
  const { c, body, opened } = setup({ drafts: [rec] });
  c.openSmartWA('service', 'd1');
  rec.price = 400;
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 0);
  assert.match(q(body, '[data-wa-status]').textContent, /تغير الطلب/);
});

test('duplicate prevention survives number assignment (journal key is identity-based)', () => {
  const rec = webSvc({ status: 'quoted' });
  const s1 = setup({ drafts: [rec] });
  s1.c.openSmartWA('service', 'd1');
  q(s1.body, '[data-stage-send]').onclick();
  assert.equal(s1.opened.length, 1);
  rec.ordNo = 101;
  // fresh composer over the same storage: history must still find the prior open
  const s2 = setup({ drafts: [rec] });
  for (const [k, v] of s1.store) s2.store.set(k, v);
  s2.c.openSmartWA('service', 'd1');
  assert.match(q(s2.body, '[data-stage-message]').value, /رقم طلبك: INC-101/);
  q(s2.body, '[data-stage-send]').onclick();
  assert.equal(s2.opened.length, 0, 'still a duplicate after assignment');
});

test('web-to-print conversion moves the composer to the job card with the same journal', () => {
  const rec = webSvc({ status: 'confirmed', workflowStage: 'confirmed', ordNo: 101 });
  const s1 = setup({ drafts: [rec] });
  s1.c.openSmartWA('service', 'd1');
  q(s1.body, '[data-stage-send]').onclick();
  assert.equal(s1.opened.length, 1, 'opened once before conversion');
  const job = { id: 'j9', webId: rec.webId, name: 'عميلة', phone: '+971501234567', st: 'confirmed',
    ordNo: 101, R: { total: 350, items: [{ name: 'دعوة', q: 1 }] }, paid: 0 };
  const s2 = setup({ drafts: [rec], jobs: [job] });
  for (const [k, v] of s1.store) s2.store.set(k, v);
  s2.c.openSmartWA('service', 'd1'); // converted: the inbox record no longer owns the composer
  assert.equal(s2.toasts.length, 1);
  s2.c.openSmartWA('job', 'j9');
  assert.match(q(s2.body, '[data-stage-message]').value, /رقم طلبك: INC-101/);
  // journal continuity: the job context (keys overlap via webId) still sees
  // the open recorded before conversion, for the same stage
  const storage = { getItem: k => s2.store.get(k) ?? null,
    setItem: (k, v) => s2.store.set(k, String(v)), removeItem: k => s2.store.delete(k) };
  const hist = GUARD.journal(storage, 'u1').history(s2.c.smartWAContext('job', 'j9', 'u1'), 'confirmed');
  assert.equal(hist.ok, true);
  assert.equal(hist.prior.status, 'opened');
});

test('print job composer uses the local UAE number and the official number', () => {
  const job = { id: 'j1', name: 'زبون', phone: '0501234567', st: 'printing', ordNo: 102,
    R: { total: 120, items: [{ name: 'ميدالية', q: 1 }] }, paid: 0 };
  const { c, body, opened } = setup({ jobs: [job] });
  c.openSmartWA('job', 'j1');
  assert.match(q(body, '[data-stage-message]').value, /رقم طلبك: INC-102/);
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 1);
  assert.match(opened[0], /^https:\/\/wa\.me\/971501234567/);
});

test('web order with a local-only number cannot open the composer (international required)', () => {
  const { c, toasts } = setup({ drafts: [webSvc({ phone: '0501234567' })] });
  c.openSmartWA('service', 'd1');
  assert.equal(toasts.length, 1);
});

test('composer never mutates the order (address fields and totals preserved)', () => {
  const rec = webSvc();
  const before = JSON.stringify(rec);
  const { c, body } = setup({ drafts: [rec] });
  c.openSmartWA('service', 'd1');
  q(body, '[data-stage-send]').onclick();
  assert.equal(JSON.stringify(rec), before);
});

test('storage failure blocks opening (journal write must succeed first)', () => {
  const { c, body, opened } = setup({ drafts: [webSvc()], failSet: true });
  c.openSmartWA('service', 'd1');
  q(body, '[data-stage-send]').onclick();
  assert.equal(opened.length, 0);
  assert.match(q(body, '[data-wa-status]').textContent, /تعذر حفظ سجل المحاولة/);
});

test('corrupt journal fails closed: composer mounts but send stays disabled', () => {
  const { c, body, opened, store } = setup({ drafts: [webSvc()] });
  store.set('incira-smart-wa-v2:' + GUARD.legacyKey('u1'), 'not-json{');
  c.openSmartWA('service', 'd1');
  assert.equal(q(body, '[data-stage-send]').disabled, true);
  assert.equal(opened.length, 0);
});

test('malformed guard inputs fail closed through the app wrappers', () => {
  assert.throws(() => GUARD.snapshot({ allowed: true, profile: 'u1', order: { id: 'x' },
    options: ['received'], phone: '971501234567', name: '', invoiceNo: '',
    financialFingerprint: 'f', verifiedPriorIds: 42 }), /invalid identity/);
  const { c } = setup({ drafts: [webSvc()] });
  const bad = { order: { id: 'x' }, profile: 'u1', allowed: true, options: ['received'],
    phone: '971501234567', name: '', invoiceNo: '', financialFingerprint: 'f', verifiedPriorIds: 42 };
  assert.equal(c.smartWASnapshot(bad), null);
  assert.equal(c.smartWASnapshot(null), null);
});

test('internal journal keys never leak into any stage text (AR/EN)', () => {
  for (const stage of Object.keys({ received: 1, review: 1, information: 1, quote: 1, awaiting: 1,
    deposit: 1, depositReceived: 1, confirmed: 1, design: 1, preview: 1, production: 1, printing: 1,
    quality: 1, ready: 1, delivered: 1, aftercare: 1, complete: 1, cancelled: 1 })) {
    for (const lang of ['ar', 'en']) {
      const ref = GUARD.referenceLine({ kind: 'order', value: 'INC-101' }, lang);
      const text = PRO.smartWAText({ name: 'سارة', refLine: ref, stage, lang });
      assert.doesNotMatch(text, /wa:|INC-[0-9A-F]{4}-[0-9A-F]{4}/, stage + '/' + lang);
      assert.match(text, /INC-101/);
    }
  }
});

/* ---------- wiring & protected surfaces ---------- */

test('version wiring: 8.12.16 / sw v82, guard loaded and cached', () => {
  assert.match(appSource, /const APP_VERSION="8\.12\.16"/);
  const sw = fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8');
  assert.match(sw, /const VERSION = "v82"/);
  assert.match(sw, /"\.\/whatsapp-guard\.js"/);
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const iPro = html.indexOf('src="pro.js"'), iGuard = html.indexOf('src="whatsapp-guard.js"'), iApp = html.indexOf('src="app.js"');
  assert.ok(iPro >= 0 && iGuard > iPro && iApp > iGuard, 'guard loads after pro.js and before app.js');
});

test('#87 payment-request block is untouched', () => {
  assert.match(appSource, /ref:ordLabel\(record\)\|\|\(record\.webId\|\|record\.id\)/);
  assert.match(appSource, /ordNoEnsure\("svc",record\)\.then\(n=>\{if\(n>0&&payText\.value===builtText\)buildPayText\(\)\}\)/);
  assert.match(appSource, /docOrdRef\(d\)/);
});

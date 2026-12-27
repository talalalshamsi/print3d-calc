// V8.7.7 fix — a Shopify order that was already pulled into PRO and is
// later cancelled or refunded in Shopify must not stay "paid" in PRO.
// Rules under test (reworked after the second review, F01-F06):
//  - auto-cancel (stays in the log, leaves sales) only when nothing is left
//    to settle: not partial, no invoice/receipt, no open styling deposit,
//    not closed, and nothing received or a full refund proven by
//    totalRefunded; everything else is flagged «راجع الطلب» for the owner;
//  - the sync patches the LATEST saved card and never writes price, paid,
//    invoices or receipts; owner alerts never reach a customer invoice;
//  - each distinct Shopify state is handled once; a failed save advances nothing.
// Local mock of the Worker contract only. Synthetic data and keys only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');

const RO = ['READ', 'ONLY', 'TEST', 'KEY', '4c11'].join('-');
const item = st => ({ title: 'بند ' + st, quantity: 1, requiresShipping: st === 'print3d', serviceType: st });
// Worker #6 contract (Dec 26-27): itemsComplete, totalRefunded, netReceived
// (= received - refunded) and reviewReasons ride on every row.
const srow = (id, over = {}) => {
  const r = {
    shopifyId: String(id), ref: 'SHOP-' + (1000 + id), name: 'عميل ' + id, phone: '0500000000', email: '',
    serviceType: 'digital', items: [item('digital')], itemsComplete: true, total: 20, totalReceived: 20, totalRefunded: 0, reviewReasons: [], deliveryFee: 0,
    financialStatus: 'PAID', gateway: 'Ziina', test: false, cancelled: false,
    createdAt: '2026-12-24T10:00:00Z', updatedAt: '2026-12-24T10:' + String(id).padStart(2, '0') + ':00Z', ...over,
  };
  if (!('netReceived' in over)) r.netReceived = r.totalReceived === null || r.totalRefunded === null ? null : Math.max(0, r.totalReceived - r.totalRefunded);
  return r;
};

function setup({ invs = [], withStorage = false } = {}) {
  const a0 = source.indexOf('function parseWebRequests'), a1 = source.indexOf('/* END WEB ORDER SYNC */', a0);
  const b0 = source.indexOf('/* BEGIN SHOPIFY ORDER SYNC */'), b1 = source.indexOf('/* END SHOPIFY ORDER SYNC */', b0);
  assert.ok(a0 >= 0 && a1 > a0 && b0 >= 0 && b1 > b0, 'both sync slices present');
  const store = new Map(), flags = { failSave: false }, toasts = [];
  let n = 0;
  const c = vm.createContext({
    PRO: require('../pro.js'), invs, audit: [], ...(withStorage ? { K: { pro: 'p3dcalc_pro_v1', inv: 'p3dcalc_invoices_v1', audit: 'p3dcalc_audit_v1' } } : {}),
    pro: { cur: 'u1', serviceDrafts: [], acc: [], users: [{ id: 'u1', role: 'owner', name: 'طلال' }] },
    storageBlocked: false, roleBlocksView: () => false, curRole: () => 'owner', curUser: () => ({ name: 'طلال' }),
    AbortController, setTimeout, clearTimeout, URLSearchParams,
    clone: x => JSON.parse(JSON.stringify(x)), uid: () => 'id' + (++n),
    savePro() { if (flags.failSave) throw Error('storage'); if (withStorage) store.set('p3dcalc_pro_v1', JSON.stringify(c.pro)); },
    sheet() {}, closeSheet() {}, toast(...a) { toasts.push(a.map(String).join(' ')); }, refreshAll() {}, esc: String,
    console: { log() {}, error() {}, warn() {} },
    num: (v, def = 0) => { const x = parseFloat(v); return isFinite(x) && x >= 0 ? x : def; },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => store.delete(k) },
  });
  const block = source.slice(b0, b1 + '/* END SHOPIFY ORDER SYNC */'.length);
  vm.runInContext(source.slice(a0, a1).replace(block, '') + '\n' + block, c);
  c.setWebSyncToken(RO);
  return { c, flags, toasts, store };
}
function feed(rows) {
  return async (url, opts = {}) => {
    const u = new URL(url), since = u.searchParams.get('since');
    if ((opts.method || 'GET') !== 'GET' || (opts.headers || {}).Authorization !== 'Bearer ' + RO) return { ok: false, status: 401, json: async () => ({ ok: false, error: 'unauthorized' }) };
    return { ok: true, status: 200, json: async () => ({ ok: true, scope: 'shopify:read', orders: rows.filter(r => !since || r.updatedAt >= since), nextCursor: null }) };
  };
}
const card = (c, id) => c.pro.serviceDrafts.find(d => d.shopifyId === String(id));
const inSales = c => c.pro.serviceDrafts.filter(r => r.status === 'confirmed' && r.workflowStage !== 'cancelled').map(r => r.shopifyId);
const alert = r => (r.fields.find(f => f.label === 'تنبيه من Shopify') || {}).value || '';

const deposit = r => ({ ...r, type: 'event', securityDeposit: { amount: 200, collectedAt: Date.UTC(2026, 11, 24) } });

test('F01: a paid order cancelled or refunded in Shopify without a proven refund is flagged, not cancelled', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(1)]));
  const res = await c.syncShopifyOrders(feed([srow(1, { financialStatus: 'REFUNDED', updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.review, 1); assert.equal(res.cancelled, 0);
  const r = card(c, 1);
  assert.equal(r.workflowStage, 'confirmed', 'money was received and no refund total is known: stays in sales');
  assert.equal(r.shopifyChange.action, 'review'); assert.ok(r.shopifyChange.reasons.includes('money'));
  assert.match(alert(r), /راجع الطلب/);
  const res2 = await c.syncShopifyOrders(feed([srow(1, { financialStatus: 'REFUNDED', cancelled: true, updatedAt: '2026-12-25T09:05:00Z' })]));
  assert.equal(res2.cancelled, 0, 'a Shopify cancel of a paid order is not proof of a refund');
  assert.equal(card(c, 1).workflowStage, 'confirmed');
});

test('F01: a full refund proven by totalRefunded cancels the card; price and paid stay as the record', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(2)]));
  const res = await c.syncShopifyOrders(feed([srow(2, { financialStatus: 'REFUNDED', totalRefunded: 20, updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.cancelled, 1);
  const r = card(c, 2);
  assert.equal(r.workflowStage, 'cancelled'); assert.equal(r.cancelReason, 'انرد المبلغ كامل في Shopify');
  assert.equal(r.price, 20); assert.equal(r.paid, 20);
  assert.deepEqual([...inSales(c)], []);
  assert.equal(c.audit.length, 1); assert.match(c.audit[0].text, /SHOP-1002/);
});

test('F01: an unpaid draft cancelled in Shopify is cancelled (nothing received anywhere)', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(3, { serviceType: 'print3d', items: [item('print3d')], total: 380, totalReceived: 0, financialStatus: 'PENDING' })]));
  const res = await c.syncShopifyOrders(feed([srow(3, { serviceType: 'print3d', items: [item('print3d')], total: 380, totalReceived: 0, financialStatus: 'PENDING', cancelled: true, updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.cancelled, 1);
  assert.equal(card(c, 3).workflowStage, 'cancelled'); assert.equal(card(c, 3).cancelReason, 'أُلغي في Shopify');
});

test('F02: cancelled with a partial refund is review only and stays in sales', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(4)]));
  const res = await c.syncShopifyOrders(feed([srow(4, { cancelled: true, financialStatus: 'PARTIALLY_REFUNDED', totalRefunded: 5, updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.cancelled, 0); assert.equal(res.review, 1);
  assert.equal(card(c, 4).workflowStage, 'confirmed');
  assert.ok(card(c, 4).shopifyChange.reasons.includes('partial'));
  assert.deepEqual([...inSales(c)], ['4']);
});

test('F03: a second partial refund with the same status is recorded again; an identical repeat is not', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(5, { total: 100, totalReceived: 100 })]));
  const r1 = await c.syncShopifyOrders(feed([srow(5, { total: 100, totalReceived: 100, financialStatus: 'PARTIALLY_REFUNDED', totalRefunded: 10, updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(r1.review, 1);
  const r2 = await c.syncShopifyOrders(feed([srow(5, { total: 100, totalReceived: 100, financialStatus: 'PARTIALLY_REFUNDED', totalRefunded: 30, updatedAt: '2026-12-25T10:00:00Z' })]));
  assert.equal(r2.review, 1, 'a new refund amount is a new change');
  assert.equal(card(c, 5).shopifyChange.refunded, 30);
  const r3 = await c.syncShopifyOrders(feed([srow(5, { total: 100, totalReceived: 100, financialStatus: 'PARTIALLY_REFUNDED', totalRefunded: 30, updatedAt: '2026-12-25T11:00:00Z' })]));
  assert.equal(r3.changed, 0, 'the same state again changes nothing');
  assert.equal(c.audit.length, 2);
});

test('F04: a card with a styling deposit held is never auto-cancelled', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(6, { serviceType: 'coordination', items: [item('coordination')], total: 350, totalReceived: 0, financialStatus: 'PENDING' })]));
  const i = c.pro.serviceDrafts.findIndex(d => d.shopifyId === '6');
  c.pro.serviceDrafts[i] = deposit(c.pro.serviceDrafts[i]);
  const res = await c.syncShopifyOrders(feed([srow(6, { serviceType: 'coordination', items: [item('coordination')], total: 350, totalReceived: 0, financialStatus: 'PENDING', cancelled: true, updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.cancelled, 0); assert.equal(res.review, 1);
  assert.notEqual(card(c, 6).workflowStage, 'cancelled');
  assert.ok(card(c, 6).shopifyChange.reasons.includes('deposit'));
  assert.equal(card(c, 6).securityDeposit.amount, 200, 'the deposit record is untouched');
});

test('F05: a second window\'s price, payment and receipt are never overwritten by the sync', async () => {
  const invs = [];
  const { c, store } = setup({ invs, withStorage: true });
  await c.syncShopifyOrders(feed([srow(7, { serviceType: 'print3d', items: [item('print3d')], total: 100, totalReceived: 0, financialStatus: 'PENDING' })]));
  const id = card(c, 7).id;
  // Window B saves a new price, a payment and a receipt; this window still holds the old copy.
  const saved = JSON.parse(store.get('p3dcalc_pro_v1'));
  const b = saved.serviceDrafts.find(d => d.id === id);
  Object.assign(b, { status: 'confirmed', workflowStage: 'confirmed', price: 120, paid: 100 });
  store.set('p3dcalc_pro_v1', JSON.stringify(saved));
  store.set('p3dcalc_invoices_v1', JSON.stringify([{ id: 'rcp1', kind: 'rcp', svc: id, no: 'RCP-0001', amt: 100 }]));
  const res = await c.syncShopifyOrders(feed([srow(7, { serviceType: 'print3d', items: [item('print3d')], total: 100, totalReceived: 50, financialStatus: 'PENDING', cancelled: true, updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.ok, true); assert.equal(res.cancelled, 0, 'a receipt saved in another window blocks auto-cancel');
  const r = card(c, 7);
  assert.equal(r.price, 120, 'price from the other window kept'); assert.equal(r.paid, 100, 'paid from the other window kept');
  assert.equal(r.workflowStage, 'confirmed');
  assert.ok(r.shopifyChange.reasons.includes('documents'));
  const disk = JSON.parse(store.get('p3dcalc_pro_v1')).serviceDrafts.find(d => d.id === id);
  assert.equal(disk.price, 120); assert.equal(disk.paid, 100);
});

test('F05: new Shopify orders are added on top of the latest saved state, not a stale copy', async () => {
  const { c, store } = setup({ withStorage: true });
  await c.syncShopifyOrders(feed([srow(8)]));
  const saved = JSON.parse(store.get('p3dcalc_pro_v1'));
  saved.serviceDrafts.push({ id: 'other-window', user: 'u1', name: 'طلب من نافذة ثانية', type: 'invite', status: 'web-pending', price: 0, paid: 0, fields: [] });
  store.set('p3dcalc_pro_v1', JSON.stringify(saved));
  await c.syncShopifyOrders(feed([srow(9, { updatedAt: '2026-12-25T09:00:00Z' })]));
  const ids = JSON.parse(store.get('p3dcalc_pro_v1')).serviceDrafts.map(d => d.id);
  assert.ok(ids.includes('other-window'), 'the other window\'s order survives');
  assert.equal(JSON.parse(store.get('p3dcalc_pro_v1')).serviceDrafts.filter(d => d.shopifyId).length, 2);
});

test('F06: owner-only alerts and Shopify payment fields are internal and never reach a customer invoice', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(10)]));
  await c.syncShopifyOrders(feed([srow(10, { financialStatus: 'PARTIALLY_REFUNDED', totalRefunded: 5, updatedAt: '2026-12-25T09:00:00Z' })]));
  const r = card(c, 10);
  const internal = [...r.fields.filter(f => f.internal).map(f => f.label)].sort();
  assert.deepEqual(internal, ['بوابة الدفع', 'تنبيه من Shopify', 'حالة الدفع في Shopify'].sort());
  // The service invoice builds its line from fields: the shipped filter must drop internal ones.
  const m = source.match(/const detail=\(r\.fields\|\|\[\]\)\.filter\(([^\n]*?)\)\.map\(f=>f\.value\)/);
  assert.ok(m, 'invoice detail filters fields');
  const keep = vm.runInContext('(' + 'f=>' + m[1].replace(/^f=>/, '') + ')', c);
  const detail = r.fields.filter(keep).map(f => f.value).filter(Boolean).join(' · ');
  assert.doesNotMatch(detail, /راجع الطلب|انرد|Ziina|PARTIALLY|PAID/, 'no owner alert or payment internals on the invoice');
  assert.match(detail, /SHOP-1010/, 'the customer still sees the order reference');
});

test('a failed save changes nothing and the same change lands on retry', async () => {
  const { c, flags } = setup();
  await c.syncShopifyOrders(feed([srow(11)]));
  const sinceBefore = c.shopifySyncConfig().lastSince;
  flags.failSave = true;
  const rows = [srow(11, { financialStatus: 'REFUNDED', totalRefunded: 20, updatedAt: '2026-12-25T09:00:00Z' })];
  const failed = await c.syncShopifyOrders(feed(rows));
  assert.equal(failed.ok, false); assert.equal(failed.reason, 'storage');
  assert.equal(card(c, 11).workflowStage, 'confirmed', 'rolled back');
  assert.equal(c.shopifySyncConfig().lastSince, sinceBefore, 'the since mark does not advance on a failed save');
  assert.equal(c.audit.length, 0);
  flags.failSave = false;
  const ok = await c.syncShopifyOrders(feed(rows));
  assert.equal(ok.cancelled, 1);
  assert.equal(card(c, 11).workflowStage, 'cancelled');
});

test('unrelated updates change nothing; a new cancelled order is still never imported', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(12)]));
  const plain = await c.syncShopifyOrders(feed([srow(12, { updatedAt: '2026-12-25T08:00:00Z' })]));
  assert.equal(plain.changed, 0);
  const res = await c.syncShopifyOrders(feed([srow(13, { updatedAt: '2026-12-25T09:01:00Z' }), srow(14, { cancelled: true, updatedAt: '2026-12-25T09:02:00Z' })]));
  assert.equal(res.added, 1);
  assert.equal(card(c, 14), undefined);
  assert.ok(c.shopifySyncConfig().refs.includes('14'));
  assert.equal(c.pro.serviceDrafts.filter(d => d.shopifyId === '12').length, 1);
});

// F05 (re-review): another window saves AFTER the sync has read storage and
// BEFORE it writes. Simulated with a storage hook that applies window B's
// save on the sync's next read of the orders (the compare-and-set check).
function racingStore(store, mutate, times = 1) {
  let reads = 0, left = times;
  const get = store.get.bind(store);
  store.get = k => {
    if (k === 'p3dcalc_pro_v1' && left > 0 && ++reads % 2 === 0) { left--; mutate(); }
    return get(k);
  };
}
test('F05 re-review: a save from another window between read and write is never overwritten (ChatGPT steps)', async () => {
  const { c, store } = setup({ withStorage: true });
  await c.syncShopifyOrders(feed([srow(15, { total: 100, totalReceived: 50, financialStatus: 'PARTIALLY_PAID' })]));
  const id = card(c, 15).id;
  racingStore(store, () => {
    const saved = JSON.parse(store.get('p3dcalc_pro_v1'));
    Object.assign(saved.serviceDrafts.find(d => d.id === id), { price: 120, paid: 100, status: 'confirmed', workflowStage: 'confirmed', confirmedAt: 1 });
    store.set('p3dcalc_pro_v1', JSON.stringify(saved));
    store.set('p3dcalc_invoices_v1', JSON.stringify([{ id: 'rcp9', kind: 'rcp', svc: id, no: 'RCP-0009', amt: 100 }]));
  });
  const res = await c.syncShopifyOrders(feed([srow(15, { total: 100, totalReceived: 50, financialStatus: 'REFUNDED', totalRefunded: 50, updatedAt: '2026-12-26T01:00:00Z' })]));
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.cancelled, 0, 'planned again on window B\'s data: receipt + 100 received blocks the cancel');
  const disk = JSON.parse(store.get('p3dcalc_pro_v1')).serviceDrafts.find(d => d.id === id);
  assert.equal(disk.price, 120); assert.equal(disk.paid, 100);
  assert.equal(disk.status, 'confirmed'); assert.notEqual(disk.workflowStage, 'cancelled');
  assert.equal(disk.shopifyChange.action, 'review');
  assert.deepEqual([...disk.shopifyChange.reasons].sort(), ['documents', 'money']);
  assert.equal(JSON.parse(store.get('p3dcalc_invoices_v1'))[0].amt, 100, 'receipt untouched');
});
test('F05 re-review: if storage keeps changing, the sync writes nothing, reports busy and does not advance', async () => {
  const { c, store } = setup({ withStorage: true });
  await c.syncShopifyOrders(feed([srow(16)]));
  const since = c.shopifySyncConfig().lastSince;
  let n = 0;
  racingStore(store, () => {
    const saved = JSON.parse(store.get('p3dcalc_pro_v1'));
    saved.serviceDrafts[0].name = 'تعديل ' + (++n);
    store.set('p3dcalc_pro_v1', JSON.stringify(saved));
  }, 99);
  const res = await c.syncShopifyOrders(feed([srow(16, { financialStatus: 'REFUNDED', totalRefunded: 20, updatedAt: '2026-12-26T01:00:00Z' })]));
  assert.equal(res.ok, false); assert.equal(res.reason, 'busy');
  const disk = JSON.parse(store.get('p3dcalc_pro_v1')).serviceDrafts[0];
  assert.equal(disk.workflowStage, 'confirmed'); assert.equal(disk.shopifyChange, undefined);
  assert.equal(c.shopifySyncConfig().lastSince, since, 'the same change is read again next time');
});
test('no await between the storage re-read and the write (static check)', () => {
  const a = source.indexOf('async function syncShopifyOrders'), b = source.indexOf('/* END SHOPIFY ORDER SYNC */', a);
  const fn = source.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, ''), afterFetch = fn.slice(fn.indexOf('shopifySyncFetchOrders(') + 1);
  assert.equal((afterFetch.match(/\bawait\b/g) || []).length, 0, 'nothing asynchronous after the network call');
  assert.ok(fn.indexOf('shopifyStateUnchanged(latest)') < fn.indexOf('savePro()'), 'the compare-and-set check sits right before the write');
});

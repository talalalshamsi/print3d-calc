// V8.7.7 fix — a Shopify order that was already pulled into PRO and is
// later cancelled or refunded in Shopify must not stay "paid" in PRO.
// Rules under test:
//  - cancelled / refunded / voided, no invoice or receipt, not closed →
//    the card is cancelled through the normal workflow (stays in the log,
//    leaves sales reports);
//  - a partial refund, or a card with an invoice/receipt, or a closed card →
//    flagged for the owner's review only; price, paid and documents untouched;
//  - each change is handled once; a failed save advances nothing.
// Local mock of the Worker contract only. Synthetic data and keys only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');

const RO = ['READ', 'ONLY', 'TEST', 'KEY', '4c11'].join('-');
const item = st => ({ title: 'بند ' + st, quantity: 1, requiresShipping: st === 'print3d', serviceType: st });
const srow = (id, over = {}) => ({
  shopifyId: String(id), ref: 'SHOP-' + (1000 + id), name: 'عميل ' + id, phone: '0500000000', email: '',
  serviceType: 'digital', items: [item('digital')], total: 20, totalReceived: 20, deliveryFee: 0,
  financialStatus: 'PAID', gateway: 'Ziina', test: false, cancelled: false,
  createdAt: '2026-12-24T10:00:00Z', updatedAt: '2026-12-24T10:0' + id + ':00Z', ...over,
});

function setup({ invs = [] } = {}) {
  const a0 = source.indexOf('function parseWebRequests'), a1 = source.indexOf('/* END WEB ORDER SYNC */', a0);
  const b0 = source.indexOf('/* BEGIN SHOPIFY ORDER SYNC */'), b1 = source.indexOf('/* END SHOPIFY ORDER SYNC */', b0);
  assert.ok(a0 >= 0 && a1 > a0 && b0 >= 0 && b1 > b0, 'both sync slices present');
  const store = new Map(), flags = { failSave: false }, toasts = [];
  let n = 0;
  const c = vm.createContext({
    PRO: require('../pro.js'), invs, audit: [],
    pro: { cur: 'u1', serviceDrafts: [], acc: [], users: [{ id: 'u1', role: 'owner', name: 'طلال' }] },
    storageBlocked: false, roleBlocksView: () => false, curRole: () => 'owner', curUser: () => ({ name: 'طلال' }),
    AbortController, setTimeout, clearTimeout, URLSearchParams,
    clone: x => JSON.parse(JSON.stringify(x)), uid: () => 'id' + (++n),
    savePro() { if (flags.failSave) throw Error('storage'); },
    sheet() {}, closeSheet() {}, toast(...a) { toasts.push(a.map(String).join(' ')); }, refreshAll() {}, esc: String,
    console: { log() {}, error() {}, warn() {} },
    num: (v, def = 0) => { const x = parseFloat(v); return isFinite(x) && x >= 0 ? x : def; },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => store.delete(k) },
  });
  const block = source.slice(b0, b1 + '/* END SHOPIFY ORDER SYNC */'.length);
  vm.runInContext(source.slice(a0, a1).replace(block, '') + '\n' + block, c);
  c.setWebSyncToken(RO);
  return { c, flags, toasts };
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

test('refunded after import: auto-confirmed digital card is cancelled, leaves sales, stays in the log', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(1)]));
  assert.deepEqual([...inSales(c)], ['1']);
  const res = await c.syncShopifyOrders(feed([srow(1, { financialStatus: 'REFUNDED', updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.ok, true); assert.equal(res.added, 0); assert.equal(res.changed, 1); assert.equal(res.cancelled, 1); assert.equal(res.review, 0);
  const r = card(c, 1);
  assert.equal(c.pro.serviceDrafts.length, 1, 'the card stays, it is not deleted');
  assert.equal(r.workflowStage, 'cancelled');
  assert.equal(r.cancelReason, 'انرد المبلغ كامل في Shopify');
  assert.equal(r.price, 20, 'price untouched'); assert.equal(r.paid, 20, 'paid untouched (the record of what happened)');
  assert.equal(r.shopifyChange.action, 'cancelled');
  assert.equal((r.fields.find(f => f.label === 'حالة الدفع في Shopify') || {}).value, 'REFUNDED');
  assert.match(alert(r), /انلغى الطلب تلقائيًا/);
  assert.deepEqual([...inSales(c)], [], 'a refunded order no longer counts as a sale');
  assert.equal(c.audit.length, 1); assert.match(c.audit[0].text, /SHOP-1001/);
});

test('cancelled in Shopify after import: a draft card is cancelled (before: it was silently skipped)', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(2, { serviceType: 'print3d', items: [item('print3d')], total: 380, totalReceived: 175, financialStatus: 'PARTIALLY_PAID' })]));
  assert.equal(card(c, 2).status, 'web-pending');
  const res = await c.syncShopifyOrders(feed([srow(2, { serviceType: 'print3d', items: [item('print3d')], total: 380, totalReceived: 175, financialStatus: 'PARTIALLY_PAID', cancelled: true, updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.cancelled, 1);
  assert.equal(card(c, 2).workflowStage, 'cancelled');
  assert.equal(card(c, 2).cancelReason, 'أُلغي في Shopify');
});

test('a card with an invoice or receipt is flagged for review only; money and documents untouched', async () => {
  const invs = [];
  const { c } = setup({ invs });
  await c.syncShopifyOrders(feed([srow(3)]));
  const id = card(c, 3).id;
  invs.push({ id: 'doc1', kind: 'inv', svc: id, no: 'INV-0001', total: 20 });
  const res = await c.syncShopifyOrders(feed([srow(3, { financialStatus: 'REFUNDED', updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.review, 1); assert.equal(res.cancelled, 0);
  const r = card(c, 3);
  assert.notEqual(r.workflowStage, 'cancelled', 'an invoiced order is never cancelled by the sync');
  assert.equal(r.shopifyChange.action, 'review');
  assert.match(alert(r), /راجع الطلب/);
  assert.equal(r.paid, 20); assert.equal(invs.length, 1); assert.equal(invs[0].void, undefined, 'the invoice is not voided by the sync');
});

test('a partial refund is flagged for review only, never auto-cancelled', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(4)]));
  const res = await c.syncShopifyOrders(feed([srow(4, { financialStatus: 'PARTIALLY_REFUNDED', updatedAt: '2026-12-25T09:00:00Z' })]));
  assert.equal(res.review, 1); assert.equal(res.cancelled, 0);
  assert.equal(card(c, 4).workflowStage, 'confirmed');
  assert.equal(card(c, 4).paid, 20);
  assert.deepEqual([...inSales(c)], ['4']);
});

test('each change is handled once; unrelated updates change nothing; one save for the batch', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(5)]));
  const plainUpdate = await c.syncShopifyOrders(feed([srow(5, { updatedAt: '2026-12-25T08:00:00Z' })]));
  assert.equal(plainUpdate.changed, 0, 'a PAID order updated for another reason is not a change');
  const rows = [srow(5, { financialStatus: 'REFUNDED', updatedAt: '2026-12-25T09:00:00Z' })];
  await c.syncShopifyOrders(feed(rows));
  const again = await c.syncShopifyOrders(feed([srow(5, { financialStatus: 'REFUNDED', updatedAt: '2026-12-25T10:00:00Z' })]));
  assert.equal(again.changed, 0, 'the same refund is not recorded twice');
  assert.equal(c.audit.length, 1);
  assert.equal(c.pro.serviceDrafts.filter(d => d.shopifyId === '5').length, 1, 'no duplicate card');
});

test('a failed save changes nothing and the same change lands on retry', async () => {
  const { c, flags } = setup();
  await c.syncShopifyOrders(feed([srow(6)]));
  const sinceBefore = c.shopifySyncConfig().lastSince;
  flags.failSave = true;
  const rows = [srow(6, { financialStatus: 'REFUNDED', updatedAt: '2026-12-25T09:00:00Z' })];
  const failed = await c.syncShopifyOrders(feed(rows));
  assert.equal(failed.ok, false); assert.equal(failed.reason, 'storage');
  assert.equal(card(c, 6).workflowStage, 'confirmed', 'rolled back');
  assert.equal(c.shopifySyncConfig().lastSince, sinceBefore, 'the since mark does not advance on a failed save');
  assert.equal(c.audit.length, 0);
  flags.failSave = false;
  const ok = await c.syncShopifyOrders(feed(rows));
  assert.equal(ok.cancelled, 1);
  assert.equal(card(c, 6).workflowStage, 'cancelled');
});

test('new orders and changes land together; a new cancelled order is still never imported', async () => {
  const { c } = setup();
  await c.syncShopifyOrders(feed([srow(7)]));
  const res = await c.syncShopifyOrders(feed([srow(7, { cancelled: true, updatedAt: '2026-12-25T09:00:00Z' }), srow(8, { updatedAt: '2026-12-25T09:01:00Z' }), srow(9, { cancelled: true, updatedAt: '2026-12-25T09:02:00Z' })]));
  assert.equal(res.added, 1); assert.equal(res.changed, 1);
  assert.equal(card(c, 7).workflowStage, 'cancelled');
  assert.equal(card(c, 8).status, 'confirmed');
  assert.equal(card(c, 9), undefined);
  assert.ok(c.shopifySyncConfig().refs.includes('9'));
});

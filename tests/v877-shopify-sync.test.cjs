// V8.7.7 — automatic Shopify-order sync (shop.incira.ae → INCIRA PRO),
// phase 1 of the approved INCIRA full-link plan (owner, 2026-12-25).
// Same security contract as the website sync (v86 tests):
//  - READ-ONLY client: only GET /admin/shopify-orders, with the SAME
//    dedicated read-only key as website orders (shared memory variable);
//  - the key never reaches localStorage, pro, a backup, or any output;
//  - landing rule: digital + paid-in-full → confirmed; everything else →
//    web-pending draft; test orders always flagged drafts; cancelled
//    orders never import; a digital order never carries a delivery fee.
// ALL tests run against a LOCAL MOCK of the Worker contract (stubbed
// fetch). Synthetic data and synthetic keys only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');

const plain = x => JSON.parse(JSON.stringify(x));
const RO = ['READ', 'ONLY', 'TEST', 'KEY', '9f27'].join('-');
const API = 'https://incira-orders-api.almazaji-ad.workers.dev';
const item = (serviceType, over = {}) => ({ title: 'بند ' + serviceType, quantity: 1, requiresShipping: serviceType === 'print3d', serviceType, ...over });
const srow = (id, over = {}) => ({
  shopifyId: String(id), ref: 'SHOP-' + (1000 + id), name: 'عميلة متجر ' + id, phone: '0500000000', email: '',
  serviceType: 'digital', items: [item('digital')], itemsComplete: true, total: 20, totalReceived: 20, totalRefunded: 0, netReceived: 20, reviewReasons: [], deliveryFee: 0,
  financialStatus: 'PAID', gateway: 'Ziina', test: false, cancelled: false,
  createdAt: '2026-12-24T10:00:00Z', updatedAt: '2026-12-24T10:0' + id + ':00Z', ...over,
});
const ROWS = [
  srow(1, { deliveryFee: 15 }), // worker must never send this for digital; PRO asserts 0 anyway
  srow(2, { serviceType: 'print3d', items: [item('print3d')], total: 380, totalReceived: 175, netReceived: 175, deliveryFee: 30, financialStatus: 'PARTIALLY_PAID' }),
  srow(3, { serviceType: 'coordination', items: [item('coordination', { requiresShipping: false })], total: 350, totalReceived: 350 }),
  srow(4, { test: true }),
  srow(5, { cancelled: true }),
  srow(6, { shopifyId: 'not-a-number' }), // malformed: counted invalid, blocks nothing
  srow(7, { total: 45, totalReceived: 20, netReceived: 20, financialStatus: 'PARTIALLY_PAID' }),
];

function setup({ roleBlocked = false, storageBlocked = false, store = new Map() } = {}) {
  const a0 = source.indexOf('function parseWebRequests'), a1 = source.indexOf('/* END WEB ORDER SYNC */', a0);
  const b0 = source.indexOf('/* BEGIN SHOPIFY ORDER SYNC */'), b1 = source.indexOf('/* END SHOPIFY ORDER SYNC */', b0);
  assert.ok(a0 >= 0 && a1 > a0 && b0 >= 0 && b1 > b0, 'both sync slices present');
  const flags = { failSave: false };
  const localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: k => store.delete(k),
  };
  const toasts = [], logs = [];
  let n = 0;
  const c = vm.createContext({
    pro: { cur: 'u1', serviceDrafts: [], acc: [], users: [{ id: 'u1', role: 'owner' }] },
    storageBlocked, roleBlocksView: () => roleBlocked, curRole: () => roleBlocked ? 'staff' : 'owner', AbortController, setTimeout, clearTimeout, URLSearchParams,
    clone: x => JSON.parse(JSON.stringify(x)), uid: () => 'draft' + (++n),
    savePro() { if (flags.failSave) throw Error('storage'); },
    sheet() {}, closeSheet() {}, toast(...a) { toasts.push(a.map(String).join(' ')); }, refreshAll() {}, esc: String,
    console: { log(...a) { logs.push(a.map(String).join(' ')); }, error(...a) { logs.push(a.map(String).join(' ')); }, warn(...a) { logs.push(a.map(String).join(' ')); } },
    num: (v, def = 0) => { const x = parseFloat(v); return isFinite(x) && x >= 0 ? x : def; },
    localStorage,
  });
  // The shopify block lives inside the web slice's span in app.js (before
  // the BEGIN WEB ORDER SYNC marker); cut it out of the web slice and run
  // it exactly once, after the web slice it depends on.
  const webSlice = source.slice(a0, a1).replace(source.slice(b0, b1 + '/* END SHOPIFY ORDER SYNC */'.length), '');
  vm.runInContext(webSlice + '\n' + source.slice(b0, b1 + '/* END SHOPIFY ORDER SYNC */'.length), c);
  return { c, store, flags, toasts, logs };
}

// Local mock of the Worker shopify contract: GET-only, dedicated key,
// scope shopify:read, updated_at >= since, offset cursor paging (page 3).
function shopifyFetch(rows, { scope = 'shopify:read' } = {}) {
  const calls = [];
  const impl = async (url, opts = {}) => {
    calls.push({ url, opts });
    const u = new URL(url);
    if (!u.pathname.endsWith('/admin/shopify-orders') || (opts.method || 'GET') !== 'GET') return { ok: false, status: 403, json: async () => ({ ok: false, error: 'forbidden' }) };
    if ((opts.headers || {}).Authorization !== 'Bearer ' + RO || opts.headers['X-INCIRA-SYNC'] !== '1') return { ok: false, status: 401, json: async () => ({ ok: false, error: 'unauthorized' }) };
    const since = u.searchParams.get('since');
    const eligible = rows.filter(r => !since || String(r.updatedAt) >= since);
    const off = Number(u.searchParams.get('cursor') || 0);
    const page = eligible.slice(off, off + 3);
    const next = off + 3 < eligible.length ? String(off + 3) : null;
    return { ok: true, status: 200, json: async () => ({ ok: true, scope, orders: page, nextCursor: next }) };
  };
  impl.calls = calls;
  return impl;
}
const byShopId = (c, id) => c.pro.serviceDrafts.find(d => d.shopifyId === String(id));

test('landing rule: digital paid-in-full confirmed; others draft; test flagged; cancelled skipped; malformed isolated', async () => {
  const { c } = setup();
  c.setWebSyncToken(RO);
  const f = shopifyFetch(ROWS);
  const res = await c.syncShopifyOrders(f);
  assert.equal(res.ok, true);
  assert.equal(res.added, 5, JSON.stringify(res));
  assert.equal(res.invalid, 1);
  assert.equal(c.pro.serviceDrafts.length, 5);
  const d1 = byShopId(c, 1);
  assert.equal(d1.status, 'confirmed');
  assert.equal(d1.workflowStage, 'confirmed');
  assert.equal(d1.price, 20); assert.equal(d1.paid, 20);
  assert.equal(d1.deliveryFee, 0, 'a digital order never carries a delivery fee');
  assert.equal(d1.type, 'invite'); assert.equal(d1.source, 'shopify'); assert.equal(d1.shopifyRef, 'SHOP-1001');
  const d2 = byShopId(c, 2);
  assert.equal(d2.status, 'web-pending'); assert.equal(d2.type, 'print3d');
  assert.equal(d2.price, 380); assert.equal(d2.paid, 175); assert.equal(d2.deliveryFee, 30);
  const d3 = byShopId(c, 3);
  assert.equal(d3.status, 'web-pending', 'coordination never auto-confirms, even when paid');
  assert.equal(d3.type, 'event');
  const d4 = byShopId(c, 4);
  assert.equal(d4.status, 'web-pending'); assert.equal(d4.isTest, true, 'test orders land flagged, never auto-confirmed');
  const d7 = byShopId(c, 7);
  assert.equal(d7.status, 'web-pending', 'partially paid digital stays a draft');
  assert.equal(byShopId(c, 5), undefined, 'cancelled orders are not imported');
  // Sales-report membership is exactly: confirmed and not cancelled.
  const inReports = c.pro.serviceDrafts.filter(r => r.status === 'confirmed' && r.workflowStage !== 'cancelled').map(r => r.shopifyId);
  assert.deepEqual(plain(inReports), ['1'], 'only the real paid digital order enters sales reports');
  assert.ok(f.calls.every(x => (x.opts.method || 'GET') === 'GET'), 'the client only ever issues GET');
});

/* ChatGPT + Sara review of the chain (Dec 26): money and completeness.
   A PAID label alone never confirms; paid is the money actually received. */
test('money: PAID with nothing received, unknown amounts, refunds, review reasons and missing items never confirm', async () => {
  const { c } = setup();
  c.setWebSyncToken(RO);
  const rows = [
    srow(11, { total: 150, totalReceived: 0, netReceived: 0, reviewReasons: ['paid-mismatch'] }),
    srow(12, { total: 150, totalReceived: 0, netReceived: 0, reviewReasons: [] }),          // even if the Worker forgot the reason
    srow(13, { total: null, totalReceived: null, netReceived: null, reviewReasons: ['amount-unknown'] }),
    srow(14, { total: 100, totalReceived: 100, totalRefunded: 40, netReceived: 60 }),
    srow(15, { reviewReasons: ['currency'] }),
    srow(16, { itemsComplete: false }),
    srow(17, { reviewReasons: undefined }),                                                  // older Worker: no list at all
    srow(18, { totalRefunded: null, netReceived: null, reviewReasons: ['refund-unknown'] }),
    srow(19, { total: 80, totalReceived: 80, netReceived: 80 }),                             // the clean case
  ].map(r => { const x = { ...r, updatedAt: '2026-12-24T11:' + r.shopifyId + ':00Z' }; for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k]; return x; });
  const res = await c.syncShopifyOrders(shopifyFetch(rows));
  assert.equal(res.ok, true); assert.equal(res.invalid, 0, 'null amounts are not rejected: ' + JSON.stringify(res)); assert.equal(res.added, 9);
  const d = id => byShopId(c, id);
  for (const id of [11, 12, 13, 14, 15, 16, 17, 18]) assert.equal(d(id).status, 'web-pending', 'order ' + id + ' stays a draft for review');
  assert.equal(d(11).paid, 0, 'PAID with 0 received is stored as 0 received, never as the price');
  assert.equal(d(12).paid, 0);
  assert.equal(d(13).price, 0); assert.equal(d(13).paid, 0);
  assert.ok(d(13).fields.some(f => /غير معروف/.test(f.value)), 'unknown amount is shown as unknown');
  assert.equal(d(14).paid, 60, 'paid is the net received after refunds');
  assert.ok(d(14).fields.some(f => f.label === 'المسترد في Shopify' && f.value === '40'));
  assert.deepEqual(plain(d(15).shopifyReview), ['currency']);
  assert.deepEqual(plain(d(16).shopifyReview), ['items-incomplete']);
  assert.deepEqual(plain(d(17).shopifyReview), ['review-missing']);
  assert.equal(d(18).paid, 0);
  assert.ok(d(11).fields.some(f => f.label === 'يحتاج مراجعة'), 'the reason is shown on the draft');
  assert.equal(d(19).status, 'confirmed'); assert.equal(d(19).paid, 80); assert.equal(d(19).price, 80);
  const inReports = c.pro.serviceDrafts.filter(r => r.status === 'confirmed').map(r => r.shopifyId);
  assert.deepEqual(plain(inReports), ['19'], 'only the clean, fully received order is confirmed');
});
test('ChatGPT 2nd review on #53: a mixed order and amounts that disagree never confirm', async () => {
  const { c } = setup();
  c.setWebSyncToken(RO);
  const ship = item('other', { title: 'علبة هدية', requiresShipping: true });
  const rows = [
    srow(31, { total: 150, totalReceived: 150, netReceived: 150, deliveryFee: 30, items: [item('digital'), ship] }),             // Worker #6 classifies it digital
    srow(32, { total: 150, totalReceived: 0, totalRefunded: 0, netReceived: 150 }),                                              // net disagrees with received
    srow(33, { total: 150, totalReceived: 150, totalRefunded: 50, netReceived: 150 }),                                           // refund not taken off
    srow(34, { total: 150, totalReceived: 100, totalRefunded: 120, netReceived: 0 }),                                            // refund larger than received
    srow(35, { total: 150, totalReceived: null, totalRefunded: 0, netReceived: 150 }),                                           // net without a received amount
    srow(36, { total: 60, totalReceived: 60, netReceived: 60, items: [item('digital'), item('digital')] }),                     // clean, two digital items
  ].map(r => ({ ...r, updatedAt: '2026-12-24T13:' + r.shopifyId + ':00Z' }));
  const res = await c.syncShopifyOrders(shopifyFetch(rows));
  assert.equal(res.invalid, 0, JSON.stringify(res)); assert.equal(res.added, 6);
  const d = id => byShopId(c, id);
  assert.equal(d(31).status, 'web-pending', 'digital + an item to ship is reviewed, not confirmed');
  assert.equal(d(31).deliveryFee, 30, 'its real delivery fee is kept');
  assert.ok(plain(d(31).shopifyReview).includes('mixed-items'));
  for (const id of [32, 33, 34, 35]) {
    assert.equal(d(id).status, 'web-pending', 'order ' + id + ' with amounts that disagree stays a draft');
    assert.equal(d(id).paid, 0, 'order ' + id + ': no paid amount is taken from figures that disagree');
  }
  assert.ok(plain(d(32).shopifyReview).includes('amount-mismatch'));
  assert.ok(plain(d(33).shopifyReview).includes('amount-mismatch'));
  assert.ok(plain(d(34).shopifyReview).includes('refund-exceeds-received'));
  assert.equal(d(36).status, 'confirmed'); assert.equal(d(36).paid, 60); assert.equal(d(36).deliveryFee, 0);
});
test('money: a malformed amount (not a number or null) still makes the row invalid', async () => {
  const { c } = setup();
  c.setWebSyncToken(RO);
  const res = await c.syncShopifyOrders(shopifyFetch([srow(21, { total: '150' }), srow(22, { netReceived: -5 }), srow(23)].map(r => ({ ...r, updatedAt: '2026-12-24T12:' + r.shopifyId + ':00Z' }))));
  assert.equal(res.invalid, 2); assert.equal(res.added, 1);
});
test('version is above 8.9.0 so it never clashes with the ideas change', () => {
  assert.match(source, /const APP_VERSION="8\.12\.13";/);
  assert.match(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8'), /const VERSION = "v79";/);
});
test('dedupe, tombstones and the since high-water mark', async () => {
  const store = new Map();
  const { c } = setup({ store });
  c.setWebSyncToken(RO);
  await c.syncShopifyOrders(shopifyFetch(ROWS));
  const cfg1 = c.shopifySyncConfig();
  assert.equal(cfg1.lastSince, '2026-12-24T10:07:00Z', 'since advances to the newest updatedAt');
  assert.ok(cfg1.refs.includes('5'), 'the cancelled order is tombstoned');
  const f2 = shopifyFetch(ROWS);
  const again = await c.syncShopifyOrders(f2);
  assert.equal(again.added, 0, 'a re-run imports nothing twice');
  assert.ok(f2.calls[0].url.includes('since='), 'the next sync sends the high-water mark');
  // Locally deleting the 3D draft tombstones it: it must never come back.
  c.pro.serviceDrafts = c.pro.serviceDrafts.filter(d => d.shopifyId !== '2');
  c.addShopifySyncRefs(['2']);
  const f3 = shopifyFetch(ROWS);
  const third = await c.syncShopifyOrders(f3);
  assert.equal(third.added, 0);
  assert.equal(byShopId(c, 2), undefined);
  // The deletion path in the shipped UI tombstones shopify orders too.
  const del = source.slice(source.indexOf('function openServiceDelete('), source.indexOf('function openServiceCancel('));
  assert.match(del, /gone\.shopifyId\)addShopifySyncRefs\(\[gone\.shopifyId\]\)/);
});

test('credential: shared session key, memory-only, never persisted anywhere', async () => {
  const { c, store, toasts, logs } = setup();
  const f0 = shopifyFetch(ROWS);
  const noKey = await c.syncShopifyOrders(f0);
  assert.deepEqual(plain({ ok: noKey.ok, reason: noKey.reason }), { ok: false, reason: 'unconfigured' });
  assert.equal(f0.calls.length, 0, 'no network call without the session key');
  c.setWebSyncToken(RO);
  assert.equal((await c.syncShopifyOrders(shopifyFetch(ROWS))).ok, true);
  const dump = [...store.values()].join('\n');
  assert.ok(!dump.includes(RO), 'the key is in no localStorage value');
  assert.ok(!JSON.stringify(c.pro).includes(RO), 'the key is in no order record');
  assert.ok(!JSON.stringify(c.collectShopifySyncBackup() || {}).includes(RO), 'the key is in no backup section');
  assert.ok(!toasts.join('\n').includes(RO) && !logs.join('\n').includes(RO), 'the key is in no toast or log');
  const cfg = JSON.parse(store.get('p3dcalc_shopifysync_v1:u1'));
  assert.ok(!('token' in cfg) && !('key' in cfg), 'the persisted shopify config carries no credential field');
});

test('wrong scope is treated as unauthorized and the key is forgotten', async () => {
  const { c } = setup();
  c.setWebSyncToken(RO);
  const res = await c.syncShopifyOrders(shopifyFetch(ROWS, { scope: 'inbox:read' }));
  assert.deepEqual(plain({ ok: res.ok, reason: res.reason }), { ok: false, reason: 'unauthorized' });
  assert.equal(c.webSyncHasToken(), false);
  assert.equal(c.pro.serviceDrafts.length, 0);
});

test('atomicity: a storage failure lands nothing and advances nothing', async () => {
  const { c, flags } = setup();
  c.setWebSyncToken(RO);
  flags.failSave = true;
  const res = await c.syncShopifyOrders(shopifyFetch(ROWS));
  assert.deepEqual(plain({ ok: res.ok, reason: res.reason }), { ok: false, reason: 'storage' });
  assert.equal(c.pro.serviceDrafts.length, 0);
  const cfg = c.shopifySyncConfig();
  assert.equal(cfg.refs.length, 0); assert.equal(cfg.lastSince, '');
  flags.failSave = false;
  const retry = await c.syncShopifyOrders(shopifyFetch(ROWS));
  assert.equal(retry.added, 5, 'the retry lands the whole batch exactly once');
});

test('backup carries shopify tombstones; a restore keeps deleted orders deleted', async () => {
  const store = new Map();
  const a = setup({ store });
  a.c.setWebSyncToken(RO);
  await a.c.syncShopifyOrders(shopifyFetch(ROWS));
  a.c.pro.serviceDrafts = a.c.pro.serviceDrafts.filter(d => d.shopifyId !== '2');
  a.c.addShopifySyncRefs(['2']);
  const section = a.c.collectShopifySyncBackup();
  assert.ok(section && section.users.u1.refs.includes('2'));
  const b = setup({ store: new Map() });
  // A real restore brings the surviving drafts back with the backup; the
  // merged tombstones must stop ONLY the locally deleted one returning.
  b.c.pro.serviceDrafts = plain(a.c.pro.serviceDrafts);
  b.c.mergeShopifySyncBackup(section);
  b.c.setWebSyncToken(RO);
  const res = await b.c.syncShopifyOrders(shopifyFetch(ROWS));
  assert.equal(byShopId(b.c, 2), undefined, 'the tombstoned order stays deleted after a restore');
  assert.equal(res.added, 0, 'restored drafts dedupe by their own shopifyId');
  assert.equal(b.c.pro.serviceDrafts.length, 4);
});

test('bundle scan: no hardcoded credential ships in the shopify slice', () => {
  const b0 = source.indexOf('/* BEGIN SHOPIFY ORDER SYNC */'), b1 = source.indexOf('/* END SHOPIFY ORDER SYNC */');
  const slice = source.slice(b0, b1);
  assert.ok(!/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/.test(slice), 'no literal Bearer <redacted> in the slice');
  assert.ok(!slice.includes(RO), 'no key value in the slice');
  assert.match(slice, /\/admin\/shopify-orders/, 'the slice targets the shopify sync route');
  assert.ok(!/method:\s*"(POST|PUT|DELETE|PATCH)"/.test(slice), 'the slice issues no write method');
});

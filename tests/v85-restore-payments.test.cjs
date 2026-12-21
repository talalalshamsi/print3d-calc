// V8.5.2 — backup restore keeps invoices and payments consistent
// (ChatGPT review note 2 on PR #37). Documents merge by id, but an order
// that already exists locally keeps its own paid — so a backup bringing
// active receipts for it must raise its paid to cover them (capped at the
// total), for print jobs and service orders, without ever duplicating on
// re-import. Same harness style as backup-restore.test.cjs.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const block = app.slice(app.indexOf("/* BEGIN BACKUP SAFETY HELPERS */"), app.indexOf('\n$("reset").onclick='));
assert.ok(block.includes("function applyImportedBackup"));

function setup() {
  const keys = ["set", "mats", "prn", "spl", "logo", "draft", "jobs", "log", "shop", "prod", "exp", "inv", "pro", "audit"];
  const elements = {};
  const values = new Map();
  const storage = { failKey: null, getItem: k => values.has(k) ? values.get(k) : null, setItem(k, v) { if (k === this.failKey) { this.failKey = null; throw new Error("simulated quota failure"); } values.set(k, v); }, removeItem: k => values.delete(k) };
  const state = {
    S: { emptyG: 250, cur: "AED" }, mats: [{ n: "PLA", d: 1.24, p: 100 }], printers: [{ id: "p", name: "Test" }], spools: [], logo: "", draft: { printer: "p", parts: [] },
    jobs: [{ id: "j1", name: "طلب موجود", st: "confirmed", date: "2026-12-19", paid: 0, R: { total: 200, totalCost: 50, cur: "AED", items: [] } }],
    log: [], shop: [], prods: [], exps: [], invs: [],
    pro: { users: [{ id: "u1", name: "المالك", role: "owner" }], cur: "u1", tasks: [], acc: [], serviceDrafts: [{ id: "s1", user: "u1", type: "gift", name: "خدمة موجودة", phone: "", due: "", price: 100, paid: 0, cost: 10, status: "confirmed", fields: [] }] },
    audit: [],
  };
  const events = [];
  const sandbox = { PRO: require("../pro.js"), storageBlocked: false, blockStorage() { sandbox.storageBlocked = true; }, ...JSON.parse(JSON.stringify(state)), SET_DEF: JSON.parse(JSON.stringify(state.S)), K: Object.fromEntries(keys.map(k => [k, k])), localStorage: storage, clone: x => JSON.parse(JSON.stringify(x)), num: (x, def = 0) => Number.isFinite(parseFloat(x)) && parseFloat(x) >= 0 ? parseFloat(x) : def, today: () => "2026-12-20", EXP_CATS: [], migrateJob: () => {}, esc: x => String(x).replace(/</g, "&lt;"), fillSettings() {}, fillTop() {}, renderParts() {}, recalc() {}, refreshAll() {}, toast: x => events.push(["toast", x]), closeSheet: () => {}, sheet: () => {}, $: (id) => elements[id] ?? (elements[id] = { addEventListener() {}, click() {} }) };
  vm.createContext(sandbox);
  vm.runInContext(block + "\nthis.apply=applyImportedBackup;this.reconciled=()=>lastImportReconciled;", sandbox);
  return { c: sandbox, storage };
}
const rcp = (id, extra) => ({ id, kind: "rcp", no: "RCP-" + id, t: "2026-12-19", ts: 5, name: "زبون", phone: "", method: "كاش", amt: 0, total: 0, paid: 0, cur: "AED", ...extra });
const fixture = invs => ({ app: "print3d-calc", v: 7, invs, jobs: [] });
const job = c => c.jobs.find(j => j.id === "j1");
const svc = c => c.pro.serviceDrafts.find(r => r.id === "s1");

test("restore raises an existing job's paid to cover merged active receipts", () => {
  const { c } = setup();
  c.apply(fixture([rcp("r1", { job: "j1", amt: 80, total: 200 })]));
  assert.equal(job(c).paid, 80);
  assert.equal(c.reconciled(), 1);
});

test("restore reconciles service-order payments the same way", () => {
  const { c } = setup();
  c.apply(fixture([rcp("r2", { svc: "s1", amt: 30, total: 100 })]));
  assert.equal(svc(c).paid, 30);
  assert.equal(c.reconciled(), 1);
});

test("re-importing the same backup neither duplicates documents nor double-counts payments", () => {
  const { c } = setup();
  const d = fixture([rcp("r1", { job: "j1", amt: 80, total: 200 }), rcp("r2", { svc: "s1", amt: 30, total: 100 })]);
  c.apply(d);
  assert.equal(job(c).paid, 80); assert.equal(svc(c).paid, 30); assert.equal(c.reconciled(), 2);
  c.apply(JSON.parse(JSON.stringify(d)));
  assert.equal(c.invs.length, 2);
  assert.equal(job(c).paid, 80); assert.equal(svc(c).paid, 30); assert.equal(c.reconciled(), 0);
});

test("over-total receipts carried by a backup are rejected atomically (ChatGPT guard supersedes the V8.5.2 silent cap)", () => {
  // ChatGPT's conflict guard (pushed on top of V8.5.3) rejects a backup whose
  // own receipts exceed the linked order's total, and the clone/rollback
  // design leaves every record untouched. Sara's V8.5.2 cap-and-continue
  // behaviour is superseded for backup-carried conflicts.
  const { c } = setup();
  assert.throws(() => c.apply(fixture([rcp("r9", { job: "j1", amt: 250, total: 200 })])), /تعارض سندات القبض/);
  assert.equal(c.invs.length, 0);
  assert.equal(job(c).paid, 0);
});

test("a pre-existing local over-total record never blocks an unrelated import (V8.5.4 guard scoping)", () => {
  const { c } = setup();
  job(c).paid = 250; // local drift the backup does not touch (e.g. total reduced after full payment)
  c.apply(fixture([rcp("r1", { svc: "s1", amt: 30, total: 100 })]));
  assert.equal(svc(c).paid, 30);
  // Adopted rule (ChatGPT @72a0fa20, owner-approved): an import never rewrites
  // payments of records the backup does not carry — reconciliation is scoped
  // to touched records, so this untouched local record is left exactly as it
  // was. (Supersedes the V8.5.4 assertion that reconciliation capped it to
  // its total; cf. "unrelated local payment remains untouched" in
  // v85-import-fx-conflicts.test.cjs and "a higher locally recorded paid is
  // never lowered by a restore" below.)
  assert.equal(job(c).paid, 250);
});

test("voided receipts in a backup never raise paid", () => {
  const { c } = setup();
  c.apply(fixture([rcp("r7", { job: "j1", amt: 80, total: 200, void: true })]));
  assert.equal(job(c).paid, 0);
  assert.equal(c.reconciled(), 0);
});

test("a higher locally recorded paid is never lowered by a restore", () => {
  const { c } = setup();
  job(c).paid = 150; // direct payments recorded locally beyond the receipts
  c.apply(fixture([rcp("r1", { job: "j1", amt: 80, total: 200 })]));
  assert.equal(job(c).paid, 150);
  assert.equal(c.reconciled(), 0);
});

/* ---------- backup ordering + repeat imports (owner acceptance j/k/l) ---------- */

test("(l) importing the same backup three times changes nothing after the first", () => {
  const { c } = setup();
  const d = fixture([rcp("r1", { job: "j1", amt: 80, total: 200 })]);
  c.apply(d);
  assert.equal(job(c).paid, 80); assert.equal(c.reconciled(), 1);
  c.apply(JSON.parse(JSON.stringify(d)));
  assert.equal(c.invs.length, 1); assert.equal(job(c).paid, 80); assert.equal(c.reconciled(), 0);
  c.apply(JSON.parse(JSON.stringify(d)));
  assert.equal(c.invs.length, 1); assert.equal(job(c).paid, 80); assert.equal(c.reconciled(), 0);
});

test("(j) an older backup never overwrites newer local data", () => {
  const { c } = setup();
  job(c).paid = 150; // newer local state: more paid than the old backup knows
  c.invs.push(rcp("r1", { job: "j1", amt: 100, total: 200, applied: 0, void: true })); // locally cancelled since
  const d = fixture([rcp("r1", { job: "j1", amt: 100, total: 200 })]); // the old backup still shows it active
  d.jobs = [{ id: "j1", name: "نسخة قديمة", st: "confirmed", date: "2026-12-18", paid: 80, R: { total: 200, totalCost: 50, cur: "AED", items: [] } }];
  c.apply(d);
  assert.equal(c.invs.length, 1);
  assert.equal(c.invs[0].void, true);   // the local cancellation is never resurrected by an older backup
  assert.equal(job(c).paid, 150);      // newer local paid is not lowered or replaced
  assert.equal(job(c).name, "طلب موجود"); // the local record itself stands
});

test("(k) a newer backup over older local data adds new records and adopts its cancellations", () => {
  const { c } = setup();
  job(c).paid = 100;
  c.invs.push(rcp("r1", { job: "j1", amt: 100, total: 200, applied: 100 }));
  const d = {
    app: "print3d-calc", v: 7,
    jobs: [{ id: "j2", name: "طلب جديد", st: "confirmed", date: "2026-12-20", paid: 0, R: { total: 300, totalCost: 60, cur: "AED", items: [] } }],
    invs: [rcp("r1", { job: "j1", amt: 100, total: 200, applied: 100, void: true }), rcp("r2", { job: "j2", amt: 120, total: 300 })],
  };
  c.apply(d);
  assert.equal(c.invs.find(x => x.id === "r1").void, true);  // cancellation adopted
  assert.equal(job(c).paid, 0);                              // and its payment backed out exactly
  const j2 = c.jobs.find(j => j.id === "j2");
  assert.ok(j2); assert.equal(j2.paid, 120);                 // new order added and reconciled to its receipt
});

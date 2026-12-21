// V8.5.3 — currency conversion at import + document-state conflicts on
// restore (ChatGPT review cases 1 and 3 on PR #37).
// Case 1: a backup made in a different currency must have its amounts
// CONVERTED into the shop currency at an explicit rate — never silently
// relabelled (the pre-fix behaviour), and never converted at a guessed
// rate: without a rate the restore is refused before anything changes.
// Case 3: when the local copy and the backup copy of a document disagree
// about the void state, the cancellation wins in both directions, the
// adopted cancellation backs its payment out exactly (paidDelta stored
// for a later un-void), and a new document whose number collides with an
// existing one is renumbered — numbers are never reused.
// Same harness style as v85-restore-payments.test.cjs.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const block = app.slice(app.indexOf("/* BEGIN BACKUP SAFETY HELPERS */"), app.indexOf('\n$("reset").onclick='));
assert.ok(block.includes("function applyImportedBackup") && block.includes("function backupCurOf"));

function setup() {
  const keys = ["set", "mats", "prn", "spl", "logo", "draft", "jobs", "log", "shop", "prod", "exp", "inv", "pro", "audit"];
  const elements = {};
  const values = new Map();
  const storage = { failKey: null, getItem: k => values.has(k) ? values.get(k) : null, setItem(k, v) { if (k === this.failKey) { this.failKey = null; throw new Error("simulated quota failure"); } values.set(k, v); }, removeItem: k => values.delete(k) };
  const state = {
    S: { emptyG: 250, cur: "AED" }, mats: [{ n: "PLA", d: 1.24, p: 100 }], printers: [{ id: "p", name: "Test" }], spools: [], logo: "", draft: { printer: "p", parts: [] },
    jobs: [{ id: "j1", name: "طلب موجود", st: "confirmed", date: "2026-12-19", paid: 100, R: { total: 200, totalCost: 50, cur: "AED", items: [] } }],
    log: [], shop: [], prods: [], exps: [],
    invs: [{ id: "r1", kind: "rcp", no: "RCP-0001", job: "j1", t: "2026-12-19", ts: 5, name: "زبون", phone: "", method: "كاش", amt: 100, applied: 100, total: 200, paid: 100, cur: "AED" }],
    pro: { users: [{ id: "u1", name: "المالك", role: "owner" }], cur: "u1", tasks: [], acc: [], serviceDrafts: [{ id: "s1", user: "u1", type: "gift", name: "خدمة موجودة", phone: "", due: "", price: 100, paid: 0, cost: 10, status: "confirmed", fields: [] }] },
    audit: [],
  };
  const events = [];
  const sandbox = { PRO: require("../pro.js"), storageBlocked: false, blockStorage() { sandbox.storageBlocked = true; }, ...JSON.parse(JSON.stringify(state)), SET_DEF: JSON.parse(JSON.stringify(state.S)), K: Object.fromEntries(keys.map(k => [k, k])), localStorage: storage, clone: x => JSON.parse(JSON.stringify(x)), num: (x, def = 0) => Number.isFinite(parseFloat(x)) && parseFloat(x) >= 0 ? parseFloat(x) : def, today: () => "2026-12-20", EXP_CATS: [], migrateJob: () => {}, isRecord: v => v !== null && typeof v === "object" && !Array.isArray(v), esc: x => String(x).replace(/</g, "&lt;"), fillSettings() {}, fillTop() {}, renderParts() {}, recalc() {}, refreshAll() {}, toast: x => events.push(["toast", x]), closeSheet: () => {}, sheet: () => {}, $: (id) => elements[id] ?? (elements[id] = { addEventListener() {}, click() {} }) };
  vm.createContext(sandbox);
  vm.runInContext(block + "\nthis.apply=applyImportedBackup;this.bcur=backupCurOf;this.conflicts=()=>lastImportDocConflicts;this.reconciled=()=>lastImportReconciled;", sandbox);
  return { c: sandbox, storage };
}
const job = c => c.jobs.find(j => j.id === "j1");
const svc = c => c.pro.serviceDrafts.find(r => r.id === "s1");
const doc = (c, id) => c.invs.find(d => d.id === id);

/* ---------- case 1: currency conversion at import ---------- */

test("backupCurOf reads the currency from settings, then documents, then orders", () => {
  const { c } = setup();
  assert.equal(c.bcur({ v: 7, S: { cur: "SAR" } }), "SAR");
  assert.equal(c.bcur({ v: 3, settings: { cur: "KWD" } }), "KWD");
  assert.equal(c.bcur({ v: 7, invs: [{ cur: "USD" }] }), "USD");
  assert.equal(c.bcur({ v: 7, jobs: [{ R: { cur: "EUR" } }] }), "EUR");
  assert.equal(c.bcur({ v: 7 }), "");
});

test("foreign-currency backup without a rate is refused before anything changes", () => {
  const { c } = setup();
  const before = JSON.stringify({ jobs: c.jobs, invs: c.invs, exps: c.exps, S: c.S });
  const d = { app: "print3d-calc", v: 7, S: { cur: "SAR", emptyG: 250 }, invs: [], exps: [{ id: "e9", t: "2026-12-19", ts: 1, title: "مصروف", amt: 10, cur: "SAR" }] };
  assert.throws(() => c.apply(d), /سعر التحويل/);
  assert.throws(() => c.apply(d, 0), /سعر التحويل/);
  assert.equal(JSON.stringify({ jobs: c.jobs, invs: c.invs, exps: c.exps, S: c.S }), before);
});

test("with a rate, incoming amounts are converted into the shop currency — local records untouched", () => {
  const { c } = setup();
  const d = {
    app: "print3d-calc", v: 7, S: { cur: "SAR", emptyG: 250 },
    jobs: [{ id: "j9", name: "طلب أجنبي", st: "confirmed", date: "2026-12-19", paid: 50, R: { total: 400, totalCost: 100, cur: "SAR", items: [] } }],
    invs: [{ id: "r9", kind: "rcp", no: "RCP-0009", svc: "s1", t: "2026-12-19", ts: 6, name: "زبون", phone: "", method: "كاش", amt: 40, applied: 40, total: 100, paid: 40, cur: "SAR" }],
    exps: [{ id: "e9", t: "2026-12-19", ts: 1, title: "مصروف أجنبي", amt: 10, cur: "SAR" }],
    pro: { serviceDrafts: [{ id: "s9", user: "u1", type: "gift", name: "خدمة أجنبية", phone: "", due: "", price: 300, paid: 60, cost: 100, status: "confirmed", fields: [] }] },
  };
  c.apply(d, 0.5);
  const j9 = c.jobs.find(j => j.id === "j9");
  assert.equal(j9.R.total, 200); assert.equal(j9.R.totalCost, 50); assert.equal(j9.paid, 25);
  assert.equal(doc(c, "r9").amt, 20); assert.equal(doc(c, "r9").cur, "AED");
  assert.equal(c.exps.find(e => e.id === "e9").amt, 5);
  const s9 = c.pro.serviceDrafts.find(r => r.id === "s9");
  assert.equal(s9.price, 150); assert.equal(s9.paid, 30); assert.equal(s9.cost, 50);
  // converted receipt reconciles the local service order in shop currency
  assert.equal(svc(c).paid, 20);
  // the shop keeps its own currency; pre-existing local data is NOT converted
  assert.equal(c.S.cur, "AED");
  assert.equal(job(c).paid, 100); assert.equal(job(c).R.total, 200); assert.equal(doc(c, "r1").amt, 100);
});

test("FX conversion keeps signed adjustments, converts string amounts, and never writes NaN (V8.5.4)", () => {
  const { c } = setup();
  const d = {
    app: "print3d-calc", v: 7, S: { cur: "SAR", emptyG: 250 },
    jobs: [{ id: "j9", name: "طلب أجنبي", st: "confirmed", date: "2026-12-19", paid: 0, R: { total: 400, totalCost: 100, cur: "SAR", items: [], adj: [["خصم", -40]] } }],
    invs: [{ id: "r9", kind: "rcp", no: "RCP-0009", svc: "s1", t: "2026-12-19", ts: 6, name: "زبون", phone: "", method: "كاش", amt: "40", applied: 40, total: 100, paid: 40, sub: "—", cur: "SAR", adj: [{ amt: -20 }] }],
  };
  c.apply(d, 0.5);
  const j9 = c.jobs.find(j => j.id === "j9");
  assert.equal(j9.R.adj[0][1], -20);          // signed adjustment survives conversion, halved
  assert.equal(doc(c, "r9").amt, 20);         // string amount converts numerically
  assert.equal(doc(c, "r9").adj[0].amt, -10); // document adjustment keeps its sign
  assert.equal(doc(c, "r9").sub, 0);          // non-numeric input converts to 0, never NaN
});

test("«AED» and «درهم» are one currency: a label variant needs no rate and converts nothing", () => {
  const { c } = setup();
  c.S.cur = "درهم";   // the app's shipped default spelling
  const d = { app: "print3d-calc", v: 7, S: { cur: "AED", emptyG: 250 }, invs: [], exps: [{ id: "e7", t: "2026-12-19", ts: 1, title: "مصروف", amt: 33, cur: "AED" }] };
  c.apply(d);   // must not throw
  assert.equal(c.exps.find(e => e.id === "e7").amt, 33);
});

test("same-currency backup needs no rate and converts nothing", () => {
  const { c } = setup();
  const d = { app: "print3d-calc", v: 7, S: { cur: "AED", emptyG: 250 }, invs: [], exps: [{ id: "e8", t: "2026-12-19", ts: 1, title: "مصروف", amt: 33, cur: "AED" }] };
  c.apply(d);
  assert.equal(c.exps.find(e => e.id === "e8").amt, 33);
  assert.equal(c.S.cur, "AED");
});

/* ---------- case 3: document-state conflicts on restore ---------- */

test("backup voiding a locally active receipt: cancellation adopted, paid backed out exactly, idempotent", () => {
  const { c } = setup();
  const d = { app: "print3d-calc", v: 7, invs: [{ ...doc(c, "r1"), void: true, hist: [{ t: 9, by: "المالك", text: "إلغاء المستند" }] }] };
  c.apply(d);
  assert.equal(doc(c, "r1").void, true);
  assert.equal(job(c).paid, 0);
  assert.equal(doc(c, "r1").paidDelta, 100);   // stored for an exact un-void later
  assert.ok(doc(c, "r1").hist.some(h => h.text.includes("اعتُمد إلغاء المستند من النسخة الاحتياطية")));
  assert.equal(c.conflicts(), 1);
  c.apply(JSON.parse(JSON.stringify(d)));      // re-import: nothing changes again
  assert.equal(doc(c, "r1").void, true);
  assert.equal(job(c).paid, 0);
  assert.equal(c.invs.length, 1);
});

test("local void beats a backup that still has the receipt active — never silently resurrected", () => {
  const { c } = setup();
  const r1 = doc(c, "r1"); r1.void = true; r1.paidDelta = 100; job(c).paid = 0;
  const d = { app: "print3d-calc", v: 7, invs: [{ id: "r1", kind: "rcp", no: "RCP-0001", job: "j1", t: "2026-12-19", ts: 5, name: "زبون", phone: "", method: "كاش", amt: 100, applied: 100, total: 200, paid: 100, cur: "AED" }] };
  c.apply(d);
  assert.equal(doc(c, "r1").void, true);
  assert.equal(job(c).paid, 0);
  assert.equal(c.conflicts(), 0);
});

test("adopting an invoice's cancellation never touches the order's paid", () => {
  const { c } = setup();
  c.invs.push({ id: "i1", kind: "inv", no: "INV-0001", job: "j1", t: "2026-12-19", ts: 4, name: "زبون", phone: "", lines: [], adj: [], total: 200, vatPct: 0, vat: 0, sub: 200, paid: 100, cur: "AED" });
  const d = { app: "print3d-calc", v: 7, invs: [{ ...JSON.parse(JSON.stringify(c.invs.find(x => x.id === "i1"))), void: true }] };
  c.apply(d);
  assert.equal(doc(c, "i1").void, true);
  assert.equal(job(c).paid, 100);
  assert.equal(c.conflicts(), 1);
});

test("adopted cancellation on a service receipt backs the service record's paid out", () => {
  const { c } = setup();
  svc(c).paid = 30;
  c.invs.push({ id: "rs1", kind: "rcp", no: "RCP-0002", svc: "s1", t: "2026-12-19", ts: 5, name: "زبون", phone: "", method: "كاش", amt: 30, applied: 30, total: 100, paid: 30, cur: "AED" });
  const d = { app: "print3d-calc", v: 7, invs: [{ ...JSON.parse(JSON.stringify(c.invs.find(x => x.id === "rs1"))), void: true }] };
  c.apply(d);
  assert.equal(doc(c, "rs1").void, true);
  assert.equal(svc(c).paid, 0);
  assert.equal(doc(c, "rs1").paidDelta, 30);
});

test("a new document whose number collides with an existing one is renumbered, never duplicated", () => {
  const { c } = setup();
  const d = { app: "print3d-calc", v: 7, invs: [{ id: "rX", kind: "rcp", no: "RCP-0001", job: "j1", t: "2026-12-19", ts: 7, name: "زبون آخر", phone: "", method: "كاش", amt: 10, applied: 10, total: 200, paid: 110, cur: "AED" }] };
  c.apply(d);
  assert.equal(c.invs.length, 2);
  const nums = c.invs.filter(x => x.kind === "rcp").map(x => x.no).sort();
  assert.deepEqual(nums, ["RCP-0001", "RCP-0002"]);
  assert.equal(doc(c, "rX").no, "RCP-0002");
  assert.ok(doc(c, "rX").hist.some(h => h.text.includes("أعيد ترقيمها عند الاستيراد")));
  assert.equal(c.conflicts(), 1);
  // the merged active receipt still reconciles: paid covers both receipts
  assert.equal(job(c).paid, 110);
});


test("over-total merged receipts are rejected atomically",()=>{
 const {c}=setup();const before=JSON.stringify([c.jobs,c.invs,c.pro,c.S]);
 const d={app:"print3d-calc",v:7,invs:[{...doc(c,"r1"),id:"r2",no:"RCP-0002",amt:150,applied:150}]};
 assert.throws(()=>c.apply(d),/تعارض سندات القبض/);assert.equal(JSON.stringify([c.jobs,c.invs,c.pro,c.S]),before);
});

test("mixed currency backup rejected even with explicit rate",()=>{
 const {c}=setup();const before=JSON.stringify([c.S,c.jobs,c.invs,c.exps,c.pro]);
 const d={app:"print3d-calc",v:7,S:{cur:"SAR",emptyG:250},exps:[{id:"e9",title:"expense",amt:10,cur:"USD"}]};
 assert.throws(()=>c.apply(d,0.5),/عملات مختلطة/);
 assert.equal(JSON.stringify([c.S,c.jobs,c.invs,c.exps,c.pro]),before);
});
test("unrelated local payment remains untouched on expense-only import",()=>{
 const {c}=setup();job(c).paid=250;svc(c).paid=150;
 c.apply({app:"print3d-calc",v:7,exps:[{id:"e9",title:"expense",amt:10,cur:"AED"}]});
 assert.equal(job(c).paid,250);assert.equal(svc(c).paid,150);
});

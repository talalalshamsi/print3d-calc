// V8.5.1 — invoices & receipt vouchers for service orders, and the unified
// finance report. Slices the real invoices block out of app.js (same harness
// style as the other v85 suites) and drives PRO.reportAll from pro.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const PRO = require("../pro.js");

const source = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const start = source.indexOf("const saveInvs=");
const end = source.indexOf("function docText", start);
assert.ok(start >= 0 && end > start, "invoices block found");

function setup({ failOn = null, vat = 0 } = {}) {
  let seq = 0;
  const persisted = [];
  const sandbox = {
    invs: [],
    jobs: [],
    pro: { cur: "u1", serviceDrafts: [
      { id: "svc1", user: "u1", type: "event", name: "خدمة مؤكدة", phone: "0501234567", due: "2026-12-30", price: 200, paid: 50, cost: 80, status: "confirmed", confirmedAt: Date.UTC(2026, 11, 19), fields: [{ label: "نوع المناسبة", value: "زفاف" }] },
      { id: "svc2", user: "u1", type: "invite", name: "مسودة", phone: "", due: "", price: 100, paid: 0, cost: 10, status: "quoted", fields: [] },
      { id: "svc3", user: "u2", type: "gift", name: "مالك آخر", phone: "", due: "", price: 90, paid: 0, cost: 5, status: "confirmed", fields: [] },
    ] },
    S: { vat, invPrefix: "", trn: "123456789", cur: "AED" },
    K: { inv: "inv", pro: "pro", jobs: "jobs" },
    storageBlocked: false,
    clone: x => JSON.parse(JSON.stringify(x)),
    uid: () => "id" + (++seq),
    today: () => "2026-12-19",
    num: (v, def = 0) => { const x = parseFloat(v); return isFinite(x) && x >= 0 ? x : def; },
    writeLS() {},
    persistEntries(entries) { if (failOn && entries.some(([k]) => k === failOn)) throw new Error("storage"); persisted.push(entries.map(([k]) => k)); },
  };
  vm.createContext(sandbox);
  vm.runInContext(source.slice(start, end) + "\nthis.svcRestOf=svcRestOf;this.svcRcpSum=svcRcpSum;", sandbox);
  return { c: sandbox, persisted };
}
const rec = (c, id = "svc1") => c.pro.serviceDrafts.find(x => x.id === id);

test("service invoice issues once, carries VAT split and the paid snapshot", () => {
  const { c } = setup({ vat: 5 });
  const d = c.issueSvcInv(rec(c));
  assert.equal(d.kind, "inv"); assert.equal(d.svc, "svc1"); assert.equal(d.no, "INV-0001");
  assert.equal(d.total, 200); assert.equal(d.vat, 9.52); assert.equal(d.sub, 190.48); assert.equal(d.paid, 50);
  assert.match(d.lines[0].d, /تنسيق مناسبات/); assert.match(d.lines[0].d, /زفاف/);
  const again = c.issueSvcInv(rec(c));
  assert.equal(again.id, d.id); assert.equal(c.invs.length, 1);
});

test("service invoice is refused for unconfirmed or foreign-owned records", () => {
  const { c } = setup();
  assert.throws(() => c.issueSvcInv(rec(c, "svc2"))); // quoted, not confirmed
  assert.throws(() => c.issueSvcInv(rec(c, "svc3"))); // owned by u2, current user u1
  assert.equal(c.invs.length, 0);
});

test("deposit receipt classifies as عربون, updates paid once, remainder tracks", () => {
  const { c } = setup();
  const r = rec(c); // price 200, paid 50 with no receipts yet
  const d1 = c.issueSvcRcp(r, 50, "كاش"); // records the already-paid deposit
  assert.equal(d1.for, "عربون"); assert.equal(d1.no, "RCP-0001"); assert.equal(r.paid, 50); // not doubled
  const d2 = c.issueSvcRcp(r, 100, "تحويل بنكي");
  assert.equal(d2.for, "دفعة"); assert.equal(r.paid, 150);
  assert.equal(c.svcRestOf(r), 50); assert.equal(c.svcRcpSum(r), 150);
  const d3 = c.issueSvcRcp(r, 50, "بطاقة");
  assert.equal(d3.for, "سداد الباقي"); assert.equal(r.paid, 200); assert.equal(c.svcRestOf(r), 0);
});

test("receipt above the remaining balance is rejected and changes nothing", () => {
  const { c } = setup();
  const r = rec(c);
  c.issueSvcRcp(r, 50, "كاش");
  assert.throws(() => c.issueSvcRcp(r, 151, "كاش"));
  assert.throws(() => c.issueSvcRcp(r, 0, "كاش"));
  assert.throws(() => c.issueSvcRcp(r, -5, "كاش"));
  assert.equal(r.paid, 50); assert.equal(c.invs.filter(d => d.kind === "rcp").length, 1);
});

test("storage failure rolls back both the receipt and the record payment", () => {
  const { c } = setup({ failOn: "pro" });
  const r = rec(c);
  assert.throws(() => c.issueSvcRcp(r, 50, "كاش"));
  assert.equal(r.paid, 50); assert.equal(c.invs.length, 0);
});

test("voided receipt stops counting toward the received sum", () => {
  const { c } = setup();
  const r = rec(c);
  const d = c.issueSvcRcp(r, 50, "كاش");
  d.void = true;
  assert.equal(c.svcRcpSum(r), 0);
  // the slot frees up: the same amount can be receipted again
  const d2 = c.issueSvcRcp(r, 50, "كاش");
  assert.equal(d2.no, "RCP-0002"); // numbers are never reused
});

test("reportAll unifies print jobs and services without double counting", () => {
  const jobs = [{ st: "done", date: "2026-12-10", R: { total: 300, totalCost: 120, cur: "AED", items: [{ name: "A", q: 1 }] }, paid: 300 }];
  const services = [
    { date: "2026-12-11", total: 200, cost: 110, paid: 150, cur: "AED" },  // direct 80 + stock 30 already merged by caller
    { date: "2026-11-01", total: 999, cost: 1, paid: 999, cur: "AED" },    // outside the period
    { date: "2026-12-12", total: 50, cost: 0, paid: 0, cur: "USD" },       // other currency excluded
  ];
  const R = PRO.reportAll(jobs, services, [{ t: "2026-12-05", amt: 20, cur: "AED" }], "2026-12-01", "2026-12-31", "AED");
  assert.equal(R.print.revenue, 300); assert.equal(R.services.revenue, 200); assert.equal(R.revenue, 500);
  assert.equal(R.cost, 230); assert.equal(R.expenses, 20); assert.equal(R.netProfit, 250);
  assert.equal(R.received, 450); assert.equal(R.receivable, 50); assert.equal(R.orders, 2);
  const base = PRO.report(jobs, [], "2026-12-01", "2026-12-31", "AED");
  assert.equal(base.revenue, 300); // the original report is untouched
});

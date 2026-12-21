// V8.5.2 — receipt void / undo accounting (ChatGPT review note 1 on PR #37).
// Voiding a receipt must move the linked order's paid back by exactly what
// the receipt applied, and undoing the void must restore exactly that
// amount — for print jobs and service orders. Slices the real invoices
// block out of app.js, same harness style as v85-service-invoices.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const start = source.indexOf("const saveInvs=");
const end = source.indexOf("function docText", start);
assert.ok(start >= 0 && end > start, "invoices block found");

function setup() {
  let seq = 0;
  const sandbox = {
    invs: [],
    jobs: [{ id: "j1", name: "طلب طباعة", phone: "", st: "confirmed", date: "2026-12-19", paid: 0, d: { paid: "" }, R: { total: 200, totalCost: 80, cur: "AED", items: [{ name: "قطعة", mat: "PLA", q: 1, w: 10, h: 1 }], adj: [] } }],
    draft: { editId: null, paid: "" },
    pro: { cur: "u1", serviceDrafts: [
      { id: "svc1", user: "u1", type: "gift", name: "خدمة", phone: "", due: "", price: 200, paid: 0, cost: 80, status: "confirmed", fields: [] },
    ] },
    S: { vat: 0, invPrefix: "", trn: "", cur: "AED" },
    K: { inv: "inv", pro: "pro", jobs: "jobs", draft: "draft" },
    storageBlocked: false,
    clone: x => JSON.parse(JSON.stringify(x)),
    uid: () => "id" + (++seq),
    today: () => "2026-12-19",
    num: (v, def = 0) => { const x = parseFloat(v); return isFinite(x) && x >= 0 ? x : def; },
    writeLS() {},
    persistEntries() {},
  };
  vm.createContext(sandbox);
  vm.runInContext(source.slice(start, end) + "\nthis.issueRcp=issueRcp;this.issueSvcRcp=issueSvcRcp;this.rcpApplied=rcpApplied;this.shiftLinkedPaid=shiftLinkedPaid;this.rcpSum=rcpSum;this.svcRcpSum=svcRcpSum;", sandbox);
  return sandbox;
}
// Mirror of the onDocClick void/undo arithmetic (the handler itself is DOM code).
function voidDoc(c, d) { const moved = c.shiftLinkedPaid(d, -c.rcpApplied(d)); if (moved != null) d.paidDelta = -moved; d.void = true; }
function undoDoc(c, d) { const back = d.paidDelta != null ? d.paidDelta : c.rcpApplied(d); delete d.paidDelta; c.shiftLinkedPaid(d, back); d.void = false; }
const job = c => c.jobs[0];
const svc = c => c.pro.serviceDrafts[0];

test("job: receipt raises paid, void lowers it back, undo restores it exactly", () => {
  const c = setup();
  const d = c.issueRcp(job(c), 100, "كاش");
  assert.equal(job(c).paid, 100); assert.equal(d.applied, 100);
  voidDoc(c, d);
  assert.equal(job(c).paid, 0); assert.equal(c.rcpSum(job(c)), 0);
  undoDoc(c, d);
  assert.equal(job(c).paid, 100); assert.equal(d.paidDelta, undefined);
});

test("job: a receipt documenting an already-paid deposit applies 0 — voiding it never erases the direct payment", () => {
  const c = setup();
  job(c).paid = 50; // deposit recorded directly on the order, no receipt yet
  const d = c.issueRcp(job(c), 50, "كاش");
  assert.equal(d.applied, 0); assert.equal(job(c).paid, 50);
  voidDoc(c, d);
  assert.equal(job(c).paid, 50);
  undoDoc(c, d);
  assert.equal(job(c).paid, 50);
});

test("job: legacy receipt without an applied field falls back to its amount, both directions", () => {
  const c = setup();
  job(c).paid = 80;
  const legacy = { id: "old1", kind: "rcp", no: "RCP-0009", job: "j1", amt: 80, t: "2026-12-01", ts: 1, name: "x", total: 200, paid: 80, cur: "AED" };
  c.invs.push(legacy);
  assert.equal(c.rcpApplied(legacy), 80);
  voidDoc(c, legacy);
  assert.equal(job(c).paid, 0);
  undoDoc(c, legacy);
  assert.equal(job(c).paid, 80);
});

test("job: void stores the amount actually moved (clamped), so undo is the exact inverse", () => {
  const c = setup();
  job(c).paid = 30; // paid was later adjusted below the receipt's amount
  const legacy = { id: "old2", kind: "rcp", no: "RCP-0010", job: "j1", amt: 80, t: "2026-12-01", ts: 1, name: "x", total: 200, paid: 80, cur: "AED" };
  c.invs.push(legacy);
  voidDoc(c, legacy);
  assert.equal(job(c).paid, 0); assert.equal(legacy.paidDelta, 30);
  undoDoc(c, legacy);
  assert.equal(job(c).paid, 30); // not 80: undo restores what void actually moved
});

test("paid never leaves [0, total] in either direction", () => {
  const c = setup();
  const d = c.issueRcp(job(c), 200, "كاش");
  assert.equal(job(c).paid, 200);
  job(c).paid = 195;
  undoDoc(c, d); // d was never voided here; simulate a stray undo delta
  assert.ok(job(c).paid <= 200);
  voidDoc(c, d); voidDoc(c, d);
  assert.ok(job(c).paid >= 0);
});

test("service: receipt void and undo move the record's paid both directions", () => {
  const c = setup();
  const d = c.issueSvcRcp(svc(c), 50, "كاش");
  assert.equal(svc(c).paid, 50); assert.equal(d.applied, 50);
  voidDoc(c, d);
  assert.equal(svc(c).paid, 0); assert.equal(c.svcRcpSum(svc(c)), 0);
  undoDoc(c, d);
  assert.equal(svc(c).paid, 50);
});

test("service: deposit-documenting receipt applies 0 there too", () => {
  const c = setup();
  svc(c).paid = 50;
  const d = c.issueSvcRcp(svc(c), 50, "تحويل بنكي");
  assert.equal(d.applied, 0);
  voidDoc(c, d);
  assert.equal(svc(c).paid, 50);
});

test("invoices never move paid: the helpers ignore non-receipt documents", () => {
  const c = setup();
  job(c).paid = 70;
  const inv = { id: "i1", kind: "inv", no: "INV-0001", job: "j1", amt: 200, total: 200, cur: "AED" };
  assert.equal(c.rcpApplied(inv), 0);
  assert.equal(c.shiftLinkedPaid(inv, -50), null);
  assert.equal(job(c).paid, 70);
});

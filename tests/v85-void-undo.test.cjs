// V8.5.3 — persistent undo of a document void (ChatGPT review case 2 on
// PR #37: «التراجع بعد إلغاء سند القبض»). Before this fix the only way back
// from a void was the transient toast callback; once it expired — or the
// app reloaded — a voided receipt stayed void forever even though the
// paidDelta needed for the exact inverse remains stored on the document.
// voidDocument/unvoidDocument are now the single shared implementation
// behind the void button, the toast undo and the ledger's «استعادة»
// action, and these tests exercise the REAL functions sliced out of
// app.js (not a mirror).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const start = source.indexOf("const saveInvs=");
const end = source.indexOf("function docText", start);
assert.ok(start >= 0 && end > start, "invoices block found");
const block = source.slice(start, end);
assert.ok(block.includes("function voidDocument") && block.includes("function unvoidDocument"), "shared void/unvoid functions found");

function setup(persistEntries) {
  let seq = 0;
  const sandbox = {
    invs: [],
    jobs: [{ id: "j1", name: "طلب طباعة", phone: "", st: "confirmed", date: "2026-12-19", paid: 0, d: { paid: "" }, R: { total: 200, totalCost: 80, cur: "AED", items: [{ name: "قطعة", mat: "PLA", q: 1, w: 10, h: 1 }], adj: [] } }],
    draft: { editId: null, paid: "" },
    pro: { cur: "u1", serviceDrafts: [
      { id: "svc1", user: "u1", type: "gift", name: "خدمة", phone: "", due: "", price: 200, paid: 0, cost: 80, status: "confirmed", fields: [] },
    ] },
    audit: [],
    S: { vat: 0, invPrefix: "", trn: "", cur: "AED" },
    K: { inv: "inv", pro: "pro", jobs: "jobs", draft: "draft", audit: "audit" },
    storageBlocked: false,
    clone: x => JSON.parse(JSON.stringify(x)),
    uid: () => "id" + (++seq),
    today: () => "2026-12-19",
    num: (v, def = 0) => { const x = parseFloat(v); return isFinite(x) && x >= 0 ? x : def; },
    writeLS() {},
    persistEntries: persistEntries || function () {},
    curUser: () => ({ name: "المالك" }),
    curRole: () => "owner",
  };
  vm.createContext(sandbox);
  vm.runInContext(block + "\nthis.issueRcp=issueRcp;this.issueSvcRcp=issueSvcRcp;this.issueInv=issueInv;this.voidDocument=voidDocument;this.unvoidDocument=unvoidDocument;", sandbox);
  return sandbox;
}
const job = c => c.jobs[0];
const svc = c => c.pro.serviceDrafts[0];

test("job receipt: void then un-void restores paid exactly, with history and audit on both steps", () => {
  const c = setup();
  const d = c.issueRcp(job(c), 100, "كاش");
  assert.equal(job(c).paid, 100);
  assert.equal(c.voidDocument(d), true);
  assert.equal(d.void, true); assert.equal(job(c).paid, 0); assert.equal(d.paidDelta, 100);
  assert.ok(d.hist.some(h => h.text === "إلغاء المستند"));
  assert.ok(c.audit.some(a => a.text.includes("إلغاء المستند")));
  assert.equal(c.unvoidDocument(d), true);
  assert.equal(d.void, false); assert.equal(job(c).paid, 100); assert.equal(d.paidDelta, undefined);
  assert.ok(d.hist.some(h => h.text === "تراجع عن الإلغاء"));
  assert.ok(c.audit.some(a => a.text.includes("تراجع عن الإلغاء")));
});

test("undo survives a reload: the voided state is re-read from storage and un-voided there", () => {
  const c1 = setup();
  const d = c1.issueRcp(job(c1), 100, "كاش");
  c1.voidDocument(d);
  // simulate persistence + a fresh app start: only serialized state crosses
  const saved = JSON.parse(JSON.stringify({ invs: c1.invs, jobs: c1.jobs, pro: c1.pro, audit: c1.audit }));
  const c2 = setup();
  c2.invs = saved.invs; c2.jobs = saved.jobs; c2.pro = saved.pro; c2.audit = saved.audit;
  const live = c2.invs.find(x => x.id === d.id);
  assert.equal(live.void, true); assert.equal(job(c2).paid, 0);
  assert.equal(c2.unvoidDocument(live), true);
  assert.equal(live.void, false); assert.equal(job(c2).paid, 100);
});

test("service receipt: void and un-void move the service record's paid both ways", () => {
  const c = setup();
  const d = c.issueSvcRcp(svc(c), 50, "كاش");
  assert.equal(svc(c).paid, 50);
  assert.equal(c.voidDocument(d), true);
  assert.equal(svc(c).paid, 0); assert.equal(d.paidDelta, 50);
  assert.equal(c.unvoidDocument(d), true);
  assert.equal(svc(c).paid, 50);
});

test("invoice void/un-void never touches the linked order's paid", () => {
  const c = setup();
  job(c).paid = 30;
  const inv = c.issueInv(job(c));
  assert.equal(c.voidDocument(inv), true);
  assert.equal(job(c).paid, 30);
  assert.equal(c.unvoidDocument(inv), true);
  assert.equal(job(c).paid, 30);
});

test("guards: voiding an already-void document and un-voiding an active one are no-ops", () => {
  const c = setup();
  const d = c.issueRcp(job(c), 100, "كاش");
  assert.equal(c.unvoidDocument(d), false);
  assert.equal(c.voidDocument(d), true);
  assert.equal(c.voidDocument(d), false);
  assert.equal(job(c).paid, 0);   // not shifted twice
  assert.equal(c.unvoidDocument(d), true);
  assert.equal(job(c).paid, 100); // restored exactly once
});

test("legacy voided receipt without paidDelta un-voids by its applied/amount fallback", () => {
  const c = setup();
  const legacy = { id: "old1", kind: "rcp", no: "RCP-0009", job: "j1", amt: 80, applied: 80, t: "2026-12-01", ts: 1, name: "x", total: 200, paid: 80, cur: "AED", void: true };
  c.invs.push(legacy);
  assert.equal(c.unvoidDocument(legacy), true);
  assert.equal(job(c).paid, 80);
});

test("a receipt documenting an already-paid deposit applies 0 — void and un-void both leave paid alone", () => {
  const c = setup();
  job(c).paid = 50;
  const d = c.issueRcp(job(c), 50, "كاش");
  assert.equal(d.applied, 0);
  assert.equal(c.voidDocument(d), true);
  assert.equal(job(c).paid, 50); assert.equal(d.paidDelta == null, true);   // nothing moved, nothing stored to restore
  assert.equal(c.unvoidDocument(d), true);
  assert.equal(job(c).paid, 50);
});

test("storage failure during void or un-void rolls everything back and reports false", () => {
  const boom = () => { throw new Error("simulated quota failure"); };
  const c = setup(boom);
  c.invs.push({ id: "r1", kind: "rcp", no: "RCP-0001", job: "j1", amt: 100, applied: 100, t: "2026-12-19", ts: 1, name: "x", total: 200, paid: 100, cur: "AED" });
  job(c).paid = 100;
  assert.equal(c.voidDocument(c.invs[0]), false);
  // the rollback swaps in the pristine snapshot: assert on stored state
  assert.equal(c.invs[0].void, undefined); assert.equal(job(c).paid, 100); assert.equal(c.audit.length, 0);
  const live = c.invs[0]; live.void = true; live.paidDelta = 100; job(c).paid = 0;
  assert.equal(c.unvoidDocument(live), false);
  assert.equal(c.invs[0].void, true); assert.equal(c.invs[0].paidDelta, 100); assert.equal(job(c).paid, 0);
});


test("replacement receipt blocks restoration of the cancelled receipt",()=>{
 const c=setup();const j=job(c);const d=c.issueRcp(j,200,"cash");assert.equal(c.voidDocument(d),true);
 c.issueRcp(j,200,"cash");const before=JSON.stringify([c.invs,c.jobs,c.audit]);assert.equal(c.unvoidDocument(d),false);assert.equal(JSON.stringify([c.invs,c.jobs,c.audit]),before);
});
test("role change blocks both cancellation and restoration",()=>{
 const c=setup();const d=c.issueSvcRcp(svc(c),100,"cash");assert.equal(c.voidDocument(d),true);
 c.curRole=()=>"orders";assert.equal(c.unvoidDocument(d),false);assert.equal(svc(c).paid,0);
 c.curRole=()=>"owner";assert.equal(c.unvoidDocument(d),true);c.curRole=()=>"orders";assert.equal(c.voidDocument(d),false);
});

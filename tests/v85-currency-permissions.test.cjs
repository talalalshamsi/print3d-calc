// V8.5.2 — currency unification (note 4) and the financial-document
// permission audit (note 5) on PR #37.
// Currency: every order is normalised to the shop currency by migrateJob
// (the single path used at load and at import), the service summary no
// longer hardcodes a currency, and a restore stamps documents/expenses
// with the shop currency.
// Permissions: the PRO.canDo matrix for issuing / viewing / cancelling
// financial documents, plus wiring assertions that every app.js entry
// point actually checks it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const P = require("../pro.js");

const appSrc = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");

/* ---------- currency ---------- */
function loadMigrateJob() {
  const start = appSrc.indexOf("function migrateJob(j){");
  const end = appSrc.indexOf("\n}\n", start);
  assert.ok(start >= 0 && end > start, "migrateJob found");
  const sandbox = { S: { cur: "درهم" }, mats: [{ n: "PLA", d: 1.24, p: 100 }], uid: () => "x1" };
  vm.createContext(sandbox);
  vm.runInContext(appSrc.slice(start, end + 3) + "\nthis.migrateJob=migrateJob;", sandbox);
  return sandbox;
}

test("migrateJob normalises every order to the shop currency", () => {
  const { migrateJob } = loadMigrateJob();
  const j = { id: "a", st: "done", paid: 10, R: { total: 100, totalCost: 40, cur: "USD", items: [] } };
  migrateJob(j);
  assert.equal(j.R.cur, "درهم");
  const legacy = { id: "b", st: "done", R: { price: 25, cost: 10, q: 2, w: 5, h: 1, cur: "EUR", mat: "PLA" }, inputs: {} };
  migrateJob(legacy); // v1-v3 shape still migrates — and lands on the shop currency
  assert.equal(legacy.R.total, 50);
  assert.equal(legacy.R.cur, "درهم");
});

test("historical documents keep their stored currency and legacy rows inherit the shop currency", () => {
  assert.ok(!appSrc.includes('+" AED"'), "service summary must not hardcode AED");
  assert.ok(appSrc.includes('Number(n).toFixed(2)+" "+S.cur'), "service summary money() uses S.cur");
  assert.ok(appSrc.includes("if(x)x.cur=S.cur"), "restore normalises document/expense currency");
  assert.ok(appSrc.includes("if(e&&!e.cur)e.cur=S.cur") && appSrc.includes("if(d&&!d.cur)d.cur=S.cur"), "load fills only missing document/expense currency");
});

test("CSV order details exclude cancelled orders just like report totals", () => {
  assert.ok(appSrc.includes('jobs.filter(j=>IncOwnerCore.committed(j)&&j.R.cur===S.cur&&inR(j.date))'));
});

/* ---------- permissions matrix ---------- */
const MATRIX = {
  // action:        owner, orders, production, finance
  "view.invoices": [true, false, false, true],
  "issue.invoice": [true, false, false, true],
  "pay": [true, true, false, true],
  "void.invoice": [true, false, false, false],
};
const ROLES = ["owner", "orders", "production", "finance"];

test("financial-document permission matrix holds for every role", () => {
  for (const [action, expected] of Object.entries(MATRIX))
    ROLES.forEach((role, i) => assert.equal(P.canDo(role, action), expected[i], `${role} / ${action}`));
});

test("every financial-document entry point in app.js checks its permission", () => {
  const checks = [
    ['allowed("view.invoices"', "document view/share + ledger export are gated"],
    ['if(!canFin("view.invoices"))', "the invoices ledger itself is gated"],
    ['allowed("issue.invoice"', "invoice issuance is gated in both sheets"],
    ['allowed("pay","إصدار سند قبض")', "receipt issuance is gated in both sheets"],
    ['allowed("pay","تسجيل دفع الطلب")', "marking an order fully paid is gated"],
    ['allowed("void.invoice"', "document cancellation is gated"],
    ['!canFin("void.invoice")', "the cancel button is hidden without the permission"],
    ['!canFin("issue.invoice")', "the issue-invoice button is hidden without the permission"],
    ['canFin("pay")', "the receipt form is hidden without the pay permission"],
  ];
  for (const [needle, label] of checks) assert.ok(appSrc.includes(needle), label + " — missing: " + needle);
  // issuance gates must appear in BOTH the print sheet and the service sheet
  assert.ok(appSrc.split('allowed("issue.invoice"').length - 1 >= 2, "issue.invoice checked in both sheets");
  assert.ok(appSrc.split('allowed("pay","إصدار سند قبض")').length - 1 >= 2, "pay checked in both sheets");
});

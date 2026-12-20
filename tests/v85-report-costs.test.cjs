// V8.5.2 — unknown costs are never counted as zero (ChatGPT review note 3
// on PR #37): when any sold order in the period has no recorded cost, the
// profit figures are estimates and the report says so via
// costComplete/unknownCost — for print jobs and service orders alike.
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../pro.js");

const F = "2026-12-01", T = "2026-12-31";
const job = (total, totalCost) => ({ st: "done", date: "2026-12-10", paid: 0, R: { total, totalCost, cur: "AED", items: [] } });

test("print report: a sold order with no recorded cost flags the profit as an estimate", () => {
  const r = P.report([job(100, 40), job(200, 0)], [], F, T, "AED");
  assert.equal(r.costComplete, false);
  assert.equal(r.unknownCost, 1);
  // The estimate definition: known costs only — the unknown order's revenue
  // is NOT quietly treated as pure profit without the flag above.
  assert.equal(r.revenue, 300); assert.equal(r.cost, 40); assert.equal(r.grossProfit, 260);
});

test("print report: fully costed periods are complete; legacy rows without a cost field are unknown", () => {
  const ok = P.report([job(100, 40), job(200, 90)], [], F, T, "AED");
  assert.equal(ok.costComplete, true); assert.equal(ok.unknownCost, 0);
  const legacy = P.report([{ st: "done", date: "2026-12-10", paid: 0, R: { total: 50, cur: "AED", items: [] } }], [], F, T, "AED");
  assert.equal(legacy.costComplete, false); assert.equal(legacy.unknownCost, 1);
  const free = P.report([job(0, 0)], [], F, T, "AED"); // no revenue: nothing to estimate
  assert.equal(free.costComplete, true);
});

test("unified report: a service with unknown direct cost flags its side and the total", () => {
  const r = P.reportAll([job(100, 40)], [{ date: "2026-12-11", total: 200, cost: 0, costKnown: false, paid: 0, cur: "AED" }], [], F, T, "AED");
  assert.equal(r.print.costComplete, true);
  assert.equal(r.services.costComplete, false); assert.equal(r.services.unknownCost, 1);
  assert.equal(r.costComplete, false); assert.equal(r.unknownCost, 1);
});

test("unified report: an explicit known zero cost is a real zero, not an unknown", () => {
  const r = P.reportAll([], [{ date: "2026-12-11", total: 200, cost: 0, costKnown: true, paid: 0, cur: "AED" }], [], F, T, "AED");
  assert.equal(r.services.costComplete, true); assert.equal(r.services.unknownCost, 0);
  assert.equal(r.costComplete, true);
});

test("unified report: legacy service rows without the flag fall back to the print rule", () => {
  const unknown = P.reportAll([], [{ date: "2026-12-11", total: 200, cost: 0, paid: 0, cur: "AED" }], [], F, T, "AED");
  assert.equal(unknown.services.costComplete, false);
  const known = P.reportAll([], [{ date: "2026-12-11", total: 200, cost: 30, paid: 0, cur: "AED" }], [], F, T, "AED");
  assert.equal(known.services.costComplete, true);
});

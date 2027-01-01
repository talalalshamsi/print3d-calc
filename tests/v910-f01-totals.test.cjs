"use strict";
// Review F01 (D2 / ledger stage 3, 9.1.0) — regression tests.
// The draft's own rule: a financial record an unresolved ledger conflict
// is holding out «ما يدخل أي مجموع لين تحسمه» — it is inside NO sum until
// the owner settles it. The exclusion (ledger-core finExcluded) was wired
// to the owner cash snapshot and the reports, but two app.js paths still
// summed the raw documents array:
//   F01-a: renderInvs' period tax totals (month + quarter VAT).
//   F01-b: rcpSum / svcRcpSum — feeding the received displays, the
//          new-receipt guards, and the stored paid progression.
// The fix routes all three through finDocs(), the documents twin of
// finExps(): derived from the same conflict list, no field on any record,
// no second store. Part A is structural (runs everywhere). Part B drives
// the real app in jsdom when jsdom is resolvable and skips cleanly
// otherwise. Synthetic data only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "app.js"), "utf8");

/* ---------------- Part A: structural ---------------- */

test("F01: finDocs derives the held-out documents from the same conflict list as finExps", () => {
  const start = src.indexOf("function finDocs()");
  assert.ok(start >= 0, "finDocs exists");
  const slice = src.slice(start, src.indexOf("\n", start));
  assert.match(slice, /ledgerFinExcluded\(\)/, "derived from ledgerFinExcluded, like finExps");
  assert.match(slice, /x\.doc/, "reads the document exclusion set");
  assert.match(slice, /return invs;/, "no exclusion waiting: the device's own array, unchanged");
  assert.match(slice, /invs\.filter\(d=>!x\.doc\.has\(d\.id\)\)/, "held-out documents filtered by id");
});

test("F01-b: rcpSum sums the filtered documents, never the raw array", () => {
  const line = src.split("\n").find(l => l.includes("const rcpSum="));
  assert.ok(line, "rcpSum exists");
  assert.ok(line.includes('typeof finDocs==="function"?finDocs():invs'), "rcpSum resolves its source through the guarded finDocs: " + line.trim().slice(0, 110));
});

test("F01-b: svcRcpSum sums the filtered documents, never the raw array", () => {
  const line = src.split("\n").find(l => l.includes("const svcRcpSum="));
  assert.ok(line, "svcRcpSum exists");
  assert.ok(line.includes('typeof finDocs==="function"?finDocs():invs'), "svcRcpSum resolves its source through the guarded finDocs: " + line.trim().slice(0, 110));
});

test("F01-a: renderInvs builds its period totals from the filtered documents", () => {
  const start = src.indexOf("function renderInvs(){");
  assert.ok(start >= 0, "renderInvs exists");
  const slice = src.slice(start, src.indexOf("const vm=", start));
  assert.match(slice, /const act=\(typeof finDocs==="function"\?finDocs\(\):invs\)\.filter/, "the act set behind both VAT totals is filtered");
});

/* ---------------- Part B: behavioural (jsdom) ---------------- */

function loadJsdom() {
  const candidates = [process.env.JSDOM_PATH, "jsdom",
    path.join(os.homedir(), "workspace/.simdeps/node_modules/jsdom")].filter(Boolean);
  for (const c of candidates) { try { return require(c); } catch (e) { /* try next */ } }
  return null;
}
const jsdomPkg = loadJsdom();

async function boot() {
  const { JSDOM, VirtualConsole, ResourceLoader } = jsdomPkg;
  class LocalLoader extends ResourceLoader {
    fetch(url) {
      const m = url.match(/\/print3d-calc\/([\w.-]+\.js)$/);
      if (!m) return Promise.resolve(Buffer.from(""));
      return Promise.resolve(fs.readFileSync(path.join(root, m[1])));
    }
  }
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => { const m = String(e.message || e); if (/Not implemented: navigation/.test(m)) return; errors.push("jsdom: " + m); });
  vc.on("error", e => errors.push("console.error: " + e));
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
    .replace('<link rel="stylesheet" href="styles.css">', () => "<style>" + fs.readFileSync(path.join(root, "styles.css"), "utf8").replace(/@font-face\{[^}]*\}/g, "") + "</style>")
    .replace(/<script src="([^"]+)"><\/script>/g, (m, s) => `<script>${(s === "app.js" ? fs.readFileSync(path.join(root, s), "utf8").replace(/}\s*$/, "window.__printTestEval=code=>eval(code);\n}") : fs.readFileSync(path.join(root, s), "utf8"))}</script>`);
  const dom = new JSDOM(html, {
    url: "https://talalalshamsi.github.io/print3d-calc/#home", runScripts: "dangerously", resources: new LocalLoader(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false, addEventListener() {} });
      w.__draw = { text: [], rects: 0 };
      w.HTMLCanvasElement.prototype.getContext = function () {
        const rec = w.__draw;
        return new Proxy({}, { get(t, k) { if (k === "measureText") return s => ({ width: String(s).length * 10 }); if (k === "fillText") return s => rec.text.push(String(s)); if (k === "fillRect") return () => { rec.rects++ }; if (k in t) return t[k]; return () => {} }, set(t, k, v) { t[k] = v; return true } });
      };
      w.HTMLCanvasElement.prototype.toBlob = function (cb) { cb({ arrayBuffer: async () => new Uint8Array([255, 216, 255, 217]).buffer }) };
      w.document.fonts = { load: async () => [] };
      w.TextEncoder = TextEncoder;
      w.navigator.canShare = () => false;
      w.URL.createObjectURL = () => "blob:x"; w.URL.revokeObjectURL = () => {};
      w.open = () => ({});
      w.localStorage.setItem("p3dcalc_spools_v1", JSON.stringify([{ id: "s1", mat: "PLA", color: "أبيض", left: 1000, size: 1000, empty: 250, price: 120 }]));
    }
  });
  const w = dom.window;
  return { w, $: id => w.document.getElementById(id), E: code => w.__printTestEval(code) };
}
const B = { skip: jsdomPkg ? false : "jsdom not available in this environment" };

const JOB = id => `{id:"${id}",name:"F01 job",st:"confirmed",paid:60,phone:"",R:{total:100,totalCost:30,q:1,w:40,h:2,cur:S.cur,items:[{name:"قطعة",mat:"PLA",q:1,w:40,h:2}]},d:{parts:[]},date:today()}`;
const RCP = (id, job, amt) => `{id:"${id}",kind:"rcp",no:"RCP-${id}",job:"${job}",t:today(),ts:Date.now(),name:"عميلة",phone:"",amt:${amt},method:"كاش",for:"عربون",total:100,paid:${amt},applied:${amt},cur:S.cur}`;
const CONFLICT = (cid, rid) => `{id:"${cid}",kind:"doc",rid:"${rid}",resolved:false,note:"kept-theirs",at:Date.now()}`;
const LEDGER_ON = `ledger=LG.emptyState();ledger.on=true;LG.ensureClient(ledger);`;

test("F01-a: a disputed invoice is inside neither VAT period total until the owner settles it", B, async () => {
  const { w, $, E } = await boot();
  try {
    E(`jobs.push(${JOB("jF01")})`);
    E(`invs.push(
      {id:"invF01",kind:"inv",no:"INV-F01",job:"jF01",t:today(),ts:Date.now(),name:"عميلة",phone:"",lines:[],adj:[],total:105,vatPct:5,vat:5,sub:100,paid:0,cur:S.cur,trn:"",due:""},
      {id:"invOK",kind:"inv",no:"INV-OK",job:"jF01",t:today(),ts:Date.now(),name:"عميلة",phone:"",lines:[],adj:[],total:107,vatPct:5,vat:7,sub:100,paid:0,cur:S.cur,trn:"",due:""})`);
    E("renderInvs()");
    assert.match($("invVat").textContent, /12\.00/, "baseline: both invoices' VAT (5+7) is in the month and quarter totals");
    // A sync conflict lands on invF01 and waits for the owner.
    E(LEDGER_ON + `ledger.conflicts.push(${CONFLICT("cF01a", "invF01")})`);
    E("renderInvs()");
    const during = $("invVat").textContent;
    assert.match(during, /7\.00/, "while it waits, only the undisputed invoice's VAT counts");
    assert.ok(!/12\.00/.test(during), "the disputed invoice's VAT is inside neither period total");
    // The owner settles it: the totals are exactly what they were.
    E(`LG.dismissConflict(ledger,"cF01a")`);
    E("renderInvs()");
    assert.match($("invVat").textContent, /12\.00/, "after settlement both totals are back, to the fils");
  } finally { try { w.close(); } catch (e) { /* already closed */ } }
});

test("F01-b: a disputed receipt moves neither the stored paid, nor the received sum, nor the issue guard", B, async () => {
  const { w, E } = await boot();
  try {
    E(`jobs.push(${JOB("jF01")},${JOB("jG")})`);
    E(`jobs.find(x=>x.id==="jG").paid=0`);
    E(`invs.push(${RCP("rcpF01", "jF01", 60)},${RCP("rcpG", "jG", 60)})`);
    const sum = id => E(`rcpSum(jobs.find(x=>x.id==="${id}"))`);
    const paid = id => E(`jobs.find(x=>x.id==="${id}").paid`);
    // Baseline: both receipts count; the guard boundary sits at the true remainder.
    assert.equal(sum("jF01"), 60); assert.equal(sum("jG"), 60);
    assert.throws(() => E(`issueRcp(jobs.find(x=>x.id==="jF01"),41,"كاش")`), /invalid receipt/, "baseline guard: 41 over the remaining 40 is refused");
    // Conflicts land on both receipts and wait.
    E(LEDGER_ON + `ledger.conflicts.push(${CONFLICT("cF01b", "rcpF01")},${CONFLICT("cF01g", "rcpG")})`);
    assert.equal(sum("jF01"), 0, "the received display reads rcpSum: the disputed receipt shows nowhere");
    assert.equal(sum("jG"), 0);
    assert.equal(paid("jF01"), 60, "the conflict itself never rewrites the stored paid");
    assert.equal(paid("jG"), 0);
    // The guard is computed without the disputed money: a full receipt for
    // jG — which the raw sum would refuse (100 > 100 − 60) — is allowed,
    // and only the new, undisputed money counts and progresses paid.
    E(`issueRcp(jobs.find(x=>x.id==="jG"),100,"كاش")`);
    assert.equal(sum("jG"), 100, "only the undisputed receipt counts while the other waits");
    assert.equal(paid("jG"), 100);
    assert.ok(E(`ledgerFinExcluded().doc.has("rcpG")`), "jG's disputed receipt is still held out, untouched");
    // The owner settles jF01's conflict: every derived number is exactly
    // what it was before the conflict ever arrived.
    E(`LG.dismissConflict(ledger,"cF01b")`);
    assert.equal(sum("jF01"), 60, "the sum is back to the fils");
    assert.equal(paid("jF01"), 60, "the stored paid never moved at any point");
    assert.throws(() => E(`issueRcp(jobs.find(x=>x.id==="jF01"),41,"كاش")`), /invalid receipt/, "the guard boundary is back exactly where it was");
  } finally { try { w.close(); } catch (e) { /* already closed */ } }
});

test("F01-b: a disputed service receipt moves neither the service paid, nor its sum, nor its guard", B, async () => {
  const { w, E } = await boot();
  try {
    E(`if(!Array.isArray(pro.serviceDrafts))pro.serviceDrafts=[];pro.serviceDrafts.push({id:"svcF01",user:pro.cur,status:"confirmed",type:"other",name:"خدمة F01",phone:"",price:100,paid:50,cur:S.cur,fields:[]})`);
    E(`invs.push({id:"srcF01",kind:"rcp",no:"RCP-SF01",svc:"svcF01",svcType:"other",t:today(),ts:Date.now(),name:"عميلة",phone:"",amt:50,method:"كاش",for:"عربون",total:100,paid:50,applied:50,cur:S.cur})`);
    const sum = () => E(`svcRcpSum(svcById("svcF01"))`);
    const paid = () => E(`svcById("svcF01").paid`);
    assert.equal(sum(), 50, "baseline: the service receipt counts");
    assert.throws(() => E(`issueSvcRcp(svcById("svcF01"),51,"كاش")`), /invalid receipt/, "baseline guard: 51 over the remaining 50 is refused");
    E(LEDGER_ON + `ledger.conflicts.push(${CONFLICT("cF01s", "srcF01")})`);
    assert.equal(sum(), 0, "while it waits, the service receipt counts nowhere");
    assert.equal(paid(), 50, "the stored service paid never moves");
    E(`LG.dismissConflict(ledger,"cF01s")`);
    assert.equal(sum(), 50, "after settlement the sum is exactly what it was");
    assert.equal(paid(), 50);
    assert.throws(() => E(`issueSvcRcp(svcById("svcF01"),51,"كاش")`), /invalid receipt/, "the guard boundary is back exactly where it was");
  } finally { try { w.close(); } catch (e) { /* already closed */ } }
});

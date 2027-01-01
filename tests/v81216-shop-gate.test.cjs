"use strict";
// PR #94 round 2 — regression tests for ChatGPT's second review (BLOCKED):
//  F01: the shop-identity gate (shopGate) must cover EVERY customer-document
//       exit — the four post-issue «مشاركة PDF» toast actions (service
//       invoice/receipt, print invoice/receipt) and the corporate offer —
//       not only the quote share and the document-row buttons.
//  F02: the home «الفواتير» card/counter must not expose invoice/receipt
//       counts to roles without the view.invoices permission.
// Part A is structural (runs everywhere, including CI). Part B drives the
// real app in jsdom when jsdom is resolvable and skips cleanly otherwise.
// Synthetic data only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "app.js"), "utf8");

/* ---------------- Part A: structural ---------------- */

test("F01: shopGate keeps the approved one-time behaviour and stores no exemption", () => {
  const start = src.indexOf("function shopGate(done){");
  assert.ok(start >= 0, "shopGate exists");
  const slice = src.slice(start, src.indexOf("\n}", start));
  assert.match(slice, /data-gate-setup/, "gate offers «كمّل الإعداد»");
  assert.match(slice, /data-gate-once/, "gate offers «متابعة مرة وحدة»");
  assert.ok(!/localStorage|writeLS|localStorage\.setItem/.test(slice), "gate stores no permanent exemption");
  assert.match(slice, /S\.shopName/, "gate checks the shop name");
  assert.match(slice, /S\.shopWa/, "gate checks the shop WhatsApp number");
});

test("F01: all four post-issue «مشاركة PDF» toast actions pass through shopGate", () => {
  const gated = src.split("\n").filter(l=>l.includes('"مشاركة PDF",()=>{if(allowed("view.invoices","مشاركة المستند"))shopGate(()=>{if(canFin("view.invoices"))shareDoc(d)})}'));
  const bare = src.match(/"مشاركة PDF",\(\)=>shareDoc\(d\)/g) || [];
  assert.equal(bare.length, 0, "no post-issue toast action may call shareDoc ungated");
  assert.equal(gated.length, 4, "service invoice, service receipt, print invoice and print receipt are all gated");
});

test("F01: no shareDoc exit anywhere runs without shopGate", () => {
  const lines = src.split("\n").filter(l => /shareDoc\(d/.test(l) && !/function shareDoc/.test(l));
  assert.ok(lines.length >= 6, "document exits exist (rows + post-issue actions)");
  for (const l of lines) assert.ok(l.includes("shopGate"), "ungated shareDoc exit: " + l.trim().slice(0, 120));
});

test("F01: the corporate offer is gated before the image is built and shared", () => {
  const start = src.indexOf('$("corpBtn").onclick');
  assert.ok(start >= 0, "corpBtn handler exists");
  const slice = src.slice(start, src.indexOf(";", src.indexOf("corpBlob", start)) + 1);
  const gateAt = slice.indexOf("shopGate("), shareAt = slice.indexOf("shareBlob(await corpBlob()");
  assert.ok(gateAt >= 0 && shareAt > gateAt, "shopGate wraps the corporate share");
});

test("F02: renderHome guards the home invoices card with view.invoices", () => {
  const start = src.indexOf("function renderHome(){");
  assert.ok(start >= 0, "renderHome exists");
  const slice = src.slice(start, src.indexOf("function ", start + 10));
  assert.match(slice, /canFin\("view\.invoices"\)/, "renderHome checks view.invoices");
  assert.match(slice, /homeInvCard/, "renderHome touches the home invoices card");
  assert.match(slice, /\.hidden=!showInv/, "the card is hidden for roles without the permission");
  assert.match(slice, /homeInvCount/, "the counter is rendered only under the same guard");
});

/* ---------------- Part B: behavioural (jsdom) ---------------- */

function loadJsdom() {
  const candidates = [process.env.JSDOM_PATH, "jsdom",
    path.join(os.homedir(), "workspace/.simdeps/node_modules/jsdom")].filter(Boolean);
  for (const c of candidates) { try { return require(c); } catch (e) { /* try next */ } }
  return null;
}
const jsdomPkg = loadJsdom();

test("F01/F02 behavioural: gate intercepts, one-time continue works, no stored exemption, home card follows permissions",
  { skip: jsdomPkg ? false : "jsdom not available in this environment" }, async () => {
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
      .replace(/<script src="([^"]+)"><\/script>/g, (m, s) => `<script>${(s === "app.js" ? fs.readFileSync(path.join(root, s), "utf8").replace(/}\s*$/, "window.__printTestEval=code=>eval(code);\n}") : fs.readFileSync(path.join(root, s), "utf8"))}<\/script>`);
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
        // NOTE: no settings seed — the shop identity starts EMPTY on purpose.
        w.localStorage.setItem("p3dcalc_spools_v1", JSON.stringify([{ id: "s1", mat: "PLA", color: "أبيض", left: 1000, size: 1000, empty: 250, price: 120 }]));
      }
    });
    const w = dom.window, d = w.document, $ = id => d.getElementById(id);
    try { await scenario(w, d, $, errors); } finally { try { w.close(); } catch (e) { /* already closed */ } }
  });

async function scenario(w, d, $, errors) {
    const nav = h => { w.location.hash = h; w.dispatchEvent(new w.HashChangeEvent("hashchange")); };
    const type = (el, v) => { el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const jobs = () => JSON.parse(w.localStorage.getItem("p3dcalc_jobs_v1") || "[]");

    // Build one saved print order and issue its invoice (identity still empty).
    nav("calc");
    const part = d.querySelector(".part");
    type(part.querySelector('[data-k="w"]'), "100"); type(part.querySelector('[data-k="h"]'), "2");
    type($("jobName"), "Gate test"); $("save").click();
    assert.equal(jobs().length, 1, "order saved");
    nav("orders");
    d.querySelector('#saved [data-act="inv"]').click();
    d.querySelector('#sheetBody [data-o="inv"]').click();
    await wait(60);
    const toastBtn = d.querySelector("#toast button");
    assert.ok(toastBtn && toastBtn.textContent === "مشاركة PDF", "post-issue toast offers PDF sharing");

    // F01 — print invoice exit: the toast action must hit the gate first.
    w.__draw.text = [];
    toastBtn.click();
    assert.equal($("sheetTitle").textContent, "هوية المتجر ناقصة", "gate sheet intercepts the post-issue invoice share");
    assert.equal(w.__draw.text.length, 0, "no document is generated before the gate decision");
    d.querySelector('#sheetBody [data-gate-once]').click();
    await wait(700);
    assert.ok(w.__draw.text.includes("INCIRA"), "one-time continue generates the document");

    // No stored exemption: the next document exit must be gated again.
    d.querySelector('#saved [data-act="inv"]').click();
    w.__draw.text = [];
    d.querySelector('#sheetBody [data-act="dpdf"]').click();
    assert.equal($("sheetTitle").textContent, "هوية المتجر ناقصة", "gate reappears — the one-time continue stored nothing");
    assert.equal(w.__draw.text.length, 0, "document still blocked on the second exit");
    d.querySelector('#sheetBody [data-gate-setup]').click();
    assert.ok(w.location.hash.includes("settings"), "«كمّل الإعداد» routes to settings");

    // Complete the identity in settings; exits must now pass straight through.
    type($("shopName"), "INCIRA"); type($("shopWa"), "971507538825");
    nav("orders");
    d.querySelector('#saved [data-act="inv"]').click();
    w.__draw.text = [];
    d.querySelector('#sheetBody [data-act="dpdf"]').click();
    await wait(700);
    assert.notEqual($("sheetTitle").textContent, "هوية المتجر ناقصة", "no gate when the identity is complete");
    assert.ok(w.__draw.text.includes("INCIRA"), "document generated directly with a complete identity");

    // F01 — print receipt exit (post-issue toast) with the WhatsApp number missing.
    if ($("sheet").hidden) d.querySelector('#saved [data-act="inv"]').click(); // jsdom treats the download as a navigation
    w.__printTestEval('S.shopWa=""');
    const amt = d.querySelector('#sheetBody [name="amt"]'); type(amt, "10");
    d.querySelector('#sheetBody [data-o="rcp"]').click();
    await wait(60);
    const toastBtn2 = d.querySelector("#toast button");
    assert.ok(toastBtn2 && toastBtn2.textContent === "مشاركة PDF", "receipt issue offers PDF sharing");
    w.__draw.text = [];
    toastBtn2.click();
    assert.equal($("sheetTitle").textContent, "هوية المتجر ناقصة", "gate intercepts the post-issue receipt share");
    assert.equal(w.__draw.text.length, 0, "receipt not generated before the gate decision");
    d.querySelector('#sheetBody [data-gate-once]').click();
    await wait(700);
    assert.ok(w.__draw.text.length > 0, "receipt generated after the one-time continue");
    w.__printTestEval('S.shopWa="971507538825"');

    // F01 — corporate offer: gated with an empty identity, direct with a complete one.
    nav("calc");
    const nameEl = d.querySelector('.part [data-k="name"]'); type(nameEl, "Gate keychain");
    d.querySelector('.part [data-act="saveProd"]').click();
    nav("settings");
    w.__printTestEval('S.shopName="";S.shopWa=""');
    $("corpBtn").click();
    assert.equal($("sheetTitle").textContent, "هوية المتجر ناقصة", "gate intercepts the corporate offer");
    d.querySelector('#sheetBody [data-gate-once]').click();
    await wait(300);
    w.__printTestEval('S.shopName="INCIRA";S.shopWa="971507538825"');
    $("corpBtn").click();
    await wait(300);
    assert.ok($("sheet").hidden || $("sheetTitle").textContent !== "هوية المتجر ناقصة", "corporate offer passes directly with a complete identity (no gate sheet opens)");

    // F02 — home invoices card follows view.invoices.
    nav("settings"); $("addUser").click();
    d.querySelector('#sheetBody [name="n"]').value = "Gate worker";
    d.querySelector('#sheetBody [name="r"]').value = "production";
    d.querySelector('#sheetBody [data-o="ok"]').click();
    $("userPill").click();
    [...d.querySelectorAll("#sheetBody button[data-uid]")][1].click();
    assert.equal(d.body.dataset.role, "production", "switched to the production role");
    nav("home");
    assert.equal($("homeInvCard").hidden, true, "home invoices card is hidden without view.invoices");
    assert.equal($("homeInvCount").textContent, "", "no invoice/receipt counts are exposed");
    $("userPill").click();
    [...d.querySelectorAll("#sheetBody button[data-uid]")][0].click();
    assert.equal(d.body.dataset.role, "owner", "back to the owner");
    nav("home");
    assert.equal($("homeInvCard").hidden, false, "home invoices card is visible for the owner");
    assert.match($("homeInvCount").textContent, /1 فاتورة · 1 سند/, "owner sees the real counts (1 invoice · 1 receipt)");

    assert.deepEqual(errors, [], "no page errors during the whole flow");
}

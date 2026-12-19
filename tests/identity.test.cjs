"use strict";
// INCIRA identity guard: approved logo bytes, palette, fonts, contact links.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const shipped = ["index.html", "order.html", "about.html", "app.js", "order.js", "i18n.js", "pro.js", "manifest.webmanifest", "styles.css"];

test("approved logo file is unchanged (no redesign)", () => {
  const sha = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, "logo-incira.webp"))).digest("hex");
  assert.equal(sha, "3944c8261a01e82524dedd78e982dbd8d7b2d3dde4da661ff96cc16ec2c404a6");
});

test("brand palette and fonts are present", () => {
  const css = read("styles.css").toUpperCase();
  for (const c of ["#7A1322", "#F2C4AA", "#F9EAE1", "#FCF5EE"]) assert.ok(css.includes(c), "missing colour " + c);
  const raw = read("styles.css");
  assert.match(raw, /font-family:\s*"?Amiri/);
  assert.match(raw, /font-family:\s*"?Tajawal/);
  for (const f of ["amiri-700.woff2", "tajawal-400.woff2", "tajawal-500.woff2", "tajawal-700.woff2"]) assert.ok(fs.existsSync(path.join(root, f)), f);
});

test("contact links: Instagram @incira.ae and WhatsApp +971507538825; no old handle or TikTok", () => {
  for (const f of shipped) {
    const s = read(f);
    assert.ok(!/tarafdesign/i.test(s), f + " still mentions the old handle");
    assert.ok(!/tiktok/i.test(s), f + " mentions TikTok (hidden until renamed)");
    for (const m of s.matchAll(/https?:\/\/(?:www\.)?instagram\.com\/[^"'`\s<)]*/g)) assert.equal(m[0], "https://www.instagram.com/incira.ae/", f);
  }
  const idx = read("index.html");
  assert.ok(idx.includes("https://wa.me/971507538825"));
  assert.ok(idx.includes("https://www.instagram.com/incira.ae/"));
});

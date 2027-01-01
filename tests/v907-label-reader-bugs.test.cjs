// V9.0.7: two findings on #101 (Graphify, 1 Jan 2027), fixed at the cause.
// Synthetic label text only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../spool-label.js');
const S = require('../smart-scanner.js');
const M = ['PLA', 'PETG'];
const root = path.join(__dirname, '..');

test('gross before net on one line: the net weight is read, not the gross', () => {
  assert.equal(L.parse('PLA Gross: 1.25kg Net: 1kg', M).grams, 1000);
  assert.equal(L.parse('PLA Gross Weight: 1.25kg Net Weight: 1kg', M).grams, 1000);
  assert.equal(L.parse('PLA G.W. 1.25kg | N.W. 1kg', M).grams, 1000);
  assert.equal(L.parse('PLA Spool Weight: 250g Net Weight: 1kg', M).grams, 1000);
});
test('the old guards still hold: gross-only is not applied, net before gross still wins', () => {
  assert.equal(L.parse('PLA Gross Weight 1kg', M).grams, 0);
  assert.equal(L.parse('PLA Gross weight: 750g', M).grams, 0);
  assert.equal(L.parse('PETG Net weight: 750g Gross weight: 1kg Black', M).grams, 750);
  assert.equal(L.parse('PLA Net Weight 1kg Spool Weight 180g', M).grams, 1000);
  assert.equal(L.parse('Gross Weight: 1.2kg\nNet Weight: 1kg', M).grams, 1000);
});
test('2x enlargement is capped by area so it stays under 16 million pixels', () => {
  assert.ok(S.ENLARGE_MAX_PX * 4 <= 16_000_000);
  assert.ok(1800 * 2560 > S.ENLARGE_MAX_PX, 'a tall 1800x2560 photo is not enlarged');
  assert.ok(1440 * 1080 <= S.ENLARGE_MAX_PX, 'an ordinary photo is still enlarged');
  const src = fs.readFileSync(path.join(root, 'smart-scanner.js'), 'utf8');
  assert.match(src, /if\(r\.width<=1800&&r\.width\*r\.height<=ENLARGE_MAX_PX\)\{enlarged=canvas\(r\.width\*2,r\.height\*2\)/);
});
test('version pins: 9.0.7 / sw v91', () => {
  assert.match(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), /const APP_VERSION="9\.0\.7";/);
  assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /const VERSION = "v91";/);
});

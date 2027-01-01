// V8.7.7 — the weekly backup reminder counts service orders and financial
// documents, not only print jobs, inventory and expenses (owner, 2026-12-25).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const a = source.indexOf('function backupReminder('), b = source.indexOf('function renderLastBk(', a);
assert.ok(a >= 0 && b > a, 'backupReminder present');
const c = vm.createContext({});
vm.runInContext(source.slice(a, b), c);
const DAY = 864e5, NOW = Date.UTC(2026, 11, 25, 12);
const r = over => c.backupReminder({ jobs: [], spools: [], exps: [], invs: [], serviceDrafts: [], lastBackup: 0, now: NOW, ...over });

test('a device with only service orders gets the reminder (the gap)', () => {
  assert.equal(r({ serviceDrafts: [{ id: 's1' }] }).show, true);
});
test('financial documents alone count as data', () => {
  assert.equal(r({ invs: [{ id: 'd1' }] }).show, true);
});
test('print jobs, inventory and expenses still count as before', () => {
  for (const k of ['jobs', 'spools', 'exps']) assert.equal(r({ [k]: [{}] }).show, true, k);
});
test('an empty device shows no reminder', () => {
  assert.equal(r({}).show, false);
  assert.equal(r({ serviceDrafts: undefined, invs: null }).show, false, 'missing lists are treated as empty');
});
test('a backup in the last 7 days hides it; 7 days or more shows it again', () => {
  const s = [{ id: 's1' }];
  assert.deepEqual({ ...r({ serviceDrafts: s, lastBackup: NOW - 3 * DAY }) }, { show: false, ago: 3 });
  assert.deepEqual({ ...r({ serviceDrafts: s, lastBackup: NOW - 7 * DAY }) }, { show: true, ago: 7 });
  assert.equal(r({ serviceDrafts: s, lastBackup: 0 }).ago, null, 'never backed up');
});
test('the home screen uses the helper, with service orders and documents passed in', () => {
  assert.match(source, /backupReminder\(\{jobs,spools,exps,invs,serviceDrafts:pro&&pro\.serviceDrafts,ownerOps:pro&&pro\.ownerOps,lastBackup:S\.lastBackup,now:Date\.now\(\)\}\)/);
  assert.doesNotMatch(source, /const hasData=jobs\.length\|\|spools\.length\|\|exps\.length,/, 'the old jobs-only check is gone');
});

test("operations-only data triggers owner backup reminder",()=>{assert.equal(r({ownerOps:{v:1,events:[{id:"q"}]}}).show,true)});

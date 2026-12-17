'use strict';
// Offline structural verifier: does not fetch links or authenticate authors.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ORDER = ['ChatGPT', 'Claude', 'Muse', 'Gemini', 'ChatGPT'];
const VALID = new Set(['QUEUED', 'CLAIMED', 'BLOCKED', 'REPORT_READY']);
const ISSUE = 'https://github.com/talalalshamsi/print3d-calc/issues/25';

function validate(state) {
  const errors = [];
  const need = (condition, reason) => { if (!condition) errors.push(reason); };
  const nonempty = value => typeof value === 'string' && value.trim().length > 0;
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return { valid: false, errors: ['state must be an object'], next: null, complete: false };
  }
  need(state.schemaVersion === 1, 'unsupported schemaVersion');
  need(state.caseId === 'INCIRA-HANDOFF-20261217', 'incorrect caseId');
  need(state.issue === ISSUE, 'incorrect issue');
  need(state.mode === 'free-route-documentation-only', 'incorrect mode');
  for (const k of ['noPaidApi','noProductionChange','syntheticDataOnly','dotPersonalOnly']) {
    need(state.rules?.[k] === true, 'missing safety rule: ' + k);
  }
  const f = state.fixture || {};
  for (const k of ['materialRateFilsPerKg','massGrams','operatingCostFils','materialCostFils','partialTotalFils']) {
    need(Number.isSafeInteger(f[k]) && f[k] >= 0, 'invalid fixture field: ' + k);
  }
  need(f.materialRateFilsPerKg === 12000 && f.massGrams === 75 && f.operatingCostFils === 250,
    'baseline fixture changed');
  need(f.materialCostFils === Math.round(f.massGrams * f.materialRateFilsPerKg / 1000), 'material cost mismatch');
  need(f.partialTotalFils === f.materialCostFils + f.operatingCostFils, 'partial total mismatch');
  need(Array.isArray(f.excludes) && ['electricity','labor','other expenses','profit','tax'].every(x => f.excludes.includes(x)), 'cost exclusions missing');

  const stages = state.stages;
  if (!Array.isArray(stages) || stages.length !== ORDER.length) {
    errors.push('expected exactly five ordered stages');
    return { valid: false, errors, next: null, complete: false };
  }
  const evidence = new Set();
  stages.forEach((s, i) => {
    const id = 'H' + i;
    if (!s || typeof s !== 'object') { errors.push(id + ': invalid stage'); return; }
    need(s.id === id && s.actor === ORDER[i], id + ': stage or actor mismatch');
    need(VALID.has(s.status), id + ': invalid status');
    if (i === 0) need(s.status === 'REPORT_READY', 'initial handoff must stay documented');
    if (i > 0 && ['CLAIMED','REPORT_READY'].includes(s.status)) {
      need(stages[i - 1]?.status === 'REPORT_READY', id + ': predecessor report not ready');
    }
    if (s.status === 'QUEUED') {
      need(s.report === undefined && s.blocker === undefined, id + ': queued stage cannot contain a report or blocker');
    }
    if (s.status === 'BLOCKED') {
      need(nonempty(s.blocker), id + ': missing blocker');
      need(s.report === undefined, id + ': blocked stage cannot claim a report');
    }
    if (s.status === 'CLAIMED') {
      need(s.report === undefined && s.blocker === undefined, id + ': claimed stage cannot claim completion');
    }
    if (s.status === 'REPORT_READY') {
      const r = s.report || {};
      need(s.blocker === undefined, id + ': completed report cannot have unresolved blocker');
      need(r.previous === (i === 0 ? null : 'H' + (i - 1)), id + ': incorrect predecessor reference');
      for (const k of ['result','limits','next']) need(nonempty(r[k]), id + ': missing report ' + k);
      const prefix = ISSUE + '#issuecomment-';
      const link = r.evidence;
      const validLink = i === 0 ? link === ISSUE : typeof link === 'string' && link.startsWith(prefix) && /^[0-9]+$/.test(link.slice(prefix.length));
      need(validLink, id + ': evidence must link to its report in issue #25');
      need(!evidence.has(link), id + ': reused evidence link');
      if (validLink) evidence.add(link);
    }
  });
  const next = stages.find(s => s?.status !== 'REPORT_READY');
  return {
    valid: errors.length === 0, errors,
    next: errors.length === 0 && next ? { id: next.id, actor: next.actor, status: next.status } : null,
    complete: errors.length === 0 && !next
  };
}

function selfTest(seed) {
  let passed = 0;
  function test(name, modify, verify) {
    const s = structuredClone(seed);
    modify(s);
    verify(validate(s));
    console.log('PASS ' + name);
    passed++;
  }
  const invalid = r => assert.equal(r.valid, false, JSON.stringify(r));
  const report = (i, suffix) => ({ previous:'H'+(i-1), evidence:ISSUE+'#issuecomment-'+suffix, result:'Synthetic test only', limits:'No live test', next:'Continue' });
  const complete = (s,i,suffix) => { s.stages[i].status='REPORT_READY'; s.stages[i].report=report(i,suffix); };
  test('baseline next actor', () => {}, r => { assert.equal(r.valid,true); assert.equal(r.next.actor,'Claude'); assert.equal(r.complete,false); });
  test('wrong fixture total', s => s.fixture.partialTotalFils++, invalid);
  test('changed baseline', s => s.fixture.massGrams=76, invalid);
  test('missing exclusion', s => s.fixture.excludes.pop(), invalid);
  test('paid API unsafe', s => s.rules.noPaidApi=false, invalid);
  test('incorrect stage actor', s => s.stages[1].actor='Muse', invalid);
  test('unknown status', s => s.stages[1].status='DONE', invalid);
  test('out-of-order claim', s => s.stages[2].status='CLAIMED', invalid);
  test('out-of-order report', s => complete(s,2,112), invalid);
  test('blocked stage without reason', s => s.stages[1].status='BLOCKED', invalid);
  test('blocked stage with reason', s => { s.stages[1].status='BLOCKED'; s.stages[1].blocker='No access'; }, r => { assert.equal(r.valid,true); assert.equal(r.next.status,'BLOCKED'); assert.equal(r.complete,false); });
  test('queued fake report', s => s.stages[1].report=report(1,111), invalid);
  test('missing evidence', s => { complete(s,1,111); delete s.stages[1].report.evidence; }, invalid);
  test('wrong evidence issue', s => { complete(s,1,111); s.stages[1].report.evidence=ISSUE.replace('/25','/5')+'#issuecomment-111'; }, invalid);
  test('wrong predecessor', s => { complete(s,1,111); s.stages[1].report.previous='H2'; }, invalid);
  test('valid transfer to Muse', s => complete(s,1,111), r => { assert.equal(r.valid,true); assert.equal(r.next.actor,'Muse'); });
  test('duplicate evidence', s => { complete(s,1,111); complete(s,2,111); }, invalid);
  test('all stages evidenced (synthetic links)', s => { for (let i=1;i<5;i++) complete(s,i,110+i); }, r => { assert.equal(r.valid,true); assert.equal(r.complete,true); assert.equal(r.next,null); });
  console.log(passed + '/18 structural tests passed; simulated links are NOT proof of real participants.');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const file = args.find(x => x !== '--self-test') || path.join(__dirname, 'state.json');
  try {
    const state = JSON.parse(fs.readFileSync(file,'utf8'));
    if (args.includes('--self-test')) selfTest(state);
    else {
      const result = validate(state);
      console.log(JSON.stringify(result,null,2));
      if (!result.valid) process.exitCode = 1;
      else if (!result.complete) process.exitCode = 2; // valid, but pending/blocker: NOT success
    }
  } catch (error) {
    console.error(error.message); process.exitCode = 1;
  }
}
module.exports = { validate };

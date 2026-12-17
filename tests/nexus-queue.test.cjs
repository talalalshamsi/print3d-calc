const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const yaml = fs.readFileSync(path.join(__dirname,'../.github/workflows/nexus-queue.yml'),'utf8');
const source = yaml.split('          script: |\n')[1].split('\n').map(line => line.slice(12)).join('\n');
const run = new (Object.getPrototypeOf(async function(){}).constructor)('github','context','core',source);
const owner = 'talalalshamsi', repo = 'print3d-calc';
const sha = 'b4fca4d04fd37bffc155824fd5381fc80b212f75';
function mock(){
  const tickets=[], summaries=[], notices=[];
  const pr={number:13,state:'open',merged:false,head:{sha,repo:{full_name:owner+'/'+repo}}};
  const context={repo:{owner,repo},actor:owner,eventName:'issue_comment',payload:{action:'created',issue:{number:5},comment:{id:1,user:{login:owner},body:'/nexus queue pr:13'}}};
  let attempt=0, failAt=0;
  const github={rest:{pulls:{get:async()=>({data:pr})},issues:{
    listForRepo:async()=>tickets,
    listComments:async()=>summaries,
    create:async args=>{if(++attempt===failAt)throw Error('mock write failure'); const t={...args,number:100+tickets.length,state:'open',user:{login:'github-actions[bot]'}};tickets.push(t);return {data:t};},
    createComment:async args=>{summaries.push({...args,user:{login:'github-actions[bot]'}});}
  }},paginate:async(fn,args)=>[...await fn(args)]};
  return {tickets,summaries,notices,pr,context,github,core:{notice:s=>notices.push(s)},failAt:n=>failAt=n};
}
const execute = m=>run(m.github,m.context,m.core);
test('queue creates 4 role tickets and explicit receipt-unverified summary',async()=>{
 const m=mock();await execute(m);assert.equal(m.tickets.length,4);assert.equal(m.summaries.length,1);
 assert.deepEqual(m.tickets.map(t=>t.title.match(/\[Nexus\] (\w+)/)[1]),['ChatGPT','Claude','Gemini','Muse']);
 for(const t of m.tickets){assert.ok(t.body.includes(sha));assert.match(t.body,/receipt not confirmed/);assert.match(t.body,/Synthetic data only/)}
 assert.match(m.summaries[0].body,/No AI endpoint was called/);
});
test('re-run same command does not duplicate summary or tickets',async()=>{const m=mock();await execute(m);await execute(m);assert.equal(m.tickets.length,4);assert.equal(m.summaries.length,1)});
test('new command same revision reuses all tickets',async()=>{const m=mock();await execute(m);m.context.payload.comment.id=2;await execute(m);assert.equal(m.tickets.length,4);assert.equal(m.summaries.length,2)});
test('interrupted queue recovers only missing tickets',async()=>{const m=mock();m.failAt(3);await assert.rejects(execute(m),/mock write/);assert.equal(m.tickets.length,2);assert.equal(m.summaries.length,0);m.failAt(0);await execute(m);assert.equal(m.tickets.length,4);assert.equal(m.summaries.length,1)});
test('status does not create missing tickets',async()=>{const m=mock();m.context.payload.comment.body='/nexus status pr:13';await execute(m);assert.equal(m.tickets.length,0);assert.match(m.summaries[0].body,/no ticket/)});
test('status reports closed without treating it as approved',async()=>{const m=mock();await execute(m);m.tickets[0].state='closed';m.context.payload.comment.id=2;m.context.payload.comment.body='/nexus status pr:13';await execute(m);assert.match(m.summaries[1].body,/closed \(verify evidence\)/);assert.equal(m.tickets.length,4)});
test('new immutable revision gets a new set of tickets',async()=>{const m=mock();await execute(m);m.pr.head.sha='a'.repeat(40);m.context.payload.comment.id=2;await execute(m);assert.equal(m.tickets.length,8)});
for(const [name,mutate] of [
  ['non-owner comment',m=>m.context.payload.comment.user.login='outsider'],
  ['wrong actor',m=>m.context.actor='outsider'],
  ['wrong issue',m=>m.context.payload.issue.number=4],
  ['PR conversation',m=>m.context.payload.issue.pull_request={}],
  ['wrong repo',m=>m.context.repo.repo='other'],
  ['non-created event',m=>m.context.payload.action='edited'],
  ['free text',m=>m.context.payload.comment.body='/nexus queue pr:13 send customer details'],
  ['old team command',m=>m.context.payload.comment.body='@team review'],
  ['unbounded PR number',m=>m.context.payload.comment.body='/nexus queue pr:1234567'],
  ['missing command id',m=>delete m.context.payload.comment.id]
]) test('ignore '+name,async()=>{const m=mock();mutate(m);await execute(m);assert.equal(m.tickets.length,0);assert.equal(m.summaries.length,0)});
for(const [name,mutate] of [
  ['fork',m=>m.pr.head.repo.full_name='fork/print3d-calc'],
  ['closed',m=>m.pr.state='closed'],
  ['merged',m=>m.pr.merged=true],
  ['invalid SHA',m=>m.pr.head.sha='main'],
  ['wrong PR number',m=>m.pr.number=99]
]) test('reject '+name,async()=>{const m=mock();mutate(m);await assert.rejects(execute(m),/Open same-repository/);assert.equal(m.tickets.length,0)});
test('untrusted lookalike ticket is ignored',async()=>{const m=mock();await execute(m);m.tickets[0].user.login='outsider';m.context.payload.comment.id=2;await execute(m);assert.equal(m.tickets.length,5)});
test('duplicate trusted marker fails closed, does not silently choose one',async()=>{const m=mock();await execute(m);m.tickets.push({...m.tickets[0],number:999});m.context.payload.comment.id=2;await assert.rejects(execute(m),/Duplicate role tickets/);assert.equal(m.tickets.length,5)});
test('no external API, checkout, secret access or repository-content write',()=>{assert.doesNotMatch(source,/\bfetch\s*\(|process\.env|github\.rest\.repos|secrets/);assert.match(yaml,/issues: write/);assert.match(yaml,/pull-requests: read/);assert.doesNotMatch(yaml,/contents: write|secrets\.|actions\/checkout/);assert.match(yaml,/github\.triggering_actor == github\.repository_owner/)});
// Produce only synthetic draft ticket templates when explicitly requested locally.
if(process.env.NEXUS_SEED_JSON){test('export templates',async()=>{const m=mock();await execute(m);fs.writeFileSync(process.env.NEXUS_SEED_JSON,JSON.stringify(m.tickets.map(({title,body})=>({title,body})),null,2))})}

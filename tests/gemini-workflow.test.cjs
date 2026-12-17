const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const workflow=readFileSync(path.join(__dirname,'../.github/workflows/gemini-issue-reply.yml'),'utf8');
const script=workflow.split('          script: |\n')[1].split('\n').map(line=>line.startsWith('            ')?line.slice(12):line).join('\n');
const compiled=new vm.Script('(async ()=>{\n'+script+'\n})()');
function setup(command='@gemini pr:7 lines:app.js:1-3 reports:123', overrides={}){
  const owner='talalalshamsi',repo='print3d-calc',full=owner+'/'+repo;
  const posted=[],requests=[],reads=[];
  const pr={state:'open',draft:true,head:{sha:'a'.repeat(40),repo:{full_name:full}},base:{sha:'b'.repeat(40),repo:{full_name:full}},html_url:'https://github.com/'+full+'/pull/7'};
  const data=x=>({data:x});
  const github={rest:{
    repos:{get:async()=>data({private:false,full_name:full,default_branch:'main'}),getBranch:async()=>data({commit:{sha:'c'.repeat(40)}}),getContent:async input=>{reads.push(input);return data({type:'file',encoding:'base64',size:40,content:Buffer.from('const one = 1;\nconst two = 2;\nconst three = 3;').toString('base64')})}},
    pulls:{get:async()=>data(pr),listFiles:async()=>data([{filename:'app.js',patch:'@@ -1 +1 @@\n+const value = 1;'}, {filename:'.env',patch:'private content'}])},
    issues:{get:async()=>data({state:'open',body:'DO NOT FORWARD FULL ISSUE'}),getComment:async()=>data({issue_url:'https://api.github.com/repos/'+full+'/issues/5',user:{login:owner},body:'Participant: Claude\nFinding: synthetic observation',html_url:'https://github.com/'+full+'/issues/5#issuecomment-123'}),createComment:async x=>posted.push(x.body)}
  }};
  const context={repo:{owner,repo},eventName:'issue_comment',payload:{comment:{body:command}},runId:42};
  const fetch=async(url,opts)=>{requests.push({url,opts});return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Verified only from supplied excerpt'}]}}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:20}})}};
  const sandbox={github,context,fetch,Buffer,AbortSignal,process:{env:{GEMINI_API_KEY:'test-key-not-real'}},...overrides};
  const run=()=>compiled.runInNewContext(sandbox);
  return {github,pr,sandbox,posted,requests,reads,run};
}
const json=x=>JSON.parse(x.requests[0].opts.body);
const input=x=>JSON.parse(json(x).contents[0].parts[0].text);
test('owner/explicit command and issue 5 gate are present, no content write permissions',()=>{
 assert.match(workflow,/github.actor == github.repository_owner/);
 assert.match(workflow,/github.triggering_actor == github.repository_owner/);
 assert.match(workflow,/github.event.issue.number == 5/);
 assert.match(workflow,/startsWith\(github.event.comment.body, '@gemini '\)/);
 assert.match(workflow,/contents: read/);
 assert.doesNotMatch(workflow,/contents: write/);
});
test('valid request sends bounded public evidence and exact SHA, not the full issue or arbitrary files',async()=>{
 const x=setup();await x.run();assert.equal(x.requests.length,1);assert.equal(x.requests[0].opts.headers['x-goog-api-key'],'test-key-not-real');assert.ok(!x.requests[0].url.includes('test-key'));
 const d=input(x);assert.equal(x.reads[0].ref,x.pr.head.sha);assert.match(d.evidence.code,/1: const one/);assert.match(d.evidence.reports[0],/synthetic observation/);assert.ok(!JSON.stringify(d).includes('DO NOT FORWARD FULL ISSUE'));assert.ok(!d.evidence.patches.includes('.env'));
 assert.equal(json(x).generationConfig.maxOutputTokens,1200);assert.match(x.posted[0],/غير متحقق مستقلاً/);assert.match(x.posted[0],/100\/20/);
});
test('plain request does not automatically send raw reports or issue body',async()=>{const x=setup('@gemini check general technical proposal');await x.run();assert.equal(x.requests.length,1);assert.equal(input(x).evidence.reports.length,0);assert.equal(input(x).evidence.code,'');assert.equal(input(x).evidence.patches,'')});
test('team command records queue but does not claim other assistants accepted',async()=>{const x=setup('@team pr:7 evaluate');await x.run();assert.equal(x.requests.length,1);assert.match(x.posted[0],/قائمة الانتظار/);assert.equal(x.posted.length,2)});
for (const command of ['@gemini '+ 'x'.repeat(1801),'@gemini pr:7 reports:123,2,3,4','@gemini lines:app.js:1-300','@gemini lines:secrets.js:1-2','@gemini customer example@example.com'])test('blocks unsafe input: '+command.slice(0,45),async()=>{const x=setup(command);await x.run();assert.equal(x.requests.length,0);assert.match(x.posted[0],/متوقف قبل إرسال الطلب/)});
test('private repo refused',async()=>{const x=setup();x.github.rest.repos.get=async()=>({data:{private:true}});await x.run();assert.equal(x.requests.length,0)});
test('fork PR refused',async()=>{const x=setup();x.pr.head.repo.full_name='someone/fork';await x.run();assert.equal(x.requests.length,0)});
test('report from arbitrary commenter refused',async()=>{const x=setup();x.github.rest.issues.getComment=async()=>({data:{issue_url:'https://api.github.com/repos/talalalshamsi/print3d-calc/issues/5',user:{login:'other'},body:'Participant: Claude'}});await x.run();assert.equal(x.requests.length,0)});
test('report from unrelated issue refused',async()=>{const x=setup();x.github.rest.issues.getComment=async()=>({data:{issue_url:'https://api.github.com/repos/talalalshamsi/print3d-calc/issues/8',user:{login:'talalalshamsi'},body:'Participant: Claude'}});await x.run();assert.equal(x.requests.length,0)});
test('provider 429 has no retry or raw error disclosure',async()=>{const x=setup();let calls=0;x.sandbox.fetch=async()=>{calls++;return {ok:false,status:429,json(){throw Error('do not read raw body')}}};await x.run();assert.equal(calls,1);assert.match(x.posted[0],/429/);assert.match(x.posted[0],/لم تتم إعادة الطلب/)});
test('API key missing: no API request',async()=>{const x=setup();x.sandbox.process.env.GEMINI_API_KEY='';await x.run();assert.equal(x.requests.length,0);assert.match(x.posted[0],/مفتاح Gemini غير مهيأ/)});
test('reply mentions neutralized and sensitive reply not published',async()=>{const x=setup('@gemini test');x.sandbox.fetch=async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:'@team run again'}]}}]})});await x.run();assert.ok(x.posted[0].includes('＠team'));assert.ok(!x.posted[0].includes('@team'));const y=setup('@gemini test');y.sandbox.fetch=async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:'example@example.com'}]}}]})});await y.run();assert.match(y.posted[0],/لم ينشر التقرير/);assert.ok(!y.posted[0].includes('example@example.com'))});

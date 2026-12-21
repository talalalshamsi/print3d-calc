import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Binds the transformation to the exact deployed source inspected 2026-12-20.
// Normalize line endings from the Cloudflare multipart source download only.
export const BASELINE_SHA256='08944bd62706514db4029cab5a99f1ccc35b78703d585bd967c4827076cbdb98';
const digest=s=>createHash('sha256').update(s).digest('hex');
function replaceExactly(s,from,to){
  if(s.split(from).length!==2)throw new Error('Expected exactly one worker integration point');
  return s.replace(from,to);
}
export function prepareWorker(original,authSource){
  let s=original.replace(/\r\n/g,'\n');
  if(digest(s)!==BASELINE_SHA256)throw new Error('Worker baseline changed; inspect and rebase before preparing any candidate');
  const auth=replaceExactly(replaceExactly(authSource,'export async function evaluateInboxCredential','async function evaluateInboxCredential'),'export async function readSyncInbox','async function readSyncInbox');
  s=replaceExactly(s,"'Access-Control-Allow-Headers':'Content-Type, Authorization'","'Access-Control-Allow-Headers':'Content-Type, Authorization, X-INCIRA-SYNC'");
  s=replaceExactly(s,'const enc=new TextEncoder();',auth+'\nconst enc=new TextEncoder();');
  s=replaceExactly(s,'    try{\n\n      // HEALTH CHECK','    try{\n\n      // Dedicated read-only contract; rejected before any database calls.\n      const syncAuth=await evaluateInboxCredential(req,env,path);\n      if(syncAuth.mode===\'reject\')return json({error:syncAuth.error},syncAuth.status);\n      const syncReadOnly=syncAuth.mode===\'read-only\';\n\n      // HEALTH CHECK');
  s=replaceExactly(s,'if(!await authorized(req,env))','if(!syncReadOnly&&!await authorized(req,env))');
  s=replaceExactly(s,"        // ADMIN INBOX", `        // Dedicated read-only inbox: deterministic paged reads.
        if(syncReadOnly){
          const result=await readSyncInbox(req,env,syncAuth.scope);
          return json(result.body,result.status);
        }

        // ADMIN INBOX`);
  return s;
}
const current=fileURLToPath(import.meta.url);
if(process.argv[1]&&path.resolve(process.argv[1])===current){
  if(process.argv.length!==4)throw new Error('Usage: node worker-contract/prepare-worker.mjs original-worker.mjs candidate-worker.mjs');
  const original=readFileSync(process.argv[2],'utf8');
  const auth=readFileSync(new URL('./read-only-auth.mjs',import.meta.url),'utf8');
  const candidate=prepareWorker(original,auth);
  writeFileSync(process.argv[3],candidate,{flag:'wx'});
  console.log('Candidate created. SHA256: '+digest(candidate)+'; no deployment performed.');
}

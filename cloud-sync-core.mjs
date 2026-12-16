// INCIRA cloud sync foundation. Not loaded by the production app.
// Pass the modular Firestore SDK and a signed-in Firebase user.
export const SYNC_KEYS = Object.freeze({
 settings:"p3dcalc_set_v4", materials:"p3dcalc_mats_v1",
 printers:"p3dcalc_printers_v1", spools:"p3dcalc_spools_v1",
 jobs:"p3dcalc_jobs_v1", log:"p3dcalc_log_v1", shop:"p3dcalc_shop_v1",
 products:"p3dcalc_products_v1", expenses:"p3dcalc_expenses_v1",
 invoices:"p3dcalc_invoices_v1", logo:"p3dcalc_logo_v1"
});
const fields=Object.keys(SYNC_KEYS);
const limit=750000;
export function captureLocal(storage){
 const data={};
 for(const key of fields){
   const raw=storage.getItem(SYNC_KEYS[key]);
   if(raw!==null) JSON.parse(raw); // refuse malformed data instead of replacing it
   data[key]=raw;
 }
 return data;
}
function validate(data){
 if(!data||typeof data!=="object")throw new Error("INVALID_SNAPSHOT");
 for(const key of fields){
   const raw=data[key];
   if(raw!==null&&typeof raw!=="string")throw new Error("INVALID_FIELD:"+key);
   if(raw!==null){
     JSON.parse(raw);
     if(new TextEncoder().encode(raw).length>limit)throw new Error("FIELD_TOO_LARGE:"+key);
   }
 }
}
export function cloudStore({sdk,db,auth}){
 function refs(){
   const user=auth.currentUser;
   if(!user)throw new Error("SIGN_IN_REQUIRED");
   const uid=user.uid;
   const root=sdk.doc(db,"inciraUsers",uid);
   const docs=fields.map(k=>sdk.doc(db,"inciraUsers",uid,"sections",k));
   return {uid,root,docs};
 }
 function guard(uid){if(auth.currentUser?.uid!==uid)throw new Error("ACCOUNT_CHANGED")}
 async function read(){
   const {uid,root,docs}=refs();
   return sdk.runTransaction(db,async tx=>{
     guard(uid);
     const head=await tx.get(root);
     if(!head.exists())return null;
     const revision=head.data().revision;
     if(!Number.isSafeInteger(revision)||revision<1)throw new Error("INVALID_REVISION");
     const snapshots=await Promise.all(docs.map(d=>tx.get(d)));
     const data={};
     snapshots.forEach((s,i)=>{
       if(!s.exists()||s.data().revision!==revision)throw new Error("INCOMPLETE_SNAPSHOT");
       data[fields[i]]=s.data().json;
     });
     validate(data);guard(uid);
     return {revision,data};
   });
 }
 // expectedRevision=0 explicitly initializes an empty cloud account.
 // Concurrent or stale writes are rejected, never silently merged.
 async function commit(data,expectedRevision){
   validate(data);
   if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new Error("INVALID_BASE");
   const {uid,root,docs}=refs();
   return sdk.runTransaction(db,async tx=>{
     guard(uid);
     const head=await tx.get(root);
     const current=head.exists()?head.data().revision:0;
     if(current!==expectedRevision)throw new Error("SYNC_CONFLICT");
     const revision=current+1;
     if(!Number.isSafeInteger(revision))throw new Error("INVALID_REVISION");
     docs.forEach((d,i)=>tx.set(d,{revision,json:data[fields[i]]}));
     tx.set(root,{revision,schema:1,updatedAt:sdk.serverTimestamp()});
     return revision;
   });
 }
 function watch(onRevision,onError){
   const {uid,root}=refs();
   return sdk.onSnapshot(root,s=>{
     if(auth.currentUser?.uid!==uid)return;
     if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;
     onRevision(s.exists()?s.data().revision:0);
   },onError);
 }
 return {read,commit,watch};
}

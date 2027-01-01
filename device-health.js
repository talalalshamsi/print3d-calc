/* INCIRA PRO 9.0.6: device health.
   1) Ask the browser to keep this device's data (persistent storage), so
      Safari/Chrome do not clear it on their own when space runs low or the
      site is not opened for a while.
   2) Notice when the automatic website-order sync keeps failing, so the
      owner sees one clear line on the home screen instead of orders silently
      not arriving.
   No network, no timers, no data leaves the device. */
(function(root,factory){
  const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.IncDeviceHealth=api;
})(typeof self!=="undefined"?self:this,function(){
  "use strict";
  // Ask once per app start. persisted() is checked first so an already
  // protected device is never asked again.
  async function persistStorage(nav){
    const s=nav&&nav.storage;
    if(!s||typeof s.persist!=="function"||typeof s.persisted!=="function")return "unsupported";
    try{
      if(await s.persisted())return "persisted";
      return (await s.persist())?"granted":"denied";
    }catch(e){return "error"}
  }
  function storageLine(state,standalone){
    if(state==="persisted"||state==="granted")return {ok:true,text:"المتصفح يحمي بيانات هالجهاز من المسح التلقائي ✓"};
    if(state==="denied"&&!standalone)return {ok:false,text:"ثبّت التطبيق على الشاشة الرئيسية عشان المتصفح ما يمسح بياناتك لو ما فتحته كم يوم. وخذ نسخة احتياطية كل أسبوع."};
    if(state==="denied")return {ok:false,text:"المتصفح ما وافق يحمي بيانات هالجهاز من المسح التلقائي. خذ نسخة احتياطية كل أسبوع."};
    return {ok:false,text:"ما قدرنا نتأكد إن المتصفح يحمي بيانات هالجهاز. خذ نسخة احتياطية كل أسبوع."};
  }

  // Automatic sync runs on open, on return to the app and every 3 minutes.
  // A single failed try is normal (weak signal, the device waking up), so the
  // line shows only after 3 failed tries in a row spread over 30 minutes.
  const FAIL_MIN=3, FAIL_AFTER_MS=30*60*1000;
  // "permission" and "unconfigured" mean sync is not meant to run here.
  const IGNORE=new Set(["permission","unconfigured"]);
  const EMPTY=Object.freeze({fails:0,firstFailAt:0,lastFailAt:0,lastOkAt:0,reason:""});
  const num=v=>Number.isSafeInteger(v)&&v>=0?v:0;
  function clean(state){
    const s=state&&typeof state==="object"&&!Array.isArray(state)?state:{};
    return {fails:num(s.fails),firstFailAt:num(s.firstFailAt),lastFailAt:num(s.lastFailAt),lastOkAt:num(s.lastOkAt),reason:typeof s.reason==="string"?s.reason.slice(0,20):""};
  }
  function noteSync(state,res,now){
    const s=clean(state);now=num(now);
    if(res&&res.ok===true)return {...EMPTY,lastOkAt:now};
    const reason=res&&typeof res.reason==="string"?res.reason:"connection";
    if(IGNORE.has(reason))return s;
    return {fails:s.fails+1,firstFailAt:s.firstFailAt||now,lastFailAt:now,lastOkAt:s.lastOkAt,reason:reason.slice(0,20)};
  }
  const REASON={
    device:"دخول هالجهاز انتهى. ادخل من الإعدادات ← أجهزتي.",
    unsupported:"الخادم رفض مفتاح هالجهاز. ادخل من الإعدادات ← أجهزتي من جديد.",
    unauthorized:"مفتاح القراءة غير مقبول. أدخله من جديد من «مزامنة الآن».",
    expired:"مفتاح القراءة انتهت صلاحيته. أدخله من جديد من «مزامنة الآن».",
    storage:"مساحة التخزين في هالجهاز ممتلئة. خذ نسخة احتياطية ووفّر مساحة.",
    connection:"ما قدرنا نوصل للخادم. تأكد من الإنترنت واضغط «مزامنة الآن»."
  };
  function since(ms){
    const m=Math.max(1,Math.round(ms/60000));
    if(m<60)return m+" دقيقة";
    const h=Math.round(m/60);
    if(h<48)return h+" ساعة";
    return Math.round(h/24)+" يوم";
  }
  function syncAlert(state,now){
    const s=clean(state);now=num(now);
    if(s.fails<FAIL_MIN||!s.firstFailAt||now-s.firstFailAt<FAIL_AFTER_MS)return null;
    const from=s.lastOkAt||s.firstFailAt;
    return {reason:s.reason,text:"طلبات الموقع ما وصلت لهالجهاز من "+since(now-from)+". "+(REASON[s.reason]||REASON.connection)};
  }
  return {persistStorage,storageLine,noteSync,syncAlert,clean,FAIL_MIN,FAIL_AFTER_MS};
});

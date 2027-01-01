// غيّر رقم النسخة كل ما تعدّل ملفات التطبيق عشان الجوال ينزّل التحديث
const VERSION = "v91";
const CACHE = "p3dcalc-" + VERSION;
const CORE = [
  "./", "./index.html", "./styles.css", "./app.js", "./owner-core.js", "./finance-check.js", "./device-health.js", "./catalog-pricing.js", "./pro.js", "./whatsapp-guard.js", "./ledger-core.js", "./spool-label.js", "./smart-scanner.js", "./i18n.js", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png",
  "./apple-touch-icon.png", "./favicon-32.png", "./logo-incira.webp",
  "./plex-ar-400.woff2", "./plex-ar-600.woff2", "./plex-ar-700.woff2",
  "./qrcode.min.js", "./jsqr.min.js", "./model3d.js", "./fflate.min.js", "./order.html", "./order.js", "./about.html",
  "./smart-ocr/preprocess.js", "./smart-ocr/tesseract.min.js", "./smart-ocr/worker.min.js", "./smart-ocr/tesseract-core-lstm.js",
  "./plex-la-400.woff2", "./plex-la-600.woff2", "./plex-la-700.woff2",
  "./tajawal-400.woff2", "./tajawal-500.woff2", "./tajawal-700.woff2", "./amiri-700.woff2"
];

// أصول OCR الثقيلة (نواة Tesseract وبيانات اللغة): تُخزّن عند التثبيت محاولةً
// فردية متسامحة — فشل أيٍّ منها لا يكسر تثبيت التطبيق، وتُجلب عند أول استخدام.
const OCR_ASSETS = [
  "./smart-ocr/tesseract-core-lstm.wasm", "./smart-ocr/eng.traineddata.gz"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)
    .then(() => Promise.all(OCR_ASSETS.map(u => c.add(u).catch(() => {}))))
    .then(() => self.skipWaiting())));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("p3dcalc-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // الصفحة نفسها: من النت أولاً، وإذا ما فيه نت من الكاش
  // كل صفحة تنحفظ باسمها (index و order و about)، عشان رابط الطلب ما ياخذ مكان الحاسبة
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(r => {
        if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
        return r;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("./index.html")))
    );
    return;
  }

  // باقي الملفات والخطوط: من الكاش أولاً، وتتحدث في الخلفية
  if (url.origin === location.origin || url.hostname.endsWith("gstatic.com") || url.hostname.endsWith("googleapis.com")) {
    e.respondWith(
      caches.match(req).then(hit => {
        const net = fetch(req).then(r => {
          if (r && (r.ok || r.type === "opaque")) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
          return r;
        }).catch(() => hit);
        return hit || net;
      })
    );
  }
});

// V8.7: new-order notifications. The text is generic (no customer data on the
// lock screen); a tap opens that order's card in the app (#order/<reference>).
const REF_RE = /^[A-Za-z0-9-]{1,64}$/;
self.addEventListener("push", e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (err) { p = {}; }
  const ref = typeof p.ref === "string" && REF_RE.test(p.ref) ? p.ref : "";
  const body = p.test ? "إشعار تجريبي من INCIRA PRO" : p.source === "whatsapp" ? "استفسار جديد على واتساب — افتح الطلب" : "وصلك طلب جديد من الموقع — افتح الطلب";
  const url = new URL(ref ? "./#order/" + ref : "./#home", self.registration.scope).href;
  const jobs = [self.registration.showNotification("INCIRA", { body, icon: "./icon-192.png", tag: ref || "incira-order", data: { url, ref } })];
  if (Number.isInteger(p.count) && p.count >= 0 && self.navigator.setAppBadge) jobs.push(self.navigator.setAppBadge(p.count).catch(() => {}));
  e.waitUntil(Promise.all(jobs));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const data = e.notification.data || {};
  const ref = typeof data.ref === "string" && REF_RE.test(data.ref) ? data.ref : "";
  const url = new URL(ref ? "./#order/" + ref : "./#home", self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = wins.find(c => c.url.startsWith(self.registration.scope) && !/\/(order|about)\.html/.test(new URL(c.url).pathname));
    if (app) { app.postMessage({ type: "open-order", ref }); return app.focus(); }
    return self.clients.openWindow(url);
  })());
});

// غيّر رقم النسخة كل ما تعدّل ملفات التطبيق عشان الجوال ينزّل التحديث
const VERSION = "v33";
const CACHE = "p3dcalc-" + VERSION;
const CORE = [
  "./", "./index.html", "./styles.css", "./app.js", "./catalog-pricing.js", "./pro.js", "./i18n.js", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png",
  "./apple-touch-icon.png", "./favicon-32.png", "./logo-incira.webp",
  "./plex-ar-400.woff2", "./plex-ar-600.woff2", "./plex-ar-700.woff2",
  "./qrcode.min.js", "./jsqr.min.js", "./model3d.js", "./fflate.min.js", "./order.html", "./order.js", "./about.html",
  "./plex-la-400.woff2", "./plex-la-600.woff2", "./plex-la-700.woff2",
  "./tajawal-400.woff2", "./tajawal-500.woff2", "./tajawal-700.woff2", "./amiri-700.woff2"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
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

/* INCIRA PRO — OCR worker wrapper (Tesseract.js, fully on-device).
 *
 * The stock Tesseract worker fetches "eng.traineddata.gz" from langPath.
 * The language data ships inside this repository as base64 text
 * (lang/eng.traineddata.gz.b64) because the repository write channel is
 * text-only; this wrapper decodes it on the device and answers that single
 * fetch locally. Every other request passes through untouched, and no
 * network service is ever contacted for OCR: the engine, its WebAssembly
 * core and the language data are all files of this app.
 */
"use strict";

const nativeFetch = self.fetch.bind(self);
let langBytesPromise = null;

function langBytes() {
  if (!langBytesPromise) {
    const b64Url = new URL("lang/eng.traineddata.gz.b64", self.location.href).href;
    langBytesPromise = nativeFetch(b64Url)
      .then(r => { if (!r.ok) throw new Error("lang-data"); return r.text(); })
      .then(b64 => {
        const bin = atob(b64.replace(/\s+/g, ""));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
      });
  }
  return langBytesPromise;
}

self.fetch = function (input, init) {
  const url = typeof input === "string" ? input : (input && input.url) || "";
  if (/\/eng\.traineddata\.gz($|\?)/.test(url)) {
    return langBytes().then(bytes => new Response(bytes, {
      status: 200,
      headers: { "Content-Type": "application/gzip" }
    }));
  }
  return nativeFetch(input, init);
};

importScripts("tesseract-worker.min.js");

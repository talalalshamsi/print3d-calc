# INCIRA Smart Scanner — 8.12.6 / sw v72
29 Dec 2026 · draft only · base main 3f5ee3fb0d22641cf7a73f4ba3fc0bd4bdd910c9 (8.11.7)

Talal confirmed that the isolated trial at https://smart-scanner.incira-vision-test-8125.pages.dev/?v=2 on his iPhone populated fields without copy/paste and stored PLA Red and ABS White (1000 g each) in its TEST inventory. That confirms the local enhanced OCR flow, not the Apple Shortcuts return mechanism.

## Provenance and scope
- The six runtime assets in smart-ocr/ are byte-for-byte copies of the tested trial v2 (including trained data, WASM, engine, worker and preprocessing). The parser is copied with only final blank-line normalization. Licenses are included. Regression tests pin the integrated SHA-256. No uploaded images or trial records in this repository.
- smart-scanner.js adapts the trial's 1440px grayscale preprocessing, grid-rule removal, 2x enlargement, Tesseract local recognition with PSM 3 and conditional PSM 11/original-image fallback. A worker, timeouts and AbortController guard stale work. All resources are served from the application's own origin; no OCR API, paid key or Shortcut.
- The existing purchase sheet takes camera or gallery images directly, fills known material, color, net weight, and shows detected diameter, temperature and brand as advisory text (not new inventory schema fields). User edits are preserved, new scans clear earlier unedited suggestions, missing material/color/weight requires explicit completion.
- The existing purchase transaction remains the sole save route; there is no trial inventory import. Existing manual purchase and manual text extraction remain available. Price is recalculated from the selected material/weight unless manually edited. Close/reselect cancels the old scan, save is disabled during reading and never automatic.
- Old OCR vendor files remain in the tree for compatibility/rollback but are no longer in the new service worker's precache. New lightweight assets cached as core; heavier WASM and traineddata are opportunistically cached, so offline needs those files to be cached first. No server or ledger schema changes.
- This is an alternative to the overlapping #76/#77 and paid #75 / Worker #15, not a stack on them. Do not merge the competing paths together.

## Checks and remaining gate
Run node --test tests/*.test.cjs, the existing qa/jsdom-smoke.cjs, qa/smart-scanner-e2e.cjs, qa/ledger-e2e.cjs and qa/print-inbox-e2e.cjs (with JSDOM_PATH and matching WORKER_DIR), and qa/upgrade-smoke.cjs from current main.
Results: Node 509/509; application smoke 135/135; scanner DOM 16/16; ledger 64/64; SimplyPrint 10/10; upgrade 19/19.

Local direct execution of the exact vendored WASM core and preprocessing produced ABS / White / 1000 g / 1.75 mm / 230–270 C on Talal's previous label image and PLA / Red / 1000 g / 1.75 mm / 195–220 C on a synthetic label; those inputs are not committed. This is a core execution, not the integrated iPhone browser. The DOM QA exercises actual application wiring using simulated OCR responses. A Chromium executable was unavailable in the local environment. Sara must test the integrated candidate on an actual iPhone installed PWA, including offline after precache, retake/cancel, and no auto-save. Do not write test entries to production or merge/publish until the owner authorizes.

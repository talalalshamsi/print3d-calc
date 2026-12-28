# INCIRA PRO — Apple Vision label scanner (8.12.3 / SW v69)

Alternative to paid cloud label reading (app PR #75 and worker PR #15). This draft starts from main 3f5ee3f (8.11.7) and changes only the existing app. **Do not merge both app alternatives without a fresh reconciliation/review.** Existing local Tesseract and manual text entry remain available. No Worker changes or new provider.

## iPhone setup (the existing shortcut)
The shortcut name must be exactly **INCIRA Label Scanner**. The user's existing shortcut already demonstrates that Apple's on-device recognition reads a real Hyper ABS label.

Use this English instruction when editing the existing shortcut; do not duplicate it:

> Edit my existing shortcut “INCIRA Label Scanner”. Keep the current photo selection or camera action and Extract Text from Image. Copy the extracted text to the clipboard. Only if Shortcut Input matches the full regular expression ^https://talalalshamsi\.github\.io/print3d-calc/(index\.html)?#vision/[0-9a-f]{32}/$ (use Match Text), URL-encode the extracted text (not the input), concatenate Shortcut Input followed immediately by the URL-encoded text, and open that URL. Otherwise show the extracted text and do not open a URL. Do not send the photo or text to an online service. Do not use Get Contents of URL. Do not add items to stock.

The app launch passes only a same-origin URL with a random five-minute, one-use nonce as a fragment prefix. Do not accept arbitrary input from unknown callers: execute this shortcut from the INCIRA button or run it without input. The text is appended to the URL fragment, not a query parameter. The app accepts the return only while the originating sheet is still open, with the current matching nonce. It immediately removes the fragment. If iOS opens Safari rather than the same installed PWA window, or the app restarts, the return is safely rejected: return to the original INCIRA screen and tap **Import copied text**. That button reads the clipboard only on an explicit tap; if iOS denies access, paste into the existing text box and tap Extract. No direct Apple Vision API is exposed by the PWA.

## Acceptance on the real iPhone
1. Update the installed app, check 8.12.3, open Stock > Add spools.
2. Tap Scan with Apple Vision and select the same Hyper ABS label. The app must propose ABS, White, 1000 g, and the ABS per-kg suggested price; the inventory must not change.
3. Try airplane mode, a 500 g label, cancel, a second scan after selecting another photo, a manual price edit, closing/reopening, and clipboard permission denial. Confirm the original PWA's data remains present; never add a duplicate stock in an unrelated Safari context.
4. Verify that the app returns to the same sheet without manual copy/paste; if iOS routes to Safari or the app is restarted, the explicit local clipboard fallback is expected. Verify no raw label remains in the address after a valid return.
5. Confirm one Add to stock press saves exactly one record.

## Verification (local, not a release)
- Baseline: 507/507 unit tests.
- Draft: 513/513 unit tests, including nonce, expiry, wrong nonce, replay, decoding, input length and local-only protocol.
- Real app in jsdom with simulated clipboard/return: 15/15, including owner's actual sample, 500 g pricing, preserving manual edits, preventing stale results and saving only by explicit confirmation.
- Regression: DOM smoke 135/135, app + current Worker / shared ledger 64/64 and SimplyPrint 10/10 (in-memory SQLite), upgrade from 8.11.7 19/19.
- Physical handset and visual browser checks remain pending: Chromium executable was unavailable in the local environment. No real iOS end-to-end return, live production, paid API or live Worker usage tested.
- Existing application data schema untouched. Roll back by reverting this isolated commit before release, or to prior app and service-worker version if released by Talal.

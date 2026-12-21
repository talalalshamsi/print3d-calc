# INCIRA PRO V8.6.1 — read-only website-order integration

> **Status, 21 December 2026.** The read-only contract below is deployed. The Worker's real source now lives in the private repository `talalalshamsi/incira-orders-worker` (`worker-final.js`), which is the source of truth. `prepare-worker.mjs` and its fixed `BASELINE_SHA256` are kept on purpose as an audit record of the one-time transformation from the 2026-12-20 baseline: the test that it refuses any other source is a safety guard and stays. Do not update the baseline hash to make a newer Worker pass; review changes in `incira-orders-worker` instead. `read-only-auth.mjs` here and the matching block in `worker-final.js` must stay the same text (incira-orders-worker PR #1 brings them back in line; its `test-request-sync.mjs` checks the behaviour).

The existing Cloudflare Worker `incira-orders-api` was inspected read-only on 2026-12-20. Its deployed admin inbox accepted only the full admin credential and returned the newest 200 records. No production code, configuration, credentials, or D1 data were modified.

## Review candidate
- Source fingerprint: SHA-256 `08944bd62706514db4029cab5a99f1ccc35b78703d585bd967c4827076cbdb98` (LF-normalized downloaded Worker source).
- `read-only-auth.mjs`: complete least-privilege authorization and bounded keyset pagination.
- `prepare-worker.mjs`: deterministic transformer that refuses any baseline drift and writes a complete single-module candidate without overwriting an existing output file.
- `test-candidate.mjs`: integration checks against the complete candidate with an in-memory synthetic D1 double.
- `test-end-to-end.mjs`: exact client and Worker linked via an actual in-memory SQLite database (Node 24); verifies 405 synthetic orders, tied timestamps, no inventory/source writes, interrupted pagination, and retries.

The private deployed source and full generated candidate are NOT committed to this public repository. To reproduce the candidate, use the verified Cloudflare Worker source (only the JavaScript module, not the multipart transport wrapper), then:
```sh
node worker-contract/prepare-worker.mjs /private/original-worker.mjs /private/candidate-worker.mjs
node --check /private/candidate-worker.mjs
node worker-contract/test-candidate.mjs /private/candidate-worker.mjs
node worker-contract/test-end-to-end.mjs /private/candidate-worker.mjs
node --test tests/*.test.cjs
```
Expected candidate SHA-256: `3bc4455fa97a167956926373ecaa9ac0a26dfa935463f676975988f9a3b82e22`.

## Contract and owner-controlled activation

The Worker candidate checks `X-INCIRA-SYNC: 1` and a dedicated environment secret `SYNC_READ_TOKEN` (at least 32 characters, generated randomly, never stored in Git or client storage). The full administration credential is explicitly refused for marked sync; legacy administrator clients retain their existing behavior. An optional `SYNC_READ_TOKEN_EXPIRES_AT` accepts an ISO timestamp; expired/malformed timestamps fail closed. The dedicated credential permits only GET /admin/inbox. Any other route presented with that credential is refused before database access. Allowlisted CORS origins and no-store responses are maintained. Success includes `scope: "inbox:read"` and a nullable `nextCursor`.

The PRO client pins the existing Worker origin, requires the read-only scope, follows the opaque cursor, and atomically saves only after the final page. A repeated/invalid cursor, network failure, timeout, or page cap aborts the *entire* attempt without advancing the dedupe watermark. The Worker uses 200-row pages and stable (created_at, id) ordering with bound SQL parameters. The app caps a sync attempt at 100 pages or 12 seconds; a very large/slow inbox will safely refuse the attempt rather than import a partial batch. Manual file import remains available. Imported records are unpriced pending drafts; no inventory deduction or order confirmation occurs.

**Do not deploy this candidate automatically.** Before owner approval: independent review, real browser/iPhone testing with synthetic data, and a staging rehearsal using an isolated test D1 binding and a fresh restricted secret. Confirm the deployed Worker source fingerprint is still the reviewed baseline, preserve rollback version and existing bindings, and obtain owner approval for both server and client deployment. Deploy reviewed Worker before client, then test the restricted key with an isolated test order; never use the admin key in INCIRA PRO. Do not publish actual secrets or customer data. No paid products or changes to existing services were required.

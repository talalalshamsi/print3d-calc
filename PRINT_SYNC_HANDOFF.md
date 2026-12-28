# INCIRA PRO — وارد طبعات (draft, 2026-12-28)
Proposed version 8.11.7 / service worker v66. Restacked onto main afe6fb595cd3b9092c428c01fb8d52453e911645 (8.11.6: #72 OCR, then #74 clean replacement for #71 stock guards). Four mechanical version conflicts resolved; OCR assets remain unchanged and verified against Git blobs. Talal alone merges/releases. Sultan to review the updated exact heads.
Home owner card → completed prints → choose order → «ربط وخصم». Confirmation means one completed plate fulfills the entire order. One assigned spool only; ambiguous/multicolor jobs stay in the inbox. Server writes once; phone syncs the existing ledger, does not independently subtract stock. An old estimate is reconciled by delta. If sync, data versions, snapshot or authorization changed, no confirmation is sent/accepted. No auto linking, print control, failure/AI alerts, webhook or Zapier.
Server companion repository: incira-orders-worker / PRINT_SYNC_HANDOFF.md. Never enter SimplyPrint API key in the app. Upgrade all synced devices before enabling the server; old app versions are blocked from writing print-linked records. Existing manual weighing is retained. For a print-linked order only, the existing failed-print prefill and a stale open failure sheet are blocked to avoid charging the same completed print twice; unrelated manually entered additional waste remains available. Not tested on real iPhone, actual D1 or SimplyPrint; test fixtures only. Do not merge until independent review and owner approval.

API contract: https://apidocs.simplyprint.io/llms.txt → GetPaginatedPrintJobs, full reference https://apidocs.simplyprint.io/. The owner reports a successful trial print in SimplyPrint; no real response or API key has been accessed by development.

## Local evidence — restacked tree
Node 24.24.0, synthetic data only:
- `node --test tests/*.test.cjs`: 507/507, including OCR and inventory guards; 2 new cross-feature tests.
- `JSDOM_PATH=/path/node_modules/jsdom node qa/jsdom-smoke.cjs .`: 135/135.
- `JSDOM_PATH=/path/node_modules/jsdom WORKER_DIR=/path/incira-orders-worker node qa/ledger-e2e.cjs .`: 64/64.
- Same environment, `node qa/print-inbox-e2e.cjs .`: 10/10. Real app/Worker + in-memory SQLite, mocked provider. 100→70 g, ready, paid 5 and price 20 unchanged, one stock movement.
- Negative control on the same three-way merge before the compatibility guard: both new tests fail (one stale sheet deducts to 940 instead of 970). Both pass after the guard; independent manual waste still works.
- All files that do not belong to the feature diff match main's Git blobs. No real device, live D1, live SimplyPrint response or CI result inferred from these runs.

# INCIRA Nexus — one command, four role tickets

## Draft / not activated
This is a task queue in GitHub, not a paid AI dispatcher. It never calls Gemini, Claude, Muse or OpenAI APIs. It does not modify the app, assign identities, change permissions, merge or deploy. GitHub Actions availability/limits depend on repository settings. The existing Gemini workflow is separate; do not use its commands as queue commands.

After owner review and approval of this workflow on the default branch, in Issue #5 write exactly:
- `/nexus queue pr:13` — create four distinct role tickets for the current immutable PR revision, or reuse existing tickets for that revision.
- `/nexus status pr:13` — inspect existing role tickets, without creating missing tickets.

Before activation, the workflow will not run from issue comments. Seed tickets may be created directly with the same marker format. Commands are restricted to the repository owner, Issue #5, exact syntax, and an open same-repository PR. No free-text instructions are sent to external services. Changed PR head SHA means a new review target. Old issues remain as historical evidence, so close or supersede old tickets deliberately. Commands are serialized; after interrupted runs reissue the command to create only missing tickets. GitHub Actions concurrency may replace a pending run, so check the summary before assuming a command completed.

## Hand-off and receipt
Each ticket is a *logical* role, not an authenticated agent account. An agent must be configured to periodically read its tickets or receive a message through a separately approved integration. No ticket creation can wake an external chat by itself. Do not mark a task delivered, tested or complete simply because GitHub created it. The owner verifies a report against the exact revision before closure.

Once an agent is connected, its one-time standing instruction is to read open Nexus tickets for its role, check the revision, post CLAIMED / BLOCKED / REPORT_READY (with evidence and limits), and avoid duplicate reports. The coordinator checks for meaningful progress. Do not include real customer files or credentials. Integration authorization and any usage charges require owner approval.

## End-to-end acceptance
1. Owner command creates the four tickets once; repeating it for the same SHA creates zero extra tickets.
2. Untrusted/non-owner or malformed command creates no tickets.
3. Each independent agent acknowledges its specific ticket and submits a report tied to the SHA through an approved connector.
4. Coordinator compares reports against test evidence; owner decides whether to merge or deploy.
5. No API billing, live data, or deployment without explicit separate approval.

# E03 verification

## Results

- Workspace tests passed **571/571**, preserving all **565 baseline tests**. The focused messaging suite passed **6/6**.
- Chromium passed **70 checks** on the optimized build at 1440 px and 375 px. The release run also verified a queued composer send racing a block. The send left the message count unchanged. An earlier development run passed 62 checks across both sizes.
- Non-incremental TypeScript validation passed. The local optimized webpack build passed with network access to the existing Google Fonts dependencies.
- The optimized server returned HTTP 200 for the workspace, Brand access, portfolio and media-kit routes. The development-only demo Admin and legacy Admin redirect returned their expected HTTP 404 in the optimized build.
- The separate CCB India website's **189 passing tests** remain its previously verified baseline.

## Scenario mapping

The scenario numbers refer to the original E03 brief. The assertions in `tests/messaging.test.mjs` use actual E02 transitions and the local adapter. The Chromium harness uses fictional E01/E02 access fixtures and the real workspace UI.

- **1–12.** Both participants open the same canonical pair only after acceptance. Reciprocal opens leave storage unchanged until the first message. Pending, unconnected, cross-tenant, invalid and inactive actors fail.
- **13–28.** Both roles send. Compare stable history identifiers, exact multiline and Unicode content, sender-side projection, size and whitespace validation, safe URLs, forbidden schemes and literal markup. In Chromium, inspect the rendered links and assert no image/script elements or external HTTP requests. Domain and browser cases cover unauthorized and revoked sessions.
- **29–34.** Retry the same scoped operation and reject a changed body. Two intentional copies persist independently. Same-time messages use sequence order. Failed and repeated commands leave the event count unchanged.
- **35–45.** Inbox roles see only authorized pairs, sorted by latest eligible activity with a stable tie-breaker. Browser checks empty states, participant-name search, latest preview and pagination scroll restoration. Tests cover equal timestamps, invalid cursors, earlier pages and new sends between page reads.
- **46–53.** Incoming-only unread counts, individual Brand positions, one-conversation isolation, monotonic updates, rejection of invalid positions and persistence after reload. Chromium checks both directions and unread filtering.
- **54–68.** Removal returns read-only history. Stale revision, either directional block, reverse block, direct-ID request and inactive membership cases fail closed. Reconnection permits a new send. Chromium checks removal, block, private draft loss, unblock and loss of access at an E01 exception organization.
- **69–76.** Reopen persisted messages in both workspaces, refresh from another tab, switch org, log out, reject malformed or unsupported records and retain a failed draft until retry. Chrome simulates storage quota failure on the message namespace.
- **77–84.** Assert exact minimized event cardinality and no delivery event for read progress. Use a B10 agreement and B11 exact-version submission/approval fixture after social restrictions. The Chromium verifier opens Content Approvals after blocking. No messaging routes or controls are added to the Admin workspace. Changes are scoped to the local application.

## Browser workflow evidence

- **A and B.** Brand opens an accepted Creator connection and sends. Creator sees three unread messages, opens the thread, replies and reloads. Brand sees one incoming reply and the updated preview.
- **C.** Another Chromium tab writes a validated 68-message fixture. The open inbox refreshes, history begins at sequence 39 and loading an earlier page reveals 60 ordered messages while preserving scroll position.
- **D and E.** Remove the connection in the thread profile, verify the disabled composer and durable history, reconnect, then block. The blocked thread and unread badge disappear. A send already waiting for the local write lock is rejected when released after the block. Unblock restores eligible read-only history.
- **F.** Switch to a different Brand and sign out. Revoke an E01 exception grant while that Brand has a conversation open. The workspace and composer disappear.
- **G.** Verify multiline regional-language text, emojis, a safe link, literal markup, a valid 4,000-unit message, oversized rejection and retry after a simulated storage write failure.
- **H.** Inspect the controlled accepted campaign in Content Approvals while its conversation is blocked.

Desktop and mobile evidence — [desktop inbox](inbox-1440.png), [desktop history](thread-1440.png), [mobile inbox](inbox-375.png), [mobile history](thread-375.png).

## Benchmark methods

The [domain benchmark](benchmark.json) uses 10 measured samples after three warmups and reports medians and nearest-rank p95. It compares 100, 1,000 and 10,000 ten-message conversations against five conversations with 200, 2,000 or 20,000 messages each. The [Chromium storage benchmark](browser-storage.json) samples a single safe local record, below quota, independently of the domain-only 100,000-message datasets.

Measured on Windows x64 with Node 24.12.0 and an Intel i5-1155G7. These are process-local results. Thresholds and storage behavior vary by device.

- 100 conversations and 1,000 messages. Preparation 4.23 ms, p95 5.41 ms. Warm authorized inbox 0.1177 ms. Warm history page 0.000789 ms.
- 1,000 conversations and 10,000 messages. Preparation 44.22 ms, p95 60.03 ms. Warm authorized inbox 1.3960 ms. Warm history page 0.000546 ms.
- 10,000 conversations and 100,000 messages. Preparation 646.36 ms, p95 1096.38 ms. Warm authorized inbox 18.9891 ms. Warm history page 0.001712 ms.
- 5 conversations and 1,000 messages. Preparation 4.17 ms, p95 4.48 ms. Warm authorized inbox 0.0057 ms. Warm history page 0.000727 ms.
- 5 conversations and 10,000 messages. Preparation 45.29 ms, p95 54.73 ms. Warm authorized inbox 0.0052 ms. Warm history page 0.000475 ms.
- 5 conversations and 100,000 messages. Preparation 538.57 ms, p95 799.20 ms. Warm authorized inbox 0.0057 ms. Warm history page 0.000679 ms.

Expected O(1) pair and operation maps and latest-message access keep warm lookups independent of history size. History returns a bounded O(page size) slice. Unread lookup uses O(log incoming messages). Inbox filtering scans the participant's current E02 relationships. Sorting eligible rows costs O(C log C) for C authorized conversations. Hydration and pair-local serialization are O(M) in the number of messages in the affected record, plus its member positions. The local adapter checks the current raw record before reusing the in-memory index. Writes validate and encode only the affected pair. Cold start, unusually large pairs and repeated subscription invalidations are the primary scaling limits for this browser implementation.

The Chromium storage sample covered 68 messages and 23,567 UTF-8 bytes across 12 measured runs. Measured synchronous timings were write 0.00 ms median and 0.10 ms p95, read 0.00 ms median and 0.00 ms p95, parse 0.00 ms median and 4.40 ms p95. Timer readings of zero are below the available clock resolution. The 20,000-message pairs were measured only in Node.

Run the focused tests with `node --test tests/messaging.test.mjs`, the full suite with `node --test tests/*.test.mjs` and TypeScript with `node node_modules/typescript/bin/tsc --noEmit --incremental false`. Run `node scripts/benchmark-messaging.mjs` for domain performance. Set `CCB_BRAND_DASHBOARD_URL` to the warmed local server origin and run `node scripts/verify-messaging-browser.mjs` for both Chromium viewport sizes.

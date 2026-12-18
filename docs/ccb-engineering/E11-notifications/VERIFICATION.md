# E11 verification and evidence

Verified on 12 December 2026, India time, in the local Creator–Brand project. The tests use fictional accounts and canonical simulator journals. The separate website’s 189 passing tests are historical E01 evidence.

| Verification | Result |
|---|---|
| Baseline and new test suite | 771 passed, including 754 prior tests and 17 E11 tests |
| Focused E11 tests | 17 passed |
| TypeScript | Passed with `tsc --noEmit` |
| Next.js optimized controlled fixture | Passed |
| Local routes | Seven active routes returned HTTP 200 in both builds. The legacy Admin path returned 307 to the demo Admin in development and 404 in the optimized build, as configured. |
| Release validation | Local E07, E08, E09, E10 and E11 configurations validate. Each commercial validator explicitly blocks release. |
| Development Chromium | 88 checks at 1440 px and 375 px, including console and external HTTP checks |
| Optimized Chromium | 88 checks at 1440 px and 375 px, including console and external HTTP checks |

## Reproduce

From `project`, run `node --test tests/*.test.mjs`, `node --test tests/notifications.test.mjs`, and `node node_modules/typescript/bin/tsc --noEmit`. Set `NEXT_PUBLIC_CCB_E07_FIXTURE=controlled`, `NEXT_PUBLIC_CCB_E10_FIXTURE=controlled` and `NEXT_PUBLIC_CCB_E11_FIXTURE=controlled` for the dedicated optimized build and start. In a separate process point `CCB_BRAND_DASHBOARD_URL` at the loopback server and run `node scripts/verify-notifications-browser.mjs`. Set `CCB_E11_DEV=1` for development screenshots. Run `node scripts/validate-notifications.mjs` and the same command with `--release` to exercise both validation modes. The existing entitlement, billing, campaign-payment and finance validators were also run independently in both modes.

## Scenario evidence

| Area | Automated and browser evidence |
|---|---|
| Schema, source and duplicates | Version/route allowlist, invalid event types, immutable identities and conflict detection, delayed and out-of-order grouping, distinct effects and receipt reload in `tests/notifications.test.mjs`. The B09–B11 fixture checks accepted offer identity, linked organization and exact version; canonical billing, settlement and refund history does not count an action twice. |
| Current owner and membership | Typed Creator, Brand and Agent isolation, unauthorized open/read, source-field minimization and active applicant session in E11 tests. Chromium checks Brand, Creator, Agent and unrelated organization switches. E01/E02/E05 regression tests retain revocation, membership and safety rules. |
| Connection and conversation privacy | Chromium sends a request, opens the receiving inbox, accepts, exchanges Brand–Agent messages and opens the exact thread from its notice. Blocking suppresses access and unread projection. Creator peer accepts with messaging disabled. Message bodies stay out of recent and full notification views. |
| Admin permission | Browser enters a real local Brand access request, the regular reviewer opens its exact record, writes a private note and requests information. The applicant sees an account-status update with the grant still absent and the private note omitted. Operator sign-in, sign-out, failure visibility and controlled replay verified separately. |
| Campaign and approval | B09 receipt and selection fixtures reach the correct scopes, B11 submission opens the associated Brand execution, and approval opens the associated Creator collaboration. A currently due reminder is present before the exact approval and suppressed afterward. Execution and negotiation behavior remain covered by their full regression suites. |
| Billing | Creator receives a separate activation event from verified simulated payment and still sees the paid plan in subscription management. E08 suite covers duplicates, mandate/redirect-only handling, renewals, expiry and preserved contractual access. |
| Payments and settlement | Brand and Agent see their own collection receipts; Creator sees recognized earnings and partial settlement specifically. The additional 50,000 paise observation in a second Chromium tab changes 1,750,000 paise to the verified 1,800,000 paise target. Replaying the final snapshot leaves one completion notice. |
| Refund and operator recovery | Browser differentiates maker/checker approval from verified completion. Replay leaves one completion notice and the customer history stays functional. Job tests cover pending, claimed, running, retries, terminal/failed outcomes, expired lease fencing, blocked replay and restart from a snapshot. Redacted operator recovery succeeds once and does not execute domain commands. |
| Inbox interactions | Shared header and inbox unread count, individual and bulk reads, categories, routes, optional preferences across reload and persistence, empty/unauthorized projection, and both screen widths. Tests additionally cover bounded pagination, expiry and essential-channel policy. |
| Reminder boundaries | IST date-only conversion, January/February boundary, delayed evaluation, duplicate suppression, rescheduling, cancellation and authorization change. Browser shows an outstanding deliverable reminder and then removes it after approval. |
| Additional source invariants | Existing E04 tests cover double-blind handling, pending text, restrictions and publication; C14 tests cover consent revocation and report disclosure. E11 reads eligible E04 evidence and produces no C14 disclosure event. C08/C09 reminders are Creator-only. |
| Build and non-delivery | Closed typed internal navigation, no external HTTP in the Chromium harness, no payment/provider credential or message in projected financial/social fixtures, frozen financial release controls, and email/push simulation contract only. Direct publishing and advertising remain deferred. |

The browser scenarios inspect existing domain commits and use controlled source snapshots for B09–B11 and verified finance receipts. They are not confirmations of provider, authenticated storage, independent system audit or real transport behavior. The local worker intentionally uses one active browser origin. Detailed production guarantees and deferred decisions are in the [DA handoff](PRODUCTION-HANDOFF.md).

## Performance

Run `node scripts/benchmark-notifications.mjs`. The fixture uses 30 owners split equally among Creator, Brand and Agent, four rotating categories and a 50% immediate due rate. It measures nine samples after an initial warmup. Reported p95 is the nearest rank within those samples and is sensitive to machine load and garbage collection. The [full benchmark JSON](BENCHMARK.json) contains median and p95 for 19 measured operations at 100, 1,000, 10,000 and 100,000 records.

| Records | Notification creation, median / p95 ms | 1,000 warm unread lookups, median / p95 ms | Bounded event batch, median / p95 ms |
|---|---:|---:|---:|
| 100 | 0.2572 / 0.6168 | 0.0226 / 0.0774 | 0.5308 / 0.9803 |
| 1,000 | 2.1160 / 2.3235 | 0.0105 / 0.0581 | 0.4971 / 0.6133 |
| 10,000 | 21.1672 / 22.0689 | 0.0124 / 0.0569 | 0.5412 / 0.8306 |
| 100,000 | 840.3567 / 1122.1064 | 0.0879 / 0.1757 | 1.5005 / 5.8611 |

Event preparation, replay checks, recipient resolution and creation are separate measurements. Indexed event/key operations are amortized O(1) per event with O(n) memory; inbox index rebuild sorts O(n log n). Warm unread and pending count are O(1). Bounded page and first failure retrieval are O(page size). Single read is O(1) after authorization; bounded bulk updates touch up to 250 rows and rebuild uses the current owner history. Jobs schedule and claim via a due/lease heap with O(log n) work per inserted or claimed record, plus amortized removal of superseded entries. This is isolated in-memory performance. The 100,000 rows are never written to browser storage.

## Screenshots

| Surface | Development | Optimized |
|---|---|---|
| Header bell and recent list | [1440](dev/verification/notification-bell-1440.png) · [375](dev/verification/notification-bell-375.png) | [1440](optimized/verification/notification-bell-1440.png) · [375](optimized/verification/notification-bell-375.png) |
| Creator inbox and preferences | [1440](dev/verification/creator-inbox-1440.png) · [375](dev/verification/creator-inbox-375.png) | [1440](optimized/verification/creator-inbox-1440.png) · [375](optimized/verification/creator-inbox-375.png) |
| Event operator recovery | [1440](dev/verification/operator-recovery-1440.png) · [375](dev/verification/operator-recovery-375.png) | [1440](optimized/verification/operator-recovery-1440.png) · [375](optimized/verification/operator-recovery-375.png) |

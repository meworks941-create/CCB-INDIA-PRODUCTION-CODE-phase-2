# E08 verification

## Recorded results

- **Workspace:** 711 tests passed, with zero failures, skips or cancellations. The focused run passed 50 of 50 E08 tests.
- **Browser:** 62 checks passed in development and 62 on the optimized build. Each run covered 1440 px and 375 px. The 124 checks repeat the workflows across builds and widths. An early development run reached the harness before the server was ready and timed out. Both complete runs finished with no uncaught browser errors or external HTTP requests.
- **Build:** Standalone TypeScript and Next route-type generation passed. The optimized webpack build compiled in 9.3 seconds, finished its TypeScript step in 22.7 seconds and prerendered six pages. The workspace, Brand access, portfolio and media-kit routes returned HTTP 200. Demo Admin and the unmounted external webhook path returned HTTP 404.
- **Release:** Both development validators passed. The commercial build stopped on unapproved E07 allocations. Running the E08 commercial validator independently also failed as expected, listing missing commercial and runtime prerequisites. The optimized client chunks contained zero matches for the sandbox secret variable, client-secret header or subscription API origin.
- **Performance:** At 10,000 owners, 10,000 current-head lookups took 0.25 ms median and 0.26 ms p95. With 100,000 historical payments, 10,000 payment lookups took 0.37 ms and 0.61 ms, respectively. One thousand signed envelope verifications and normalizations took 20.04 ms and 22.93 ms. On the optimized browser, 50 localStorage round trips on a 13,867-byte fixture took 7.3 ms median on desktop and 5.7 ms on mobile. [Browser storage samples](verification/browser-storage.json)

## Test and scenario matrix

The 50 focused Node tests exercise the real ledger, standard E07 transition, transactional fault boundary, Cashfree adapter and raw-body handler. The complete workspace run includes the 661 baseline tests. E01–E07 regression coverage supplies the existing privacy, resource-authorization and accepted-obligation tests. The separate website's 189 tests remain a historical result.

| Scenario group | Concrete checks |
|---|---|
| Configuration and money | Exact INR round trips, one paisa, maximum safe integer, over-range, unsupported currency, fractional precision, exponent, negative, zero and malformed representations. Offers reject invalid scope, cadence, amount and plan. Snapshot survives a later price/version edit. The simulator ignores browser amount fields. |
| Ownership | Creator and Brand purchase flows. E01 directory plus an independent billing owner predicate. Active ordinary member, inactive membership, foreign user, foreign org and revoked principal denied. History, cancellation, checkout and foreign references checked. Browser switches FinEdge and UrbanLeaf and restores each correct history. |
| Checkout | Repeat operation and different operation for the same live commitment return the original subscription. Conflicting intent fails. Simulated provider timeout is recovered via lookup. Contract test loses the response after successful server creation and observes one POST. Abandonment and confirmed session expiry give no access. |
| Return and event ordering | Forged success and foreign query reference keep Creator Free. Verification before payment, webhook before return, repeated return, withheld success and recovery after reload each leave one funded cycle. A later lookup can recover a missing event. |
| Webhook | Independent Python HMAC vector, valid signed request, incorrect/missing signature, wrong secret, changed byte representation, future/malformed timestamp, version mismatch, late delivery, malformed body, unzoned or invalid date, unknown event and refund classification. Oversized and malformed provider responses fail. |
| Provider adapter | Injected transport observes pinned headers, reserved UUID, fixed sandbox origin, plan reference, subscription creation, individual and list lookup and cancellation. An injected hosted SDK receives only the sandbox session and redirect target. Production mode and unsafe combinations fail configuration validation. |
| Verified charge | Correct amount, applicable plan, environment, provider subscription, both payment identifiers and exact schedule are compared. AUTH, unrelated purpose, wrong amount/currency, unmatched reference, wrong environment and conflict cannot fund coverage. Missing API currency awaits corroboration by signed evidence. |
| Financial integrity | Same payment under repeated delivery, conflicting delivery reuse, duplicate success, two distinct charges for one cycle and pending→failed→success→late failure. One cycle gets one funding transaction. A failed atomic write exposes the preceding head without a new activation. |
| Lifecycle | January 31, February 29, leap anniversary and a time-zone offset. Creator and Brand renewals, stable end on replay, exclusive expiry, repeated expiration, separate cancellation request and confirmation, purchased-time preservation, new identity on resubscription and intact historical charges. |
| Recovery | Retried webhook after unavailable provider, conflicting provider observations, unmatched owner, missing delivery, idempotent refresh and deferred future cycle allocation. Uncertain cancellation uses its original idempotency key. Local restart reloads the committed revision. |
| Privacy and authorization | The paid Brand reads a published C14 profile while its unshared metric stays hidden. E02 block and E05 restriction each close the public route. An expired Creator can start existing B11 work and use safety reporting while Reports is locked. The E07 suite covers E06 hypothetical preview parity, protected security controls and fresh execution guards. |
| History and diagnostics | Stable date/reference sorting, bounded pagination and owner isolation. Customer history excludes raw provider fields. Contract tests assert sanitized transport errors and no success on failed writes. The optimized static chunks were inspected for private provider markers. |

## Browser workflows

The same runner exercises 1440 px and 375 px with fresh fictional records at each width. It checks actual UI state and persisted counts, horizontal overflow, uncaught JavaScript errors and unexpected external HTTP requests.

- **A and C.** Creator checkout, uncertain creation recovery, simulated mandate, false success return, restricted Reports and independently verified initial charge.
- **B and H.** Brand checkout uses the organization. A withheld charge leaves the Brand Free until verification. Reload and organization switching preserve isolated history.
- **D and E.** Failed charge, valid retry, one successful renewal, replay of that renewal and exactly two paid periods. A controlled clock reaches the exclusive end.
- **F and G.** Cancellation stays pending until provider confirmation. Funded coverage survives confirmation. The expired Creator retains contractual and safety access. Published profile reads still apply sharing, blocking and moderation.

[Desktop Creator billing](verification/creator-billing-1440.png) · [Mobile Creator billing](verification/creator-billing-375.png) · [Desktop Brand billing](verification/brand-billing-1440.png) · [Mobile Brand billing](verification/brand-billing-375.png)

## Benchmarks

The Node harness uses 100, 1,000 and 10,000 subscription owners and a separate 100,000-payment/delivery index. It records three warm-ups, 20 samples, batch size, median and p95. Index creation is timed separately. The browser measures actual localStorage serialization/write/read/parse in an isolated scratch key on a real fixture snapshot. Its 20 observations per viewport each contain 50 round trips. The production database and external provider were not benchmarked. [Domain and index measurements](verification/benchmark.json) · [Development browser measurements](dev/verification/browser-storage.json)

Current-state lookup and delivery/payment membership checks use indexes. An individual funded-cycle lookup is constant time. A history page costs O(page size) once the index is built. Inserting a late payment into the sorted local history can move O(n) entries. The simulator bounds records and snapshot size; serializing a commit costs O(owner fixture size). Production should use indexed append-only tables and narrow transactional writes. The provider's list endpoint may return a complete list; the adapter bounds bytes and processes a batch per call. Larger merchant histories require a verified provider cursor or a durable merchant-side inbox/index.

## Reproduction

From the Creator–Brand project with the installed Node 24 dependencies:

```powershell
node --test tests/billing.test.mjs
node --test tests/*.test.mjs
node scripts/validate-billing.mjs
node scripts/validate-billing.mjs --release
node scripts/benchmark-billing.mjs
node node_modules/next/dist/bin/next typegen
node node_modules/typescript/bin/tsc --noEmit --incremental false
```

The release command intentionally exits unsuccessfully while approvals are pending. Set `NEXT_PUBLIC_CCB_E07_FIXTURE=controlled` for a local `next dev --webpack` or `next build --webpack` followed by `next start`. In a second shell set `CCB_BRAND_DASHBOARD_URL` to the loopback server. Use `CCB_E08_RUN=dev` for the development run, or clear that variable for optimized output, then run `node scripts/verify-billing-browser.mjs`. All hosted-provider calls in tests use injected transport. No credentials are required.

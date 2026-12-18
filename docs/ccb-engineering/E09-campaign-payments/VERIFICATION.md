# E09 verification

## Final local results

| Check | Result |
|---|---|
| Full workspace suite | 736 passed, 0 failed, 0 skipped, including all 722 baseline tests and 14 E09 tests. |
| TypeScript and routes | Passed. |
| Controlled optimized webpack build | Passed with static generation and build trace collection. |
| Development Chromium | 52 checks at 1440 px and 375 px. |
| Optimized Chromium | 52 checks at 1440 px and 375 px. |
| Release validation | Fixture policy passed. Commercial E09 validation returned exit 1 with the unresolved requirements. |
| Separate website | 189 previously reported tests, historical evidence. |

## Scenario-to-evidence matrix

| Scenario family | Evidence |
|---|---|
| Accepted terms, revision, duplicate prevention, immutable allocation | `tests/campaign-payments.test.mjs` verifies accepted B10/B11 terms, rejects draft and unaccepted contracts, rejects cross-tenant operations and preserves the original allocation after a policy change. |
| Current authority and commercial isolation | Domain tests distinguish payer, Creator, Brand and independently owned Agent. Browser tests switch organization and confirm separation. The local adapter reads E01/E12 authority on each mutation under the Web Lock. |
| Exact money | Percentage, fixed and zero; deducted and additional; half-up, sub-rupee, maximum safe integer, overflow, malformed values and exact INR reconciliation. |
| Checkout and verified payment | Both payer workspaces use the regular app route. Browser returns and amount query parameters cannot credit earnings. Failed and uncertain payment flow recover on the reserved order. |
| Actual signature code and provider lookup | Injected sandbox HTTP transport checks request headers and exact decimal serialization. Signed synthetic raw bodies pass the production HMAC path. Modified bytes, wrong secrets, wrong amount, unknown order and replay receive explicit outcomes. This is controlled execution of the adapter. |
| Journal and retries | Fault injection aborts before snapshot replacement. The next lookup recovers the paid order. Late failure and duplicate payment preserve the first recognized allocation. The excess collection is posted to unallocated funds. Replay yields equal movements, summaries and outbox. |
| Vendor and split | A mismatched or unverified vendor cannot prepare a split. Production-shaped Easy Split read fixtures validate exact vendor, order, payment and amount. Test submission remains separate from confirmation and settlement. |
| Settlement and E10 | Wrong vendor reference, pending, failure, successful, duplicate and returned evidence are exercised. Refund observation preserves original payment and Creator settlement history. |
| Protected access and E08 | Earnings and payments are protected E07 surfaces. Chromium confirms financial history after E02/E05 fixture restrictions, account switch, reload and subscription expiry. E08 fixture checkout remains independent. |
| Release | E09 fixture validation succeeds. The commercial validator returns status 1 with the full unresolved prerequisites. E07 and E08 gates remain in the commercial build chain. |

## Verification commands

- `node --test tests/*.test.mjs`
- `node --test tests/campaign-payments.test.mjs`
- `node node_modules/next/dist/bin/next build --webpack` with `NEXT_PUBLIC_CCB_E07_FIXTURE=controlled`
- `node scripts/verify-campaign-payments-browser.mjs` after starting each server, with `CCB_BRAND_DASHBOARD_URL` set to its loopback URL. Set `CCB_E09_DEV=1` for the development artifact directory.
- `node scripts/benchmark-campaign-payments.mjs`
- `node scripts/validate-campaign-payments.mjs` and `node scripts/validate-campaign-payments.mjs --release`

## Benchmark method

The synthetic ledger uses 100, 1,000 and 10,000 obligations. Half the obligations contain settlement evidence, and one eighth share the measured Creator. The historical case holds 100,000 financial records. No large dataset is written to browser storage. The script records three warmups and five to fifteen measurements, including median and p95 by operation. Preparation includes materializing and indexing a clean journal. Replay includes parsing and state reconstruction. Warm Creator summary uses indexed aggregates. Pages use the party's obligation index. The Chromium harness measures small fixture serialization and local-storage overhead separately.

[Domain benchmark records](verification/benchmark.json)

| Obligations | Obligation lookup median / p95 (µs) | Warm Creator summary median / p95 (µs) | Journal reconstruction median / p95 (ms) |
|---:|---:|---:|---:|
| 100 | 0.072 / 0.157 | 0.388 / 0.731 | 12.97 / 14.65 |
| 1,000 | 0.083 / 0.275 | 0.349 / 0.575 | 171.89 / 234.83 |
| 10,000 | 0.107 / 0.527 | 0.163 / 0.216 | 1524.88 / 2303.04 |

At 100,000 historical records the warm Creator summary took 0.420 µs median and 17.101 µs p95. The history page took 79.09 µs median and 467.04 µs p95. Full journal replay is linear in the number of records. The bounded browser fixture snapshot was 11,330 bytes, with 0.108 ms desktop median and 0.118 ms mobile median per storage/serialization cycle. [Optimized Chromium storage timings](verification/browser-storage.json)

## Screenshots

| Workspace | Desktop | Mobile |
|---|---|---|
| Brand Campaign Payments | [1440 px](verification/brand-campaign-payments-1440.png) | [375 px](verification/brand-campaign-payments-375.png) |
| Agent Campaign Payments | [1440 px](verification/agent-campaign-payments-1440.png) | [375 px](verification/agent-campaign-payments-375.png) |
| Creator Earnings | [1440 px](verification/creator-campaign-earnings-1440.png) | [375 px](verification/creator-campaign-earnings-375.png) |

## Changed-file inventory

The project directory has no usable Git metadata for producing an authoritative historical diff. The E09 implementation touches the following source surfaces.

| Area | Paths relative to project |
|---|---|
| Financial domain and adapters | `lib/campaign-payments/{agreement,contracts,policy,ledger,service,simulator,local}.ts`, `lib/campaign-payments/server/cashfree.ts` |
| Shared security | `lib/billing/server/{raw-signature,cashfree}.ts` |
| Permissions and navigation | `lib/entitlements/catalog.ts`, `components/ccb/{ccb-app,sidebar,execution-workspace}.tsx` |
| UI | `components/ccb/campaign-payments.tsx` and its CSS module |
| Tests and tools | `tests/campaign-payments.test.mjs`, `scripts/{verify,benchmark,validate}-campaign-payments*.mjs`, `package.json` |
| Engineering documentation | E09 package, shared roadmap, master progress, functionality, algorithm, integration and privacy inventories |

Merchant sandbox certification, final commission and financial policy approval, production identity checks and durable database integration remain open. The prototype has one merchant order per fixture obligation; a provider-expired order stays expired. A production replacement policy must be approved and reconciled against late collection from the original order.

# E10 verification

## Test and build results

| Check | Result |
|---|---|
| Workspace regression | 754 passed, 0 failed, 0 skipped. Includes all 736 baseline tests and 18 E10 tests. |
| TypeScript and route generation | Passed. |
| Controlled optimized fixture build | Passed. |
| Development Chromium | 72 checks across 1440 px and 375 px. |
| Optimized Chromium | 72 checks across 1440 px and 375 px. |
| Financial release validator | Fixture validation passed. Commercial validation returned exit 1 with the required approvals and production controls. |
| Separate website | 189 historically verified tests. |

## Scenario evidence

| Family | Executed coverage |
|---|---|
| Authorizations | Finance role tests reject ordinary reviewers, customer principals, revoked grants and absent grants. Revision tests reject a stale decision and an approver who initiated the refund. Browser checks switch distinct proposer, approver and operator identities and confirm the login boundary after sign-out. |
| Actual financial source rows | E08 and E09 fixtures use real local domain operations before the Admin projection. Browser inspects the subscription's funded coverage, the Brand-owned transaction and the independently owned Agent transaction. |
| Exact refund math and reservations | ₹5,000 against ₹20,000 posts ₹4,500 Creator and ₹500 commission reversals. Full post-settlement reversal records unresolved recovery. Both serial orderings of ₹12,000 and ₹10,000 reservation attempts reject the second reservation. Local locks serialize writes within one origin. |
| Refund decision and processing | Browser proposes partial, full and subscription amounts. Independent reviewers approve. An uncertain outcome moves to reconciliation, trusted fictional processing and success record one effect, and a failed subscription refund leaves funded coverage unchanged. Domain tests exercise information requests, rejected excess, mismatched provider identity and replay. |
| Settlement and reconciliation | Browser captures ₹17,500 verified against ₹18,000 expected, opens the resulting case, and resolves it only after a separate verified ₹500 posting. Domain tests reject manual resolution and verify reopen and detection idempotency. |
| Journal and recovery | Tests replay balanced adjustments and outbox, preserve original agreement and subscription snapshots, and inject storage interruption before commit. Changed replay amounts are rejected. Verified success after reported failure goes to reconciliation and blocks further refunds. Unmatched collections remain in gross unallocated totals. |
| Provider transport | Tests verify raw signed callback, tampering rejection, exact decimal body, documented version, matched original payment, read status and disabled subscription/split mutation paths with injected HTTP. |
| Customer and protected access | Creator, Agent and Brand refund results are isolated and paginated. The browser verifies Creator refund history after the paid period expires, and separate Agent and Brand entries after account switches. |
| E01, E05, E07–E09 | Ordinary reviewer sees Brand Access Requests and Reports & Moderation. Regression suite retains existing modules. E08 coverage and E09 source receipts remain authoritative through E10 simulation. |
| CSV and period | Exact IST date boundaries, explicit export period, bounded CSV generator, omission of owner IDs from CSV and formula escaping. Chromium read the generated CSV and checked its subscription and campaign amounts and export audit entry. |

## Performance

Deterministic input alternates Brand campaigns, Agent campaigns and Creator subscriptions. The historical case has 100,000 normalized source transactions and up to 5,000 refund reservations. Three warmups precede 5–15 repeated measurements. Figures are local Node 24 observations. Journal replay measures the separate E10 operation history. Projection preparation sorts dated input and builds prefix sums in **O(n log n)** time. Ordinary summary by period is **O(log n)** per metric. Direct lookup and indexed remaining amount are **O(1)**. Unfiltered paging slices the already ordered array. Search filters scan the synthetic input, and exports stop at the configured result bound.

| Source records | Index preparation median / p95 (ms) | Warm summary median / p95 (µs) | Refund journal restore median / p95 (ms) |
|---:|---:|---:|---:|
| 100 | 0.08 / 0.29 | 5.27 / 12.24 | 2.09 / 3.33 |
| 1,000 | 2.08 / 30.57 | 5.38 / 20.65 | 61.73 / 67.98 |
| 10,000 | 20.23 / 26.01 | 5.38 / 17.40 | 180.70 / 221.05 |
| 100,000 | 205.45 / 235.08 | 5.37 / 6.50 | 169.06 / 203.82 |

The 12,384-byte optimized browser fixture took about 0.117 ms desktop and 0.107 ms mobile median per serialization/storage cycle. [Domain measurements](verification/benchmark.json) · [Development browser storage](dev/verification/browser-storage.json) · [Optimized browser storage](verification/browser-storage.json)

## Screenshots

| Screen | Desktop | Mobile |
|---|---|---|
| Settlement discrepancy | [1440 px](verification/settlement-reconciliation-1440.png) | [375 px](verification/settlement-reconciliation-375.png) |
| Finance audit | [1440 px](verification/financial-audit-1440.png) | [375 px](verification/financial-audit-375.png) |
| Creator refund history | [1440 px](verification/creator-refund-history-1440.png) | [375 px](verification/creator-refund-history-375.png) |

## Reproduction

Run `node --test tests/*.test.mjs`, `node scripts/benchmark-financial-admin.mjs`, and `node scripts/validate-financial-admin.mjs`. Add `--release` to exercise the commercial lock. Set `NEXT_PUBLIC_CCB_E07_FIXTURE=controlled` and `NEXT_PUBLIC_CCB_E10_FIXTURE=controlled` during optimized build and start. Run `node scripts/verify-financial-admin-browser.mjs` with `CCB_BRAND_DASHBOARD_URL` set to its localhost origin. Set `CCB_E10_DEV=1` for the development artifact directory.

## Implementation inventory

The source directory has no usable Git metadata for an authoritative historical diff. This inventory records the inspected E10 paths.

| Area | Paths relative to project |
|---|---|
| Finance domain, policy, projections | `lib/financial-admin/{allocation,contracts,model,policy,projection,sources}.ts` |
| Finance integration and provider | `lib/financial-admin/local.ts`, `lib/financial-admin/server/cashfree.ts`, `lib/campaign-payments/{ledger,journal}.ts` |
| Demo Admin | `app/demo-admin/page.tsx`, `lib/trust-access/admin-browser.ts`, `components/trust-access/{demo-admin-workspace,financial-management}.tsx`, finance CSS module |
| Customer statuses | `components/ccb/{campaign-payments,subscription-billing,customer-refunds}.tsx` |
| Verification and release | `tests/financial-admin.test.mjs`, `tests/fixtures/finance.mjs`, `scripts/{verify-financial-admin-browser,benchmark-financial-admin,validate-financial-admin}.mjs`, `package.json` |
| Documentation | E10 package, master progress, roadmap and functionality, algorithm, integration and privacy inventories |

Merchant sandbox execution, external dispute adjudication, certified subscription and split refund endpoints, and final tax/revenue policies remain pending. Cases without qualifying evidence remain open for review. Actual financial storage requires role-bound server transactions, provider reconciliation and a restricted durable audit log.

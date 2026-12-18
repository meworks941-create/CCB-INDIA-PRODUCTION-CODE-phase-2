# P12–P14 · Internal verification, 13 December 2026

[Entitlements](P12-entitlements/README.md) · [Subscriptions](P13-subscriptions-billing/README.md) · [Marketplace and permissions](P14-marketplace-finance/README.md)

## Decision

Ready to exercise the controlled internal workflows described here. Production launch, commercial policy approval and Cashfree certification remain open. **No real money moved.** No external checkout, mandate, settlement, vendor onboarding, refund, notification, ad or Instagram publishing call was made. No old database, production website or separate Admin application was used. P15 was not started.

| Scope | Hosted or controlled evidence | Limits |
| --- | --- | --- |
| P12 | Ten authenticated workspaces, separate Creator and organization ownership, eligible Free heads, expiry and essential history, conditional policy and six plan identities | Internal E07 configuration only. No public feature or price decision. |
| P13 | Hosted reservation, rejection of duplicates, abandonment, failure, uncertainty and retry, signed matching, failed payment followed by success, conflict and excess, anchored cycles and confirmed cancellation | Controlled fictional evidence. External webhook and merchant behavior unverified. |
| P14 | Canonical obligations, separate payer and beneficiary, payment allocation, journal and summaries, cases, dispute review, refunds, reservation ceiling, vendor matching, settlement and unresolved recovery | No approved commercial snapshot on existing unpaid agreements. No real charge or disbursement. |
| Financial Admin | Proposal, independent approval, reconciliation and denial tests under temporary scoped grants. Actual authorized browser sessions and revoked-session denials. | No temporary execution, settlement, export, summary or audit permission. Positive tests of those privileged UI paths remain open. |

## Installed changes

Only internal project `xwywyiinrwjelzcwwgyb` was used. The base installer was not run. Existing E07–E12 contracts, DA02/04/06/07/08/10, 00700 and 00800, subsequent constraints and the finance invariant checks informed the changes.

* [04300](../../database/increments/20261213004300_p12_p14_internal.sql) registered internal functions, indexes, restricted worker role, service and merchant scope. [The gated installer](../../scripts/p12-internal.mjs) registered one reviewed E07 policy digest, six versioned E08 offers and ten explicit Free heads. No subscription, charge or accounting history was imported.
* [04400](../../database/increments/20261213004400_p14_observations.sql) restricted the earlier handler behind a single evidence entry point, added matching of existing split and full settlement observations, duplicate protection and an independently authorized, audited bounded export. Both migrations are installed. Do not rerun them.
* No new domain tables. Existing RLS, trust, immutable history and deferred balance constraints remain active. Verification used the internal owner connection for controlled installation and rollback only. Ordinary server reads use the workspace reader. Commands use the restricted profile connection. No browser, Supabase secret or owner connection acts as an ordinary financial client. The NOLOGIN worker has zero direct table grants and exactly claim, finish and evidence capabilities. Provisioning an unattended restricted worker login is outside the active internal path.
* The ten existing user passwords, profiles and independent ownership were preserved. The exercise hashes the grant and agreement inventory before and after fixture rollback. An expiration test modified only transaction-local state and compared the restored hash. Temporary reviewer credentials were isolated, rotated and disabled. Twelve temporary grants were revoked across two runs. All six former reviewers were denied after revocation.
* [Final hosted audit](P14-marketplace-finance/audit.json) checked 57 RLS tables, 150 foreign keys, 123 primary or unique constraints, zero unvalidated constraints, no anonymous/authenticated/service-role execution of the new routines, pooled claim cleanup and peer denial for ten users. Final operational counts were zero subscriptions, provider intents, collections, postings, refunds, splits, vendors and settlements. Unpaid amounts remained 52,500, 52,500 and 60,000 paise.

## Verification evidence

| Check | Result |
| --- | --- |
| Node workspace suite | 864/864 passed, zero skipped, including the 855 baseline and nine [new tests](../../tests/p12-p14.test.mjs) |
| Secret isolation | 160 files compared against configured secret values in the completed local scan, no matches. The earlier hosted audit snapshot covered 158 files before the last documentation additions. |
| TypeScript and optimized Next build | Passed, 16 static pages generated and authenticated finance route built |
| [Authenticated finance pages](P14-marketplace-finance/browser-timing.json) | 222 Chromium checks across four Creator, three Brand and three Agent sessions. Coverage included Free plan comparison, incomplete confirmation rejection, agreement amount, blocked payment details and dispute forms. |
| Financial Admin | 36 Chromium checks in three isolated sessions with no real transactions. Browser verification preceded the export addition. No reviewer was reactivated. |
| [Previous authenticated features](P14-marketplace-finance/hosted-browser.json) | 197 checks across all ten accounts. The prior 40 controlled connected-Instagram checks were not counted in this run. |
| [Desktop and mobile](P14-marketplace-finance/verification/) | 64 images at 1440 and 375 pixels including 30 customer finance, 12 reviewer and 22 previous-workspace images. See [Brand](P14-marketplace-finance/verification/brand-finance-1440.png), [Agent](P14-marketplace-finance/verification/agent-finance-375.png), [Creator](P14-marketplace-finance/verification/creator-checkout-375.png) and [reviewer](P14-marketplace-finance/verification/financial-reviewer-2-1440.png). |

Browser runs opened the real financial and checkout dialogs without submitting persistent financial requests. Controlled mutations were exercised in database transactions. Positive customer refund UI with a funded balance and a populated reviewer queue were not staged in the permanent database. All original test customers retained access. These checks sample functionality and do not establish full historical parity.

[Contention](P14-marketplace-finance/contention.json) used independent connections for restricted checkout competition, obligation locking and duplicate journal effects with a 400 ms lock timeout. A partial write disappeared on rollback. [The signed exercise](../../scripts/p12-exercise.mjs) separately checked subscription and payment replay, conflicting deliveries and cycles, excess collections, competing reservations, stale revisions, role separation, generation fencing, uncertain provider retry and the refund versus settlement interlock. Deferred constraints were forced before rollback. A held reservation prevented settlement. Retry after rollback succeeded exactly once. No actual provider timeout was induced. Full simultaneous multi-host funding, settlement and refund races were not load-tested. Temporary reviewer verification used a controlled execution-pending input. Post-settlement recovery was first exercised with a transaction-only settled allocation. The separate 04400 run verified actual observation-to-posting behavior.

## Measurements

[Hosted timings](P14-marketplace-finance/timing.json) are elapsed Node round trips to the internal session pooler with transaction-local subjects during the 04300 exercise. Controlled data included one subscription, two funded cycles, two selected ₹525 obligations, two independent participant journeys and temporary refunds and cases. The Admin and reconciliation labels retain the last six-sample batch. Byte counts are the last serialized return value, not database storage. Posting timing includes controlled signing, worker role changes, journal and summaries. One observation is a smoke timing only. Nearest-rank median and p95 in milliseconds.

| Operation | n | Median | p95 | Bytes |
| --- | ---: | ---: | ---: | ---: |
| entitlement | 6 | 74.293 | 87.946 | 237 |
| subscription reservation | 1 | 87.413 | 87.413 | 38 |
| billing history | 6 | 78.341 | 92.15 | 1729 |
| brand journal + summaries | 1 | 182.246 | 182.246 | 9 |
| brand obligations | 6 | 79.304 | 88.323 | 1284 |
| creator earnings brand | 6 | 78.133 | 81.034 | 2003 |
| admin queue | 6 | 84.231 | 427.911 | 5661 |
| refund reservation brand | 1 | 74.781 | 74.781 | 38 |
| reconciliation | 6 | 115.679 | 211.743 | 5654 |
| agent journal + summaries | 1 | 177.599 | 177.599 | 9 |
| agent obligations | 6 | 85.418 | 147.598 | 1283 |
| creator earnings agent | 6 | 81.413 | 458.629 | 1239 |
| refund reservation agent | 1 | 54.947 | 54.947 | 38 |

[Optimized Chromium navigation](P14-marketplace-finance/browser-timing.json) measures navigation through visible financial content after login. Bytes are median navigation document transfer size and exclude later action payloads. Small samples include network variance and cold requests.

| Surface | n | Median ms | p95 ms | Bytes |
| --- | ---: | ---: | ---: | ---: |
| Subscription | 10 | 1513 | 2545 | 7565 |
| creator financial pages | 5 | 1397 | 1643 | 7501 |
| brand financial pages | 4 | 1451 | 1495 | 7703 |
| agent financial pages | 4 | 1370 | 1494 | 7592 |

Representative EXPLAIN ANALYZE samples on the internal database after fixture rollback, excluding network time. The two tiny relations had ten and three rows. Scans are expected there. History and refund lookups used existing indexes.

| Table | Plan nodes or indexes | Execution ms |
| --- | --- | ---: |
| subscription_entitlement_heads | Seq Scan | 0.043 |
| campaign_payment_obligations | Limit, Sort, Seq Scan | 0.068 |
| financial_history_items | Limit, Sort, Bitmap Heap Scan, ccb_finance_history_page_idx | 1.351 |
| subscriptions | Limit, p13_history | 0.063 |
| refund_requests | Limit, Sort, ccb_fk_3fb906ea8c3f7b396cb7b8ab | 0.055 |

The statement reads maintained party summaries with bounded owner projections, 20 obligations plus a lookahead cursor, at most 25 subscriptions, 40 history items and 30 refund requests. Admin sections are bounded at 50 records. No journal replay occurs on page load. These measurements do not represent production scale.

## Reproduction and remaining checkpoints

Run from the application root with the internal development configuration. `node --test tests/*.test.mjs`, `node node_modules/typescript/bin/tsc --noEmit` and `node node_modules/next/dist/bin/next build` cover the local checks. With the approved internal environment, `node --env-file=.env.local scripts/p12-audit.mjs --hosted` reads integrity and scans artifacts. The standalone `p12-exercise.mjs` and `p12-contention.mjs` run with rollback and assume the unchanged internal baseline. Browser checks use the loopback build on port 3279 with `p12-browser.mjs` and `p09-browser.mjs --p12-regression`. Do not rerun privileged provisioning or install flags as a routine check.

| Later checkpoint | Explicit outstanding work |
| --- | --- |
| Historical acceptance review | Complete UI and operational parity, richer feedback, bilateral post-agreement amendments and detailed financial workflow parity |
| Creator intelligence closure | Advanced KPI persistence, broader action preferences, longitudinal improvement tracking and live Instagram verification |
| P15–P16 worker and cleanup | Unattended analytics retention, review timeouts, multi-host recovery, outbox processing, messaging latency and global fixture cleanup |
| Independent database verification | Docker-dependent disposable SQL, additional simultaneous race tests and production-scale measurement |
| Commercial release | Approved plan allocations, prices, taxes, commission, gateway and settlement policies, Agent responsibilities, privileged export and execution verification, merchant certification and provider-specific operational review |

No public readiness or independent acceptance is claimed.


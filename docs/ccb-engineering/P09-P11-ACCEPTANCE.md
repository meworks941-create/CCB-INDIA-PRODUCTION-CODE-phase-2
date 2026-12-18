# Functionality acceptance · 13 December 2026

Project xwywyiinrwjelzcwwgyb. Internal testing only. A hosted fixture passed inside a transaction that rolled back. A hosted read uses existing internal data. Authenticated browser visits used unconfigured accounts. [Isolated connected component checks](../../scripts/p09-controlled-browser.mjs) use test data only and do not connect to the hosted application. A dash in the Meta column means the operation itself needs no Meta call. No provider-dependent row has passed a real Instagram test.

### Internal scope after the 838-test checkpoint

The only test-specific input to the sync pipeline is credential acquisition. Four optional server pairs resolve to four fixed Creator identities. [Configuration and process](P09-instagram-sync/README.md), [credential cases](../../tests/p09-internal.test.mjs), [consumer and isolation cases](../../tests/p09-integration.test.mjs) and [mapped worker run](P09-instagram-sync/mapped-pipeline.json). All four clicked the unconfigured action in Chromium. The hosted fixture verified account selection, wrong-owner and wrong-job denial, 25 pages, 33 calls and an owner projection with 1,250 followers and a measured 10% interaction intensity. The test ran under rollback. Real provider time and real connected browser persistence remain unmeasured.

Evidence links include [local contracts and calculations](../../tests/p09-p11.test.mjs), [additional tests](../../tests/p09-hosted.test.mjs), [hosted fixture](../../scripts/p09-fixture.mjs), [restricted worker](../../scripts/p09-hosted.mjs), [pipeline](../../scripts/p09-page-check.mjs), [retry tests](../../tests/p09-worker.test.mjs), [browser](../../scripts/p09-browser.mjs), [draft](../../scripts/p09-reauth.mjs), [timings](P09-instagram-sync/commercial-timing.json) and [existing collaboration evidence](P05-P08-VERIFICATION.md). A passing calculation test covers the listed path, not the full release of the module.

| Feature | Implementation | Algorithm or contract | Hosted persistence | Authorization | Evidence | Meta | Open work or evidence |
|---|---|---|---|---|---|---|---|
| P09 login | Installed | One-use session digest and exact subject | Fixture | Creator ownership | Replay and wrong subject | Untested | Real exchange, requested scopes, redirect and approval |
| P09 credentials | Internal sync action | Fixed slots, issuer and subject proof, AES-GCM and versioned rotation | Encrypted file plus reference | Restricted worker | Vault round trip and stale rotation | Untested | Managed keys, orphan reconciliation and live refresh |
| P09 sync | Installed | Scoped lease, generation, retry and correction | 50-media and mapped fixtures | Four functions | Worker and fixture | Untested | Provider pagination, sustained jobs and process failure tests |
| P09 retention | Partial | 60-day cap, revoke, erase | Fixture | Exact owner and connection | Expiry and in-flight disconnect | Untested | Independent sweep, backup policy and signed callbacks |
| C01 growth | Connected adapter | Exact daily boundary and completed period totals | Balance fixture | Owner | 56 controlled balances | Untested | Provider-aligned history, unsupported flows |
| C02 audience | Connected adapter | Population and dimension separated | Reader installed | Owner | Local marginals | Untested | Withholding, coverage, time zones and real distributions |
| C03 engagement | Connected adapter | Per-reach, account and media totals | Media fixture | Owner | 10 per 100 and zero saves | Untested | Live period alignment and follower denominators |
| C04 content | Partial | Lifetime metadata and classification | Fixture | Owner | Label revision and duplicate tests | Untested | Exact 24 and 168 hour samples supported. Duration and paid scope unknown |
| C05 posting | Partial | Activity, cadence, persisted schedule and eligible scheduling | Preferences fixture | Owner | Controlled posting and target tests | Untested | Complete posting coverage and source zone |
| C06 quality | Adapter | Cross-engine eligibility | Derived | Owner | Controlled inputs | Untested | Complete supported diagnostic histories |
| C07 forecast | Adapter | Existing dated-balance model | Derived | Owner | Seven-day fixture forecast | Untested | Real consecutive balances |
| C08 goals and plans | Partial | Momentum, evidence, constraints and scheduling | Goal and task fixture | Owner | Dependency and disposition checks | Untested | Full schedule conflict and concurrent plan lifecycle tests |
| C09 experiments | Partial | Five metrics, assignment history and comparable medians | Fixture | Owner | Revision, rejection and 3 vs 3 tests | Untested | Connected multi-cohort verification |
| C10 advertising | Deferred | Release guard | None | Closed | Release suite | — | Keep disabled |
| C11 Studio | Integrated drafts | Metadata, C04 suggestions, planning date and month filter | Commit, reload, cleanup | Creator and peer denial | Chromium draft | — | Wider recommendation and calendar behavior. No publishing |
| C12 opportunities | Partial | Owner followers, requested C03 windows and C02 population shares | P05 and P10 reads | Creator and growth access | Fresh, stale, wrong scope, missing grants and cross-owner tests | Untested | Incomplete shares stay unknown. Evidence read and application write use separate transactions |
| C13 collaboration | Existing | P07 commitments and availability | P07 reads | Participant | Earlier lifecycle | — | Full scheduling parity |
| C14 disclosure | Partial | Selected followers only | Fixture | P03 plus current consent | Release and reversal | Untested | More qualified measures and inference tests |
| C15 reporting | Partial | Association, historical snapshot filter, gross totals, KPI and preview | Report and reference fixture | Owner export, exact Brand grant | Projection tests and fixture | Untested | Persistent advanced KPIs and live connected PDF tests. Isolated PDF passed |
| C16 actions | Partial | Weekly priority and disposition | Fixture | Owner | Complete, snooze and dismiss | — | Other sources and preferences |
| C17 markets | Partial | Ranking, declared tags, saved interests and visible campaign demand | Saved candidate fixture | Owner | Controlled engine and save | Untested | Demand limited to the first 20 visible listings. No archived market trend |
| C18 improvements | Partial | Diagnostics, cadence, target comparison and planning links | Target and finding fixture | Owner | Controlled engine and save | Untested | Longitudinal follow-through and organic fixed-age evidence |
| B01 overview | Partial | Counts, contractual amount and current follower coverage | P05–P08 and P11 | Organization and discovery | Earlier lifecycle and browser | Untested | Additional measured performance |
| B02 discovery | Partial | Search and filters before pagination in groups of up to 500 | P03 and P11 | Current participant | Brand and Agent browser | Untested | Cross-group filtering and additional qualified metrics |
| B03 matching | Integrated subset | Existing criteria and rank | Hosted reads | Workspace | Four profiles per role | Untested | Broader qualified performance inputs |
| B04 comparison | Partial | Four selections, qualified followers | Hosted reads | Current consent | Two selections, replacement test and fixture withdrawal in Chromium | Untested | Distribution similarity and more measures |
| B05 evaluation | Partial | Cohorts and accepted work outcomes | Hosted reads | Tenant-specific | Browser, timed evaluations | Untested | Comparable performance, estimates and benchmarks |
| B06 shortlists | Existing | Owner saves | P05 | Workspace | Earlier lifecycle | — | Connected recommendation save walkthrough |
| B07 campaigns | Existing | Brief and requirements | P05 | Workspace | Earlier lifecycle and timed read | — | No automatic campaign edits |
| B08 planning | Partial | Existing budgets, gated followers | P05 and P11 reads | Workspace | Planner screen | Untested | Forecast inputs and full allocation journey |
| B09 applications | Partial | Existing applicant comparison | P05 and P11 reads | Workspace | Earlier lifecycle | Untested | Connected fee-applicant comparison |
| B10 agreements | Existing | Current shared follower preparation beside unchanged terms | P06 | Counterparties | Earlier lifecycle | — | Connected confirmation of preparation hints |
| B11 execution | Partial | Exact publication grants and coverage | Fixture | Specific Brand, denied others | 500 views, withdrawal and zero tests | Untested | Broader measures and connected browser verification |

The same commercial components serve Brand and Agent. The tested P03 disclosure audience and per-publication grant do not grant an Agent Brand-only facts. No expansion of consent is implied. Subscription policy comes from E07 code. A controlled policy switch was tested for reports. Full entitlement permutation coverage across legacy operations remains open.


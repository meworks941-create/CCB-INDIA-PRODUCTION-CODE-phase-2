# E12 verification and changed-file inventory

## Final local run · 12 December 2026

| Check | Observed result |
|---|---|
| Full workspace suite | 722 passed, 0 failed, 0 skipped and 0 cancelled. Includes all 711 baseline tests and 11 E12 tests. |
| Focused participant suite | 11 passed. Equivalent Agent and Brand campaign fixtures produced identical B01 summary metrics and budget totals while each dashboard returned just its own campaign. |
| Controlled optimized build | Next.js 16.4.6 webpack build completed, including TypeScript, route validation and static generation. The route manifest includes `/agent-access` and `/professional-network`. |
| Optimized Chromium | 74 checks passed across 1440 px and 375 px, including persisted-message compatibility. The harness also checked for uncaught browser errors and external HTTP requests. |
| Development Chromium | 76 checks passed across the same viewports, including review of an Agent profile report and a social restriction through the isolated demo Admin. |
| Release gates | Local feature and offer validation passed. Commercial entitlement and billing validators both returned exit code 1 as expected pending approved policy, merchant verification, trusted ownership and durable storage. |
| Separate website | 189 tests previously verified; historical count only. |

## Evidence by workflow

| Workflow | Evidence and observable outcome |
|---|---|
| Agent identity, onboarding, membership and switching | `tests/participants.test.mjs` rejects foreign credentials, missing registration, wrong organization and missing membership. The Chromium harness registers an Agent, switches named fixtures and signs back in. |
| B01–B11 commercial parity | Full Brand/Agent page-index equality, independent allocation rows and existing mathematical suites. Chromium exercises discovery, saving a creator, evaluation, a published Agent campaign, applicant selection, offer and execution. See the run record below for completed checks. |
| Canonical relationship lifecycle | Four parameterized tests cover request, reciprocal denial, withdrawal, decline, acceptance, removal, both directional blocks, unblock, idempotent replay and restore. Additional tests exercise typed collisions, self and disallowed pairs. |
| Conversations | Both eligible Agent counterpart types send and receive. Tests cover pre-acceptance denial, stale send, state after blocking, unread count, foreign reader, evidence and message decode. The peer-policy test expects connection without messaging. |
| Privacy | Explicit card allowlist, visibility denial after moderation or block, no Brand-specific projection for Agent or peer. C14/E02/E06 regression suites exercise release, revocation, direct routes and read-only owner preview. |
| Commercial isolation and reputation | An Agent-owned agreement passes offer acceptance, versioned submission, approval and completion. A foreign Brand cannot project execution or review it. Both owning parties can review after completion. |
| Reporting and decisions | E12 test checks Agent as subject and reporter, Creator-peer reporting, restricted social access, foreign-case denial and confidentiality of recipient notices. E05 checks exact evidence and independent restrictions. |
| Event integration | Correlation uses canonical pair IDs and revision. The tests assert correct counterparty recipient and idempotent retries. E03/E04/E05/E08 tests exercise the underlying event journals. |
| Entitlements and subscription ownership | Agent checkout return and mandate alone remain Free. Qualifying simulated payment grants Pro, replay preserves the funded boundary, renewal extends it, cancellation retains paid coverage and expiry returns Free. A foreign organization owner is denied. |
| Compatibility | Old pair keys and E03 message histories round-trip. New pairs replay in the same journal. Existing baseline tests cover Creator/Brand eligibility, operations, reviews and billing. |

## Browser evidence

The harness uses a fresh headless Chromium profile for each run. It registers and signs in through the Agent form, then switches controlled session identities to exercise the counterparties. It uses the campaign wizard, real application, negotiation and review controls, and the local subscription simulator. The legacy compatibility case starts with an E02 v1 journal and an existing E03 message, creates typed Agent relationships, and then reopens the original message through the inbox. The local reviewer workflow runs under the development server.

| Screen | Desktop, 1440 px | Mobile, 375 px |
|---|---|---|
| Agent overview | [Desktop](verification/agent-dashboard-1440.png) | [Mobile](verification/agent-dashboard-375.png) |
| Agent–Brand messaging | [Desktop](verification/agent-brand-messaging-1440.png) | [Mobile](verification/agent-brand-messaging-375.png) |
| Creator-peer projection | [Desktop](verification/creator-peer-1440.png) | [Mobile](verification/creator-peer-375.png) |
| Demo Admin moderation | [Desktop](dev/verification/agent-moderation-1440.png) | [Mobile](dev/verification/agent-moderation-375.png) |

## Benchmark methodology

`scripts/benchmark-participants.mjs` uses deterministic 100, 1,000 and 10,000-record datasets. Three warmups precede 21 measured samples. The JSON artifact records median and p95 in microseconds per operation, or per complete batch for preparation, discovery and replay. Fixed-width identity, pair, conversation, membership, subscription head and feature lookups use maps or bounded policy checks. Directory discovery and journal reconstruction take linear time. Journal and index memory grow with records. The figures measure local Node execution and in-memory storage ports.

[Full timing results](verification/benchmarks.json)

| Relationships | Typed lookup, median / p95 (µs) | Discovery batch, median / p95 (ms) | Journal restore, median / p95 (ms) |
|---:|---:|---:|---:|
| 100 | 0.267 / 0.357 | 0.50 / 0.73 | 1.13 / 2.06 |
| 1,000 | 0.311 / 0.829 | 2.88 / 3.83 | 11.08 / 16.59 |
| 10,000 | 0.325 / 0.715 | 26.89 / 49.93 | 137.57 / 200.38 |

At 10,000 records, the legacy pair lookup took 0.190 µs median and 0.227 µs p95. Typed message authorization took 4.044 µs median and 6.683 µs p95. Full journal reconstruction was the largest measured cost. Production retrieval should load the current indexed pair head and page its history separately.

## Implementation inventory

This is a path inventory based on direct workspace inspection. The project directory has no usable Git metadata for reconstructing an authoritative historical diff.

| Area | Paths relative to the project |
|---|---|
| Identity and eligibility | `lib/trust-access/{fixtures,policy,browser,agent}.ts`, `lib/campaigns/identity.ts`, `lib/participants/commercial.ts` |
| Routes and session entry | `app/page.tsx`, `app/agent-access/page.tsx`, `app/professional-network/page.tsx`, `components/ccb/{workspace-entry,ccb-app,demo-login}.tsx`, `components/trust-access/applicant.tsx` |
| Commercial and social UI | `components/ccb/{workspace-pages,campaign-composer,connections,organization-networking,messaging,view-as-brand}.tsx` |
| Relationship, disclosure, execution and messaging | `lib/connections/{participants,professional,model,local,preview-browser}.ts`, `lib/collaborations/execution-performance.ts`, `lib/messaging/{model,local}.ts` |
| Reputation and reporting | `lib/reputation/{eligibility,model,local}.ts`, `lib/moderation/{model,local}.ts` |
| Entitlements and billing | `lib/entitlements/{catalog,engine,local,lifecycle}.ts`, `lib/billing/{offers,ledger}.ts` |
| Verification | `tests/participants.test.mjs`, `tests/entitlements.test.mjs`, `tests/fixtures/execution.mjs`, `scripts/{verify-participants-browser,participant-browser-workflows,benchmark-participants}.mjs`, E12 verification directories |
| Documentation | E12 package, shared roadmap, master progress, functionality, algorithm, integration and privacy inventories, E01–E08 production handoff addenda |

The separately maintained website's 189 tests are historical evidence. Browser-local fixtures cannot establish production identity, bank settlement, verified merchant behavior, multi-tenant database isolation or network latency.

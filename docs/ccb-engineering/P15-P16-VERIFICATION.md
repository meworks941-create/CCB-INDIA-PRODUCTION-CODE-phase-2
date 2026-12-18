# P15–P16 internal implementation and verification

13 December 2026 · Approved Supabase project xwywyiinrwjelzcwwgyb · Creator–Brand application only.

The internal inbox, durable processing and scoped recovery are implemented. Retention is intentionally a preview. The worker was exercised on the internal project from this host. No continuously running hosted worker was installed. No public launch, exhaustive UI parity or independent acceptance claim is made.

- [Architecture and application paths](P15-notifications-workers/README.md) and [49-policy reconciliation](P15-notifications-workers/policies.csv)
- [Worker start, deployment and recovery](P15-notifications-workers/RUNBOOK.md)
- [Cleanup, preserved code and changed files](P16-demo-cleanup/README.md) and [storage inventory](P16-demo-cleanup/inventory.json)
- [Functionality matrix](P02-identity-provisioning/workspace-coverage.csv), [roadmap](PRODUCTION-INTEGRATION-ROADMAP.md), [progress](MASTER-PROGRESS.md) and [closure register](P15-P16-CLOSURE.md)

## Regression and browser evidence

| Check | Outcome |
| --- | --- |
| node --test tests/*.test.mjs | 875 passed, zero failures or skips in 11.44 seconds. Preserves 864 plus 11 focused tests. |
| node node_modules/typescript/bin/tsc --noEmit --pretty false | Exit 0 |
| node node_modules/next/dist/bin/next build | Passed, 17 generated pages, Next.js 16.4.6 |
| Chromium participant and financial regressions | 197 workspace and 222 participant finance checks. Four Creators, three Brands and three Agents. |
| Inbox | 9 pre-restart checks and 177 after sign-out, restart and independent logins. The ordinary ten-account rerun after the final validation change passed 174 checks, excluded from the total to avoid double counting. |
| Additional browser checks | 21 optional preference checks including navigation and restoration, 22 live and forced fallback checks, 13 isolated operator checks |
| Total | 661 passing checks across the increment, excluding repeat suites. 62 PNGs at 1440 and 375 px. Prior 36 privileged finance checks were outside this authorization and were not rerun. |
| Static and evidence scan | 183 files checked against known secret bytes, including browser chunks and PNGs. Byte matching is not OCR or a complete finding of absence. |
| Disposable SQL | Docker Desktop Linux engine pipe absent even outside sandbox. No disposable suite pointed at the hosted database. |

[Workspace session timings](P15-notifications-workers/hosted-browser.json), [finance timings](P15-notifications-workers/browser-timing.json), [screenshots](P15-notifications-workers/verification/). Representative views include [Creator mobile](P15-notifications-workers/verification/creator-inbox-375.png), [Brand](P15-notifications-workers/verification/brand-inbox-1440.png), [Agent](P15-notifications-workers/verification/agent-inbox-1440.png) and [operations](P15-notifications-workers/verification/operator-1440.png). The harness checks overflow on captured views, browser errors and unexpected external requests. The tests cover actual navigation and selected controls, not every historical interaction.

## Hosted data and authorization

Only corrections 04500 and 04600 were installed. The base installer was not rerun. Profile writes and workspace reads use distinct restricted roles. A verification attempt to read inboxes on the profile role was denied. The timing harness now uses separate authorized clients. [Final hosted audit](P15-notifications-workers/audit.json) verified ten own reads, ten peer denials and clean transaction identity on one reused connection. Eleven selected tables had RLS enabled, 27 foreign keys and 21 primary or unique constraints. No unvalidated constraint was found there. The event worker had zero direct table grants and exactly one executable private function.

One separate, owner-approved test operator with only events.inspect and events.replay opened the queue. A rollback drill rejected a stale generation, recorded a justified replay and produced no duplicate effect. Both grants were revoked, the principal was revoked and the login disabled. The hosted check found zero active operational or financial grants. None of the ten participant accounts received an administrative permission.

Final state had 81 domain events, 74 recipient receipts and 69 notification rows. No pending outbox records, failed jobs or nonempty notification parameters. A final bounded cycle processed two maintenance jobs with zero new effects. The ten Free heads and existing test entitlements remained in place. Unpaid obligations were ₹525, ₹525 and ₹600. Zero persisted subscriptions, settlements, commercial operation intents, collections, refunds or finance journal postings. No synthetic historical import, live money, external delivery, advertising, publishing or production system access.

## Behavior and failure evidence

- P15 installation rehearsal covered ten inboxes, peer and operator denials, optional preferences, individual read/unread, open and bulk actions. Existing canonical events produced application, invitation, selection, campaign, offer, agreement, submission, revision, approval, publication, completion, review, safety, network, message and obligation notices. The controlled finance rehearsal also exercised subscription activation, renewal, failure, cancellation, reconciliation, payment request, collection, earnings, split, settlement, refund request and payment reconciliation. Fixtures were rolled back.
- scripts/p15-check.mjs verified request and acceptance, private messages, idempotent operation and consumer retries, nine grouped events, reopening after mark-read, an older watermark, blocking and source rollback. It advanced a claim through heartbeat, forced expiry, recovery, stale-generation denial and explicit retry. It also exercised the private planning timer, replacement, completion, stale Instagram write rejection and one-time provisional review release.
- scripts/p15-races.mjs verified independent sessions contending on the scope lock, successful mark after release, revocation before delivery, denied inbox and no delivery to that membership. Three existing obligation receipt replays added no posting. [Rollback evidence](P15-notifications-workers/staged.json).
- scripts/p15-timers.mjs checked date-only local 23:59 handling, negotiation withdrawal, explicit due payment, deliverable completion and funded replacement coverage with 72-hour lead. It rechecked the P12–14 controlled ledger, ceilings, both payer roles, split binding, settlement and deferred integrity. No fixture was committed.
- scripts/p15-ingestion.mjs exercised P09 lease and credential fencing, rotation, retries, correction and cache, audience, private planning, permitted Brand and denied Agent evidence, revocation, explicit erasure and preservation of aged observations during ingestion. No actual Meta calls. No new external credentials were required.

## Measurements

All durations in milliseconds. Median uses the middle value or middle pair. P95 is nearest rank and is the maximum in these small samples. [EXPLAIN ANALYZE samples](P15-notifications-workers/plans.json) report database execution separately from client time. The ten inbox responses were 64–1,598 bytes. Eight had a first row eligible for the mark measurement. Five representative access plans used indexes. Server-side timings exclude WAN and rendering.

| Operation | Samples | Median | P95 |
| --- | ---: | ---: | ---: |
| Scoped page plus count | 10 | 38.94 | 79.35 |
| Unread result through the same scope predicate | 10 | 38.62 | 78.97 |
| Individual read | 8 | 10.52 | 34.36 |
| Bounded cleanup preview | 10 | 0.54 | 52.15 |
| Dispatch in rollback | 8 | 0.96 | 2.46 |
| Claim in rollback | 8 | 0.87 | 1.02 |
| Process in rollback | 8 | 4.47 | 5.92 |
| Two-process dispatch incl. network | 10 | 71.60 | 113.21 |
| Two-process claim and process batch incl. network | 18 | 95.96 | 202.25 |
| Staged message write response to authorized inbox in the same rollback transaction | 10 | 344 | 1,060 |
| Committed read-state change to foreground browser via private channel | 6 | 1,103 | 1,412 |
| Same browser with stream blocked | 2 | 4,761.5 | 5,656 |

[Worker capture](P15-notifications-workers/workers.json) used two separate Node processes with one restricted PostgreSQL connection each on one host. They handled 40 and 43 jobs in 1,248.19 ms combined, with 74 effects and no failures. The initial backlog comprised existing committed events plus maintenance. Their historical event age is unsuitable for measuring normal delivery. [Browser refresh samples](P15-notifications-workers/live.json) measure from commit acknowledgement through visible state in a signed-in browser. No provider network latency is included. Lost invalidations can account for several seconds of delay. The measurements cannot establish a single cause for earlier messaging delays.

The scoped-read sample met the provisional 200 ms database objective. The staged message and browser measurements are separate. No synthetic message was committed to genuine participant history to claim a new-source commit-to-visible p95. The five-second normal delivery objective therefore remains unverified. Also open are multi-host crash testing, simultaneous timeout/submission, cancellation/issuance and retention/ingestion stress, public policy, live provider certification and production-scale testing. See the closure register before considering acceptance.

Stopped before P17.


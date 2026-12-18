# P05–P08 · Internal integration and verification

13 December 2026 · Windows, optimized Next.js 16.4.6 on loopback, Chromium and the approved internal Supabase project xwywyiinrwjelzcwwgyb. The existing ten accounts remain separate. External delivery, direct publishing, advertising and payments stay disabled. No installer replay, production database work or P09 work.

[Campaigns](P05-campaigns-applications/README.md) · [Agreements](P06-negotiations-agreements/README.md) · [Execution](P07-collaboration-execution/README.md) · [Trust](P08-reviews-moderation/README.md) · [Coverage matrix](P02-identity-provisioning/workspace-coverage.csv)

## Verified journeys and evidence

| Scenario | Evidence and method |
| --- | --- |
| A and B | Brand 01 → Creator 01 and Agent 01 → Creator 02 used their own authenticated workspaces. The initial four-account Chromium run had 32 checks. Restart-aware steps reused existing campaigns. Both pairs proceeded through publication, application, shortlist, selection, ₹500 initial terms, ₹525 counteroffer, two exact acceptances, explicit start, v1, requested revision, v2 approval, external URL, completion and two-sided feedback. Signed obligations were read back as 52,500 paise each, unpaid and attributed to the correct owner. |
| C | Brand 02 and Agent 02 used existing internal identities in the PostgreSQL fixtures. [Races](P05-campaigns-applications/races.json) record concurrent submissions on fixed labeled campaigns. [Rollback verification](P05-campaigns-applications/campaign-check.json) checks invitation responses, application decisions, failure paths and operational cancellation without retaining extra fixtures. |
| D | [Audit](P05-campaigns-applications/audit.json) temporarily blocked each pair, verified the block, read signed terms and execution history as both parties, then rolled back. Ordinary proposal controls were unavailable. |
| E | Unrelated Brand 03, Agent 03 and Creator 04 sessions could not reach protected agreement rows, campaign history, submission review or review content. Foreign campaign writes, private availability, cross-list and ordinary moderation access were separately tested. |
| F | Creator 01 filed an internal test report. A distinct temporary reviewer with only moderation.review was assigned, read evidence through the audited function and resolved the case. The reviewer grant and principal were revoked and the Auth login disabled. The old session returned 404. The run had 11 reporter and 15 reviewer checks. [Cleanup](P08-reviews-moderation/browser.json) · [Case checks](P08-reviews-moderation/case-check.json). |

[18 campaign and planning screenshots](P05-campaigns-applications/verification/) · [36 lifecycle screenshots](P07-collaboration-execution/verification/) · [4 reporting screenshots](P08-reviews-moderation/verification/). The 1440 px and 375 px captures are from the actual workflow stages, including earlier builds. The final persistence check signs in again against a fresh server process. It does not create copies of finished work. Counts from overlapping runs are not added.

## Authorization and data ownership

| Actor | Permitted scope | Checks |
| --- | --- | --- |
| Creator | Discover visible opportunities, save, apply, withdraw, respond, negotiate, submit work, schedule private availability, finish and report | Verified Auth subject, active membership, ownership, current visibility and workflow revision |
| Brand or Agent | Read own organization, manage its campaigns, lists and planning, invite, select, negotiate and review | Independent organization identity. Owner-only mutations, no agency delegation or inherited analytics grants |
| Both contracting parties | Read own agreement and operational history, cancel under contract rules, submit eligible feedback, access own reports | Exact counterparty and active account, protected operations distinct from social access |
| Internal reviewer | Case metadata and assigned audited evidence only | Current permission, assignment, no self-review, command revisions, audit history |
| Browser | Server action inputs and scoped projections | No direct private-table CRUD, service key, privileged connection or role supplied by client |

Business operations use verified subjects, transaction-local claims and parameterized functions with restricted reader or profile credentials. The installer and verification harnesses use separate privileged access for deployment checks, fixture transactions and invariant reads. Hosted rollback tests set the existing subjects directly and are distinct from Auth browser tests. The client supplies intent and expected versions. Database command receipts bind normalized input and actor. Durable domain events use the installed outbox. No worker or external provider call runs inside the transactions.

## Integrity and concurrency

- Independent restricted sessions raced campaign publish, duplicate applications, application versus invitation, simultaneous alternative proposals, two final acceptances competing for budget, exact acceptance replay and selection for the last slot. Three pooled sessions had cleared claims. Unique database rows and balances were checked after the races.
- [Execution overlap](P07-collaboration-execution/overlap.json) used two restricted transactions and an observer. PostgreSQL reported the completion request blocked behind an uncommitted start and incomplete submission. After rollback the request was denied. State, receipts and events were unchanged.
- The one-slot race is at invitation acceptance. The normal workflow prevents two selected applicants from reaching final signature for one slot. The agreement command also checks slots under the campaign lock. There was no separate artificially over-selected agreement fixture.
- The four rollback scenarios recorded 40 grouped results. They also verified that promoting a private plan creates one booking, that the commercial counterparty cannot see the Creator's planned interval and that manual scope removal cannot orphan a dependency. Sequential database negative cases include invalid bulk rollback, stale decisions and approvals, superseded terms, duplicate operation IDs, dependency cycles, duplicate revision and publication attempts, duplicate reviews, mandatory completion checks and unauthorized moderation. These are not parallel benchmarks.
- Do not run the multi-actor rollback scripts simultaneously. They hold several account locks across scenarios and one overlapping run was aborted by PostgreSQL. The deliberate contention scripts use independent transactions.

## Deployment and inventory

The internal installer checks the project, deployment flags and function signatures under a transaction lock. It skips installed steps. The incremental SQL files under database/increments are listed by their unique time suffix. No baseline SQL was rerun.

| Increment | Persistence changes |
| --- | --- |
| 02000–02200 | Campaigns, revision and requirement history, deliverable requirements, transitions, saved opportunities, applications, stage events and private projections |
| 02300–02400 | Versioned negotiations, offer terms and pricing lines, acceptances, agreements, transitions, materialization, obligation and protected reads |
| 02500–02600 | Execution command, submissions, reviews, publication references, completion and execution projection |
| 02700–02800 | Verified reviews, case evidence, information requests, case decisions, restrictions, audited reads and role-specific projections |
| 02900–03100 | Invitations, saved Creator references, private lists and members, planning preferences and choices |
| 03200–03300 | Shortlist read correction, audited case history, availability settings and exceptions, commitments and external work |
| 03400–03500 | Campaign overview and revisions, invitations in agreement views, dependency and schedule guards, cancellation and safe notices |
| 03600 | Terminal negotiation closure, proposer withdrawal, campaign closeout protection, restricted reviewer queue and batched feedback read |
| 03700 | Private deliverable planning intervals, booking promotion, dependency-aware calendars, Creator-only plan visibility, external scope changes and retained removal records |

Source inventory reconstructed from implementation and saved files. There is no authoritative Git baseline.

- Routes and services in app/commercial/actions.ts and app/demo-admin/moderation/page.tsx.
- Under components/ccb, the authenticated adapters for workspace-pages, campaigns, opportunities, applications, invitation, shortlists, planning, negotiations, execution, calendar, safety and messaging. Shared components include authorized-connections, campaign-composer, campaign-planning, creator-business-workspace, collaboration-workspace, negotiation-workspace, execution-workspace, reputation, reporting, workspace-pages and verified-workspace.
- Under lib, campaigns/{canonical-input,opportunity-view,validation}, opportunity-factors, opportunity-intelligence, application-review, discovery/projection, planning/prepare and collaborations/{negotiation,negotiation-view,execution,execution-view,scheduling}.
- tests/p05-campaigns.test.mjs and scripts/{p05-campaign-check,p05-campaign-browser,p05-p08-install,p05-p08-audit,p05-p08-races,p05-p08-workspace-browser,p06-p08-lifecycle-browser,p07-execution-race,p08-moderation-check,p08-reviewer-browser}.mjs.
- Four milestone directories contain notes, machine-readable results and captures. MASTER-PROGRESS.md, PRODUCTION-INTEGRATION-ROADMAP.md and the P02 workspace coverage CSV track internal availability.

## Boundaries and remaining work

- The integration covers the verified primary journeys. Full historical interface parity is not established. Opportunity eligibility filtering operates on a page. Planning and current fee applicant comparisons use at most 500 visible profiles. Missing Instagram evidence remains unknown. Individual shortlist, calendar and alternative decisions have stronger database coverage than browser coverage.
- The calendar bounds its private projection and suppresses capacity totals beyond 200 items. Creators can add or remove manual units before starting and choose a prerequisite when adding one. Removal requires confirmation and retains a scope record. Signed platform scope cannot be edited unilaterally. Separate external feedback versioning and post-signature bilateral amendments are not exposed. Private planning intervals do not consume capacity until booked. The booking replaces the corresponding draft interval. No separate draft or publishing store was added.
- The provisional 14-day review rule is enforced on reads. Timed publication jobs and reminders require the later worker integration. Protected history after a block was tested. End-to-end expiry of a participant's entire workspace grant was not simulated.
- The inherited destructive disposable-local SQL suites were not run. Docker Desktop's Linux engine pipe was unavailable. Never point those suites at the hosted project. Retain the P04 messaging latency item for P17, separating Realtime from fallback refresh.
- This is internal integration evidence. Production volume, all retained navigation paths, every historical alternative and release readiness have not been certified.

## Regression and performance

The final workspace run passed **803/803** (798 baseline plus 5 focused tests, 0 skipped) in 13.11 seconds. Standalone TypeScript and the optimized build passed. The build generated 14 static pages. The [final ten-account Chromium run](P05-campaigns-applications/workspace-check.json) passed **131 checks** (25 each for Brand 01 and Agent 01, 17 and 15 for Creator 01 and Creator 02, 9 for Creator 04, 12 for Agent 02 and 7 each for the remaining four). This included role denial on the internal moderation page, persistence, participant isolation, campaign history and the applicant comparison control. Agent 02 opened a comparison with a populated evidence table. Creator 04 saw the private planning controls. The test does not establish ranking accuracy for larger applicant cohorts.

The [audit](P05-campaigns-applications/audit.json) scanned 122 static and evidence files for configured credential values without finding a match. No active reviewer principal with a moderation grant record remained. The installed runtime matrix permits row-filtered SELECT on specific commercial tables. An owner positive control and three unrelated negative controls verified actual row visibility through the workspace login. Neither tested role has direct write access on the four sampled tables or direct access to case evidence. Browser-facing roles lack execution of the private milestone functions.

### Database round trips

Warm established internal session-pooler connections, small internal dataset, Node high-resolution clock. Values include network time. Agreement samples include setting the transaction-local subject and the final acceptance statement, excluding outer fixture commit. The case and campaign harnesses roll back. The p95 uses nearest rank and is the maximum for small samples.

| Operation | Samples | Median ms | p95 ms |
| --- | ---: | ---: | ---: |
| Dashboard | 12 | 78.7 | 90.2 |
| Owner campaigns | 24 | 70.9 | 80.6 |
| Shortlist | 20 | 76.2 | 86.5 |
| Planning inputs | 20 | 74.6 | 82.1 |
| Opportunity detail | 24 | 71.4 | 88.5 |
| Opportunity search | 12 | 76.0 | 89.3 |
| Creator calendar | 20 | 73.8 | 114.1 |
| Final acceptance including subject claim | 4 | 149.6 | 163.0 |
| Application feed | 20 | 68.9 | 93.2 |
| Deliverables with feedback | 20 | 71.7 | 85.2 |
| Collaboration history | 20 | 99.9 | 113.0 |
| Reviews | 20 | 67.4 | 77.1 |
| Moderation queue | 10 | 71.8 | 80.1 |

EXPLAIN ANALYZE on five representative bounded access paths found sequential scans for the small campaign and application relations and index access for calendar, saved Creator references and moderation. These are representative statements, not complete plans of every nested function. Retest with production-scale cardinalities before indexing.

### Browser navigation

Fresh browser sessions signed in against the optimized local server, then navigated to the indicated page. Time runs from navigation through the harness's expected page text. It includes routing and authentication. Some headings or inputs appear before all asynchronous data settles. These timings do not measure every action, full hydration or cold server startup.

| Operation | Samples | Median ms | p95 ms |
| --- | ---: | ---: | ---: |
| Applications | 3 | 1391.2 | 1396.5 |
| Saved Creators | 6 | 813.7 | 1106.3 |
| Safety reports | 10 | 749.1 | 786.1 |
| Capacity | 4 | 1254.6 | 1372.9 |
| Reviews | 4 | 1259.4 | 1302.5 |
| Collaborations | 4 | 1268.7 | 1278.4 |
| My Applications | 2 | 1593.3 | 1601.3 |
| Brand Opportunities | 2 | 790.5 | 822.7 |
| Campaigns | 2 | 1453.9 | 1524.0 |
| Budget optimizer | 2 | 1900.4 | 1932.8 |

### Reproduce safely

Run node --test tests/*.test.mjs, node node_modules/typescript/bin/tsc --noEmit and node node_modules/next/dist/bin/next build from project. For internal verification use Node with --env-file=.env.local and run scripts/p05-campaign-check.mjs, scripts/p08-moderation-check.mjs, scripts/p07-execution-race.mjs and scripts/p05-p08-audit.mjs separately. The overlap test expects the existing confirmed concurrency fixture. For read-only browser checks point CCB_BRAND_DASHBOARD_URL at the new loopback server and use scripts/p05-p08-workspace-browser.mjs. The original authoring, reviewer and concurrency setup scripts are stateful. Do not replay them as ordinary regression tests.


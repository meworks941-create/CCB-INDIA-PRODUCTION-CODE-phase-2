# P09–P11 hosted verification

13 December 2026 · Internal integration, with open acceptance criteria. **No real Meta operations were verified.**

- [Functionality acceptance matrix](P09-P11-ACCEPTANCE.md)
- [P09 connection, provider availability, settings and caveats](P09-instagram-sync/README.md)
- [Deployment, recovery and rotation](P09-instagram-sync/RECOVERY.md)
- [P10 Creator coverage](P10-creator-intelligence/README.md)
- [P11 Brand and Agent coverage](P11-commercial-intelligence/README.md)
- [Permanent workspace inventory](P02-identity-provisioning/workspace-coverage.csv)

## Results

| Check | Result |
| --- | --- |
| node --test tests/*.test.mjs | 855 passed, 0 failed, 0 skipped. Preserved all 838 tests from the previous checkpoint |
| P09–P11 focused | 35 prior cases plus 17 cases for optional assignments, provider errors, exact windows, report history, C12, C17, grouped discovery, HTTPS restrictions and missing metrics. SQL source checks are separate from execution |
| node node_modules/typescript/bin/tsc --noEmit --pretty false | Passed |
| node node_modules/next/dist/bin/next build | Passed, 15 pages. Network access used for existing Geist fonts |
| Hosted changes | Approved worker and incremental 03800–04100 committed together on xwywyiinrwjelzcwwgyb after rollback rehearsal. The subsequent 04200 correction was rehearsed and committed once. Fourteen definitions and fourteen provisional mappings. No worker redeployment or schema reinstall |
| Real provider inventory | Zero configured test slots, zero Instagram accounts, active connections, media or observations. All four Creators have zero verified history days |
| scripts/p09-hosted.mjs | [Worker and transactional checks](P09-instagram-sync/hosted.json) passed. Controlled Instagram data rolled back |
| scripts/p09-page-check.mjs | Actual worker with in-memory provider responses and encrypted temporary token. Profile, fresh worker instance resuming the daily cursor, provider error 190, credential retirement and rollback passed |
| scripts/p09-audit.mjs --hosted | [Read-only audit](P09-instagram-sync/audit.json). Ten memberships verified, peer and credential denials. Nine RLS-enabled relations, no direct runtime writes, 16 foreign keys, 17 primary or unique constraints and no unvalidated constraints on that sample |
| scripts/p09-browser.mjs | 197 checks across 4 Creators, 3 Brands and 3 Agents. 50 timed visits. [22 captures](P09-instagram-sync/verification/) at 1440 and 375 px |
| scripts/p09-controlled-browser.mjs | 40 additional isolated Chromium checks with mocked action responses. Connected component rendering, seven form submissions, Brand versus Agent and withdrawn comparisons, preview, denied reprint and a 49,995-byte Chromium PDF from the sanitized print subtree |
| scripts/p09-reauth.mjs | Separate controlled draft write, reload, fresh owner session and peer denial passed. The first cleanup attempted to remove an immutable receipt. The database rejected it. Corrected cleanup removed the exact test draft and planning reference, verified absence and preserved the audit receipt |
| Literal byte scan | See the scanned file count in [audit.json](P09-instagram-sync/audit.json). Configured secrets, internal passwords, worker password and encryption key checked in static bundles, selected source, scripts, documentation and screenshot files. This does not detect every encoding or inspect text rendered inside images |

### Scoped correction

[Mapped pipeline](P09-instagram-sync/mapped-pipeline.json) ran under the restricted worker with controlled provider responses. Only slot 04 was populated in the test process. Slot 03 and an unrelated job were denied. The first complete fixture omitted likes, comments and shares. After partial-result detection correctly flagged it, the full fixture supplied all seven post measures. A separate test retains the incomplete response. The 25 page calls consumed 33 controlled requests after identity checks. The same pages were replayed in an isolated owner-read transaction. Both transactions rolled back and the temporary credential was removed. No live Instagram observations were inserted for any tester.

The resulting owner projection contained 33 account observations, one post, twelve demographic breakdowns and two hourly values. Dashboard calculations produced 1,250 followers, 600 account views, 200 reached accounts, 20 interactions, 8 profile visits and 10 interactions per 100 reached. The post had 250 lifetime views, 100 reached accounts, 10 interactions and zero saves. The account and post totals were kept separate.

### Hosted exercise

The actual no-inherit worker login has no membership, superuser, role creation, database creation, replication, schema creation or RLS bypass rights. Connection limit three. Private execution was limited to p09_slot, p09_bind, p09_claim and p09_commit. The direct privilege scan found no table privileges in ccb_core, ccb_api, ccb_private or auth. Nine actual denials covered eight relations including authentication, credentials, billing and administration, plus the owner reader. A temporary random token was encrypted on disk, decrypted and deleted. The Windows server directory was restricted to the current user and SYSTEM. This verifies the single-host mechanism only.

Worker error handling keeps ambiguous commit outcomes separate from provider failures. A rejected credential rotation removes the uncommitted candidate on a definitive database error. A lost response preserves both keys for reconciliation. The regression suite covers both outcomes, identity mismatch and throttling.

The worker exercised 50 controlled media rows across ten pages. A separate transaction used a privileged fixture setup session with participant subjects and generated evidence. It checked one-use state, wrong subject, account conflict, duplicate queueing, stale lease, token-version conflict, throttling, retry from the saved phase, partial availability and corrected reach from 52 to 55 without duplicate facts. It preserved zero saves and zero activity, two audience categories and one media row. Expiry, a 61-day observation, disconnect during retrieval, erasure and preservation of a private draft were checked. Two profile transactions contended for the same operation. The second hit the 350 ms lock limit (55P03), then both rolled back. Replay and revision checks ran separately. This is not a simultaneous multi-host worker crash test.

Creator exercises included labels, drafts, goals, dependencies, dispositions, preferences, versioned experiments, private saves, reports and verified media. A rollback-only publication reference used a published deliverable from an internal collaboration. A permitted Brand received 1,250 followers and, only after separate release, 500 lifetime views. A peer Creator, other Brand and Agent lacked the specific release. Withdrawal hid the facts with cached evidence still present. The privileged setup does not itself prove RLS. The separate read-only audit used the restricted runtime with each subject and actual browser authentication covered all ten accounts.

Local numerical cases include 10 interactions per 100 reached accounts, a 500-view report against a 400 target at 125% provisional achievement, and three observations per variant with median difference 10 and undefined percentage lift over zero. Reach is never added as unique audience. Incomplete coverage suppresses totals and target assessment. No creator images, videos or raw provider archives were added. Publishing and advertising remain disabled.

## Hosted measurements

Windows, Node v24.12.0, local Next.js production server on loopback, remote internal Supabase pooler. Time in milliseconds. Nearest rank, small samples. The numbers include the network for database calls. CPU measurements use returned data in memory. JSON sizes exclude transport overhead.

| Operation | Sample | Median | p95 |
| --- | ---: | ---: | ---: |
| Scoped page persistence in rollback transaction | 25 | 79.325 | 155.607 |
| Prepare and calculate mapped dashboard | 12 | 0.627 | 1.094 |
| Real Meta retrieval | 0 | Unmeasured | Unmeasured |
| Disconnected owner read | 12 | 75.271 | 85.723 |
| Three concurrent owner reads, group elapsed | 12 | 82.885 | 99.670 |
| Connected fixture read, one post and three balances, 1,540 bytes | 12 | 79.822 | 100.002 |
| Prepare that fixture | 12 | 0.173 | 0.585 |
| Creator commands within transaction | 17 | 81.671 | 443.822 |
| Worker page or control command | 11 | 79.178 | 129.369 |
| Worker claim and five-media ingestion | 10 | 147.968 | 156.627 |
| Brand directory / Agent directory | 12 each | 80.910 / 76.937 | 106.845 / 81.486 |
| Brand planning / Agent planning | 12 each | 78.677 / 76.851 | 109.889 / 86.734 |
| Brand matching / Agent matching | 12 each | 0.487 / 0.153 | 3.312 / 0.259 |
| Brand evaluation / Agent evaluation | 12 each | 0.128 / 0.046 | 0.497 / 0.774 |

[Commercial timings](P09-instagram-sync/commercial-timing.json) from scripts/p09-timing.mjs cover one Brand and one Agent, one existing brief each, four ranked and evaluated profiles each, 659 directory bytes and 1,526 plan bytes per role. One first call recorded separately before twelve samples. No real released analytics. The worker median corresponds to about 34 media records per second for the database steps alone. Transaction rollback excludes durable commit cost. No provider requests, throughput guarantees or production load claims.

### Authenticated Chromium

[Page measurements](P09-instagram-sync/hosted-browser.json). Fresh profile for each participant. Each pair is median / p95. Time to the marker includes polling and may precede completion of secondary requests. The document transfer excludes scripts, images and follow-up calls. Creator Overview and commercial Overview are reported separately.

| Page | n | Response start ms | Visible marker ms | Navigation bytes |
|---|---:|---:|---:|---:|
| Creator Overview | 4 | 732.3 / 910.5 | 1567.67 / 1949.54 | 8220 / 8222 |
| Commercial Overview | 6 | 792.8 / 971.1 | 1649.94 / 2210 | 8610 / 8667 |
| Growth Analytics | 4 | 817.6 / 1430.5 | 1447.38 / 2064.13 | 7365 / 7366 |
| Recommended Creators | 6 | 735.2 / 953.6 | 772.76 / 990.38 | 7866 / 7976 |
| Creator Comparison | 6 | 733.7 / 844.5 | 764.44 / 876.93 | 7747 / 7858 |
| Creator Evaluation | 2 | 677.4 / 1048.4 | 708.85 / 1119.2 | 7808 / 7919 |
| Discover Creators | 2 | 742.9 / 772.5 | 774.73 / 819.82 | 7700 / 7811 |

The harness checks the visible Sync Instagram Data control, missing configuration on four Creators, the mobile button, refresh, deferred route fallback, callback rejection, private tooling entry, discovery, profile details, comparison, evaluation, planning, network destinations, JavaScript errors and viewport overflow. The production build was exercised on loopback. These visits did not authenticate against Meta or include synthetic Instagram evidence.

The [isolated browser exercise](../../scripts/p09-controlled-browser.mjs) bundles the actual React components with a [test-only action adapter](../../scripts/p09-controlled-ui.mjs). It runs on a blank page without environment credentials, application traffic, real styles or browser storage. A test ID generator supplies the secure-context API missing on the blank page. It checks the connected KPI values and opens 15 additional Creator screens. Category, improvement target, goal, cadence, experiment, draft and report forms dispatch the expected commands. These checks verify rendering and dispatch. The hosted transaction exercises database writes separately. The harness intercepts print, excludes the private caption and campaign name, rejects a second print after withdrawal and checks Chromium PDF output. It does not exercise a native print dialog or real connected browser session.

### Controlled benchmark retained from the previous checkpoint


[Reproducible JSON](P09-instagram-sync/timing.json) from scripts/p09-benchmark.mjs. Controlled Node v24.12.0 input of 150 media records and 56 balances, 43497 bytes, plus 200 comparison profiles. First call in the same process, then five warmups and 50 measured samples per row. Nearest-rank quantiles in milliseconds.

| Step | First | Median | p95 |
| --- | ---: | ---: | ---: |
| prepare | 5.214 | 1.178 | 4.747 |
| C01 | 2.348 | 1.02 | 1.909 |
| C02 | 10.760 | 0.117 | 0.281 |
| C03 | 10.923 | 1.931 | 2.958 |
| C04 | 19.003 | 3.1 | 7.722 |
| C05 | 39.134 | 10.426 | 16.245 |
| C06_inputs | 9.108 | 6.428 | 10.541 |
| C07 | 6.289 | 2.628 | 5.672 |
| B04 | 1.425 | 0.017 | 0.03 |
| B05 | 2.582 | 2.045 | 3.237 |

## Engineering review and release boundary

The owner adapter indexes unique media in linear time and space. Experiment evaluation builds the reference map once per media change. Matching reuses the existing preparation and sort instead of building every pair. The current application requests features in batches, with up to 500 IDs for planning. Eligibility uses one lookup for a qualifying page, independent of the number of listings. The commercial overview computes coverage from a bounded professional projection. Projection filtering on the server reduces the browser payload. The owner database reader still assembles multiple collections even for narrow requests. Planner and evaluation routes can repeat the directory read. Consider narrower database reads and request-level reuse with the same subject and authorization context. Provider media pages still need up to five individual insight calls. The cache keys include scope, generation, revision, engine, configuration and result schema. Each disclosure uses current permission checks. Concurrent permission changes during rendering still merit adversarial testing.

At the earlier checkpoint the nine inspected relations including indexes occupied 843,776 bytes in a post-fixture sample. EXPLAIN ANALYZE used account_observations_q1 with a sort and limit on an empty result in 0.713 ms. The latest snapshot is in audit.json. This gives no evidence about large populated plans, long-running workers or production capacity.

All four optional Instagram slots are empty. Real authorization, token inspection and refresh, scoped identity, provider version, approved permissions, provider responses, historical availability, incremental corrections, provider-side revocation and full connected role journeys remain uncertified. The [settings guide](P09-instagram-sync/README.md) identifies the server-only fields. No credentials belong in source, logs, screenshots or chat.

Implementation limitations include unattended retention and retry scheduling, advanced report KPI persistence, non-plan action preferences, longitudinal improvement tracking and broader consent-safe commercial measures. Filters apply to groups of 500. The opportunity evidence check and application write run in separate transactions. Complete multi-host recovery and real connected end-to-end persistence across sign-out and restart remain unverified. Customer-facing OAuth approval is outside this internal milestone. The [acceptance matrix](P09-P11-ACCEPTANCE.md) tracks each feature individually. P09–P11 are not production-certified. No P12 work was undertaken. No authoritative baseline diff is claimed.

Preserve the [P05–P08 limitations](P05-P08-VERIFICATION.md), including the unavailable Docker-dependent disposable SQL suites, historical UI parity, bilateral amendments, richer external feedback, provisional review timeout, scheduled processing and production load validation. Keep the P04 Realtime latency investigation on P17. No P12 implementation began.


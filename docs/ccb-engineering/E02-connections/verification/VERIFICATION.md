# E02 local verification

The final workspace run passed **565/565**, including all **544 baseline tests** and **21 focused E02 tests**. The focused run passed 21/21. The non-incremental TypeScript check exited successfully. Chromium passed **52 checks** across both widths on the development server. The same **52 checks** passed again against the optimized production build. Screenshots are from the release run.

## Scenario traceability

Scenario numbers refer to the E02 directive. The 21 focused tests in `tests/connections.test.mjs` include parametrized role reversals, multiple assertions and existing C14/B11 fixture builders.

- **1–7.** Both send directions, all three pending decisions and removal by either participant. Assertions check the sender's and recipient's projections before and after the action.
- **8–16.** Duplicate and reciprocal requests, retries of the original operation, stale revision/attempt, wrong actor, duplicate acceptance and a new attempt after closure. Assertions inspect history and success event counts. Deterministic interleavings cover acceptance versus withdrawal and acceptance versus block in both orders.
- **17–20.** Missing target, impersonated or unsupported actor, self-pair, unauthorized organization and a currently denied membership. The adapter test signs in as an exception applicant without approval.
- **21–29.** Block each direction from empty, pending and accepted state. Both actors lose profile, request, messaging and commercial eligibility. Repeating the same block generates no second mutation. Chromium checks personalized discovery and a direct URL.
- **30–37.** Independent reverse blocks, single and double unblock, retry, fresh request/acceptance, wrong-side unblock, own-list isolation and internal-only event audiences.
- **38–41.** Basic versus connected field allowlists, connection date and excluded private fields. A measured C01 fixture yields 135 authorized followers. The connection itself supplies no measurement.
- **42–46.** Revoke the current C14 metric while retaining the connection. Assert removal in the detailed release, discovery row, prepared matching pool, comparison and evaluation. Injected private C08/C09/C17/C18 fields produce identical outputs.
- **47–52.** The blocked Creator disappears from the comparison directory used to resolve saved IDs. Direct ID, same-role impersonation, another Brand, revoked membership, owner access and anonymous publication have separate assertions. The browser checks the blocked and unauthorized paths and anonymous public retrieval.
- **53–60.** After a social removal and block, start execution, submit a reference and approve its exact version. Verify identical agreed terms and a single deliverable with retained submission history. Commercial command tests reject a new invitation/application between blocked parties. Chromium checks Content Approvals while the ordinary portfolio URL is inaccessible. The existing negotiation and execution suites cover detailed B10/B11 transitions.
- **61–65.** Assert operation/event identity and counts on successes, errors and retries. Block and permission invalidation have no recipient. Clearing a block alone leaves the pair disconnected.
- **66–70.** Both participant indexes resolve the same pair. Replay rebuilds state and events. Local adapter tests cover account switching, persisted unauthorized actor and malformed data. List tests check ordering, identity ties, exclusion, page bounds and empty results.

## Browser workflows

`scripts/verify-connections-browser.mjs` uses the shared CDP harness on loopback, a clean browser profile, real workspace controls and native confirmation dialogs. C14 publication and an agreed B10 fixture are seeded locally. The relationship transitions go through the application.

- **A.** Open the published portfolio from Brand discovery, request, switch to Creator, accept and inspect the connected profile date as Brand.
- **B.** Creator requests, Brand declines and both see the closed attempt.
- **C.** Creator sends and withdraws. Reload and switch back to verify the withdrawn state.
- **D.** Accept, block, inspect private block management, check discovery suppression, unblock and send a new request. The blocked party sees no entry in its own block-management list.
- **E.** Change current C14 release permissions while a connected Brand has its drawer open. Check the expertise disappears, the unmeasured follower count stays unavailable, and discovery no longer matches the withdrawn expertise. The numerical before/after analytics evidence comes from the measured domain fixture. The local UI has no dated follower feed.
- **F.** A mutually agreed campaign remains in the Brand's Content Approvals workspace after blocking. The same authenticated Brand loses direct portfolio access. A separate E01 applicant without access receives the unavailable page, while an anonymous visitor can read the published page.

Both viewport sizes run the complete flows. The harness checks horizontal overflow, JavaScript errors and unexpected external HTTP requests. Screenshots show [desktop connection](connected-1440.png), [desktop block management](blocked-1440.png), [mobile connection](connected-375.png) and [mobile block management](blocked-375.png).

## Production build

The sandboxed webpack build failed to fetch the configured Geist and Geist Mono assets. With outbound font access permitted, the same command, `node node_modules/next/dist/bin/next build --webpack`, completed successfully, including TypeScript, static generation and route tracing. The optimized app served HTTP 200 at the local root.

## Reproduction and scope

Run `node --test tests/connections.test.mjs`, `node --test tests/*.test.mjs` and `node node_modules/typescript/bin/tsc --noEmit --incremental false` from the Creator–Brand project. For browser verification, start the local Next development server on port 3131, warm the root and portfolio routes, set `CCB_BRAND_DASHBOARD_URL=http://127.0.0.1:3131` and run `node scripts/verify-connections-browser.mjs`. Use `node scripts/benchmark-connections.mjs` to reproduce the benchmark.

The [benchmark data](benchmark.json) report medians of seven measured trials following two warmups at each size and density. Preparation includes JSON parsing, validated transition replay, current-state maps and internal events. Pair lookups, directional booleans and policy checks are repeated on an existing index. Page, discovery, cards and bulk figures measure the entire relevant participant set. Transition validation includes creation of an empty index and first mutation. Timings exclude network traffic, React rendering, PostgreSQL locking and RLS.

Website regression evidence is the previously verified 189-test baseline. The separate production checkout was outside the authorized E02 workspace. Browser storage is a controlled demo boundary. Concurrent production writes, independent system acceptance and production database integration remain open.



## Retrieval measurements

Median milliseconds per operation or candidate batch, measured in the local Node process. Sparse fixtures assign 5% of pairs to the selected Brand and dense fixtures assign 80%. Remaining pairs belong to other organizations. Blocked and pending pairs alternate by deterministic fixture rules. Seven measurements follow two discarded warmups. Rebuilding consumes all N history records; each warm batch consumes only the selected Brand's candidates.

| Records | Distribution | Candidates | Prepare | Pair | Own block | Reverse block | Request page | Permission | Discovery | Cards | Transition | Bulk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 100 | sparse | 5 | 0.4377 | 0.000198 | 0.000199 | 0.000172 | 0.0057 | 0.000265 | 0.0015 | 0.0032 | 0.002228 | 0.0018 |
| 100 | dense | 80 | 0.5171 | 0.000167 | 0.000281 | 0.000178 | 0.0427 | 0.000291 | 0.0191 | 0.0383 | 0.002061 | 0.0223 |
| 1000 | sparse | 50 | 3.7847 | 0.000172 | 0.000191 | 0.000186 | 0.0136 | 0.000252 | 0.0131 | 0.0157 | 0.002103 | 0.0126 |
| 1000 | dense | 800 | 3.3046 | 0.000165 | 0.000192 | 0.000197 | 0.3628 | 0.000307 | 0.2433 | 0.2925 | 0.002058 | 0.2151 |
| 10000 | sparse | 500 | 44.1717 | 0.0002 | 0.000187 | 0.000194 | 0.1324 | 0.000259 | 0.1266 | 0.1576 | 0.001924 | 0.1365 |
| 10000 | dense | 8000 | 40.0439 | 0.000231 | 0.000189 | 0.00018 | 2.9157 | 0.000249 | 1.9579 | 2.3956 | 0.002344 | 2.2354 |

Cold replay and full-journal rewrites grow with history. The dense 10,000-record fixture filters and sorts the 8,000-candidate local participant set for request pages. A production cursor and participant/state indexes avoid loading that complete set for each page.

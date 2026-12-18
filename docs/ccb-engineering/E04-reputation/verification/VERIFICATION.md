# E04 verification

## Results

- Workspace regression passed **576/576**, including all **571 baseline tests**. The focused E04 suite passed **5/5**.
- Chromium passed **72** development checks and **78** optimized-build checks across **1440 px desktop** and **375 px mobile**.
- Non-incremental TypeScript and the optimized webpack build passed. The build used permitted downloads of the existing Geist and Geist Mono assets.
- The optimized server returned **200** for the workspace, Brand access, portfolio and media-kit routes. The development-only demo Admin and its legacy redirect returned the expected **404** on that server.
- The separate website's **189 tests** are the previously verified baseline.

## Scenario mapping

- **1–16 · Completion and ownership.** The E04 domain tests use actual B10 agreement acceptance and B11 start, submit, approve and finish operations. They check both parties, incomplete and cancelled workflows, forged or foreign IDs, a second Creator on the same campaign, denied actors and revoked E01 membership. An accepted E02 connection with no corresponding completion cannot authorize a submission. Messaging is outside the eligibility inputs.
- **17–32 · Content and receipts.** Tests cover integer extremes, invalid numeric values, blank and oversized feedback, Unicode, foreign actors, duplicate operations, changed retries and multiple Brand employees. A different verified collaboration permits a second review. Chromium verifies literal script and image markup remains inert, and a rapid duplicate submit leaves one record.
- **33–45 · Publication.** One submission remains private to its author. The opposite party receives no rating, text or count until release. Both submissions publish immediately if eligible. Test one millisecond before the hold, the precise cutoff, late submissions, repeated processing, reload and event field minimization. Chromium advances an injected clock in the browser and checks the resulting persisted release, distribution and pagination.
- **46–57 · Aggregation.** Verify null, one-star, five-star, mixed and 100,000-rating states. The five published fixture reviews sum to 22, average 4.4 and show 60%, 20% and 20% at five, four and three stars. One pending rating leaves results unchanged. Release yields a six-review average of 23/6. Restriction or completion invalidation restores the original aggregate. Duplicate or malformed persisted rows fail closed. Other organizations stay isolated and stable pages handle equal publication times.
- **58–70 · Privacy and business boundaries.** Removal preserves history and blocking hides ordinary profiles and review details. Completed parties can still submit from the scoped collaboration view. The adapter test confirms the B11 record is byte-equivalent after both reviews. Existing B05 and C14 regression suites pass separately. Browser account switching and domain E01 revocation invalidate stale authorization. The workspace has no unrestricted Admin review endpoint or UI.

## Chromium evidence

- **A. Mutual review.** Use B11 controls to start the agreed work, submit the reference, approve its exact version and complete the collaboration. Creator sends a review. Brand sees zero received reviews until it submits the reciprocal review. Verify both published profiles and author activity.
- **B. Single-sided release.** Submit one review and verify the existing rating stays unchanged. Advance the browser clock to the controlled hold boundary, trigger focus and verify the newly authorized reviews and recalculated average.
- **C. Invalid attempts.** Pending executions and approved-but-incomplete deliverables expose no review form. A foreign organization has no review prompt. Rapid repeat attempts produce one row. Domain tests cover arbitrary IDs and current membership rejection.
- **D. Profiles.** Inspect Creator and Brand reputation, distribution, attributed review cards, dates and stable history pages. Creator discovery receives count and rating only when authorized, through the existing E02 profile decision.
- **E. Block and obligations.** Block the Brand from Connections, confirm it disappears from ordinary discovery, verify the completed collaboration and authored review remain accessible, and confirm no direct-message access.
- **F. Safety and persistence.** Submit regional-language text and malicious markup as literal text, reject oversized feedback, reload the workspace and verify account switching and responsive layout.

Screenshots — [Creator reputation at 1440 px](creator-reputation-1440.png), [Creator reputation at 375 px](creator-reputation-375.png), [Brand reputation at 1440 px](brand-reputation-1440.png), [Brand reputation at 375 px](brand-reputation-375.png).

## Benchmarks

[Repeated benchmark measurements](benchmark.json) cover 100, 1,000, 10,000 and 100,000 reviews, with either four reviews per profile or a concentrated five-profile workload. The pure domain fixture uses checked B11 completion-shaped evidence and synthetic pair/record identifiers. Eligibility timing calls the actual B11 verifier separately. Preparation measures validated JSON hydration and unique/keyed index construction. Parse-only and serialization timings are reported separately. Each row reports the median and nearest-rank p95 of seven measured samples after two warmups.

Preparation and eligibility recalculation are O(N) in the relevant journal. Pair receipt and author-set lookups take expected O(1) map access before materializing rows. Warm profile summaries use a memoized exact aggregate. Sorting a published profile history costs O(K log K) once per projection for K subject reviews, and gate-filtering scans that subject only. Pagination emits at most five records. Pending processing scans pending collaboration keys and at most two reviews per key. Concentrated subjects and whole-journal browser serialization are the scaling limits. Node fixtures at 100,000 reviews remain outside browser storage and the timings exclude PostgreSQL, network and RLS.

On Windows x64 with Node 24.12.0 and an Intel i5-1155G7, the 100,000-review fixture across 25,000 profiles prepared in 585.09 ms median and 870.59 ms p95. Warm retrieval for all 25,000 summaries took 8.92 ms median. Concentrated in five profiles, preparation took 398.54 ms median and 555.08 ms p95. The warm history page took 0.291 ms median and a full restriction recalculation took 49.30 ms. The benchmark JSON includes the remaining sizes and operations.

## Reproduction

Run `node --test tests/reputation.test.mjs`, `node --test tests/*.test.mjs` and `node node_modules/typescript/bin/tsc --noEmit --incremental false`. Run `node scripts/benchmark-reputation.mjs` to regenerate the numeric evidence. Set `CCB_BRAND_DASHBOARD_URL` to a local Next dev or optimized server and run `node scripts/verify-reputation-browser.mjs`. The harness starts a fresh Chromium profile for verification and captures both viewports.

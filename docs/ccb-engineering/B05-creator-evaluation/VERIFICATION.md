# B05 local verification

The takeover run passed **417/417** existing automated tests and TypeScript. At takeover A01–A16 and A18 had source implementations awaiting B05 verification. A04 still needed compatible component composition, and the formal A17 sensitivity suite and B05-specific integration/benchmark evidence were outstanding. The final run passed **429/429**, including **12 focused tests**. No prior test or assertion was changed. TypeScript passed. The package has no configured lint command. The production build was not rerun because of the known Geist font retrieval failure. No production build result is claimed.

## Numerical and privacy fixtures

- **F01–F06.** The content fixture combines exact duplicates, conflicting duplicates, wrong creator, wrong connected account, old data, wrong age, invalid scope, a negative count and a valid zero. The result equals the clean three-post input. Other rate definitions cannot supply a reach denominator.
- **F07–F11.** Views 4,000, 5,000, 6,000, 7,000, 100,000 give median 6,000, mean 24,400, Q1 5,000 and Q3 7,000. All five survive. Interactions/reach pairs 10/100 and 10/400 give 4% weighted, 6.25% mean and 6.25% median. Missing and zero denominators remove both parts of their pairs. A valid 3/2 result remains 150%.
- **F12–F17.** For 10, 12, 14, 16, 100 the median is 14, MAD 2, relative MAD 0.142857 and IQR 4. A zero median suppresses relative dispersion. For 70, 20, 10, top share is 70%, H=0.54 and effective count=1.851852. Four equal contributions give H=0.25 and effective count=4. Zero total leaves concentration unavailable.
- **F18–F23.** Observations at days 0, 2 and 4 with 100, 110 and 120 followers yield change +20, relative change +20% and slope +5 followers/day. Reversing the values gives −5/day. Repeated timestamps collapse and conflicts are excluded. Irregularly spaced observations on the same line also yield +5/day. With median 14 and MAD 2, moving the high point from 24 to 25 changes the unusual count from zero to one. Zero MAD suppresses the diagnostic. The model emits counts, with no fraud label.
- **F24–F28.** Country shares 0.7, 0.2 and 0.1 give H=0.54, dominant share 0.7 and effective count 1.851852. Reporting only the first two leaves 0.1 unreported and complete concentration unavailable. Duplicate labels including case/space aliases are rejected. A single-category population has effective count 1 and no penalty. Each demographic dimension retains its own population and categories.
- **F29–F35.** Ten due completed mandatory deliverables with eight timely completions give 100% completion and 80% punctuality. The nominal independent-trial Wilson bounds are 0.49016247 and 0.94331785. The ordinary Brand feed with these same counts has no inferential interval. Empty history has no rate. Future and rescheduled-future deadlines and confirmed scope removals are excluded. A valid revised deadline changes the timing assessment. Multiple revision events on one deliverable count once. Foreign tenant, foreign creator and duplicate links leave the owned result unchanged. Timing alone assigns no blame.
- **F36–F39.** Midrank of 4 in [2,4,4,8] is 0.5, displayed as 50 on the percentile scale. The four-member set is suppressed under the normal ten-creator policy. A twelve-creator aligned benchmark passes. Moving three creators to another measurement window leaves nine and suppresses it. Identical observations repeated by one creator do not increase support. Reordering the directory or content gives the same evaluation.
- **F40–F45.** A measured C01 series flows through currentPortfolio → B02 → B05. Opt-in yields the expected +5/day slope, without releasing raw follower levels. Withdrawing the trend permission preserves the independently permitted net change. Withdrawing its base metric removes both. Changing hidden values or private diagnostic data leaves the whole visible result identical. Unpublication removes the evaluation. Reload resolves the current grant and the Brand's saved creator ID. The browser verifies immediate removal of a shared C13 count and reopens the limited profile after reload.
- **F46–F50.** Existing B03 assessment and B04 comparison suites and browser scenarios passed. Running B05 on the same comparison directory leaves the comparison unchanged. The example explanation reports 6,000 views across five selected posts. Changing the extreme to 1,000,000 moves the mean to 204,400 and leaves the median at 6,000. Two posts are insufficient for typical performance. Changing the minimum to eleven suppresses a ten-creator cohort. A 500-post sequence from 0 to 499 yields median 249.5.
- **F51–F54.** A stale index rejects another day or Brand. Rebuilding from expired facts omits the trend. Private/revoked evidence cannot establish benchmark support. Derivatives follow the grant and selected reference. A separate end-to-end test feeds the canonical C04 engine, current C14 release and B02 directory into B05 and checks actual reach, views and paired rates. Revoking selected posts removes detail. Neither public portfolio nor media kit contains these extra fields. The application has no universal quality score. The unchanged Creator suites ran in full.
- **Additional integration.** C14-released likes/comments of 80/20 produce an 80/20 split across those components only. Hiding one removes the split. Controlled C13 history, post signals and profile editing exercises use test-local inputs. Customer measurements were never populated from the worked example.

## Browser evidence

**58 B05 Chromium checks** passed. The 1440 px and 375 px scenarios cover entry via discovery, matching and comparison, profile/shortlist/compare actions, missing commercial data, the isolated twelve-creator example, keyboard activation, numerical growth, engagement, benchmark and delivery labels, scope and tenant switching, reload, opt-in publication and revocation. The browser revocation fixture uses a shared C13 history count and professional fields. The dated Instagram numerical release and revocation paths are covered by controlled domain integration and the worked example. The harness checked document overflow, JS exceptions/console errors and unexpected external HTTP requests.

The existing B01, B02, B03 and B04 browser scenarios passed **25, 44, 42 and 52** checks respectively. Each harness used an isolated Chromium profile against the local Next.js application. [Desktop screenshot](verification/desktop-1440.png) · [Mobile screenshot](verification/mobile-375.png) · [B05 browser scenario](../../../scripts/verify-creator-evaluation-browser.mjs)

## Timings

Node 24.12.0 on Windows x64, Intel Core i5-1155G7 @ 2.50 GHz. Each measurement used four warm-up batches, then 21 measured batches. Values are milliseconds per operation, with batch sizes of 1–1,000 recorded in the benchmark script. P95 is the twentieth ordered batch. Mixed C14 inputs contain 500 rows with duplicate, expired and foreign-account observations. Directory scenarios use one released measurement per creator. Figures cover local engine work; allocation/GC, network, server authorization and UI paint were not profiled separately. Memory reporting is limited to algorithmic bounds. [Reproducible benchmark](../../../scripts/benchmark-creator-evaluation.mjs)

| Workload | Median ms | P95 ms |
|---|---:|---:|
| C14 mixed source qualification, 500 rows | 1.3944 | 1.5367 |
| Dated follower trend, 10 / 30 / 60 observations | 0.0340 / 0.1383 / 0.4096 | 0.0575 / 0.1808 / 0.4522 |
| Content qualification plus features, 20 / 100 / 500 posts | 0.1042 / 0.4320 / 2.0875 | 0.1854 / 0.7004 / 2.1986 |
| Robust statistics alone, 20 / 100 / 500 values | 0.0211 / 0.0460 / 0.4608 | 0.0340 / 0.0676 / 0.5297 |
| Directory plus sorted cohorts, 100 / 1,000 / 10,000 creators | 0.6860 / 7.3834 / 75.2591 | 1.1829 / 8.1841 / 83.6176 |
| Qualification and feature preparation, 10,000 | 65.9970 | 73.4570 |
| Compatible cohort grouping/sort only, 10,000 | 5.1613 | 6.4357 |
| Warm selected creator model | 0.0013 | 0.0029 |
| Explanation generation for one model | 0.0005 | 0.0014 |
| Rebuild after one grant revocation at 10,000, then evaluate | 73.3514 | 79.8552 |
| Aggregate 100 linked deliverables sharing one completion timestamp | 0.1921 | 0.2453 |

The isolated map lookup rounded to 0.0000 ms at four decimals. It is below the reporting resolution. The separate timing rows are independent runs and need not sum exactly.

## Complexity, reproducibility and limits

For N directory profiles and M released features, qualification scans each profile's released values and selected references. Deduplication uses maps, with deterministic per-profile sorting. Sorting compatible cohorts costs at most O(M log M), with O(N+M) directory and scalar-feature space plus authorized post references. Warm scalar lookup is expected O(1), followed by O(log n) midrank per measurement in its cohort. Selecting a creator computes compatible content summaries once per index. With P selected content observations, deduplication, type-7 quantiles, MAD and the canonical sorted top-k shares take O(P log P) time and O(P) working space. Computing H from known shares is linear. Audience partitions cost O(K log K) to present K segments in share order.

For D distinct retained snapshot dates, exact Theil–Sen generates O(D²) slopes and sorts them in O(D² log D) time with O(D²) temporary space. Sixty elapsed days permit at most 61 distinct snapshot dates. Grouped operational processing is linear in linked deliverables, review events and distinct timestamp conversions after B01's indexed ownership joins and deterministic link ordering. Computing Wilson bounds then costs constant time and space. Grant changes discard affected in-memory views. Full local rebuild cost at 10,000 supports a production plan for incremental, authorization-aware refresh.

Run from the project root:

```powershell
node --test tests/creator-evaluation.test.mjs
node --test tests/*.test.mjs
node_modules\.bin\tsc.cmd --noEmit
node scripts/benchmark-creator-evaluation.mjs
node scripts/verify-creator-evaluation-browser.mjs
```

Browser runs require the existing local Next server and Chromium harness. No authentication infrastructure or production migration was applied. Exact production permissions, clustering, provider data quality, representativeness, cold-start and tail latency need independent verification. [Method and production design](README.md)


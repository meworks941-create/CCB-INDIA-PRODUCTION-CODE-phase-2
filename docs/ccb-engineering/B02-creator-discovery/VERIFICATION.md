# B02 local verification

## Executed checks

- `node --test tests/brand-discovery.test.mjs`: 13 passed.
- `node --test tests/*.test.mjs`: 402 passed, 0 failed, 0 skipped. The 389 takeover tests remain included.
- `node_modules/.bin/tsc --noEmit`: passed.
- `node scripts/verify-brand-discovery-browser.mjs`: 44 automated Chromium actions/assertions passed at 1440 and 375 px.
- `node scripts/verify-brand-dashboard-browser.mjs`: all 25 B01 Chromium actions/assertions passed after sharing the harness.
- No configured lint script or lint configuration was found. The production build was not run; the existing Geist retrieval limitation remains documented. Git reported “not a git repository” from the project. This inventory describes the work, without claiming an authoritative baseline diff.

## Fixture evidence

| Requirements | Observed behavior |
|---|---|
| F01–04 | Exact punctuated handle ranked ahead of exact name and name prefix. Telugu identity, native-language aliases, case, whitespace, prefix retrieval and repeated terms passed. |
| F05–06 | From 9,999 / 10,000 / 50,000 / 50,001 followers, the inclusive 10,000–50,000 filter retained the middle two. Cross-dimension AND and within-dimension OR passed. |
| F07–09 | Zero interactions per reach passed a minimum of zero. Absent value, denominator zero, other account, different metric, seven-day period and mixed paid scope all failed the same filter. |
| F10–12 | A Pune-based creator passed independent 40% India and 40% age 18–24 thresholds. Country threshold 40.01% excluded the profile. Neither a creator location of India nor a joint 16% audience was inferred. |
| F13–14 | Changing hidden engagement from 0 to 150 produced identical index-visible results, counts, facets and ordering. C01 growth data produced exactly 100 followers through publication and C14. With sharing removed, the threshold returned zero profiles while the public language still retrieved the creator. |
| F15–17 | Exact duplicate counted once. Conflicting IDs/handles, empty Brand context, foreign handle/account and unpublished owner were excluded. |
| F18–19 | A declared zero-price fictional listing passed a zero ceiling; missing owner pricing failed it. Availability matched a declared label. No availability or price was derived for the owner. |
| F20–23 | Reversed source order returned identical IDs. Paging 20 tied/mixed profiles yielded all 20 once. A repeated Travel tag contributed one count. Empty/punctuation search, no matches and out-of-range pages passed. |
| F24–25 | Stale and incomplete measurements were denied at C14. Private test markers in diagnostics, email, projects and collaboration fields never entered retrieval. |
| F26 | Creator-to-Brand navigation, B01 overview, saved selection, profile navigation and reload exercised in Chromium. Prior module assertions ran in the full suite. |
| F27 | Two orderings of 10,000 fixture rows each yielded the same 5,000 filtered IDs. |
| Additional | Controlled qualified metrics preserved 800 account views, 600 reached accounts and a median of 12.5 seven-day Reel views. A two-Reel cohort failed qualification. Hindi aliases counted once per creator. |

## Browser evidence

The test switched from Creator to FinEdge India, found 24 fictional profiles, paged, retrieved an exact handle, opened and dismissed the preview with Escape, changed a shortlist entry, cleared search, used keyboard focus and Space on Filters, combined Finance and Telugu to get three profiles, rejected reversed bounds, sorted followers, and checked the eight-row mobile table. Reload restored the shortlist and reset temporary search. A controlled C14 publication appeared by username with followers unavailable. Simulated cross-tab unpublication removed both the open portfolio and its search result. Actual dated numeric and demographic fixtures run at the domain layer. No unexpected external HTTP requests, document overflow or browser JS errors were observed.

[Desktop results](verification/desktop-1440.png) · [Mobile filters](verification/mobile-filters-375.png) · [Mobile results](verification/mobile-results-375.png)

## Domain benchmark

Windows x64, Intel Core i5-1155G7 @ 2.50 GHz, Node 24.12.0. Three warm-up iterations followed by seven measured iterations per size in one process. Values are phase medians in milliseconds. Each iteration constructs unique fictional identities using the existing 24 profile templates, builds the projection and index, searches prefix “fin” with Telugu selected, accumulates facets, then sorts by descending followers. The script checks result counts. These are local CPU timings; rendering, network, database authorization, analytics ingestion and simultaneous users are outside this measurement.

| Creators | Matches | Projection + index | Query + filters + facets | Sort |
|---:|---:|---:|---:|---:|
| 100 | 13 | 1.338 | 0.096 | 0.007 |
| 1,000 | 125 | 10.919 | 0.749 | 0.061 |
| 10,000 | 1,250 | 94.616 | 3.513 | 0.811 |

[Focused tests](../../../tests/brand-discovery.test.mjs) · [Benchmark](../../../scripts/benchmark-brand-discovery.mjs) · [B02 scenario](../../../scripts/verify-brand-discovery-browser.mjs) · [Shared browser harness](../../../scripts/brand-browser-harness.mjs) · [B01 regression scenario](../../../scripts/verify-brand-dashboard-browser.mjs)


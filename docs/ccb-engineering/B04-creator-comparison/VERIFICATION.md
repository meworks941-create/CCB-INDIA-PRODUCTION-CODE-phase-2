# B04 verification

## Executed checks

- Focused B04 tests passed **7 of 7**. The full suite passed **417 of 417**, preserving all 410 baseline assertions. TypeScript passed.
- Chromium passed **52 B04 checks** at 1440 and 375 px. B01, B02, and B03 Chromium passed 25, 44, and 42 checks respectively.
- The scenario selected creators from search and matching, exercised the four-profile cap, replaced and removed profiles, opened a drawer and dismissed it with Escape, changed a shortlist, and switched from Creator to two Brand workspaces. The brief changed and its old result disappeared. Reload restored only IDs. A controlled published creator lost a shared profile field immediately after revocation and was removed after unpublication, including from the open profile drawer.
- The worked example rendered incompatible 7-day and 30-day windows, a 1.8-point difference, a 90% composition similarity, separate price units, and the lowest compatible price label. The actual demo supplied missing analytics and booking confirmation states. At 375 px, the keyboard-focusable table scroll stayed within the region. No browser JS errors, unexpected outbound HTTP or final document overflow occurred.
- The analytics revocation and inaccessible-value noninterference checks use controlled C14 evidence in the domain suite. Chromium exercises sharing revocation on a published professional section because the ordinary portfolio cannot supply comparable dated measurements. The isolated browser storage update uses the same listener as a second tab.
- No lint task is configured. The production build was not rerun due to the known Geist retrieval issue. Git metadata is unavailable for a source diff.

[Desktop comparison](verification/desktop-1440.png) · [Mobile analytics example](verification/mobile-375.png)

## Numerical and behavioral results

- **F01–03, F31–32.** Duplicate, malformed, unavailable, stale and unpublished IDs are excluded from the active comparison. Four valid IDs remain after reconciliation. Replacement preserves ordering. Browser reload and Brand context switching exercise live storage.
- **F04–10.** Engagement per reach cannot mix with per-follower definitions, mismatched periods, populations or units. Seven-day median Reel views are separate from account views. Against 3.4%, 5.2% yields +1.8 percentage points and +52.941176% relative. A zero reference or signed growth omits relative change.
- **F11–14.** The existing canonical robust engine yields median 6,000 and IQR 2,000 from [4,000, 5,000, 6,000, 7,000, 100,000]. Valid pairs (8,100) and (60,300) give 17%; a missing denominator contributes neither term. Valid zero remains a measurement. These utilities and canonical C04 median qualification are verified without exposing unshared IQR or per-post rate statistics.
- **F15–18.** [0.6,0.4] vs [0.5,0.5] gives TVD 0.1 and 90% similarity. A 0.6 partial partition retains 0.4 unreported, with no full TVD. Comparison never sums city and country, fills absent segments with zero, or infers joint distributions or shared individuals.
- **F19–24.** Three aligned readings among four selected give 75% coverage. One reading produces no highlight. Equal values share a highlight. A lower price label describes compatible INR per-Reel cost only. INR per campaign yields no difference against INR per Reel. Date-specific availability requires confirmed compatible evidence.
- **F25–26.** The selected B03 output equals the selected slice of B03 assessment with the same policy, cohort, date and brief. Price-unknown gates remain unresolved. A changed brief produces a different result. The UI clears prior match comparisons during editing.
- **F27–30.** Hidden value mutations produce identical published comparison output. Revocation removes cells, deltas and highlights even when the reference was revoked. Released data outside the retention window no longer contributes. Wrong metadata and insufficient format samples fail qualification. Reversing source-map order preserves the model.

## Benchmarks and complexity

Windows x64, Node 24.12.0, Intel Core i5-1155G7 @ 2.50 GHz. Per directory size, three warm-up rounds and eleven measured rounds. Each round builds the B02 authorized directory and comparison map from existing synthetic templates. Warm measurements average a batch of 100 model builds per selection size for each round. The values below are medians across the timed rounds in milliseconds. Warm models use two or three isolated authorized fixture profiles with aligned and incompatible readings. The four-profile case adds a fictional directory profile. The benchmark excludes provider observation ingestion, B03 evaluation, React rendering, network and database access.

- **100 profiles:** cold map 0.1099 ms. Warm two, three and four selections 0.0666, 0.1002 and 0.1080 ms.
- **1,000 profiles:** cold map 0.5667 ms. Warm selections 0.0653, 0.1067 and 0.0980 ms.
- **10,000 profiles:** cold map 5.1053 ms. Warm selections 0.0674, 0.0997 and 0.1086 ms.

After B02 projection, directory preparation is O(N) time and space for N creators. Selected lookup uses at most four indexed fetches for a valid selection. Reconciliation of a malformed restored array is linear in its scanned length. Warm work scans K selected profiles and their M released metric keys, checks each signature, and compares each eligible reading to one reference. Attribute/distribution work also scales with the number of disclosed values. Row ordering adds O(M log M); group sorting per row is bounded by K≤4. The largest aligned group and a single-reference comparison avoid O(K²M) pairwise materialization. The optional B03 section additionally assesses K candidates against the current brief and reuses the full prepared cohort. These are local microbenchmarks, not production latency estimates.

[Focused tests](../../../tests/creator-comparison.test.mjs) · [Bench harness](../../../scripts/benchmark-creator-comparison.mjs) · [Chromium harness](../../../scripts/verify-creator-comparison-browser.mjs) · [Design and production plan](README.md)


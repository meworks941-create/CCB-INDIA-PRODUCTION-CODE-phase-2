# B06 Verification

**Browser follow-up during B08.** 61 local Chromium checks passed, with captures at 1440 and 375 px. This run supersedes the earlier startup limitation recorded below. [Verification evidence](../B08-campaign-planning/VERIFICATION.md#browser-evidence)

## Execution results

| Check | Result |
|---|---|
| Focused B06 suite | **15/15 passed** (`node --test tests/creator-shortlists.test.mjs`) |
| Focused B01 + B06 suite | **30/30 passed** (`node --test tests/creator-shortlists.test.mjs tests/brand-dashboard.test.mjs`) |
| Full automated suite | **444/444 passed**; the inherited 429-test baseline is preserved, with 15 B06 tests added (`node --test --test-reporter=dot tests/*.test.mjs`) |
| TypeScript | **Passed** (`node node_modules/typescript/bin/tsc --noEmit`) |
| Lint | Not configured: no `lint` script or ESLint dependency exists in `package.json`. |
| Production build | Not retried. The inherited environment failure is the existing Google Fonts fetch in the Geist build step. |
| Chromium B06 interaction, responsive layout, browser errors and print | **Not completed.** See the environment limitation below. |
| Source diff | No authoritative Git diff is claimed; usable Git metadata was unavailable in this continuation. |

The first full-suite run after introducing explicit summary availability exposed one stale expected object in the 10,000-member test. The expectation was corrected to include `availability: "available"`; the final full-suite run passed.

## Fixture outcomes

| Fixture | Outcome |
|---|---|
| F01–F02 | Pass. Repeated saves from the discovery, matching and evaluation paths resolve to one canonical membership. |
| F03–F05 | Pass. A creator belongs to separate lists; removing one membership and deleting its list leave other membership and creator identity intact. |
| F06–F08 | Pass. Foreign Brand/list ownership, foreign or inactive campaign association and unknown creator references fail closed. |
| F09–F10 | Pass. Current directory revalidation hides unpublished/stale identities; an eligible restored reference remains usable. |
| F11–F13 | Pass. Two lists `[A,B]` and `[B,C]` yield **4 memberships / 3 distinct creators**; an available empty directory yields **0 / 0**; a null/unavailable directory reports **unavailable / null / null**, never zero. |
| F14 | Pass. Search, category, language and location use B02-normalized fields. |
| F15–F16 | Pass. Missing engagement does not pass an active bound; measured engagement **0** remains available and distinct. Filter helpers use inclusive boundaries and reject invalid values/ranges. |
| F17–F19 | Pass. Metric sorting uses the current directory projection, missing values are ordered after measured values, ties use stable name/ID ordering, and reversed map construction produces the same order. Saved order is deterministic from append order. |
| F20 | Pass. Changing an unselected C14 metric and a private diagnostic value leaves Brand shortlist output unchanged. |
| F21 | Pass. Removing the current C14 engagement release removes that measurement from output while a still-eligible creator remains in the list. |
| F22 | Pass. At **61 days**, analytics leave the current projection while the eligible creator membership remains. |
| F23 | Pass. Replacing the B03 brief changes freshly assessed results; result rows retain current B03.1 policy and as-of date and are not persisted in the list. |
| F24 | Pass. B03 matching keeps its existing eligibility group, coverage and policy fields. |
| F25 | Pass. B04 continues to enforce its maximum of **4** selected creators. |
| F26 | Pass. B05 evaluation is used as-is and contains no `overallScore` or `qualityScore`. |
| F27–F28 | Pass. Bulk add deduplicates repeated targets; one invalid target or a request over 500 IDs rejects the complete batch without mutating existing IDs. |
| F29–F30 | Pass. Shortlist records contain no application, invitation or collaboration status. Shortlist removal mutates only membership state. |
| F31 | Pass. B01 counts the distinct union of general saves and Brand-owned named-list memberships, then includes a distinct application-shortlisted creator; the controlled case reports **3**. |
| F32 | Pass for the local storage contract: FinEdge and UrbanLeaf lists restore from separate keys and foreign list rows are rejected. Browser account switching could not be exercised in this run. |
| F33 | Pass. Unknown private C18 diagnostic data is absent after storage sanitation and changing it does not affect the shortlist projection. |
| F34 | Pass. A **10,000-ID** workload is applied as twenty 500-ID batches; it creates 10,000 unique memberships, repeating all batches adds **0**, and the aggregate remains **10,000 / 10,000**. |
| F35 | Pass for automated regression: the full suite contains all existing Creator and B01–B05 tests and passed at **444/444**. Browser regression checks were not rerun. |

Focused test names and assertion details are in `tests/creator-shortlists.test.mjs`. B01 integration assertions are in `tests/brand-dashboard.test.mjs` and the B06 focused suite.

## Performance measurements

Measured with `node scripts/benchmark-creator-shortlists.mjs` on **Node v24.12.0, Windows x64, Intel Core i5-1155G7 @ 2.50 GHz**. The harness performs **3 warm-up calls and 7 measured calls** for each operation and reports the median in milliseconds. Inputs are controlled synthetic directory rows; the benchmark asserts the expected result cardinality. These are local microbenchmark results, not production SLOs.

| Directory / memberships | Projection build | Resolve | Search + filter + sort | Bulk add (max 500) | Bulk remove (max 500) | Aggregate | Revoke + resolve |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 0.145 ms | 0.057 ms | 0.586 ms | 0.031 ms | 0.038 ms | 0.054 ms | 0.047 ms |
| 1,000 | 0.450 ms | 0.550 ms | 8.078 ms | 0.103 ms | 0.101 ms | 0.438 ms | 0.216 ms |
| 10,000 | 5.273 ms | 4.114 ms | 59.370 ms | 0.121 ms | 0.466 ms | 8.491 ms | 6.873 ms |

Projection build is separately measured from warm membership operations. Bulk add/remove operate on at most 500 IDs, including on a 10,000-member list. Search/filter/sort normalizes creator text and sorts the eligible results, which accounts for its higher cost at 10,000 rows. The benchmark performs no provider calls, image retrieval or model inference.

## Browser and visual verification limitation

The inherited C14 Chromium harness could not establish a working browser session in this environment. Chromium's GPU process failed while opening its persistent Dawn/Graphite cache (`GPUPersistentCache\DawnGraphiteCache`, Windows error `0x20`, file in use); subsequent GPU process startup reported access denied and the browser exited. A browser-access attempt also returned `The browser access host is unavailable`. The fallback desktop Chrome attempt remained on “Loading your workspace…” without React hydration and was closed. This continuation did not produce B06 screenshots or verify print output, mobile overflow, keyboard dialog focus, console errors or outbound requests.

`scripts/verify-brand-shortlists-browser.mjs` contains the intended B06 flow, including 1440 px and 375 px checks, storage reload, Brand switching, profile/evaluation, matching, compare, keyboard selection and screenshots. Its collection-result expectation was corrected to reflect the two creators added in the fixture. The harness remains **unverified** until run in an available Chromium environment. No screenshots are represented as B06 evidence.

The user's C08 artifacts and source files were not modified. The existing Google Fonts production-build failure was not retried. No formal B06 acceptance or production-readiness claim is made.

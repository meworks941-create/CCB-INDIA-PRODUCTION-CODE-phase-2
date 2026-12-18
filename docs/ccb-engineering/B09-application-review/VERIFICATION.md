# B09 verification and benchmarks

- **Automated suite.** 475 passing tests preserve all 468 baseline tests and add seven focused B09 tests. No failing or skipped tests. TypeScript passed.
- **Chromium.** The B09 run passed 49 assertions and captured the application workspace at 1440 and 375 px. It exercised campaign switching, application search/order/filter, earlier requirements, matching, B04 and B05 navigation, the accessible confirmation dialog, shortlisting, refusal of an oversized selection, explicit selection, successful bulk rejection, live sharing withdrawal, portfolio unpublication, reload, Brand isolation, Creator withdrawal, synchronized statuses, and private budget and note suppression. The harness checked document overflow, browser JavaScript errors and external requests. [Desktop capture](verification/applications-desktop.png) · [Mobile capture](verification/applications-mobile.png)
- **Regression browser results.** Browser regressions passed for B01 (25), B05 (58), B06 (61), B07 (31) and B08 (46) during B09. The focused tests exercised live B08 reference validation through controlled package feeds. The default browser fixture supplies no typed quote feed, so the browser run exercised missing commercial evidence and changed campaign requirements without generating a real-market quote.
- **Build environment.** The repository has no configured lint script. The local development server was exercised. The known Google Fonts retrieval issue leaves production build verification outstanding. Local Git metadata does not supply an authoritative baseline diff.

## Fixture evidence

- **F01–F04.** Owned campaign and application joins reject foreign Brand records, competing IDs and cross-tenant writes. C12 repeats return a duplicate result. The same creator may apply to a different campaign.
- **F05–F09.** Under review moves to Shortlisted for the owning Brand. Direct acceptance, withdrawal reversal, dependent-record selection, terminal campaign decisions and stale revisions are rejected. An accepted-stage retry is a no-op. Chromium verified exactly one C13 record for an accepted application and a terminal withdrawn stage on both workspaces.
- **F10–F15.** Hindi matched, a known French-only profile failed the mandatory language rule, and missing language remained unknown. Changes to unshared fields and private C18 data had no effect. B04 retained the four-person cap and B05 supplied evaluation by current creator ID. 
- **F16–F22.** Four slots and two occupied identities left two slots. Ordinary pending applications and saved creators did not occupy slots. Absent prices stayed unavailable. USD terms failed the INR selection check. Selected proposals plus incumbent costs exactly equalled INR 40,000. One minor unit less failed. Confirmed dated quotes exercised independent B08 verification, while unknown availability kept the confirmation flag.
- **F23–F25.** Verified B08 references were invalidated by budget or requirements edits, changed explicit scope, portfolio withdrawal, altered cost and fictional workspace ownership. B08 output is read-only in B09 and a selected applicant still requires a separate explicit Brand decision.
- **F26–F30.** All three applicants were refused when two slots remained. Duplicate selections and duplicate applicant IDs failed. A feasible two-person exact-budget batch materialized stage events together. The original rows remained unchanged and repeating the decision returned the same records. The browser reproduced an over-capacity refusal and a successful multi-applicant rejection.
- **F31–F36.** Search matched case and spacing variants. Stable ID ties survived reversed input. Observed zero satisfied a zero filter and failed a one-follower filter. Missing measurements satisfied neither. Five selected out of 20 gave 25%, and the received count agreed with the B01 read model on the same records.
- **F37–F42.** Unpublishing removed profile intelligence while retaining applications. Withdrawn and expired measurements disappeared from numeric eligibility. Creator-facing serialization excluded hidden fields, private notes and Brand-only requirements metadata. Reload restored public stages and current requirements.
- **F43–F48.** Brand switching kept campaign scope isolated. Creator withdrawal synchronized with Brand review. Selection generated no signed agreement, confirmed C13 scope or paid amount. Tests validated 10,000 indexed records. The full suite exercised prior Creator and Brand functionality.

## Benchmark

Fixed seed 905. Windows, Node v24.12.0 and Intel Core i5-1155G7 at 2.50 GHz. For each size, use the same number of application and authorized directory fixtures and 20 available slots. Prepare new indexes during each of nine repetitions. Discard the first two and report the median and maximum of the remaining seven. Warm filtering and mutation validation reuse the prepared directory. Timings exclude browser rendering, local-storage I/O and downstream deal creation. Use the raw data for maxima and the individually measured matching, join and summary stages. [Measured JSON Lines](benchmark.jsonl)

| Applications and profiles | Application index | Directory preparation | Matching | Warm filter/sort | Validate one | Validate twenty | Apply twenty |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 0.18 | 1.01 | 0.39 | 0.03 | 0.53 | 0.56 | 0.02 |
| 1,000 | 1.39 | 9.53 | 2.75 | 0.19 | 1.87 | 1.94 | 0.05 |
| 10,000 | 13.42 | 90.70 | 31.16 | 1.25 | 14.44 | 18.58 | 0.22 |

Units are milliseconds. At 10,000, the measured maxima were 26.10 ms for individual validation, 23.28 ms for batch validation and 0.45 ms to apply the validated batch. The browser persistence adapter retains its existing storage bounds, including its 5,000-row restore limit. The 10,000-row benchmark exercises in-memory processing. It does not predict production service latency or storage capacity.

## Reproduction

Start the local development server for the browser harness. Then run from the project directory.

```powershell
node --test tests/application-review.test.mjs
node --test "tests/*.test.mjs"
node node_modules/typescript/bin/tsc --noEmit
node scripts/benchmark-application-review.mjs
node scripts/verify-application-review-browser.mjs
node scripts/verify-planning-browser.mjs
node scripts/verify-campaign-management-browser.mjs
```

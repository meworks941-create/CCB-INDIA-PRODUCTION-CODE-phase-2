# Verification and benchmark evidence

Environment: Windows x64, Node 24.12.0, pnpm 12.3.4 via corepack, Next 16.4.6 (Turbopack), 11th Gen Intel Core i5-1155G7 at 2.50 GHz. All commands ran from the standalone project.

## Automated tests
- `corepack.cmd pnpm test:audience`: **29 passed, 0 failed.**
- `corepack.cmd pnpm test:growth` (C01 regression): **39 passed, 0 failed.**

Expected values were calculated by hand from the definitions:
- Fixture A: [50, 30, 20] gives proportions 0.5, 0.3 and 0.2, top-1 0.5, top-2 0.8, HHI 0.38 and inverse HHI 2.631579.
- Fixture B: four equal categories give HHI 0.25, H 1.386294361, D 4 and normalized entropy 1.
- Fixture C: one category gives HHI 1, H 0 and D 1. Normalized entropy is undefined for K = 1.
- Fixtures D to F: identical distributions give 0 and 0. Disjoint distributions give 1 and 1. [0.8, 0.2] against [0.2, 0.8] gives JSD 0.278071905, distance 0.527325 and TV 0.6.
- Fixture G: shares 0.2 and 0.5 give +30 pp and ratio 2.5.
- Fixture H: [40, 30] with T = 100 gives coverage 70% and residual 30. Reported-category shares are 0.5714 and 0.4286, labeled "share of reported categories". Population shares are 0.4 and 0.3. Top-3 cannot be exact.

Edge cases covered:
- Input validation: empty input, zero total, negative values, NaN, infinity, non-integer and string counts, identical and conflicting duplicates, totals that do not match the categories, half-specified windows and timestamps without an offset.
- Coverage and denominators: withheld and suppressed categories, unknown denominators, and percentage bases including rounding tolerance and the rule that percentages are never multiplied by an unrelated total.
- Comparison rejection: mixed units, account mismatch, provenance mismatch, incompatible periods (outside the window, undated snapshot, different windows) and provider-withheld comparisons.
- Category alignment: true zeros in complete comparisons, "not reported" in limited comparisons, zero and tiny baseline ratios.
- Gender and joint breakdowns: unspecified gender is preserved, and joint breakdowns are kept separate from marginal ones.
- History: available, single snapshot, overlapping windows and undated sets.
- Retention and dates: datasets outside retention or dated after the analysis date are rejected.
- Wealthcrafter sample: descriptive output only, with no representation claim.
- Insights: deterministic, including when dataset order is reversed, and the prohibited-language checks pass.

Invariants were checked over 200 seeded random distribution pairs: JS and TV symmetry, bounds of 0 to 1, zero self-distance, proportions summing to 1, and order independence of HHI, H and JS.

## Static checks
- `node_modules/.bin/tsc.cmd --noEmit`: passed. One type error, a `ratioStatus` literal widening in `comparison.ts`, was found and fixed.
- `corepack.cmd pnpm build`: passed, including TypeScript and static generation. The routes `/`, `/_not-found`, `/portfolio/[handle]` and `/media-kit/[handle]` were generated.

## Browser verification (headless Chrome over CDP against `next start`)
**34 of 34 checks passed.** The following were checked:
- **Measured sample:** Bangladesh 1,361 leads followers, labeled "of reported categories". The followers-versus-reached comparison is unavailable because there is no collection date. The gender-limitation insight appears. The account KPI strip is hidden.
- **Population switching:** reached accounts show India with 1,460. Engaged accounts show "Not collected".
- **Keyboard:** pressing Enter on a focused population tab activates it.
- **Gender breakdown:** Unspecified 1,562 is preserved.
- **Synthetic scenario:** the provenance banner appears, the UAE representation insight shows +10.0 pp and 3.50×, and the target-market table works. An invalid market is rejected. A valid one is added and stored per synthetic account. Statistical details expand.
- **Unavailable and limited states:** provider withheld, partial-coverage residual row, incompatible-period reason, and return to the measured source.
- **Responsive widths** 320, 375, 390, 768, 1024 and 1440: no page-level horizontal overflow, and no Audience element extends past the viewport. Tables scroll inside their wrappers.
- **Public routes:** `/portfolio/askwealthcrafter` and `/media-kit/askwealthcrafter` render 2,854 and 3,175 characters with no demographic strings (Bangladesh, 1,361, 1,460, Unspecified, Reached accounts, Shannon).
- **Errors:** no runtime exceptions or console errors.

Defect found and fixed: at 320 to 390 px, the population tab row overflowed by up to 80 px. Tabs now wrap below 560 px, and the check was rerun after rebuilding.

Two caveats apply. The demo session opened directly in the Creator workspace, so the demo-login screen itself was not exercised. Screenshots at 1440 and 375 px were reviewed visually, but colour contrast and touch interaction were not measured.

## Benchmark (`corepack.cmd pnpm bench:audience`)
Each creator is one synthetic profile, cycling through the 12 scenarios. One run covers full normalization, analysis, all comparisons, history and insights. Figures are the median of 5 runs after warm-up.

| Creators | Datasets | Categories | Median | Per creator | Heap delta |
|---|---|---|---|---|---|
| 1 | 12 | 60 | 0.85 ms | 0.85 ms | 0.94 MiB |
| 100 | 954 | 4,521 | 28.73 ms | 0.29 ms | 2.00 MiB |
| 1,000 | 9,504 | 44,796 | 245.14 ms | 0.25 ms | 3.92 MiB |

Complexity: normalization, proportions, HHI, entropy, coverage, JS and TV are O(n) in categories. Top-k and display ordering are O(n log n). Comparisons are O(n) over the category union, for a fixed 3 pairs per breakdown. There are no pairwise account comparisons. In React, the analysis is memoized per source and the insights per source and target set. This is a single-thread local measurement and does not support a production capacity claim.

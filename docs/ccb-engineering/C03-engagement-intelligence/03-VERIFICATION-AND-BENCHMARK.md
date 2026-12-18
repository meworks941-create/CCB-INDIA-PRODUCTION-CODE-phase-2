# Verification and benchmark evidence

Environment: Windows x64, Node 24.12.0, pnpm 12.3.4 via corepack, Next 16.4.6 (Turbopack), Intel Core i5-1155G7 at 2.50 GHz. All commands ran from the standalone project.

## Automated tests
| Suite | Command | Result |
|---|---|---|
| Engagement | `pnpm test:engagement` | **24 passed**, 0 failed |
| C02 audience regression | `pnpm test:audience` | **29 passed**, 0 failed |
| C01 growth regression | `pnpm test:growth` | **39 passed**, 0 failed |

Hand-calculated fixtures:
- **A.** Reach 1,000, engaged 250, interactions 400, views 2,000 give 25%, 40% and 20%.
- **B.** 180 interactions on reach 100 give 180%, not clamped. Engaged 120 on reach 100 gives 120%, flagged.
- **C.** 10% and 2% give a mean of 6, a median of 6 and a weighted rate of 2.727272727.
- **D.** [2, 4, 4, 6, 34] gives mean 10, median 4, MAD 2 and IQR 2.
- **E.** [800, 100, 100] gives top-1 0.8, HHI 0.66 and 1.5151515 effective posts.
- **F.** Value 4 in [2, 4, 4, 8] is at the 50th percentile.
- **G.** 4% to 6% is +2 pp and +50%.
- **H.** 60/10/20/10 of 100 gives 60%, 10%, 20% and 10%.

Edge cases covered:
- **Inputs:** empty data, missing values, zero denominators (no NaN or Infinity anywhere in the output), invalid values and timestamps, and conflicting and identical duplicates.
- **Component totals:** a discrepancy, an unclassified remainder, a derived total and an incomplete subtotal that is never labelled a total.
- **Account rules:**
  - unique account reach versus summed post reach;
  - cumulative snapshot double counting;
  - account, provenance and timezone mismatch;
  - misaligned and 60-day periods;
  - a metric-definition change;
  - paid/organic mismatch for both periods and posts;
  - a zero previous value and zero MAD.
- **Percentile:** insufficient baseline, leave-one-out (100 rather than 91.67), and later-published and later-collected leakage.
- **Content ages:** equal and unequal ages, fixed-age snapshots, a mistimed fixed-age snapshot and missing fixed-age data.
- **Metric support:** unsupported story metrics, and current-snapshot follower denominators.
- **Measured data:** the Wealthcrafter sample.
- **Determinism:** deterministic, order-independent output and insights for all 11 scenarios × 7/30/60 days, plus scenario-specific insight expectations.

## Static checks
- `tsc --noEmit` passed after fixing two literal-widening type errors.
- `pnpm build` passed, including TypeScript and the static and dynamic routes.

## Browser (headless Chrome over CDP against `next start`): 35 of 35 checks passed
- **Measured sample:**
  - 75 interactions, 489 reached and 15.34% per reach;
  - engaged share shown as not collected;
  - composition labelled "73 classified interactions only";
  - supplied content listed as not analyzed;
  - no period comparison without a window;
  - KPI strip hidden.
- **Rate selector:** per 100 views shows 1.4% with its formula. Per follower, activated by keyboard Enter, is explained as defined per post.
- **Synthetic scenarios:**
  - the provenance banner shows no measured values;
  - the concentration insight and panel appear;
  - strip chart and tiles render;
  - period comparison works;
  - the 7-day fixed-age basis works;
  - the personal percentile works;
  - the missing 24 h snapshot state appears;
  - the unequal-age warning appears;
  - the format table and insight appear;
  - 180% is shown unclamped;
  - validation and exclusion messages appear;
  - the 7-day zero denominator shows "undefined";
  - the 60-day comparison is unsupported;
  - returning to the measured source works.
- **Widths:** 320, 375, 390, 768, 1024 and 1440 px show no page-level horizontal overflow, and no section element extends past the viewport. Tables scroll within their wrappers.
- **Public routes:** `/portfolio/askwealthcrafter` and `/media-kit/askwealthcrafter` contain none of the engine-only strings.
- **Console:** no runtime exceptions or console errors.

Screenshots at 1440 and 375 px were reviewed visually. Colour contrast and touch interaction were not measured.

## Defects found and corrected
1. Account-window `values` followed input order, so serialized output changed when records were reordered. They are now built in canonical metric order.
2. Data-limitation text listed rejection reasons in input order. The reasons are now sorted.
3. A stable 30-day cohort produced no insight. A "typical baseline" insight now applies when nothing else does.
4. Insight wording: singular and plural counts, the duplicated "Save intensity rose and Share intensity rose", and "moved 0 pp".
5. Two TypeScript literal-widening errors.

One browser expectation in the check script looked for text inside a collapsed `<details>` element. The script was corrected; it was not a product defect.

## Benchmark (`pnpm bench:engagement`)
Each creator is one synthetic profile, cycling through the 11 scenarios, with 69–78 account rows and up to 69 media rows. One run covers normalization, analysis, insights and one percentile lookup, matching a single page render. Figures are the median of 5 runs after warm-up.

| Creators | Account rows | Media rows | Median | Per creator | Heap delta |
|---|---|---|---|---|---|
| 1 | 78 | 69 | 1.48 ms | 1.48 ms | 0.26 MiB |
| 100 | 7,809 | 6,513 | 104.37 ms | 1.04 ms | −3.41 MiB (GC) |
| 1,000 | 78,091 | 65,087 | 913.14 ms | 0.91 ms | 2.18 MiB |

Complexity is O(R) validation plus O(P log P) cohort statistics for P posts. A percentile lookup is O(P log P) for its baseline sort plus an O(log P) query. There are no all-pairs comparisons.

In React, the analysis is memoized per source, period, definition, basis and scope, and the percentile per selected item. This is a single-thread local synthetic measurement and does not support a production capacity claim.
